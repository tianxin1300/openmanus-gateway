'use strict';
const { test, expect } = require('@playwright/test');

// L2 only: the browser opens the real Pages branch preview. No Worker API is mocked.
// Viewport profiles are emulation, not proof of physical-device keyboard/touch behavior.
async function mobileCase(id, input, operation, expected, failureRule, run) {
  console.log("CASE " + id + " | input=" + JSON.stringify(input) + " | operation=" + operation + " | expected=" + expected + " | fail-if=" + failureRule);
  await run();
}

test('WB3-MOBILE-001: Pages preview serves the real document', async ({ page }) => {
  await mobileCase('WB3-MOBILE-001',{url:'/'},'GET real Pages preview document','HTTP 200 and visible body','preview is not HTTP 200 or body is absent',async()=>{
    const response=await page.goto('/',{waitUntil:'domcontentloaded'});
    expect(response&&response.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();
  });
});

test('WB3-MOBILE-002: viewport meta opts into device width', async ({ page }) => {
  await mobileCase('WB3-MOBILE-002',{selector:'meta[name=viewport]'},'read real document viewport metadata','width=device-width','viewport metadata missing or fixed to desktop width',async()=>{
    await page.goto('/');
    const content=await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(content||'').toMatch(/width\s*=\s*device-width/i);
  });
});

test('WB3-MOBILE-003: document root does not overflow device width', async ({ page }) => {
  await mobileCase('WB3-MOBILE-003',{viewport:'configured iPhone/iPad profile'},'measure documentElement clientWidth and scrollWidth','scrollWidth <= clientWidth + 1','root introduces horizontal page overflow',async()=>{
    await page.goto('/');
    const dimensions=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport+1);
  });
});

test('WB3-MOBILE-004: body does not create a horizontal scroll lane', async ({ page }) => {
  await mobileCase('WB3-MOBILE-004',{viewport:'configured iPhone/iPad profile'},'measure body scrollWidth against window.innerWidth','body width <= viewport + 1','body content exceeds device width',async()=>{
    await page.goto('/');
    const dimensions=await page.evaluate(()=>({viewport:window.innerWidth,body:document.body.scrollWidth}));
    expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport+1);
  });
});

test('WB3-MOBILE-005: workbench open control is present and reachable', async ({ page }) => {
  await mobileCase('WB3-MOBILE-005',{selector:'#wb-open'},'locate control and measure its rendered bounds','one visible control fully inside viewport','control absent, hidden, or clipped outside viewport',async()=>{
    await page.goto('/');
    const open=page.locator('#wb-open');
    await expect(open).toHaveCount(1);
    const rect=await open.boundingBox();
    expect(rect).not.toBeNull();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x+rect.width).toBeLessThanOrEqual(await page.evaluate(()=>window.innerWidth)+1);
  });
});

test('WB3-MOBILE-006: workbench root is mounted and width-constrained', async ({ page }) => {
  await mobileCase('WB3-MOBILE-006',{selector:'#wb'},'measure workbench root width and internal scroll width','root and content do not exceed viewport','workbench root or its content forces horizontal overflow',async()=>{
    await page.goto('/');
    const root=page.locator('#wb');
    await expect(root).toHaveCount(1);
    const result=await root.evaluate(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth,viewport:document.documentElement.clientWidth}));
    expect(result.width).toBeLessThanOrEqual(result.viewport+1);
    expect(result.scroll).toBeLessThanOrEqual(Math.max(result.client,result.viewport)+1);
  });
});

test('WB3-MOBILE-007: preview frame is mounted and width-constrained', async ({ page }) => {
  await mobileCase('WB3-MOBILE-007',{selector:'#wb-preview'},'measure preview iframe and parent widths','iframe width <= parent width + 1','preview iframe expands beyond its parent',async()=>{
    await page.goto('/');
    const frame=page.locator('#wb-preview');
    await expect(frame).toHaveCount(1);
    const result=await frame.evaluate(el=>({width:el.getBoundingClientRect().width,parent:el.parentElement.getBoundingClientRect().width}));
    expect(result.width).toBeLessThanOrEqual(result.parent+1);
  });
});

test('WB3-MOBILE-008: primary workbench control has usable touch dimensions', async ({ page }) => {
  await mobileCase('WB3-MOBILE-008',{selector:'#wb-open'},'measure primary open button hit area','width and height >= 28 CSS px','primary control is too small to tap reliably',async()=>{
    await page.goto('/');
    const rect=await page.locator('#wb-open').boundingBox();
    expect(rect).not.toBeNull();
    expect(rect.width).toBeGreaterThanOrEqual(28);
    expect(rect.height).toBeGreaterThanOrEqual(28);
  });
});

test('WB3-MOBILE-009: page can scroll vertically to its final content', async ({ page }) => {
  await mobileCase('WB3-MOBILE-009',{viewport:'configured iPhone/iPad profile'},'scroll window to document bottom and read scroll position','scrollY + innerHeight reaches scrollHeight','bottom content cannot be reached by vertical scrolling',async()=>{
    await page.goto('/');
    const before=await page.evaluate(()=>document.documentElement.scrollHeight);
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    const position=await page.evaluate(()=>({y:window.scrollY,height:document.documentElement.scrollHeight,viewport:window.innerHeight}));
    expect(position.height).toBeGreaterThanOrEqual(before);
    expect(position.y+position.viewport).toBeGreaterThanOrEqual(position.height-2);
  });
});

test('WB3-MOBILE-010: narrow 320px viewport still has no horizontal overflow', async ({ page }) => {
  await mobileCase('WB3-MOBILE-010',{viewport:{width:320,height:720}},'resize real preview page to 320x720 and measure root overflow','scrollWidth <= clientWidth + 1','narrow viewport produces horizontal overflow',async()=>{
    await page.setViewportSize({width:320,height:720});
    await page.goto('/');
    const dimensions=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport+1);
  });
});
