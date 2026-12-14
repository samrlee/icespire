import { test, expect } from '@playwright/test';
import { settledScroll, touchGesture } from './touch';

test('browsing recaps keeps links, controls and the current session together', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.peak-moon')).toHaveCSS('animation-name', 'none');
  for (const rail of await page.locator('.recap-rail').all()) {
    const track = rail.locator('.recap-track');
    const cards = track.locator(':scope > *');
    const newer = rail.getByRole('button', { name: 'Newer' });
    const older = rail.getByRole('button', { name: 'Older' });
    const count = rail.locator('.recap-count');
    const total = await cards.count();
    const pair = !isMobile && await track.getAttribute('id') === 'recap-gallery';
    await expect(track).toHaveCSS('scroll-behavior', 'auto');
    await expect(newer).toBeDisabled();
    await expect(count).toHaveText(`${pair ? '1–2' : '1'} / ${total}`);
    if (isMobile) await older.tap();
    else await older.click();
    await expect(newer).toBeEnabled();
    await expect(count).toHaveText(`${pair ? '2–3' : '2'} / ${total}`);
    await expect(rail.getByRole('status')).toContainText((await cards.nth(1).getAttribute('data-session'))!);
    await newer.click();
    await expect(newer).toBeDisabled();
    const links = track.locator('.journal-read, .journal-entry');
    await links.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(links.nth(1)).toBeFocused();
    await expect(links.nth(1)).toBeInViewport();
    await track.evaluate(el => el.scrollLeft = el.scrollWidth);
    await expect(older).toBeDisabled();
    const lastRange = pair ? `${total - 1}–${total}` : String(total);
    await expect(count).toHaveText(`${lastRange} / ${total}`);
    await expect(rail.getByRole('status')).toContainText((await cards.last().getAttribute('data-session'))!);
  }
  const last = page.locator('.journal-entry').last();
  const href = (await last.getAttribute('href'))!;
  await last.click();
  await expect(page).toHaveURL(href);
});

test('phone recaps show the next painting and track progress even between snap points', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 730 });
  await page.goto('/');
  for (const rail of await page.locator('.recap-rail').all()) {
    const track = rail.locator('.recap-track');
    const progress = () => rail.locator('.recap-progress').evaluate(el =>
      Number(getComputedStyle(el).getPropertyValue('--position')));
    const peek = await track.evaluate(el =>
      el.getBoundingClientRect().right - el.children[1].querySelector('img')!.getBoundingClientRect().left);
    expect(peek).toBeGreaterThanOrEqual(24);
    expect(peek).toBeLessThan(60);
    expect(await progress()).toBe(0);
    // Hold the row between cards, as while dragging a finger across the screen.
    await track.evaluate(el => {
      el.style.scrollSnapType = 'none';
      el.scrollLeft = (el.scrollWidth - el.clientWidth) * .04;
    });
    await expect.poll(progress).toBeCloseTo(.04, 2);
    await track.evaluate(el => {
      el.style.removeProperty('scroll-snap-type');
      el.scrollLeft = el.scrollWidth;
    });
    await expect.poll(progress).toBeCloseTo(1, 2);
  }
  await expect(page.locator('.journal-spine').nth(-2)).toBeVisible();
  await expect(page.locator('.journal-spine').last()).toBeHidden();
});

test('rapid arrow presses keep the focused recap on screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const links = page.locator('.journal-read');
  await links.first().focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(links.nth(3)).toBeFocused();
  await expect(links.nth(3)).toBeInViewport({ ratio: 1 });
  await expect(links.nth(3)).toHaveAttribute('tabindex', '0');
  const destination = (await links.nth(3).getAttribute('href'))!;
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(destination);
});

test('native swipes move both recap rows without opening a link or blocking vertical scroll', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/');
  const session = await page.context().newCDPSession(page);
  for (const rail of await page.locator('.recap-rail').all()) {
    const track = rail.locator('.recap-track');
    await track.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const before = await settledScroll(page);
    const box = (await track.boundingBox())!;
    const y = box.y + box.height * .7;
    const left = { x: box.x + 36, y };
    const right = { x: box.x + box.width - 60, y };
    await touchGesture(page, session, [{ from: right, to: left }]);
    await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBeGreaterThan(box.width * .7);
    await expect(rail.locator('.recap-count')).toHaveText(/^2 \/ /);
    await expect(page).toHaveURL('/');
    expect(Math.abs(await settledScroll(page) - before)).toBeLessThan(2);
    await touchGesture(page, session, [{ from: left, to: right }]);
    await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBeLessThan(1);
    await touchGesture(page, session, [{ from: right, to: { x: right.x, y: y - 150 } }]);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 50);
  }
});

test('recaps remain scrollable and linked with scripts disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 730 } });
  try {
    const page = await context.newPage();
    await page.goto(new URL('/', baseURL!).href);
    await expect(page.getByRole('button', { name: 'Older' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    for (const track of await page.locator('.recap-track').all()) {
      await expect(track).toHaveCSS('scroll-snap-type', 'x mandatory');
      expect(await track.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    }
    const last = page.locator('.journal-read').last();
    const href = (await last.getAttribute('href'))!;
    await last.click();
    await expect(page).toHaveURL(href);
  } finally { await context.close(); }
});
