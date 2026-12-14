import { expect, test } from '@playwright/test';
import { settledScroll, touchGesture } from './touch';

const berries = ['bounce', 'splash', 'supper'].map(name => `/images/comics/session-10-goodberries/${name}.webp`);
const supper = '/sessions/session-10/#scene-goodberries';
const kitchen = ['kitchen', 'bread', 'shin'].map(name => `/images/comics/session-2-kitchen/${name}.webp`);
const kitchenScene = '/sessions/session-2/#scene-s079c229890';

test('a native swipe on the home comic reveals the next panel before a tap opens it', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/');
  const track = page.locator('.comic-track');
  const second = track.locator(':scope > figure').nth(1);
  const link = second.locator('.recap-comic-full');
  await track.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await settledScroll(page);
  const box = (await track.boundingBox())!;
  const y = box.y + box.height * .35;
  const session = await page.context().newCDPSession(page);
  await touchGesture(page, session, [{ from: { x: box.x + box.width - 32, y }, to: { x: box.x + 32, y } }]);
  await expect(link).toBeInViewport({ ratio: .98 });
  const viewer = page.locator('#art-viewer');
  await expect(viewer).toBeHidden();
  expect(Math.abs(await settledScroll(page) - before)).toBeLessThan(2);
  const caption = await second.locator('.recap-comic-caption').innerText();
  await link.tap();
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', new URL(berries[1], page.url()).href);
  await expect(viewer.locator('.art-caption')).toContainText(caption);
  await expect(viewer.locator('.art-scene')).toBeVisible();
  await expect(viewer.locator('.art-scene')).toHaveJSProperty('href', new URL(supper, page.url()).href);
  const choices = viewer.getByRole('group', { name: 'Comic panels' }).getByRole('button');
  await expect(choices.nth(1)).toHaveAttribute('aria-current', 'step');
  await choices.first().tap();
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 3');
  await choices.last().tap();
  await expect(viewer.locator('.art-counter')).toHaveText('3 / 3');
  await expect(choices.last()).toHaveAttribute('aria-current', 'step');
});

test('phone controls, keyboard navigation and viewer focus work with reduced motion', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Wide screens show the complete strip.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const strip = page.locator('.comic-strip');
  const links = strip.locator('.comic-track > figure a.recap-comic-full');
  const status = strip.locator('.comic-controls').getByRole('status');
  await expect(strip.getByRole('heading')).toHaveText('Two goodberries');
  await expect(links).toHaveCount(3);
  await expect(strip.locator('.comic-track')).toHaveCSS('scroll-behavior', 'auto');
  await strip.getByRole('button', { name: 'Next panel' }).tap();
  await expect(status).toHaveText('Panel 2 of 3');
  await expect(strip.locator('.loose-berry')).toHaveCSS('animation-name', 'none');
  await links.nth(1).press('ArrowRight');
  await expect(links.last()).toBeFocused();
  await expect(status).toHaveText('Panel 3 of 3');
  await page.keyboard.press('Enter');
  await expect(page.locator('#art-viewer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#art-viewer')).toBeHidden();
  await expect(links.last()).toBeFocused();
  await strip.getByRole('button', { name: 'Previous panel' }).tap();
  await expect(status).toHaveText('Panel 2 of 3');
});

