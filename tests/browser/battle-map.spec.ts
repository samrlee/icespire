import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// Use synthetic artwork for interactions that don't depend on a specific scan.
async function mapFile(name: string, background: string, width = 600, height = 400) {
  const buffer = await sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
  return { name, mimeType: 'image/png', buffer };
}

// Keep the filename constant to test save isolation.
async function openMap(page: Page, background = '#ddffee') {
  await page.locator('#battle-file').setInputFiles(await mapFile('map.png', background));
  await expect(page.locator('#battle-board')).toBeVisible();
}

async function chooseBox(page: Page, tool: 'Reveal' | 'Cover') {
  await page.getByRole('button', { name: tool, exact: true }).click();
  await page.getByRole('button', { name: 'Free box', exact: true }).click();
}

// Keep the two canvases in the same coordinate system for exact pixel comparisons.
async function followDM(page: Page) {
  await page.locator('#battle-camera').selectOption('follow');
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
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests = trackOfficialMapRequests(page);
  const key = 'battle-map:v1:' + '0'.repeat(64);
  await page.addInitScript(key => localStorage.setItem(key, 'existing save'), key);
  await page.goto('/battle-map/?tutorial=1');
  await expect(page.locator('#battle-guide')).toBeVisible();
  const action = page.locator('#battle-guide-action');
  for (let step = 1; step <= 6; step++) {
    await expect(page.locator('#battle-step')).toHaveText(`Step ${step} of 6`);
    await expect(action).toContainText('Show me');
    await action.click();
    await expect(page.locator('#battle-pointer')).toBeHidden();
    if (step < 6) {
      await expect(action).toContainText('Next');
      if (step === 5) {
        await expect(page.locator('#battle-concealed')).toContainText('1 in fog');
        await expect(page.locator('#battle-concealed')).toContainText('1 hidden');
        await page.locator('#battle-concealed').click();
        await expect(page.locator('[data-topic=visibility][open]')).toContainText('Show token');
        await page.locator('#battle-tool-guide button').click();
      }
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
  await expect(page.locator('#battle-official-shelf article')).toHaveCount(16);
});

test('a demonstration can be stopped, replayed and practised by hand', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/battle-map/?tutorial=1');
  const action = page.locator('#battle-guide-action');
  const pointer = page.locator('#battle-pointer svg');
  await action.click();
  await expect(action).toHaveText('Stop');
  await expect(pointer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(action).toHaveText('Show me');
  await expect(pointer).toBeHidden();
  await expect(page.locator('[data-demo-target]')).toHaveCount(0);
  await expect(page.locator('#battle-undo')).toBeDisabled();
  await action.click();
  await expect(action).toHaveText('Next', { timeout: 10_000 });
  await expect(pointer).toBeHidden();
  await page.locator('#battle-try').click();
  await expect(action).toHaveText('Show me');
  await expect(page.locator('#battle-undo')).toBeDisabled();
  await page.locator('[data-tool=reveal]').click();
  await page.locator('[data-fog=tiles]').click();
  await expect(page.locator('[data-fog=area]')).toHaveAttribute('data-guide-target', '');
  await page.locator('[data-fog=area]').click();
  await expect(page.locator('#battle-prompt')).toContainText('two gold dots');
});

test('the tool guide opens on the current lesson and searches without changing the board', async ({ page }) => {
  const requests = trackOfficialMapRequests(page);
  await page.goto('/battle-map/?tutorial=1');
  const guide = page.locator('#battle-tool-guide');
  await page.locator('#battle-guide-help').click();
  await expect(guide.locator('[data-topic=fog][open]')).toContainText('Tile area');
  const search = guide.getByRole('searchbox');
  await search.fill('roof');
  await expect(guide.locator('details[open]')).toHaveCount(1);
  await expect(guide.locator('[data-topic=outside]')).toBeVisible();
  await search.fill('no such tool');
  await expect(guide.getByRole('status')).toContainText('No matching tools');
  await search.press('Escape');
  await expect(guide).toBeHidden();
  await expect(page.locator('#battle-step')).toHaveText('Step 1 of 6');
  await expect(page.locator('#battle-undo')).toBeDisabled();
  await page.keyboard.press('?');
  await page.locator('#battle-keys [data-tool-guide]').click();
  await expect(search).toHaveValue('');
  await expect(guide.locator('details:visible')).toHaveCount(16);
  await guide.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('#battle-keys')).toBeVisible();
  expect(requests).toEqual([]);
});

test('the tutorial link starts a fresh lesson and allows an early exit', async ({ page }) => {
  await page.goto('/battle-map/');
  await page.locator('#battle-tutorial-link').click();
  await expect(page).toHaveURL('/battle-map/?tutorial=1');
  await expect(page.locator('#battle-step')).toHaveText('Step 1 of 6');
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
  await followDM(page);
  const fog = await pixel(0.15);
  expect(await pixel(0.15, 0.25)).toEqual(fog); // Gold corner on the DM board.
  await expect(button('Zoom to room')).toBeDisabled();
  await button('Reveal').click();
  await expect(button('Tile area')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, 3.5 / 20, 8.5 / 20, 3.5 / 12, 8.5 / 12);
  await expect.poll(() => pixel(0.3)).not.toEqual(fog);
  const dm = readPixels(page.locator('#battle-board'));
  const secretDoor = await dm(0.375, 206 / 720);
  expect(await pixel(0.375, 206 / 720)).not.toEqual(secretDoor);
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
  await expect(page.locator('#battle-guide-action')).toHaveText('Show me');
  const litRoom = await pixel(0.275, 7.5 / 12);
  await page.locator('#battle-ambush').check();
  await button('Add enemy').click();
  await drag(page, 0.275, 0.275, 7.5 / 12, 7.5 / 12);
  await expect(page.locator('#battle-prompt')).toContainText('crossed-out eye');
  expect(await pixel(0.275, 7.5 / 12)).toEqual(litRoom);
  await next();
  await button('Player preview').click();
  await expect(page.locator('#battle-guide-action')).toHaveText('Choose official map');
  await button('Restart').click();
  await expect(page.locator('#battle-step')).toHaveText('Step 1 of 6');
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
  await expect(shelf.locator('article')).toHaveCount(16);
  await expect(shelf.locator('article button')).toHaveCount(16);
  await expect(shelf.locator('article button').filter({ hasText: 'DM + player' })).toHaveCount(16);
  await expect(shelf.locator('article img[src$=".webp"]')).toHaveCount(16);
  expect(requests).toContain('/battle-map/official/catalog.json');
  await expect.poll(() => requests.some(path => path.endsWith('.webp'))).toBe(true);
  expect(originals()).toHaveLength(0);

  const choice = shelf.getByRole('button', { name: /Umbrage Hill.*Player/i });
  await choice.click();
  await expect(page.locator('#battle-board')).toBeVisible();
  await expect(page.locator('#battle-scale-note')).toContainText('1 square = 5 ft');
  const pixel = await openPlayerView(page);
  await expect(page.locator('#battle-live')).toContainText('Live');
  await followDM(page);
  const fog = await pixel(0.3);
  expect(Math.max(...fog.slice(0, 3))).toBeLessThan(50);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  await expect.poll(() => pixel(0.3)).not.toEqual(fog);
  expect(await pixel(0.8)).toEqual(fog);
  await page.locator('#battle-library').click();
  await expect(choice).toBeVisible();
  expect(originals()).toHaveLength(2);
});

async function officialCatalog(): Promise<{ name: string; edition: string; image: string; player?: string }[]> {
  const path = new URL('../../dist/battle-map/official/catalog.json', import.meta.url);
  return JSON.parse(await readFile(path, 'utf8'));
}

