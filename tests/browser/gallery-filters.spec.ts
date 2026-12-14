import { test, expect } from '@playwright/test';

test('a session in the search box matches the whole number and combines with filters', async ({ page }) => {
  await page.goto('/gallery/?q=Session+1+comics');
  const form = page.getByRole('form', { name: 'Filter gallery' });
  const query = form.getByLabel('Find artwork');
  const cards = page.locator('[data-gallery-work]:visible');
  await expect(form.getByRole('status')).toHaveText('No matching artwork');
  await query.fill('comics Session #10');
  await expect(cards).toHaveAttribute('data-gallery-work', 'comic-10-goodberries');
  await form.getByRole('combobox', { name: 'Session', exact: true }).selectOption('1');
  await expect(cards).toHaveCount(0);
  await query.fill('session 1');
  await expect(page.locator('[data-gallery-work="session-1"]')).toBeVisible();
});

test('the gallery combines filters, keeps the URL and limits the viewer to matching works', async ({ page }) => {
  await page.goto('/gallery/');
  const form = page.getByRole('form', { name: 'Filter gallery' });
  const cards = page.locator('[data-gallery-work]:visible');
  const status = form.getByRole('status');
  const total = await page.locator('[data-gallery-work]').count();
  await expect(status).toHaveText(`${total} of ${total} works`);
  await form.getByRole('combobox', { name: 'Character', exact: true }).selectOption('thom');
  await form.getByRole('combobox', { name: 'Location', exact: true }).selectOption('phandalin');
  await form.getByRole('combobox', { name: 'Session', exact: true }).selectOption('8');
  await expect(cards).toHaveCount(2);
  await form.getByRole('combobox', { name: 'Art type', exact: true }).selectOption('comics');
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute('data-gallery-work', 'comic-8-hatch');
  await expect(page.locator('.gallery-index a:visible')).toHaveText(['Comics']);
  await page.reload();
  await expect(status).toHaveText(`1 of ${total} works`);
  await cards.locator('.recap-comic-full').first().click();
  await expect(page.locator('#art-viewer .art-track img')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await form.getByLabel('Find artwork').fill('kitchen');
  await expect(status).toHaveText('No matching artwork');
  await expect(cards).toHaveCount(0);
  await form.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL('/gallery/');
  await form.getByLabel('Find artwork').fill("KING's reply");
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute('data-gallery-work', 'king-korboz-reply');
  await cards.locator('.gallery-full').click();
  await expect(page.locator('#art-viewer .art-track img')).toHaveCount(1);
  await expect(page.locator('#art-viewer .art-scene')).toHaveAttribute('href', '/sessions/session-3/#scene-s34bdd7cc51');
});

test('shared destinations stay visible and viewer citations follow the selected painting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery/?type=comics#place-shrine-of-savras');
  await expect(page).toHaveURL('/gallery/#place-shrine-of-savras');
  const viewer = page.locator('#art-viewer');
  await page.locator('#place-wayside-camp .gallery-full').click();
  const scene = viewer.getByRole('link', { name: 'Read scene' });
  await expect(scene).toHaveAttribute('href', '/sessions/session-1/#scene-sbb71839c09');
  await page.keyboard.press('ArrowRight');
  await expect(scene).toHaveAttribute('href', '/sessions/session-10/#scene-seven-squeaks');
  await page.keyboard.press('Escape');
  await page.locator('#gallery-filters select[name=type]').selectOption('covers');
  await expect(page).toHaveURL('/gallery/?type=covers');
  await page.locator('[data-gallery-work="session-8"] .gallery-full').click();
  await expect(viewer.getByRole('link', { name: 'Read recap' })).toHaveAttribute('href', '/sessions/session-8/');
});

test('sharing any panel copies its entire strip, changing strips updates the URL', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      share: { value: undefined },
      clipboard: { value: { writeText: async (text: string) => { document.body.dataset.copied = text; } } },
    });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const copy = page.locator('#art-viewer').getByRole('button', { name: 'Copy link to comic strip' });
  await page.goto('/sessions/session-8/');
  await page.locator('.recap-comic-full').nth(2).click();
  await copy.click();
  const windowURL = new URL('/gallery/#comic-8-window', page.url()).href;
  await expect(page.locator('body')).toHaveAttribute('data-copied', windowURL);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#art-viewer .art-series')).toHaveText('Three moments at the hatch');
  await copy.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', new URL('/gallery/#comic-8-hatch', page.url()).href);
  await page.goto(windowURL);
  const strip = page.locator('[data-gallery-work="comic-8-window"]');
  await expect(strip.locator('.recap-comic-full')).toHaveCount(3);
  await strip.getByRole('button', { name: 'Copy link to comic strip' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', windowURL);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the painting page links to remaining works in that session and the gallery needs no controls', async ({ page }) => {
    await page.goto('/gallery/session-8/');
    const more = page.getByRole('region', { name: 'More from Session 8' });
    await expect(more.locator('a[href="/gallery/session-8/"]')).toHaveCount(0);
    await expect(more.locator('a[href="/gallery/hamish-keeps-watch/"]')).toHaveCount(1);
    await more.locator('a[href="/gallery/#comic-8-hatch"]').click();
    await expect(page.locator('#gallery-filters')).toBeHidden();
    await expect(page.locator('[data-gallery-work][hidden]')).toHaveCount(0);
    await expect(page.locator('#comic-8-hatch')).toBeVisible();
    await page.goto('/gallery/session-0/');
    await expect(page.locator('#more-art')).toHaveCount(0);
  });
});
