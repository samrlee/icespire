import { expect, test } from '@playwright/test';
import { settledScroll, touchGesture } from './touch';

test.use({ reducedMotion: 'reduce' });
const cards = '#session-paintings-track > figure';

test('the painting viewer follows recap scene order and excludes the cover', async ({ page }) => {
  await page.goto('/sessions/session-7/');
  await expect(page.locator('.session-paintings h2')).toHaveText('Session paintings');
  const figures = page.locator(cards);
  await expect(figures).toHaveCount(7);
  await expect(figures.nth(1).locator('.painting-full')).toHaveAttribute('href', '/images/artifacts/final-offering-note.webp');
  const scenes = await page.locator('.recap-scene-anchor').evaluateAll(nodes => nodes.map(el => el.id));
  const sources = await figures.locator('.painting-source').evaluateAll(links => links.map(a => (a as HTMLAnchorElement).href));
  expect(sources[1]).toBe(sources[0]);
  expect(sources[1]).toContain('/sessions/session-7/#scene-s5100d73fb7');
  const order = sources.map(source => scenes.indexOf(new URL(source).hash.slice(1)));
  expect(order).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));

  const opener = figures.first().locator('.painting-full');
  const viewer = page.locator('#art-viewer');
  await opener.press('Enter');
  await expect(viewer.locator('.art-track img')).toHaveCount(sources.length);
  for (const [i, source] of sources.entries()) {
    if (i) await page.keyboard.press('ArrowRight');
    const figure = figures.nth(i);
    const original = await figure.locator('.painting-full').evaluate((a: HTMLAnchorElement) => a.href);
    await expect(viewer.locator('.art-original')).toHaveJSProperty('href', original);
    await expect(viewer.locator('.art-scene')).toHaveJSProperty('href', source);
    await expect(viewer.locator('.art-credit')).toHaveText(/\S/);
    await expect(viewer.locator('.art-caption')).toHaveText(/\S/);
    await expect(figure).toContainText(await viewer.locator('.art-caption').innerText());
  }
  await viewer.locator('.art-scene').click();
  await expect(viewer).toBeHidden();
  await expect(page).toHaveURL(sources.at(-1)!);
});

test('the thumbnail row follows keyboard selection on a narrow screen and stays off paper', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/sessions/session-7/');
  const section = page.locator('.session-paintings');
  const picks = section.locator('[data-shortcut]');
  const paintings = section.locator('.painting-full');
  await expect(picks).toHaveCount(7);
  await expect(picks.first()).toHaveAttribute('aria-current', 'step');
  expect(await settledScroll(page)).toBe(0);
  await expect(section.locator('.brush')).toHaveCSS('animation-name', 'none');
  await picks.last().press('Enter');
  await expect(picks.last()).toHaveAttribute('aria-current', 'step');
  await expect(paintings.last()).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('ArrowLeft');
  const penultimate = await picks.count() - 2;
  await expect(picks.nth(penultimate)).toBeFocused();
  await expect(picks.nth(penultimate)).toHaveAttribute('aria-current', 'step');
  await expect(paintings.nth(penultimate)).toHaveAttribute('tabindex', '0');
  const citations = section.locator('.painting-source');
  await citations.nth(penultimate).press('ArrowRight');
  await expect(citations.last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL((await citations.last().getAttribute('href'))!);
  // Artifact captions may mention discoveries from a later session.
  await page.goto('/sessions/session-6/');
  await expect(section).not.toContainText('+1');
  await page.emulateMedia({ media: 'print' });
  await expect(section).toBeHidden();
});

test('a tap immediately after a native swipe selects and opens the requested painting', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/sessions/session-7/');
  const links = page.locator(cards).locator('.painting-full');
  await links.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await settledScroll(page);
  const box = (await links.first().boundingBox())!;
  const y = box.y + box.height / 2;
  const session = await page.context().newCDPSession(page);
  await touchGesture(page, session, [{ from: { x: box.x + box.width - 24, y }, to: { x: box.x + 24, y } }]);
  await expect(links.nth(1)).toBeInViewport({ ratio: .95 });
  const last = page.locator('.painting-picks button').last();
  await last.tap();
  await expect(last).toHaveAttribute('aria-current', 'step');
  await expect(links.last()).toBeInViewport({ ratio: .99 });
  await expect(page.locator('#art-viewer')).toBeHidden();
  expect(Math.abs(await settledScroll(page) - before)).toBeLessThan(2);
  await links.last().tap();
  await expect(page.locator('#art-viewer .art-counter')).toHaveText('7 / 7');
  await page.keyboard.press('Escape');
  await expect(links.last()).toBeFocused();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('early recaps link to the original painting and cited passage or omit the section', async ({ page }) => {
    await page.goto('/sessions/session-0/');
    await expect(page.locator('.session-paintings')).toHaveCount(0);
    for (const [number, file] of [[3, 'king-korboz-reply'], [4, 'harbin-at-the-door']] as const) {
      await page.goto(`/sessions/session-${number}/`);
      const figure = page.locator(cards);
      await expect(figure).toHaveCount(1);
      await expect(figure.locator('.painting-full')).toHaveAttribute('href', `/images/moments/${file}.webp`);
      await expect(figure.locator('img')).toHaveAttribute('alt', /\S/);
      const source = figure.locator('.painting-source');
      const href = await source.getAttribute('href');
      expect(href).toContain(`/sessions/session-${number}/#scene-`);
      await source.click();
      await expect(page).toHaveURL(href!);
    }
  });
});
