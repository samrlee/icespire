import { expect, test } from '@playwright/test';
import { touchGesture } from './touch';

const route = '/codex/bestiary/';
test.use({ reducedMotion: 'reduce' });

test('the Codex opens dated field notes with scene links while withholding unvisited maps', async ({ page }) => {
  await page.goto('/codex/');
  await page.getByRole('link', { name: /Bestiary/ }).click();
  await expect(page).toHaveURL(route);
  const plate = page.getByRole('article', { name: 'Orcs' });
  await expect(plate).toBeVisible();
  await expect(plate.locator('.record span')).toHaveText([
    'First record · Session 2', 'Session 5', 'Session 6', 'Session 7', 'Session 10',
  ]);
  // The party bypassed this camp, so the map marker remains unpublished.
  await expect(plate.locator('a[href="/map/#orc-encampment"]')).toHaveCount(0);
  await expect(plate.locator('.notes')).toHaveCSS('animation-name', 'none');
  await plate.getByRole('link', { name: 'Seven orcs' }).click();
  await expect(page).toHaveURL('/sessions/session-6/#scene-se9e35161b2');
});

test('a report retains its attribution and the index supports keyboard and browser history', async ({ page }) => {
  await page.goto('/sessions/session-7/');
  const card = page.locator('.creature-card').filter({ hasText: 'The White Dragon' });
  const note = await card.locator('.creature-note').innerText();
  await card.getByRole('link', { name: /Open in bestiary/ }).click();
  const plate = page.getByRole('article', { name: 'The White Dragon' });
  await expect(plate).toBeVisible();
  await expect(plate.locator('li p')).toHaveText(note);
  await expect(plate.getByRole('link', { name: 'The messenger' })).toHaveAttribute('href', '/sessions/session-7/#scene-s67c94f30b5');
  const index = page.getByRole('navigation', { name: 'Bestiary index' });
  const active = index.locator('[aria-current]');
  await expect(active).toHaveText('The White Dragon');
  await expect(active).toBeInViewport({ ratio: .95 });
  await active.press('ArrowRight');
  await expect(active).toHaveText('Don-Jon Raskin');
  await expect(active).toBeFocused();
  await expect(plate).toBeHidden();
  await page.goBack();
  await expect(plate).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(index).toBeHidden();
  await expect(page.getByRole('article', { name: 'Orcs' })).toBeVisible();
  await expect(plate).toBeVisible();
});

test('only the notes unfold and the site motion setting can shorten or stop them', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(route);
  const sheet = page.locator('article.open .notes');
  await expect(sheet).toHaveCSS('animation-duration', '0.42s');
  await expect(page.locator('article.open img')).toHaveCSS('animation-name', 'none');
  await page.locator('html').evaluate(el => el.dataset.motion = 'subtle');
  await expect(sheet).toHaveCSS('animation-duration', '0.12s');
  await page.locator('html').evaluate(el => el.dataset.motion = 'off');
  await page.getByRole('button', { name: 'Next plate' }).click();
  await expect(sheet).toHaveCSS('animation-name', 'none');
  await expect(sheet.getByRole('heading', { name: 'Facktoré' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Find an entry' }).selectOption({ label: 'Ochre Jelly' });
  await expect(sheet.getByRole('heading', { name: 'Ochre Jelly' })).toBeVisible();
  await expect(sheet.locator('time')).toHaveCount(2);
  await page.getByRole('button', { name: 'Previous plate' }).click();
  await expect(page.getByRole('combobox', { name: 'Find an entry' })).toHaveValue('plate-manticores');
});

test('swiping the illustration turns a page without blocking vertical scrolling', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || !isMobile, 'Native touch injection requires mobile Chromium.');
  await page.goto(route);
  const touch = await page.context().newCDPSession(page);
  const art = page.locator('article.open .art');
  await art.scrollIntoViewIfNeeded();
  const box = (await art.boundingBox())!;
  const y = box.y + box.height / 2;
  const x = box.x + box.width / 2;
  await touchGesture(page, touch, [{ from: { x: x + 68, y }, to: { x: x - 68, y } }]);
  await expect(page.getByRole('article', { name: 'Facktoré' })).toBeVisible();
  await touchGesture(page, touch, [{ from: { x: x - 68, y }, to: { x: x + 68, y } }]);
  const position = await page.evaluate(() => scrollY);
  await touchGesture(page, touch, [{ from: { x, y: y + 60 }, to: { x, y: y - 60 } }]);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(position + 35);
  await expect(page.getByRole('article', { name: 'Orcs' })).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });

  test('the narrow index still jumps to each open plate', async ({ page }) => {
    await page.goto(route);
    const index = page.getByRole('navigation', { name: 'Bestiary index' });
    await expect(index.getByRole('button')).toHaveCount(0);
    const links = index.getByRole('link');
    await expect(page.getByRole('article')).toHaveCount(await links.count());
    await index.getByRole('link', { name: 'Ogres' }).click();
    const ogres = page.getByRole('article', { name: 'Ogres' });
    await expect(ogres).toBeInViewport();
    await expect(ogres).toContainText('Sage spots them in the far courtyard.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await ogres.getByRole('link', { name: 'The scouts at the shrine' }).click();
    await expect(page).toHaveURL('/sessions/session-10/#scene-seven-squeaks');
  });
});
