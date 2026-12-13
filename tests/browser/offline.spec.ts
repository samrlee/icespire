import { expect, test } from '@playwright/test';

test('game night links to individual saves for every published map and character', async ({ page, request }) => {
  await page.goto('/play/');
  await page.getByRole('link', { name: 'Save for offline play' }).click();
  await expect(page).toHaveURL('/library/#game-night');
  const catalog = await (await request.get('/library-files.json')).json();
  const routes = (await (await request.get('/sitemap-0.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g);
  const expected = [...routes].map(match => new URL(match[1]).pathname)
    .filter(path => path === '/play/' || path === '/map/' || /^\/(?:map|characters)\/[^/]+\/$/.test(path));
  expect(expected).toContain('/characters/dax/');
  expect(expected).toContain('/map/shrine-of-savras/');
  expect(Object.keys(catalog).filter(path => /^\/(play|map|characters)\//.test(path)).sort()).toEqual(expected.sort());
});

test('the table, a local map and a character reopen in the existing offline library', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright service worker network emulation requires Chromium.');
  await page.goto('/library/#game-night');
  const routes = ['/play/', '/map/shrine-of-savras/', '/characters/dax/'];
  for (const path of routes) {
    const row = page.locator(`li:has(a[data-library-page][href="${path}"])`);
    await row.locator('[data-save]').click();
    await expect(row.locator('[data-remove]')).toBeVisible();
  }
  await expect(page.locator('[data-total]')).toHaveText('3 pages saved');
  await context.setOffline(true);
  const app = await context.newPage();
  await app.goto('/play/#map');
  await expect(app.locator('#map')).toBeVisible();
  await app.goto('/map/shrine-of-savras/');
  await expect(app.locator('h1')).toHaveText('Shrine of Savras');
  await app.goto('/characters/dax/#knowledge');
  await expect(app.locator('#knowledge')).toBeVisible();
  await app.goto('/briefing/');
  await expect(app).toHaveURL('/library/#not-saved');
  await expect(app.locator('[data-library-page]:visible')).toHaveCount(3);
});