test('the shrine exterior stays private until confirmed and its roof conceals rooms and enemies', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const sheet = (await officialCatalog()).find(m => m.name === 'Shrine of Savras' && m.player)!;
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/battle-map/');
  await button('Choose official map').click();
  await page.locator('#battle-official-shelf button').filter({ hasText: sheet.name }).click();
  const tv = await openPlayerView(page);
  await followDM(page);
  // Decode the player JPEG with the same browser as the TV to allow for codec differences.
  const art = await page.evaluate(async file => {
    const image = await createImageBitmap(await (await fetch('/battle-map/official/' + file)).blob());
    const ctx = document.createElement('canvas').getContext('2d')!;
    const pixel = (x: number, y: number) => {
      ctx.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    };
    const samples = { ground: pixel(650, 500), floor: pixel(1000, 850), roof: pixel(2269, 850) };
    image.close();
    return samples;
  }, sheet.player);
  expect(art.roof).not.toEqual(art.floor);
  const ground = () => tv(650.5 / 2888, 500.5 / 1838);
  const room = () => tv(1000.5 / 2888, 850.5 / 1838);
  const fog = await ground();
  await button('Reveal').click();
  const outside = page.locator('#battle-outside');
  await outside.click();
  await expect(page.locator('#battle-outside-dialog')).toBeVisible();
  await expect(page.locator('#battle-roof')).toBeChecked();
  expect(await ground()).toEqual(fog);
  expect(await room()).toEqual(fog);
  await page.locator('#battle-outside-cancel').click();
  await expect(button('Undo')).toBeDisabled();
  expect(await ground()).toEqual(fog);

  await outside.click();
  await page.locator('#battle-outside-apply').click();
  await expect.poll(ground).toEqual(art.ground);
  expect(await room()).toEqual(art.roof);
  expect(await tv(2270.5 / 2888, 850.5 / 1838)).toEqual(fog); // Original inset stays dark.
  await button('Undo').click();
  await expect.poll(ground).toEqual(fog);
  expect(await room()).toEqual(fog);
  await button('Redo').click();
  await expect.poll(room).toEqual(art.roof);
  await page.locator('#battle-show-roofs').uncheck();
  await expect.poll(room).toEqual(fog);
  expect(await ground()).toEqual(art.ground);
  await page.locator('#battle-show-roofs').check();
  await expect.poll(room).toEqual(art.roof);

  for (const tool of ['Reveal', 'Cover'] as const) {
    await chooseBox(page, tool);
    await drag(page, 960 / 2888, 1040 / 2888, 810 / 1838, 890 / 1838);
    await expect.poll(room).toEqual(tool === 'Reveal' ? art.floor : art.roof);
    expect(await ground()).toEqual(art.ground);
    if (tool === 'Reveal') {
      await outside.click();
      await page.locator('#battle-outside-apply').click();
      expect(await room()).toEqual(art.floor);
    }
  }
  await button('Add enemy').click();
  await drag(page, 22.5 / 66, 22.5 / 66, 19.5 / 42, 19.5 / 42);
  await expect(page.locator('#battle-name')).toContainText('In fog');
  expect(await room()).toEqual(art.roof);
  await button('Player preview').click();
  expect(await readPixels(page.locator('#battle-board'))(1000.5 / 2888, 850.5 / 1838)).toEqual(art.roof);
});

test('Umbrage Hill keeps the windmill dark and a custom copy cannot inherit a preset by name', async ({ page }) => {
  await page.goto('/battle-map/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Choose official map').click();
  await page.locator('#battle-official-shelf button').filter({ hasText: 'Umbrage Hill' }).click();
  await followDM(page);
  await button('Add enemy').click();
  await page.locator('#battle-board').click();
  await button('Reveal').click();
  await page.locator('#battle-outside').click();
  await expect(page.locator('#battle-outside-dialog')).toBeVisible();
  await expect(page.locator('#battle-outside-tokens')).toHaveText('1 enemy will become visible.');
  await expect(page.locator('#battle-roof')).toBeHidden();
  await page.locator('#battle-outside-apply').click();
  await button('Player preview').click();
  const board = readPixels(page.locator('#battle-board'));
  expect(await board(980.5 / 2888, 1200.5 / 1838)).toEqual([8, 11, 14, 255]);
  await button('Back to DM').click();
  await button('Map library').click();
  await page.locator('#battle-file').setInputFiles(await mapFile('Umbrage Hill.png', '#ddffee', 2888, 1838));
  await button('Reveal').click();
  await expect(page.locator('#battle-outside')).toBeHidden();
});

test('both player views retain the prepared artwork through zoom and undo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const sheet = (await officialCatalog()).find(m => m.name === 'Woodland Manse' && m.player)!;
  // Compare a corrected pixel with the original before and after changing the view.
  const left = 1928, top = 1157;
  const x = (left + 0.5) / 2888, y = (top + 0.5) / 1838;
  const sample = async (path: string) => Array.from(await sharp(path)
    .extract({ left, top, width: 1, height: 1 }).ensureAlpha().raw().toBuffer());
  const prepared = await sample('dist/battle-map/official/' + sheet.player);
  const original = await sample('offical-assets/Maps/map-14.01-woodland-manse-player.jpg');
  expect(original[1] - prepared[1]).toBeGreaterThan(50);

  await page.goto('/battle-map/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Choose official map').click();
  await page.locator('#battle-official-shelf button').filter({ hasText: sheet.name }).click();
  const tv = await openPlayerView(page);
  await followDM(page);
  const board = readPixels(page.locator('#battle-board'));
  const fog = await tv(x, y);
  async function checkViews(u: number, v: number, expected: number[]) {
    expect(await tv(u, v)).toEqual(expected);
    await button('Player preview').click();
    expect(await board(u, v)).toEqual(expected);
    await button('Back to DM').click();
  }
  await chooseBox(page, 'Reveal');
  await drag(page, x - 0.05, x + 0.05, y - 0.05, y + 0.05);
  await checkViews(x, y, prepared);
  await button('Zoom in').click();
  const u = 0.5 + (x - 0.5) * 1.5, v = 0.5 + (y - 0.5) * 1.5;
  const zoomed = await tv(u, v);
  expect(zoomed).not.toEqual(fog);
  expect(original[1] - zoomed[1]).toBeGreaterThan(50);
  await chooseBox(page, 'Cover');
  await drag(page, u - 0.03, u + 0.03, v - 0.03, v + 0.03);
  expect(await tv(u, v)).toEqual(fog);
  await button('Undo').click();
  await checkViews(u, v, zoomed);
  await button('Fit').click();
  await checkViews(x, y, prepared);

  // A local copy of this player edition also needs the protected artwork.
  await button('Map library').click();
  await page.locator('#battle-file').setInputFiles('offical-assets/Maps/map-14.01-woodland-manse-player.jpg');
  await followDM(page);
  await chooseBox(page, 'Reveal');
  await drag(page, x - 0.05, x + 0.05, y - 0.05, y + 0.05);
  expect(await tv(x, y)).toEqual(fog);
  await button('End blackout').click();
  await checkViews(x, y, prepared);
});

// Flat colors make accidentally sharing the DM's artwork visible anywhere on the canvas.
const dmArt = [255, 85, 51, 255];
const playerArt = [51, 170, 255, 255];

async function openColorCodedMap(page: Page, name: 'Umbrage Hill' | 'Axeholm') {
  const catalog = await officialCatalog();
  const sheet = catalog.find(m => m.name === name && m.edition !== 'Player edition')!;
  if (name === 'Axeholm') {
    // Exercise the fallback for a future missing companion, including after reload.
    delete sheet.player;
    await page.route('**/battle-map/official/catalog.json', route => route.fulfill({ json: catalog }));
  }
  const dm = await mapFile('dm.png', '#ff5533');
  const player = await mapFile('player.png', '#33aaff');
  await page.route('**/battle-map/official/*.{jpg,png}', route => {
    const image = route.request().url().split('/').pop();
    const file = image === sheet.image ? dm : image === sheet.player ? player : undefined;
    if (!file) return route.abort();
    return route.fulfill({ body: file.buffer, contentType: file.mimeType });
  });
  await page.goto('/battle-map/');
  await page.locator('#battle-official').click();
  await page.locator('#battle-official-shelf').getByRole('button', { name: new RegExp(name) }).click();
  await expect(page.locator('#battle-board')).toBeVisible();
  return player;
}

test('paired editions keep the DM artwork off the TV and preview through fog edits', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await openColorCodedMap(page, 'Umbrage Hill');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const board = readPixels(page.locator('#battle-board'));
  const tv = await openPlayerView(page);
  await followDM(page);
  const fog = await tv(0.3);
  async function checkViews() {
    expect(await board(0.3)).toEqual(dmArt);
    expect(await tv(0.3)).toEqual(playerArt);
    expect(await tv(0.8)).toEqual(fog);
    await button('Player preview').click();
    expect(await board(0.3)).toEqual(playerArt);
    expect(await board(0.8)).toEqual(fog);
    await button('Back to DM').click();
  }
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  await checkViews();
  await chooseBox(page, 'Cover');
  await drag(page, 0.2, 0.5, 0.3, 0.7);
  expect(await tv(0.3)).toEqual(fog);
  await button('Undo').click();
  await checkViews();
});

