
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "frontend/index.html"), "utf8");
const messageStyles = fs.readFileSync(path.join(root, "frontend/visual-system.css"), "utf8");
const composerStyles = fs.readFileSync(path.join(root, "frontend/studio-components.css"), "utf8");

test("restore the previous chat action row and remove emoji only from feedback/save", () => {
  for (const label of ['mk("📋 复制"', 'mk("🔊 朗读"', 'mk("🌐 翻译"', 'mk("🔁 重新生成"']) {
    assert.ok(html.includes(label), `missing restored historical action: ${label}`);
  }
  assert.ok(html.includes('mk("对", "这条回答是对的")'));
  assert.ok(html.includes('mk("错", "这条回答是错的：它会记住，下次不再这样回")'));
  assert.ok(html.includes('x.className = "fb-btn"; x.textContent = "存资料"'));
  assert.ok(html.includes('const paint = () => { ok.className = "fb-btn"; bad.className = "fb-btn"; };'));
  assert.doesNotMatch(html, /mk\("👍 对"|mk\("👎 错"|textContent = "📚 存资料"/);
  assert.ok(html.includes('tg.textContent = "💾 导出"'));
  assert.ok(html.includes('speakBtn.textContent = "🔊 朗读"'));
  assert.ok(html.includes('btn.textContent = "🌐 翻译中…"'));
});

test("chat action row uses the pre-minimalist shared tools styling without a global override", () => {
  assert.match(messageStyles, /\.tools button\s*\{/);
  assert.doesNotMatch(messageStyles, /#msgs \.assistant \.tools button/);
  assert.doesNotMatch(messageStyles, /Minimalist assistant message action row/);
});

test("composer toolbar remains unchanged at its existing neutral dimensions", () => {
  assert.match(composerStyles, /\.composer-toolbar button,[\s\S]*?\.composer-toolbar select/);
  assert.match(composerStyles, /height: 30px !important/);
  assert.match(composerStyles, /border-radius: 9px !important/);
  assert.match(composerStyles, /background: #f3f4f6 !important/);
  assert.match(composerStyles, /#om-code-project\[hidden\]/);
  assert.match(composerStyles, /#intent-mode-switch > button\[aria-pressed="true"\]/);
  assert.match(html, /studio-components\.css\?v=20261216-ipad-toolbar2/);
});
