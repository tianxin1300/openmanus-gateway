import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const baseUrl = String(process.env.PLAYWRIGHT_BASE_URL || "https://zhineng-et5.pages.dev").replace(/\/$/, "");
const testUser = String(process.env.LIVE_TASK_STATUS_TEST_USER || "").trim();
const testPassword = String(process.env.LIVE_TASK_STATUS_TEST_PASSWORD || "");
const requestId = String(process.env.LIVE_TASK_REQUEST_ID || Date.now()).replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 100);
assert.match(baseUrl, /^https:\/\//, "PLAYWRIGHT_BASE_URL must be HTTPS");
if (!testUser || !testPassword) {
  process.stderr.write("ENVIRONMENT_BLOCKED: configure LIVE_TASK_STATUS_TEST_USER and LIVE_TASK_STATUS_TEST_PASSWORD as repository Actions secrets for a real authenticated browser session.\\n");
  process.exit(78);
}

const prompt = "请用中文完成一篇不少于2200个汉字的长文，主题是“普通人如何建立可靠的数字工作系统”。必须写完整正文，包含目标管理、知识整理、任务执行、自动化边界、隐私安全、风险控制、实践步骤和结论。请给出具体例子，不要只列提纲，不要提前结束。";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
});
const page = await context.newPage();
const chatResponses = [];
page.on("response", async response => {
  if (!response.url().includes("/v1/chat/completions") || response.request().method() !== "POST") return;
  try { chatResponses.push({ status: response.status(), contentType: response.headers()["content-type"] || "", body: await response.body() }); }
  catch (error) { chatResponses.push({ status: response.status(), error: String(error?.message || error) }); }
});

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator("#inp").waitFor({ state: "visible", timeout: 30000 });
  if (await page.locator("#auth-mask").isVisible().catch(() => false)) {
    await page.locator("#auth-user").fill(testUser);
    await page.locator("#auth-pw").fill(testPassword);
    await page.locator("#auth-submit").click();
    await page.waitForFunction(() => {
      const mask = document.querySelector("#auth-mask");
      return !mask || mask.hidden || getComputedStyle(mask).display === "none";
    }, null, { timeout: 30000 });
  }
  assert.equal(await page.locator("#auth-mask").isVisible().catch(() => false), false, "dedicated test account must authenticate through the real Pages login form");

  const taskLive = page.locator("#task-live");
  const trigger = page.locator("#task-live-trigger");
  const panel = page.locator("#task-live-panel");
  await page.locator("#inp").fill(prompt);
  const sentAt = Date.now();
  await page.locator("#send").click();

  await taskLive.waitFor({ state: "visible", timeout: 5000 });
  await trigger.click();
  await page.locator(".task-live-event").first().waitFor({ state: "visible", timeout: 3000 });
  const firstStatusMs = Date.now() - sentAt;
  assert.ok(firstStatusMs <= 3000, "first rendered task event must appear within 3 seconds; got " + firstStatusMs + "ms");

  await page.waitForFunction(() => {
    const panel = document.querySelector("#task-live-panel");
    return panel && /任务完成，共\s*\d+\s*字/.test(panel.innerText);
  }, null, { timeout: 300000 });

  const network = chatResponses.findLast(x => x.body);
  assert.ok(network, "browser must have made a real chat request to the Worker");
  assert.equal(network.status, 200, "real Worker chat request must succeed");
  assert.match(network.contentType, /text\/event-stream/i, "browser must receive the real Worker SSE response");

  const raw = Buffer.from(network.body).toString("utf8");
  let output = "";
  const events = [];
  for (const block of raw.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    let eventName = "";
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).trim());
    }
    const joined = data.join("\n");
    if (!joined || joined === "[DONE]") continue;
    let value;
    try { value = JSON.parse(joined); } catch { continue; }
    const type = eventName || value.type || "";
    if (/^(task_|model_|token_)/.test(type)) events.push({ type, task_id: value.task_id || "", provider: value.provider || "", model: value.model || "", error_code: value.error_code ?? null, total_chars: value.total_chars ?? value.chars_written ?? null });
    const delta = value.choices?.[0]?.delta?.content;
    if (typeof delta === "string") output += delta;
  }
  const done = events.findLast(x => x.type === "task_done");
  assert.ok(done, "real browser request must receive task_done");
  const outputChars = output.length;
  assert.ok(outputChars >= 2000, "real browser task must return at least 2000 characters; got " + outputChars);
  assert.equal(Number(done.total_chars), outputChars, "task_done count must equal the actual streamed result character count");

  const starts = events.filter(x => x.type === "model_start");
  assert.ok(starts.length >= 2, "long task must show a real model change in the live event stream");
  await panel.waitFor({ state: "visible" });
  const timelineText = await panel.innerText();
  assert.match(timelineText, /正在调用/);
  assert.ok(starts.some((x, i) => i > 0 && x.model !== starts[0].model), "second model_start must identify a different model");
  const observedStates = await taskLive.evaluate(el => el.dataset.state);
  assert.ok(["running", "retry"].includes(observedStates), "successful task status must remain non-failed in the UI");

  const dotColors = await taskLive.evaluate(el => {
    const dot = el.querySelector("#task-live-dot");
    const result = {};
    for (const [state, expected] of [["running", "rgb(22, 163, 74)"], ["retry", "rgb(234, 179, 8)"], ["failed", "rgb(220, 38, 38)"]]) {
      el.dataset.state = state;
      result[state] = getComputedStyle(dot).backgroundColor;
      if (result[state] !== expected) throw new Error(state + " dot color mismatch: " + result[state]);
    }
    el.dataset.state = "running";
    return result;
  });

  process.stdout.write(JSON.stringify({
    result: "PASS",
    page: baseUrl,
    viewport: "iPhone-sized 390x844",
    task_id: events.find(x => x.type === "task_created")?.task_id || "",
    first_status_ms: firstStatusMs,
    model_attempts: starts,
    event_count: events.length,
    output_chars: outputChars,
    task_done_chars: done.total_chars,
    status_dot_colors: dotColors,
    timeline_contains_model_calls: /正在调用/.test(timelineText)
  }, null, 2) + "\n");
} catch (error) {
  process.stderr.write("LIVE_TASK_BROWSER_E2E_FAILED: " + String(error?.message || error).slice(0, 600) + "\n");
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
