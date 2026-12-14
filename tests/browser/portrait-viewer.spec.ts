import { expect, test } from '@playwright/test';
import { touchGesture } from './touch';

test('each shield has a distinct one-shot motion on keyboard focus', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop keyboard navigation');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/characters/');
  await page.locator('.party-panorama-full').focus();
  const actions = new Set<string>();
  for (const link of await page.locator('.camp-portrait-link').all()) {
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    const details = await link.locator('.crest-detail').evaluateAll(nodes =>
      nodes.map(node => {
        const style = getComputedStyle(node);
        return { name: style.animationName, count: style.animationIterationCount };
      }));
    for (const { name, count } of details) {
      expect(name).not.toBe('none');
      expect(count).toBe('1');
      actions.add(name);
    }
  }
  expect(actions.size).toBe(7);
});

test('all crest links fit on a narrow phone and can be hidden without moving the painting', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/characters/');
  const links = page.locator('.camp-portrait-link');
  const painting = page.locator('.party-panorama-image');
  await page.evaluate(() => document.fonts.ready);
  const frame = await painting.boundingBox();
  const boxes = await links.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(8);
  for (const [i, box] of boxes.entries()) {
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    for (const other of boxes.slice(0, i)) {
      expect(box.right <= other.left || box.left >= other.right ||
        box.bottom <= other.top || box.top >= other.bottom).toBe(true);
    }
  }
  await links.nth(3).focus();
  await expect(links.nth(3).locator('.camp-name')).toBeVisible();
  expect(await page.locator('.crest-detail, .sparks circle').evaluateAll(items =>
    items.every(item => item.getAnimations().length === 0))).toBe(true);
  const toggle = page.getByRole('checkbox', { name: 'Show crests' });
  await toggle.uncheck();
  await expect(page.locator('#camp-portraits')).toBeHidden();
  expect(await painting.boundingBox()).toEqual(frame);
  await painting.click();
  await expect(page.locator('#art-viewer .art-caption')).toContainText('imagined campfire');
});

test('swiping from Sage to Phantom updates the portrait, crest and profile link', async ({ page, browserName, isMobile }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/characters/');
  await page.getByRole('link', { name: 'View portrait of Sage' }).tap();
  const viewer = page.locator('#art-viewer');
  await expect(viewer.locator('.art-profile')).toHaveAttribute('href', '/characters/sage/');
  const session = await page.context().newCDPSession(page);
  const box = (await viewer.locator('.art-track').boundingBox())!;
  const y = box.y + box.height / 2;
  await touchGesture(page, session, [{ from: { x: box.width - 32, y }, to: { x: 32, y } }]);
  await expect(viewer.locator('.art-caption')).toHaveText('Phantom');
  await expect(viewer.locator('.art-crest .paw')).toBeVisible();
  await expect(viewer.locator('.art-profile')).toHaveAttribute('href', '/npcs/phantom/');
  await viewer.getByRole('button', { name: 'Close viewer' }).tap();
  await expect(page.getByRole('link', { name: 'View portrait of Sage' })).toBeFocused();
});

test('a profile portrait and its illustrated moment share one viewer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/characters/dax/');
  const portrait = page.getByRole('link', { name: 'View full portrait of Dax' });
  const viewer = page.locator('#art-viewer');
  await portrait.focus();
  await page.keyboard.press('Enter');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 2');
  await expect(viewer.locator('.art-original')).toHaveAttribute('href', /\/images\/characters\/dax\.webp$/);
  await expect(viewer.getByAltText('Portrait of Dax')).toBeInViewport();
  await expect(viewer.locator('.art-profile')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.art-counter')).toHaveText('2 / 2');
  await expect(viewer.locator('.art-original')).toHaveAttribute('href', /\/images\/moments\/daxs-private-offer\.webp$/);
  await expect(viewer.locator('.art-caption')).toHaveText(await page.locator('.lore-illustration-caption').innerText());
  await page.keyboard.press('Escape');
  await expect(portrait).toBeFocused();
});

test('the camp viewer follows the painting and links each portrait to its own profile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/characters/');
  const links = page.locator('.camp-portrait-link');
  const viewer = page.locator('#art-viewer');
  const profile = viewer.locator('.art-profile');
  await expect(links).toHaveCount(8);
  await page.locator('.party-panorama-view').click();
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 9');
  await expect(profile).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.art-caption')).toHaveText('Hamish');
  await expect(viewer.locator('.art-role')).toHaveText((await links.first().getAttribute('data-role'))!);
  await expect(profile).toHaveAttribute('href', /\/characters\/hamish\/$/);
  await page.keyboard.press('ArrowLeft');
  await expect(profile).toBeHidden();
  await expect(viewer.locator('.art-role')).toBeHidden();
  await page.keyboard.press('Escape');

  const phantom = links.nth(6);
  await phantom.click();
  await expect(viewer.locator('.art-counter')).toHaveText('8 / 9');
  await expect(viewer.getByAltText('Portrait of Phantom')).toBeInViewport();
  await expect(profile).toHaveAttribute('href', /\/npcs\/phantom\/$/);
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', await phantom.evaluate((link: HTMLAnchorElement) => link.href));
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.art-caption')).toHaveText('Dax');
  await profile.click();
  await expect(page).toHaveURL('/characters/dax/');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('camp and profile links open the original portraits', async ({ page }) => {
    for (const [route, selector] of [
      ['/characters/', '.camp-portrait-link'],
      ['/characters/hamish/', '.profile-portrait-full'],
    ]) {
      await page.goto(route);
      await page.locator(selector).first().click();
      await expect(page).toHaveURL('/images/characters/hamish.webp');
    }
  });
});
