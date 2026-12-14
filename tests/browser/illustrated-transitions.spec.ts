import { expect, test, type Locator } from '@playwright/test';

// Browsers may skip the animation under load. Exercise the selection and
// cleanup synchronously with a controlled transition on the real page reached
// by each navigation, using its native NavigationActivation for pagereveal.
async function expectSharedArt(art: Locator, destination?: string) {
  await art.evaluate(async () => { await document.activeViewTransition?.finished; });
  await art.scrollIntoViewIfNeeded();
  const shared = await art.evaluate((image, href) => {
    let finish!: () => void;
    const finished = new Promise<void>(resolve => { finish = resolve; });
    const event = Object.assign(new Event(href ? 'pageswap' : 'pagereveal'), {
      viewTransition: { finished },
      activation: href ? { entry: { url: new URL(href, location.href).href } } : undefined,
    });
    window.dispatchEvent(event);
    const named = document.querySelectorAll('[style*="view-transition-name"]');
    const matches = named.length === 1 && named[0] === image &&
      getComputedStyle(image).viewTransitionName === 'chronicle-art';
    finish();
    return matches;
  }, destination);
  expect(shared).toBe(true);
  await expect(art.page().locator('[style*="view-transition-name"]')).toHaveCount(0);
}

test('a single painting or portrait carries through native navigation and Back', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Exercise Chromium’s cross-document navigation events.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  for (const [link, detail, card] of [
    ['.journal-entry', '.session-cover img', '.journal-entry img'],
    ['.party-member', '.character-card.page .portrait', '.party-portrait'],
  ]) {
    await page.goto('/');
    const source = page.locator(link).first();
    const href = (await source.getAttribute('href'))!;
    await expectSharedArt(page.locator(card).first(), href);
    await source.click();
    await expect(page).toHaveURL(href);
    await expectSharedArt(page.locator(detail));
    await page.goBack();
    await expect(page).toHaveURL('/');
    await expectSharedArt(page.locator(card).first());
  }
});

test('the Codex emblem and the selected portraits carry into their own pages', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native NavigationActivation required.');
  await page.goto('/codex/');
  const faction = '/factions/gnomengarde/';
  await expectSharedArt(page.locator('.faction-panel .faction-emblem').first(), faction);
  await page.locator(`.faction-panel a[href="${faction}"]`).click();
  await expectSharedArt(page.locator('.faction-heading .faction-emblem'));
  const profile = '/npcs/king-korboz/';
  const portrait = page.locator(`.faction-people a[href="${profile}"] img`);
  await expectSharedArt(portrait, profile);
  await portrait.click();
  await expectSharedArt(page.locator('.npc-portrait-card img'));

  await page.goto('/npcs/');
  await page.getByLabel('Faction', { exact: true }).selectOption('gnomengarde');
  const row = page.locator('.npc-entry:visible').first();
  await expectSharedArt(row.locator('img'), profile);
  await row.locator('.npc-portrait-full').click();
  const viewer = page.locator('#art-viewer');
  await viewer.getByRole('button', { name: 'Next artwork' }).click();
  const queen = '/npcs/queen-gnerkli/';
  await expect(viewer.locator('.art-profile')).toHaveAttribute('href', queen);
  await expectSharedArt(viewer.locator('.art-track img:not([aria-hidden])'), queen);
  await viewer.locator('.art-profile').click();
  await expectSharedArt(page.locator('.npc-portrait-card img'));
});

test('the briefing carries the selected portrait into its character profile', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native NavigationActivation required.');
  await page.goto('/briefing/');
  await page.locator('.position-scene').click();
  const viewer = page.locator('#art-viewer');
  await viewer.getByRole('button', { name: 'Next artwork' }).click();
  const profile = '/characters/sage/';
  await expect(viewer.locator('.art-profile')).toHaveAttribute('href', profile);
  await expectSharedArt(viewer.locator('.art-track img:not([aria-hidden])'), profile);
  await viewer.locator('.art-profile').click();
  await expectSharedArt(page.locator('.character-card.page .portrait'));
});

test('the pager previews each neighboring recap and returns to its thumbnail', async ({ page, browserName }) => {
  await page.goto('/sessions/session-9/');
  const pager = page.getByRole('navigation', { name: 'Session navigation' });
  for (const [direction, number] of [['prev', 8], ['next', 10]] as const) {
    const link = pager.locator(`.pager-link.${direction}`);
    const href = `/sessions/session-${number}/`;
    await expect(link).toHaveAttribute('href', href);
    const thumbnail = link.locator('img');
    await expect(thumbnail).toHaveAttribute('alt', '');
    await expect(thumbnail).toHaveAttribute('loading', 'lazy');
    const source = (await thumbnail.getAttribute('src'))!;
    if (browserName === 'chromium') await expectSharedArt(thumbnail, href);
    await link.click();
    await expect(page).toHaveURL(href);
    const cover = page.locator('.session-cover img');
    expect(await cover.getAttribute('srcset')).toContain(source);
    if (browserName === 'chromium') await expectSharedArt(cover);
    await page.goBack();
    await expect(page).toHaveURL('/sessions/session-9/');
    if (browserName === 'chromium') await expectSharedArt(thumbnail);
  }
});

test('reduced motion keeps recap navigation instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.addEventListener('pagereveal', ({ viewTransition }) => {
      if (viewTransition) document.documentElement.dataset.transition = 'started';
    });
  });
  await page.goto('/');
  const link = page.locator('.journal-read').first();
  const href = (await link.getAttribute('href'))!;
  await link.click();
  await expect(page).toHaveURL(href);
  await expect(page.locator('.session-title')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-transition');
});
