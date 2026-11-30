"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const workerSource = fs.readFileSync(path.join(root, "worker.js"), "utf8");

function sourceFor(name) {
  const marker = new RegExp("^(?:async\\s+)?function\\s+" + name + "\\s*\\(", "m");
  const match = marker.exec(workerSource);
  assert.ok(match, "worker function exists: " + name);
  const start = match.index;
  const restStart = start + match[0].length;
  const rest = workerSource.slice(restStart);
  const next = /\n(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(|\nexport class\s+[A-Za-z_$][\w$]*/.exec(rest);
  return workerSource.slice(start, next ? restStart + next.index : workerSource.length);
}

function loadFunction(name, deps = {}) {
  const taskIdDeclaration = /^const CODE_TASK_ID_RE = .*;$/m.exec(workerSource);
  assert.ok(taskIdDeclaration, "production task ID validator exists");
  const pathOkDeclaration = /^const codePathOk = .*;$/m.exec(workerSource);
  assert.ok(pathOkDeclaration, "production path validator exists");
  const helperNames = ["codeTaskId", "codeTaskMatches", "codeDeleteConfirmation", "codePathProtected", "codeWorkbenchPreviewInvalidate"]
    .filter(helper => helper !== name);
  const helpers = [taskIdDeclaration[0], pathOkDeclaration[0], ...helperNames.map(sourceFor)].join("\n");
  const sandbox = { URL, Request, Response, Date, console, CODE_VERIFY_WORKFLOW: "verify-project.yml",
    codeTaskManifestLoad: async (_env,_user,_repo,id) => ({ task_id: id || "task-test-task-12345678", allowed_paths: ["**"] }),
    codeTaskManifestResolvePath: (manifest,path) => manifest && manifest.allowed_paths.includes("**") ? String(path || "") : "",
    ...deps };
  vm.runInNewContext(helpers + "\n" + sourceFor(name) + "\nglobalThis.subject = " + name + ";", sandbox, {
    filename: "worker-" + name + ".vm.js",
    timeout: 1000
  });
  return sandbox.subject;
}

function clone(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

function makeKV(initial = {}) {
  const values = new Map(Object.entries(initial).map(([key, value]) => [key, clone(value)]));
  return {
    values,
    async get(key, type) {
      const value = values.get(key);
      if (type === "json" && typeof value === "string") return JSON.parse(value);
      return clone(value);
    },
    async put(key, value) {
      values.set(key, typeof value === "string" ? JSON.parse(value) : clone(value));
    },
    async delete(key) {
      values.delete(key);
    }
  };
}

function loadRepoPolicy() {
  const start = workerSource.indexOf("const codeRepoList =");
  const end = workerSource.indexOf("const CODE_VERIFY_WORKFLOW", start);
  assert.ok(start >= 0 && end > start, "repo policy declarations exist");
  const sandbox = {};
  vm.runInNewContext(
    workerSource.slice(start, end) + "\n" +
    sourceFor("codePathProtected") + "\n" +
    sourceFor("codePushGuard") + "\n" +
    "globalThis.policy = { codeRepoList, codeRepoOk, codePathOk, codePathProtected, codePushGuard };",
    sandbox,
    { filename: "worker-repo-policy.vm.js", timeout: 1000 }
  );
  return sandbox.policy;
}

const repo = "owner/project";
const user = "owner-user";
const branch = "code/project-work";
const baseSha = "a".repeat(40);
const headSha = "b".repeat(40);
const mergeSha = "c".repeat(40);
const branchKey = "branch-record";

function standardGuardDeps() {
  return {
    codeRepoOk: (_env, candidate) => candidate.toLowerCase() === repo,
    codePathOk: candidate => /^[A-Za-z0-9._/-]{1,200}$/.test(candidate) && !candidate.split("/").some(part => !part || part === "." || part === ".."),
    codePushGuard: () => ""
  };
}

test("WB-PERM-01: push is denied when the GitHub token is missing", () => {
  const policy = loadRepoPolicy();
  assert.match(policy.codePushGuard({ CODE_OWNER: user, CODE_REPOS: repo }, user, repo, "src/app.js"), /GH_PAT/);
});

test("WB-PERM-02: push is denied when no owner identity is configured", () => {
  const policy = loadRepoPolicy();
  assert.match(policy.codePushGuard({ GH_PAT: "token", CODE_REPOS: repo }, user, repo, "src/app.js"), /CODE_OWNER/);
});

test("WB-PERM-03: an automation or other user cannot push as the owner", () => {
  const policy = loadRepoPolicy();
  const env = { GH_PAT: "token", CODE_OWNER: user, CODE_REPOS: repo };
  assert.match(policy.codePushGuard(env, "automation-bot", repo, "src/app.js"), /只有主人账号/);
});

test("WB-PERM-04: repositories outside CODE_REPOS fail closed", () => {
  const policy = loadRepoPolicy();
  const env = { GH_PAT: "token", CODE_OWNER: user, CODE_REPOS: repo };
  assert.match(policy.codePushGuard(env, user, "other/project", "src/app.js"), /不在允许名单/);
});

test("WB-PERM-05: traversal paths and protected secret files cannot be pushed", () => {
  const policy = loadRepoPolicy();
  const env = { GH_PAT: "token", CODE_OWNER: user, CODE_REPOS: repo };
  assert.match(policy.codePushGuard(env, user, repo, "src/../worker.js"), /路径不合法/);
  assert.match(policy.codePushGuard(env, user, repo, "config/.env.local"), /敏感文件/);
  assert.match(policy.codePushGuard(env, user, repo, "private/api_token_key"), /敏感文件/);
});

test("WB-PERM-06: the configured owner can push an ordinary file in an allowlisted repository", () => {
  const policy = loadRepoPolicy();
  const env = { GH_PAT: "token", CODE_OWNER: user, CODE_REPOS: repo + ",owner/second" };
  assert.equal(policy.codePushGuard(env, user, repo, "src/app.js"), "");
});

test("WB-ISO-01: CODE_REPOS registry deduplicates entries and never adds an unlisted repository", () => {
  const start = workerSource.indexOf("const codeRepoList =");
  const end = workerSource.indexOf("const CODE_VERIFY_WORKFLOW", start);
  const registrySource = sourceFor("codeProjectRegistry");
  const sandbox = { CODE_PROJECTS: [] };
  vm.runInNewContext(workerSource.slice(start, end) + "\n" + registrySource +
    "\nglobalThis.list = codeRepoList; globalThis.registry = codeProjectRegistry;", sandbox);
  const env = { CODE_REPOS: "owner/one,owner/two,OWNER/ONE,not a repo" };
  assert.deepEqual(Array.from(sandbox.list(env)), ["owner/one", "owner/two"]);
  assert.deepEqual(Array.from(sandbox.registry(env), item => item.repo), ["owner/one", "owner/two"]);
});

test("WB-ISO-02: pending edits cannot be created under a different project repository", async () => {
  const calls = [];
  const create = loadFunction("codePendingCreate", {
    codePendingRepo: (_env, candidate) => candidate === repo ? repo : "",
    codeClaimCall: async (...args) => { calls.push(args); return { ok: true }; }
  });
  const result = await create({}, user, repo, { repo: "owner/other", id: "p1", edits: [{ path: "a.js" }] });
  assert.equal(result.ok, false);
  assert.equal(calls.length, 0);
});

test("WB-ISO-03: pending claims fail closed when Durable Object is missing instead of using KV as a lock", async () => {
  const create = loadFunction("codePendingCreate", {
    codePendingRepo: () => repo,
    codeTaskManifestLoad: async (_env, _user, _repo, taskId) => ({ task_id: taskId, allowed_paths: ["src/app.js"] }),
    codeTaskManifestResolvePath: (_manifest, path) => path === "src/app.js" ? path : "",
    codeClaimCall: async () => ({ ok: false, configured: false })
  });
  const result = await create({ KV: makeKV() }, user, repo, {
    repo, id: "p1", task_id: "task-test-task-12345678", project: "project", edits: [{ path: "src/app.js" }]
  });
  assert.equal(result.ok, false);
  assert.match(result.msg, /Durable Object/);
});

test("WB-ISO-04: pending discard rejects a snapshot belonging to another repository", async () => {
  let calls = 0;
  const discard = loadFunction("codePendingDiscard", {
    codePendingRepo: () => repo,
    codePendingLoad: async () => null,
    codeClaimState: async () => { calls++; return { ok: true }; },
    codeClaimCall: async () => { calls++; return { ok: true }; }
  });
  const result = await discard({}, user, repo, { repo: "owner/other", id: "p1", branch });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.equal(calls, 0);
});

test("WB-REVIEW-01: saving refuses a stale file SHA and does not overwrite the newer file", async () => {
  let writes = 0;
  const save = loadFunction("codeWorkbenchBranchSaveFileUnlocked", {
    ...standardGuardDeps(),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch }),
    codeGetFile: async () => ({ ok: true, exists: true, sha: headSha }),
    codeUpdateFile: async () => { writes++; return { ok: true }; }
  });
  const result = await save({ GH_PAT: "token" }, user, {
    repo, branch, path: "src/app.js", sha: baseSha, content: "stale edit"
  });
  assert.equal(result.ok, false);
  assert.equal(result.conflict, true);
  assert.equal(result.status, 409);
  assert.equal(writes, 0);
});

test("WB-REVIEW-02: saving refuses a branch that changed after the editor loaded", async () => {
  let reads = 0;
  const save = loadFunction("codeWorkbenchBranchSaveFileUnlocked", {
    ...standardGuardDeps(),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch: "code/newer-branch" }),
    codeGetFile: async () => { reads++; return { ok: true, exists: true, sha: baseSha }; },
    codeUpdateFile: async () => { throw new Error("must not write"); }
  });
  const result = await save({ GH_PAT: "token" }, user, {
    repo, branch, path: "src/app.js", sha: baseSha, content: "edit"
  });
  assert.equal(result.ok, false);
  assert.equal(result.conflict, true);
  assert.equal(reads, 0);
});

