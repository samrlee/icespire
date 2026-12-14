import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('Codex cards preserve narrow panels, native links and complete artwork with or without JavaScript', async ({ browser, baseURL, isMobile }) => {
  for (const javaScriptEnabled of [true, false]) {
    const context = await browser.newContext({ baseURL, javaScriptEnabled, viewport: { width: 320, height: 800 } });
    try {
      const page = await context.newPage();
      await page.route('https://**', route => route.abort());
      await page.goto('/codex/');
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.locator('a.journal-link[href="/codex/bestiary/"]')).toBeVisible();
      await expect(page.locator('.faction-panel .faction-emblem').first()).toBeVisible();
      expect(await page.locator('.faction-panel h2').count()).toBeGreaterThan(0);
      for (const panel of await page.locator('.faction-panel').all()) {
        const box = await panel.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(320);
      }
      if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
      const cards = page.locator('article.codex-lore-card');
      expect(await cards.count()).toBeGreaterThan(0);
      const headingIds: string[] = [];
      for (const card of await cards.all()) {
        const link = card.locator('a.codex-lore-link');
        await expect(card.locator('a')).toHaveCount(1);
        const heading = link.getByRole('heading', { level: 2 });
        const id = (await heading.getAttribute('id'))!;
        headingIds.push(id);
        await expect(link).toHaveAttribute('aria-labelledby', id);
        await expect(link).toHaveAccessibleName((await heading.textContent())!.trim());
        await expect(link).toHaveAttribute('href', /^\/lore\/[^/]+\/$/);
        await expect(link.locator('.kicker')).toContainText(/\S/);
        for (const summary of await link.locator('.panel-body > p').all()) {
          await expect(summary).toBeVisible();
          await expect(summary).toContainText(/\S/);
        }
        const image = link.locator(':scope > img.codex-lore-image');
        if (await image.count()) {
          await expect(image).toHaveAttribute('alt', '');
          await expect(image).toHaveAttribute('loading', 'lazy');
          await expect(image).toHaveAttribute('fetchpriority', 'auto');
          await expect(image).toHaveAttribute('width', /^\d+$/);
          await expect(image).toHaveAttribute('height', /^\d+$/);
          await expect(image).toHaveAttribute('sizes', /\S/);
          const candidates = (await image.getAttribute('srcset'))!.split(',').map(candidate => new URL(candidate.trim().split(/\s+/)[0], baseURL!).href);
          await image.scrollIntoViewIfNeeded();
          let art!: { width: number; height: number; ratio: number; source: string };
          await expect.poll(async () => {
            const loaded = await image.evaluate((element: HTMLImageElement) => {
              if (!element.complete || !element.naturalWidth || !element.naturalHeight) return null;
              const box = element.getBoundingClientRect();
              return { width: box.width, height: box.height, ratio: element.naturalWidth / element.naturalHeight, source: element.currentSrc };
            });
            if (!loaded) return false;
            art = loaded;
            return true;
          }).toBe(true);
          expect(art.source).toContain('/lore-illustrations/');
          expect(candidates).toContain(art.source);
          expect(Math.abs(art.height - art.width / art.ratio)).toBeLessThan(2);
          const imageBox = (await image.boundingBox())!;
          const copyBox = (await link.locator('.codex-lore-copy').boundingBox())!;
          expect(Math.abs(imageBox.width - copyBox.width)).toBeLessThan(1);
          expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(copyBox.y + 1);
        }
      }
      expect(new Set(headingIds).size).toBe(await cards.count());
      expect(await cards.locator('.panel-body > p').count()).toBeGreaterThan(0);
      const note = cards.filter({ has: page.locator('a[href="/lore/final-offering-note/"]') });
      await expect(note.locator('img')).toHaveCount(1);
      const fallback = cards.filter({ has: page.locator('a[href="/lore/trivial-trail-temple/"]') });
      await expect(fallback).toHaveCount(1);
      await expect(fallback.locator('img')).toHaveCount(0);
      await expect(fallback.locator('.codex-lore-copy')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(isMobile ? 320 : 1280);
      const grid = page.locator('.codex-grid');
      const screenText = await grid.innerText();
      await page.emulateMedia({ media: 'print' });
      for (const image of await cards.locator('.codex-lore-image').all()) await expect(image).toBeHidden();
      for (const copy of await cards.locator('.codex-lore-copy').all()) await expect(copy).toBeVisible();
      expect(await grid.innerText()).toBe(screenText);
      await page.emulateMedia({ media: 'screen' });
      const destination = javaScriptEnabled ? note.locator('a.codex-lore-link') : fallback.locator('a.codex-lore-link');
      const href = (await destination.getAttribute('href'))!;
      if (javaScriptEnabled) await destination.locator('img').click();
      else {
        await destination.focus();
        await page.keyboard.press('Enter');
      }
      await expect(page).toHaveURL(href);
    } finally { await context.close(); }
  }
});

