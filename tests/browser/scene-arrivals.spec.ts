import { expect, test } from '@playwright/test';

const passage = '.prose p:has(> .recap-scene-anchor:target) + :is(p, h2)';

test('the light follows the requested passage without moving any text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/sessions/session-10/');
  const marked = page.locator(passage);
  await expect(marked).toHaveCount(0);
  const position = () => page.locator('.prose p').evaluateAll(paragraphs =>
    paragraphs.map(p => {
      const { left, top, height } = p.getBoundingClientRect();
      return [left + scrollX, top + scrollY, height];
    }));
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  const before = await position();
  for (const scene of ['scene-the-cowbell', 'scene-the-northeast-tower']) {
    await page.evaluate(id => { location.hash = id; }, scene);
    await expect(page.locator('.recap-scene-anchor:target')).toHaveAttribute('id', scene);
    await expect(marked).toHaveCount(1);
    await expect(marked).toBeInViewport();
    expect(await marked.evaluate(el => getComputedStyle(el, '::after').animationName)).toContain('light-passage');
    expect(await position()).toEqual(before);
  }
  await page.emulateMedia({ media: 'print' });
  expect(await marked.evaluate(el => getComputedStyle(el, '::before').content)).toBe('none');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  test('a steady marker identifies the opening heading', async ({ page }) => {
    await page.goto('/sessions/session-6/#scene-s340036aba3');
    const marked = page.locator(passage);
    await expect(marked).toBeInViewport();
    expect(await marked.evaluate(el => [
      el.tagName,
      getComputedStyle(el, '::before').width,
      getComputedStyle(el, '::after').animationName,
    ])).toEqual(['H2', '12px', 'none']);
  });
});
