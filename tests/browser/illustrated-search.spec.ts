import { expect, test, type Page } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/table/');
  await page.locator('[data-search-open]:visible').first().click();
  return page.getByRole('combobox');
}

test('published portraits arrive on demand and keyboard links still open the profile', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/search-art.json' || path === '/api/ask' || /\/portraits\//.test(path)) requests.push(path);
  });
  await page.route('**/api/ask', route => route.abort());
  const input = await open(page);
  await input.fill('zzzznomatch');
  await expect(page.locator('#search-status')).toContainText('Nothing');
  expect(requests).toEqual([]);
  for (const [query, href] of [['Sage', '/characters/sage/'], ['Facktore', '/npcs/facktore/']]) {
    await input.fill(query);
    const row = page.getByRole('option').first();
    await expect(row).toHaveAttribute('href', href);
    const image = row.locator('.search-art img');
    await expect(image).toHaveAttribute('alt', '');
    await expect(image).toHaveAttribute('srcset', /^\/portraits\/\S+ 64w, \/portraits\/\S+ 128w$/);
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  expect(requests.filter(path => path === '/search-art.json')).toHaveLength(1);
  expect(requests).not.toContain('/api/ask');
  await input.press('ArrowDown');
  await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(page).toHaveURL('/npcs/facktore/');
});

test('visited locations and recap parts use the right small landscape, even at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 670 });
  const input = await open(page);
  await input.fill('gnomengarde');
  await page.getByRole('button', { name: 'Place', exact: true }).click();
  for (const slug of ['gnomengarde', 'phandalin']) {
    await input.fill(slug);
    const image = page.locator(`.search-hit[href="/map/#${slug}"] img`);
    await expect(image).toHaveAttribute('srcset', /80w,\s*\S+ 160w$/);
    await expect(image).toHaveAttribute('src', slug === 'gnomengarde' ? /\/_astro\/gnomengarde/ : /\/lore-illustrations\//);
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  await page.getByRole('button', { name: 'All types' }).click();
  await input.fill('Session 10');
  const cover = page.locator('#search-hit-0 img');
  await expect(cover).toHaveAttribute('srcset', /^\/session-covers\/\S+ 80w, \/session-covers\/\S+ 160w$/);
  await expect(page.locator('#search-hit-1 img')).toHaveAttribute('srcset', (await cover.getAttribute('srcset'))!);
  await expect(page.locator('#search-hit-1')).toHaveAttribute('href', /^\/sessions\/session-10\/#scene-/);
  expect(await page.locator('.search-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await input.press('ArrowUp');
  await expect(page.locator('#search-hit-7')).toBeInViewport({ ratio: .98 });
  await expect(input).toBeFocused();
});

test('a missing artwork lookup leaves text, navigation and result counts available', async ({ page }) => {
  await page.route('**/search-art.json', route => route.fulfill({ status: 404 }));
  const input = await open(page);
  const failure = page.waitForResponse('**/search-art.json');
  await input.fill('Sage');
  await failure;
  const row = page.getByRole('option').first();
  await expect(row.locator('.search-hit-title')).toHaveText('Sage');
  await expect(row.locator('img')).toHaveCount(0);
  await expect(page.locator('#search-status')).toContainText('result');
  await row.click();
  await expect(page).toHaveURL('/characters/sage/');
});

test('late artwork preserves the active result when a new query replaces the old one', async ({ page }) => {
  let release!: () => void;
  const deferred = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/search-art.json', async route => {
    await deferred;
    await route.continue();
  });
  const input = await open(page);
  await input.fill('Sage');
  const first = page.getByRole('option').first();
  await expect(first).toHaveAttribute('href', '/characters/sage/');
  await input.fill('Session 10');
  await input.press('ArrowDown');
  await expect(first).toHaveAttribute('aria-selected', 'true');
  const before = await first.boundingBox();
  release();
  await expect(first.locator('img')).toHaveAttribute('src', /^\/session-covers\//);
  await expect.poll(() => first.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(first).toHaveAttribute('aria-selected', 'true');
  expect(await first.boundingBox()).toEqual(before);
  await expect(input).toBeFocused();
});
