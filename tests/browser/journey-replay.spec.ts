import { expect, test } from '@playwright/test';

test('journey playback traces the recorded curves, pauses in place and restarts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/map/?session=4');
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  const svg = page.locator('#map-svg');
  const overview = await svg.getAttribute('viewBox');
  const play = page.locator('#scrub-play');
  const beacon = page.locator('#map-here-anchor');
  const legs = svg.locator('.map-route-leg[data-session="4"]');
  await play.dispatchEvent('click');
  await page.clock.runFor(1150);
  await expect(svg).not.toHaveAttribute('viewBox', overview!);
  await expect(legs.first()).toHaveClass(/in-transit/);
  await expect(page.locator('.scrub-readout')).toContainText('Gnomengarde → Wayside Camp → Phandalin → Umbrage Hill');
  const offset = await legs.first().locator('.leg').evaluate((path: SVGPathElement) => {
    const distance = parseFloat(path.style.strokeDasharray);
    const point = path.getPointAtLength(distance);
    const marker = document.querySelector<SVGGElement>('#map-here-anchor')!.transform.baseVal.getItem(0).matrix;
    return { portion: distance / path.getTotalLength(), error: Math.hypot(point.x - marker.e, point.y - marker.f) };
  });
  expect(offset.portion).toBeGreaterThan(.2);
  expect(offset.portion).toBeLessThan(.8);
  expect(offset.error).toBeLessThan(.1);
  await play.dispatchEvent('click');
  const paused = await beacon.getAttribute('transform');
  await page.clock.runFor(3000);
  await expect(beacon).toHaveAttribute('transform', paused!);
  await play.dispatchEvent('click');
  await page.clock.runFor(1150);
  await expect(legs.first()).not.toHaveClass(/in-transit/);
  await expect(legs.nth(1)).toHaveClass(/in-transit/);
  await expect(svg.locator('.map-marker.arrived')).toHaveAttribute('data-tip-title', 'Wayside Camp');
  await page.getByRole('button', { name: 'Restart the journey' }).dispatchEvent('click');
  await expect(page.locator('.scrub-session')).toHaveText('Session 1');
  await expect(legs.first()).toHaveClass(/scrub-off/);
  await page.locator('#scrub-range').evaluate((slider: HTMLInputElement) => {
    slider.value = slider.max;
    slider.dispatchEvent(new Event('input'));
  });
  await expect(svg.locator('.in-transit, .arrived')).toHaveCount(0);
  await expect(svg).toHaveAttribute('viewBox', overview!);
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await expect(svg.locator('.map-marker.scrub-off')).toHaveCount(0);
});

test('reduced motion keeps the full map still and advances event-only sessions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/map/?session=2');
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  const svg = page.locator('#map-svg');
  const beacon = page.locator('#map-here-anchor');
  const overview = await svg.getAttribute('viewBox');
  const stop = await beacon.getAttribute('transform');
  await page.locator('#scrub-play').dispatchEvent('click');
  await page.clock.runFor(2400);
  await expect(page.locator('.scrub-session')).toHaveText('Session 3');
  await expect(svg).toHaveAttribute('viewBox', overview!);
  await expect(beacon).toHaveAttribute('transform', stop!);
  await expect(svg.locator('.in-transit')).toHaveCount(0);
});