test('gallery comics read as twelve panels with the corresponding scene for each', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery/#comics');
  const strips = page.locator('.comic-strip');
  await expect(strips.getByRole('heading')).toHaveText(['Two goodberries', 'The third window boost', 'Three moments at the hatch', 'Too many questions']);
  await expect(strips.last().locator('.bread-steam')).toHaveCSS('animation-name', 'none');
  if (!isMobile) await expect(strips.first().locator('.comic-controls')).toBeHidden();
  const panels = strips.locator('.comic-track > figure .recap-comic-full');
  const expected = [
    ...berries.map(path => [path, supper]),
    ...['seated', 'straining', 'retreat'].map(name => [`/images/comics/session-8-window/${name}.webp`, '/sessions/session-8/#scene-s8d4edca676']),
    ['/images/comics/session-8-hatch/closed.webp', '/sessions/session-8/#scene-sb893d2e8ff'],
    ['/images/comics/session-8-hatch/catch.webp', '/sessions/session-8/#scene-s4fb47213c9'],
    ['/images/comics/session-8-hatch/open.webp', '/sessions/session-8/#scene-s4fb47213c9'],
    ...kitchen.map(path => [path, kitchenScene]),
  ];
  expect(await panels.evaluateAll(links => links.map(a => a.getAttribute('href')))).toEqual(expected.map(([path]) => path));
  await panels.first().click();
  const viewer = page.locator('#art-viewer');
  for (const [i, [path, scene]] of expected.entries()) {
    if (i > 0) await page.keyboard.press('ArrowRight');
    await expect(viewer.locator('.art-counter')).toHaveText(`${i + 1} / ${expected.length}`);
    await expect(viewer.locator('.art-original')).toHaveJSProperty('href', new URL(path, page.url()).href);
    await expect(viewer.locator('.art-scene')).toHaveJSProperty('href', new URL(scene, page.url()).href);
  }
  await page.keyboard.press('Escape');
  await page.locator('.gallery-full').first().click();
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', kitchenScene);
  await expect(viewer.locator('.art-series')).toBeHidden();
  await expect(viewer.locator('.art-panels')).toBeHidden();
  await expect(viewer.locator('.art-track img')).toHaveCount(await page.locator('.gallery-full').count());
});

test('reading the scene from a recap panel closes the dialog and reaches the prose', async ({ page }) => {
  await page.goto('/sessions/session-10/#recap-comic-goodberries');
  await page.locator('#recap-comic-goodberries .recap-comic-full').first().click();
  await page.locator('#art-viewer .art-scene').click();
  await expect(page.locator('#art-viewer')).toBeHidden();
  await expect(page).toHaveURL(supper);
  await expect(page.locator('#scene-goodberries')).toBeInViewport();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });

  test('the kitchen sequence keeps the three paintings and the original scene', async ({ page }) => {
    await page.goto('/sessions/session-2/#recap-comic-kitchen');
    const strip = page.locator('#recap-comic-kitchen');
    await expect(strip.locator('h3')).toHaveText('Too many questions');
    for (const [index, url] of kitchen.entries()) {
      const figure = strip.locator('.recap-comic-panel').nth(index);
      await expect(figure.locator('img')).toHaveAttribute('alt', /\S/);
      await expect(figure.locator('img')).toHaveAttribute('srcset', /480w,.*960w/);
      await expect(figure.locator('.recap-comic-full')).toHaveAttribute('href', url);
      await expect(figure.locator('.recap-comic-source')).toHaveJSProperty('href', new URL(kitchenScene, page.url()).href);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await strip.locator('.recap-comic-source').last().click();
    await expect(page).toHaveURL(kitchenScene);
  });

  test('Session 10 keeps all three responsive panels, captions and native links', async ({ page }) => {
    await page.goto('/sessions/session-10/#recap-comic-goodberries');
    const panels = page.locator('#recap-comic-goodberries[data-recap-comic] .recap-comic-panel');
    await expect(panels).toHaveCount(3);
    for (const [index, original] of berries.entries()) {
      const panel = panels.nth(index);
      await expect(panel.locator('.recap-comic-full')).toHaveAttribute('href', original);
      await expect(panel.locator('.recap-comic-caption')).toHaveText(/\p{L}/u);
      await expect(panel.locator('.recap-comic-source')).toHaveAttribute('href', '#scene-goodberries');
      const image = panel.locator('.recap-comic-full > img');
      await expect(image).toHaveAttribute('alt', /\S/);
      await expect(image).toHaveAttribute('srcset', /480w,.*960w/);
      await expect(image).toHaveAttribute('sizes', /\S/);
      await expect(image).toHaveAttribute('width', '960');
      await expect(image).toHaveAttribute('height', '720');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await panels.first().locator('.recap-comic-source').click();
    await expect(page).toHaveURL(supper);
    await panels.last().locator('.recap-comic-full').click();
    await expect(page).toHaveURL(berries[2]);
  });
});
