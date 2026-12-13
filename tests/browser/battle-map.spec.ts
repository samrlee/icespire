import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

// Synthetic artwork only. Keep the filename constant to test save isolation.
async function openMap(page: Page, background = '#ddffee') {
  const buffer = await sharp({ create: { width: 600, height: 400, channels: 3, background } }).png().toBuffer();
  await page.locator('#battle-file').setInputFiles({ name: 'map.png', mimeType: 'image/png', buffer });
  await expect(page.locator('#battle-board')).toBeVisible();
}

async function drag(page: Page, from: number, to: number, top = 0.5, bottom = 0.5) {
  const board = page.locator('#battle-board');
  await board.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await board.boundingBox())!;
  await page.mouse.move(x + width * from, y + height * top);
  await page.mouse.down();
  await page.mouse.move(x + width * to, y + height * bottom, { steps: 5 });
  await page.mouse.up();
}

async function openPlayerView(page: Page) {
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open player view' }).click();
  const player = await popup;
  await expect(player.locator('img')).toHaveCount(0);
  const screen = player.locator('canvas');
  await expect(screen).toBeVisible();
  await page.bringToFront();
  // Read the projected pixels, independent of CSS scaling and device pixel ratio.
  return (x: number) => screen.evaluate((canvas: HTMLCanvasElement, x) =>
    Array.from(canvas.getContext('2d')!.getImageData(canvas.width * x, canvas.height / 2, 1, 1).data), x);
}

test('place a party member and toggle visibility by touch or mouse', async ({ page, isMobile }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  const board = page.locator('#battle-board');
  const dax = page.getByRole('button', { name: /Dax/ });
  if (isMobile) {
    await dax.tap();
    await board.tap();
  } else {
    await dax.click();
    await board.click();
  }
  await page.getByRole('button', { name: 'Hide token' }).click();
  await expect(page.getByRole('button', { name: 'Show token' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('calibrated distances count diagonal squares and survive zoom and reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM measures on a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const scale = page.locator('#battle-scale-note');
  const distance = page.locator('#battle-distance');
  await button('Set scale').click();
  await drag(page, 0.1, 0.6, 0.2, 0.2);
  await expect(scale).toContainText('1 square = 5 ft');
  await expect(page.getByLabel('Snap to squares')).toBeChecked();
  await button('Add enemy').click();
  await drag(page, 0.15, 0.15, 0.275, 0.275);
  await drag(page, 0.15, 0.47, 0.275, 0.57);
  await expect(distance).toContainText('15 ft');
  await button('Measure').click();
  await drag(page, 0.15, 0.45, 0.275, 0.575);
  await expect(distance).toContainText('15 ft');
  await expect(distance).toContainText('3 squares');
  await button('Zoom in').click();
  await drag(page, 0.2, 0.65, 0.4, 0.4);
  await expect(distance).toContainText('15 ft');
  await page.reload();
  await openMap(page);
  await expect(scale).toContainText('1 square = 5 ft');
  await button('Set scale').click();
  await page.getByRole('combobox', { name: 'Reference' }).selectOption('bar');
  await page.getByLabel('Printed distance').fill('100');
  await drag(page, 0.1, 0.6);
  await button('Measure').click();
  await drag(page, 0.1, 0.35);
  await expect(distance).toHaveText('50 ft');
});

test('the second window only shows revealed map pixels and visible tokens', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const pixel = await openPlayerView(page);
  const art = [221, 255, 238, 255];
  const fog = await pixel(0.3);
  expect(fog).not.toEqual(art);
  await button('Reveal').click();
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  await expect.poll(() => pixel(0.3)).toEqual(art);
  expect(await pixel(0.8)).toEqual(fog);
  await button('Cover').click();
  await drag(page, 0.5, 0.2, 0.7, 0.3);
  await expect.poll(() => pixel(0.3)).toEqual(fog);
  await button('Undo').click();
  await expect.poll(() => pixel(0.3)).toEqual(art);

  await button('Add enemy').click();
  await drag(page, 0.3, 0.3);
  await expect.poll(() => pixel(0.3)).not.toEqual(art);
  await button('Hide token').click();
  await expect.poll(() => pixel(0.3)).toEqual(art);
  await button('Show token').click();
  await expect.poll(() => pixel(0.3)).not.toEqual(art);
  await drag(page, 0.3, 0.8);
  await expect.poll(() => pixel(0.3)).toEqual(art);
  expect(await pixel(0.8)).toEqual(fog);
  await page.getByLabel('Place enemies hidden').check();
  await button('Add enemy').click();
  await drag(page, 0.3, 0.3);
  await expect(button('Show token')).toBeVisible();
  expect(await pixel(0.3)).toEqual(art);
  await button('Blackout').click();
  expect(await pixel(0.3)).toEqual(fog);
  await button('End blackout').click();
  expect(await pixel(0.3)).toEqual(art);

  await page.reload();
  await openMap(page);
  const restored = await openPlayerView(page);
  await expect.poll(() => restored(0.3)).toEqual(art);
  await button('Reveal').click();
  await drag(page, 0.6, 0.95, 0.3, 0.7);
  await expect.poll(() => restored(0.65)).toEqual(art);
  expect(await restored(0.8)).not.toEqual(art);

  await page.reload();
  await openMap(page, '#ffffcc');
  const fresh = await openPlayerView(page);
  expect(await fresh(0.3)).toEqual(fog);
});
