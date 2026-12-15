import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";

const baseUrl = String(process.env.PLAYWRIGHT_BASE_URL || "https://zhineng-et5.pages.dev").replace(/\/$/, "");
const testToken = String(process.env.LIVE_TASK_STATUS_TEST_TOKEN || "").trim();
const requestId = String(process.env.LIVE_TASK_REQUEST_ID || Date.now()).replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 100);
const workerUrl = String(process.env.LIVE_TASK_WORKER_URL || "https://openmanus-gateway.tianxinyuan881.workers.dev").replace(/\/$/, "");
const evidenceDir = "artifacts";
fs.mkdirSync(evidenceDir, { recursive: true });
assert.match(baseUrl, /^https:\/\//, "PLAYWRIGHT_BASE_URL must be HTTPS");
if (!testToken) {
  process.stderr.write("ENVIRONMENT_BLOCKED: configure LIVE_TASK_STATUS_TEST_TOKEN as a repository Actions secret for a real authenticated browser session.\\n");
  process.exit(78);
}

const prompt = "请用中文完成一篇不少于2200个汉字的长文，主题是“普通人如何建立可靠的数字工作系统”。必须写完整正文，包含目标管理、知识整理、任务执行、自动化边界、隐私安全、风险控制、实践步骤和结论。请给出具体例子，不要只列提纲，不要提前结束。";
// Forward the browser's real authenticated request to the production Worker. Pause only the
// transport after the first real task_created event so the 30-second idle indicator is observable;
// no SSE event is fabricated or altered.
let idlePauseMs = 0;
const tlsDir = fs.mkdtempSync(path.join(os.tmpdir(), "live-task-proxy-tls-"));
const tlsKeyPath = path.join(tlsDir, "key.pem");
const tlsCertPath = path.join(tlsDir, "cert.pem");
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", tlsKeyPath, "-out", tlsCertPath, "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-days", "1"], { stdio: "ignore" });
const proxyServer = https.createServer({ key: fs.readFileSync(tlsKeyPath), cert: fs.readFileSync(tlsCertPath) }, async (req, res) => {
  const origin = req.headers.origin || "https://zhineng-et5.pages.dev";
  const corsHeaders = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] || "authorization,content-type",
    "Vary": "Origin"
  };
  if (req.method === "OPTIONS") { res.writeHead(204, corsHeaders); res.end(); return; }
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const headers = { "Content-Type": req.headers["content-type"] || "application/json", "Accept": req.headers.accept || "text/event-stream", "Origin": origin };
    for (const key of ["authorization", "cookie", "x-request-id"]) if (req.headers[key]) headers[key] = req.headers[key];
    const upstream = await fetch(workerUrl + "/v1/chat/completions", { method: "POST", headers, body: Buffer.concat(chunks) });
    res.writeHead(upstream.status, { ...corsHeaders, "Content-Type": upstream.headers.get("content-type") || "application/json", "Cache-Control": "no-cache, no-transform" });
    if (!upstream.body) { res.end(); return; }
    const reader = upstream.body.getReader(), decoder = new TextDecoder();
    let pending = "", paused = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (paused) { res.write(text); continue; }
      pending += text;
      const marker = pending.indexOf("event: task_created");
      const boundary = marker >= 0 ? pending.indexOf("\n\n", marker) : -1;
      if (boundary >= 0) {
        res.write(pending.slice(0, boundary + 2));
        pending = pending.slice(boundary + 2);
        paused = true;
        const pauseStarted = Date.now();
        await new Promise(resolve => setTimeout(resolve, 45000));
        idlePauseMs = Date.now() - pauseStarted;
        if (pending) res.write(pending);
        pending = "";
      } else if (pending.length > 131072) { res.write(pending); pending = ""; }
    }
    if (pending) res.write(pending);
    res.end();
  } catch (error) {
    if (!res.headersSent) res.writeHead(502, { ...corsHeaders, "Content-Type": "text/plain" });
    res.end("production Worker proxy failed: " + String(error?.message || error).slice(0, 200));
  }
});
await new Promise(resolve => proxyServer.listen(0, "127.0.0.1", resolve));
const proxyUrl = "https://127.0.0.1:" + proxyServer.address().port + "/v1/chat/completions";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  ignoreHTTPSErrors: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
});
const page = await context.newPage();
await page.route("**/v1/chat/completions", route => route.continue({ url: proxyUrl }));
const chatResponses = [];
page.on("response", async response => {
  if (!response.url().includes("/v1/chat/completions") || response.request().method() !== "POST") return;
  try { chatResponses.push({ status: response.status(), contentType: response.headers()["content-type"] || "", body: await response.body() }); }
  catch (error) { chatResponses.push({ status: response.status(), error: String(error?.message || error) }); }
});