test('an unpaired official map never falls back to the DM image', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const player = await openColorCodedMap(page, 'Axeholm');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const board = readPixels(page.locator('#battle-board'));
  const status = page.locator('#battle-pair-status');
  const input = page.locator('#battle-player-file');
  await expect(status).toContainText('No player map');
  const tv = await openPlayerView(page);
  await followDM(page);
  const fog = await tv(0.3);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  expect(await board(0.3)).toEqual(dmArt);
  expect(await tv(0.3)).not.toEqual(dmArt);
  await button('Player preview').click();
  expect(await board(0.3)).not.toEqual(dmArt);
  await button('Back to DM').click();

  await input.setInputFiles(await mapFile('wrong-size.png', '#33aaff', 300, 200));
  await expect(page.locator('#battle-alert')).toHaveText(/\S/);
  await expect(status).toContainText('No player map');
  expect(await tv(0.3)).not.toEqual(dmArt);
  await input.setInputFiles(player);
  await expect(button('End blackout')).toBeVisible();
  await expect(status).not.toContainText('No player map');
  await button('Player preview').click();
  expect(await board(0.3)).toEqual(playerArt);
  expect(await tv(0.3)).toEqual(fog);
  await button('Back to DM').click();
  await button('End blackout').click();
  expect(await tv(0.3)).toEqual(playerArt);
  expect(await board(0.3)).toEqual(dmArt);
  await expect(page.locator('#battle-pair-add')).toBeEnabled();
  await page.reload();
  await page.locator('#battle-official').click();
  await page.locator('#battle-official-shelf button').filter({ hasText: 'Axeholm' }).click();
  await expect(status).toContainText('Local player map');
  await followDM(page);
  await button('Player preview').click();
  expect(await board(0.3)).toEqual(playerArt);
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
  await followDM(page);
  const pixel = readPixels(board);
  await button('Player preview').click();
  await expect(button('Reveal')).toBeHidden();
  const fog = await pixel(0.3);
  expect(Math.max(...fog.slice(0, 3))).toBeLessThan(50);
  await button('Back to DM').click();
  await chooseBox(page, 'Reveal');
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

test('the player camera frames visible rooms independently of DM zoom, hold and blackout', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const camera = page.locator('#battle-camera');
  const tv = await openPlayerView(page);
  const board = readPixels(page.locator('#battle-board'));
  const art = [221, 255, 238, 255];
  const fog = await tv(0.5);
  await expect(camera).toHaveValue('auto');
  await chooseBox(page, 'Reveal');
  await drag(page, 0.12, 0.32, 0.4, 0.6);
  await expect.poll(() => tv(0.5)).toEqual(art);
  await button('Zoom in').click();
  expect(await tv(0.5)).toEqual(art);
  await button('Fit').click();

  await camera.selectOption('hold');
  await chooseBox(page, 'Reveal');
  await drag(page, 0.68, 0.88, 0.4, 0.6);
  expect(await tv(0.5)).toEqual(art);
  await camera.selectOption('auto');
  await expect.poll(() => tv(0.5)).toEqual(fog);
  expect(await tv(0.2)).toEqual(art);
  expect(await tv(0.8)).toEqual(art);

  await button('Blackout').click();
  await chooseBox(page, 'Cover');
  await drag(page, 0.65, 0.91, 0.35, 0.65);
  await button('Player preview').click();
  expect(await board(0.5)).toEqual(art);
  expect(await tv(0.5)).toEqual(fog);
  await button('Back to DM').click();
  await button('End blackout').click();
  expect(await tv(0.5)).toEqual(art);
  await button('Undo').click();
  await expect.poll(() => tv(0.5)).toEqual(fog);
  expect(await tv(0.8)).toEqual(art);
});

test('token size updates live and a single undo restores the entire slider drag', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tv = await openPlayerView(page);
  await followDM(page);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.25, 0.75, 0.25, 0.75);
  await button('Add enemy').click();
  await drag(page, 0.5, 0.5);
  const size = page.locator('#battle-size');
  const initial = await size.inputValue();
  const board = readPixels(page.locator('#battle-board'));
  const floor = await tv(0.53); // 18 pixels from the enemy's centre.
  expect(await tv(0.5)).not.toEqual(floor);
  await size.evaluate((input: HTMLInputElement) => {
    for (const value of ['24', '60']) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await expect.poll(() => tv(0.53)).not.toEqual(floor);
  const enlarged = await tv(0.53);
  expect(await board(0.53)).toEqual(enlarged);
  await size.dispatchEvent('change');
  await button('Player preview').click();
  expect(await board(0.53)).toEqual(enlarged);
  await button('Back to DM').click();
  await button('Undo').click();
  await expect(size).toHaveValue(initial);
  expect(await tv(0.53)).toEqual(floor);
  expect(await tv(0.5)).not.toEqual(floor);
});

test('the second window only shows revealed map pixels and visible tokens', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const pixel = await openPlayerView(page);
  await followDM(page);
  const art = [221, 255, 238, 255];
  const fog = await pixel(0.3);
  expect(fog).not.toEqual(art);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  await expect.poll(() => pixel(0.3)).toEqual(art);
  expect(await pixel(0.8)).toEqual(fog);
  await chooseBox(page, 'Cover');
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
  await followDM(page);
  await expect.poll(() => restored(0.3)).toEqual(art);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.6, 0.95, 0.3, 0.7);
  await expect.poll(() => restored(0.65)).toEqual(art);
  expect(await restored(0.8)).not.toEqual(art);

  await page.reload();
  await openMap(page, '#ffffcc');
  const fresh = await openPlayerView(page);
  expect(await fresh(0.3)).toEqual(fog);
});

test('a brush path is private until release and cancels or undoes as one edit', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tv = await openPlayerView(page);
  await button('Frame TV here').click();
  await expect(page.locator('#battle-camera')).toHaveValue('hold');
  const fog = await tv(0.25, 0.25);
  const art = [221, 255, 238, 255];
  await button('Reveal').click();
  await expect(button('Brush')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Tile area')).toBeHidden();
  await expect(button('Tile path')).toBeHidden();
  const board = page.locator('#battle-board');
  const { x, y, width, height } = (await board.boundingBox())!;
  const aim = (u: number, v: number) => page.mouse.move(x + width * u, y + height * v);
  const path = async () => {
    await aim(0.25, 0.25);
    await page.mouse.down();
    await aim(0.25, 0.75);
    await aim(0.75, 0.75);
  };
  await path();
  const tools = page.locator('#battle-fog');
  await expect(tools).toHaveJSProperty('inert', true);
  const draft = readPixels(page.locator('#battle-ink'));
  expect((await draft(0.25, 0.5))[3]).toBeGreaterThan(0);
  expect(await tv(0.25, 0.5)).toEqual(fog);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(tools).toHaveJSProperty('inert', false);
  await expect(button('Undo')).toBeDisabled();
  expect(await tv(0.25, 0.5)).toEqual(fog);
  await button('Reveal').click();
  await path();
  await page.mouse.up();
  await expect(tools).toHaveJSProperty('inert', false);
  expect(await tv(0.25, 0.5)).toEqual(art);
  expect(await tv(0.5, 0.75)).toEqual(art);
  expect(await tv(0.5, 0.5)).toEqual(fog);
  await page.keyboard.down('Shift');
  await drag(page, 0.25, 0.25);
  await page.keyboard.up('Shift');
  expect(await tv(0.25)).toEqual(fog);
  expect(await tv(0.25, 0.75)).toEqual(art);
  await button('Undo').click();
  expect(await tv(0.25)).toEqual(art);
  await button('Undo').click();
  expect(await tv(0.25)).toEqual(fog);
  expect(await tv(0.5, 0.75)).toEqual(fog);
});

test('tile area previews a whole rectangle privately and covers it in a single edit', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tv = await openPlayerView(page);
  await followDM(page);
  await button('Set scale').click();
  await drag(page, 0.1, 0.35, 0.2, 0.2); // 30 px squares, origin (60, 80).
  await button('Reveal').click();
  await expect(button('Tile area')).toHaveAttribute('aria-pressed', 'true');
  const board = page.locator('#battle-board');
  await board.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await board.boundingBox())!;
  const aim = (u: number, v: number) => page.mouse.move(x + width * u, y + height * v);
  const draft = readPixels(page.locator('#battle-ink'));
  const size = page.locator('#battle-fog-size');
  const fog = await tv(0.21, 0.29);
  const art = [221, 255, 238, 255];
  await aim(0.225, 0.3125);
  const highlight = await draft(0.21, 0.29);
  expect(highlight[3]).toBeGreaterThan(0);
  expect((await draft(0.275, 0.3125))[3]).toBe(0);
  await page.keyboard.down('Shift');
  expect((await draft(0.21, 0.29))[0]).toBeLessThan(highlight[0]);
  await page.keyboard.up('Shift');
  expect(await draft(0.21, 0.29)).toEqual(highlight);
  await page.mouse.down();
  await aim(0.55, 0.65);
  await aim(0.375, 0.4625);
  await expect(size).toHaveText('Reveal · 4 × 3 tiles');
  expect((await draft(0.385, 0.29))[3]).toBeGreaterThan(0);
  expect((await draft(0.55, 0.65))[3]).toBe(0);
  expect(await tv(0.21, 0.29)).toEqual(fog);
  await page.mouse.up();
  await expect(size).toBeHidden();
  // Check the outer corners inside the snapped tiles and the adjoining fog.
  for (const u of [0.21, 0.39]) for (const v of [0.29, 0.49]) {
    await expect.poll(() => tv(u, v)).toEqual(art);
  }
  expect(await tv(0.41, 0.35)).toEqual(fog);
  expect(await tv(0.31, 0.52)).toEqual(fog);
  await button('Cover').click();
  await aim(0.375, 0.4625);
  await page.mouse.down();
  await aim(0.225, 0.3125);
  await expect(size).toHaveText('Cover · 4 × 3 tiles');
  expect(await tv(0.39, 0.29)).toEqual(art);
  await page.mouse.up();
  await expect.poll(() => tv(0.39, 0.29)).toEqual(fog);
  await button('Undo').click();
  await expect.poll(() => tv(0.21, 0.49)).toEqual(art);
  await button('Undo').click();
  await expect.poll(() => tv(0.39, 0.29)).toEqual(fog);
  await button('Reveal').click();
  await aim(0.225, 0.3125);
  await page.mouse.down();
  await aim(0.375, 0.4625);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(size).toBeHidden();
  expect(await tv(0.39, 0.29)).toEqual(fog);
  await expect(button('Redo')).toBeEnabled();
});

