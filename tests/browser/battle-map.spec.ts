import { test, expect, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';

// Synthetic artwork only.
async function mapFile(name: string, background: string, width = 600, height = 400) {
  const buffer = await sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
  return { name, mimeType: 'image/png', buffer };
}

// Keep the filename constant to test save isolation.
async function openMap(page: Page, background = '#ddffee') {
  await page.locator('#battle-file').setInputFiles(await mapFile('map.png', background));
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
  return readPixels(screen);
}

// Read the projected pixels, independent of CSS scaling and device pixel ratio.
function readPixels(screen: Locator) {
  return (x: number, y = 0.5) => screen.evaluate((canvas: HTMLCanvasElement, point) =>
    Array.from(canvas.getContext('2d')!.getImageData(canvas.width * point.x, canvas.height * point.y, 1, 1).data), { x, y });
}

function trackOfficialMapRequests(page: Page) {
  const requests: string[] = [];
  page.context().on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/battle-map/official/')) requests.push(path);
  });
  return requests;
}

test('the shared tutorial rehearses a session without opening the catalog or changing saves', async ({ page }) => {
  const requests = trackOfficialMapRequests(page);
  const key = 'battle-map:v1:' + '0'.repeat(64);
  await page.addInitScript(key => localStorage.setItem(key, 'existing save'), key);
  await page.goto('/battle-map/?tutorial=1');
  await expect(page.locator('#battle-guide')).toBeVisible();
  const action = page.locator('#battle-guide-action');
  for (let step = 1; step <= 5; step++) {
    await expect(page.locator('#battle-step')).toHaveText(`Step ${step} of 5`);
    await expect(action).toContainText('Show me');
    await action.click();
    if (step < 5) {
      await expect(action).toContainText('Next');
      await action.click();
    }
  }
  await expect(page.getByRole('button', { name: 'Back to DM' })).toBeVisible();
  expect(requests).toEqual([]);
  const saves = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('battle-map:v1:')));
  expect(saves).toEqual([[key, 'existing save']]);

  await expect(action).toContainText('Choose official map');
  await action.click();
  await expect(page).toHaveURL('/battle-map/');
  await expect(page.locator('#battle-guide')).toBeHidden();
  await expect(page.locator('#battle-official-shelf article')).toHaveCount(17);
});

test('the tutorial link starts a fresh lesson and allows an early exit', async ({ page }) => {
  await page.goto('/battle-map/');
  await page.locator('#battle-tutorial-link').click();
  await expect(page).toHaveURL('/battle-map/?tutorial=1');
  await expect(page.locator('#battle-step')).toHaveText('Step 1 of 5');
  await page.getByRole('button', { name: 'Exit tutorial' }).click();
  await expect(page).toHaveURL('/battle-map/');
  await expect(page.locator('#battle-guide')).toBeHidden();
  await expect(page.locator('#battle-official')).toBeVisible();
});

test('the guide recognizes real moves and keeps prompts off the TV', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/?tutorial=1');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const next = () => button('Next').click();
  const pixel = await openPlayerView(page);
  const fog = await pixel(0.15);
  expect(await pixel(0.15, 0.25)).toEqual(fog); // Gold corner on the DM board.
  await expect(button('Zoom to room')).toBeDisabled();
  await button('Reveal').click();
  await drag(page, 0.15, 0.45, 0.25, 0.75);
  await expect.poll(() => pixel(0.3)).not.toEqual(fog);
  expect(await pixel(0.5)).toEqual(fog);
  await button('Zoom to room').click();
  await expect.poll(() => pixel(0.5)).not.toEqual(fog);
  await button('Fit').click();
  await next();
  await button('Dax').click();
  const row = 5.5 / 12;
  await drag(page, 0.225, 0.225, row, row);
  await next();
  // Start near a corner of the occupied square, just outside the circular portrait.
  await drag(page, 0.205, 0.355, 5.1 / 12, 5.1 / 12);
  await expect(page.locator('#battle-prompt')).toContainText('15 ft');
  await next();
  await button('Add enemy').click();
  await drag(page, 0.725, 0.725, row, row);
  expect(await pixel(0.725, row)).toEqual(fog);
  await next();
  await button('Player preview').click();
  await expect(page.locator('#battle-guide-action')).toHaveText('Choose official map');
  await button('Restart').click();
  await expect(page.locator('#battle-step')).toHaveText('Step 1 of 5');
  await expect.poll(() => pixel(0.3)).toEqual(fog);
  await expect(button('End blackout')).toBeVisible();
});

