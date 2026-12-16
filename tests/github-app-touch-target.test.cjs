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
  assert.match(styles, /min-height:\s*44px/);
});


test("successful repository save collapses the picker and reports a two-second saved notice", () => {
  assert.match(studio, /ghAppSelected\s*=\s*Array\.isArray\(result\.selected_repository_ids\)/);
  assert.match(studio, /ghAppConnectButton\.textContent\s*=\s*ghAppButtonLabel\(\)/);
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
  assert.match(studio, /ghAppConnectButton\.textContent = ghAppButtonLabel\(\)/);
  assert.match(studio, /function ghAppButtonLabel\(\)[\s\S]*?return "GitHub 仓库 · 已选 " \+ ghAppSelected\.length \+ " 个"/);
});
