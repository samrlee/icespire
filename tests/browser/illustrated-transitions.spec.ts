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