test('character profiles have a main heading and entity descriptions', async ({ page }) => {
  await page.goto('/characters/');
  const routes = await page.locator('.char-name a').evaluateAll(links => links.map(link => link.getAttribute('href')!));
  expect(routes.length).toBeGreaterThan(0);
  for (const route of routes) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const tagline = await page.locator('.char-bio').innerText();
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', tagline);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', tagline);
  }
});

test('all font subsets load under the production CSP without external font hosts', async ({ page, baseURL }) => {
  const externalRequests: string[] = [];
  page.on('request', request => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) externalRequests.push(request.url());
  });
  const headers = await readFile(new URL('../../dist/_headers', import.meta.url), 'utf8');
  const csp = headers.match(/^  Content-Security-Policy: (.+)$/m)![1];
  // Give the browser a secure site origin while serving the real build through
  // the local fixture. The production policy upgrades insecure requests, which
  // WebKit also applies to the fixture's HTTP loopback stylesheet URLs.
  await page.route('https://**', route => route.abort());
  await page.route('https://chronicle.test/**', async route => {
    const target = new URL(route.request().url());
    const response = await route.fetch({ url: new URL(target.pathname + target.search, baseURL).href });
    await route.fulfill({ response, headers: {
      ...response.headers(),
      ...(route.request().resourceType() === 'document' ? { 'content-security-policy': csp } : {}),
    } });
  });
  await page.goto('https://chronicle.test/timeline/');
  // WebKit can resolve fonts.ready before its first style/layout pass has
  // populated the CSS-backed FontFaceSet. Flush layout and wait for that set
  // before loading every subset, including ones absent from the page's text.
  await page.locator('h1').evaluate(heading => heading.getBoundingClientRect());
  await expect.poll(() => page.evaluate(() => document.fonts.size)).toBe(14);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.fonts].map(font => font.load())));
  const families = await page.evaluate(() => [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family));
  expect(families).toHaveLength(14);
  for (const family of ['Cinzel', 'Crimson Pro', 'JetBrains Mono']) expect(families.join(' ')).toContain(family);
  expect(externalRequests).toEqual([]);
});