test('free box has a crosshair, no hover stamp and applies only the rectangle dragged', async ({ page, isMobile }) => {
  await page.goto('/battle-map/');
  await page.locator('#battle-file').setInputFiles(await mapFile('grid.png', '#ddffee', 2888, 1838));
  await followDM(page);
  await chooseBox(page, 'Reveal');
  const board = page.locator('#battle-board');
  await board.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await board.boundingBox())!;
  const position = { x: width * 0.25, y: height * 0.25 };
  if (!isMobile) {
    await page.mouse.move(x + position.x, y + position.y);
    await expect(board).toHaveCSS('cursor', 'crosshair');
    const ink = readPixels(page.locator('#battle-ink'));
    expect((await ink(0.25, 0.25))[3]).toBe(0);
    await board.click({ position });
  } else await board.tap({ position });
  await expect(page.locator('#battle-undo')).toBeDisabled();
  await drag(page, 0.25, 0.55, 0.25, 0.5);
  await page.getByRole('button', { name: 'Player preview', exact: true }).click();
  const pixel = readPixels(board);
  expect(await pixel(0.26, 0.3)).toEqual([221, 255, 238, 255]);
  expect(await pixel(0.245, 0.3)).toEqual(await pixel(0.1, 0.3));
});

test('tap a calibrated tile or paint a wider path and cover just one square', async ({ page, isMobile }) => {
  await page.goto('/battle-map/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const map = await mapFile('floor.png', '#ddffee', 2888, 1838);
  const board = page.locator('#battle-board');
  const pixel = readPixels(board);
  const cell = (x: number, y: number) => pixel((x + 0.5) / 66, (y + 0.5) / 42);
  const art = [221, 255, 238, 255];
  const open = async () => {
    await page.locator('#battle-file').setInputFiles(map);
    await expect(board).toBeVisible();
    await followDM(page);
  };
  const tap = async () => {
    await board.scrollIntoViewIfNeeded();
    const { width, height } = (await board.boundingBox())!;
    const position = { x: width * 12.5 / 66, y: height * 12.5 / 42 };
    if (isMobile) await board.tap({ position });
    else await board.click({ position });
  };
  await open();
  await button('Reveal').click();
  await expect(button('Tile area')).toHaveAttribute('aria-pressed', 'true');
  await tap();
  await button('Player preview').click();
  const fog = await cell(11, 12);
  expect(fog).not.toEqual(art);
  expect(await cell(12, 12)).toEqual(art);
  await button('Back to DM').click();
  await button('Reveal').click();
  await button('Tile path').click();
  await button('3 × 3').click();
  if (isMobile) await tap();
  else await drag(page, 12.5 / 66, 18.5 / 66, 12.5 / 42, 12.5 / 42);
  await button('Cover').click();
  await button('1 × 1').click();
  await tap();
  await page.reload();
  await open();
  await button('Player preview').click();
  expect(await cell(12, 12)).toEqual(fog);
  expect(await cell(11, 11)).toEqual(art);
  expect(await cell(13, 13)).toEqual(art);
  expect(await cell(12, 14)).toEqual(fog);
  if (!isMobile) expect(await cell(17, 11)).toEqual(art);
});

test('the slider and grid footprint resize only the selected token and persist per map', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const size = page.locator('#battle-size');
  const footprint = page.locator('#battle-footprint');
  const tv = await openPlayerView(page);
  await followDM(page);
  await button('Set scale').click();
  await drag(page, 0.1, 0.35, 0.2, 0.2); // Five 30-pixel squares.
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.9, 0.2, 0.8);
  const floor = await tv(0.5);
  const select = (x: number) => drag(page, x, x, 0.4625, 0.4625);
  for (const x of [0.225, 0.625]) {
    await button('Add enemy').click();
    await select(x);
    expect(await tv(x, 0.4625)).not.toEqual(floor);
  }
  const initial = await size.inputValue();
  await size.press('End');
  expect(await tv(0.665, 0.4625)).not.toEqual(floor);
  expect(await tv(0.265, 0.4625)).toEqual(floor);
  await button('Undo').click();
  expect(await tv(0.665, 0.4625)).toEqual(floor);

  await select(0.625);
  await footprint.selectOption('2');
  // The new centre is one half-square to the right and down.
  expect(await tv(0.682, 0.54)).not.toEqual(floor);
  expect(await tv(0.72, 0.5)).toEqual(floor);
  expect(await tv(0.282, 0.54)).toEqual(floor);
  await page.reload();
  await openMap(page);
  await drag(page, 0.65, 0.65);
  await expect(footprint).toHaveValue('2');
  await select(0.225);
  await expect(footprint).toHaveValue('default');
  await expect(size).toHaveValue(initial);
});

test('portraits, initials and names change both party tokens on the TV without exposing a hidden one', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const icons = page.locator('#battle-icons');
  const popup = page.waitForEvent('popup');
  await openPlayerView(page);
  const screen = (await popup).locator('canvas');
  await followDM(page);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.9, 0.2, 0.8);
  await page.locator('#battle-size').press('End');
  // Compare whole halves of the TV, including labels outside each token's ring.
  const halves = () => screen.evaluate((canvas: HTMLCanvasElement) => {
    const width = canvas.width / 2;
    return Promise.all([0, width].map(async x => {
      const pixels = canvas.getContext('2d')!.getImageData(x, 0, width, canvas.height).data;
      return new Uint8Array(await crypto.subtle.digest('SHA-256', pixels)).join(',');
    }));
  });
  const floor = await halves();
  await button('Dax').click();
  await drag(page, 0.25, 0.25);
  await button('Sage').click();
  await drag(page, 0.75, 0.75);
  await expect(icons).toHaveValue('portrait');
  const portraits = await halves();
  await icons.selectOption('initials');
  const initials = await halves();
  await icons.selectOption('name');
  const names = await halves();
  for (const i of [0, 1]) {
    expect(new Set([floor[i], portraits[i], initials[i], names[i]]).size).toBe(4);
  }
  await drag(page, 0.75, 0.75);
  await button('Hide token').click();
  expect(await halves()).toEqual([names[0], floor[1]]);
  await icons.selectOption('initials');
  expect(await halves()).toEqual([initials[0], floor[1]]);
  await page.reload();
  await openMap(page);
  await expect(icons).toHaveValue('initials');
});

test('resizing on a fog boundary keeps the token private and restores its original square', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tv = await openPlayerView(page);
  await followDM(page);
  await button('Set scale').click();
  await drag(page, 0.1, 0.35, 0.2, 0.2);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.24, 0.75, 0.2, 0.8);
  const floor = await tv(0.25, 0.5);
  await button('Add enemy').click();
  await drag(page, 0.225, 0.225, 0.4625, 0.4625);
  await expect(page.locator('#battle-name')).toContainText('In fog');
  const preset = page.locator('#battle-footprint');
  await preset.selectOption('2');
  await expect(button('Show token')).toBeVisible();
  expect(await tv(0.25, 0.5)).toEqual(floor);
  await button('Show token').click();
  expect(await tv(0.25, 0.5)).not.toEqual(floor);
  await preset.selectOption('default');
  await expect(page.locator('#battle-name')).toContainText('In fog');
  expect(await tv(0.25, 0.5)).toEqual(floor);
});

test('a small hero can be moved by its nameplate and keeps its own size when the default changes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.9, 0.2, 0.8);
  await page.locator('#battle-icons').selectOption('name');
  await button('Barnaby').click();
  await drag(page, 0.25, 0.25);
  const size = page.locator('#battle-size');
  await size.press('Home');
  const tiny = await size.inputValue();
  await page.keyboard.press('Escape');
  await expect(page.locator('#battle-size-label')).toHaveText('Default size');
  await size.press('End');
  const large = await size.inputValue();

  // Start on the label, well above the tiny disc. The token should follow
  // the drag by exactly its delta rather than jumping to the pointer.
  await drag(page, 0.25, 0.5, 0.455, 0.455);
  await expect(page.locator('#battle-size-label')).toHaveText('Barnaby size');
  await expect(size).toHaveValue(tiny);
  await drag(page, 0.5, 0.5);
  await expect(page.locator('#battle-footprint')).toHaveValue('custom');
  await page.locator('#battle-footprint').selectOption('default');
  await expect(size).toHaveValue(large);
});

