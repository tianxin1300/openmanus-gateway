#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const canary = process.env.SECRET_CANARY;
if (!canary || canary.length < 32) {
  console.error('FAIL: SECRET_CANARY is missing or too short; refusing to publish outputs.');
  process.exit(2);
}
const args = process.argv.slice(2);
const marker = args.indexOf('--paths');
if (marker < 0 || marker === args.length - 1) {
  console.error('FAIL: --paths requires at least one path; refusing to publish outputs.');
  process.exit(2);
}
const needle = Buffer.from(canary, 'utf8');
const leaks = [];
let scanned = 0;
function scanFile(file) {
  let data;
  try { data = fs.readFileSync(file); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  scanned += 1;
  if (data.indexOf(needle) !== -1) leaks.push(file);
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
