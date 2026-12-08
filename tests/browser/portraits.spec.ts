import { test, expect, type Locator, type Page } from '@playwright/test';

const runningCoverAnimations = (cover: Locator) => cover.evaluate(element => element
  .getAnimations({ subtree: true })
  .filter(animation => animation.playState === 'running').length);

async function effectTimes(cover: Locator) {
  return cover.locator('.scene-motion-effects').evaluate(async element => {
    const animations = element.getAnimations({ subtree: true });
    // pause()/play() are pending tasks; WebKit can expose an interim hold time
    // until ready settles even when playState already reports "paused".
    await Promise.all(animations.map(animation => animation.ready));
    return animations.map(animation => Number(animation.currentTime));
  });
}

async function trackCoverIntersections(page: Page) {
  await page.addInitScript(() => {
    const NativeObserver = window.IntersectionObserver;
    window.IntersectionObserver = class extends NativeObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super((entries, observer) => {
          callback(entries, observer);
          // Record actual browser delivery after the controller receives it.
          // Completing a scroll alone does not wait for this async callback.
          for (const entry of entries) {
            if (entry.target.matches('[data-scene-motion]')) {
              entry.target.setAttribute('data-test-cover-intersection', String(entry.intersectionRatio));
            }
          }
        }, options);
      }
    };
  });
}

async function setDocumentVisibility(page: Page, visible: boolean) {
  // Headless engines do not consistently background a page when another tab
  // opens. Deliver the real visibility contract and event deterministically.
  await page.evaluate(visible => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !visible });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visible ? 'visible' : 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, visible);
}

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

