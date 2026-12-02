#!/usr/bin/env node
'use strict';
import fs from 'node:fs';
import path from 'node:path';
const canaries = [...new Set([process.env.SECRET_CANARY, process.env.OPENMANUS_USER_TOKEN, process.env.GH_TOKEN, process.env.OPENROUTER_KEYS, process.env.WORKBENCH_E2E_SECRET, process.env.WORKER_TEST_TOKEN, process.env.BOOTSTRAP_SECRET].filter(value => typeof value === 'string' && value.length >= 16))];
if (!canaries.length) {
  console.error('FAIL: SECRET_CANARY is missing or too short; refusing to publish outputs.');
  process.exit(2);
}
const args = process.argv.slice(2);
const marker = args.indexOf('--paths');
if (marker < 0 || marker === args.length - 1) {
  console.error('FAIL: --paths requires at least one path; refusing to publish outputs.');
  process.exit(2);
}
const needles = canaries.map(value => Buffer.from(value, 'utf8'));
const leaks = [];
let scanned = 0;
function scanFile(file) {
  let data;
  try { data = fs.readFileSync(file); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  scanned += 1;
  if (needles.some(needle => data.indexOf(needle) !== -1)) leaks.push(file);
}
function walk(target) {
  let stat;
  try { stat = fs.lstatSync(target); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) for (const entry of fs.readdirSync(target)) walk(path.join(target, entry));
  else if (stat.isFile()) scanFile(target);
}
try { for (const root of args.slice(marker + 1)) walk(root); }
catch (error) {
  console.error(`FAIL: could not inspect output surface (${error.code || error.name}); refusing to publish outputs.`);
  process.exit(2);
}
if (leaks.length) {
  console.error(`FAIL: secret canary detected in ${leaks.length} output file(s); publication blocked.`);
  for (const file of leaks) console.error(`- ${file}`);
  process.exit(1);
}
console.log(`PASS: secret canary absent from ${scanned} inspected output file(s).`);