test("WB-REVIEW-03: successful file save records actor, path and old/new SHA", async () => {
  let reads = 0;
  const kv = makeKV({ [branchKey]: { branch, save_events: [] } });
  const save = loadFunction("codeWorkbenchBranchSaveFileUnlocked", {
    ...standardGuardDeps(),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch }),
    codeWorkbenchBranchKey: () => branchKey,
    codeGetFile: async () => (++reads === 1
      ? { ok: true, exists: true, sha: baseSha }
      : { ok: true, exists: true, sha: headSha }),
    codeUpdateFile: async (_env, _repo, _path, _content, _message, targetBranch, sha) => {
      assert.equal(targetBranch, branch);
      assert.equal(sha, baseSha);
      return { ok: true, url: "https://github.com/owner/project/commit/example" };
    }
  });
  const result = await save({ GH_PAT: "token", KV: kv }, user, {
    repo, branch, path: "src/app.js", sha: baseSha, content: "new edit"
  });
  const audit = await kv.get(branchKey, "json");
  assert.equal(result.ok, true);
  assert.equal(result.audit_saved, true);
  assert.equal(audit.last_saved_by, user);
  assert.deepEqual(audit.save_events[0].path, "src/app.js");
  assert.equal(audit.save_events[0].previous_sha, baseSha);
  assert.equal(audit.save_events[0].new_sha, headSha);
});

