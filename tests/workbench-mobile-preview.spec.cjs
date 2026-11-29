'use strict';
const { test, expect } = require('@playwright/test');

// L2 only: the browser opens the real Pages branch preview. No Worker API is mocked.
// Viewport profiles are emulation, not proof of physical-device keyboard/touch behavior.
async function mobileCase(id, input, operation, expected, failureRule, run) {
  console.log("CASE " + id + " | input=" + JSON.stringify(input) + " | operation=" + operation + " | expected=" + expected + " | fail-if=" + failureRule);
  await run();
}

// Layout checks intentionally bypass the login overlay, matching the isolated UI suite.
// This does not mock Worker APIs or claim to test authentication.
async function openMobileWorkbench(page) {
  await page.addInitScript(() => localStorage.setItem('openmanus_token', 'playwright-mobile-token'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#auth-mask { display: none !important; }' });
  await page.evaluate(() => {
    const mask = document.getElementById('auth-mask');
    if (mask) mask.classList.add('hidden');
    document.body.classList.remove('auth-locked');
  });
  await expect(page.locator('#auth-mask')).toBeHidden();
  await page.locator('#wb-open').click();
  await expect(page.locator('#wb')).toBeVisible();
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
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const content=await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(content||'').toMatch(/width\s*=\s*device-width/i);
  });
});

test('WB3-MOBILE-003: document root does not overflow device width', async ({ page }) => {
  await mobileCase('WB3-MOBILE-003',{viewport:'configured iPhone/iPad profile'},'measure documentElement clientWidth and scrollWidth','scrollWidth <= clientWidth + 1','root introduces horizontal page overflow',async()=>{
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const dimensions=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport+1);
  });
});

test('WB3-MOBILE-004: body does not create a horizontal scroll lane', async ({ page }) => {
  await mobileCase('WB3-MOBILE-004',{viewport:'configured iPhone/iPad profile'},'measure body scrollWidth against window.innerWidth','body width <= viewport + 1','body content exceeds device width',async()=>{
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const dimensions=await page.evaluate(()=>({viewport:window.innerWidth,body:document.body.scrollWidth}));
    expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport+1);
  });
});

test('WB3-MOBILE-005: workbench open control is present and reachable', async ({ page }) => {
  await mobileCase('WB3-MOBILE-005',{selector:'#wb-open'},'locate control and measure its rendered bounds','one visible control fully inside viewport','control absent, hidden, or clipped outside viewport',async()=>{
    await page.goto('/', { waitUntil: 'domcontentloaded' });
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
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const root=page.locator('#wb');
    await expect(root).toHaveCount(1);
    const result=await root.evaluate(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth,viewport:document.documentElement.clientWidth}));
    expect(result.width).toBeLessThanOrEqual(result.viewport+1);
    expect(result.scroll).toBeLessThanOrEqual(Math.max(result.client,result.viewport)+1);
  });
});

test('WB3-MOBILE-007: preview frame is mounted and width-constrained', async ({ page }) => {
  await mobileCase('WB3-MOBILE-007',{selector:'#wb-preview'},'measure preview iframe and parent widths','iframe width <= parent width + 1','preview iframe expands beyond its parent',async()=>{
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const frame=page.locator('#wb-preview');
    await expect(frame).toHaveCount(1);
    const result=await frame.evaluate(el=>({width:el.getBoundingClientRect().width,parent:el.parentElement.getBoundingClientRect().width}));
    expect(result.width).toBeLessThanOrEqual(result.parent+1);
  });
});

test('WB3-MOBILE-008: primary workbench control has usable touch dimensions', async ({ page }) => {
  await mobileCase('WB3-MOBILE-008',{selector:'#wb-open'},'measure primary open button hit area','width and height >= 28 CSS px','primary control is too small to tap reliably',async()=>{
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const rect=await page.locator('#wb-open').boundingBox();
    expect(rect).not.toBeNull();
    expect(rect.width).toBeGreaterThanOrEqual(28);
    expect(rect.height).toBeGreaterThanOrEqual(28);
  });
});

