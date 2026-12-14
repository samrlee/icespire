import { test, expect, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const control = (page: Page, id: string) => page.locator('#battle-' + id);
const click = (page: Page, id: string) => control(page, id).click();

async function point(page: Page, x: number, y: number) {
  const board = control(page, 'board');
  await board.scrollIntoViewIfNeeded();
  const r = (await board.boundingBox())!;
  return { x: r.x + x * r.width, y: r.y + y * r.height };
}

async function tap(page: Page, x: number, y: number, shift = false) {
  const target = await point(page, x, y);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.click(target.x, target.y);
  if (shift) await page.keyboard.up('Shift');
}

async function startTV(page: Page) {
  const opened = page.waitForEvent('popup');
  await click(page, 'project');
  const tv = (await opened).locator('canvas');
  await expect(tv).toBeVisible();
  await page.bringToFront();
  await control(page, 'camera').selectOption('follow');
  return tv;
}

test('a turn change retires the previous plan and locating a hidden actor holds the TV', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await click(page, 'demo');
  const tv = await startTV(page);
  const image = () => tv.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await click(page, 'initiative');
  await page.getByLabel('Dax initiative').fill('18');
  await page.getByLabel('Enemy 2 initiative').fill('12');
  await click(page, 'start-order');
  await tap(page, 510/1200, 330/720);
  await click(page, 'plan');
  await tap(page, 630/1200, 330/720);
  await expect(control(page, 'route-apply')).toBeEnabled();
  await click(page, 'next');
  await expect(control(page, 'route-apply')).toBeHidden();
  await expect(control(page, 'selection')).toBeHidden();
  await expect(page.locator('[data-tool=move]')).toHaveAttribute('aria-pressed', 'true');
  const before = await image();
  await click(page, 'active');
  await expect(control(page, 'name')).toHaveText('Enemy 2 · In fog');
  await expect(control(page, 'camera')).toHaveValue('hold');
  await expect(control(page, 'fit')).toBeEnabled();
  await expect(control(page, 'live')).toContainText('TV held');
  await click(page, 'upcoming');
  await expect(control(page, 'name')).toContainText('Dax');
  await click(page, 'previous');
  await expect(control(page, 'selection')).toBeHidden();
  await click(page, 'edit-turns');
  await control(page, 'order').getByRole('button', { name: /Find Enemy 1/ }).click();
  await expect(control(page, 'name')).toContainText('Enemy 1');
  expect(await image() === before).toBe(true);
  await control(page, 'camera').selectOption('follow');
  await expect(control(page, 'live')).not.toContainText('TV held');
});

test('group movement keeps spacing, conceals fogged pieces and commits once on release', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tests a laptop with an external player screen.');
  await page.goto('/battle-map/');
  await click(page, 'demo');
  const tv = await startTV(page);
  const frame = () => tv.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await frame();
  const row = 330/720;
  await tap(page, 750/1200, row);
  await tap(page, 990/1200, row, true);
  await expect(control(page, 'group-count')).toHaveText('2 selected');
  const move = async () => {
    const from = await point(page, 750/1200, row);
    const to = await point(page, 570/1200, row);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
  };
  await move();
  await expect(control(page, 'distance')).toContainText('15 ft');
  expect(await frame() === before).toBe(true);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await frame() === before).toBe(true);
  await tap(page, 750/1200, row);
  await click(page, 'group');
  await tap(page, 990/1200, row);
  await move();
  await page.mouse.up();
  expect(await frame() === before).toBe(false);
  await click(page, 'group-done');
  await tap(page, 810/1200, row);
  await expect(control(page, 'name')).toHaveText('Enemy 2 · Hidden');
  await tap(page, 570/1200, row);
  await expect(control(page, 'name')).toHaveText('Enemy 1 · Revealed');
  await click(page, 'undo');
  expect(await frame() === before).toBe(true);
  await click(page, 'redo');
  await tap(page, 810/1200, row);
  await expect(control(page, 'name')).toHaveText('Enemy 2 · Hidden');
});

test('a group can be assembled and edited without keyboard modifiers', async ({ page }) => {
  await page.goto('/battle-map/');
  await click(page, 'demo');
  await tap(page, 510/1200, 330/720);
  await click(page, 'group');
  await click(page, 'group-party');
  await expect(control(page, 'group-count')).toHaveText('3 selected');
  await tap(page, 390/1200, 330/720);
  await expect(control(page, 'group-count')).toHaveText('2 selected');
  await click(page, 'group-done');
  await expect(control(page, 'group-tools')).toBeHidden();
});

