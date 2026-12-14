import { expect, test } from '@playwright/test';

const scenes = [
  ['phandalin-inn', 'Smoke'],
  ['place-gnomengarde', 'mushroom'],
  ['dwarven-excavation', 'Dust'],
  ['umbrage-hill', 'sails'],
  ['place-conyberry', 'rain'],
  ['place-shrine-of-savras', 'mist'],
];

test('only paintings with a matching place study link to a panorama', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery/');
  const links = page.locator('section[aria-labelledby="places"] .landscape-link');
  expect(await links.evaluateAll(items => items.map(item => item.getAttribute('href')).sort()))
    .toEqual(scenes.map(([id]) => `/gallery/${id}/#living-landscape`).sort());

  for (const [id, detail] of scenes) {
    await page.goto(`/gallery/${id}/#living-landscape`);
    const panorama = page.locator('#living-landscape');
    await expect(panorama.getByRole('img', { name: new RegExp(detail, 'i') })).toBeVisible();
    await expect(panorama.locator('button')).toBeHidden();
    expect(await panorama.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto('/gallery/place-wayside-camp/');
  await expect(page.locator('#living-landscape')).toHaveCount(0);
});

test('the sails replay by keyboard and changing motion settings leaves the view still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/gallery/');
  await page.getByRole('link', { name: /Living landscape.*Umbrage/ }).click();
  const landscape = page.locator('#living-landscape');
  await expect(landscape).toContainText('Session 7');
  await expect(landscape).toContainText('Before Adabra’s evacuation');
  const replay = landscape.getByRole('button', { name: 'Replay landscape' });
  await expect(replay).toBeVisible();
  await expect(landscape).toHaveAttribute('data-playing', '');
  await landscape.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.finish()));
  await replay.press('Enter');
  const moving = () => landscape.locator('.sails').evaluate(el => el.getAnimations().some(a => a.playState === 'running'));
  await expect.poll(moving).toBe(true);
  expect(await page.locator('.gallery-full img').evaluate(el => el.getAnimations().length)).toBe(0);

  for (const setting of ['subtle', 'off', 'full']) {
    await page.evaluate(value => {
      document.documentElement.dataset.motion = value;
      window.dispatchEvent(new Event('icespire:motion'));
    }, setting);
    await expect(replay).toBeVisible({ visible: setting === 'full' });
    await expect.poll(moving).toBe(false);
  }
  await replay.click();
  await expect.poll(moving).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(replay).toBeHidden();
  await expect.poll(moving).toBe(false);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the still drawing and original remain accessible', async ({ page }) => {
    await page.goto('/gallery/');
    await page.getByRole('link', { name: /Living landscape.*Phandalin/ }).click();
    const scene = page.locator('#living-landscape');
    await expect(scene.getByRole('img')).toBeVisible();
    await expect(scene.locator('button')).toBeHidden();
    await expect(page.locator('.gallery-full')).toHaveAttribute('href', '/images/places/phandalin-inn.webp');
    await page.emulateMedia({ media: 'print' });
    await expect(scene).toBeHidden();
  });
});