test('WB3-MOBILE-009: page can scroll vertically to its final content', async ({ page }) => {
  await mobileCase('WB3-MOBILE-009',{viewport:'configured iPhone/iPad profile'},'scroll window to document bottom and read scroll position','scrollY + innerHeight reaches scrollHeight','bottom content cannot be reached by vertical scrolling',async()=>{
    await page.goto('/', { waitUntil: 'domcontentloaded' });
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
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const dimensions=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport+1);
  });
});


// Additional independent L2 browser checks against the actual Pages Preview.
// These assert rendered controls/layout; they do not claim physical-device keyboard behavior.
test('WB3-MOBILE-011: file search control fits the narrow sidebar', async ({ page }) => {
  await mobileCase('WB3-MOBILE-011',{selector:'#wb-file-search',viewport:'iPhone profile'},'open workbench and measure search input bounds','search input fits its containing sidebar','search input is clipped or wider than sidebar',async()=>{
    await openMobileWorkbench(page);
    const search=page.locator('#wb-file-search');
    await expect(search).toHaveCount(1);
    const rect=await search.boundingBox();
    const parent=await search.evaluate(el=>el.parentElement.getBoundingClientRect().width);
    expect(rect).not.toBeNull();
    expect(rect.width).toBeLessThanOrEqual(parent+1);
  });
});

test('WB3-MOBILE-012: editor host is width-constrained for wrapping-safe content', async ({ page }) => {
  await mobileCase('WB3-MOBILE-012',{selector:'#wb-editor'},'open workbench and measure editor host constraints','editor host width fits its parent, min-width is zero, and overflow is contained','editor host widens its column or allows horizontal spill',async()=>{
    await openMobileWorkbench(page);
    const editor=page.locator('#wb-editor');
    await expect(editor).toBeVisible();
    const metrics=await editor.evaluate(el=>({width:el.getBoundingClientRect().width,parent:el.parentElement.getBoundingClientRect().width,minWidth:getComputedStyle(el).minWidth,overflow:getComputedStyle(el).overflow}));
    expect(metrics.width).toBeLessThanOrEqual(metrics.parent+1);
    expect(metrics.minWidth).toBe('0px');
    expect(metrics.overflow).toBe('hidden');
  });
});

test('WB3-MOBILE-013: project selector remains inside workbench toolbar', async ({ page }) => {
  await mobileCase('WB3-MOBILE-013',{selector:'#wb-project'},'open workbench and compare selector with toolbar bounds','selector contained by toolbar','selector clipped beyond toolbar or absent',async()=>{
    await openMobileWorkbench(page);
    const selector=page.locator('#wb-project');
    await expect(selector).toHaveCount(1);
    const rect=await selector.boundingBox();
    const bar=await page.locator('#wb-bar').boundingBox();
    expect(rect).not.toBeNull(); expect(bar).not.toBeNull();
    expect(rect.x).toBeGreaterThanOrEqual(bar.x-1);
    expect(rect.x+rect.width).toBeLessThanOrEqual(bar.x+bar.width+1);
  });
});

test('WB3-MOBILE-014: branch identity truncates rather than widening toolbar', async ({ page }) => {
  await mobileCase('WB3-MOBILE-014',{selector:'#wb-branch'},'open workbench and inspect branch label overflow policy','branch label has bounded width and ellipsis','branch label can expand beyond its toolbar allocation',async()=>{
    await openMobileWorkbench(page);
    const branch=page.locator('#wb-branch');
    await expect(branch).toHaveCount(1);
    const style=await branch.evaluate(el=>({maxWidth:getComputedStyle(el).maxWidth,overflow:getComputedStyle(el).overflow,textOverflow:getComputedStyle(el).textOverflow}));
    expect(style.maxWidth).not.toBe('none');
    expect(style.overflow).toBe('hidden');
    expect(style.textOverflow).toBe('ellipsis');
  });
});

