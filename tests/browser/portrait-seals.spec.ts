import { expect, test } from '@playwright/test';

const seals = [
  ['barnaby', '.wing', 'dragon wings'],
  ['bean-hootwhistle', '.shackle', 'golden lock'],
  ['dax', '.coin', 'spinning coin'],
  ['hamish', '.spore', 'mushrooms'],
  ['rut', '.step', 'paw prints'],
  ['sage', '.cat', 'Phantom'],
  ['thom', '.dial', 'hourglass'],
];

for (const [id, detail, description] of seals) {
  test(`${id} has a reversible seal without changing the original portrait`, async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`/characters/${id}/`);
    const portrait = page.locator('.character-card.page .portrait');
    const link = portrait.getByRole('link');
    const illustration = page.locator('#portrait-illumination');
    const seal = page.getByRole('button', { name: 'Press seal' });
    await expect(seal).toHaveAttribute('aria-expanded', 'false');
    await expect(illustration).toBeHidden();
    await page.evaluate(() => document.fonts.ready);
    const original = await portrait.evaluate(el => getComputedStyle(el).backgroundImage);
    const before = await portrait.boundingBox();
    if (isMobile) {
      const wax = page.locator('.wax-seal .die');
      await wax.scrollIntoViewIfNeeded();
      const box = (await wax.boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    } else await seal.press('Enter');
    const lift = page.getByRole('button', { name: 'Lift seal' });
    await expect(lift).toHaveAttribute('aria-expanded', 'true');
    await expect(illustration).toBeVisible();
    await expect(illustration).toHaveAccessibleName(new RegExp(description));
    await expect(illustration.locator(detail).first()).not.toHaveCSS('animation-name', 'none');
    await expect(portrait).toHaveCSS('background-image', original);
    await expect(link).toHaveAttribute('href', `/images/characters/${id}.webp`);
    const after = await portrait.boundingBox();
    expect(after?.height).toBe(before?.height);
    expect(after?.width).toBe(before?.width);
    if (isMobile) await lift.tap();
    else {
      await expect(lift).toBeFocused();
      await lift.press('Space');
    }
    await expect(illustration).toBeHidden();
    await expect(seal).toBeVisible();
  });
}

test('the finished artwork works with less motion and stays out of the full-size viewer', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/characters/sage/');
  const illustration = page.locator('#portrait-illumination');
  const seal = page.locator('.wax-seal button');
  for (const level of ['off', 'subtle', 'full']) {
    if (level === 'full') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(value => {
      document.documentElement.dataset.motion = value;
      window.dispatchEvent(new Event('icespire:motion'));
    }, level);
    await seal.click();
    await expect(illustration).toBeVisible();
    expect(await illustration.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    if (level !== 'full') await seal.click();
  }
  const opener = page.locator('.profile-portrait-full');
  await opener.click();
  const viewer = page.locator('#art-viewer');
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 2');
  await expect(viewer.locator('.art-crest .eyes')).toHaveCount(1);
  await expect(viewer.locator('.wax-seal, #portrait-illumination')).toHaveCount(0);
  await expect(viewer.locator('.art-original')).toHaveAttribute('href', /\/images\/characters\/sage\.webp$/);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(illustration).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the wax crest stays visible without a dead control', async ({ page }) => {
    await page.goto('/characters/thom/');
    await expect(page.locator('.wax-seal .char-crest svg')).toBeVisible();
    await expect(page.locator('.wax-seal button')).toBeHidden();
    await expect(page.locator('#portrait-illumination')).toBeHidden();
    await expect(page.locator('.profile-portrait-full')).toHaveAttribute('href', '/images/characters/thom.webp');
  });
});
