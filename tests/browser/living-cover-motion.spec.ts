import { test, expect, selectors, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const builtPolicy = readFileSync(new URL('../../dist/_headers', import.meta.url), 'utf8')
  .match(/^  Content-Security-Policy: (.+)$/m)?.[1];
if (!builtPolicy) throw new Error('Build the site before checking cover motion against its production CSP');
const productionCsp: string = builtPolicy;

// WebKit's screenshot synchronization injects a no-op `body {}` stylesheet in
// Playwright's utility world. Production correctly refuses that inline sheet.
// A content-script selector runs in the same utility realm, so this narrowly
// suppresses that one empty rule during capture, without altering application
// prototypes, weakening CSP, or discarding any policy errors.
await selectors.register('chronicle-screenshot', () => {
  type Guard = { armed: boolean; suppressed: number };
  const prototype = Node.prototype as Node & { __chronicleScreenshotGuard?: Guard };
  let guard = prototype.__chronicleScreenshotGuard;
  if (!guard) {
    guard = { armed: false, suppressed: 0 };
    prototype.__chronicleScreenshotGuard = guard;
    const state = guard;
    const originalAppend = Node.prototype.appendChild;
    Node.prototype.appendChild = function <T extends Node>(child: T): T {
      if (state.armed && this === document.head && child instanceof HTMLStyleElement && child.textContent === 'body {}') {
        state.suppressed++;
        return child;
      }
      return originalAppend.call(this, child) as T;
    };
  }
  const state = guard;
  const queryAll = (_root: Node, mode: string): Element[] => {
    if (mode === 'arm' || mode === 'disarm') {
      state.armed = mode === 'arm';
      return [document.documentElement];
    }
    if (mode === 'probe' || mode === 'probe-other') {
      const style = document.createElement('style');
      style.textContent = mode === 'probe' ? 'body {}' : 'body { outline: 17px solid rgb(1, 2, 3) }';
      const previous = state.suppressed;
      document.head.appendChild(style);
      const suppressed = !style.isConnected && state.suppressed === previous + 1;
      style.remove();
      return (mode === 'probe' ? suppressed : !suppressed) ? [document.documentElement] : [];
    }
    return [];
  };
  return { query: (root: Node, mode: string) => queryAll(root, mode)[0] ?? null, queryAll };
}, { contentScript: true });

async function cameraScreenshot(page: Page, cover: Locator) {
  await page.locator('chronicle-screenshot=arm').count();
  try {
    return await cover.screenshot({ animations: 'allow', scale: 'css', caret: 'initial' });
  } finally {
    await page.locator('chronicle-screenshot=disarm').count();
  }
}

async function renderCameraFrame(page: Page, cover: Locator, time: number) {
  await cover.evaluate((element, currentTime) => {
    const image = element.querySelector('img')!;
    const animation = image.getAnimations()[0];
    if (!animation) throw new Error('The decoded, visible cover should have one camera animation');
    animation.pause();
    if (currentTime >= 4200) animation.finish();
    else animation.currentTime = currentTime;
  }, time);
  if (time >= 4200) await expect(cover).toHaveAttribute('data-motion-state', 'finished');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return cameraScreenshot(page, cover);
}

async function pixelChange(before: Buffer, after: Buffer) {
  const { width, height } = await sharp(before).metadata();
  const region = { left: 2, top: 2, width: width! - 4, height: height! - 4 };
  const [first, second] = await Promise.all([before, after].map(bytes => sharp(bytes)
    .extract(region).removeAlpha().raw().toBuffer()));
  let changed = 0;
  let difference = 0;
  for (let index = 0; index < first.length; index += 3) {
    const red = Math.abs(first[index] - second[index]);
    const green = Math.abs(first[index + 1] - second[index + 1]);
    const blue = Math.abs(first[index + 2] - second[index + 2]);
    if (Math.max(red, green, blue) >= 6) changed++;
    difference += red + green + blue;
  }
  return { changed, pixels: first.length / 3, changedFraction: changed / (first.length / 3), meanChannelDifference: difference / first.length };
}

test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('Configure a local preview baseURL for the production-CSP motion checks');
  // A secure browser origin preserves upgrade-insecure-requests in WebKit;
  // every response still comes from this task's actual local production build.
  await page.route('https://**', route => route.abort());
  await page.route('https://chronicle.test/**', async route => {
    const target = new URL(route.request().url());
    const response = await route.fetch({ url: new URL(target.pathname + target.search, baseURL).href });
    await route.fulfill({ response, headers: {
      ...response.headers(),
      ...(route.request().resourceType() === 'document' ? { 'content-security-policy': productionCsp } : {}),
    } });
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      console.error(`Cover CSP blocked ${event.violatedDirective}: ${event.blockedURI}`);
    });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('the screenshot guard suppresses only the armed empty utility rule and preserves strict CSP', async ({ page }) => {
  await page.goto('https://chronicle.test/sessions/session-0/');
  await page.evaluate(() => {
    document.documentElement.dataset.guardViolations = '0';
    document.addEventListener('securitypolicyviolation', () => {
      document.documentElement.dataset.guardViolations = String(Number(document.documentElement.dataset.guardViolations) + 1);
    });
  });
  const root = page.locator('html');
  await page.locator('chronicle-screenshot=arm').count();
  try {
    expect(await page.locator('chronicle-screenshot=probe').count()).toBe(1);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(root).toHaveAttribute('data-guard-violations', '0');
    // Every nonempty rule still reaches native appendChild and the original
    // production policy, even in the utility realm while capture is armed.
    expect(await page.locator('chronicle-screenshot=probe-other').count()).toBe(1);
    await expect(root).toHaveAttribute('data-guard-violations', '1');
    expect(await page.locator('body').evaluate(body => getComputedStyle(body).outlineWidth)).not.toBe('17px');
  } finally {
    await page.locator('chronicle-screenshot=disarm').count();
  }
  // Outside capture the empty rule also reaches the unchanged strict policy.
  expect(await page.locator('chronicle-screenshot=probe').count()).toBe(0);
  await expect(root).toHaveAttribute('data-guard-violations', '2');
});

for (let number = 0; number <= 9; number++) {
  test(`Session ${number} has one visible camera glide then a steady crop`, async ({ page }, testInfo) => {
    const browserErrors: string[] = [];
    page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()); });
    page.on('pageerror', error => browserErrors.push(error.message));
    const response = await page.goto(`https://chronicle.test/sessions/session-${number}/`);
    expect(response?.headers()['content-security-policy']).toBe(productionCsp);
    const cover = page.locator('.living-session-cover[data-living-cover="camera"]');
    await cover.scrollIntoViewIfNeeded();
    await expect(cover).toHaveAttribute('data-motion-state', 'playing');
    const image = cover.locator(':scope > img');
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(cover.locator('svg, button, canvas, video, .living-cover-effects')).toHaveCount(0);
    const source = await image.evaluate((element: HTMLImageElement) => element.currentSrc);
    const timing = await image.evaluate(element => element.getAnimations()[0].effect!.getTiming());
    expect(timing.iterations).toBe(1);
    expect(timing.duration).toBe(4200);
    const initial = await renderCameraFrame(page, cover, 0);
    const frame = await cover.boundingBox();
    const middle = await renderCameraFrame(page, cover, 1700);
    expect(await cover.boundingBox()).toEqual(frame);
    const crop = await image.boundingBox();
    expect(crop!.x).toBeLessThanOrEqual(frame!.x + 2);
    expect(crop!.y).toBeLessThanOrEqual(frame!.y + 2);
    expect(crop!.x + crop!.width).toBeGreaterThanOrEqual(frame!.x + frame!.width - 2);
    expect(crop!.y + crop!.height).toBeGreaterThanOrEqual(frame!.y + frame!.height - 2);
    const final = await renderCameraFrame(page, cover, 4200);
    await page.waitForTimeout(150);
    const steady = await cameraScreenshot(page, cover);
    const motion = await pixelChange(initial, middle);
    const settled = await pixelChange(final, steady);
    const evidence = { session: number, project: testInfo.project.name, viewport: page.viewportSize(), framesMs: [0, 1700, 4200], productionCspApplied: true, browserErrors, motion, settled };
    await testInfo.attach(`session-${number}-camera-measurements.json`, { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
    await testInfo.attach(`session-${number}-initial.png`, { body: initial, contentType: 'image/png' });
    await testInfo.attach(`session-${number}-final.png`, { body: final, contentType: 'image/png' });
    console.log('[recap-camera-pixels]', JSON.stringify(evidence));
    expect(browserErrors).toEqual([]);
    expect(motion.changedFraction, 'the actual illustration must visibly move within the short glide').toBeGreaterThan(.15);
    expect(motion.meanChannelDifference).toBeGreaterThan(2);
    expect(settled.changed, 'the final crop must remain exactly still').toBe(0);
    expect(await image.evaluate((element: HTMLImageElement) => element.currentSrc)).toBe(source);
    expect(await cover.boundingBox()).toEqual(frame);
    expect(await image.evaluate(element => element.getAnimations().filter(animation => animation.playState === 'running').length)).toBe(0);
  });
}
