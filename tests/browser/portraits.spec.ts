import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

test('homepage leads with the latest published recap and lists every earlier entry', async ({ page, isMobile }) => {
  await page.goto('/sessions/');
  const newest = (await page.locator('.recap-card h2 a').evaluateAll(links =>
    links.map(link => ({ title: link.textContent!.trim(), href: link.getAttribute('href')! }))
  ));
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
  const art = page.locator('.journal-art').first();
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

test('homepage paintings keep their full proportions and fill the earlier recap cards', async ({ page }) => {
  await page.goto('/');
  const paintings = page.locator('.journal-art, .journal-entry img');
  await expect(paintings.first()).toBeVisible();
  for (const painting of await paintings.all()) {
    await painting.scrollIntoViewIfNeeded();
    const { displayedHeight, scaledHeight } = await painting.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const box = img.getBoundingClientRect();
      return { displayedHeight: box.height, scaledHeight: box.width * img.naturalHeight / img.naturalWidth };
    });
    expect(Math.abs(displayedHeight - scaledHeight)).toBeLessThan(1);
    await expect(painting).toHaveAttribute('alt', /\S/);
  }
  for (const card of await page.locator('.journal-entry').filter({ has: page.locator('img') }).all()) {
    const image = (await card.locator('img').boundingBox())!;
    const title = (await card.getByRole('heading').boundingBox())!;
    expect(image.width).toBeCloseTo((await card.boundingBox())!.width, 0);
    expect(image.y + image.height).toBeLessThanOrEqual(title.y);
  }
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
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('https://**', route => route.abort());
  await page.goto('/sessions/session-9/');
  await expect(page.locator('.dramatis-list')).toBeVisible();
  await expect(page.locator('.dramatis-list a')).toHaveCount(14);
  await expect(page.locator('.dramatis-toggle')).toBeHidden();
  const cover = page.locator('.session-cover img');
  await expect.poll(() => cover.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  await expect(cover).toHaveAttribute('alt', /\S/);
  expect(await cover.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/session-covers/');
  await expect(page.locator('.session-cover svg, .session-cover button, .session-cover input, .session-cover canvas, .session-cover video')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Animate scene details' })).toHaveCount(0);
  await expect(cover).toHaveCSS('transform', 'none');
  await expect(cover).toHaveCSS('filter', 'none');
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

test('all illustrated recaps have responsive still covers with descriptions, captions and reserved space', async ({ page }) => {
  await page.goto('/sessions/');
  const routes = await page.locator('.recap-card h2 a').evaluateAll(links => links.map(link => link.getAttribute('href')!));
  const illustratedRoutes = Array.from({ length: 11 }, (_, number) => `/sessions/session-${number}/`);
  expect(routes).toEqual(expect.arrayContaining(illustratedRoutes));
  for (const route of illustratedRoutes) {
    await page.goto(route);
    const cover = page.locator('.session-cover img');
    await expect.poll(() => cover.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    await expect(cover).toHaveAttribute('alt', /\S/);
    await expect(cover).toHaveAttribute('loading', 'eager');
    await expect(cover).toHaveAttribute('fetchpriority', 'high');
    await expect(cover).toHaveAttribute('width', /^\d+$/);
    await expect(cover).toHaveAttribute('height', /^\d+$/);
    await expect(cover).toHaveAttribute('sizes', /\S/);
    await expect(cover).toHaveAttribute('srcset', /\/session-covers\/[^ ]+ \d+w/);
    expect(await cover.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain('/session-covers/');
    await expect(page.locator('.session-cover figcaption')).toContainText(/\S/);
    await expect(page.locator('.session-cover-credit')).toContainText(/\S/);
    await expect(page.locator('.session-cover svg, .session-cover button, .session-cover input, .session-cover canvas, .session-cover video')).toHaveCount(0);
    await expect(page.locator('[data-scene-motion], [data-scene-motion-preference]')).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Animate scene details' })).toHaveCount(0);
    await expect(cover).toHaveCSS('transform', 'none');
    await expect(cover).toHaveCSS('filter', 'none');
    expect(await cover.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    const box = await cover.boundingBox();
    expect(box!.width / box!.height).toBeCloseTo(16 / 9, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('the same still artwork remains available when the device motion preference changes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/sessions/session-10/');
  const cover = page.locator('.session-cover img');
  await expect.poll(() => cover.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  const source = await cover.evaluate((node: HTMLImageElement) => node.currentSrc);
  const dimensions = await cover.evaluate(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(cover).toBeVisible();
  expect(await cover.evaluate((node: HTMLImageElement) => node.currentSrc)).toBe(source);
  expect(await cover.evaluate(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }))).toEqual(dimensions);
  await expect(cover).toHaveCSS('transform', 'none');
  await expect(cover).toHaveCSS('filter', 'none');
  expect(await cover.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(page.locator('.session-cover svg, [data-scene-motion-preference]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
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

test('recap comics keep ordered responsive panels and native source links at 320px without JavaScript', async ({ browser, baseURL }) => {
  const sceneIds = [
    'scene-s1677dc719e', 'scene-seeb00737c2', 'scene-s19f716e801', 'scene-s655721627f',
    'scene-sfd3c8ac0f3', 'scene-s2afd62fe4b', 'scene-s2aa70599ef', 'scene-s86eb54229a',
    'scene-s52e62f9e6b', 'scene-s8d4edca676', 'scene-sfe24fe67e9', 'scene-s689dc0dbb5',
    'scene-sb893d2e8ff', 'scene-s4fb47213c9',
  ];
  const strips = [
    { selector: '[aria-labelledby="recap-comic-title"]', titleId: 'recap-comic-title', folder: '/images/comics/session-8-hatch/', panels: ['closed', 'catch', 'open'], sources: ['scene-sb893d2e8ff', 'scene-s4fb47213c9'] },
    { selector: '#recap-comic-window', titleId: 'recap-comic-window-title', folder: '/images/comics/session-8-window/', panels: ['seated', 'straining', 'retreat'], sources: ['scene-s8d4edca676'] },
  ];
  for (const javaScriptEnabled of [true, false]) {
    const context = await browser.newContext({ baseURL, javaScriptEnabled, viewport: { width: 320, height: 800 } });
    try {
      const page = await context.newPage();
      await page.route('https://**', route => route.abort());
      await page.goto('/sessions/session-8/');
      await expect(page.locator('[data-recap-comic]')).toHaveCount(2);
      for (const { selector, titleId, folder, panels, sources } of strips) {
        const comic = page.locator(selector);
        await expect(comic).toHaveCount(1);
        await expect(comic).toHaveAttribute('aria-labelledby', titleId);
        await expect(page.locator(`[id="${titleId}"]`)).toHaveCount(1);
        await expect(comic.locator('figure')).toHaveCount(3);
        await expect(comic.locator('button, canvas, video')).toHaveCount(0);
        for (const [index, name] of panels.entries()) {
          const panel = comic.locator('figure').nth(index);
          const image = panel.locator('img');
          await expect(image).toHaveAttribute('alt', /\S/);
          await expect(image).toHaveAttribute('width', '960');
          await expect(image).toHaveAttribute('height', '720');
          await expect(image).toHaveAttribute('loading', 'lazy');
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
          const response = await page.request.get((await full.getAttribute('href'))!);
          expect(response.ok()).toBe(true);
          expect(response.headers()['content-type']).toContain('image/webp');
        }
        for (const id of sources) {
          const links = comic.locator(`a[href$="#${id}"]`);
          expect(await links.count()).toBeGreaterThan(0);
          await links.first().click();
          await expect(page).toHaveURL(new RegExp(`#${id}$`));
        }
        if (!javaScriptEnabled) {
          const master = `${folder}${panels[0]}.webp`;
          await comic.locator(`a[href="${master}"]`).click();
          await expect(page).toHaveURL(master);
          await page.goBack();
          await expect(page.locator('[data-recap-comic]')).toHaveCount(2);
        }
      }
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      for (const id of sceneIds) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    } finally { await context.close(); }
  }
});

test('illustrated lore has responsive static artwork, full images and cited recap scenes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [route, count, sourceSession] of [
    ['/lore/magic-item-haul/', 3, undefined], ['/lore/abbathor-ledger/', 1, undefined],
    ['/lore/umbrage-hill/', 1, 7], ['/lore/temple-of-abbathor/', 1, 5],
    ['/lore/phandalin/', 1, 1], ['/lore/final-offering-note/', 1, 7],
  ] as const) {
    await page.goto(route);
    const gallery = page.locator('.lore-illustration-gallery');
    await expect(gallery.locator('.lore-illustration')).toHaveCount(count);
    if (sourceSession !== undefined) await expect(gallery).toHaveAttribute('aria-label',
      route === '/lore/final-offering-note/' ? 'Artifact illustration' : 'Illustrated place');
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
      if (sourceSession !== undefined) await expect(figure.locator('.lore-illustration-source')).toHaveAttribute('href', new RegExp(`^/sessions/session-${sourceSession}/#scene-`));
      if (route === '/lore/phandalin/') await expect(figure.locator('.lore-illustration-source')).toHaveAttribute('href', '/sessions/session-1/#scene-sbb71839c09');
      if (route === '/lore/final-offering-note/') await expect(figure.locator('.lore-illustration-source')).toHaveAttribute('href', '/sessions/session-7/#scene-s5100d73fb7');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const source = gallery.locator('.lore-illustration-source').first();
    const href = (await source.getAttribute('href'))!;
    await source.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator(`[id="${new URL(href, page.url()).hash.slice(1)}"]`)).toHaveCount(1);
  }
});

test('illustrated lore remains usable without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.route('https://**', route => route.abort());
    for (const [route, count, sourceSession] of [
      ['/lore/magic-item-haul/', 3, undefined], ['/lore/umbrage-hill/', 1, 7], ['/lore/temple-of-abbathor/', 1, 5],
      ['/lore/phandalin/', 1, 1], ['/lore/final-offering-note/', 1, 7],
    ] as const) {
      await page.goto(route);
      const gallery = page.locator('.lore-illustration-gallery');
      await expect(gallery).toBeVisible();
      await expect(gallery.locator('.lore-illustration')).toHaveCount(count);
      if (sourceSession !== undefined) await expect(gallery).toHaveAttribute('aria-label',
        route === '/lore/final-offering-note/' ? 'Artifact illustration' : 'Illustrated place');
      for (const image of await gallery.locator('.lore-illustration-image').all()) {
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
      }
      const source = gallery.locator('.lore-illustration-source').first();
      const href = (await source.getAttribute('href'))!;
      if (sourceSession !== undefined) expect(href).toMatch(new RegExp(`^/sessions/session-${sourceSession}/#scene-`));
      if (route === '/lore/phandalin/') expect(href).toBe('/sessions/session-1/#scene-sbb71839c09');
      if (route === '/lore/final-offering-note/') expect(href).toBe('/sessions/session-7/#scene-s5100d73fb7');
      await source.click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(page.locator(`[id="${new URL(href, page.url()).hash.slice(1)}"]`)).toHaveCount(1);
    }
  } finally { await context.close(); }
});

test('character moments follow profile prose with landscape art and native source links on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [character, sourceSession] of [['sage', 7], ['thom', 7], ['rut', 9], ['dax', 7], ['hamish', 8], ['bean-hootwhistle', 7], ['barnaby', 6]] as const) {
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
    expect(href).toMatch(new RegExp(`^/sessions/session-${sourceSession}/#scene-`));
    await source.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator(`[id="${new URL(href, page.url()).hash.slice(1)}"]`)).toHaveCount(1);
  }
});

test('character moment illustrations and citations work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  try {
    const page = await context.newPage();
    await page.route('https://**', route => route.abort());
    for (const [character, sourceSession] of [['sage', 7], ['thom', 7], ['rut', 9], ['dax', 7], ['hamish', 8], ['bean-hootwhistle', 7], ['barnaby', 6]] as const) {
      await page.goto(`/characters/${character}/`);
      const gallery = page.locator('.character-moments .lore-illustration-gallery');
      const image = gallery.locator('.lore-illustration-image');
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      const source = gallery.locator('.lore-illustration-source');
      const href = (await source.getAttribute('href'))!;
      expect(href).toMatch(new RegExp(`^/sessions/session-${sourceSession}/#scene-`));
      await source.click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
    }
  } finally { await context.close(); }
});

const partyProfiles = ['barnaby', 'bean-hootwhistle', 'dax', 'hamish', 'rut', 'sage', 'thom'];

test('the party panorama preserves its full composition and every individual portrait', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/characters/');
  const figure = page.locator('.party-panorama');
  await expect(figure).toHaveCount(1);
  const image = figure.locator('.party-panorama-image');
  await expect(image).toHaveAttribute('alt', /camp/i);
  await expect(image).toHaveAttribute('loading', 'eager');
  await expect(image).toHaveAttribute('decoding', 'async');
  await expect(image).toHaveAttribute('width', /^\d+$/);
  await expect(image).toHaveAttribute('height', /^\d+$/);
  await expect(image).toHaveAttribute('srcset', /\/_astro\/\S+ \d+w/);
  await expect(image).toHaveAttribute('sizes', /\S/);
  const dimensions = await image.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    const box = element.getBoundingClientRect();
    return { width: box.width, height: box.height, ratio: element.naturalWidth / element.naturalHeight, source: element.currentSrc };
  });
  expect(dimensions.source).toContain('/_astro/');
  expect(Math.abs(dimensions.height - dimensions.width / dimensions.ratio)).toBeLessThan(1);
  const full = figure.locator('.party-panorama-full');
  await expect(full).toHaveAccessibleName(/^View full illustration:/);
  await expect(full).toHaveAttribute('href', /^\/_astro\/.+\.webp$/);
  const frame = (await full.boundingBox())!;
  expect(frame.width).toBeGreaterThanOrEqual(dimensions.width);
  expect(frame.height).toBeGreaterThanOrEqual(dimensions.height);
  const caption = figure.locator('.party-panorama-caption');
  await expect(caption).toBeVisible();
  await expect(caption).toContainText(/Campaign ensemble illustration/i);
  await expect(caption).toContainText(/seven|7/i);
  await expect(caption).toContainText(/Phantom|panther/i);
  await expect(figure.locator('.party-panorama-credit')).toBeVisible();
  await expect(figure.locator('.party-panorama-credit')).toContainText(/AI-generated/i);
  await expect(figure.locator('button, canvas, video')).toHaveCount(0);
  await expect(full.locator('svg')).toHaveCount(0);
  await expect(figure.locator('svg:not(.camp-portrait-link svg)')).toHaveCount(0);
  expect(await figure.evaluate(element => Boolean(element.compareDocumentPosition(document.querySelector('.roster-grid')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  for (const id of partyProfiles) {
    const card = page.locator('.roster-grid .character-card').filter({ has: page.locator(`h2 a[href="/characters/${id}/"]`) });
    await expect(card).toHaveCount(1);
    const portrait = card.locator('.portrait > img');
    await expect(portrait).toHaveAttribute('alt', /^Portrait of \S/);
    await portrait.scrollIntoViewIfNeeded();
    await expect.poll(() => portrait.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    expect(await portrait.evaluate((element: HTMLImageElement) => element.currentSrc)).toContain('/portraits/');
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('the party panorama and original profile links work without JavaScript at 320px', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  try {
    const page = await context.newPage();
    await page.route('https://**', route => route.abort());
    const roster = '/characters/';
    await page.goto(roster);
    const image = page.locator('.party-panorama-image');
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(page.locator('.party-panorama figcaption')).toBeVisible();
    const dimensions = await image.evaluate((element: HTMLImageElement) => {
      const box = element.getBoundingClientRect();
      return { width: box.width, height: box.height, ratio: element.naturalWidth / element.naturalHeight };
    });
    expect(Math.abs(dimensions.height - dimensions.width / dimensions.ratio)).toBeLessThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    for (const id of partyProfiles) await expect(page.locator(`.roster-grid h2 a[href="/characters/${id}/"]`)).toHaveCount(1);
    await page.locator('.roster-grid h2 a[href="/characters/barnaby/"]').click();
    await expect(page).toHaveURL(/\/characters\/barnaby\/$/);
    await page.goto(roster);
    const full = page.locator('.party-panorama-full');
    const href = (await full.getAttribute('href'))!;
    const master = await page.request.get(href);
    expect(master.ok()).toBe(true);
    expect(master.headers()['content-type']).toContain('image/webp');
    await full.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(href);
  } finally { await context.close(); }
});
