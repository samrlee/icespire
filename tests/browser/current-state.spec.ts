import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

test('the compact homepage update leads to the complete sourced campaign update', async ({ page }) => {
  await page.goto('/');
  const state = page.getByRole('region', { name: 'Where we left off' });
  const positions = await state.locator('.journal-positions p').allTextContents();
  expect(positions).toHaveLength(2);
  await expect(state).not.toContainText('450 gp');
  await state.getByRole('link', { name: 'Session 10 details' }).click();
  await expect(page).toHaveURL('/campaign/#where-we-left-off');
  await expect(state.getByRole('heading', { level: 3 })).toHaveText(positions);
  await expect(state.getByRole('link', { name: 'Session 10', exact: true })).toHaveAttribute('href', '/sessions/session-10/');
  await expect(state).toContainText('450 gp and any loose property are still outstanding');
  await state.getByRole('link', { name: 'Open threads' }).click();
  await expect(page).toHaveURL('/campaign/#open-threads');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  const open = await page.locator('#open-threads').boundingBox();
  const history = await page.locator('#the-story-so-far').boundingBox();
  expect(open!.y).toBeLessThan(history!.y);
  await page.getByRole('region', { name: 'Where we left off' }).getByRole('link', { name: 'View location on the map' }).first().click();
  await expect(page).toHaveURL('/map/#shrine-of-savras');
});


test('current-state details stay available in the page and search evidence', async ({ page, request }) => {
  await page.goto('/campaign/');
  const state = page.getByRole('region', { name: 'Where we left off' });
  const details = await state.locator('.current-state-details li').allTextContents();
  expect(details).toHaveLength(2);
  const response = await request.get('/search-index.json');
  const docs = await response.json();
  const snapshot = docs.find((doc: { currentState?: boolean }) => doc.currentState);
  for (const detail of details) expect(snapshot.text).toContain(detail);
  const members = state.locator('.current-state-members');
  await expect(members).toHaveCount(2);
  await expect(members.getByRole('link', { name: 'Hamish', exact: true })).toBeVisible();
  await expect(state.getByRole('heading', { name: /Hamish/ })).toHaveCount(0);
  for (const group of await members.all()) await expect(group).toBeVisible();
  await expect(members.getByRole('link')).toHaveCount(7);
});
