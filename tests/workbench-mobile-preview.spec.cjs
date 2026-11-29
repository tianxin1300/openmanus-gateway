'use strict';
const { test, expect } = require('@playwright/test');

// L2 only: this suite visits the actual branch Pages preview. It does not mock
// Worker APIs and it does not claim that viewport emulation is a physical device.
test('WB3-MOBILE-001: Pages preview serves the real document', async ({ page }) => {
  const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  expect(response && response.status()).toBe(200);
  await expect(page.locator('body')).toBeVisible();
});

test('WB3-MOBILE-002: viewport meta opts into device width', async ({ page }) => {
  await page.goto('/');
  const content = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(content || '').toMatch(/width\s*=\s*device-width/i);
});

test('WB3-MOBILE-003: document root does not overflow the emulated device width', async ({ page }) => {
  await page.goto('/');
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('WB3-MOBILE-004: body does not create a horizontal scroll lane', async ({ page }) => {
  await page.goto('/');
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    body: document.body.scrollWidth
  }));
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('WB3-MOBILE-005: workbench open control is present and reachable', async ({ page }) => {
  await page.goto('/');
  const open = page.locator('#wb-open');
  await expect(open).toHaveCount(1);
  const rect = await open.boundingBox();
  expect(rect).not.toBeNull();
  expect(rect.x).toBeGreaterThanOrEqual(0);
  expect(rect.x + rect.width).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth) + 1);
});

test('WB3-MOBILE-006: workbench root is mounted without forcing page-wide overflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#wb')).toHaveCount(1);
  const result = await page.locator('#wb').evaluate(el => ({
    width: el.getBoundingClientRect().width,
    viewport: document.documentElement.clientWidth,
    overflow: getComputedStyle(el).overflowX
  }));
  expect(result.width).toBeLessThanOrEqual(result.viewport + 1);
  expect(result.overflow).not.toBe('visible');
});

test('WB3-MOBILE-007: preview frame is mounted and width-constrained', async ({ page }) => {
  await page.goto('/');
  const frame = page.locator('#wb-preview');
  await expect(frame).toHaveCount(1);
  const result = await frame.evaluate(el => ({
    width: el.getBoundingClientRect().width,
    parent: el.parentElement.getBoundingClientRect().width
  }));
  expect(result.width).toBeLessThanOrEqual(result.parent + 1);
});

test('WB3-MOBILE-008: visible primary controls have usable touch dimensions', async ({ page }) => {
  await page.goto('/');
  const sizes = await page.locator('button:visible').evaluateAll(nodes =>
    nodes.slice(0, 20).map(node => {
      const r = node.getBoundingClientRect();
      return { width: r.width, height: r.height, text: (node.innerText || '').trim() };
    })
  );
  expect(sizes.length).toBeGreaterThan(0);
  for (const item of sizes) {
    expect(item.width, item.text).toBeGreaterThanOrEqual(28);
    expect(item.height, item.text).toBeGreaterThanOrEqual(28);
  }
});

test('WB3-MOBILE-009: page can scroll vertically to its final content', async ({ page }) => {
  await page.goto('/');
  const before = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const position = await page.evaluate(() => ({
    y: window.scrollY,
    height: document.documentElement.scrollHeight,
    viewport: window.innerHeight
  }));
  expect(position.height).toBeGreaterThanOrEqual(before);
  expect(position.y + position.viewport).toBeGreaterThanOrEqual(position.height - 2);
});

test('WB3-MOBILE-010: narrow 320px viewport still has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport + 1);
});