test('homepage leads with the latest published recap and two earlier entries', async ({ page, isMobile }) => {
  await page.goto('/sessions/');
  const newest = (await page.locator('.recap-card h2 a').evaluateAll(links =>
    links.map(link => ({ title: link.textContent!.trim(), href: link.getAttribute('href')! }))
  )).slice(0, 3);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(newest[0].title);
  const read = page.getByRole('link', { name: 'Read the latest recap' });
  await expect(read).toHaveAttribute('href', newest[0].href);
  const earlier = page.getByRole('region', { name: 'Earlier recaps' });
  await expect(earlier.getByRole('heading', { level: 3 })).toHaveText(newest.slice(1).map(entry => entry.title));
  for (const entry of newest.slice(1)) {
    const link = earlier.locator('a').filter({ hasText: entry.title });
    await expect(link).toHaveAttribute('href', entry.href);
  }
  const art = page.locator('.journal-art');
  await expect(art).toHaveAttribute('loading', 'eager');
  await expect(art).toHaveAttribute('alt', /\S/);
  if (isMobile) {
    const link = await read.boundingBox();
    const cover = await art.boundingBox();
    const note = await page.getByRole('region', { name: 'Where we left off' }).boundingBox();
    expect(link!.y + link!.height).toBeLessThanOrEqual(cover!.y);
    expect(cover!.y + cover!.height).toBeLessThanOrEqual(note!.y + 1);
  }
  await page.getByRole('button', { name: 'Ask the chronicle', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Search the chronicle' })).toBeVisible();
  await page.keyboard.press('Escape');
  await read.click();
  await expect(page).toHaveURL(newest[0].href);
});

test('phone cast is compact, expands with the keyboard, and remains complete when printed', async ({ page, isMobile }) => {
  await page.goto('/sessions/session-9/');
  const toggle = page.locator('.dramatis-toggle');
  const cast = page.locator('.dramatis-list');
  if (isMobile) {
    await expect(cast).toBeHidden();
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(cast).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(cast).toBeHidden();
    await page.emulateMedia({ media: 'print' });
    await expect(cast).toBeVisible();
    await expect(toggle).toBeHidden();
  } else {
    await expect(cast).toBeVisible();
    await expect(page.locator('.dramatis-toggle')).toBeHidden();
  }
});

test('the complete recap cast remains available without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('https://**', route => route.abort());
  await page.goto(new URL('/sessions/session-9/', baseURL!).href);
  await expect(page.locator('.dramatis-list')).toBeVisible();
  await expect(page.locator('.dramatis-list a')).toHaveCount(14);
  await expect(page.locator('.dramatis-toggle')).toBeHidden();
  const cover = page.locator('.session-cover img');
  await expect.poll(() => cover.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  await expect(cover).toHaveAttribute('alt', /\S/);
  expect(await cover.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/session-covers/');
  const living = page.locator('.living-session-cover');
  await expect(living).toHaveAttribute('data-motion-state', 'static');
  await expect(living.locator('.scene-motion-effects')).toBeHidden();
  await expect(living.locator('button, input, canvas, video')).toHaveCount(0);
  await expect(page.locator('[data-scene-motion-preference]')).toBeHidden();
  await expect(cover).toHaveCSS('transform', 'none');
  expect(await runningCoverAnimations(living)).toBe(0);
  await context.close();
});

test('homepage and roster load small portraits with reserved crop dimensions', async ({ page }) => {
  for (const [route, selector] of [['/', '.party-portrait'], ['/characters/', '.portrait > img']]) {
    await page.goto(route);
    const img = page.locator(selector).first();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    expect(await img.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/portraits/');
    await expect(img).toHaveCSS('object-position', '50% 0%');
    const box = await img.boundingBox();
    expect(box!.width / box!.height).toBeCloseTo(3 / 4, 1);
    await expect(img).toHaveAttribute('loading', 'lazy');
  }
});

test('recap avatars and entity previews load their responsive candidates', async ({ page }) => {
  await page.goto('/sessions/session-9/');
  const avatar = page.locator('img.dp-avatar').first();
  await expect.poll(() => avatar.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  expect(await avatar.evaluate((node: HTMLImageElement) => node.currentSrc)).toMatch(/\/portraits\/.*-(64|128)\.webp$/);
  const link = page.locator('.entity-link').filter({ hasText: 'Dax' }).first();
  await link.focus();
  const portrait = page.locator('.pop-portrait');
  await expect(portrait).toBeVisible();
  await expect.poll(() => portrait.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  expect(await portrait.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/portraits/');
});

test('profile artwork keeps its original source', async ({ page }) => {
  await page.goto('/characters/dax/');
  await expect(page.locator('.character-card.page .portrait')).toHaveCSS('background-image', /\/images\/characters\/dax.webp/);
  await page.goto('/npcs/adabra-gwynn/');
  await expect(page.locator('.npc-portrait-card img')).toHaveAttribute('src', '/images/npcs/adabra-gwynn.webp');
});

test('recap covers load promptly with descriptions, captions and reserved space', async ({ page }) => {
  for (const route of ['/sessions/session-0/', '/sessions/session-7/', '/sessions/session-9/']) {
    await page.goto(route);
    const cover = page.locator('.session-cover img');
    await expect.poll(() => cover.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    await expect(cover).toHaveAttribute('alt', /\S/);
    await expect(cover).toHaveAttribute('loading', 'eager');
    await expect(cover).toHaveAttribute('fetchpriority', 'high');
    await expect(cover).toHaveAttribute('width', /^\d+$/);
    await expect(cover).toHaveAttribute('height', /^\d+$/);
    await expect(cover).toHaveAttribute('sizes', /\S/);
    expect(await cover.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/session-covers/');
    await expect(page.locator('.session-cover figcaption')).toContainText(/\S/);
    const box = await cover.boundingBox();
    expect(box!.width / box!.height).toBeCloseTo(16 / 9, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('recap card artwork stays decorative, loads responsive images and opens its recap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/sessions/');
  await expect(page.locator('.living-session-cover, .scene-motion-effects, video')).toHaveCount(0);
  const cards = page.locator('.recap-card');
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(page.locator('.recap-card-cover img')).toHaveCount(await cards.count());
  for (const img of await page.locator('.recap-card-cover img').all()) {
    await expect(img).toHaveAttribute('alt', '');
    await expect(img).toHaveAttribute('loading', 'lazy');
    await expect(img).toHaveAttribute('width', /^\d+$/);
    await expect(img).toHaveAttribute('height', /^\d+$/);
  }
  const card = cards.first();
  const link = card.locator('h2 a');
  const destination = await link.getAttribute('href');
  await expect(link).toHaveAccessibleName(await link.innerText());
  const img = card.locator('.recap-card-cover img');
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  expect(await img.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/session-covers/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const box = await img.boundingBox();
  // The title link's stretched hit area also makes the artwork clickable,
  // while retaining a single, plainly named keyboard link per card.
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page).toHaveURL(new RegExp(`${destination}$`));
});

test('every recap keeps its base image still and puts scene controls only in the footer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (let number = 0; number <= 9; number++) {
    await page.goto(`/sessions/session-${number}/`);
    const cover = page.locator('.living-session-cover[data-scene-motion]');
    await expect(cover).toHaveCount(1);
    const image = cover.locator(':scope > img');
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(image).toHaveAttribute('alt', /\S/);
    await expect(image).toHaveCSS('transform', 'none');
    expect(await image.evaluate(element => element.getAnimations().length)).toBe(0);
    await expect(cover.locator('svg.scene-motion-effects')).toHaveAttribute('aria-hidden', 'true');
    await expect(cover.locator('.scene-motion-effects')).toHaveCSS('pointer-events', 'none');
    await expect(cover.locator('button, input, canvas, video')).toHaveCount(0);
    await expect(page.locator('.site-footer').getByRole('checkbox', { name: 'Animate scene details' })).toHaveCount(1);
  }
  await page.goto('/');
  await expect(page.locator('.living-session-cover')).toHaveCount(0);
});

test('footer scene preference supports keyboard, navigation persistence and live cross-tab changes', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/sessions/session-7/');
  const cover = page.locator('.living-session-cover');
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  const checkbox = page.getByRole('checkbox', { name: 'Animate scene details' });
  await expect(checkbox).toBeChecked();
  await expect(checkbox).toHaveAccessibleDescription('');
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).not.toBeChecked();
  await expect(checkbox).toBeFocused();
  await expect(checkbox).toHaveCSS('outline-style', 'solid');
  expect((await page.locator('.scene-motion-label').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await expect(cover.locator('.scene-motion-effects')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('icespire-scene-motion'))).toBe('paused');

  await page.goto('/sessions/session-8/');
  await expect(checkbox).not.toBeChecked();
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  const other = await context.newPage();
  try {
    await other.emulateMedia({ reducedMotion: 'no-preference' });
    await other.goto('/');
    const otherCheckbox = other.getByRole('checkbox', { name: 'Animate scene details' });
    await expect(otherCheckbox).not.toBeChecked();
    await checkbox.check();
    await expect(otherCheckbox).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem('icespire-scene-motion'))).toBeNull();
    await otherCheckbox.uncheck();
    await expect(checkbox).not.toBeChecked();
    await expect(cover).toHaveAttribute('data-motion-state', 'static');
  } finally { await other.close(); }
});

test('device reduced motion always wins and does not erase an explicit saved pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/sessions/session-7/');
  const cover = page.locator('.living-session-cover');
  const checkbox = page.getByRole('checkbox', { name: 'Animate scene details' });
  await expect(checkbox).not.toBeChecked();
  await expect(checkbox).toBeDisabled();
  await expect(page.locator('[data-scene-motion-description]')).toBeVisible();
  await expect(checkbox).toHaveAccessibleDescription('Off to match your device setting.');
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await expect(cover.locator('.scene-motion-effects')).toBeHidden();
  await expect(cover.locator(':scope > img')).toHaveCSS('transform', 'none');
  expect(await runningCoverAnimations(cover)).toBe(0);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(checkbox).toBeEnabled();
  await expect(checkbox).toBeChecked();
  await expect(checkbox).toHaveAccessibleDescription('');
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await checkbox.uncheck();
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(checkbox).toBeDisabled();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(checkbox).toBeEnabled();
  await expect(checkbox).not.toBeChecked();
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await checkbox.check();
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
});

test('blocked preference storage still permits a page-local scene pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } }));
  await page.goto('/sessions/session-7/');
  const cover = page.locator('.living-session-cover');
  const checkbox = page.getByRole('checkbox', { name: 'Animate scene details' });
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await checkbox.uncheck();
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await expect(cover.locator('.scene-motion-effects')).toBeHidden();
  await checkbox.check();
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
});

test('native source-light timelines follow visibility and footer preferences without restarting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/sessions/session-8/');
  const cover = page.locator('.living-session-cover');
  const svg = cover.locator('svg.scene-motion-effects');
  const image = cover.locator(':scope > img');
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await expect(cover.locator('feComponentTransfer animate[data-scene-native]')).toHaveCount(6);
  expect(await runningCoverAnimations(cover)).toBe(0);
  await svg.evaluate((element: SVGSVGElement) => element.setCurrentTime(1.2));
  await setDocumentVisibility(page, false);
  await expect(cover).toHaveAttribute('data-motion-state', 'paused');
  await expect.poll(() => svg.evaluate((element: SVGSVGElement) => element.animationsPaused())).toBe(true);
  const pausedTime = await svg.evaluate((element: SVGSVGElement) => element.getCurrentTime());
  await page.waitForTimeout(120);
  expect(await svg.evaluate((element: SVGSVGElement) => element.getCurrentTime())).toBe(pausedTime);
  await setDocumentVisibility(page, true);
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await expect.poll(() => svg.evaluate((element: SVGSVGElement) => element.getCurrentTime())).toBeGreaterThan(pausedTime);
  const checkbox = page.getByRole('checkbox', { name: 'Animate scene details' });
  await checkbox.uncheck();
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await expect.poll(() => svg.evaluate((element: SVGSVGElement) => element.animationsPaused())).toBe(true);
  const savedTime = await svg.evaluate((element: SVGSVGElement) => element.getCurrentTime());
  await checkbox.check();
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await expect.poll(() => svg.evaluate((element: SVGSVGElement) => element.getCurrentTime())).toBeGreaterThan(savedTime);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  await expect.poll(() => svg.evaluate((element: SVGSVGElement) => element.animationsPaused())).toBe(true);
  await expect(image).toHaveCSS('transform', 'none');
  await expect(image).toHaveCSS('filter', 'none');
});

test('local scene loops preserve elapsed time while offscreen or hidden without moving the painting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/sessions/session-7/');
  const cover = page.locator('.living-session-cover[data-scene-motion="dust"]');
  const image = cover.locator(':scope > img');
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await expect.poll(() => runningCoverAnimations(cover)).toBeGreaterThan(0);
  await expect(image).toHaveCSS('transform', 'none');
  expect(await image.evaluate(element => element.getAnimations().length)).toBe(0);
  await setDocumentVisibility(page, false);
  await expect(cover).toHaveAttribute('data-motion-state', 'paused');
  const hidden = await effectTimes(cover);
  expect(hidden.length).toBeGreaterThan(0);
  expect(await runningCoverAnimations(cover)).toBe(0);
  await page.waitForTimeout(120);
  expect(await effectTimes(cover)).toEqual(hidden);
  await setDocumentVisibility(page, true);
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  const resumed = await effectTimes(cover);
  for (const [index, time] of resumed.entries()) expect(time).toBeGreaterThanOrEqual(hidden[index]);
  await page.locator('.session-pager').scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'paused');
  const offscreen = await effectTimes(cover);
  await page.waitForTimeout(120);
  expect(await effectTimes(cover)).toEqual(offscreen);
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  const returned = await effectTimes(cover);
  for (const [index, time] of returned.entries()) expect(time).toBeGreaterThanOrEqual(offscreen[index]);
  await expect(image).toHaveCSS('transform', 'none');
  expect(await image.evaluate(element => element.getAnimations().length)).toBe(0);
});

