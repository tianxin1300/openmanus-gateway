"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const worker = fs.readFileSync(path.join(__dirname, "../worker.js"), "utf8");
const start = worker.indexOf("let codeRunnerOidcJwksCache");
const end = worker.indexOf("\nasync function handle", start);
assert.ok(start >= 0 && end > start, "OIDC verifier source must exist");
const verifierSource = worker.slice(start, end);

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function makeToken(privateKey, claims, kid = "test-runner-key") {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const payload = base64url(JSON.stringify(claims));
  const signingInput = header + "." + payload;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(signingInput), privateKey).toString("base64url");
  return signingInput + "." + signature;
}

function verifier(publicJwk) {
  const sandbox = {
    crypto: crypto.webcrypto,
    fetch: async () => new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 }),
    atob: value => Buffer.from(value, "base64").toString("binary"),
    TextDecoder, TextEncoder, Uint8Array, JSON, Array, Number, String, Date, Math, RegExp
  };
  vm.runInNewContext(verifierSource + "\nglobalThis.verifyOidc = codeRunnerOidcClaims;", sandbox);
  return sandbox.verifyOidc;
}

function validClaims() {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: "https://token.actions.githubusercontent.com",
    aud: "openmanus-runner-log-v1",
    exp: now + 300,
    iat: now,
    repository: "tianxin1300/openmanus-gateway",
    workflow_ref: "tianxin1300/openmanus-gateway/.github/workflows/workbench-github-write.yml@refs/heads/main",
    ref: "refs/heads/main",
    run_id: "123456789",
    run_attempt: "2",
    sha: "a".repeat(40)
  };
}

test("Runner OIDC verifier accepts a correctly signed GitHub Actions token", async () => {
  const pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const publicJwk = { ...pair.publicKey.export({ format: "jwk" }), kid: "test-runner-key", use: "sig" };
  const token = makeToken(pair.privateKey, validClaims());
  const verify = verifier(publicJwk);
  const claims = await verify(new Request("https://gateway/api/code/runner/logs", {
    headers: { Authorization: "Bearer " + token }
  }));
  assert.equal(claims.repository, "tianxin1300/openmanus-gateway");
  assert.equal(claims.run_id, "123456789");
  assert.equal(claims.run_attempt, "2");
});

test("Runner OIDC verifier rejects invalid signatures, audience and expired tokens", async () => {
  const pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const publicJwk = { ...pair.publicKey.export({ format: "jwk" }), kid: "test-runner-key", use: "sig" };
  const verify = verifier(publicJwk);

  const wrongAudience = validClaims();
  wrongAudience.aud = "other-audience";
  assert.equal(await verify(new Request("https://gateway", {
    headers: { Authorization: "Bearer " + makeToken(pair.privateKey, wrongAudience) }
  })), null);

  const expired = validClaims();
  expired.exp = Math.floor(Date.now() / 1000) - 10;
  assert.equal(await verify(new Request("https://gateway", {
    headers: { Authorization: "Bearer " + makeToken(pair.privateKey, expired) }
  })), null);

  const valid = makeToken(pair.privateKey, validClaims());
  const tampered = valid.slice(0, -2) + "aa";
  assert.equal(await verify(new Request("https://gateway", {
    headers: { Authorization: "Bearer " + tampered }
  })), null);
});

test("Runner log ingestion binds the supplied attempt to the signed OIDC run_attempt claim", () => {
  const start = worker.indexOf('if (path === "/api/code/runner/logs" && request.method === "POST")');
  const end = worker.indexOf('if (path === "/api/code/runner/events" && request.method === "GET")', start);
  assert.ok(start >= 0 && end > start, "Runner log ingestion route must exist");
  const route = worker.slice(start, end);
  assert.match(route, /claims\.run_attempt/);
  assert.match(route, /body\.source_attempt/);
  assert.match(route, /String\(claims\.run_attempt \|\| ""\) !== String\(body\.source_attempt \|\| "1"\)/);
  assert.match(route, /codeTaskId\(body\.task_id\)/);
  assert.match(route, /body\.task_id !== taskId/, "OIDC task_id must be canonical, not merely normalize to an existing task");
  assert.match(route, /index\.task_id !== taskId/);
  assert.match(route, /index\.target_request_id !== targetRequestId/);
  assert.match(route, /index\.target_workflow !== workflow/);
  assert.match(route, /index\.target_ref/);
  assert.match(route, /claims\.ref !== expectedRef/);
  assert.match(route, /claims\.workflow_ref !== repo \+ "\/\.github\/workflows\/" \+ workflow \+ "@" \+ expectedRef/);
  assert.match(route, /claims\.repository !== repo/);
});

test("Runner log uploader has valid Python syntax and does not depend on a long-lived PAT", () => {
  const script = path.join(__dirname, "../scripts/runner-log-stream.py");
  const compile = spawnSync("python3", ["-c", "import ast,sys; ast.parse(open(sys.argv[1], encoding='utf-8').read())", script], { encoding: "utf8" });
  assert.equal(compile.status, 0, compile.stderr || compile.stdout);
  const source = fs.readFileSync(script, "utf8");
  assert.match(source, /ACTIONS_ID_TOKEN_REQUEST_TOKEN/);
  assert.match(source, /GITHUB_RUN_ATTEMPT/);
  assert.match(source, /source_attempt/);
  assert.match(source, /TASK_ID/);
  assert.match(source, /"task_id": task_id/);
  assert.match(source, /GITHUB_TOKEN/, "ephemeral token values are redacted if printed");
  assert.doesNotMatch(source, /GH_PAT/, "uploader must not use a long-lived PAT");
});