test("WB-REVIEW-04: renamed-file rejection restores the old path and deletes the new path", async () => {
  const updates = [];
  const deletes = [];
  const kv = makeKV({ [branchKey]: { branch, review_events: [] } });
  const files = {
    [baseSha + ":src/old.js"]: { ok: true, exists: true, text: "original old file", sha: "old-base" },
    [branch + ":src/old.js"]: { ok: true, exists: false },
    [baseSha + ":src/new.js"]: { ok: true, exists: false },
    [branch + ":src/new.js"]: { ok: true, exists: true, sha: "new-staged" }
  };
  const reject = loadFunction("codeWorkbenchBranchRejectFileUnlocked", {
    ...standardGuardDeps(),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch, baseCommit: baseSha }),
    codeWorkbenchBranchKey: () => branchKey,
    codeGhUrl: (_repo, filePath) => "https://api.github.com/repos/" + repo + "/contents/" + filePath,
    codeGetFile: async (_env, _repo, filePath, ref) => files[ref + ":" + filePath],
    codeUpdateFile: async (_env, _repo, filePath, text, _message, targetBranch, sha) => {
      updates.push({ filePath, text, targetBranch, sha });
      return { ok: true };
    },
    codeGhApi: async (_env, url, options) => {
      deletes.push({ url, options });
      return { ok: true };
    }
  });
  const result = await reject({ KV: kv }, user, {
    repo, branch, path: "src/new.js", confirm_delete: true, previous_path: "src/old.js", confirm_delete: true
  });
  assert.equal(result.ok, true);
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0], {
    filePath: "src/old.js", text: "original old file", targetBranch: branch, sha: undefined
  });
  assert.equal(deletes.length, 1);
  assert.equal(deletes[0].options.method, "DELETE");
  const audit = await kv.get(branchKey, "json");
  assert.equal(audit.review_events[0].previous_path, "src/old.js");
  assert.equal(audit.review_events[0].path, "src/new.js");
});

test("WB-REVIEW-05: rejecting a newly added file deletes only the staged file", async () => {
  const deleted = [];
  const reject = loadFunction("codeWorkbenchBranchRejectFileUnlocked", {
    ...standardGuardDeps(),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch, baseCommit: baseSha }),
    codeWorkbenchBranchKey: () => branchKey,
    codeGhUrl: (_repo, filePath) => "https://api.github.com/repos/" + repo + "/contents/" + filePath,
    codeGetFile: async (_env, _repo, _path, ref) => ref === baseSha
      ? { ok: true, exists: false }
      : { ok: true, exists: true, sha: headSha },
    codeGhApi: async (_env, _url, options) => { deleted.push(options); return { ok: true }; }
  });
  const result = await reject({ KV: makeKV() }, user, { repo, branch, path: "src/new.js", confirm_delete: true });
  assert.equal(result.ok, true);
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].method, "DELETE");
});

test("WB-REVIEW-06: rejecting an unsafe path stops before reading or writing GitHub files", async () => {
  let calls = 0;
  const reject = loadFunction("codeWorkbenchBranchRejectFileUnlocked", {
    ...standardGuardDeps(),
    codeGetFile: async () => { calls++; return { ok: true }; },
    codeGhApi: async () => { calls++; return { ok: true }; }
  });
  const result = await reject({}, user, { repo, branch, path: "../.env" });
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

test("WB-REVIEW-07: failure to delete a rejected new file is reported and is not audited as complete", async () => {
  const kv = makeKV({ [branchKey]: { branch, review_events: [] } });
  const reject = loadFunction("codeWorkbenchBranchRejectFileUnlocked", {
    ...standardGuardDeps(),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch, baseCommit: baseSha }),
    codeWorkbenchBranchKey: () => branchKey,
    codeGhUrl: (_repo, filePath) => "https://api.github.com/repos/" + repo + "/contents/" + filePath,
    codeGetFile: async (_env, _repo, _path, ref) => ref === baseSha
      ? { ok: true, exists: false }
      : { ok: true, exists: true, sha: headSha },
    codeGhApi: async () => ({ ok: false, status: 403, msg: "denied" })
  });
  const result = await reject({ KV: kv }, user, { repo, branch, path: "src/new.js", confirm_delete: true });
  assert.equal(result.ok, false);
  assert.match(result.msg, /删除新增文件失败/);
  assert.equal((await kv.get(branchKey, "json")).review_events.length, 0);
});

function mergeHarness(options = {}) {
  const record = options.record || {
    branch, baseBranch: "main", baseCommit: baseSha, project: "project", preview_url: ""
  };
  const kv = makeKV({ [branchKey]: record });
  const compareQueue = (options.compares || [[{ filename: "src/app.js" }]]).slice();
  const calls = { gh: [], rejects: [], merges: [], deletes: [], history: [] };
  const merge = loadFunction("codeWorkbenchBranchMergeUnlocked", {
    codeTaskManifestLoad: async (_env,_user,_repo,id) => options.manifest || { task_id: id, allowed_paths: ["**"], exit_checks: [] },
    codeTaskLoad: async () => options.taskRecord || { runs: [] },
    codeRepoOk: () => true,
    codePushGuard: (_env, _user, _repo, filePath) => options.guard && options.guard(filePath) || "",
    codeWorkbenchBranchKey: () => branchKey,
    codeGitRefUrl: (_repo, ref) => "ref:" + ref,
    codeGhApi: async (_env, url) => {
      calls.gh.push(url);
      if (url.includes("/compare/")) {
        const files = compareQueue.length ? compareQueue.shift() : [];
        return { ok: true, data: { files } };
      }
      if (url === "ref:heads/main") return { ok: true, data: { object: { sha: options.currentBaseSha || baseSha } } };
      if (url === "ref:heads/" + branch) return { ok: true, data: { object: { sha: headSha } } };
      return { ok: false, msg: "unexpected URL " + url };
    },
    codeWorkbenchBranchRejectFileUnlocked: async (_env, _user, body) => {
      calls.rejects.push(body);
      return options.rejectResult || { ok: true };
    },
    codeMergeTempBranch: async (...args) => {
      calls.merges.push(args);
      return options.mergeResult || { ok: true, data: { sha: mergeSha } };
    },
    codeHistoryLoad: async () => [],
    codeHistorySave: async (_env, _user, rows) => { calls.history.push(rows); },
    codeDeleteBranch: async (...args) => {
      calls.deletes.push(args);
      return options.deleteResult || { ok: true };
    }
  });
  return { merge, kv, calls, record };
}

