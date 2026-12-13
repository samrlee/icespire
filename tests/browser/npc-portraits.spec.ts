import { expect, test } from '@playwright/test';
import { touchGesture } from './touch';

test('the viewer follows the current directory filters, including one result and reset', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/npcs/');
  const links = page.getByRole('link', { name: /^View portrait of / });
  const faction = page.getByLabel('Faction', { exact: true });
  const viewer = page.locator('#art-viewer');
  const slides = viewer.locator('.art-track img');
  const next = viewer.getByRole('button', { name: 'Next artwork' });
  const counter = viewer.locator('.art-counter');
  await expect(links).toHaveCount(13);
  await faction.selectOption('gnomengarde');
  const names = await page.locator('#npc-directory > li:not([hidden]) .npc-name a').allTextContents();
  expect(names).toContain('Queen Gnerkli');
  await links.first().focus();
  await page.keyboard.press('Enter');
  await expect(slides).toHaveCount(names.length);
  expect(await slides.evaluateAll(images => images.map(image => image.getAttribute('alt'))))
    .toEqual(names.map(name => `Portrait of ${name.trim()}`));
  await next.click();
  await expect(counter).toHaveText(`2 / ${names.length}`);
  await expect(viewer.locator('.art-caption')).toHaveText(names[1]);
  await page.keyboard.press('Escape');
  await expect(links.first()).toBeFocused();

  await faction.selectOption('wererats');
  await expect(links).toHaveCount(1);
  await page.getByRole('link', { name: 'View portrait of Zeleen Varnaster' }).click();
  await expect(slides).toHaveCount(1);
  await expect(counter).toBeHidden();
  await expect(next).toBeHidden();
  await expect(viewer.locator('.art-caption')).toHaveText('Zeleen Varnaster');
  await expect(viewer.locator('.art-role')).toContainText('Wererat leader');
  await expect(viewer.locator('.art-crest .faction-emblem')).toHaveCount(1);
  await expect(viewer.locator('.art-credit')).toHaveText(/\S/);
  await expect(viewer.locator('.art-profile')).toHaveAttribute('href', '/npcs/zeleen-varnaster/');
  expect(await viewer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();

  await page.getByRole('button', { name: 'Reset filters' }).click();
  await links.first().click();
  await expect(counter).toHaveText('1 / 13');
  await expect(next).toBeEnabled();
  await expect(viewer.locator('.art-caption')).toHaveText('Adabra Gwynn');
  await expect(viewer.locator('.art-crest svg')).toHaveCount(0);
  await expect(viewer.getByAltText('Portrait of The White Dragon')).toHaveCount(0);
});

test('a swipe follows the filtered order and updates the profile link', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/npcs/');
  await page.getByLabel('Faction', { exact: true }).selectOption('gnomengarde');
  const links = page.getByRole('link', { name: /^View portrait of / });
  const target = await links.nth(1).evaluate((link: HTMLAnchorElement) => ({
    name: link.dataset.name!, profile: link.dataset.profile!, original: link.href,
  }));
  await links.first().tap();
  const viewer = page.locator('#art-viewer');
  const track = viewer.locator('.art-track');
  const box = (await track.boundingBox())!;
  const y = box.y + box.height / 2;
  const session = await page.context().newCDPSession(page);
  await touchGesture(page, session, [{ from: { x: box.x + box.width - 32, y }, to: { x: box.x + 32, y } }]);
  await expect(track.locator('img').nth(1)).toBeInViewport({ ratio: .95 });
  await expect(viewer.locator('.art-caption')).toHaveText(target.name);
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', target.original);
  const profile = viewer.getByRole('link', { name: 'View profile' });
  await expect(profile).toHaveAttribute('href', target.profile);
  await profile.click();
  await expect(page).toHaveURL(target.profile);
});

test('the profile viewer retains the original artist credit and has no self-link', async ({ page }) => {
  await page.goto('/npcs/don-jon-raskin/');
  const trigger = page.getByRole('link', { name: 'View portrait of Don-Jon Raskin' });
  await trigger.click();
  const viewer = page.locator('#art-viewer');
  await expect(viewer.locator('.art-track img')).toHaveCount(1);
  await expect(viewer.locator('.art-profile')).toBeHidden();
  await expect(viewer.locator('.art-credit')).toContainText('Olga Drebas');
  await expect(viewer.locator('.art-original')).toHaveAttribute('href', /\/images\/creatures\/don-jon-raskin\.webp$/);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the directory and profile portrait open the original directly', async ({ page }) => {
    for (const route of ['/npcs/', '/npcs/adabra-gwynn/']) {
      await page.goto(route);
      await page.getByRole('link', { name: 'View portrait of Adabra Gwynn' }).click();
      await expect(page).toHaveURL('/images/npcs/adabra-gwynn.webp');
    }
  });
});
