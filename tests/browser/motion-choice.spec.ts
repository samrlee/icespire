import { expect, test } from '@playwright/test';

test('the footer remembers the choice and gives device settings priority', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const mode = page.locator('html');
  const off = page.getByRole('radio', { name: 'Off' });
  const subtle = page.getByRole('radio', { name: 'Subtle' });
  await expect(page.getByRole('radio', { name: 'Full' })).toBeChecked();
  await subtle.check();
  await expect(mode).toHaveAttribute('data-motion', 'subtle');
  await expect(page.locator('.peak-dragon')).toBeHidden();
  await expect(page.locator('.motion-choice span').first()).toHaveCSS('transition-property', /background-color/);
  await page.goto('/timeline/');
  await expect(subtle).toBeChecked();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(off).toBeChecked();
  await expect(off).toBeDisabled();
  await expect(page.locator('#motion-detail')).toContainText('device');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(subtle).toBeChecked();
  await subtle.focus();
  await page.keyboard.press('ArrowRight');
  await expect(off).toBeChecked();
  await expect(mode).toHaveAttribute('data-motion', 'off');
  await expect(page.locator('.motion-choice span').first()).toHaveCSS('transition-property', 'none');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByRole('radio', { name: 'Off' })).toBeChecked();
  await other.getByRole('radio', { name: 'Full' }).check();
  await expect(mode).toHaveAttribute('data-motion', 'full');
  await other.close();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.motion-choice')).toBeHidden();
});

test('Off keeps manual story navigation and map replay without panning', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Off' }).check();
  await page.getByRole('button', { name: 'Open storybook' }).click();
  const book = page.locator('#storybook');
  await book.getByRole('button', { name: 'Next chapter' }).click();
  await expect(book.locator('[aria-current="step"]')).toHaveAttribute('data-chapter', '1');
  await page.keyboard.press('Escape');
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/map/?session=4');
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  const svg = page.locator('#map-svg');
  const overview = await svg.getAttribute('viewBox');
  await page.locator('#scrub-play').dispatchEvent('click');
  await page.clock.runFor(1200);
  await expect(svg).toHaveAttribute('viewBox', overview!);
  await expect(svg.locator('.in-transit')).toHaveCount(0);
  await page.clock.runFor(1200);
  await expect(page.locator('.scrub-session')).toHaveText('Session 5');
});

test('a blocked storage API still allows a page-local choice', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage blocked', 'SecurityError'); },
  }));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Off' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(page.locator('.peak-dragon')).toBeHidden();
});

test.describe('without scripting', () => {
  test.use({ javaScriptEnabled: false });
  test('the footer only offers working controls', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.motion-choice')).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
  });
});