test('an unavailable player sheet resumes legacy progress on a safe board and retries without losing edits', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tests a laptop with an external player screen.');
  const image = async (color: string) => {
    const body = await sharp({ create: { width: 600, height: 400, channels: 3, background: color } }).png().toBuffer();
    const hash = createHash('sha256').update(body).digest('hex');
    return { body, hash, file: hash + '.png' };
  };
  const dm = await image('#ee3344'), player = await image('#55aaee');
  const root = '**/battle-map/official/';
  await page.route(root + 'catalog.json', r => r.fulfill({ json: [{
    name: 'Vault', edition: 'Dungeon', image: dm.file, player: player.file, thumbnail: 'vault.webp',
  }] }));
  await page.route(root + dm.file, r => r.fulfill({ contentType: 'image/png', body: dm.body }));
  let blocked = true;
  await page.route(root + player.file, r => blocked ? r.abort() : r.fulfill({ contentType: 'image/png', body: player.body }));
  await page.goto('/battle-map/');
  await page.evaluate(hash => localStorage.setItem('battle-map:v1:' + hash, JSON.stringify({
    fog: [{ x: 0, y: 0, width: 600, height: 400, reveal: true }], tokens: [{ party: 'dax', x: 120, y: 200, hidden: false }],
    size: 12, nextEnemy: 1,
  })), player.hash);
  await click(page, 'official');
  await control(page, 'official-shelf').getByRole('button', { name: /Vault/ }).click();
  await expect(control(page, 'pair-status')).toContainText('Player map unavailable');
  await expect(page.locator('[data-party=dax]')).toHaveAttribute('data-placed', '');
  const tv = await startTV(page);
  const sample = () => tv.evaluate((c: HTMLCanvasElement) => Array.from(c.getContext('2d')!.getImageData(300, 200, 1, 1).data));
  expect(await sample()).toEqual([54, 70, 83, 255]);
  await click(page, 'enemy');
  await tap(page, 0.8, 0.5);
  await click(page, 'pair-retry');
  await expect(control(page, 'alert')).toContainText('still unavailable');
  blocked = false;
  await click(page, 'pair-retry');
  await expect(control(page, 'pair-status')).toContainText('DM + player editions');
  await expect(control(page, 'blackout')).toHaveText('End blackout');
  expect(await sample()).toEqual([8, 11, 14, 255]);
  await click(page, 'blackout');
  expect(await sample()).toEqual([85, 170, 238, 255]);
  await expect(control(page, 'name')).toContainText('Enemy 1');
  await expect(page.locator('[data-party=dax]')).toHaveAttribute('data-placed', '');
});

test('Return cancels a pending map and a slow, progressing download can finish on retry', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const image = (background: string) =>
    sharp({ create: { width: 600, height: 400, channels: 3, background } }).png().toBuffer();
  const dm = await image('#ee3344'), player = await image('#55aaee');
  const root = '**/battle-map/official/';
  await page.clock.install();
  await page.route(root + 'catalog.json', r => r.fulfill({ json: [{
    name: 'Vault', edition: 'Dungeon', image: 'vault.png', player: 'slow.png', thumbnail: 'vault.webp',
  }] }));
  await page.goto('/battle-map/');
  // A real stream with two chunks 12 seconds apart. The first attempt is
  // cancelled by the DM. The second must survive the old 20s deadline.
  await page.evaluate(({ dm, player }) => {
    const decode = (encoded: string) => Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const bytes = decode(player);
    const headers = { 'Content-Type': 'image/png' };
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (String(input).endsWith('/vault.png')) return Promise.resolve(new Response(decode(dm), { headers }));
      if (!String(input).endsWith('/slow.png')) return fetch(input, init);
      const body = new ReadableStream({
        start(stream) {
          const first = setTimeout(() => stream.enqueue(bytes.slice(0, 12)), 12000);
          const last = setTimeout(() => { stream.enqueue(bytes.slice(12)); stream.close(); }, 24000);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(first);
            clearTimeout(last);
            stream.error(new DOMException('Cancelled', 'AbortError'));
          });
        },
      });
      return Promise.resolve(new Response(body, { headers }));
    };
  }, { dm: dm.toString('base64'), player: player.toString('base64') });

  await click(page, 'demo');
  await startTV(page);
  await click(page, 'library');
  await click(page, 'official');
  const choice = control(page, 'official-shelf').getByRole('button', { name: /Vault/ });
  await choice.click();
  await page.clock.fastForward(12000);
  await click(page, 'return');
  await click(page, 'blackout');
  await page.clock.fastForward(12000);
  await expect(control(page, 'start')).not.toHaveAttribute('inert');
  await expect(control(page, 'title')).toHaveText('Practice board');
  await expect(control(page, 'alert')).toBeEmpty();
  await expect(control(page, 'feedback')).toHaveAttribute('data-live', '');

  await click(page, 'library');
  await choice.click();
  await page.clock.fastForward(12000);
  await page.clock.fastForward(12000);
  await expect(control(page, 'title')).toHaveText('Vault');
  await expect(control(page, 'pair-status')).toHaveText('DM + player editions');
  const last = await page.evaluate(() => JSON.parse(localStorage.getItem('battle-map:last')!));
  expect(last.key).toBe('battle-map:v1:' + createHash('sha256').update(dm).digest('hex'));
});

