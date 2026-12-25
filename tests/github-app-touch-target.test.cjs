const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const studio = fs.readFileSync(path.join(root, "frontend/studio.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "frontend/studio-components.css"), "utf8");


test("GitHub repository state is fetched on every composer initialization, independent of callback query parameters", () => {
  assert.ok(studio.includes("function ghAppResumeAfterInstall()"));
  assert.ok(studio.includes("return ghAppRefresh(false, false)"));
  assert.ok(studio.includes('api("/api/github/app/status", { cache: "no-store", rawUnauthorized: true })'));
  assert.ok(studio.includes("document.body.appendChild(ghAppBackdrop);\n    document.body.appendChild(ghAppPanel);\n    ghAppResumeAfterInstall();"));
  assert.ok(studio.includes("mountGitHubApp(bar)"));
  assert.ok(!studio.includes("github_app=connected"));
});
test("GitHub connect control is a native button with an explicit button type and stable id", () => {
  assert.match(studio, /ghAppConnectButton\s*=\s*el\("button"/);
  assert.match(studio, /ghAppConnectButton\.id\s*=\s*"om-github-connect"/);
  assert.match(studio, /ghAppConnectButton\.type\s*=\s*"button"/);
});

test("GitHub connect control uses one native click activation", () => {
  assert.ok(studio.includes('addEventListener("click", activateGitHubConnect)'));
  assert.ok(!studio.includes('addEventListener("touchend", activateGitHubConnect'));
  assert.ok(!studio.includes("event.preventDefault()") && !studio.includes("ghAppLastTouchAt"));
  assert.ok(studio.includes("正在连接 GitHub"));
  assert.ok(studio.includes("aria-busy"));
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

test("composer keeps one live GitHub status row and moves all controls into the plus menu", () => {
  const index = fs.readFileSync(path.join(root, "frontend/index.html"), "utf8");
  const visual = fs.readFileSync(path.join(root, "frontend/visual-system.css"), "utf8");
  const status = index.indexOf('id="composer-github-status"');
  const menu = index.indexOf('<div id="composer-tools-menu"');
  const toolbar = index.indexOf('id="composer-toolbar"');
  assert.ok(status >= 0 && menu > status && toolbar > menu);
  assert.ok(index.includes('id="composer-tools-toggle"'));
  assert.ok(index.includes('id="composer-tools-menu" class="composer-tools-menu" hidden'));
  assert.ok(index.includes('id="loc-toggle"') && index.indexOf('id="loc-toggle"') > menu);
  assert.ok(index.includes('id="mic"') && index.indexOf('id="mic"') > menu);
  assert.ok(visual.includes(".composer-tools-menu[hidden]"));
  assert.ok(visual.includes('.composer-github-status[data-state="connected"] .composer-github-dot'));
  assert.ok(studio.includes("function initComposerToolsMenu()"));
});
test("GitHub repository button keeps the 44px touch target without enlarging its visual height", () => {
  assert.match(styles, /#om-github-connect\.om-github-connect-button[\s\S]*?min-height:\s*30px/);
  assert.match(styles, /#om-github-connect\.om-github-connect-button::before[\s\S]*?inset:\s*-7px 0/);
  assert.match(styles, /touch-action:\s*manipulation/);
  assert.match(styles, /-webkit-user-select:\s*none/);
});
