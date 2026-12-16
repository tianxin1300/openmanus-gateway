const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const studio = fs.readFileSync(path.join(root, "frontend/studio.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "frontend/studio-components.css"), "utf8");

test("GitHub connect control is a native button with an explicit button type and stable id", () => {
  assert.match(studio, /ghAppConnectButton\s*=\s*el\("button"/);
  assert.match(studio, /ghAppConnectButton\.id\s*=\s*"om-github-connect"/);
  assert.match(studio, /ghAppConnectButton\.type\s*=\s*"button"/);
});

test("GitHub connect control handles touchend and click without double activation", () => {
  assert.match(studio, /addEventListener\("click",\s*activateGitHubConnect\)/);
  assert.match(studio, /addEventListener\("touchend",\s*activateGitHubConnect,\s*\{\s*passive:\s*false\s*\}\)/);
  assert.match(studio, /event\.preventDefault\(\)/);
  assert.match(studio, /ghAppLastTouchAt/);
  assert.match(studio, /正在连接 GitHub/);
  assert.match(studio, /aria-busy/);
});

test("GitHub connect touch target disables selection and uses manipulation touch action", () => {
  assert.match(styles, /#om-github-connect\.om-github-connect-button[\s\S]*?-webkit-user-select:\s*none/);
  assert.match(styles, /user-select:\s*none/);
  assert.match(styles, /touch-action:\s*manipulation/);
  assert.match(styles, /#om-github-connect\.om-github-connect-button:active/);
  assert.match(styles, /min-height:\s*30px/);
  assert.match(styles, /#om-github-connect\.om-github-connect-button::before[\s\S]*?inset:\s*-7px 0/);
  assert.match(styles, /#om-github-connect\.om-github-connect-button[\s\S]*?overflow:\s*visible/);
});


test("successful repository save collapses the picker and reports a two-second saved notice", () => {
  assert.match(studio, /ghAppSelected\s*=\s*Array\.isArray\(result\.selected_repository_ids\)/);
  assert.match(studio, /ghAppUpdateButtonLabel\(\)/);
  assert.match(studio, /ghAppConnectButton\.setAttribute\("aria-expanded",\s*"false"\)/);
  assert.match(studio, /if \(ghAppPanel\) ghAppPanel\.hidden = true/);
  assert.match(studio, /ghAppShowSavedNotice\(ghAppSelected\.length\)/);
  assert.match(studio, /"已保存 " \+ count \+ " 个仓库"/);
  assert.match(studio, /setTimeout\(function \(\) \{[\s\S]*?ghAppSavedNotice\.hidden = true;[\s\S]*?\}, 2000\)/);
  assert.doesNotMatch(studio, /ghAppMessage\("已保存 "[\s\S]*?return ghAppRefresh\(true\)/);
});

test("the collapsed GitHub repository label toggles the picker open and closed", () => {
  assert.match(studio, /ghAppPanel\.hidden = !ghAppPanel\.hidden/);
  assert.match(studio, /ghAppConnectButton\.setAttribute\("aria-expanded", ghAppPanel\.hidden \? "false" : "true"\)/);
  assert.match(studio, /ghAppUpdateButtonLabel\(\)/);
  assert.match(studio, /function ghAppUpdateButtonLabel\(\)[\s\S]*?"GitHub 仓库 " \+ selectedCount/);
  assert.doesNotMatch(studio, /om-github-count-badge/);
});

test("composer toolbar is a swipeable single row and keeps each control at its full width", () => {
  assert.match(styles, /#composer-toolbar\.composer-toolbar[\s\S]*?flex-wrap:\s*nowrap !important/);
  assert.match(styles, /overflow-x:\s*auto !important/);
  assert.match(styles, /#composer-toolbar #om-code-bar > \*[\s\S]*?flex:\s*0 0 auto !important/);
  assert.match(styles, /#composer-toolbar \.intent-router-controls[\s\S]*?display:\s*inline-flex !important/);
  assert.match(styles, /#composer-toolbar \.om-hint[\s\S]*?display:\s*none !important/);
  assert.match(styles, /#composer-toolbar #intent-mode-switch > button[\\s\\S]*?background:\\s*var\\(--om-surface-2\\) !important[\\s\\S]*?color:\\s*var\\(--om-ink\\) !important/);
  assert.match(styles, /#composer-toolbar #intent-mode-switch > button\\[aria-pressed="true"\\][\\s\\S]*?background:\\s*var\\(--om-surface-3\\) !important/);
  assert.match(styles, /#composer-toolbar #intent-mode-switch > button[\\s\\S]*?border:\\s*1px solid var\\(--om-border-strong\\) !important/);
  assert.match(studio, /"GitHub 仓库 " \+ selectedCount/);
  assert.doesNotMatch(studio, /om-github-count-badge/);
});

test("GitHub repository button keeps the 44px touch target without enlarging its visual height", () => {
  assert.match(styles, /#om-github-connect\.om-github-connect-button[\s\S]*?min-height:\s*30px/);
  assert.match(styles, /#om-github-connect\.om-github-connect-button::before[\s\S]*?inset:\s*-7px 0/);
  assert.match(styles, /touch-action:\s*manipulation/);
  assert.match(styles, /-webkit-user-select:\s*none/);
});