test('an enemy dragged from fog stays private until dropped, then moves live', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const tv = await openPlayerView(page);
  await followDM(page);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.6, 0.25, 0.75);
  const floor = await tv(0.3);
  await page.getByRole('button', { name: 'Add enemy' }).click();
  await drag(page, 0.8, 0.8);
  await expect(page.locator('#battle-name')).toContainText('In fog');
  const board = page.locator('#battle-board');
  const dm = readPixels(board);
  async function holdOver(from: number, to: number) {
    await board.scrollIntoViewIfNeeded();
    const { x, y, width, height } = (await board.boundingBox())!;
    await page.mouse.move(x + width * from, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * to, y + height / 2, { steps: 5 });
  }
  await holdOver(0.8, 0.3);
  expect(await dm(0.3)).not.toEqual(floor);
  await expect(page.locator('#battle-distance')).toContainText('Drop to reveal token');
  expect(await tv(0.3)).toEqual(floor);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('#battle-distance')).toBeEmpty();
  expect(await tv(0.3)).toEqual(floor);
  await holdOver(0.8, 0.3);
  expect(await tv(0.3)).toEqual(floor);
  await page.mouse.up();
  expect(await tv(0.3)).not.toEqual(floor);
  await holdOver(0.3, 0.45);
  expect(await tv(0.3)).toEqual(floor);
  expect(await tv(0.45)).not.toEqual(floor);
  await page.mouse.up();
});

test('Freeze TV keeps the previous frame across edits, private preview and player reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const popup = page.waitForEvent('popup');
  const tv = await openPlayerView(page);
  const player = await popup;
  await followDM(page);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.4, 0.25, 0.75);
  const floor = await tv(0.25);
  const fog = await tv(0.75);
  expect(floor).not.toEqual(fog);
  await button('Freeze TV').click();
  await chooseBox(page, 'Cover');
  await drag(page, 0.05, 0.45, 0.2, 0.8);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.6, 0.9, 0.25, 0.75);
  expect(await tv(0.25)).toEqual(floor);
  expect(await tv(0.75)).toEqual(fog);
  await button('Player preview').click();
  const preview = readPixels(page.locator('#battle-board'));
  expect(await preview(0.25)).toEqual(fog);
  expect(await preview(0.75)).toEqual(floor);
  expect(await tv(0.25)).toEqual(floor);
  expect(await tv(0.75)).toEqual(fog);
  await button('Back to DM').click();
  await player.reload();
  await expect(player.locator('canvas')).toBeVisible();
  await page.bringToFront();
  expect(await tv(0.25)).toEqual(floor);
  expect(await tv(0.75)).toEqual(fog);
  await button('Go live').click();
  expect(await tv(0.25)).toEqual(fog);
  expect(await tv(0.75)).toEqual(floor);
});

test('reopening a disconnected player tab preserves blackout until the DM lifts it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const popup = page.waitForEvent('popup');
  const tv = await openPlayerView(page);
  const fog = await tv(0.5);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.25, 0.75, 0.25, 0.75);
  const floor = await tv(0.5);
  expect(floor).not.toEqual(fog);
  await button('Blackout').click();
  expect(await tv(0.5)).toEqual(fog);
  await (await popup).close();
  await expect(button('Open player view')).toBeVisible();
  const reopened = await openPlayerView(page);
  await expect(button('End blackout')).toBeVisible();
  expect(await reopened(0.5)).toEqual(fog);
  await button('End blackout').click();
  expect(await reopened(0.5)).toEqual(floor);
});

test('Resume last map privately reopens just the current official pair', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM prepares maps on a laptop.');
  const sheet = (await officialCatalog()).find(m => m.name === 'Axeholm' && m.player)!;
  await page.goto('/battle-map/');
  await page.locator('#battle-official').click();
  await page.locator('#battle-official-shelf button').filter({ hasText: sheet.name }).click();
  await expect(page.locator('#battle-board')).toBeVisible();

  const requests = trackOfficialMapRequests(page);
  await page.reload();
  const resume = page.locator('#battle-resume');
  await expect(resume).toBeVisible();
  await expect(page.locator('.battle-map')).not.toContainText(sheet.name);
  expect(requests).toEqual([]);
  await resume.click();
  await expect(page.locator('#battle-title')).toHaveText(sheet.name);
  await expect(page.locator('#battle-pair-status')).toHaveText('DM + player editions');
  expect(requests.sort()).toEqual(['catalog.json', sheet.image, sheet.player]
    .map(file => '/battle-map/official/' + file).sort());
});

test('Resume last map restores an imported map, its party and DM zoom until removed', async ({ page }) => {
  const requests = trackOfficialMapRequests(page);
  await page.goto('/battle-map/');
  await page.locator('#battle-import').setInputFiles(await mapFile('hall.png', '#ddffee'));
  const shelf = page.locator('#battle-shelf');
  await shelf.getByRole('button', { name: /Hall/ }).click();
  const hero = page.getByRole('button', { name: /Dax/ });
  await hero.click();
  await page.locator('#battle-board').click();
  await page.getByRole('button', { name: 'Zoom in' }).click();

  await page.reload();
  const resume = page.locator('#battle-resume');
  await resume.click();
  await expect(hero).toHaveAttribute('data-placed', '');
  await expect(page.locator('#battle-fit')).toBeEnabled();
  await page.locator('#battle-library').click();
  page.once('dialog', dialog => dialog.accept());
  await shelf.getByRole('button', { name: 'Remove from library' }).click();
  await expect(shelf.locator('article')).toHaveCount(0);
  await expect(resume).toBeHidden();
  expect(requests).toEqual([]);
});

test('undo and redo preserve an edit until a new one replaces it', async ({ page }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const dax = page.getByRole('button', { name: /Dax/ });
  await dax.click();
  await page.locator('#battle-board').click();
  await expect(dax).toHaveAttribute('data-placed', '');
  await button('Undo').click();
  await expect(dax).not.toHaveAttribute('data-placed');
  await button('Redo').click();
  await expect(dax).toHaveAttribute('data-placed', '');
  await button('Undo').click();
  await button('Add enemy').click();
  await page.locator('#battle-board').click();
  await expect(button('Redo')).toBeDisabled();
  await expect(dax).not.toHaveAttribute('data-placed');
});

test('zoom at the cursor and pan without painting or switching tools', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mouse and keyboard controls.');
  await page.goto('/battle-map/');
  await page.locator('#battle-import').setInputFiles(await mapFile('wheel.png', '#667788'));
  await page.locator('#battle-shelf article button').first().click();
  const board = page.locator('#battle-board');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const view = () => page.evaluate(() => {
    const [key] = Object.keys(localStorage).filter(k => k.startsWith('battle-map:view:'));
    return JSON.parse(localStorage.getItem(key)!);
  });
  await button('Reveal').click();
  await board.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await board.boundingBox())!;
  await page.mouse.move(x + width * 0.25, y + height / 2);
  await page.mouse.wheel(0, -120);
  await expect(button('Fit')).toBeEnabled();
  const zoomed = await view();
  expect(Math.abs(zoomed.x + 150 / zoomed.zoom - 150)).toBeLessThan(1);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.keyboard.down('Space');
  await page.mouse.down();
  await page.mouse.move(x + width * 0.4, y + height / 2, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  expect((await view()).x).toBeGreaterThan(zoomed.x);
  await expect(button('Reveal')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Undo')).toBeDisabled();

  // The drag must still be a pan if Space was pressed off the board
  // with focus on the brush slider. Releasing Space first is safe too.
  await page.mouse.move(x, y - 15);
  await page.locator('#battle-diameter').focus();
  await page.keyboard.down('Space');
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.keyboard.up('Space');
  await page.mouse.move(x + width * 0.6, y + height / 2);
  await page.mouse.up();
  await expect(button('Undo')).toBeDisabled();
  expect(Math.abs((await view()).x - zoomed.x)).toBeLessThan(1);

  await page.keyboard.press('f');
  await expect(button('Fit')).toBeDisabled();
  await board.click();
  await expect(button('Undo')).toBeEnabled();
  await page.keyboard.press('Control+z');
  await expect(button('Redo')).toBeEnabled();
  await page.keyboard.press('Control+Shift+z');
  await expect(button('Redo')).toBeDisabled();
  await page.keyboard.press('c');
  await expect(button('Cover')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Map shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button('Cover')).toHaveAttribute('aria-pressed', 'true');
});

async function practiceRoute(page: Page) {
  await page.goto('/battle-map/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Try a practice board').click();
  const board = page.locator('#battle-board');
  await expect(board).toBeVisible();
  const tap = async (x: number, y: number) => {
    const rect = (await board.boundingBox())!;
    await board.click({ position: { x: x * rect.width / 1200, y: y * rect.height / 720 } });
  };
  return { button, tap, board, distance: page.locator('#battle-distance') };
}

