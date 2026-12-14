import { expect, test } from '@playwright/test';

const lore = '/lore/final-offering-note/';
const scene = '/sessions/session-7/#scene-s5100d73fb7';
const inscription = 'May all offerings to Abbathor forever cease. If you have found this room and you have survived, take what remains. Let the memory of Abbathor be forgotten.';

test('the note unfolds on the chest and the original passage links back to the Codex', async ({ page, isMobile }) => {
  await page.goto(lore);
  const figure = page.locator('.offering');
  const button = figure.getByRole('button');
  const words = figure.locator('blockquote');
  await expect(figure.locator('img')).toHaveAttribute('src', '/images/artifacts/final-offering.webp');
  const study = page.locator('.prose ~ .lore-illustration-gallery');
  await expect(study.locator('.lore-illustration-full')).toHaveAttribute('href', '/images/artifacts/final-offering-note.webp');
  await expect(study.locator('img')).toHaveAttribute('loading', 'lazy');
  await expect(page.locator('blockquote').filter({ hasText: inscription })).toHaveCount(1);
  await expect(figure.locator('img')).toHaveAttribute('alt', /folded note/);
  await expect(figure).toContainText('AI-generated illustration');
  await expect(button).toHaveAccessibleName('Unfold the note');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(words).toBeHidden();
  if (isMobile) {
    // A tap directly on the painted paper should work, above the button.
    const art = figure.locator('img');
    await art.scrollIntoViewIfNeeded();
    const { x, y, width, height } = (await art.boundingBox())!;
    await page.touchscreen.tap(x + width / 2, y + height / 2);
  } else await button.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(button).toHaveAccessibleName('Fold the note');
  await expect(words).toHaveCSS('opacity', '1');
  await expect(words).toHaveText(inscription);
  await button.press('Space');
  await expect(words).toBeHidden();
  await expect(button).toBeFocused();

  await figure.getByRole('link').click();
  await expect(page).toHaveURL(scene);
  await expect(figure.getByRole('link')).toHaveAttribute('href', lore);
  await expect(figure.locator('footer')).toHaveText('— the note left in the last offering chest');
  await expect(page.locator('.prose')).toContainText(inscription);
  await expect(page.locator('.prose blockquote').filter({ hasText: 'May all offerings' })).toHaveCount(1);
  await expect(words).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(button).toBeHidden();
  await expect(figure.locator('img')).toBeHidden();
  await expect(words).toBeVisible();
  await expect(words).toHaveText(inscription);
});

test('a narrow screen can show the inscription without motion or horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lore);
  const button = page.locator('.offering-toggle');
  await button.click();
  const sheet = page.locator('#offering-note');
  await expect(sheet.locator('blockquote')).toBeVisible();
  await expect(sheet.locator('.top')).toHaveCSS('transform', 'none');
  expect(await sheet.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const paper = (await sheet.boundingBox())!;
  const chest = (await page.locator('.offering-chest').boundingBox())!;
  expect(paper.x).toBeGreaterThan(chest.x);
  expect(paper.x + paper.width).toBeLessThan(chest.x + chest.width);
  expect(paper.y + paper.height).toBeLessThanOrEqual((await button.boundingBox())!.y + 1);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the gallery links only the loose-sheet study to its painting page and cited passage', async ({ page }) => {
    await page.goto('/gallery/');
    const original = '/images/artifacts/final-offering-note.webp';
    const entry = page.locator('section[aria-labelledby="artifacts"] figure')
      .filter({ has: page.locator(`.gallery-full[href="${original}"]`) });
    await expect(entry).toHaveCount(1);
    await expect(entry.locator('.gallery-links a')).toHaveAttribute('href', scene);
    await expect(page.locator('a[href="/images/artifacts/final-offering.webp"]')).toHaveCount(0);
    await entry.locator('.gallery-title a').click();
    await expect(page).toHaveURL('/gallery/final-offering-note/');
    await expect(page.locator('.gallery-full')).toHaveAttribute('href', original);
    await expect(page.getByRole('link', { name: 'Read scene' })).toHaveAttribute('href', scene);
  });

  test('both documents keep the complete text and ordinary source links', async ({ page }) => {
    for (const [path, target] of [[lore, scene], [scene, lore]]) {
      await page.goto(path);
      const words = page.locator('.offering blockquote');
      await expect(words).toBeVisible();
      await expect(words).toHaveText(inscription);
      await expect(page.locator('.offering-toggle')).toBeHidden();
      await expect(page.locator('.offering a')).toHaveAttribute('href', target);
    }
  });
});
