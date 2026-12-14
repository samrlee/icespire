import { expect, test } from '@playwright/test';

test('party tracking highlights landmarks and leaves uncertain sightings unplotted', async ({ page }) => {
  await page.goto('/play/#map');
  const toggle = page.locator('#party-positions');
  const panel = page.locator('#map-party');
  const active = page.locator('#map-svg [data-map-zone][visibility="visible"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button')).toHaveCount(8);
  for (const [name, zone, text] of [
    ['Sage', 'tower', 'On the northeastern tower'],
    ['Phantom', 'tower', 'At the foot'],
    ['Barnaby', 'gate', 'Just outside the north gatehouse'],
    ['Rut', 'wall', 'north wall'],
    ['Hamish', 'outside', 'exact position is unknown'],
  ]) {
    await panel.getByRole('button', { name, exact: true }).click();
    await expect(active).toHaveAttribute('data-map-zone', zone);
    await expect(panel.locator('[data-position-detail]:visible')).toContainText(text);
    await expect(active).toBeInViewport();
  }
  await expect(page.locator('.scout-report')).toContainText('Their final positions are unknown');
  await expect(page.locator('.scout-report a')).toHaveAttribute('href', '/sessions/session-10/#scene-seven-squeaks');
  await toggle.click();
  await expect(active).toHaveCount(0);
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(active).toHaveAttribute('data-map-zone', 'outside');
  await expect(page.locator('#map-svg')).toHaveCount(1);
});

test('shrine key and numbered map locations connect to their published scenes', async ({ page }) => {
  await page.goto('/map/shrine-of-savras/');
  await expect(page.locator('#party-positions')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#party-positions').click();
  await page.locator('#map-party').getByRole('button', { name: 'Sage' }).click();
  const tower = page.locator('#map-svg [data-tip-title="Northeastern tower"]');
  await expect(tower).toHaveAttribute('href', '/sessions/session-10/#scene-the-northeast-tower');
  await expect(page.locator('.submap-key').getByRole('link', { name: 'Western room' })).toHaveAttribute('href', '/sessions/session-10/#scene-seven-squeaks');
  await tower.click();
  await expect(page).toHaveURL(/\/sessions\/session-10\/#scene-the-northeast-tower$/);
  await page.goto('/map/phandalin/');
  await expect(page.locator('#party-positions, [data-map-zone], .scout-report')).toHaveCount(0);
});

test('positions and map sources remain readable without scripts', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto('/play/#map');
    await expect(page.locator('#map-party [data-position-detail]:visible')).toHaveCount(8);
    await expect(page.locator('#map-party')).toContainText('At the foot of the northeastern tower');
    await expect(page.locator('#party-positions')).toBeHidden();
    await page.locator('.table-key summary').click();
    await expect(page.locator('.table-key a')).toHaveCount(7);
  } finally {
    await page.close();
  }
});
