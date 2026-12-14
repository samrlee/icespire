import { expect, test } from '@playwright/test';

const scenes = {
  gnomengarde: '/sessions/session-2/#scene-s079c229890',
  'mountains-toe-gold-mine': '/sessions/session-9/#scene-sebbc09e689',
  conyberry: '/sessions/session-10/#scene-the-cowbell',
  'wayside-camp': '/sessions/session-1/#scene-sbb71839c09',
  'shrine-of-savras': '/sessions/session-10/#scene-seven-squeaks',
  phandalin: '/sessions/session-1/#scene-sbb71839c09',
  'dwarven-excavation': '/sessions/session-5/#scene-s3b523e72cc',
  'umbrage-hill': '/sessions/session-7/#scene-s0829ab43a5',
};

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('each visited landscape links directly to its map location and published scene', async ({ page }) => {
    await page.goto('/gallery/#place-shrine-of-savras');
    const places = page.locator('section[aria-labelledby="places"] figure');
    await expect(places).toHaveCount(8);
    expect(await places.evaluateAll(items => items.slice(0, 5).map(item => item.id))).toEqual([
      'place-gnomengarde', 'place-mountains-toe-gold-mine', 'place-conyberry',
      'place-wayside-camp', 'place-shrine-of-savras',
    ]);
    for (const [slug, scene] of Object.entries(scenes)) {
      const figure = page.locator(`figure#place-${slug}`);
      await expect(figure.locator('a.gallery-full')).toHaveAttribute('href', /\.webp$/);
      await expect(figure.locator(`a[href="/map/#${slug}"]`)).toBeVisible();
      await expect(figure.locator(`a[href="${scene}"]`)).toBeVisible();
    }
    await page.locator('#place-shrine-of-savras a[href^="/sessions/"]').click();
    await expect(page).toHaveURL(scenes['shrine-of-savras']);
    await expect(page.locator('#scene-seven-squeaks')).toHaveCount(1);
  });
});

test('the map viewer advances through the landscapes without changing the selected place', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery/#place-wayside-camp');
  const original = (slug: string) => page.locator(`#place-${slug} .gallery-full`)
    .evaluate((link: HTMLAnchorElement) => link.href);
  const shrine = await original('shrine-of-savras');
  const hill = await original('umbrage-hill');
  const mapURL = '/map/#shrine-of-savras';
  const viewer = page.locator('dialog#art-viewer');
  const next = viewer.getByRole('button', { name: 'Next artwork' });
  await page.locator('#place-wayside-camp .gallery-full').click();
  await expect(viewer.locator('.art-place')).toHaveAttribute('href', '/map/#wayside-camp');
  await next.click();
  await expect(viewer.locator('.art-place')).toHaveAttribute('href', mapURL);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();
  await page.locator(`#place-shrine-of-savras a[href="${mapURL}"]`).click();
  await expect(page).toHaveURL(mapURL);
  const detail = page.locator('#map-panel-detail');
  const painting = detail.locator('.map-study-full[data-place="shrine-of-savras"]');
  await expect(painting).toHaveJSProperty('href', shrine);
  await expect(detail.locator(`.map-study a[href="${scenes['shrine-of-savras']}"]`)).toBeVisible();
  if (isMobile) await painting.tap();
  else await painting.click();
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.art-track img')).toHaveCount(8);
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', shrine);
  await expect(viewer.locator('.art-caption')).toHaveText('The belfry in the mist');
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', scenes['shrine-of-savras']);
  await expect(viewer.locator('.art-place')).toHaveAttribute('href', '/gallery/#place-shrine-of-savras');
  // The map follows its alphabetical place list, independently of gallery order.
  await next.click();
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', hill);
  await expect(viewer.locator('.art-caption')).toHaveText('Adabra’s windmill');
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', scenes['umbrage-hill']);
  await expect(viewer.locator('.art-place')).toHaveAttribute('href', '/gallery/#place-umbrage-hill');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(painting).toBeFocused();
  await expect(page).toHaveURL(mapURL);
  await page.keyboard.press('Enter');
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', shrine);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();
  await expect(viewer).toBeHidden();
  await expect(painting).toBeFocused();
  await expect(page).toHaveURL(mapURL);
});