test("WB-MERGE-01: a base branch advanced after branch creation blocks merge", async () => {
  const h = mergeHarness({ currentBaseSha: "d".repeat(40) });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, false);
  assert.equal(result.conflict, true);
  assert.equal(result.base_advanced, true);
  assert.equal(h.calls.merges.length, 0);
  assert.ok(h.kv.values.has(branchKey));
});

test("WB-MERGE-02: mixed file decisions merge only accepted files after rejected files are restored", async () => {
  const h = mergeHarness({
    compares: [
      [{ filename: "src/keep.js" }, { filename: "src/reject.js", previous_filename: "src/old.js" }],
      [{ filename: "src/keep.js" }]
    ]
  });
  const result = await h.merge({ KV: h.kv }, user, {
    repo, branch, accepted_paths: ["src/keep.js"], summary: "reviewed selection", confirm_delete: true
  });
  assert.equal(result.ok, true);
  assert.deepEqual(Array.from(result.files), ["src/keep.js"]);
  assert.equal(h.calls.rejects.length, 1);
  assert.equal(h.calls.rejects[0].path, "src/reject.js");
  assert.equal(h.calls.rejects[0].previous_path, "src/old.js");
  assert.equal(h.calls.merges.length, 1);
  assert.equal(h.calls.history[0][0].files.length, 1);
  assert.equal(h.calls.history[0][0].files[0], "src/keep.js");
});

test("WB-MERGE-03: one failed file rejection prevents the entire merge", async () => {
  const h = mergeHarness({
    compares: [[{ filename: "src/keep.js" }, { filename: "src/reject.js" }]],
    rejectResult: { ok: false, msg: "restore failed" }
  });
  const result = await h.merge({ KV: h.kv }, user, {
    repo, branch, accepted_paths: ["src/keep.js"], confirm_delete: true
  });
  assert.equal(result.ok, false);
  assert.match(result.msg, /拒绝文件/);
  assert.equal(h.calls.merges.length, 0);
  assert.ok(h.kv.values.has(branchKey));
});

test("WB-MERGE-04: protected files in the diff block the merge before any GitHub merge call", async () => {
  const h = mergeHarness({
    compares: [[{ filename: "config/.env.production" }]],
    guard: filePath => filePath.includes(".env") ? "protected" : ""
  });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, false);
  assert.match(result.msg, /不允许合并/);
  assert.equal(h.calls.merges.length, 0);
});

test("WB-MERGE-05: a failed GitHub merge retains the branch and reports conflict status", async () => {
  const h = mergeHarness({ mergeResult: { ok: false, status: 409, conflict: true, msg: "head changed" } });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, false);
  assert.equal(result.conflict, true);
  assert.equal(h.calls.deletes.length, 0);
  assert.ok(h.kv.values.has(branchKey));
});

test("WB-MERGE-06: branch cleanup failure after a successful merge records a retryable state", async () => {
  const h = mergeHarness({ deleteResult: { ok: false, status: 500, msg: "temporary GitHub failure" } });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, false);
  assert.equal(result.merged, true);
  assert.equal(result.branch_deleted, false);
  assert.equal(h.calls.history.length, 1);
  const retained = await h.kv.get(branchKey, "json");
  assert.equal(retained.status, "merged_cleanup_failed");
  assert.equal(retained.commit_sha, mergeSha);
});

test("WB-MERGE-07: retrying post-merge cleanup does not perform a second merge", async () => {
  const h = mergeHarness({ record: {
    branch, baseBranch: "main", baseCommit: baseSha, project: "project", status: "merged_cleanup_failed",
    commit_sha: mergeSha
  } });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, true);
  assert.equal(result.cleanup_retry, true);
  assert.equal(h.calls.merges.length, 0);
  assert.equal(h.calls.gh.length, 0);
  assert.equal(h.kv.values.has(branchKey), false);
});

test("WB-MERGE-08: a no-change branch is cleaned up without creating a merge commit", async () => {
  const h = mergeHarness({ compares: [[]] });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, true);
  assert.equal(result.no_changes, true);
  assert.equal(h.calls.merges.length, 0);
  assert.equal(h.calls.deletes.length, 1);
  assert.equal(h.kv.values.has(branchKey), false);
});


test("WB-MERGE-09: current branch head cannot merge without a successful verification run", async () => {
  const h = mergeHarness({ manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["verification_before_acceptance"] } });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch, accepted_paths: ["src/app.js"] });
  assert.equal(result.ok, false);
  assert.equal(result.verification_required, true);
  assert.equal(h.calls.merges.length, 0);
});

test("WB-MERGE-10: verification for an older head SHA cannot authorize the current branch", async () => {
  const h = mergeHarness({
    manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["verification_before_acceptance"] },
    taskRecord: { runs: [{ kind: "verify", workflow: "verify-project.yml", status: "completed", conclusion: "success", ref: branch, head_sha: "c".repeat(40) }] }
  });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch, accepted_paths: ["src/app.js"] });
  assert.equal(result.ok, false);
  assert.equal(result.verification_required, true);
  assert.equal(h.calls.merges.length, 0);
});

