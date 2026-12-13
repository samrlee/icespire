import { expect, test } from '@playwright/test';
import { settledScroll, touchGesture } from './touch';

test('journey controls and arrow keys keep the visible painting and route step together', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/sessions/session-4/');
  const stops = page.locator('.journey-track > a');
  const current = page.locator('.journey-route li[aria-current="step"]');
  const next = page.getByRole('button', { name: 'Next stop' });
  const active = page.locator('[data-route-map] .stop.active');
  const traveled = page.locator('[data-route-map] .progress.reached');
  await page.locator('.journey-track').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(current).toHaveText('Gnomengarde');
  await next.click();
  await expect(current).toHaveText('Wayside Camp');
  await next.press('ArrowRight');
  await expect(current).toHaveText('Phandalin');
  await expect(active).toHaveText('3');
  await expect(traveled).toHaveCount(2);
  await expect(active.locator('.disc')).toHaveCSS('transition-duration', '0s');
  await expect(stops.nth(2)).toBeInViewport({ ratio: .98 });
  await stops.nth(2).press('ArrowLeft');
  await expect(current).toHaveText('Wayside Camp');
  await page.getByRole('button', { name: 'Previous stop' }).click();
  await expect(current).toHaveText('Gnomengarde');
  await expect(stops.first()).toBeInViewport({ ratio: .98 });
  await expect(active).toHaveText('1');
  await expect(traveled).toHaveCount(0);
});

test('native swipes move between journey stops without following the map link', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/sessions/session-10/');
  const track = page.locator('.journey-track');
  const stops = track.locator(':scope > a');
  const current = page.locator('.journey-route li[aria-current="step"]');
  await expect(stops).toHaveCount(3);
  await track.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await settledScroll(page);
  const session = await page.context().newCDPSession(page);
  const box = (await track.boundingBox())!;
  const y = box.y + box.height / 2;
  const left = { x: box.x + 30, y };
  const right = { x: box.x + box.width - 30, y };
  await touchGesture(page, session, [{ from: right, to: left }]);
  await expect(stops.nth(1)).toBeInViewport({ ratio: .98 });
  await expect(current).toHaveText('Conyberry');
  await expect(page.locator('[data-route-map] .stop.active')).toHaveText('2');
  await touchGesture(page, session, [{ from: left, to: right }]);
  await expect(stops.first()).toBeInViewport({ ratio: .98 });
  await expect(current).toHaveText('Mountain’s Toe Gold Mine');
  await expect(page).toHaveURL('/sessions/session-10/');
  expect(Math.abs(await settledScroll(page) - before)).toBeLessThan(2);
});

test('single-stop and event-only recaps omit unnecessary controls', async ({ page }) => {
  await page.goto('/sessions/session-6/');
  const card = page.locator('.journey-card');
  await expect(card.locator('.journey-track > a')).toHaveAttribute('href', '/map/?session=6#dwarven-excavation');
  await expect(card.getByRole('button', { name: /^(Previous|Next) stop$/ })).toHaveCount(0);
  await page.goto('/sessions/session-3/');
  await expect(card.locator('.journey-track, .journey-route')).toHaveCount(0);
  await expect(card.locator('.journey-events li')).toHaveCount(2);
  await expect(card.locator('.journey-map-link')).toHaveAttribute('href', '/map/?session=3');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the illustrated route keeps its native scrolling and session-specific map links', async ({ page }) => {
    await page.goto('/sessions/session-4/');
    const track = page.locator('.journey-track');
    const stops = track.locator(':scope > a');
    await expect(page.locator('[data-route-map] .stop.active')).toHaveCount(0);
    await expect(track).toHaveCSS('scroll-snap-type', 'x mandatory');
    expect(await track.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    const route = ['gnomengarde', 'wayside-camp', 'phandalin', 'umbrage-hill'];
    await expect(stops).toHaveCount(route.length);
    for (const [index, slug] of route.entries()) {
      await expect(stops.nth(index)).toHaveAttribute('href', `/map/?session=4#${slug}`);
      await expect(stops.nth(index).locator('img')).toHaveAttribute('src', /\S/);
    }
    await stops.last().click();
    await expect(page).toHaveURL('/map/?session=4#umbrage-hill');
  });
});
