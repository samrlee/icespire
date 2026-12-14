import { expect, test } from '@playwright/test';

test('the latest recap and briefing are separate actions, with direct access to the map', async ({ page }) => {
  await page.goto('/');
  const briefing = page.locator('.journal-briefing');
  await expect(briefing).toBeInViewport();
  await briefing.click();
  await expect(page).toHaveURL('/briefing/');
  await expect(page.locator('.current-state-map[href="/map/shrine-of-savras/"]')).toHaveCount(1);
  await page.getByRole('link', { name: 'Party positions' }).click();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Map');
  await expect(page.locator('#map-party')).toBeVisible();
  await page.getByRole('tab', { name: 'Now' }).click();
  await page.getByRole('link', { name: 'What Dax knows' }).click();
  await expect(page).toHaveURL('/characters/dax/#knowledge');
  await expect(page.locator('#knowledge')).toBeInViewport();
});

test('keyboard, search and history preserve a lookup during play', async ({ page }) => {
  await page.goto('/play/');
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(page.getByRole('tabpanel')).toContainText('450 gp');
  await page.getByRole('tab', { name: 'Now' }).press('End');
  await expect(page.getByRole('tab', { name: 'Reference' })).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('Intelligence check');
  await page.locator('summary').filter({ hasText: /^Dax$/ }).click();
  await expect(page.locator('.quick-knowledge:visible')).toContainText('sending stone');
  await page.getByRole('button', { name: 'Ask the chronicle' }).click();
  await expect(page.locator('#search-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Reference' }).press('ArrowLeft');
  const search = page.getByLabel('Find a name, role or affiliation');
  await search.fill('facktore');
  await expect(page.locator('#people-list li:visible')).toHaveCount(1);
  await expect(page.locator('#people-list li:visible')).toContainText('Facktoré');
  await search.fill('no match whatsoever');
  await expect(page.locator('.people-search [role=status]')).toContainText('No matches');
  await page.goBack();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Reference');
  await expect(page.locator('.quick-knowledge:visible')).toContainText('sending stone');
});

test('the one-sheet option leaves the usual full briefing print view intact', async ({ page }) => {
  await page.goto('/briefing/');
  await page.evaluate(() => { window.print = () => {}; });
  await page.getByRole('button', { name: 'Print prep sheet' }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.prep-sheet')).toBeVisible();
  await expect(page.locator('.prep-sheet')).toContainText('The fallen sentry');
  await expect(page.locator('.prep-sheet a[href*="#scene-"]').first()).toBeVisible();
  await expect(page.locator('#briefing-reminders')).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.prep-sheet')).toBeHidden();
  await expect(page.locator('#briefing-reminders')).toBeVisible();
});

test('all four sections remain readable without JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 700 } });
  try {
    await page.goto(new URL('/play/', baseURL!).href);
    await expect(page.locator('.play > section:visible')).toHaveCount(4);
    await expect(page.locator('.people-search')).toBeHidden();
    await expect(page.locator('.prep-print')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally { await page.close(); }
});