test("WB-MERGE-11: matching successful verification and explicit file review satisfy manifest exit checks", async () => {
  const h = mergeHarness({
    manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["verification_before_acceptance", "accepted_paths_reviewed"] },
    taskRecord: { runs: [{ kind: "verify", workflow: "verify-project.yml", status: "completed", conclusion: "success", ref: branch, head_sha }] }
  });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch, accepted_paths: ["src/app.js"] });
  assert.equal(result.ok, true);
  assert.equal(h.calls.merges.length, 1);
});

test("WB-MERGE-12: preview exit check blocks merge until a real ready preview is recorded", async () => {
  const h = mergeHarness({ manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["preview_ready_before_merge"] } });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch, accepted_paths: ["src/app.js"] });
  assert.equal(result.ok, false);
  assert.equal(result.preview_required, true);
  assert.equal(h.calls.merges.length, 0);
});

test("WB-MERGE-13: accepted-path review exit check requires an explicit accepted_paths array", async () => {
  const h = mergeHarness({ manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["accepted_paths_reviewed"] } });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch });
  assert.equal(result.ok, false);
  assert.equal(result.review_required, true);
  assert.equal(h.calls.merges.length, 0);
});


test("WB-MERGE-14: a ready Preview for an older branch SHA cannot authorize merge", async () => {
  const h = mergeHarness({
    record: { branch, baseBranch: "main", baseCommit: baseSha, project: "project", preview_status: "ready", preview_url: "https://preview.example", preview_head_sha: "c".repeat(40), preview_requested_head_sha: "c".repeat(40) },
    manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["preview_ready_before_merge"] }
  });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch, accepted_paths: ["src/app.js"] });
  assert.equal(result.ok, false);
  assert.equal(result.preview_required, true);
  assert.equal(h.calls.merges.length, 0);
});

test("WB-MERGE-15: Preview tied to the exact current branch SHA satisfies the Preview exit check", async () => {
  const h = mergeHarness({
    record: { branch, baseBranch: "main", baseCommit: baseSha, project: "project", preview_status: "ready", preview_url: "https://preview.example", preview_head_sha: headSha, preview_requested_head_sha: headSha },
    manifest: { task_id: "task-test-task-12345678", allowed_paths: ["**"], exit_checks: ["preview_ready_before_merge"] }
  });
  const result = await h.merge({ KV: h.kv }, user, { repo, branch, accepted_paths: ["src/app.js"] });
  assert.equal(result.ok, true);
  assert.equal(h.calls.merges.length, 1);
});


test("WB-CONFIRM-01: pending changes cannot be accepted without verification for the current branch head", async () => {
  const calls = [];
  const taskId = "task-test-task-12345678";
  const pending = { id: "pending-1", task_id: taskId, repo, branch, status: "awaiting_approval", edits: [{ path: "src/app.js" }], auto_debug: { status: "disabled" } };
  const confirm = loadFunction("codeConfirm", {
    codePendingRepo: () => repo,
    codePendingLoad: async () => pending,
    codeTaskManifestLoad: async () => ({ task_id: taskId, allowed_paths: ["src/app.js"], exit_checks: ["all_edits_within_allowed_paths", "verification_before_acceptance"] }),
    codeTaskManifestResolvePath: (manifest, path) => manifest.allowed_paths.includes(path) ? path : "",
    codeGitRefUrl: () => "ref:heads/" + branch,
    codeGhApi: async () => ({ ok: true, data: { object: { sha: headSha } } }),
    codeTaskLoad: async () => ({ runs: [] }),
    codeClaimCall: async (...args) => { calls.push(args); return { ok: false, msg: "claim should not run" }; }
  });
  const result = await confirm({ KV: makeKV() }, user, true, { repo, task_id: taskId, pending_id: "pending-1", project: "project", operation_id: "op-1", version: 1 });
  assert.equal(result.verification_required, true);
  assert.equal(calls.length, 0);
});

test("WB-CONFIRM-02: a successful verification for the exact pending branch head reaches the atomic approval claim", async () => {
  const calls = [];
  const taskId = "task-test-task-12345678";
  const pending = { id: "pending-1", task_id: taskId, repo, branch, status: "awaiting_approval", edits: [{ path: "src/app.js" }], auto_debug: { status: "disabled" } };
  const confirm = loadFunction("codeConfirm", {
    codePendingRepo: () => repo,
    codePendingLoad: async () => pending,
    codeTaskManifestLoad: async () => ({ task_id: taskId, allowed_paths: ["src/app.js"], exit_checks: ["all_edits_within_allowed_paths", "verification_before_acceptance"] }),
    codeTaskManifestResolvePath: (manifest, path) => manifest.allowed_paths.includes(path) ? path : "",
    codeGitRefUrl: () => "ref:heads/" + branch,
    codeGhApi: async () => ({ ok: true, data: { object: { sha: headSha } } }),
    codeTaskLoad: async () => ({ runs: [{ kind: "verify", workflow: "verify-project.yml", status: "completed", conclusion: "success", ref: branch, head_sha: headSha }] }),
    codeClaimCall: async (...args) => { calls.push(args); return { ok: false, msg: "test stopped after claim" }; }
  });
  const result = await confirm({ KV: makeKV() }, user, true, { repo, task_id: taskId, pending_id: "pending-1", project: "project", operation_id: "op-1", version: 1 });
  assert.equal(result.verification_required, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][3], "claim");
});