test('scene details wait for real image decoding and observed viewport entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await trackCoverIntersections(page);
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (!this.matches('.living-session-cover > img')) return decode.call(this);
      this.setAttribute('data-test-decoded', 'false');
      return new Promise<void>((resolve, reject) => {
        this.addEventListener('test-scene-decode', () => {
          decode.call(this).then(() => {
            resolve();
            // The controller's await reaction runs before this marker, so the
            // subsequent no-animation assertion cannot precede real decoding.
            queueMicrotask(() => this.setAttribute('data-test-decoded', 'true'));
          }, reject);
        }, { once: true });
      });
    };
  });
  await page.goto('/sessions/session-7/');
  const cover = page.locator('.living-session-cover');
  const image = cover.locator(':scope > img');
  await cover.scrollIntoViewIfNeeded();
  await expect.poll(async () => Number(await cover.getAttribute('data-test-cover-intersection'))).toBeGreaterThanOrEqual(.15);
  await expect(image).toHaveAttribute('data-test-decoded', 'false');
  await expect(cover).toHaveAttribute('data-motion-state', 'static');
  expect(await runningCoverAnimations(cover)).toBe(0);
  await page.locator('.session-pager').scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-test-cover-intersection', '0');
  await image.evaluate(element => element.dispatchEvent(new Event('test-scene-decode')));
  await expect(image).toHaveAttribute('data-test-decoded', 'true');
  await expect(cover).toHaveAttribute('data-motion-state', 'paused');
  expect(await cover.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-motion-state', 'playing');
  await expect.poll(() => runningCoverAnimations(cover)).toBeGreaterThan(0);
});

