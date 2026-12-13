import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/ask', route => route.abort());
});

test('gallery titles, subjects and comic strips are searchable independently of the Ask corpus', async ({ page, request }) => {
  const corpus: { href: string }[] = await (await request.get('/search-index.json')).json();
  expect(corpus.some(doc => doc.href.startsWith('/gallery/'))).toBe(false);
  await page.goto('/');
  await page.locator('header [data-search-open]').click();
  const input = page.locator('#search-input');
  const options = page.locator('#search-results').getByRole('option');
  await input.fill("King's reply");
  // Its source scene also has "the king's reply" in its title.
  await page.getByRole('button', { name: 'Painting', exact: true }).click();
  await expect(options).toHaveCount(1);
  await expect(options.first()).toHaveAttribute('href', '/gallery/king-korboz-reply/');
  await expect(options.first().locator('.search-art img')).toHaveAttribute('srcset', /80w,\s*\S+ 160w$/);
  await expect(options.first().locator('mark').first()).toHaveText('king’s');
  await input.fill('Session 1 comics');
  await page.getByRole('button', { name: 'Comic', exact: true }).click();
  await expect(options).toHaveCount(0);
  await input.fill('Session 8 comics');
  await expect(options).toHaveCount(2);
  await input.fill('Bean Phandalin');
  await expect(options).toHaveCount(1);
  await expect(options.first().locator('.search-art img')).toHaveAttribute('srcset', /80w,\s*\S+ 160w$/);
  await options.first().click();
  await expect(page).toHaveURL('/gallery/#comic-8-hatch');
  await expect(page.locator('#comic-8-hatch')).toBeInViewport();
});

test('a failed gallery request preserves ordinary search and reports the missing collection', async ({ page }) => {
  await page.route('**/gallery-search.json', route => route.abort());
  await page.goto('/');
  await page.locator('header [data-search-open]').click();
  await page.locator('#search-input').fill('Session 8');
  await expect(page.locator('[data-gallery-unavailable]')).toBeVisible();
  await expect(page.locator('.search-hit').first()).toHaveAttribute('href', '/sessions/session-8/');
});

test('a stalled gallery request expires before the text search deadline', async ({ page }) => {
  await page.clock.install();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/gallery-search.json', async route => {
    await gate;
    await route.fulfill({ json: [] }).catch(() => {});
  });
  await page.goto('/');
  const requested = page.waitForRequest('**/gallery-search.json');
  await page.locator('header [data-search-open]').click();
  await requested;
  try {
    await page.locator('#search-input').fill('Session 8');
    await page.clock.fastForward(3_001);
    await expect(page.locator('[data-gallery-unavailable]')).toBeVisible();
    await expect(page.locator('.search-hit').first()).toHaveAttribute('href', '/sessions/session-8/');
  } finally {
    release();
  }
});

test('catch-up limits every opener to the applied range, including scene links and keyboard shortcuts', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', request => {
    if (/\/(search-index\.json|gallery-search\.json|search-art\.json|api\/ask)$/.test(request.url())) calls.push(request.url());
  });
  await page.goto('/catch-up/session-8/?from=8');
  await page.getByLabel('Stop after').selectOption('/catch-up/session-10/');
  await page.getByRole('button', { name: 'Search these sessions' }).click();
  await expect(page.locator('.search-scope')).toContainText('Session 8 only');
  const input = page.locator('#search-input');
  const options = page.locator('#search-results').getByRole('option');
  for (const query of ['Facktoré', 'Zeleen', 'Open threads']) {
    await input.fill(query);
    await expect(options).toHaveCount(0);
    await expect(page.locator('#search-status')).toContainText('No matches in these sessions');
    await expect(page.locator('.ask-trigger')).toHaveCount(0);
  }
  await input.fill('two invisible thieves');
  await expect(options.first()).toHaveAttribute('href', '#session-8');
  await input.fill('Thornton declaration');
  await expect(options).toHaveCount(1);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/catch-up\/session-8\/\?from=8#catchup-session-8-scene-sb893d2e8ff$/);
  await expect(page.locator('#catchup-session-8-scene-sb893d2e8ff')).toBeInViewport();
  await page.keyboard.press('/');
  await input.fill('Zeleen');
  await expect(options).toHaveCount(0);
  expect(calls).toEqual([]);
  await page.getByRole('button', { name: 'Search all sessions (spoilers)' }).click();
  await expect(options.first()).toBeVisible();
  await expect(page.locator('.ask-trigger')).toBeVisible();
  await input.press('Escape');
  await page.locator('header [data-search-open]').click();
  await input.fill('Zeleen');
  await expect(options).toHaveCount(0);
  await expect(page.locator('.ask-trigger')).toHaveCount(0);
  await expect(page.locator('.search-scope')).toContainText('Session 8 only');
  expect(calls.map(path => new URL(path).pathname).sort()).toEqual(['/gallery-search.json', '/search-art.json', '/search-index.json']);
});
