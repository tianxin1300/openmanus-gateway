import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "@playwright/test";

const baseUrl = String(process.env.PLAYWRIGHT_BASE_URL || "").trim().replace(/\/$/, "");
assert.match(baseUrl, /^https:\/\//, "PLAYWRIGHT_BASE_URL must be an HTTPS Pages preview URL");
const out = "artifacts/ipad-chat-scroll";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
const context = await browser.newContext({
  viewport: { width: 810, height: 1080 },
  screen: { width: 810, height: 1080 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  isLandscape: false,
  userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
try {
  const response = await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  assert.equal(response?.status(), 200, "Pages preview must return HTTP 200");
  await page.locator("#msgs").waitFor({ state: "attached", timeout: 20000 });
  await page.waitForTimeout(1200);

  const seed = await page.evaluate(() => {
    const authMask = document.querySelector("#auth-mask");
    if (authMask) authMask.style.display = "none";
    const scroller = document.querySelector("#msgs");
    if (!scroller) throw new Error("#msgs missing");
    scroller.replaceChildren();
    const row = document.createElement("div");
    row.className = "row assistant";
    const bubble = document.createElement("div");
    bubble.className = "bub";
    const heading = document.createElement("h3");
    heading.textContent = "长消息滚动测试（约 2200 字）";
    bubble.append(heading);
    const paragraph = document.createElement("p");
    const sentence = "这是一段用于验证 iPad 竖向对话列表滚动的测试内容，应该随页面正常上下移动，不得被固定高度或 flex 布局撑开。";
    const longText = sentence.repeat(40);
    paragraph.textContent = longText;
    paragraph.dataset.testLongMessage = "true";
    bubble.append(paragraph);
    const card = document.createElement("div");
    card.className = "art-card";
    card.dataset.artifactId = "digital-working-system";
    card.style.cssText = "display:block;margin-top:18px;padding:18px;border:1px solid var(--line,#888);border-radius:14px;min-height:180px";
    const cardTitle = document.createElement("strong");
    cardTitle.textContent = "digital-working-system";
    const cardDescription = document.createElement("p");
    cardDescription.textContent = "普通人的数字工作系统 · 测试卡片";
    card.append(cardTitle, cardDescription);
    bubble.append(card);
    row.append(bubble);
    scroller.append(row);
    const tail = document.createElement("div");
    tail.style.cssText = "height:900px;padding:24px;opacity:.8";
    tail.textContent = "对话列表底部内容";
    scroller.append(tail);
    return {
      viewport: { width: innerWidth, height: innerHeight, screenWidth: screen.width, screenHeight: screen.height },
      metrics: {
        minHeight: getComputedStyle(scroller).minHeight,
        overflowY: getComputedStyle(scroller).overflowY,
        overscrollBehaviorY: getComputedStyle(scroller).overscrollBehaviorY,
        scrollHeight: scroller.scrollHeight,
        clientHeight: scroller.clientHeight,
        scrollTop: scroller.scrollTop
      },
      longMessageCharacters: Array.from(longText).length,
      cardPresent: !!scroller.querySelector('[data-artifact-id="digital-working-system"]')
    };
  });

  assert.deepEqual(seed.viewport, { width: 810, height: 1080, screenWidth: 810, screenHeight: 1080 }, "must run in portrait 810x1080");
  assert.equal(seed.metrics.minHeight, "0px", "#msgs must compute min-height:0");
  assert.ok(["auto", "scroll"].includes(seed.metrics.overflowY), "#msgs must allow vertical scrolling");
  assert.ok(seed.metrics.scrollHeight > seed.metrics.clientHeight, "long message and artifact card must overflow #msgs");
  assert.ok(seed.longMessageCharacters >= 2200, "test message must contain at least 2200 characters");
  assert.equal(seed.cardPresent, true, "digital-working-system card must be inside #msgs");

  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, configuration: "mobile" });
  const box = await page.locator("#msgs").boundingBox();
  assert.ok(box && box.height > 100, "#msgs must have a visible scroll viewport");
  const x = Math.round(box.x + box.width / 2);
  const topY = Math.round(box.y + Math.min(110, box.height * 0.25));
  const bottomY = Math.round(box.y + box.height - Math.min(110, box.height * 0.25));
  const swipe = async (fromY, toY) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: fromY, id: 1 }] });
    for (let i = 1; i <= 8; i++) {
      const y = Math.round(fromY + (toY - fromY) * i / 8);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id: 1 }] });
      await page.waitForTimeout(18);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(700);
  };

  await page.evaluate(() => { document.querySelector("#msgs").scrollTop = 0; });
  const startTop = await page.locator("#msgs").evaluate(el => el.scrollTop);
  await swipe(bottomY, topY);
  const afterTouchSwipe = await page.locator("#msgs").evaluate(el => el.scrollTop);
  const touchSwipeScrolled = afterTouchSwipe > startTop;

  // Chromium's synthetic touch path is not a faithful iPadOS compositor gesture.
  // Keep the touch attempt as diagnostic, then verify the same scroll container
  // with real browser wheel input so top/bottom reachability is still measured.
  const wheel = async deltaY => {
    await page.mouse.move(x, Math.round(box.y + box.height / 2));
    await page.mouse.wheel(0, deltaY);
    await page.waitForTimeout(500);
  };
  if (!touchSwipeScrolled) await page.locator("#msgs").evaluate(el => { el.scrollTop = 0; });
  await wheel(900);
  const afterWheelDown = await page.locator("#msgs").evaluate(el => el.scrollTop);
  assert.ok(afterWheelDown > 0, "browser scroll input must move #msgs downward");

  let guard = 0;
  while (guard++ < 12) {
    const before = await page.locator("#msgs").evaluate(el => el.scrollTop);
    await wheel(900);
    const after = await page.locator("#msgs").evaluate(el => el.scrollTop);
    if (after >= before && await page.locator("#msgs").evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 2)) break;
  }
  const bottom = await page.locator("#msgs").evaluate(el => ({
    scrollTop: el.scrollTop, maxScrollTop: el.scrollHeight - el.clientHeight,
    atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 2
  }));
  assert.equal(bottom.atBottom, true, "browser scroll input must reach the bottom edge");

  const beforeBottomOverscroll = bottom.scrollTop;
  await wheel(1200);
  const afterBottomOverscroll = await page.locator("#msgs").evaluate(el => el.scrollTop);
  assert.ok(afterBottomOverscroll <= bottom.maxScrollTop + 2, "bottom boundary must clamp without escaping the scroll range");

  await page.evaluate(() => { document.querySelector("#msgs").scrollTop = document.querySelector("#msgs").scrollHeight; });
  let topGuard = 0;
  while (topGuard++ < 12) {
    const before = await page.locator("#msgs").evaluate(el => el.scrollTop);
    await wheel(-900);
    const after = await page.locator("#msgs").evaluate(el => el.scrollTop);
    if (after <= before && after <= 2) break;
  }
  const top = await page.locator("#msgs").evaluate(el => ({ scrollTop: el.scrollTop, atTop: el.scrollTop <= 2 }));
  assert.equal(top.atTop, true, "browser scroll input must reach the top edge");
  await wheel(-1200);
  const afterTopOverscroll = await page.locator("#msgs").evaluate(el => el.scrollTop);
  assert.ok(afterTopOverscroll >= -2, "top boundary must clamp without escaping the scroll range");

  await page.screenshot({ path: out + "/portrait-810x1080-top.png" });
  await page.evaluate(() => { const el=document.querySelector("#msgs"); el.scrollTop=el.scrollHeight; });
  await page.screenshot({ path: out + "/portrait-810x1080-bottom.png" });

  const evidence = {
    result: "PASS",
    preview_url: baseUrl,
    browser: "Playwright Chromium 1.56.1",
    device_profile: "iPad-sized portrait emulation",
    viewport: seed.viewport,
    scroller: "#msgs",
    computed: seed.metrics,
    long_message_characters: seed.longMessageCharacters,
    digital_working_system_card_inside_msgs: seed.cardPresent,
    touch_swipe_scrolled_in_chromium: touchSwipeScrolled,
    wheel_scroll_verified: afterWheelDown > 0,
    reached_bottom: bottom,
    bottom_boundary_scroll_top_before_after: [beforeBottomOverscroll, afterBottomOverscroll],
    reached_top: top,
    top_boundary_scroll_top_after_extra_swipe: afterTopOverscroll,
    page_errors: errors,
    screenshots: [out + "/portrait-810x1080-top.png", out + "/portrait-810x1080-bottom.png"],
    bounce_note: "Chromium emulation verifies browser wheel scrolling and edge clamping; synthetic touch gesture is recorded separately, and native iPadOS rubber-band animation must be confirmed on the physical iPad."
  };
  fs.writeFileSync(out + "/evidence.json", JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify(evidence, null, 2));
} catch (error) {
  await page.screenshot({ path: out + "/failure.png", fullPage: true }).catch(() => {});
  throw error;
} finally {
  await context.close();
  await browser.close();
}