test('recap artwork, itinerary stops and pager titles fit their cards', async ({ page }) => {
  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/sessions/session-10/');
    await page.evaluate(() => document.fonts.ready);
    const route = page.getByRole('list', { name: 'Route this session' });
    await expect(route.getByRole('listitem')).toHaveCount(3);
    const stopsFit = await route.locator('li').evaluateAll(items => items.every(item =>
      item.scrollWidth <= item.clientWidth + 1
    ));
    expect(stopsFit).toBe(true);
    for (const title of await page.locator('.pager-title').all()) {
      expect(await title.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    for (const image of await page.locator('.creature-art img').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(image).toHaveCSS('object-fit', 'contain');
      expect(await image.evaluate(el => {
        const frame = el.parentElement!.getBoundingClientRect();
        const art = el.getBoundingClientRect();
        return art.top > frame.top && art.bottom < frame.bottom
          && art.left > frame.left && art.right < frame.right;
      })).toBe(true);
    }
  }
});

test('map controls leave the drawing clear and landmark descriptions fit inside it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/map/shrine-of-savras/');
  const drawing = page.locator('#map-svg');
  await drawing.scrollIntoViewIfNeeded();
  const svg = (await drawing.boundingBox())!;
  const controls = (await page.getByRole('group', { name: 'Map zoom controls' }).boundingBox())!;
  expect(controls.y).toBeGreaterThanOrEqual(svg.y + svg.height - 1);
  const landmarks = drawing.locator('[data-tip-title]');
  expect(await landmarks.count()).toBeGreaterThan(0);
  for (const landmark of await landmarks.all()) {
    await landmark.dispatchEvent('pointerenter', { pointerType: 'mouse' });
    const tip = page.locator('#map-tooltip');
    await expect(tip).toBeVisible();
    const box = (await tip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(svg.x);
    expect(box.y).toBeGreaterThanOrEqual(svg.y);
    expect(box.x + box.width).toBeLessThanOrEqual(svg.x + svg.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(svg.y + svg.height + 1);
    expect(await tip.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await landmark.dispatchEvent('pointerleave', { pointerType: 'mouse' });
  }
});

test('the region overview keeps neighboring place names legible on phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/map/');
  await page.evaluate(() => document.fonts.ready);
  const labels = await page.locator('.map-marker .map-label').evaluateAll(names => names.map(name => {
    const { left, right, top, bottom } = name.getBoundingClientRect();
    return { left, right, top, bottom, name: name.textContent!.trim() };
  }));
  expect(labels.length).toBeGreaterThan(1);
  for (const [i, first] of labels.entries()) {
    for (const second of labels.slice(i + 1)) {
      const intersect = first.left < second.right && first.right > second.left
        && first.top < second.bottom && first.bottom > second.top;
      expect(intersect, `${first.name} overlaps ${second.name}`).toBe(false);
    }
  }
});