for (const missing of ['IntersectionObserver', 'animate', 'decode'] as const) {
  test(`the original scene stays still without ${missing}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(missing => {
      if (missing === 'IntersectionObserver') Object.defineProperty(window, missing, { configurable: true, value: undefined });
      else Object.defineProperty(missing === 'decode' ? HTMLImageElement.prototype : Element.prototype, missing, { configurable: true, value: undefined });
    }, missing);
    await page.goto('/sessions/session-7/');
    const cover = page.locator('.living-session-cover');
    const image = cover.locator(':scope > img');
    await cover.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(cover).toHaveAttribute('data-motion-state', 'static');
    await expect(cover.locator('.scene-motion-effects')).toBeHidden();
    await expect(image).toHaveCSS('transform', 'none');
    expect(await runningCoverAnimations(cover)).toBe(0);
    await expect(cover.locator('button, input, canvas, video')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('tablet recap artwork fills the full card height beside longer summaries', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto('/sessions/');
  await page.evaluate(() => document.fonts.ready);
  for (const card of await page.locator('.recap-card.has-cover').all()) {
    const row = await card.boundingBox();
    const cover = await card.locator('.recap-card-cover').boundingBox();
    const image = await card.locator('.recap-card-cover img').boundingBox();
    const body = await card.locator('.recap-card-body').boundingBox();
    expect(cover!.x + cover!.width).toBeLessThanOrEqual(body!.x + 1);
    expect(cover!.height).toBeGreaterThanOrEqual(row!.height - 3);
    expect(image!.height).toBeCloseTo(cover!.height, 0);
    expect(image!.width).toBeCloseTo(cover!.width, 0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(700);
});

test('the hatch comic keeps ordered responsive panels and native source links at 320px without JavaScript', async ({ browser, baseURL }) => {
  const sceneIds = [
    'scene-s1677dc719e', 'scene-seeb00737c2', 'scene-s19f716e801', 'scene-s655721627f',
    'scene-sfd3c8ac0f3', 'scene-s2afd62fe4b', 'scene-s2aa70599ef', 'scene-s86eb54229a',
    'scene-s52e62f9e6b', 'scene-s8d4edca676', 'scene-sfe24fe67e9', 'scene-s689dc0dbb5',
    'scene-sb893d2e8ff', 'scene-s4fb47213c9',
  ];
  for (const javaScriptEnabled of [true, false]) {
    const context = await browser.newContext({ javaScriptEnabled, viewport: { width: 320, height: 800 } });
    try {
      const page = await context.newPage();
      await page.route('https://**', route => route.abort());
      await page.goto(new URL('/sessions/session-8/', baseURL!).href);
      const comic = page.locator('[data-recap-comic]');
      await expect(comic).toHaveCount(1);
      await expect(comic.locator('figure')).toHaveCount(3);
      await expect(comic.locator('button, canvas, video')).toHaveCount(0);
      for (const [index, name] of ['closed', 'catch', 'open'].entries()) {
        const panel = comic.locator('figure').nth(index);
        const image = panel.locator('img');
        await expect(image).toHaveAttribute('alt', /\S/);
        await expect(image).toHaveAttribute('width', '960');
        await expect(image).toHaveAttribute('height', '720');
        await expect(image).toHaveAttribute('loading', 'lazy');
        const folder = '/images/comics/session-8-hatch/';
        await expect(image).toHaveAttribute('srcset', /\S/);
        const candidates = (await image.getAttribute('srcset'))!.split(',').map(candidate => candidate.trim().replace(/\s+/g, ' '));
        expect(candidates).toEqual([`${folder}${name}-480.webp 480w`, `${folder}${name}-960.webp 960w`]);
        await expect(image).toHaveAttribute('sizes', /\S/);
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
        expect(await image.evaluate((node: HTMLImageElement) => node.currentSrc)).toMatch(new RegExp(`${name}-(480|960)\\.webp$`));
        await expect(panel.locator('figcaption')).toContainText(/\S/);
        const full = panel.locator(`a[href="${folder}${name}.webp"]`);
        await expect(full).toHaveCount(1);
        const response = await page.request.get(new URL((await full.getAttribute('href'))!, baseURL!).href);
        expect(response.ok()).toBe(true);
        expect(response.headers()['content-type']).toContain('image/webp');
      }
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      for (const id of sceneIds) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
      for (const id of ['scene-sb893d2e8ff', 'scene-s4fb47213c9']) {
        const sources = comic.locator(`a[href$="#${id}"]`);
        expect(await sources.count()).toBeGreaterThan(0);
        await sources.first().click();
        await expect(page).toHaveURL(new RegExp(`#${id}$`));
      }
      if (!javaScriptEnabled) {
        await comic.locator('a[href="/images/comics/session-8-hatch/closed.webp"]').click();
        await expect(page).toHaveURL(/\/images\/comics\/session-8-hatch\/closed\.webp$/);
      }
    } finally { await context.close(); }
  }
});

