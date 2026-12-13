import { expect, test, type Locator } from '@playwright/test';

// The native Chromium swipe and pinch cases live in gallery.spec.ts. Supply
// precise contact positions here to check the intermediate state in WebKit too.
async function contact(track: Locator, type: string, dx: number, dy: number, count = 1) {
  await track.evaluate((el, { type, dx, dy, count }) => {
    const finger = { identifier: 1, clientX: 110 + dx, clientY: 150 + dy };
    const event = new Event('touch' + type, { bubbles: true });
    Object.assign(event, {
      changedTouches: [finger],
      touches: type === 'end' ? [] : Array(count).fill(finger),
    });
    el.dispatchEvent(event);
  }, { type, dx, dy, count });
}

test('a short pull springs back, a downward pull closes and restores focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/gallery/');
  const open = page.locator('.gallery-full').first();
  await open.click();
  const dialog = page.locator('#art-viewer');
  const track = dialog.locator('.art-track');
  await contact(track, 'start', 0, 0);
  await contact(track, 'move', 2, 60);
  expect(await dialog.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(50);
  await contact(track, 'end', 2, 60);
  await expect(dialog).toHaveCSS('transform', 'none');
  await expect(dialog).toBeVisible();
  await contact(track, 'start', 0, 0);
  await contact(track, 'move', 0, 110);
  await contact(track, 'end', 0, 110);
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();
  await expect(dialog).toHaveCSS('transform', 'none');
});

test('changes of axis, cancellation and additional fingers cannot dismiss', async ({ page }) => {
  await page.goto('/gallery/');
  await page.locator('.gallery-full').first().click();
  const dialog = page.locator('#art-viewer');
  const track = dialog.locator('.art-track');
  for (const interruption of ['sideways', 'cancel', 'pinch']) {
    await contact(track, 'start', 0, 0);
    await contact(track, 'move', interruption === 'sideways' ? 60 : 0, 40);
    if (interruption === 'cancel') await contact(track, 'cancel', 0, 40);
    if (interruption === 'pinch') await contact(dialog.locator('header'), 'start', 0, 40, 2);
    await contact(track, 'move', 0, 130);
    await contact(track, 'end', 0, 130);
    await expect(dialog).toHaveCSS('transform', 'none');
    await expect(dialog).toBeVisible();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await contact(track, 'start', 0, 0);
  await contact(track, 'move', 0, 110);
  await expect(dialog).toHaveCSS('transform', 'none');
  await contact(track, 'end', 0, 110);
  await expect(dialog).toBeHidden();
});