test('timeline chapters keep ordered, accessible recap links and full paintings on screen and in print', async ({ browser, baseURL, isMobile }) => {
  const viewport = { width: isMobile ? 320 : 1280, height: 800 };
  for (const javaScriptEnabled of [true, false]) {
    const context = await browser.newContext({ baseURL, javaScriptEnabled, viewport });
    try {
      const page = await context.newPage();
      await page.route('https://**', route => route.abort());
      await page.goto('/timeline/');
      await page.evaluate(() => document.fonts.ready);
      const timeline = page.locator('ol.timeline');
      const chapters = timeline.locator(':scope > .tl-node');
      const numbers = await chapters.locator('.tl-session-num').evaluateAll(elements => elements.map(element => Number(element.textContent!.match(/\d+/)![0])));
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      expect(new Set(numbers).size).toBe(numbers.length);
      expect(numbers).toEqual(expect.arrayContaining(Array.from({ length: 11 }, (_, number) => number)));
      for (const [index, chapter] of (await chapters.all()).entries()) {
        const header = chapter.locator(':scope > a.tl-chapter');
        await expect(header).toHaveCount(1);
        const heading = header.getByRole('heading', { level: 2 });
        await expect(heading).toHaveCount(1);
        const title = (await heading.locator('.tl-session-num, .tl-session-title').allTextContents()).join(' ').replace(/\s+/g, ' ').trim();
        await expect(header).toHaveAccessibleName(title);
        await expect(header).toHaveAttribute('aria-labelledby', (await heading.getAttribute('id'))!);
        await expect(header.locator('.tl-date')).toContainText(/\S/);
        const href = (await header.getAttribute('href'))!;
        await expect(chapter.locator('.tl-more a')).toHaveAttribute('href', href);
        const image = header.locator(':scope > img.tl-chapter-cover');
        if (numbers[index] <= 10) {
          await expect(header).toHaveAttribute('href', `/sessions/session-${numbers[index]}/`);
          await expect(image).toHaveCount(1);
        }
        if (await image.count()) {
          await expect(image).toHaveAttribute('alt', '');
          await expect(image).toHaveAttribute('loading', index === 0 ? 'eager' : 'lazy');
          await expect(image).toHaveAttribute('fetchpriority', index === 0 ? 'high' : 'auto');
          await expect(image).toHaveAttribute('width', /^\d+$/);
          await expect(image).toHaveAttribute('height', /^\d+$/);
          await expect(image).toHaveAttribute('srcset', /\/session-covers\/.+ \d+w/);
          await expect(image).toHaveAttribute('sizes', /\S/);
          await image.scrollIntoViewIfNeeded();
          let art!: { width: number; height: number; ratio: number; source: string };
          await expect.poll(async () => {
            const loaded = await image.evaluate((element: HTMLImageElement) => {
              if (!element.complete || !element.naturalWidth || !element.naturalHeight) return null;
              const box = element.getBoundingClientRect();
              return { width: box.width, height: box.height, ratio: element.naturalWidth / element.naturalHeight, source: element.currentSrc };
            });
            if (!loaded) return false;
            art = loaded;
            return true;
          }).toBe(true);
          expect(art.source).toContain('/session-covers/');
          const candidates = (await image.getAttribute('srcset'))!.split(',').map(candidate => new URL(candidate.trim().split(/\s+/)[0], baseURL!).href);
          expect(candidates).toContain(art.source);
          expect(Math.abs(art.height - art.width / art.ratio)).toBeLessThan(2);
          const imageBox = (await image.boundingBox())!;
          const copyBox = (await header.locator('.tl-chapter-copy').boundingBox())!;
          if (isMobile) expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(copyBox.y + 1);
          else expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(copyBox.x + 1);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      const screenText = await timeline.innerText();
      await page.emulateMedia({ media: 'print' });
      for (const image of await timeline.locator('.tl-chapter-cover').all()) await expect(image).toBeHidden();
      for (const copy of await timeline.locator('.tl-chapter-copy').all()) await expect(copy).toBeVisible();
      expect(await timeline.innerText()).toBe(screenText);
      await page.emulateMedia({ media: 'screen' });
      const firstHeader = chapters.first().locator('a.tl-chapter');
      const destination = (await firstHeader.getAttribute('href'))!;
      await firstHeader.locator('img').click();
      await expect(page).toHaveURL(destination);
    } finally { await context.close(); }
  }
});

test('roster details and relationship labels fit inside narrow components', async ({ page }) => {
  for (const width of [320, 390, 528, 816, 844]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/table/');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.locator('.table-roster-scroll').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const row = page.getByRole('row', { name: /Nolan/ });
    expect(await row.innerText()).toMatch(/Forest Gnome Druid.*Active/);
    await page.goto('/graph/');
    await page.evaluate(() => document.fonts.ready);
    const badges = page.locator('.rollcall-list .status-pill');
    expect(await badges.count()).toBeGreaterThan(0);
    expect(await badges.evaluateAll(nodes => nodes.every(el => {
      const badge = el.getBoundingClientRect();
      const row = el.parentElement!.getBoundingClientRect();
      return badge.left >= row.left - 1 && badge.right <= row.right + 1;
    }))).toBe(true);
  }
});

test('mobile recap search returns to the same passage and stays out of print', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch shortcut for narrow screens.');
  await page.goto('/sessions/session-8/');
  await page.evaluate(() => document.fonts.ready);
  const quick = page.locator('.recap-search');
  await page.evaluate(() => window.scrollTo(0, 3800));
  await expect(quick).toBeHidden();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.evaluate(() => window.scrollBy(0, -150));
  await expect(quick).toBeVisible();
  const y = await page.evaluate(() => window.scrollY);
  await quick.tap();
  await expect(page.locator('#search-input')).toBeFocused();
  await page.locator('[data-search-close]').tap();
  await expect(quick).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  await page.evaluate(() => window.scrollBy(0, 150));
  await expect(quick).toBeHidden();
  await page.evaluate(() => window.scrollBy(0, -150));
  await expect(quick).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(quick).toBeHidden();
});