test('Plan move measures a private route and commits only the endpoint as one undoable edit', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const { button, tap, distance } = await practiceRoute(page);
  await followDM(page);
  const popup = page.waitForEvent('popup');
  await openPlayerView(page);
  const tv = (await popup).locator('canvas');
  const frame = () => tv.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const before = await frame();
  await tap(750, 330);
  await button('Plan move').click();
  await expect(button('Move here')).toBeDisabled();
  await page.getByLabel('Movement limit').fill('30');
  await tap(750, 210);
  await tap(630, 210);
  await expect(distance).toHaveText('20 ft · 4 squares · 10 ft left');
  await tap(630, 390);
  await expect(distance).toHaveText('35 ft · 7 squares · 5 ft over');
  await page.keyboard.press('Control+z');
  await expect(distance).toHaveText('20 ft · 4 squares · 10 ft left');
  await button('Redo').click();
  await expect(distance).toHaveText('35 ft · 7 squares · 5 ft over');
  await page.keyboard.press('Backspace');
  await expect(distance).toHaveText('20 ft · 4 squares · 10 ft left');
  await tap(630, 390);
  expect(await frame() === before).toBe(true);
  await button('Move here').click();
  await expect(distance).toBeEmpty();
  const after = await frame();
  expect(after === before).toBe(false);
  await button('Undo').click();
  expect(await frame() === before).toBe(true);
  await button('Redo').click();
  expect(await frame() === after).toBe(true);
  await tap(630, 390);
  await expect(page.locator('#battle-name')).toContainText('Enemy 1');
});

test('a waypoint can start anywhere, be removed, or plan a move from fog without exposing hidden enemies', async ({ page }) => {
  const { button, tap, distance } = await practiceRoute(page);
  await button('Measure').click();
  await button('Route').click();
  await tap(270, 210);
  await tap(390, 210);
  await tap(390, 270);
  await expect(distance).toContainText('15 ft · 3 squares');
  await expect(button('Move here')).toBeHidden();
  await button('Remove last point').click();
  await expect(distance).toContainText('10 ft');
  await button('Clear').click();
  await expect(distance).toBeEmpty();
  await tap(990, 330);
  await tap(810, 330);
  await expect(button('Move & show')).toBeVisible();
  await button('Undo').click();
  await button('Undo').click();
  await expect(button('Undo')).toBeDisabled();
  await button('Redo').click();
  await button('Redo').click();
  await expect(button('Move & show')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(distance).toBeEmpty();
  await tap(990, 330);
  await expect(page.locator('#battle-name')).toContainText('Enemy 2 · In fog');
  await button('Hide token').click();
  await button('Plan move').click();
  await tap(810, 330);
  await expect(page.locator('#battle-route-note')).toContainText('Stays hidden');
  await button('Move here').click();
  await expect(page.locator('#battle-name')).toContainText('Enemy 2 · Hidden');
});

test('large token waypoint planning respects its footprint, zoom, cancellation and player preview', async ({ page }) => {
  const { button, tap, distance } = await practiceRoute(page);
  await tap(750, 330);
  await page.locator('#battle-footprint').selectOption('2');
  await button('Plan move').click();
  await tap(600, 360);
  await expect(distance).toContainText('15 ft');
  await button('Zoom in').click();
  await expect(distance).toContainText('15 ft');
  await button('Fit').click();
  await button('Player preview').click();
  await expect(page.locator('#battle-ink')).toBeHidden();
  await expect(distance).toBeEmpty();
  await button('Back to DM').click();
  await tap(780, 360);
  await expect(page.locator('#battle-name')).toContainText('Enemy 1');
  await page.keyboard.press('g');
  await tap(600, 360);
  await button('Move here').click();
  await expect(page.locator('#battle-footprint')).toHaveValue('2');
  await tap(600, 360);
  await expect(page.locator('#battle-name')).toContainText('Enemy 1');
});

async function pingSession(page: Page) {
  await page.clock.install();
  await page.goto('/battle-map/');
  await openMap(page);
  const popup = page.waitForEvent('popup');
  await openPlayerView(page);
  await followDM(page);
  const canvases = [page.locator('#battle-board'), (await popup).locator('canvas')];
  // Compare complete frames without transferring the images to the test runner.
  const frames = () => Promise.all(canvases.map(surface => surface.evaluate(async (c: HTMLCanvasElement) => {
    const pixels = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    return new Uint8Array(await crypto.subtle.digest('SHA-256', pixels)).join(',');
  })));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const fog = await frames();
  await chooseBox(page, 'Reveal');
  await drag(page, 0.05, 0.7, 0.1, 0.9);
  await button('Ping').click();
  return { button, frames, fog, canvases };
}

test('a ping marks the same revealed point on both screens, expires and never enters history', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const { button, frames, fog, canvases } = await pingSession(page);
  const clear = await frames();
  await drag(page, 0.35, 0.35, 0.4, 0.4);
  await expect(button('Ping')).toHaveAttribute('aria-pressed', 'true');
  for (const surface of canvases) {
    // On the flat floor, the bounding box of the ring should centre on the click.
    const offset = await surface.evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas.getContext('2d')!.getImageData(150, 100, 120, 120).data;
      let left = 120, right = -1, top = 120, bottom = -1;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === pixels[0] && pixels[i + 1] === pixels[1] && pixels[i + 2] === pixels[2]) continue;
        const x = i / 4 % 120, y = Math.floor(i / 480);
        left = Math.min(x, left); right = Math.max(x, right);
        top = Math.min(y, top); bottom = Math.max(y, bottom);
      }
      return right < left ? Infinity : Math.hypot((left + right) / 2 - 60, (top + bottom) / 2 - 60);
    });
    expect(offset).toBeLessThan(4);
  }
  await page.clock.fastForward(3_100);
  expect(await frames()).toEqual(clear);
  await drag(page, 0.35, 0.35);
  await button('Undo').click();
  expect(await frames()).toEqual(fog);
  await button('Redo').click();
  expect(await frames()).toEqual(clear);
  await button('Ping').click();
  await drag(page, 0.35, 0.35);
  await chooseBox(page, 'Cover');
  await drag(page, 0.01, 0.75, 0.05, 0.95);
  expect(await frames()).toEqual(fog);
  await button('Undo').click();
  expect(await frames()).toEqual(clear);
});

test('fog, a held TV frame, freeze and blackout prevent stray pings', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const { button, frames } = await pingSession(page);
  const clear = await frames();
  await drag(page, 0.85, 0.85);
  await expect(page.locator('#battle-hint')).toContainText(/fog/i);
  expect(await frames()).toEqual(clear);
  await drag(page, 0.35, 0.35);
  expect((await frames())[1]).not.toEqual(clear[1]);
  await button('Freeze TV').click();
  await page.clock.fastForward(3_100);
  expect(await frames()).toEqual(clear);
  await drag(page, 0.45, 0.45);
  expect(await frames()).toEqual(clear);
  await button('Go live').click();
  expect(await frames()).toEqual(clear);
  await button('Blackout').click();
  const paused = await frames();
  await drag(page, 0.45, 0.45);
  expect(await frames()).toEqual(paused);
  await button('End blackout').click();
  expect(await frames()).toEqual(clear);

  await button('Zoom in').click();
  await button('Zoom in').click();
  await button('Frame TV here').click();
  await button('Fit').click();
  const held = await frames();
  // The private outline and shading show which part of the map can be pinged.
  await button('Move').click();
  const plain = await frames();
  expect(held[0]).not.toEqual(plain[0]);
  expect(held[1]).toEqual(plain[1]);
  await button('Ping').click();
  await drag(page, 0.15, 0.15); // Revealed, but outside the held frame.
  expect(await frames()).toEqual(held);
  await followDM(page);
  expect(await frames()).toEqual(clear);
  await drag(page, 0.35, 0.35);
  expect((await frames())[1]).not.toEqual(clear[1]);
  await button('Map library').click();
  await openMap(page, '#ffffcc');
  await button('End blackout').click();
  expect((await frames())[1]).toEqual(paused[1]);
});

test('Shift places numbered enemies repeatedly and each placement has its own Undo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboard placement on a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const add = page.getByRole('button', { name: 'Add enemy', exact: true });
  const name = page.locator('#battle-name');
  await add.click();
  await page.keyboard.down('Shift');
  for (const x of [0.25, 0.5]) {
    await drag(page, x, x);
    await expect(add).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.up('Shift');
  await drag(page, 0.75, 0.75);
  await expect(add).toHaveAttribute('aria-pressed', 'false');
  await expect(name).toContainText('Enemy 3');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await drag(page, 0.25, 0.25);
  await expect(name).toContainText('Enemy 1');
  await drag(page, 0.5, 0.5);
  await expect(name).toContainText('Enemy 2');
  await drag(page, 0.75, 0.75);
  await expect(name).toBeHidden();
});