test("WB-CONFIRM-03: AI pending changes cannot be accepted while the matching Preview is still pending", async () => {
  const calls = [];
  const taskId = "task-test-task-12345678";
  const pending = { id: "pending-1", task_id: taskId, repo, branch, status: "awaiting_approval", edits: [{ path: "src/app.js" }], auto_debug: { status: "passed", conclusion: "success", head_sha: headSha }, preview_mode: "pages", preview_request_id: "preview-1", preview_status: "pending", preview_requested_head_sha: headSha };
  const confirm = loadFunction("codeConfirm", {
    codePendingRepo: () => repo, codePendingLoad: async () => pending,
    codeTaskManifestLoad: async () => ({ task_id: taskId, allowed_paths: ["src/app.js"], exit_checks: ["all_edits_within_allowed_paths", "verification_before_acceptance", "preview_ready_before_merge"] }),
    codeTaskManifestResolvePath: (manifest, path) => manifest.allowed_paths.includes(path) ? path : "",
    codeGitRefUrl: () => "ref:heads/" + branch,
    codeGhApi: async () => ({ ok: true, data: { object: { sha: headSha } } }),
    codeTaskLoad: async () => ({ runs: [] }),
    codeWorkbenchPagesPreviewRefresh: async () => ({ ok: true, changed: false }),
    codeClaimCall: async (...args) => { calls.push(args); return { ok: false, msg: "claim should not run" }; }
  });
  const result = await confirm({ KV: makeKV() }, user, true, { repo, task_id: taskId, pending_id: "pending-1", project: "project", operation_id: "op-1", version: 1 });
  assert.equal(result.preview_required, true);
  assert.equal(calls.length, 0);
});

test("WB-CONFIRM-04: matching ready Preview and verification allow pending changes to reach the approval claim", async () => {
  const calls = [];
  const taskId = "task-test-task-12345678";
  const pending = { id: "pending-1", task_id: taskId, repo, branch, status: "awaiting_approval", edits: [{ path: "src/app.js" }], auto_debug: { status: "passed", conclusion: "success", head_sha: headSha }, preview_mode: "pages", preview_request_id: "preview-1", preview_status: "pending", preview_requested_head_sha: headSha };
  const confirm = loadFunction("codeConfirm", {
    codePendingRepo: () => repo, codePendingLoad: async () => pending,
    codeTaskManifestLoad: async () => ({ task_id: taskId, allowed_paths: ["src/app.js"], exit_checks: ["all_edits_within_allowed_paths", "verification_before_acceptance", "preview_ready_before_merge"] }),
    codeTaskManifestResolvePath: (manifest, path) => manifest.allowed_paths.includes(path) ? path : "",
    codeGitRefUrl: () => "ref:heads/" + branch,
    codeGhApi: async () => ({ ok: true, data: { object: { sha: headSha } } }),
    codeTaskLoad: async () => ({ runs: [] }),
    codeWorkbenchPagesPreviewRefresh: async (_env, record) => { record.preview_status = "ready"; record.preview_url = "https://preview.example"; record.preview_head_sha = headSha; return { ok: true, changed: true }; },
    codeClaimCall: async (...args) => { calls.push(args); return { ok: false, msg: "test stopped after claim" }; }
  });
  const result = await confirm({ KV: makeKV() }, user, true, { repo, task_id: taskId, pending_id: "pending-1", project: "project", operation_id: "op-1", version: 1 });
  assert.equal(result.preview_required, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][3], "claim");
});

test("WB-DISCARD-01: a mismatched branch name cannot delete the currently recorded branch", async () => {
  let deletes = 0;
  const kv = makeKV({ [branchKey]: { branch, baseBranch: "main", project: "project" } });
  const discard = loadFunction("codeWorkbenchBranchDiscardUnlocked", {
    codeRepoOk: () => true,
    codePushGuard: () => "",
    codeWorkbenchBranchKey: () => branchKey,
    codeDeleteBranch: async () => { deletes++; return { ok: true }; }
  });
  const result = await discard({ KV: kv }, user, { repo, branch: "code/other", confirm_delete: true });
  assert.equal(result.ok, false);
  assert.equal(deletes, 0);
  assert.ok(kv.values.has(branchKey));
});

test("WB-DISCARD-02: GitHub branch deletion failure retains the local branch record", async () => {
  const kv = makeKV({ [branchKey]: { branch, baseBranch: "main", project: "project" } });
  const discard = loadFunction("codeWorkbenchBranchDiscardUnlocked", {
    codeRepoOk: () => true,
    codePushGuard: () => "",
    codeWorkbenchBranchKey: () => branchKey,
    codeDeleteBranch: async () => ({ ok: false, status: 502, msg: "network failure" })
  });
  const result = await discard({ KV: kv }, user, { repo, branch, confirm_delete: true });
  assert.equal(result.ok, false);
  assert.match(result.msg, /记录保留/);
  assert.ok(kv.values.has(branchKey));
});

test("WB-DISCARD-03: repeated discard with no branch record is idempotent", async () => {
  const kv = makeKV();
  const discard = loadFunction("codeWorkbenchBranchDiscardUnlocked", {
    codeRepoOk: () => true,
    codePushGuard: () => "",
    codeWorkbenchBranchKey: () => branchKey,
    codeDeleteBranch: async () => { throw new Error("must not delete"); }
  });
  const result = await discard({ KV: kv }, user, { repo, confirm_delete: true });
  assert.equal(result.ok, true);
  assert.equal(result.already_absent, true);
});

