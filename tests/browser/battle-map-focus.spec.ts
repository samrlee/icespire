import { test, expect } from '@playwright/test';

test('focus mode makes room for the board and keeps the turn controls and drawing aligned', async ({ page, isMobile }) => {
  await page.goto('/battle-map/');
  await page.locator('#battle-demo').click();
  const board = page.locator('#battle-board');
  const toggle = page.locator('#battle-focus');
  const sidebar = page.locator('#battle-workspace > aside');
  await expect(board).toBeVisible();
  if (isMobile) {
    await expect(toggle).toBeHidden();
    await expect(sidebar).toBeVisible();
    return;
  }

  const normal = (await board.boundingBox())!;
  await toggle.click();
  await expect(sidebar).toBeHidden();
  const large = (await board.boundingBox())!;
  expect(large.height).toBeGreaterThan(normal.height);
  expect(large.width / large.height).toBeCloseTo(normal.width / normal.height, 2);
  await page.locator('#battle-focus-tools').click();
  await expect(sidebar).toBeVisible();
  await page.locator('#battle-initiative').click();
  await page.getByLabel('Enemy 1 initiative', { exact: true }).fill('10');
  await page.locator('#battle-start-order').click();
  await page.locator('#battle-focus-tools').click();
  await page.locator('#battle-next').click();
  await expect(page.locator('#battle-round')).toHaveText('Round 2');
  await page.locator('#battle-in').click();
  await page.getByRole('button', { name: 'Reveal', exact: true }).click();
  await expect(board).toBeInViewport({ ratio: 0.99 });
  expect(await page.locator('#battle-ink').boundingBox()).toEqual(await board.boundingBox());
  await page.keyboard.press('x');
  await expect(sidebar).toBeVisible();
  await expect(page.locator('#battle-fit')).toBeEnabled();
});

test('the DM can preview and resume a frozen TV from focus mode', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The DM projects from a laptop.');
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto('/battle-map/');
  await page.locator('#battle-demo').click();
  const toggle = page.locator('#battle-focus');
  await expect(toggle).toBeVisible();
  await page.keyboard.press('x');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const popup = page.waitForEvent('popup');
  await page.locator('#battle-project').click();
  const player = await popup;
  await expect(player.locator('canvas')).toBeVisible();
  await page.bringToFront();
  await page.locator('#battle-freeze').click();
  await page.locator('#battle-preview').click();
  await expect(toggle).toBeHidden();
  await page.locator('#battle-preview').click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#battle-live')).toContainText('TV frozen');
  await expect(page.locator('#battle-board')).toBeInViewport({ ratio: 0.99 });
  await page.locator('#battle-blackout').click();
  await expect(player.locator('#waiting')).toHaveText('Paused');
  await page.locator('#battle-blackout').click();
  await page.getByRole('button', { name: 'Go live' }).click();
  await expect(page.locator('#battle-feedback')).toHaveAttribute('data-live', '');
  await page.locator('#battle-library').click();
  await page.locator('#battle-return').click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#battle-blackout')).toHaveText('End blackout');
});