test('initiative follows the fight across rounds and reloads without changing any TV pixel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const popup = page.waitForEvent('popup');
  await openPlayerView(page);
  const player = await popup;
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const active = page.locator('#battle-active');
  const round = page.locator('#battle-round');
  const frame = () => player.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await followDM(page);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.9, 0.2, 0.8);
  await button('Dax').click();
  await drag(page, 0.25, 0.25);
  await page.getByLabel('Place enemies hidden').check();
  await button('Add enemy').click();
  await drag(page, 0.5, 0.5);
  await button('Sage').click();
  await drag(page, 0.75, 0.75);
  const before = await frame();
  await button('Initiative').click();
  await page.getByLabel('Dax initiative').fill('13');
  await page.getByLabel('Enemy 1 initiative').fill('17');
  await page.getByLabel('Enemy 1 private note').fill('Secret reinforcements');
  await button('Start encounter').click();
  await expect(active).toContainText('Enemy 1');
  await expect(page.locator('#battle-active-note')).toHaveText('Secret reinforcements');
  await expect(button('Previous turn')).toBeDisabled();
  expect(await frame() === before).toBe(true);
  await expect(player.locator('body')).not.toContainText('Secret reinforcements');
  await button('Player preview').click();
  await expect(page.locator('#battle-turns')).toBeHidden();
  await expect(page.getByText('Secret reinforcements', { exact: true })).toBeHidden();
  await button('Back to DM').click();
  await button('Next turn').click();
  await expect(active).toContainText('Dax');
  expect(await frame() === before).toBe(true);
  await button('Next turn').click();
  await expect(active).toContainText('Enemy 1');
  await expect(round).toHaveText('Round 2');
  await button('Previous turn').click();
  await expect(round).toHaveText('Round 1');
  await button('Undo').click();
  await page.reload();
  await openMap(page);
  await expect(round).toHaveText('Round 2');
  await expect(page.locator('#battle-active-note')).toHaveText('Secret reinforcements');
  await drag(page, 0.5, 0.5);
  await button('Remove').click();
  await expect(active).toContainText('Dax');
  await button('Edit order').click();
  await button('End encounter').click();
  await expect(page.locator('#battle-turns')).toBeHidden();
  await button('Undo').click();
  await expect(active).toContainText('Dax');
});

test('the DM can break initiative ties, edit rolls and cancel a change', async ({ page }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (const name of ['Dax', 'Sage']) {
    await button(name).click();
    await page.locator('#battle-board').click();
  }
  await button('Initiative').click();
  await expect(button('Start encounter')).toBeDisabled();
  await page.getByLabel('Dax initiative').fill('0');
  await page.getByLabel('Sage initiative').fill('0');
  await page.getByTitle('Move Sage ahead in the tie').click();
  await button('Start encounter').click();
  await expect(page.locator('#battle-active')).toContainText('Sage');
  await button('Edit order').click();
  await page.getByLabel('Sage initiative').fill('-1');
  await button('Cancel').click();
  await button('Edit order').click();
  await expect(page.getByLabel('Sage initiative')).toHaveValue('0');
  await page.getByLabel('Sage initiative').fill('-1');
  await button('Save changes').click();
  await expect(page.locator('#battle-active')).toHaveText('Sage · -1');
  await button('Next turn').click();
  await expect(page.locator('#battle-active')).toContainText('Dax');
  await expect(page.locator('#battle-round')).toHaveText('Round 2');
});

test('copy enemy repeats its size and concealment without copying initiative', async ({ page }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const board = page.locator('#battle-board');
  await button('Add enemy').click();
  await board.click();
  await page.locator('#battle-footprint').selectOption('2');
  await button('Hide token').click();
  await button('Initiative').click();
  await page.getByLabel('Enemy 1 initiative').fill('9');
  await button('Start encounter').click();
  await button('Copy enemy').click();
  await page.getByLabel('Keep placing').check();
  for (const x of [0.25, 0.75]) {
    const { width, height } = (await board.boundingBox())!;
    await board.click({ position: { x: x * width, y: 0.5 * height } });
  }
  await button('Done').click();
  const { width, height } = (await board.boundingBox())!;
  await board.click({ position: { x: 0.75 * width, y: 0.5 * height } });
  await expect(page.locator('#battle-name')).toContainText('Enemy 3 · Hidden');
  await expect(page.locator('#battle-footprint')).toHaveValue('2');
  await button('Edit order').click();
  await expect(page.getByLabel('Enemy 1 initiative')).toHaveValue('9');
  await expect(page.getByLabel('Enemy 2 initiative')).toHaveValue('');
  await expect(page.getByLabel('Enemy 3 initiative')).toHaveValue('');
});

test('undoing Show token while copying an enemy also conceals the copy', async ({ page }) => {
  await page.goto('/battle-map/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Try a practice board').click();
  await button('Add enemy').click();
  const board = page.locator('#battle-board');
  await board.click();
  await button('Hide token').click();
  await button('Show token').click();
  await button('Copy enemy').click();
  await button('Undo').click();
  await expect(page.locator('#battle-hint')).toContainText('hidden copy of Enemy 3');
  const { width, height } = (await board.boundingBox())!;
  await board.click({ position: { x: width * 0.5, y: height * 0.65 } });
  await expect(page.locator('#battle-name')).toContainText('Enemy 4 · Hidden');
  await button('Copy enemy').click();
  await button('Undo').click();
  await expect(button('Move')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Keep placing')).toBeHidden();
});

test('Follow party frames visible heroes on drop, keeps the TV steady during a drag and respects freeze', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  // Two different floors separated by fog make the camera position visible.
  const map = await mapFile('rooms.png', '#ddffee');
  const east = await mapFile('east.png', '#ffeecc', 300, 400);
  map.buffer = await sharp(map.buffer).composite([{ input: east.buffer, left: 300, top: 0 }]).png().toBuffer();
  await page.locator('#battle-file').setInputFiles(map);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const board = page.locator('#battle-board');
  const tv = await openPlayerView(page);
  const fog = await tv(0.5);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.15, 0.43, 0.2, 0.8);
  await drag(page, 0.57, 0.85, 0.2, 0.8);
  // The outer probes would both be fog at the DM's full-map zoom.
  const view = () => Promise.all([tv(0.12), tv(0.5), tv(0.88)]);
  const auto = await view();
  const [left, , right] = auto;
  expect(left).not.toEqual(right);
  expect(auto[1]).toEqual(fog);

  await button('Add enemy').click();
  await drag(page, 0.7, 0.7, 0.35, 0.35);
  await button('Sage').click();
  await drag(page, 0.65, 0.65, 0.65, 0.65);
  await button('Hide token').click();
  await button('Thom').click();
  await drag(page, 0.93, 0.93);
  await page.locator('#battle-camera').selectOption('party');
  await expect(page.locator('#battle-camera option:checked')).toHaveText('Follow party');
  expect(await view()).toEqual(auto);

  await button('Dax').click();
  await drag(page, 0.35, 0.35);
  const floorBelowHero = () => tv(0.5, 0.67);
  expect(await floorBelowHero()).toEqual(left);
  expect(await tv(0.5)).not.toEqual(left);
  await drag(page, 0.65, 0.65, 0.65, 0.65);
  await button('Show token').click();
  expect(await view()).toEqual([left, fog, right]);
  await button('Hide token').click();
  expect(await floorBelowHero()).toEqual(left);

  await board.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await board.boundingBox())!;
  await page.mouse.move(x + width * 0.35, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.65, y + height / 2, { steps: 5 });
  expect(await tv(0.5)).toEqual(left);
  await page.mouse.up();
  expect(await floorBelowHero()).toEqual(right);

  await button('Freeze TV').click();
  await drag(page, 0.65, 0.35);
  expect(await floorBelowHero()).toEqual(right);
  await button('Player preview').click();
  expect(await readPixels(board)(0.5, 0.67)).toEqual(left);
  await button('Back to DM').click();
  await button('Go live').click();
  expect(await floorBelowHero()).toEqual(left);
});

function checkpointControls(page: Page) {
  const open = page.getByRole('button', { name: 'Checkpoints', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Checkpoints', exact: true });
  const button = (name: string) => dialog.getByRole('button', { name, exact: true });
  const entries = dialog.locator('#battle-checkpoint-list article');
  const save = async (name: string) => {
    await open.click();
    await dialog.getByLabel('Checkpoint name').fill(name);
    await button('Save checkpoint').click();
    await expect(entries.filter({ hasText: name })).toBeVisible();
    await button('Close').click();
  };
  return { open, dialog, entries, button, save };
}

test('checkpoints are available only while editing a real map', async ({ page }) => {
  await page.goto('/battle-map/');
  const { open } = checkpointControls(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Try a practice board').click();
  await expect(page.locator('#battle-board')).toBeVisible();
  await expect(open).toBeHidden();
  await button('Map library').click();
  await openMap(page);
  await expect(open).toBeVisible();
  await button('Player preview').click();
  await expect(open).toBeHidden();
  await button('Back to DM').click();
  await expect(open).toBeVisible();
});

test('a slow checkpoint list leaves the name editable and cannot overwrite a new save', async ({ page }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  // Deliver the first (empty) list after the save has already updated the dialog.
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (this.name === 'icespire-battle-checkpoints' && tx.mode === 'readonly') {
        IDBDatabase.prototype.transaction = transaction;
        tx.addEventListener('complete', event => {
          event.stopImmediatePropagation();
          window.addEventListener('release-list', () => tx.dispatchEvent(new Event('complete')), { once: true });
          document.body.dataset.listHeld = '';
        }, { once: true });
      }
      return tx;
    };
  });
  const { open, dialog, entries, button } = checkpointControls(page);
  await open.click();
  await expect(page.locator('body')).toHaveAttribute('data-list-held', '');
  const input = dialog.getByLabel('Checkpoint name');
  await expect(input).toBeFocused();
  await input.fill('Before the ambush');
  await button('Save checkpoint').click();
  await expect(entries).toContainText('Before the ambush');
  await page.evaluate(() => window.dispatchEvent(new Event('release-list')));
  await expect(entries).toContainText('Before the ambush');
});

