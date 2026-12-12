import { expect, test, type Locator } from '@playwright/test';
import { touchGesture } from './touch';

async function expectArtwork(viewer: Locator, links: Locator, index: number) {
  const original = await links.nth(index).evaluate((link: HTMLAnchorElement) => link.href);
  await expect(viewer.locator('.art-counter')).toHaveText(`${index + 1} / ${await links.count()}`);
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', original);
  await expect(viewer.locator('.art-track img').nth(index)).toBeInViewport({ ratio: .95 });
}

test('gallery buttons and arrow keys select the displayed painting and Escape returns focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery/');
  const links = page.locator('.gallery-full');
  const viewer = page.locator('dialog#art-viewer');
  await links.nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(viewer).toBeVisible();
  await expectArtwork(viewer, links, 1);
  await viewer.getByRole('button', { name: 'Next artwork' }).click();
  await expectArtwork(viewer, links, 2);
  await page.keyboard.press('ArrowLeft');
  await expectArtwork(viewer, links, 1);
  await viewer.getByRole('button', { name: 'Previous artwork' }).click();
  await expectArtwork(viewer, links, 0);
  await page.keyboard.press('ArrowRight');
  await expectArtwork(viewer, links, 1);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(links.nth(1)).toBeFocused();
});

test('native gallery swipes snap to the adjacent artwork in both directions', async ({ page, browserName, isMobile }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/gallery/');
  const links = page.locator('.gallery-full');
  const viewer = page.locator('#art-viewer');
  await links.first().tap();
  await expectArtwork(viewer, links, 0);
  const session = await page.context().newCDPSession(page);
  const track = viewer.locator('.art-track');
  const box = (await track.boundingBox())!;
  const y = box.y + box.height / 2;
  const left = { x: box.x + 32, y };
  const right = { x: box.x + box.width - 32, y };
  await touchGesture(page, session, [{ from: right, to: left }]);
  await expect.poll(() => track.evaluate(el => Math.abs(el.scrollLeft - el.clientWidth))).toBeLessThan(2);
  await expectArtwork(viewer, links, 1);
  await touchGesture(page, session, [{ from: left, to: right }]);
  await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBeLessThan(1);
  await expectArtwork(viewer, links, 0);
  const middle = box.x + box.width / 2;
  await touchGesture(page, session, [{ from: { x: middle, y }, to: { x: middle, y: y + 140 } }]);
  await expect(viewer).toBeHidden();
  await expect(page).toHaveURL('/gallery/');

  await links.first().tap();
  await expectArtwork(viewer, links, 0);
  await touchGesture(page, session, [
    { from: { x: middle - 30, y }, to: { x: middle - 110, y } },
    { from: { x: middle + 30, y }, to: { x: middle + 110, y } },
  ]);
  await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBeGreaterThan(1);
  await expect(viewer).toBeVisible();
});

test('the Session 8 cover and both comic strips share one ordered viewer', async ({ page }) => {
  await page.goto('/sessions/session-8/');
  const links = page.locator('.session-cover-full, .recap-comic-full');
  const viewer = page.locator('#art-viewer');
  await expect(links).toHaveCount(7);
  await page.locator('.session-cover-full').click();
  await expectArtwork(viewer, links, 0);
  await expect(viewer.locator('.art-track img')).toHaveCount(7);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();
  await expect(viewer).toBeHidden();
  await links.nth(4).click();
  await expectArtwork(viewer, links, 4);
  await page.keyboard.press('ArrowLeft');
  await expectArtwork(viewer, links, 3);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the gallery links to full paintings and published recap scenes', async ({ page }) => {
    await page.goto('/gallery/');
    const places = page.locator('section[aria-labelledby="places"] figure');
    const studies = [
      ['gnomengarde', '/sessions/session-2/#scene-s079c229890'],
      ['mountains-toe', '/sessions/session-9/#scene-sebbc09e689'],
      ['conyberry', '/sessions/session-10/#scene-the-cowbell'],
    ];
    for (const [index, [slug, scene]] of studies.entries()) {
      const painting = places.nth(index);
      await expect(painting.locator('.gallery-full')).toHaveAttribute('href', new RegExp(`${slug}.*\\.webp$`));
      await expect(painting.locator('figcaption a[href^="/sessions/"]')).toHaveAttribute('href', scene);
    }
    await places.first().locator('figcaption a[href^="/sessions/"]').click();
    await expect(page).toHaveURL(studies[0][1]);
    await expect(page.locator(new URL(page.url()).hash)).toHaveCount(1);
    await page.goBack();
    const original = places.first().locator('.gallery-full');
    const href = (await original.getAttribute('href'))!;
    await original.click();
    await expect(page).toHaveURL(href);
    await page.goto('/sessions/session-8/');
    await expect(page.locator('.session-cover-full')).toHaveAttribute('href', '/images/sessions/session-8.webp');
  });
});
