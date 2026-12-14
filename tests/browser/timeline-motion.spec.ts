import { test, expect } from '@playwright/test';

test('the timeline follows scrolling and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/timeline/');
  const timeline = page.locator('.timeline');

  if (await page.evaluate(() => CSS.supports('animation-timeline: view(block 70% 30%)'))) {
    // Exercise the production CSS. A minifier can fold view() into an
    // animation shorthand that the browser silently discards.
    const progress = () => timeline.evaluate(element => {
      const transform = getComputedStyle(element, '::after').transform;
      return transform === 'none' ? 0 : new DOMMatrix(transform).m22;
    });
    await expect.poll(progress).toBeGreaterThan(0);
    const start = await progress();
    await timeline.locator('.tl-node').last().scrollIntoViewIfNeeded();
    await expect.poll(progress).toBeGreaterThan(start);
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => timeline.evaluate(element => [
    getComputedStyle(element, '::after').animationName,
    getComputedStyle(element.querySelector('.tl-node')!, '::before').animationName,
  ])).toEqual(['none', 'none']);
});