test('the DM opens the official catalog on demand and only the selected map loads in full', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const requests = trackOfficialMapRequests(page);
  const originals = () => requests.filter(path => /\.(jpg|png)$/i.test(path));
  await page.goto('/battle-map/');
  expect(requests).toEqual([]);
  await page.locator('#battle-official').click();
  const shelf = page.locator('#battle-official-shelf');
  await expect(shelf.locator('article')).toHaveCount(17);
  await expect(shelf.locator('article button')).toHaveCount(17);
  await expect(shelf.locator('article img[src$=".webp"]')).toHaveCount(17);
  expect(requests).toContain('/battle-map/official/catalog.json');
  await expect.poll(() => requests.some(path => path.endsWith('.webp'))).toBe(true);
  expect(originals()).toHaveLength(0);

  const choice = shelf.getByRole('button', { name: /Umbrage Hill.*Player/i });
  await choice.click();
  await expect(page.locator('#battle-board')).toBeVisible();
  await expect(page.locator('#battle-scale-note')).toContainText('1 square = 5 ft');
  const pixel = await openPlayerView(page);
  await expect(page.locator('#battle-live')).toContainText('Live');
  const fog = await pixel(0.3);
  expect(Math.max(...fog.slice(0, 3))).toBeLessThan(50);
  await page.getByRole('button', { name: 'Reveal', exact: true }).click();
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  await expect.poll(() => pixel(0.3)).not.toEqual(fog);
  expect(await pixel(0.8)).toEqual(fog);
  await page.locator('#battle-library').click();
  await expect(choice).toBeVisible();
  expect(originals()).toHaveLength(1);
});

test('the library persists imported maps and player preview conceals unrevealed rooms', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM prepares maps on a laptop.');
  await page.goto('/battle-map/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const shelf = page.locator('#battle-shelf');
  const board = page.locator('#battle-board');
  await page.locator('#battle-import').setInputFiles([
    await mapFile('hall.png', '#ddffee'), await mapFile('cellar.png', '#ffffcc', 2888, 1838),
  ]);
  await expect(shelf).toContainText(/hall/i);
  await expect(shelf).toContainText(/cellar/i);
  await page.reload();
  await shelf.getByRole('button', { name: /cellar/i }).click();
  await expect(page.locator('#battle-scale-note')).toContainText('1 square = 5 ft');
  await button('Map library').click();
  await shelf.getByRole('button', { name: /hall/i }).click();
  await expect(board).toBeVisible();
  const pixel = readPixels(board);
  await button('Player preview').click();
  await expect(button('Reveal')).toBeHidden();
  const fog = await pixel(0.3);
  expect(Math.max(...fog.slice(0, 3))).toBeLessThan(50);
  await button('Back to DM').click();
  await button('Reveal').click();
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  await button('Player preview').click();
  await expect.poll(() => pixel(0.3)).toEqual([221, 255, 238, 255]);
  expect(await pixel(0.8)).toEqual(fog);
});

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
  await button('Player preview').click();
  const preview = readPixels(page.locator('#battle-board'));
  expect(await preview(0.3)).toEqual(art);
  expect(await preview(0.8)).toEqual(fog);
  expect(await pixel(0.3)).toEqual(fog);
  await button('Back to DM').click();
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
