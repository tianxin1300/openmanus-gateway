#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, appendFileSync } from "node:fs";
import { resolve } from "node:path";
const root = process.cwd();
const args = process.argv.slice(2);
const bi = args.indexOf("--base");
const base = bi >= 0 ? args[bi + 1] : "";
const allTests = readdirSync(resolve(root, "tests")).filter((n) => n.endsWith(".test.cjs")).map((n) => "tests/" + n).sort();
let changed = [];
if (base && /^[0-9a-f]{40}$/i.test(base)) {
  try { changed = execFileSync("git", ["diff", "--name-only", base + "...HEAD"], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean).sort(); } catch {}
}
if (!changed.length) changed = ["__FULL_VALIDATION_REQUIRED__"];
const pick = (...names) => names.map((n) => "tests/" + n + ".test.cjs").filter((f) => allTests.includes(f));
const l1 = new Set(), l2 = new Set();
let l3 = false, l4 = false, recognized = false;
for (const file of changed) {
  if (file === "__FULL_VALIDATION_REQUIRED__") {
    allTests.forEach((t) => l1.add(t)); l3 = true; l4 = true; continue;
  }
  if (file.startsWith("tests/") && file.endsWith(".test.cjs")) {
    if (allTests.includes(file)) l1.add(file);
    const name = file.split("/").pop();
    if (/^(workbench|agent|code|task|feishu|dify)/.test(name)) { l2.add(file); recognized = true; }
    if (/workbench-ui|mobile|homepage/.test(name)) l4 = true;
    continue;
  }
  if (file === "worker.js") {
    pick("structured-output-contracts", "agent-conversation-capability", "workflow-trigger-contract").forEach((t) => l1.add(t));
    allTests.forEach((t) => l2.add(t)); l3 = true; recognized = true; continue;
  }
  if (/^(frontend\/|studio\.js$|index\.html$|styles?\/)/.test(file)) {
    pick("homepage-devbench", "workbench-acceptance").forEach((t) => l1.add(t));
    pick("workbench-behavior", "workbench-project-read", "workbench-project-registry", "workbench-secret-isolation", "code-permission-guard").forEach((t) => l2.add(t));
    l3 = true; l4 = true; recognized = true; continue;
  }
  if (/^(\.github\/workflows\/|\.github\/actions\/)/.test(file)) {
    pick("workflow-trigger-contract", "workflow-installation-freeze-inventory", "workflow-cache-coordination").forEach((t) => { l1.add(t); l2.add(t); });
    l3 = true; recognized = true; continue;
  }
  if (/^(scripts\/|package\.json$|playwright\.config|wrangler\.toml$)/.test(file)) {
    pick("secret-canary-scan", "workflow-trigger-contract", "workbench-live-e2e-contract").forEach((t) => l1.add(t));
    pick("secret-canary-scan", "workflow-cache-coordination", "workbench-live-e2e-contract").forEach((t) => l2.add(t));
    l3 = true; if (/playwright|wrangler|frontend/.test(file)) l4 = true; recognized = true; continue;
  }
  if (/^(agentos|orchestrator|workbench|gateway|src\/(agentos|orchestrator|workbench|gateway))\//.test(file)) {
    const group = file.match(/(agentos|orchestrator|workbench|gateway)/)?.[1];
    const groups = {
      agentos: ["agent-context-unification", "agent-conversation-capability", "structured-output-contracts", "code-mode-providers", "task-manifest", "task-checkpoint-rollback"],
      orchestrator: ["issue-agent-context", "code-auto-debug", "code-auto-debug-runtime", "structured-output-contracts", "code-mode-providers"],
      workbench: ["workbench-acceptance", "workbench-behavior", "workbench-project-read", "workbench-project-registry", "workbench-secret-isolation", "agent-tool-policy"],
      gateway: ["automation-token", "account-token-display", "code-permission-guard", "code-history-isolation", "code-memory-isolation", "task-id-lineage", "task-id-workflow-context", "code-run-index-isolation"]
    };
    pick(...(groups[group] || [])).forEach((t) => { l1.add(t); l2.add(t); });
    l3 = true; if (group === "workbench") l4 = true; recognized = true; continue;
  }
}
if (!recognized && !changed.includes("__FULL_VALIDATION_REQUIRED__")) allTests.forEach((t) => l1.add(t));
if (!l1.size) allTests.forEach((t) => l1.add(t));
const l1Files = [...l1].sort();
const l2Files = [...l2].filter((f) => !l1.has(f)).sort();
const scope = { changed, l1: l1Files, l2: l2Files, l3, l4 };
const scopeHash = createHash("sha256").update(JSON.stringify(scope)).digest("hex");
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, "l1_files=" + JSON.stringify(l1Files) + "\n");
  appendFileSync(process.env.GITHUB_OUTPUT, "l2_files=" + JSON.stringify(l2Files) + "\n");
  appendFileSync(process.env.GITHUB_OUTPUT, "scope_hash=" + scopeHash + "\n");
  appendFileSync(process.env.GITHUB_OUTPUT, "l3_required=" + l3 + "\n");
  appendFileSync(process.env.GITHUB_OUTPUT, "l4_required=" + l4 + "\n");
}
console.log(JSON.stringify({ ...scope, scopeHash }, null, 2));