test('checkpoints survive reload, stay with their image and can be deleted without changing play', async ({ page }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  const { open, entries, button, save } = checkpointControls(page);
  const hero = page.getByRole('button', { name: 'Sage', exact: true });
  await save('Before arrival');
  await hero.click();
  await page.locator('#battle-board').click();
  await expect(hero).toHaveAttribute('data-placed', '');
  await save('After arrival');

  await page.reload();
  await openMap(page, '#ffffcc'); // Same filename, different pixels.
  await save('Other scene');
  await open.click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText('Other scene');
  await button('Close').click();
  await page.reload();
  await openMap(page);
  await open.click();
  const entry = entries.filter({ hasText: 'Before arrival' });
  const remove = entry.getByRole('button', { name: 'Delete', exact: true });
  await remove.click();
  await button('Cancel').click();
  await expect(entry).toBeVisible();
  await remove.click();
  await button('Delete checkpoint').click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText('After arrival');
  await button('Close').click();
  await expect(hero).toHaveAttribute('data-placed', '');
  await page.reload();
  await openMap(page);
  await expect(hero).toHaveAttribute('data-placed', '');
  await open.click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText('After arrival');
});

test('restoring a checkpoint freezes the TV, keeps notes and enemies private and preserves Undo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const checkpoints = checkpointControls(page);
  const popup = page.waitForEvent('popup');
  const tv = await openPlayerView(page);
  const player = await popup;
  const fog = await tv(0.5);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.2, 0.8, 0.2, 0.8);
  const floor = await tv(0.5);
  expect(floor).not.toEqual(fog);
  await page.getByLabel('Place enemies hidden').check();
  await button('Add enemy').click();
  await drag(page, 0.5, 0.5);
  await button('Initiative').click();
  await page.getByLabel('Enemy 1 initiative').fill('17');
  await page.getByLabel('Enemy 1 private note').fill('Wait for the bell');
  await button('Start encounter').click();
  await checkpoints.save('Ambush');
  await drag(page, 0.5, 0.5);
  await button('Remove').click();
  await chooseBox(page, 'Cover');
  await drag(page, 0.1, 0.9, 0.1, 0.9);
  expect(await tv(0.5)).toEqual(fog);

  await checkpoints.open.click();
  const restore = checkpoints.entries.filter({ hasText: 'Ambush' }).getByRole('button', { name: 'Restore' });
  await restore.click();
  await checkpoints.button('Cancel').click();
  await restore.click();
  await checkpoints.button('Restore checkpoint').click();
  await expect(checkpoints.dialog).toBeHidden();
  await expect(button('Move')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Go live')).toBeVisible();
  await expect(page.locator('#battle-active-note')).toHaveText('Wait for the bell');
  await drag(page, 0.5, 0.5);
  await expect(button('Show token')).toBeVisible();
  await button('Player preview').click();
  await expect(page.locator('#battle-active-note')).toBeHidden();
  expect(await readPixels(page.locator('#battle-board'))(0.5)).toEqual(floor);
  expect(await tv(0.5)).toEqual(fog);
  await button('Back to DM').click();

  await button('Undo').click();
  await expect(page.locator('#battle-turns')).toBeHidden();
  await button('Undo').click(); // The cover edit from before the restore.
  await button('Player preview').click();
  expect(await readPixels(page.locator('#battle-board'))(0.5)).toEqual(floor);
  expect(await tv(0.5)).toEqual(fog);
  await button('Back to DM').click();
  await button('Redo').click();
  await button('Redo').click();
  await expect(page.locator('#battle-active-note')).toHaveText('Wait for the bell');
  expect(await tv(0.5)).toEqual(fog);
  await button('Go live').click();
  expect(await tv(0.5)).toEqual(floor);
  await expect(player.locator('body')).not.toContainText(/Wait for the bell|Ambush/);
});

test('a backup moves the setup between browsers only on the exact map and after confirmation', async ({
  page, browser, isMobile,
}) => {
  test.skip(isMobile, 'Owen transfers the private backup from his laptop.');
  await page.goto('/battle-map/');
  await openMap(page);
  const controls = checkpointControls(page);
  await chooseBox(page, 'Reveal');
  await drag(page, 0.1, 0.8, 0.2, 0.7);
  await page.locator('#battle-icons').selectOption('initials');
  await page.getByRole('button', { name: 'Dax', exact: true }).click();
  await page.locator('#battle-board').click();
  await page.locator('#battle-footprint').selectOption('2');
  await page.keyboard.press('s');
  await controls.dialog.getByLabel('Checkpoint name').fill('Bridge < 5 HP');
  const pending = page.waitForEvent('download');
  await controls.button('Download backup').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/^icespire-.*\.json$/);
  const buffer = await readFile(await download.path());
  const file = { name: 'backup.json', mimeType: 'application/json', buffer };
  const backup = JSON.parse(buffer.toString());
  expect(Object.keys(backup).sort()).toEqual(['map', 'name', 'savedAt', 'scene', 'version']);
  expect(Object.keys(backup.map).sort()).toEqual(['height', 'key', 'width']);
  expect(backup.scene.tokens).toHaveLength(1);
  expect(backup.scene.fog.length).toBeGreaterThan(0);
  expect(buffer.byteLength).toBeLessThan(4096);

  const receiver = await browser.newPage();
  try {
    await receiver.goto(page.url());
    await openMap(receiver, '#ffffcc');
    const other = checkpointControls(receiver);
    const input = receiver.locator('#battle-backup-file');
    const message = receiver.locator('#battle-checkpoint-status');
    await other.open.click();
    await expect(receiver.locator('#battle-checkpoint-main')).not.toHaveAttribute('inert');
    await input.setInputFiles(file);
    await expect(message).toContainText('different map');
    await expect(other.button('Restore backup')).toBeHidden();
    await other.button('Close').click();
    await receiver.reload();
    await openMap(receiver);
    await other.open.click();
    await expect(receiver.locator('#battle-checkpoint-main')).not.toHaveAttribute('inert');
    await input.setInputFiles({ ...file, buffer: Buffer.from('{broken') });
    await expect(message).toContainText('JSON');
    const bad = { ...backup, scene: { ...backup.scene, fog: [{ reveal: true }] } };
    await input.setInputFiles({ ...file, buffer: Buffer.from(JSON.stringify(bad)) });
    await expect(message).toContainText('damaged');
    await input.setInputFiles(file);
    await expect(other.dialog).toContainText('Bridge < 5 HP');
    await other.button('Cancel').click();
    await other.button('Close').click();
    const hero = receiver.getByRole('button', { name: 'Dax', exact: true });
    await expect(hero).not.toHaveAttribute('data-placed', '');
    await other.open.click();
    const picking = receiver.waitForEvent('filechooser');
    await other.button('Load backup').click();
    await (await picking).setFiles(file);
    await other.button('Restore backup').click();
    await expect(hero).toHaveAttribute('data-placed', '');
    await expect(receiver.locator('#battle-icons')).toHaveValue('initials');
    await receiver.reload();
    await openMap(receiver);
    await receiver.locator('#battle-board').click();
    await expect(receiver.locator('#battle-footprint')).toHaveValue('2');
    await expect(receiver.locator('#battle-name')).toContainText('Revealed');
  } finally {
    await receiver.close();
  }
});

test('a damaged autosave opens covered and a named checkpoint can recover it', async ({ page }) => {
  await page.goto('/battle-map/');
  await openMap(page);
  const hero = page.getByRole('button', { name: 'Sage', exact: true });
  await hero.click();
  await page.locator('#battle-board').click();
  const controls = checkpointControls(page);
  await controls.save('Ready');
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('battle-map:v1:'))!;
    localStorage.setItem(key, JSON.stringify({ tokens: [null], fog: [] }));
  });
  await page.reload();
  await openMap(page);
  await expect(page.locator('#battle-save')).toContainText('Could not read');
  await expect(hero).not.toHaveAttribute('data-placed', '');
  await expect(page.locator('#battle-monitor-note')).toContainText('Party sees fog');
  await controls.open.click();
  await controls.button('Restore').click();
  await controls.button('Restore checkpoint').click();
  await expect(hero).toHaveAttribute('data-placed', '');
  await expect(page.locator('#battle-save')).toContainText('Saved in this browser');
});
