#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export function parseYamlFiles(files) {
  if (!files.length) return {};
  const rubySource = [
    'require "yaml"',
    'require "json"',
    'def normalize(value)',
    '  case value',
    '  when Hash',
    '    value.each_with_object({}) { |(key, item), out| out[key == true ? "on" : key.to_s] = normalize(item) }',
    '  when Array',
    '    value.map { |item| normalize(item) }',
    '  else',
    '    value',
    '  end',
    'end',
    'result = {}',
    'ARGV.each { |file| result[file] = normalize(YAML.safe_load_file(file, aliases: true)) }',
    'puts JSON.generate(result)'
  ].join("\n");
  const ruby = spawnSync("ruby", ["-e", rubySource, ...files], { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (!ruby.error && ruby.status === 0) return JSON.parse(ruby.stdout);
  if (!ruby.error || ruby.error.code !== "ENOENT") {
    throw new Error("YAML validation failed through Ruby Psych:\n" + (ruby.stderr || ruby.stdout || "unknown parser error"));
  }

  const pythonSource = [
    "import json, sys, yaml",
    "def norm(value):",
    "    if isinstance(value, dict):",
    "        return {('on' if key is True else str(key)): norm(item) for key, item in value.items()}",
    "    if isinstance(value, list):",
    "        return [norm(item) for item in value]",
    "    return value",
    "print(json.dumps({name: norm(yaml.safe_load(open(name, encoding='utf-8'))) for name in sys.argv[1:]}))"
  ].join("\n");
  const python = spawnSync("python3", ["-c", pythonSource, ...files], { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (python.error && python.error.code === "ENOENT") {
    const error = new Error("YAML validation requires Ruby Psych or Python PyYAML.");
    error.exitCode = 78;
    throw error;
  }
  if (python.status !== 0) {
    if ((python.stderr || "").includes("No module named 'yaml'")) {
      const error = new Error("YAML validation requires Ruby Psych or Python PyYAML.");
      error.exitCode = 78;
      throw error;
    }
    throw new Error("YAML validation failed through Python PyYAML:\n" + (python.stderr || python.stdout || "unknown parser error"));
  }
  return JSON.parse(python.stdout);
}

function checked(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, ...options });
  if (result.error) {
    if (result.error.code === "ENOENT") {
      const error = new Error("required command is unavailable: " + command);
      error.exitCode = 78;
      throw error;
    }
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(command + " " + args.join(" ") + " failed:\n" + (result.stderr || result.stdout || "no output"));
  }
  return result.stdout || "";
}

function collectChangedFiles(base, tracked) {
  if (/^[0-9a-f]{40}$/i.test(base)) {
    return git(["diff", "--name-only", base + "...HEAD"]).split(/\r?\n/).filter(Boolean);
  }
  const staged = git(["diff", "--cached", "--name-only"]).split(/\r?\n/).filter(Boolean);
  const unstaged = git(["diff", "--name-only"]).split(/\r?\n/).filter(Boolean);
  const changed = [...new Set([...staged, ...unstaged])];
  return changed.length ? changed : tracked;
}

function checkWorkflowReferences(documents) {
  const workflowDir = resolve(ROOT, ".github/workflows");
  for (const [file, doc] of Object.entries(documents)) {
    const jobs = doc && doc.jobs && typeof doc.jobs === "object" ? doc.jobs : {};
    for (const [jobName, job] of Object.entries(jobs)) {
      for (const [index, step] of (job.steps || []).entries()) {
        if (typeof step.uses === "string" && step.uses.startsWith("./")) {
          const target = resolve(ROOT, step.uses);
          if (!existsSync(target)) throw new Error(file + " job " + jobName + " step " + index + " references missing local action/workflow: " + step.uses);
        }
        if (typeof step.run === "string") {
          const matches = step.run.matchAll(/\b(?:node|python3?|bash|sh)\s+(?:\.\/)?(scripts\/[A-Za-z0-9._/-]+\.(?:mjs|cjs|js|py|sh))\b/g);
          for (const match of matches) {
            if (!existsSync(resolve(ROOT, match[1]))) throw new Error(file + " references missing script: " + match[1]);
          }
        }
      }
    }
  }

  const relayPath = resolve(workflowDir, "controlled-workflow-dispatch-relay.yml");
  if (existsSync(relayPath)) {
    const relay = readFileSync(relayPath, "utf8");
    for (const match of relay.matchAll(/["']([A-Za-z0-9._-]+\.yml)["']/g)) {
      const target = resolve(workflowDir, match[1]);
      if (!existsSync(target)) throw new Error("Relay workflow contract references missing workflow: " + match[1]);
    }
  }
}

function checkInlineShell(documents) {
  let checkedSteps = 0;
  for (const [file, doc] of Object.entries(documents)) {
    const jobs = doc && doc.jobs && typeof doc.jobs === "object" ? doc.jobs : {};
    for (const [jobName, job] of Object.entries(jobs)) {
      const runner = JSON.stringify(job["runs-on"] || "").toLowerCase();
      if (runner.includes("windows")) continue;
      for (const step of job.steps || []) {
        if (typeof step.run !== "string") continue;
        const shell = String(step.shell || "bash").toLowerCase();
        if (shell.includes("pwsh") || shell.includes("powershell") || shell === "python") continue;
        const command = shell.startsWith("sh") && !shell.includes("bash") ? "sh" : "bash";
        const source = step.run.replace(/\$\{\{[\s\S]*?\}\}/g, "OPENMANUS_GITHUB_EXPRESSION");
        checked(command, ["-n"], { input: source });
        checkedSteps += 1;
      }
    }
  }
  return checkedSteps;
}

function main() {
  const args = process.argv.slice(2);
  const baseIndex = args.indexOf("--base");
  const base = baseIndex >= 0 ? String(args[baseIndex + 1] || "").trim() : "";
  const tracked = git(["ls-files"]).split(/\r?\n/).filter(Boolean);
  const changed = collectChangedFiles(base, tracked);

  if (/^[0-9a-f]{40}$/i.test(base)) {
    checked("git", ["diff", "--check", base + "...HEAD"]);
  } else {
    checked("git", ["diff", "--check", "--cached"]);
    checked("git", ["diff", "--check"]);
  }
  console.log("PASS git diff --check");

  const jsFiles = changed.filter(file => /\.(?:js|cjs|mjs)$/i.test(file) && existsSync(resolve(ROOT, file)));
  for (const file of jsFiles) checked("node", ["--check", file]);
  console.log("PASS Node syntax: " + jsFiles.length + " changed JS files");

  const shellFiles = tracked.filter(file => file.endsWith(".sh") && existsSync(resolve(ROOT, file)));
  for (const file of shellFiles) checked("bash", ["-n", file]);
  console.log("PASS shell syntax: " + shellFiles.length + " tracked shell scripts");

  const yamlFiles = tracked.filter(file => /\.(?:yml|yaml)$/i.test(file) && existsSync(resolve(ROOT, file)));
  const documents = parseYamlFiles(yamlFiles);
  const inlineShellCount = checkInlineShell(documents);
  console.log("PASS YAML parse: " + yamlFiles.length + " files");
  console.log("PASS inline shell syntax: " + inlineShellCount + " workflow steps");

  checkWorkflowReferences(documents);
  console.log("PASS local workflow/action/script and Relay contract references");

  const frontendAssetsChanged = changed.some(file => file.startsWith("frontend/"));
  if (frontendAssetsChanged) {
    const shaOutput = checked("node", ["--test", "tests/frontend-asset-cache-integrity.test.cjs"]);
    process.stdout.write(shaOutput);
    console.log("PASS frontend resource Git SHA synchronization");
  } else {
    console.log("SKIP frontend resource Git SHA synchronization: no frontend source files changed");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error((error.exitCode === 78 ? "ENVIRONMENT_BLOCKED: " : "PREFLIGHT_FAILED: ") + error.message);
    process.exitCode = error.exitCode || 1;
  }
}