test("WB-DISCARD-04: audit failure after branch deletion preserves a recovery record", async () => {
  const kv = makeKV({ [branchKey]: { branch, baseBranch: "main", project: "project" } });
  const discard = loadFunction("codeWorkbenchBranchDiscardUnlocked", {
    codeRepoOk: () => true,
    codePushGuard: () => "",
    codeWorkbenchBranchKey: () => branchKey,
    codeDeleteBranch: async () => ({ ok: true }),
    codeHistoryLoad: async () => [],
    codeHistorySave: async () => { throw new Error("audit unavailable"); }
  });
  const result = await discard({ KV: kv }, user, { repo, branch, confirm_delete: true });
  assert.equal(result.ok, false);
  assert.equal(result.branch_deleted, true);
  assert.equal(result.audit_saved, false);
  assert.equal(result.recovery_record_saved, true);
  assert.equal((await kv.get(branchKey, "json")).status, "discard_history_failed");
});

function rollbackHarness(options = {}) {
  const calls = { requests: [], treeBody: null, commitBody: null, refBody: null, history: [] };
  const item = options.item || {
    id: "history-1", repo, baseBranch: "main", previous_sha: "old-commit", commit_sha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    summary: "previous change", files: ["src/app.js"]
  };
  const rollback = loadFunction("codeRollbackUnlocked", {
    codeHistoryLoad: async () => [item],
    codeVerifyRef: value => value,
    codeRepoOk: () => true,
    codePushGuard: () => "",
    codeGitRefUrl: (_repo, ref) => "ref:" + ref,
    codeGitRefWriteUrl: (_repo, ref) => "write:" + ref,
    codePathOk: value => /^[A-Za-z0-9._/-]+$/.test(value) && !value.includes(".."),
    codeGhApi: async (_env, url, request = {}) => {
      calls.requests.push({ url, request });
      if (url === "ref:heads/main") return { ok: true, data: { object: { sha: "current-commit" } } };
      if (url.endsWith("/git/commits/current-commit")) return { ok: true, data: { tree: { sha: "current-tree" } } };
      if (url.endsWith("/git/commits/old-commit")) return { ok: true, data: { tree: { sha: "old-tree" } } };
      if (url.endsWith("/git/commits/" + "a".repeat(40))) return { ok: true, data: { tree: { sha: "applied-tree" } } };
      if (url.endsWith("/git/trees/current-tree?recursive=1")) return { ok: true, data: { truncated: false, tree: [
        { path: "src/app.js", type: "blob", mode: "100644", sha: "new-file" },
        { path: "keep.js", type: "blob", mode: "100644", sha: "keep-file" }
      ] } };
      if (url.endsWith("/git/trees/old-tree?recursive=1")) return { ok: true, data: { truncated: false, tree: [
        { path: "src/app.js", type: "blob", mode: "100644", sha: "old-file" },
        { path: "keep.js", type: "blob", mode: "100644", sha: "keep-old-file" }
      ] } };
      if (url.endsWith("/git/trees/applied-tree?recursive=1")) return { ok: true, data: { truncated: false, tree: [
        { path: "src/app.js", type: "blob", mode: "100644", sha: "new-file" },
        { path: "keep.js", type: "blob", mode: "100644", sha: "keep-old-file" }
      ] } };
      if (url.endsWith("/git/trees") && request.method === "POST") {
        calls.treeBody = JSON.parse(request.body);
        return { ok: true, data: { sha: "restored-tree" } };
      }
      if (url.endsWith("/git/commits") && request.method === "POST") {
        calls.commitBody = JSON.parse(request.body);
        return { ok: true, data: { sha: "rollback-commit" } };
      }
      if (url === "write:heads/main") {
        calls.refBody = JSON.parse(request.body);
        return options.refResult || { ok: true };
      }
      return { ok: false, msg: "unexpected URL " + url };
    },
    codeHistorySave: async (_env, _user, rows) => { calls.history.push(rows); }
  });
  return { rollback, calls, item };
}

test("WB-ROLLBACK-01: rollback refuses history without a verifiable changed-file list", async () => {
  const h = rollbackHarness({ item: { id: "history-2", repo, baseBranch: "main", previous_sha: "old-commit", files: [] } });
  const result = await h.rollback({}, user, { repo, id: "history-2" });
  assert.equal(result.ok, false);
  assert.match(result.msg, /没有可核验的文件清单/);
  assert.equal(h.calls.requests.length, 3);
  assert.equal(h.calls.treeBody, null);
});

test("WB-ROLLBACK-02: rollback creates a new commit on current HEAD and changes only recorded paths", async () => {
  const h = rollbackHarness();
  const result = await h.rollback({}, user, { repo, id: "history-1" });
  assert.equal(result.ok, true);
  assert.equal(h.calls.treeBody.base_tree, "current-tree");
  assert.deepEqual(Array.from(h.calls.treeBody.tree, entry => entry.path), ["src/app.js"]);
  assert.equal(h.calls.treeBody.tree[0].sha, "old-file");
  assert.deepEqual(Array.from(h.calls.commitBody.parents), ["current-commit"]);
  assert.equal(h.calls.refBody.sha, "rollback-commit");
  assert.equal(h.calls.refBody.force, false);
  assert.equal(h.calls.history.length, 1);
});

test("WB-ROLLBACK-03: concurrent base movement prevents ref update and history success", async () => {
  const h = rollbackHarness({ refResult: { ok: false, status: 409, msg: "non-fast-forward" } });
  const result = await h.rollback({}, user, { repo, id: "history-1" });
  assert.equal(result.ok, false);
  assert.match(result.msg, /分支未更新/);
  assert.equal(h.calls.history.length, 0);
});

function loadClaimDO() {
  const start = workerSource.indexOf("export class CodeClaimDO");
  const end = workerSource.indexOf("export class CodeRunnerDO", start);
  assert.ok(start >= 0 && end > start, "CodeClaimDO source exists");
  const source = workerSource.slice(start, end).replace(/^export /m, "");
  const sandbox = {
    CODE_PENDING_TTL_MS: 600000,
    codeDeleteBranch: async () => ({ ok: true }),
    codePendingView: value => value,
    Date, URL, Request, Response, console
  };
  vm.runInNewContext(source + "\nglobalThis.TestDO = CodeClaimDO;", sandbox);
  return sandbox.TestDO;
}