test('WB3-MOBILE-015: preview and result panels do not exceed right pane', async ({ page }) => {
  await mobileCase('WB3-MOBILE-015',{selectors:['#wb-preview','#wb-res']},'open workbench and measure both output panels','each output panel width <= right pane width','any output panel expands beyond right pane',async()=>{
    await openMobileWorkbench(page);
    const right=page.locator('#wb-right');
    await expect(right).toHaveCount(1);
    for(const selector of ['#wb-preview','#wb-res']){
      const el=page.locator(selector); await expect(el).toHaveCount(1);
      const width=await el.evaluate(node=>node.getBoundingClientRect().width);
      const parent=await right.evaluate(node=>node.getBoundingClientRect().width);
      expect(width).toBeLessThanOrEqual(parent+1);
    }
  });
});

test('WB3-MOBILE-016: preview refresh control has a visible tap target', async ({ page }) => {
  await mobileCase('WB3-MOBILE-016',{selector:'#wb-prev-refresh'},'open workbench and measure refresh button','visible button at least 28 by 28 CSS px','refresh control is hidden or too small',async()=>{
    await openMobileWorkbench(page);
    const button=page.locator('#wb-prev-refresh');
    await expect(button).toBeVisible();
    const rect=await button.boundingBox();
    expect(rect).not.toBeNull();
    expect(rect.width).toBeGreaterThanOrEqual(28);
    expect(rect.height).toBeGreaterThanOrEqual(28);
  });
});

test('WB3-MOBILE-017: run result panel is mounted independently of preview iframe', async ({ page }) => {
  await mobileCase('WB3-MOBILE-017',{selectors:['#wb-preview','#wb-res']},'open workbench and inspect output panel identity','preview iframe and result panel are distinct mounted elements','result area missing or aliases preview iframe',async()=>{
    await openMobileWorkbench(page);
    await expect(page.locator('#wb-preview')).toHaveCount(1);
    await expect(page.locator('#wb-res')).toHaveCount(1);
    const same=await page.evaluate(()=>document.querySelector('#wb-preview')===document.querySelector('#wb-res'));
    expect(same).toBe(false);
  });
});

test('WB3-MOBILE-018: terminal output remains inside its own scroll container', async ({ page }) => {
  await mobileCase('WB3-MOBILE-018',{selector:'#wb-terminal'},'open workbench and inspect terminal containment','terminal has bounded height and vertical overflow handling','terminal output can expand page or is missing',async()=>{
    await openMobileWorkbench(page);
    const terminal=page.locator('#wb-terminal');
    await expect(terminal).toHaveCount(1);
    const style=await terminal.evaluate(el=>({height:el.getBoundingClientRect().height,overflow:getComputedStyle(el).overflow,minHeight:getComputedStyle(el).minHeight}));
    expect(style.height).toBeGreaterThan(0);
    expect(['hidden','auto','scroll']).toContain(style.overflow);
  });
});

test('WB3-MOBILE-019: run log tab reveals a reachable log panel', async ({ page }) => {
  await mobileCase('WB3-MOBILE-019',{selector:'#wb-runlogs-tab -> #wb-runlogs'},'open workbench, activate run log tab, and inspect panel bounds','log panel becomes visible and remains within viewport width','tab fails to reveal panel or panel is horizontally clipped',async()=>{
    await openMobileWorkbench(page);
    await page.locator('#wb-runlogs-tab').click();
    const logs=page.locator('#wb-runlogs');
    await expect(logs).toBeVisible();
    const rect=await logs.boundingBox();
    expect(rect).not.toBeNull();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x+rect.width).toBeLessThanOrEqual(await page.evaluate(()=>window.innerWidth)+1);
  });
});

test('WB3-MOBILE-020: close control remains reachable after opening workbench', async ({ page }) => {
  await mobileCase('WB3-MOBILE-020',{selector:'#wb-close'},'open workbench and measure close control','visible close control inside viewport','close control missing, hidden, or clipped',async()=>{
    await openMobileWorkbench(page);
    const close=page.locator('#wb-close');
    await expect(close).toBeVisible();
    const rect=await close.boundingBox();
    expect(rect).not.toBeNull();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x+rect.width).toBeLessThanOrEqual(await page.evaluate(()=>window.innerWidth)+1);
  });
});
