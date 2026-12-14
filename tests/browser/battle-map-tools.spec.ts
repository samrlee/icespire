import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function practice(page: Page, isMobile: boolean) {
  await page.goto('/battle-map/');
  await button(page, 'Try a practice board').click();
  const board = page.locator('#battle-board');
  await expect(board).toBeVisible();
  const tap = async (x: number, y: number) => {
    const { width, height } = (await board.boundingBox())!;
    const position = { x: x * width / 1200, y: y * height / 720 };
    if (isMobile) await board.tap({ position });
    else await board.click({ position });
  };
  return { board, tap, distance: page.locator('#battle-distance') };
}

// Compare all projected pixels without putting a full canvas in a test failure.
function frame(canvas: Locator) {
  return canvas.evaluate(async (c: HTMLCanvasElement) => {
    const pixels = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    return new Uint8Array(await crypto.subtle.digest('SHA-256', pixels)).join(',');
  });
}

async function watchPlayers(page: Page, board: Locator) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('.battle-party img')].map(img => img.decode()));
  });
  const popup = page.waitForEvent('popup');
  await button(page, 'Open player view').click();
  const player = await popup;
  const tv = player.locator('canvas');
  await expect(tv).toBeVisible();
  await page.bringToFront();
  await button(page, 'Player preview').click();
  const before = await frame(board);
  await button(page, 'Back to DM').click();
  const live = await frame(tv);
  const checkTV = async () => {
    expect(await frame(tv)).toBe(live);
    await expect(player.locator('body')).not.toContainText(/Enemy 2|Invisible|Prone|\bHP\b/i);
  };
  const checkPreview = async () => {
    await button(page, 'Player preview').click();
    expect(await frame(board)).toBe(before);
  };
  return { checkTV, checkPreview };
}

test('a private spell area counts a concealed enemy without revealing it to players', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const { board, tap, distance } = await practice(page, isMobile);
  const { checkTV, checkPreview } = await watchPlayers(page, board);
  await page.keyboard.press('a');
  const options = page.locator('#battle-spell-options');
  await expect(options).toBeVisible();
  await expect(page.locator('#battle-spell-shape')).toHaveValue('circle');
  const radius = page.locator('#battle-spell-length');
  await expect(radius).toHaveValue('20');
  await tap(810, 330);
  await expect(distance).toContainText('2 tokens');
  await expect(distance).toContainText('Enemy 2');
  await checkTV();
  const ink = page.locator('#battle-ink');
  const mark = await frame(ink);
  await button(page, 'Zoom in').click();
  expect(await frame(ink)).not.toBe(mark);
  await expect(distance).toContainText('2 tokens');
  await radius.fill('10');
  await radius.press('Tab');
  await expect(distance).toContainText('1 token');
  await expect(distance).toContainText('Enemy 1');
  await expect(distance).not.toContainText('Enemy 2');
  await button(page, 'Fit').click();
  await checkPreview();
  await expect(ink).toBeHidden();
  await expect(distance).toBeEmpty();
  await expect(options).toBeHidden();
});

test('two taps aim cones and lines, and changing line width recalculates hits', async ({ page, isMobile }) => {
  const { tap, distance } = await practice(page, isMobile);
  await button(page, 'Measure').click();
  await page.locator('#battle-spell').click();
  const shape = page.locator('#battle-spell-shape');
  const length = page.locator('#battle-spell-length');
  const width = page.locator('#battle-spell-width');
  await shape.selectOption('cone');
  await expect(length).toHaveValue('15');
  await expect(width).toBeHidden();
  await tap(630, 330);
  await tap(1110, 330);
  await expect(distance).toContainText('1 token');
  await expect(distance).toContainText('Enemy 1');
  await page.locator('#battle-spell-clear').click();
  await expect(distance).toBeEmpty();

  await shape.selectOption('line');
  await expect(length).toHaveValue('30');
  await expect(width).toHaveValue('5');
  await tap(270, 330);
  await tap(870, 330);
  await expect(distance).toContainText('2 tokens');
  await width.fill('15');
  await width.press('Tab');
  await expect(distance).toContainText('3 tokens');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(distance).toBeEmpty();
});

