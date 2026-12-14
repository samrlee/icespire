import { expect, test } from '@playwright/test';

const shrine = '/gallery/place-shrine-of-savras/';
const reply = '/gallery/king-korboz-reply/';
const source = '/sessions/session-3/#scene-s34bdd7cc51';

test.use({ reducedMotion: 'reduce' });

test('the share sheet follows the selected painting and cancellation changes nothing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: { value: async (data: ShareData) => {
        document.body.dataset.shared = JSON.stringify(data);
        throw new DOMException('Cancelled', 'AbortError');
      } },
      clipboard: { value: { writeText: () => { document.body.dataset.copied = 'yes'; } } },
    });
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/gallery/?ignore=1#place-wayside-camp');
  await page.locator('#place-wayside-camp .gallery-full').click();
  const viewer = page.locator('#art-viewer');
  await viewer.getByRole('button', { name: 'Next artwork' }).click();
  await expect(viewer.locator('.art-caption')).toHaveText('The belfry in the mist');
  await viewer.getByRole('button', { name: 'Share', exact: true }).click();
  const payload = await page.locator('body').getAttribute('data-shared');
  expect(JSON.parse(payload!)).toEqual({ title: 'The belfry in the mist', url: new URL(shrine, page.url()).href });
  expect(await page.locator('body').getAttribute('data-copied')).toBeNull();
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.share-feedback')).toBeHidden();
  expect(await viewer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('the copied recap painting opens with its title, credit, original and exact source', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      share: { value: undefined },
      clipboard: { value: { writeText: async (text: string) => { document.body.dataset.copy = text; } } },
    });
  });
  await page.goto('/sessions/session-3/');
  const viewer = page.locator('#art-viewer');
  const copy = viewer.getByRole('button', { name: 'Copy link' });
  await page.locator('.session-cover-full').click();
  await copy.click();
  await expect(page.locator('body')).toHaveAttribute('data-copy', new URL('/gallery/session-3/', page.url()).href);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await page.locator('.painting-full').click();
  await copy.click();
  await expect(viewer.locator('.share-feedback')).toHaveText('Link copied');
  const address = (await page.locator('body').getAttribute('data-copy'))!;
  expect(address).toBe(new URL(reply, page.url()).href);
  await page.goto(address);
  await expect(page.locator('h1')).toHaveText('The king’s reply');
  await expect(page.locator('figcaption')).toContainText('AI-generated');
  await expect(page.locator('a.gallery-full')).toHaveAttribute('href', '/images/moments/king-korboz-reply.webp');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og\/gallery\/king-korboz-reply\.jpg$/);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copy', address);
  await page.getByRole('link', { name: 'Read scene' }).click();
  await expect(page).toHaveURL(source);
});

test('a failed map share offers a separate copy action without changing the clipboard', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: { value: async () => { throw new DOMException('Unavailable', 'NotAllowedError'); } },
      clipboard: { value: { writeText: async (text: string) => { document.body.dataset.copy = text; } } },
    });
  });
  await page.goto('/map/#umbrage-hill');
  await page.locator('#map-panel-detail .map-study-full').click();
  const viewer = page.locator('#art-viewer');
  await viewer.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(viewer.locator('.share-feedback')).toContainText('Sharing unavailable');
  expect(await page.locator('body').getAttribute('data-copy')).toBeNull();
  await viewer.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copy', new URL('/gallery/umbrage-hill/', page.url()).href);
  await expect(page).toHaveURL('/map/#umbrage-hill');
});

test('when clipboard access is denied the selectable link stays inside the viewer', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      share: { value: undefined },
      clipboard: { value: { writeText: async () => { throw new DOMException('Denied', 'NotAllowedError'); } } },
    });
  });
  await page.goto('/npcs/king-korboz/');
  await page.locator('.lore-illustration-full').click();
  const viewer = page.locator('#art-viewer');
  await viewer.getByRole('button', { name: 'Copy link' }).press('Enter');
  const fallback = viewer.getByRole('textbox', { name: 'Painting link' });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(new URL(reply, page.url()).href);
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.locator('.art-counter')).toHaveText('2 / 2');
  await page.keyboard.press('Escape');
  await expect(fallback).toBeHidden();
  await expect(viewer).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.locator('.painting-share')).toBeHidden();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('gallery titles have stable links and the shared painting remains readable', async ({ page }) => {
    await page.goto('/gallery/');
    const links = page.locator('.gallery-title a');
    const addresses = await links.evaluateAll(items => items.map(item => item.getAttribute('href')));
    expect(addresses).toHaveLength(await page.locator('.gallery-full').count());
    expect(new Set(addresses).size).toBe(addresses.length);
    expect(addresses).toEqual(expect.arrayContaining([reply, shrine, '/gallery/session-10/', '/gallery/temple-ledger/']));
    await page.locator(`a[href="${shrine}"]`).click();
    await expect(page.locator('h1')).toHaveText('The belfry in the mist');
    await expect(page.locator('figure img')).toHaveAttribute('alt', /mist/);
    await expect(page.locator('figcaption a[href="/map/#shrine-of-savras"]')).toBeVisible();
    await expect(page.locator('figcaption a[href="/sessions/session-10/#scene-seven-squeaks"]')).toBeVisible();
    await expect(page.locator('nav .painting-share')).toBeHidden();
  });
});
