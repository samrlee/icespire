import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

// The lightweight preview server omits Cloudflare headers. Apply the exact
// generated production policy to the document while exercising local assets.
const builtPolicy = readFileSync(new URL('../../dist/_headers', import.meta.url), 'utf8')
  .match(/^  Content-Security-Policy: (.+)$/m)?.[1];
if (!builtPolicy) throw new Error('Build the site before checking living covers against its production CSP');
const productionCsp: string = builtPolicy;

// Source-space regions contain the actual scene effects, not the playback
// control. A changing button or a declared animation cannot satisfy this test.
const covers = [
  { number: 7, preset: 'emerald', region: { x: 620 / 1672, y: 0, width: 620 / 1672, height: 700 / 941 }, minimumChanged: .05 },
  { number: 8, preset: 'candle', region: { x: 170 / 1672, y: 160 / 941, width: 640 / 1672, height: 590 / 941 }, minimumChanged: .05 },
  { number: 9, preset: 'clouds', region: { x: 0, y: 0, width: 850 / 1672, height: 200 / 941 }, minimumChanged: .05 },
] as const;

async function renderedFrame(page: Page, cover: Locator, time: number) {
  // Seek the real browser animations to reproducible frames, four seconds
  // apart. Pausing only for capture removes CI scheduling and screenshot speed
  // from the assertion; the playback lifecycle is tested in portraits.spec.ts.
  await cover.evaluate((element, currentTime) => {
    for (const animation of element.querySelector('.living-cover-effects')!.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = currentTime;
    }
  }, time);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return cover.screenshot({
    animations: 'allow', scale: 'css',
    mask: [cover.locator('.living-cover-toggle')], maskColor: '#11171d',
  });
}

async function pixelChange(before: Buffer, after: Buffer, region: typeof covers[number]['region']) {
  const { width, height } = await sharp(before).metadata();
  const extraction = {
    left: Math.max(1, Math.floor(width! * region.x)),
    top: Math.max(1, Math.floor(height! * region.y)),
    width: Math.floor(width! * region.width) - 2,
    height: Math.floor(height! * region.height) - 2,
  };
  const [first, second] = await Promise.all([before, after].map(bytes => sharp(bytes)
    .extract(extraction).removeAlpha().raw().toBuffer()));
  let changed = 0;
  let difference = 0;
  for (let index = 0; index < first.length; index += 3) {
    const red = Math.abs(first[index] - second[index]);
    const green = Math.abs(first[index + 1] - second[index + 1]);
    const blue = Math.abs(first[index + 2] - second[index + 2]);
    // Six channel values excludes the low-alpha subpixel shimmer that made
    // the original effect technically animated but visually almost static.
    if (Math.max(red, green, blue) >= 6) changed++;
    difference += red + green + blue;
  }
  const pixels = first.length / 3;
  return {
    changed,
    pixels,
    changedFraction: changed / pixels,
    fullCoverChangedFraction: changed / (width! * height!),
    meanChannelDifference: difference / first.length,
  };
}

test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('Configure a local preview baseURL for the production-CSP motion checks');
  // WebKit applies upgrade-insecure-requests to HTTP loopback assets too.
  // Give the document and its same-origin assets a secure browser origin,
  // while the route fetches the real build from the configured local server.
  // Other HTTPS hosts remain blocked, as in the font/CSP regression fixture.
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
      console.error(`Living cover CSP blocked ${event.violatedDirective}: ${event.blockedURI}`);
    });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

for (const scene of covers) {
  test(`${scene.preset} has visible scene motion within four seconds`, async ({ page }, testInfo) => {
    const browserErrors: string[] = [];
    page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()); });
    page.on('pageerror', error => browserErrors.push(error.message));
    const response = await page.goto(`https://chronicle.test/sessions/session-${scene.number}/`);
    expect(response?.headers()['content-security-policy']).toBe(productionCsp);
    await page.evaluate(() => document.fonts.ready);
    const cover = page.locator(`.living-session-cover[data-living-cover="${scene.preset}"]`);
    await cover.scrollIntoViewIfNeeded();
    await expect(cover).toHaveAttribute('data-motion-state', 'playing');
    const image = cover.locator(':scope > img');
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(image).toHaveCSS('transform', 'none');
    const bounds = await image.boundingBox();
    const source = await image.evaluate((element: HTMLImageElement) => element.currentSrc);

    const first = await renderedFrame(page, cover, 0);
    const second = await renderedFrame(page, cover, 1700);
    const third = await renderedFrame(page, cover, 4000);
    const measurements = await Promise.all([second, third].map(frame => pixelChange(first, frame, scene.region)));
    const strongest = measurements.reduce((best, candidate) => candidate.changed > best.changed ? candidate : best);
    const evidence = { preset: scene.preset, project: testInfo.project.name, viewport: page.viewportSize(), framesMs: [0, 1700, 4000], region: scene.region, productionCspApplied: true, browserErrors, measurements };
    await testInfo.attach(`${scene.preset}-pixel-measurements.json`, { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
    await testInfo.attach(`${scene.preset}-initial.png`, { body: first, contentType: 'image/png' });
    await testInfo.attach(`${scene.preset}-after-four-seconds.png`, { body: third, contentType: 'image/png' });
    console.log('[living-cover-pixels]', JSON.stringify(evidence));

    expect(browserErrors, 'the motion and local assets must render without CSP violations or browser errors').toEqual([]);
    expect(strongest.changedFraction, 'a meaningful part of the scene effect must visibly change, beyond antialiasing').toBeGreaterThan(scene.minimumChanged);
    expect(strongest.meanChannelDifference, 'motion must alter visible scene brightness, rather than only imperceptible pixels').toBeGreaterThan(.75);
    // The illustration itself stays fixed; the effect must come from its local
    // scene overlays, not a global image pan, zoom, or source replacement.
    expect(await image.boundingBox()).toEqual(bounds);
    expect(await image.evaluate((element: HTMLImageElement) => element.currentSrc)).toBe(source);
    await expect(image).toHaveCSS('transform', 'none');
  });
}
