import { expect, test } from '@playwright/test';

test('the reports follow the scouts and link to the scene of each telling', async ({ page }) => {
  await page.goto('/evidence/');
  const paths = page.getByRole('region', { name: 'Who heard what?' });
  const report = paths.locator('figure:visible');
  const trace = paths.getByRole('button', { name: 'Trace report' });
  for (const [label, cast, claim, scene] of [
    ['Bean’s count', ['bean-hootwhistle', 'dax', 'thom'], 'shrine-counts', '10/#scene-seven-squeaks'],
    ['Rut’s count', ['bean-hootwhistle', 'rut', 'thom'], 'shrine-counts', '10/#scene-seven-squeaks'],
    ['Sage’s count', ['bean-hootwhistle', 'sage', 'thom'], 'shrine-counts', '10/#scene-seven-squeaks'],
    ['Two ogres', ['bean-hootwhistle', 'sage', 'thom'], 'shrine-ogres', '10/#scene-seven-squeaks'],
    ['The tower', ['sage', 'thom'], 'shrine-counts', '10/#scene-the-northeast-tower'],
    ['The statue', ['dax', 'hamish', 'thom'], 'temple-explosion', '7/#scene-s5100d73fb7'],
    ['Thornton', ['barnaby', 'bean-hootwhistle', 'dax', 'hamish', 'rut', 'sage', 'thom'], 'exchange-townmaster', '9/#scene-s326fe50dfd'],
  ] as const) {
    const button = paths.getByRole('button', { name: label });
    await button.press('Enter');
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(report).toHaveCount(1);
    const lit = await report.locator('.face.active').evaluateAll(nodes => nodes.map(el => el.getAttribute('data-person')).sort());
    expect(lit).toEqual(cast);
    await expect(report.getByRole('link', { name: 'Read scene' })).toHaveAttribute('href', '/sessions/session-' + scene);
    await expect(report.getByRole('link', { name: 'See evidence' })).toHaveAttribute('href', '#' + claim);
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  }
  await trace.press('Space');
  await expect(trace).toBeFocused();
  await expect(report.locator('.arrow')).toHaveCSS('animation-name', /send/);
  await report.getByRole('link', { name: 'See evidence' }).click();
  await expect(page.locator('#exchange-townmaster')).toBeFocused();
});

test('character and role filters hide unrelated tellings of the same claim and recover from no results', async ({ page }) => {
  await page.goto('/evidence/');
  const paths = page.locator('[data-paths]');
  const report = paths.locator('figure:visible');
  const character = page.getByLabel('Recorded for character');
  const role = page.getByLabel('How they learned it');
  await page.getByLabel('Topic').selectOption('shrine');
  await paths.getByRole('button', { name: 'Two ogres' }).click();
  await character.selectOption('dax');
  await role.selectOption('recipients');
  await expect(report).toContainText('sending stone');
  await expect(paths.getByRole('button', { name: 'Two ogres' })).toHaveCount(0);
  await expect(paths.getByRole('button', { name: 'Rut’s count' })).toHaveCount(0);
  await role.selectOption('witnesses');
  await expect(paths).toBeHidden();
  await character.selectOption('rut');
  await expect(report).toContainText('seven squeaks');
  await role.selectOption('recipients');
  await expect(paths).toBeHidden();
  await character.selectOption('sage');
  await expect(report).toContainText('another fourteen');
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(paths.getByRole('button', { name: 'Two ogres' })).toBeVisible();
});

test('each motion preference leaves completed paths and the sources available', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/evidence/');
  const paths = page.locator('[data-paths]');
  for (const level of ['off', 'subtle', 'full']) {
    if (level === 'full') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(value => {
      document.documentElement.dataset.motion = value;
      window.dispatchEvent(new Event('icespire:motion'));
    }, level);
    await paths.getByRole('button', { name: 'Two ogres' }).click();
    await expect(paths.getByRole('button', { name: 'Trace report' })).toHaveCount(0);
    const report = paths.locator('figure:visible');
    await expect(report.locator('.arrow').first()).toHaveCSS('animation-name', 'none');
    await expect(report.getByRole('link', { name: 'Read scene' })).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.emulateMedia({ media: 'print' });
  await expect(paths).toBeHidden();
  await expect(page.locator('#shrine-ogres')).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the first report is static and every original evidence card remains available', async ({ page }) => {
    await page.goto('/evidence/');
    const paths = page.locator('[data-paths]');
    await expect(paths.getByRole('button')).toHaveCount(0);
    await expect(paths.locator('figure:visible')).toContainText('sending stone');
    await expect(page.locator('[data-evidence-claim]:visible')).toHaveCount(14);
    await paths.getByRole('link', { name: 'See evidence' }).click();
    await expect(page.locator('#shrine-counts')).toBeInViewport();
  });
});
