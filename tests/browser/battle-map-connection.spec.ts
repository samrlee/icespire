import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.clock.install();
  await page.goto('/battle-map/');
  await page.getByRole('button', { name: 'Try a practice board' }).click();
  await expect(page.locator('#battle-board')).toBeVisible();
});

async function openTab(page: Page) {
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open player view', exact: true }).click();
  const player = await popup;
  await player.waitForLoadState();
  await page.bringToFront();
  return player;
}

function centerPixel(player: Page) {
  return player.locator('canvas').evaluate((canvas: HTMLCanvasElement) =>
    Array.from(canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data));
}

test('the DM can open the website without interrupting the encounter or live TV', async ({ page, context }) => {
  const player = await openTab(page);
  await expect(player.locator('canvas')).toBeVisible();
  await expect(player.locator('#battle-website')).toHaveCount(0);
  const link = page.locator('a#battle-website');
  await expect(link).toHaveAccessibleName(/^Back to website/);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
  const website = context.waitForEvent('page');
  await link.click();
  await expect(await website).toHaveURL('/');
  await page.bringToFront();
  await expect(page.locator('#battle-board')).toBeVisible();
  await page.locator('#battle-blackout').click();
  await expect(player.locator('#waiting')).toHaveText('Paused');
});

test('a player tab without a working display script times out and cannot reclaim the retry', async ({ page }) => {
  await page.context().route('**/battle-map/display/', route => route.fulfill({
    status: 503, contentType: 'text/html', body: '<p>Temporarily unavailable</p>',
  }), { times: 1 });
  const failed = await openTab(page);
  await expect(failed.locator('p')).toHaveText('Temporarily unavailable');
  await expect(page.locator('#battle-live')).toContainText('Connecting');
  await page.clock.fastForward(10_000);
  await expect(page.locator('#battle-alert')).toContainText('open player view again');
  const player = await openTab(page);
  await expect(player.locator('canvas')).toBeVisible();
  await expect(page.locator('#battle-alert')).toBeEmpty();
  // A belated ready message from the first tab must never steal the screen.
  await failed.reload();
  await page.bringToFront();
  await page.locator('#battle-blackout').click();
  await expect(player.locator('#waiting')).toHaveText('Paused');
  await expect(failed.locator('canvas')).toBeHidden();
});

test('leaving the display keeps the frozen frame and blackout through a fresh connection', async ({ page }) => {
  const first = await openTab(page);
  await expect(first.locator('canvas')).toBeVisible();
  const visible = await centerPixel(first);
  await page.getByRole('button', { name: 'Freeze TV' }).click();
  await page.getByRole('button', { name: 'Blackout' }).click();
  const covered = await centerPixel(first);
  expect(covered).not.toEqual(visible);
  await first.goto('/battle-map/');
  await page.bringToFront();
  await expect(page.locator('#battle-live')).toContainText('TV disconnected');
  await expect(page.locator('#battle-feedback')).not.toHaveAttribute('data-live');
  await page.getByText('Map options', { exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset this map' }).click();
  const player = await openTab(page);
  await expect(player.locator('canvas')).toBeVisible();
  await expect(first).toHaveURL('/battle-map/');
  expect(await centerPixel(player)).toEqual(covered);
  await page.getByRole('button', { name: 'End blackout' }).click();
  expect(await centerPixel(player)).toEqual(visible);
  await page.getByRole('button', { name: 'Go live' }).click();
  expect(await centerPixel(player)).toEqual(covered);
});

test('leaving the player site stops live status and the DM does not close the unrelated tab', async ({ page }) => {
  const player = await openTab(page);
  await expect(player.locator('canvas')).toBeVisible();
  await expect(page.locator('#battle-feedback')).toHaveAttribute('data-live', '');
  const elsewhere = 'https://elsewhere.invalid/';
  await player.route(elsewhere, route => route.fulfill({ contentType: 'text/html', body: '<p>Other tab</p>' }));
  await player.goto(elsewhere);
  await page.bringToFront();
  await expect(page.locator('#battle-feedback')).not.toHaveAttribute('data-live');
  await expect(page.getByRole('button', { name: 'Open player view', exact: true })).toBeVisible();
  await page.reload();
  await expect(player.locator('p')).toHaveText('Other tab');
});
