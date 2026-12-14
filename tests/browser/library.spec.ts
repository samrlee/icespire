import { expect, test } from '@playwright/test';

test('the Home Screen app starts at the library and downloading is opt-in', async ({ page, request }) => {
  await page.goto('/');
  const manifestPath = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(manifestPath!)).json();
  expect(manifest).toMatchObject({ start_url: '/library/', display: 'standalone', scope: '/' });
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((item: { sizes: string }) => item.sizes === `${size}x${size}`);
    const image = await (await request.get(icon.src)).body();
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([size, size]);
  }
  await page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'Offline library' }).click();
  await expect(page).toHaveURL('/library/');
  await page.locator('.install summary').click();
  await expect(page.locator('.install')).toContainText('Add to Home Screen');
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const catalog = await (await request.get('/library-files.json')).json();
  const pages = await page.locator('[data-library-page]').evaluateAll(links => links.map(a => a.getAttribute('href')));
  expect(Object.keys(catalog)).toEqual(['/library/', ...pages]);
  expect(JSON.stringify(catalog)).not.toMatch(/search-index|\/api\/|\?/);
  if (await page.evaluate(() => 'serviceWorker' in navigator && 'caches' in window)) {
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
    expect(await page.evaluate(() => caches.keys())).toEqual([]);
  }
});

test('explicit saves survive an offline relaunch and can be removed on device', async ({ context, page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright service worker network emulation requires Chromium.');
  await page.goto('/library/');
  const table = page.getByRole('button', { name: 'Save Table reference' });
  await table.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Table reference' })).toBeVisible();
  const recap = page.locator('li:has(a[href="/sessions/session-10/"])');
  await recap.locator('[data-save]').click();
  await expect(recap.locator('[data-remove]')).toBeVisible();
  await expect(page.locator('[data-total]')).toHaveText('2 pages saved');
  const cached = await page.evaluate(async () => {
    const records = await Promise.all((await caches.keys()).map(async key => (await caches.open(key)).keys()));
    return records.flat().map(item => new URL(item.url).pathname);
  });
  expect(cached.filter(path => path.endsWith('/')).sort()).toEqual(['/library/', '/sessions/session-10/', '/table/']);
  expect(cached.some(path => path.startsWith('/api/') || path.endsWith('.json'))).toBe(false);

  await page.close();
  await context.setOffline(true);
  const app = await context.newPage();
  await app.goto('/library/');
  await expect(app.locator('[data-total]')).toHaveText('2 pages saved');
  await expect(app.getByRole('button', { name: 'Saved only' })).toHaveAttribute('aria-pressed', 'true');
  await expect(app.locator('[data-library-page]:visible')).toHaveCount(2);
  await app.locator('a[data-library-page][href="/sessions/session-10/"]').click();
  await expect(app.locator('.session-title')).toBeVisible();
  await app.locator('.session-cover img').evaluate((img: HTMLImageElement) => img.decode());
  await app.locator('main .backlink[href="/sessions/"]').click();
  await expect(app).toHaveURL('/library/#not-saved');
  await expect(app.locator('.library-state')).toContainText('not saved');
  await app.goto('/codex/bestiary/');
  await expect(app).toHaveURL('/library/#not-saved');
  await app.goto('/table/');
  await expect(app.getByRole('heading', { name: 'House rules' })).toBeVisible();
  await app.locator('main').getByRole('link', { name: 'Offline library' }).click();
  await app.getByRole('button', { name: 'Remove Table reference' }).click();
  await expect(app.locator('[data-total]')).toHaveText('1 page saved');
  await app.goto('/table/');
  await expect(app).toHaveURL('/library/#not-saved');
  await expect(app.locator('.library-state')).toContainText('not saved');
  await app.locator('[data-remove]:visible').click();
  await expect(app.locator('[data-total]')).toHaveText('0 pages saved');
  expect(await app.evaluate(() => caches.keys())).toEqual([]);
});

test('full-screen artwork uses the saved image offline without downloading originals', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright service worker network emulation requires Chromium.');
  await page.goto('/library/');
  const cases = [
    ['/sessions/session-10/', ['.session-cover-full', '.recap-comic-full', '.painting-full']],
    ['/briefing/', ['.position-scene', '.position-portrait']],
  ] as const;
  for (const [route] of cases) {
    const row = page.locator(`li:has(a[data-library-page][href="${route}"])`);
    await row.locator('[data-save]').click();
    await expect(row.locator('[data-remove]')).toBeVisible();
  }
  await context.setOffline(true);
  const app = await context.newPage();
  for (const [route, selectors] of cases) {
    await app.goto(route);
    for (const selector of selectors) {
      const artwork = app.locator(selector).first();
      expect(await artwork.evaluate(async (link: HTMLAnchorElement) => !!(await caches.match(link.href)))).toBe(false);
      await artwork.click();
      const image = app.locator('#art-viewer .art-track img:not([aria-hidden])');
      await image.evaluate((img: HTMLImageElement) => img.decode());
      await app.getByRole('button', { name: 'Close viewer' }).click();
    }
  }
});

test('the live site wins over a saved copy and Update replaces it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright service worker network emulation requires Chromium.');
  await page.goto('/library/');
  await page.getByRole('button', { name: 'Save Story so far' }).click();
  await expect(page.getByRole('button', { name: 'Update Story so far' })).toBeEnabled();
  await page.evaluate(async () => {
    const saved = await caches.open('icespire-library-v1:/campaign/');
    await saved.put('/campaign/', new Response('<h1>Old edition</h1>', { headers: { 'Content-Type': 'text/html' } }));
  });
  await page.goto('/campaign/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Campaign Summary');
  await page.goto('/library/');
  await page.getByRole('button', { name: 'Update Story so far' }).click();
  await expect(page.locator('.library-state')).toContainText('Saved Story so far');
  expect(await page.evaluate(async () => (await caches.match('/campaign/'))?.text())).toContain('Campaign Summary');
});

test('a missing download leaves the last complete copy available', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright service worker network emulation requires Chromium.');
  await page.goto('/library/');
  await page.getByRole('button', { name: 'Save Table reference' }).click();
  await expect(page.getByRole('button', { name: 'Update Table reference' })).toBeEnabled();
  const original = await page.evaluate(async () => (await caches.match('/table/'))?.text());
  expect(original).toContain('House rules');
  await page.route('**/library-files.json', async route => {
    const catalog = await (await route.fetch()).json();
    catalog['/table/'].assets.push('/_astro/missing-asset.css');
    await route.fulfill({ json: catalog });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Update Table reference' }).click();
  await expect(page.locator('.library-state')).toContainText('Could not save');
  expect(await page.evaluate(async () => (await caches.match('/table/'))?.text())).toBe(original);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the shelf still links to the published pages without save controls', async ({ page }) => {
    await page.goto('/library/');
    await expect(page.locator('[data-save]:visible')).toHaveCount(0);
    await page.getByRole('link', { name: 'Before the next session' }).first().click();
    await expect(page).toHaveURL('/briefing/');
  });
});
