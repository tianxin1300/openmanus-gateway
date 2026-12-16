const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "frontend/index.html"), "utf8");
const messageStyles = fs.readFileSync(path.join(root, "frontend/visual-system.css"), "utf8");
const composerStyles = fs.readFileSync(path.join(root, "frontend/studio-components.css"), "utf8");

test("assistant action row uses text-only labels for copy, read, translate, feedback, save and regenerate", () => {
  for (const label of ['mk("复制"', 'mk("朗读"', 'mk("翻译"', 'mk("重新生成"', 'mk("对"', 'mk("错"']) {
    assert.ok(html.includes(label), `missing text-only action: ${label}`);
  }
  assert.match(html, /x\.className = "fb-btn"; x\.textContent = "存资料"/);
  assert.doesNotMatch(html, /mk\("👍 对"|mk\("👎 错"|textContent = "📚 存资料"/);
  assert.match(html, /speakBtn\.textContent = "朗读"/);
  assert.match(html, /btn\.textContent = "翻译中…"/);
  assert.match(html, /tg\.textContent = "导出"/);
});

test("message action buttons and export toggle share neutral compact styles with a darker neutral selected state", () => {
  assert.match(messageStyles, /#msgs \.assistant \.tools button,[\s\S]*?#msgs \.assistant \.exp-row \.exp-toggle/);
  assert.match(messageStyles, /height: 30px !important/);
  assert.match(messageStyles, /background: #f3f4f6 !important/);
  assert.match(messageStyles, /color: #6b7280 !important/);
  assert.match(messageStyles, /button\.fb-btn\.on\.bad[\s\S]*?background: #d1d5db !important/);
  assert.match(messageStyles, /box-shadow: none !important/);
  assert.doesNotMatch(html, /\.fb-btn\.on\.ok\{background:#e1f3e4|\.fb-btn\.on\.bad\{background:#fde8e6/);
});

test("composer toolbar buttons share neutral dimensions and neutralize active/recording states", () => {
  assert.match(composerStyles, /\.composer-toolbar button,[\s\S]*?\.composer-toolbar select/);
  assert.match(composerStyles, /height: 30px !important/);
  assert.match(composerStyles, /min-height: 30px !important/);
  assert.match(composerStyles, /border-radius: 9px !important/);
  assert.match(composerStyles, /background: #f3f4f6 !important/);
  assert.match(composerStyles, /\.composer-toolbar button\.rec/);
  assert.match(composerStyles, /background: #e5e7eb !important/);
  assert.match(composerStyles, /#om-github-connect \.om-github-count-badge[\s\S]*?background: #d1d5db !important/);
  assert.match(composerStyles, /#om-github-connect\.om-github-connect-button::before[\s\S]*?inset: -7px 0/);
  assert.match(composerStyles, /touch-action: manipulation/);
  assert.match(composerStyles, /-webkit-user-select: none/);
  assert.match(html, /visual-system\.css\?v=20261216-minimal1/);
  assert.match(html, /studio-components\.css\?v=20261216-minimal1/);
});

test("iPad composer toolbar hides the empty code-project selector and keeps Direct/Plan active state neutral", () => {
  assert.match(composerStyles, /#om-code-project\\[hidden\\]\\s*\\{\\s*display:\\s*none\\s*!important;/);
  assert.match(composerStyles, /\\.composer-toolbar #intent-mode-switch > button\\s*\\{[\\s\\S]*?height: 30px !important;[\\s\\S]*?border-radius: 9px !important;[\\s\\S]*?background: #f3f4f6 !important;[\\s\\S]*?font-size: 12px !important;/);
  assert.match(composerStyles, /\\.composer-toolbar #intent-mode-switch > button\\[aria-pressed="true"\\][\\s\\S]*?background: #e5e7eb !important;[\\s\\S]*?color: #4b5563 !important;/);
});

test("iPad composer toolbar hides the empty code-project selector and keeps Direct/Plan active state neutral", () => {
  assert.ok(composerStyles.includes("#om-code-project[hidden] {\n  display: none !important;"));
  assert.ok(composerStyles.includes(".composer-toolbar #intent-mode-switch > button {"));
  assert.ok(composerStyles.includes("border-radius: 9px !important;"));
  assert.ok(composerStyles.includes(".composer-toolbar #intent-mode-switch > button[aria-pressed=\"true\"]"));
  assert.ok(composerStyles.includes("background: #e5e7eb !important;"));
});