test('zero HP and conditions remain private even on a revealed token', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  const { board, tap } = await practice(page, isMobile);
  const { checkTV, checkPreview } = await watchPlayers(page, board);
  await tap(750, 330);
  const edit = page.locator('#battle-vitals');
  await edit.click();
  const dialog = page.locator('#battle-vitals-dialog');
  await dialog.locator('#battle-vitals-max').fill('23');
  await dialog.locator('#battle-vitals-amount').fill('30');
  await dialog.locator('#battle-vitals-damage').click();
  await expect(dialog.locator('#battle-vitals-current')).toHaveValue('0');
  await dialog.getByRole('checkbox', { name: 'Invisible' }).check();
  await dialog.locator('#battle-vitals-save').click();
  await expect(dialog).toBeHidden();
  await expect(edit).toHaveAccessibleName(/0\/23 HP.*Invisible/);
  await page.locator('#battle-initiative').click();
  await page.getByLabel('Enemy 1 initiative').fill('12');
  await page.locator('#battle-start-order').click();
  await expect(page.locator('#battle-active-note')).toHaveText('0/23 HP · Invisible');
  await checkTV();
  await checkPreview();
  await expect(edit).toBeHidden();
  await expect(page.getByText('Invisible', { exact: true })).toBeHidden();
});

test('one Undo reverses a vitals edit and a checkpoint restores HP and conditions after reload', async ({ page, isMobile }) => {
  const buffer = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#ddffee' } }).png().toBuffer();
  const board = page.locator('#battle-board');
  const load = async () => {
    await page.goto('/battle-map/');
    await page.locator('#battle-file').setInputFiles({ name: 'hall.png', mimeType: 'image/png', buffer });
    await expect(board).toBeVisible();
  };
  const dialog = page.locator('#battle-vitals-dialog');
  const edit = async () => {
    if (isMobile) await board.tap();
    else await board.click();
    await expect(page.locator('#battle-name')).toHaveText('Enemy 1 · In fog');
    await page.locator('#battle-vitals').click();
  };
  const current = dialog.locator('#battle-vitals-current');
  const amount = dialog.locator('#battle-vitals-amount');
  const prone = dialog.getByRole('checkbox', { name: 'Prone' });
  const save = dialog.locator('#battle-vitals-save');
  const cancel = dialog.locator('#battle-vitals-cancel');
  await load();
  await button(page, 'Add enemy').click();
  await edit();
  await dialog.locator('#battle-vitals-max').fill('22');
  await amount.fill('7');
  await dialog.locator('#battle-vitals-damage').click();
  await expect(current).toHaveValue('15');
  await prone.check();
  expect(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  await save.click();

  await button(page, 'Checkpoints').click();
  const checkpoints = page.getByRole('dialog', { name: 'Checkpoints', exact: true });
  await checkpoints.getByLabel('Checkpoint name').fill('Before healing');
  await button(page, 'Save checkpoint').click();
  await expect(checkpoints.locator('article')).toContainText('Before healing');
  await checkpoints.getByRole('button', { name: 'Close', exact: true }).click();

  await edit();
  await amount.fill('50');
  await dialog.locator('#battle-vitals-heal').click();
  await expect(current).toHaveValue('22');
  await prone.uncheck();
  await save.click();
  await button(page, 'Undo').click();
  await edit();
  await expect(current).toHaveValue('15');
  await expect(prone).toBeChecked();
  await cancel.click();
  await expect(button(page, 'Redo')).toBeEnabled();
  await button(page, 'Redo').click();
  await load();
  await edit();
  await expect(current).toHaveValue('22');
  await expect(prone).not.toBeChecked();
  await cancel.click();
  await button(page, 'Checkpoints').click();
  await button(page, 'Restore').click();
  await button(page, 'Restore checkpoint').click();
  await edit();
  await expect(current).toHaveValue('15');
  await expect(prone).toBeChecked();
  await dialog.locator('#battle-vitals-clear').click();
  await save.click();
  await edit();
  await expect(current).toBeEmpty();
  await expect(prone).toBeChecked();
});
