import { expect, test } from '@playwright/test';

const recap = '/sessions/session-10/';
const line = '“Squeak. Squeak. Squeak. Squeak. Squeak. Squeak. Squeak.”';

test('Rut counts the original seven squeaks, then supports replay and an early finish', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(recap + '#scene-seven-squeaks');
  const words = page.locator('.rut-squeak');
  const counter = page.locator('.rut-count');
  await expect(words).toHaveCount(7);
  await expect(words.first().locator('..')).toHaveText(line);
  await expect(counter.locator('svg')).toHaveCount(7);
  await counter.getByRole('button', { name: 'Count with Rut' }).press('Enter');
  await expect(counter.locator('.total')).toHaveText(/^[1-6] \/ 7$/);
  await expect(counter.getByRole('status')).toHaveText('Seven squeaks counted.');
  await expect(page.locator('.rut-squeak.inked')).toHaveCount(7);
  await expect(counter.locator('svg.inked')).toHaveCount(7);
  await counter.getByRole('button', { name: 'Count again' }).click();
  await counter.getByRole('button', { name: 'Finish now' }).press('Enter');
  await expect(counter.locator('.total')).toHaveText('7 / 7');
  await expect(counter.locator('button')).toBeFocused();
  await expect(page).toHaveURL(recap + '#scene-seven-squeaks');
});

test('the cowbell and goodberry stay with their paragraphs, away from the comic and print', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto(recap + '#scene-goodberries');
  const berry = page.locator('.goodberry');
  await expect(berry).toHaveCount(1);
  await berry.scrollIntoViewIfNeeded();
  await expect(berry).toHaveClass(/in-sight/);
  await expect(berry).toHaveCSS('pointer-events', 'none');
  await expect(berry.locator('svg')).not.toHaveCSS('animation-name', 'none');
  const bell = page.getByRole('button', { name: 'Swing Rut’s cowbell' });
  await expect(page.locator('.cowbell + p')).toContainText('Rut took the bell');
  await bell.press('Space');
  await expect(bell).toHaveClass(/swung/);
  await expect(bell.locator('.swing')).not.toHaveCSS('animation-name', 'none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.emulateMedia({ media: 'print' });
  for (const item of ['.cowbell', '.goodberry', '.rut-count']) await expect(page.locator(item)).toBeHidden();
  await expect(page.getByText(line, { exact: true })).toBeVisible();
});

test('a motion change finishes an active count and quiet modes give immediate results', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(recap + '#scene-seven-squeaks');
  const counter = page.locator('.rut-count');
  await counter.locator('button').click();
  await expect(counter.locator('button')).toHaveText('Finish now');
  for (const mode of ['off', 'subtle', 'full']) {
    if (mode === 'full') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(preference => {
      document.documentElement.dataset.motion = preference;
      window.dispatchEvent(new Event('icespire:motion'));
    }, mode);
    await expect(counter.locator('.total')).toHaveText('7 / 7');
    await counter.locator('button').press('Enter');
    expect(await counter.locator('.total').textContent()).toBe('7 / 7');
    await page.locator('.cowbell').press('Enter');
    for (const selector of ['.cowbell .swing', '.goodberry svg', '.weasel-trail svg:last-child']) {
      await expect(page.locator(selector)).toHaveCSS('animation-name', 'none');
    }
  }
});

test('Phantom visits only Sage and the dragon passes beneath the map’s interactive layers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/characters/rut/');
  await expect(page.locator('.phantom-trail')).toHaveCount(0);
  await page.goto('/characters/sage/');
  const trail = page.locator('.phantom-trail');
  await trail.scrollIntoViewIfNeeded();
  await expect(trail).toHaveClass(/in-sight/);
  await expect(trail).toHaveAttribute('aria-hidden', 'true');
  await expect(trail.locator('svg').first()).not.toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(trail.locator('svg').first()).toHaveCSS('animation-name', 'none');
  await page.goto('/map/');
  const shadow = page.locator('#map-svg .dragon-shadow');
  await expect(shadow).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('.dragon-shadow + .map-route')).toHaveCount(1);
  await expect(shadow.locator('.flight')).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#map-svg').scrollIntoViewIfNeeded();
  await expect(shadow.locator('.flight')).not.toHaveCSS('animation-name', 'none');
  await page.locator('#map-explore').click();
  await expect(shadow).toHaveCSS('visibility', 'hidden');
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('all original scenes, words and links remain readable', async ({ page }) => {
    await page.goto(recap + '#scene-seven-squeaks');
    for (const id of ['goodberries', 'the-cowbell', 'seven-squeaks']) {
      await expect(page.locator(`#scene-${id}`)).toHaveCount(1);
    }
    await expect(page.getByText(line, { exact: true })).toBeVisible();
    await expect(page.locator('.rut-count, .cowbell, .goodberry')).toHaveCount(0);
    await expect(page.locator('.recap-comic-source[href="#scene-goodberries"]').first()).toBeVisible();
  });
});
