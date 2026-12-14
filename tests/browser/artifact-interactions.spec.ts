import { expect, test } from '@playwright/test';

const haul = '/lore/magic-item-haul/';
const ledger = '/lore/abbathor-ledger/';
const thornton = '/npcs/holia-thornton/';
const studies = [
  [haul, 'sending-stones', '/sessions/session-7/#scene-s177f7214f4'],
  [haul, 'great-emerald', '/sessions/session-9/#scene-s9ba2a11016'],
  [ledger, 'abbathor-ledger', '/sessions/session-6/#scene-s340036aba3'],
  [thornton, 'dragon-pin', '/sessions/session-4/#scene-s24c3e47fe8'],
] as const;

test('only the first 25 words reach the second stone, even when skipped or replayed', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(haul);
  const study = page.locator('#sending-stones');
  const button = study.getByRole('button');
  await expect(study.locator('blockquote span')).toHaveCount(25);
  await expect(study.locator('blockquote span').last()).toHaveText('My');
  await expect(study.locator('blockquote s')).toHaveText('name is Thom.');
  await expect(study.locator('output')).toHaveText('0 / 25');
  if (isMobile) await study.locator('.picture').tap();
  else await button.press('Enter');
  await expect(button).toHaveText('Finish now');
  await expect(study.locator('.near')).toHaveClass(/lit/);
  await expect(study.locator('.far')).toHaveClass(/lit/);
  await expect(study.locator('output')).not.toHaveText('0 / 25');
  await button.press('Space');
  await expect(button).toHaveText('Send it again');
  await expect(button).toBeFocused();
  await expect(study.locator('output')).toHaveText('25 / 25');
  await expect(study.locator('[role=status]')).toHaveText('Norbus heard nothing after “My.”');
  await button.click();
  await expect(button).toHaveText('Finish now');
  await expect(study.locator('output')).toHaveText('25 / 25', { timeout: 9000 });
  await expect(study.locator('.marks .sent')).toHaveCount(25);
  await expect(study.locator('blockquote .current')).toHaveText('My');
  await button.click();
  await page.evaluate(() => {
    document.documentElement.dataset.motion = 'off';
    window.dispatchEvent(new Event('icespire:motion'));
  });
  await expect(study.locator('output')).toHaveText('25 / 25');
  await expect(button).toHaveText('Send it again');
  await page.evaluate(() => { document.documentElement.dataset.motion = 'subtle'; });
  await button.click();
  await expect(button).toHaveText('Send it again');
  await page.emulateMedia({ media: 'print' });
  await expect(button).toBeHidden();
  await expect(study.locator('blockquote')).toBeVisible();
});

test('turn the gem, read the declining accounts and reveal the pin with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(haul);
  await page.getByRole('button', { name: 'Send the message' }).click();
  await expect(page.locator('#sending-stones output')).toHaveText('25 / 25');
  const gem = page.locator('#great-emerald');
  const face = gem.locator('polygon').first();
  const before = await face.getAttribute('points');
  await gem.getByRole('button').press('Enter');
  await expect(face).not.toHaveAttribute('points', before!);
  const after = await face.getAttribute('points');
  const { x, y, width, height } = (await gem.getByRole('img', { name: /diamond-cut/ }).boundingBox())!;
  await page.mouse.move(x + width/3, y + height/2);
  await page.mouse.down();
  await page.mouse.move(x + width*2/3, y + height/2);
  await page.mouse.up();
  await expect(face).not.toHaveAttribute('points', after!);
  await expect(gem).toContainText('350 gp');
  await expect(gem.locator('.painting')).toHaveAttribute('href', '/gallery/great-emerald/');

  await page.goto(ledger);
  const book = page.locator('#abbathor-ledger');
  for (const text of ['dwindle', 'investments', 'Generation']) {
    await book.getByRole('button').press('Enter');
    await expect(book.locator('p:visible').last()).toContainText(text);
    expect(await book.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  }
  await page.goto(thornton);
  const pin = page.locator('#dragon-pin');
  const button = pin.getByRole('button');
  await expect(pin.locator('#pin-detail')).toBeHidden();
  await pin.locator('.picture').click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(pin.locator('#pin-detail')).toBeVisible();
  expect(await pin.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await button.press('Space');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

test.describe('static studies', () => {
  test.use({ javaScriptEnabled: false });
  test('the illustrations, their limits and the establishing scenes survive without script', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    for (const [path, id, scene] of studies) {
      await page.goto(path);
      const study = page.locator('#' + id);
      await expect(study.locator('button')).toBeHidden();
      if (id === 'dragon-pin') await expect(study.locator('#pin-detail')).toBeVisible();
      await expect(study.locator('.caption')).toBeVisible();
      await expect(study.locator('.picture')).toBeVisible();
      await expect(study.getByRole('link', { name: 'Read the scene' })).toHaveAttribute('href', scene);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
  });
});