test('illustrated lore has responsive static artwork, full images and cited recap scenes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [route, count] of [['/lore/magic-item-haul/', 2], ['/lore/abbathor-ledger/', 1]] as const) {
    await page.goto(route);
    const gallery = page.locator('.lore-illustration-gallery');
    await expect(gallery.locator('.lore-illustration')).toHaveCount(count);
    await expect(gallery.locator('video, canvas, .living-session-cover, button')).toHaveCount(0);
    for (const figure of await gallery.locator('.lore-illustration').all()) {
      const image = figure.locator('.lore-illustration-image');
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
      await expect(image).toHaveAttribute('alt', /\S/);
      await expect(image).toHaveAttribute('width', /^\d+$/);
      await expect(image).toHaveAttribute('height', /^\d+$/);
      await expect(image).toHaveAttribute('sizes', /\S/);
      expect(await image.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/lore-illustrations/');
      await expect(figure.locator('figcaption')).toContainText(/\S/);
      const full = figure.locator('.lore-illustration-full');
      await expect(full).toHaveAccessibleName(/^View full illustration: \S/);
      const original = await page.request.get((await full.getAttribute('href'))!);
      expect(original.ok()).toBe(true);
      expect(original.headers()['content-type']).toContain('image/webp');
      await expect(figure.locator('.lore-illustration-source')).toHaveAttribute('href', /\/sessions\/session-\d+\/#scene-/);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const source = gallery.locator('.lore-illustration-source').first();
    const href = (await source.getAttribute('href'))!;
    await source.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator(`[id="${new URL(href, page.url()).hash.slice(1)}"]`)).toHaveCount(1);
  }
});

