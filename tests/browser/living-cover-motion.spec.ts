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

async function sceneScreenshot(page: Page, cover: Locator) {
  await page.locator('chronicle-screenshot=arm').count();
  try {
    return await cover.screenshot({ animations: 'allow', scale: 'css', caret: 'initial' });
  } finally {
    await page.locator('chronicle-screenshot=disarm').count();
  }
}

async function renderSceneFrame(page: Page, cover: Locator, time: number) {
  await cover.evaluate(async (element, currentTime) => {
    const animations = element.getAnimations({ subtree: true });
    await Promise.all(animations.map(animation => animation.ready));
    for (const animation of animations) animation.pause();
    await Promise.all(animations.map(animation => animation.ready));
    for (const animation of animations) animation.currentTime = currentTime;
    const svg = element.querySelector('svg')!;
    if (svg.querySelector('animate, animateTransform')) {
      svg.pauseAnimations();
      svg.setCurrentTime(currentTime / 1000);
    }
  }, time);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return sceneScreenshot(page, cover);
}

type SourceRegion = readonly [x: number, y: number, width: number, height: number];

async function pixelChange(before: Buffer, after: Buffer, sourceRegion: SourceRegion) {
  const { width, height } = await sharp(before).metadata();
  // Source-coordinate regions keep the same physical detail under inspection
  // at desktop and phone sizes, excluding the frame's border.
  const [x, y, sourceWidth, sourceHeight] = sourceRegion;
  const scaleX = (width! - 2) / 1672;
  const scaleY = (height! - 2) / 941;
  const left = 1 + Math.floor(x * scaleX);
  const top = 1 + Math.floor(y * scaleY);
  const region = {
    left, top,
    width: Math.min(width! - left - 1, Math.max(1, Math.floor(sourceWidth * scaleX))),
    height: Math.min(height! - top - 1, Math.max(1, Math.floor(sourceHeight * scaleY))),
  };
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

const details: { region: SourceRegion; minimumChanged: number; minimumDifference: number }[] = [
  { region: [1290, 0, 200, 400], minimumChanged: .003, minimumDifference: .08 },
  { region: [0, 480, 390, 440], minimumChanged: .02, minimumDifference: .2 },
  { region: [110, 370, 110, 150], minimumChanged: .002, minimumDifference: .04 },
  { region: [950, 0, 330, 180], minimumChanged: .002, minimumDifference: .04 },
  { region: [40, 715, 225, 226], minimumChanged: .02, minimumDifference: .2 },
  { region: [270, 425, 330, 280], minimumChanged: .02, minimumDifference: .2 },
  { region: [1080, 90, 240, 460], minimumChanged: .001, minimumDifference: .03 },
  { region: [900, 0, 340, 540], minimumChanged: .002, minimumDifference: .06 },
  { region: [240, 220, 250, 350], minimumChanged: .008, minimumDifference: .12 },
  { region: [32, 15, 668, 170], minimumChanged: .02, minimumDifference: .2 },
];

for (const [number, detail] of details.entries()) {
  test(`Session ${number} has visible local life while its painting stays fixed`, async ({ page }, testInfo) => {
    const browserErrors: string[] = [];
    page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()); });
    page.on('pageerror', error => browserErrors.push(error.message));
    const response = await page.goto(`https://chronicle.test/sessions/session-${number}/`);
    expect(response?.headers()['content-security-policy']).toBe(productionCsp);
    const cover = page.locator('.living-session-cover[data-scene-motion]');
    await cover.scrollIntoViewIfNeeded();
    await expect(cover).toHaveAttribute('data-motion-state', 'playing');
    const image = cover.locator(':scope > img');
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(cover.locator('button, canvas, video')).toHaveCount(0);
    await expect(cover.locator('svg.scene-motion-effects')).toHaveAttribute('aria-hidden', 'true');
    const source = await image.evaluate((element: HTMLImageElement) => element.currentSrc);
    for (const copy of await cover.locator('[data-source-pixels]').all()) {
      await expect(copy).toHaveAttribute('href', source);
    }
    const timings = await cover.evaluate(element => element.getAnimations({ subtree: true }).map(animation => animation.effect!.getTiming()));
    const nativeLoops = cover.locator('svg animate, svg animateTransform');
    expect(timings.length + await nativeLoops.count()).toBeGreaterThan(0);
    for (const timing of timings) expect(timing.iterations).toBe(Infinity);
    for (const animation of await nativeLoops.all()) await expect(animation).toHaveAttribute('repeatCount', 'indefinite');
    const imageBounds = await image.boundingBox();
    const initial = await renderSceneFrame(page, cover, 0);
    const frame = await cover.boundingBox();
    const measurements = [];
    const adjacentMeasurements = [];
    let previousFrame = initial;
    let previousTime = 0;
    const outside: SourceRegion = number === 9 ? [1450, 750, 150, 150] : [20, 20, 100, 100];
    for (const time of [1100, 2700, 3900]) {
      const sample = await renderSceneFrame(page, cover, time);
      measurements.push({ time, ...await pixelChange(initial, sample, detail.region) });
      adjacentMeasurements.push({ from: previousTime, to: time, ...await pixelChange(previousFrame, sample, detail.region) });
      previousFrame = sample;
      previousTime = time;
      expect((await pixelChange(initial, sample, outside)).changed, 'subjects outside the local effect must remain fixed').toBe(0);
      await expect(image).toHaveCSS('transform', 'none');
      await expect(image).toHaveCSS('filter', 'none');
      expect(await image.boundingBox()).toEqual(imageBounds);
      expect(await cover.boundingBox()).toEqual(frame);
      await testInfo.attach(`session-${number}-${time}ms.png`, { body: sample, contentType: 'image/png' });
    }
    const strongest = [...measurements].sort((a, b) => b.meanChannelDifference - a.meanChannelDifference)[0];
    const evidence = { session: number, project: testInfo.project.name, viewport: page.viewportSize(), sourceRegion: detail.region, productionCspApplied: true, browserErrors, measurements, adjacentMeasurements };
    await testInfo.attach(`session-${number}-scene-measurements.json`, { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
    await testInfo.attach(`session-${number}-initial.png`, { body: initial, contentType: 'image/png' });
    console.log('[recap-scene-pixels]', JSON.stringify(evidence));
    expect(browserErrors).toEqual([]);
    expect(strongest.changedFraction, 'the physical scene detail must visibly change within four seconds').toBeGreaterThan(detail.minimumChanged);
    expect(strongest.meanChannelDifference, 'local life must affect visible pixels rather than animation counts alone').toBeGreaterThan(detail.minimumDifference);
    const visiblePairs = adjacentMeasurements.filter(measurement =>
      measurement.changedFraction > detail.minimumChanged && measurement.meanChannelDifference > detail.minimumDifference);
    expect(visiblePairs.length, 'local life must continue changing after the initial source-copy frame appears').toBeGreaterThanOrEqual(2);
    expect(await image.evaluate((element: HTMLImageElement) => element.currentSrc)).toBe(source);
    expect(await image.evaluate(element => element.getAnimations().length)).toBe(0);
  });
}