function createDOStorage() {
  const data = new Map();
  return {
    data,
    async get(key) { return clone(data.get(key)); },
    async put(key, value) { data.set(key, clone(value)); },
    async delete(key) { data.delete(key); },
    async setAlarm() {},
    async deleteAlarm() {},
    async transaction(callback) {
      const txn = {
        get: async key => clone(data.get(key)),
        put: async (key, value) => data.set(key, clone(value)),
        delete: async key => data.delete(key)
      };
      return callback(txn);
    }
  };
}

async function doRequest(instance, action, body) {
  const response = await instance.fetch(new Request("https://claim/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }));
  return { status: response.status, body: await response.json() };
}

test("WB-LOCK-01: a second lock request for the same project is rejected while the first is active", async () => {
  const DO = loadClaimDO();
  const storage = createDOStorage();
  const instance = new DO({ storage }, {});
  const first = await doRequest(instance, "branch-lock", { lock_id: "repo:project", token: "first", operation: "save" });
  const second = await doRequest(instance, "branch-lock", { lock_id: "repo:project", token: "second", operation: "merge" });
  assert.equal(first.body.ok, true);
  assert.equal(second.status, 409);
  assert.equal(second.body.busy, true);
});

test("WB-LOCK-02: an expired or foreign lock token cannot unlock the active operation", async () => {
  const DO = loadClaimDO();
  const storage = createDOStorage();
  const instance = new DO({ storage }, {});
  await doRequest(instance, "branch-lock", { lock_id: "repo:project", token: "owner-token" });
  const wrong = await doRequest(instance, "branch-unlock", { lock_id: "repo:project", token: "other-token" });
  assert.equal(wrong.status, 409);
  assert.equal(wrong.body.stale, true);
  const right = await doRequest(instance, "branch-unlock", { lock_id: "repo:project", token: "owner-token" });
  assert.equal(right.body.released, true);
});

test("WB-LOCK-03: an expired project lock can be safely acquired by a later operation", async () => {
  const DO = loadClaimDO();
  const storage = createDOStorage();
  const instance = new DO({ storage }, {});
  await doRequest(instance, "branch-lock", { lock_id: "repo:project", token: "old-token" });
  const locks = await storage.get("workbench_locks");
  locks["repo:project"].expires_at = Date.now() - 1;
  await storage.put("workbench_locks", locks);
  const next = await doRequest(instance, "branch-lock", { lock_id: "repo:project", token: "new-token" });
  assert.equal(next.body.ok, true);
  assert.equal(next.body.acquired, true);
});

test("WB-PREVIEW-01: an unsupported repository receives no fabricated Pages preview URL", () => {
  const preview = loadFunction("codeTempPreview");
  assert.equal(preview(branch, "owner/other-project"), "");
});

test("WB-PREVIEW-02: Pages preview failure clears the URL and preserves an explicit failed state", async () => {
  const refresh = loadFunction("codeWorkbenchPagesPreviewRefresh", {
    codeGhApi: async () => ({ ok: true, data: { workflow_runs: [{
      id: 123, html_url: "https://github.com/owner/project/actions/runs/123",
      status: "completed", conclusion: "failure", name: "preview-request"
    }] } }),
    codeTempPreview: () => "https://code-preview.zhineng-et5.pages.dev",
    Date
  });
  const record = {
    repo: "tianxin1300/openmanus-gateway", branch, preview_mode: "pages",
    preview_request_id: "preview-request", preview_url: "https://stale.example"
  };
  const result = await refresh({}, record);
  assert.equal(result.ok, true);
  assert.equal(record.preview_status, "failed");
  assert.equal(record.preview_url, "");
  assert.match(record.preview_error, /workflow 失败/);
});

test("WB-PREVIEW-03: Pages preview success accepts only the generated branch-scoped host", async () => {
  const refresh = loadFunction("codeWorkbenchPagesPreviewRefresh", {
    codeGhApi: async () => ({ ok: true, data: { workflow_runs: [{
      id: 124, html_url: "https://github.com/owner/project/actions/runs/124",
      status: "completed", conclusion: "success", name: "preview-request"
    }] } }),
    codeTempPreview: () => "https://code-preview.zhineng-et5.pages.dev",
    Date
  });
  const record = {
    repo: "tianxin1300/openmanus-gateway", branch, preview_mode: "pages",
    preview_request_id: "preview-request", preview_url: ""
  };
  const result = await refresh({}, record);
  assert.equal(result.ok, true);
  assert.equal(record.preview_status, "ready");
  assert.equal(record.preview_url, "https://code-preview.zhineng-et5.pages.dev");
});

test("WB-PREVIEW-04: malformed preview hosts are rejected even when the workflow reports success", async () => {
  const refresh = loadFunction("codeWorkbenchPagesPreviewRefresh", {
    codeGhApi: async () => ({ ok: true, data: { workflow_runs: [{
      id: 125, status: "completed", conclusion: "success", name: "preview-request"
    }] } }),
    codeTempPreview: () => "https://attacker.example",
    Date
  });
  const record = {
    repo: "tianxin1300/openmanus-gateway", branch, preview_mode: "pages",
    preview_request_id: "preview-request", preview_url: ""
  };
  const result = await refresh({}, record);
  assert.equal(result.ok, true);
  assert.equal(record.preview_status, "failed");
  assert.equal(record.preview_url, "");
  assert.match(record.preview_error, /地址不合法/);
});
