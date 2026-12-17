const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const vm = require("node:vm");

const worker = fs.readFileSync(path.join(__dirname, "..", "worker.js"), "utf8");
const start = worker.indexOf("function codePatchDiffOperations(");
const end = worker.indexOf("async function codeUpdateFile(", start);
assert.ok(start >= 0 && end > start, "patch generator functions must exist in worker.js");
const sandbox = { TextEncoder, btoa: value => Buffer.from(value, "binary").toString("base64") };
vm.runInNewContext(worker.slice(start, end) + "\nglobalThis.codePatchUnifiedDiff = codePatchUnifiedDiff;", sandbox);
const makePatch = sandbox.codePatchUnifiedDiff;

function applyWithGit(original, patch) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "workbench-patch-"));
  try {
    const target = path.join(dir, "src", "app.js");
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, original, "utf8");
    execFileSync("git", ["init", "-q"], { cwd: dir });
    execFileSync("git", ["apply", "--check", "-"], { cwd: dir, input: patch });
    execFileSync("git", ["apply", "-"], { cwd: dir, input: patch });
    return fs.readFileSync(target, "utf8");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("PATCH-RELAY-01: emits multiple bounded hunks that git apply accepts", () => {
  const before = "const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;\nconst f = 6;\nconst g = 7;\nconst h = 8;\nconst i = 9;\nconst j = 10;\n";
  const after = "const a = 1;\nconst b = 20;\nconst c = 3;\nconst d = 4;\nconst e = 5;\nconst f = 6;\nconst g = 7;\nconst h = 8;\nconst i = 9;\nconst j = 100;\n";
  const patch = makePatch("src/app.js", before, after);
  assert.match(patch, /^diff --git a\/src\/app\.js b\/src\/app\.js/m);
  assert.equal((patch.match(/^@@ /gm) || []).length, 2);
  assert.equal(applyWithGit(before, patch), after);
});

test("PATCH-RELAY-02: handles insertion, deletion and UTF-8 content", () => {
  const before = "const title = \"旧标题\";\nconst keep = true;\nconst removed = 1;\n";
  const after = "const title = \"新标题\";\nconst added = \"你好\";\nconst keep = true;\n";
  const patch = makePatch("src/app.js", before, after);
  assert.equal(applyWithGit(before, patch), after);
});

test("PATCH-RELAY-03: unchanged files produce no patch", () => {
  assert.equal(makePatch("src/app.js", "same\n", "same\n"), "");
});

test("PATCH-RELAY-04: rejects files without a final newline", () => {
  assert.throws(() => makePatch("src/app.js", "before", "after"), /final newline/);
});