test('only the DM sees separate badges and counts for manually hidden and fogged enemies', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.goto('/battle-map/');
  await click(page, 'demo');
  const tv = await startTV(page);
  const board = control(page, 'board');
  const concealed = control(page, 'concealed');
  // At Fit the two practice enemies sit on the same row. Sample the upper
  // left outside the token rim so the dashed outline alone cannot pass.
  const markers = (canvas: typeof tv) => canvas.evaluate((c: HTMLCanvasElement) => {
    const ctx = c.getContext('2d')!;
    return [750, 990].map(x => {
      const pixels = ctx.getImageData(x - 34, 330 - 34, 12, 12).data;
      let blue = 0, gold = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const rgb = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
        if (rgb === 0xbceaff) blue++;
        if (rgb === 0xffda89) gold++;
      }
      if (blue > 8) return 'fog';
      if (gold > 8) return 'hidden';
      const [r, g, b] = ctx.getImageData(x - 16, 330, 1, 1).data;
      return r === 122 && g === 42 && b === 31 ? 'enemy' : 'empty';
    });
  });
  await tap(page, 750/1200, 330/720);
  await click(page, 'visibility');
  await expect(concealed).toBeVisible();
  await expect(concealed).toContainText(/1 hidden/i);
  await expect(concealed).toContainText(/1 in fog/i);
  expect(await markers(board)).toEqual(['hidden', 'fog']);
  await tap(page, 990/1200, 330/720);
  await expect(control(page, 'name')).toContainText('Enemy 2');
  expect(await markers(board)).toEqual(['hidden', 'fog']);
  // Both rims should alternate between light and dark, even when selected.
  // The badge sits on the top half, so only sample the bottom semicircle.
  const segments = await board.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!;
    return [750, 990].map(x => {
      const runs = Array.from({ length: 90 }, (_, i) => {
        const angle = Math.PI * i / 90;
        const [, green] = ctx.getImageData(x + Math.cos(angle) * 27, 330 + Math.sin(angle) * 27, 1, 1).data;
        return green > 140 ? '1' : '0';
      }).join('');
      return runs.match(/1+/g)?.length ?? 0;
    });
  });
  for (const count of segments) expect(count).toBeGreaterThan(3);
  await click(page, 'visibility');
  await expect(concealed).toContainText('2 hidden');
  await expect(control(page, 'fogged')).toBeHidden();
  expect(await markers(board)).toEqual(['hidden', 'hidden']);
  await click(page, 'visibility');
  expect(await markers(board)).toEqual(['hidden', 'fog']);
  await expect(control(tv.page(), 'concealed')).toHaveCount(0);
  expect(await markers(tv)).toEqual(['empty', 'empty']);
  await click(page, 'preview');
  await expect(concealed).toBeHidden();
  expect(await markers(board)).toEqual(['empty', 'empty']);
  await click(page, 'preview');

  await page.locator('[data-tool=reveal]').click();
  await tap(page, 990/1200, 330/720);
  await expect(concealed).toContainText(/1 hidden/i);
  await expect(concealed).not.toContainText(/1 in fog/i);
  expect(await markers(tv)).toEqual(['empty', 'enemy']);
  await page.locator('[data-tool=move]').click();
  await tap(page, 750/1200, 330/720);
  await click(page, 'visibility');
  await expect(concealed).toBeHidden();
  expect(await markers(board)).toEqual(['enemy', 'enemy']);
  expect(await markers(tv)).toEqual(['enemy', 'enemy']);
});