test('illustrated lore remains usable without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.route('https://**', route => route.abort());
    await page.goto('http://127.0.0.1:4322/lore/magic-item-haul/');
    const gallery = page.locator('.lore-illustration-gallery');
    await expect(gallery).toBeVisible();
    await expect(gallery.locator('.lore-illustration')).toHaveCount(2);
    for (const image of await gallery.locator('.lore-illustration-image').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    }
    const source = gallery.locator('.lore-illustration-source').first();
    const href = (await source.getAttribute('href'))!;
    await source.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  } finally { await context.close(); }
});

test('character moments follow profile prose with landscape art and native source links on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const character of ['sage', 'thom']) {
    await page.goto(`/characters/${character}/`);
    const moments = page.locator('.character-moments');
    const gallery = moments.locator('.lore-illustration-gallery');
    await expect(gallery.locator('.lore-illustration')).toHaveCount(1);
    await expect(gallery.locator('video, canvas, .living-session-cover, button')).toHaveCount(0);
    expect(await page.locator('.prose').first().evaluate(element => Boolean(element.compareDocumentPosition(document.querySelector('.character-moments')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    expect(await moments.evaluate(element => Boolean(element.compareDocumentPosition(document.querySelector('.recap-mentions')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect(page.locator('.character-card.page .portrait')).toHaveCSS('background-image', new RegExp(`/images/characters/${character}\\.webp`));
    const image = gallery.locator('.lore-illustration-image');
    await expect(image).toHaveAttribute('loading', 'lazy');
    await expect(image).toHaveAttribute('alt', /\S/);
    await expect(image).toHaveAttribute('width', /^\d+$/);
    await expect(image).toHaveAttribute('height', /^\d+$/);
    await expect(image).toHaveAttribute('sizes', /\S/);
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    expect(await image.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/lore-illustrations/');
    const bounds = await image.boundingBox();
    expect(bounds!.width / bounds!.height).toBeCloseTo(16 / 9, 1);
    await expect(gallery.locator('.lore-illustration-caption')).toContainText(/\S/);
    await expect(gallery.locator('.lore-illustration-credit')).toContainText(/\S/);
    const full = gallery.locator('.lore-illustration-full');
    await expect(full).toHaveAccessibleName(/^View full illustration: \S/);
    const original = await page.request.get((await full.getAttribute('href'))!);
    expect(original.ok()).toBe(true);
    expect(original.headers()['content-type']).toContain('image/webp');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const source = gallery.locator('.lore-illustration-source');
    const href = (await source.getAttribute('href'))!;
    expect(href).toMatch(/^\/sessions\/session-7\/#scene-/);
    await source.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator(`[id="${new URL(href, page.url()).hash.slice(1)}"]`)).toHaveCount(1);
  }
});

test('character moment illustrations and citations work without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  try {
    const page = await context.newPage();
    await page.route('https://**', route => route.abort());
    for (const character of ['sage', 'thom']) {
      await page.goto(`http://127.0.0.1:4322/characters/${character}/`);
      const gallery = page.locator('.character-moments .lore-illustration-gallery');
      const image = gallery.locator('.lore-illustration-image');
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      const source = gallery.locator('.lore-illustration-source');
      const href = (await source.getAttribute('href'))!;
      await source.click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
    }
  } finally { await context.close(); }
});