try {
  // Seed the same-origin session before the first document script reads localStorage.
  await page.addInitScript(token => {
    localStorage.setItem("openmanus_token", token);
  }, testToken);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator("#inp").waitFor({ state: "visible", timeout: 30000 });
  assert.equal(await page.locator("#auth-mask").isVisible().catch(() => false), false, "existing scoped test token must authenticate the real Pages browser session");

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
  await page.screenshot({ path: path.join(evidenceDir, "01-task-created.png"), fullPage: false });
  await page.evaluate(() => {
    window.__omTaskIdleWarningSeen = false;
    const target = document.querySelector("#task-live-text");
    new MutationObserver(() => {
      if (target?.textContent?.includes("超过 30 秒无进展，正在检查")) window.__omTaskIdleWarningSeen = true;
    }).observe(target, { childList: true, characterData: true, subtree: true });
  });

  await page.waitForFunction(() => window.__omTaskIdleWarningSeen === true, null, { timeout: 55000 });
  const idleWarningText = await page.locator("#task-live-text").innerText();
  assert.match(idleWarningText, /超过 30 秒无进展，正在检查/);
  await page.screenshot({ path: path.join(evidenceDir, "02-no-progress-warning.png"), fullPage: false });

  await page.waitForFunction(() => {
    const panel = document.querySelector("#task-live-panel");
    return panel && /任务完成，共\s*\d+\s*字/.test(panel.innerText);
  }, null, { timeout: 300000 });
  await page.screenshot({ path: path.join(evidenceDir, "03-task-done.png"), fullPage: false });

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
    if (/^(task_|model_|token_)/.test(type)) events.push({ type, task_id: value.task_id || "", server_time: value.server_time || "", provider: value.provider || "", model: value.model || "", attempt: value.attempt || 0, error_code: value.error_code ?? null, duration_ms: value.duration_ms ?? null, total_chars: value.total_chars ?? value.chars_written ?? null });
    const delta = value.choices?.[0]?.delta?.content;
    if (typeof delta === "string") output += delta;
  }
  const done = events.findLast(x => x.type === "task_done");
  assert.ok(done, "real browser request must receive task_done");
  const outputChars = Array.from(output).length;
  assert.ok(outputChars >= 2000, "real browser task must return at least 2000 characters; got " + outputChars);
  assert.equal(Number(done.total_chars), outputChars, "task_done count must equal the actual streamed result character count");
  assert.equal(events[0]?.type, "task_created", "first real browser status must be task_created");
  assert.equal(events[1]?.type, "task_queued", "task_queued must immediately follow task_created");
  const realTaskId = events[0]?.task_id;
  assert.ok(realTaskId, "first status event must include task_id");
  assert.ok(Number.isFinite(Date.parse(events[0]?.server_time || "")), "first status event must include a valid server_time");
  assert.ok(events.every(x => x.task_id === realTaskId && Number.isFinite(Date.parse(x.server_time || ""))), "all real status events must retain the same task_id and server_time");
  const progress = events.filter(x => x.type === "token_progress");
  assert.ok(progress.length >= 10, "real browser stream must receive 200-character progress events");
  progress.forEach((event, index) => assert.equal(event.total_chars, (index + 1) * 200, "progress count must advance by 200"));
  const idleWarningSeen = await page.evaluate(() => window.__omTaskIdleWarningSeen === true);
  assert.ok(idleWarningSeen, "UI must show the 30-second no-progress warning during the real SSE transport pause");
  assert.ok(idlePauseMs >= 30000, "proxy must pause only after the real task_created event for at least 30 seconds");

  const starts = events.filter(x => x.type === "model_start");
  assert.ok(starts.length >= 2, "long task must show a real model change in the live event stream");
  assert.ok(starts.every(x => x.provider && x.model && x.attempt >= 1), "each model_start must expose provider, model, and attempt number");
  await panel.waitFor({ state: "visible" });
  const timelineText = await panel.innerText();
  assert.match(timelineText, /正在调用/);
  for (const start of starts) {
    assert.ok(timelineText.includes(start.provider), "model switch row must show provider " + start.provider);
    assert.ok(timelineText.includes(start.model), "model switch row must show model " + start.model);
    assert.ok(timelineText.includes("第 " + start.attempt + " 次尝试"), "model switch row must show attempt number " + start.attempt);
  }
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

  const evidence = {
    result: "PASS",
    page: baseUrl,
    viewport: "iPhone-sized 390x844",
    task_id: realTaskId,
    task_created_server_time: events[0].server_time,
    first_status_ms: firstStatusMs,
    model_attempts: starts,
    event_count: events.length,
    output_chars: outputChars,
    task_done_chars: done.total_chars,
    status_dot_colors: dotColors,
    timeline_contains_model_calls: /正在调用/.test(timelineText),
    idle_warning_seen: idleWarningSeen,
    idle_warning_text: idleWarningText,
    idle_transport_pause_ms: idlePauseMs,
    progress_events: progress.map(x => x.total_chars),
    screenshots: ["01-task-created.png", "02-no-progress-warning.png", "03-task-done.png"]
  };
  fs.writeFileSync(path.join(evidenceDir, "evidence.json"), JSON.stringify(evidence, null, 2) + "\n");
  process.stdout.write(JSON.stringify(evidence, null, 2) + "\n");
} catch (error) {
  process.stderr.write("LIVE_TASK_BROWSER_E2E_FAILED: " + String(error?.message || error).slice(0, 600) + "\n");
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
  await new Promise(resolve => proxyServer.close(resolve));
  fs.rmSync(tlsDir, { recursive: true, force: true });
}
