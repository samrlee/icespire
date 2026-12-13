import { expect, test, type Locator } from '@playwright/test';
import { touchGesture } from './touch';

async function expectChapter(book: Locator, number: number) {
  const active = book.locator('[data-chapter][aria-current="step"]');
  await expect(active).toHaveAttribute('data-chapter', String(number));
  await expect(active.locator('h2')).toHaveText(/\S/);
  const link = active.locator(`a[href="/sessions/session-${number}/"]`);
  await expect(link).toBeVisible();
  return link;
}

test('timeline chapters follow published order and keyboard navigation returns focus', async ({ page }) => {
  await page.goto('/timeline/');
  const titles = await page.locator('.tl-session-title').allTextContents();
  const opener = page.getByRole('button', { name: 'Open storybook' });
  const book = page.locator('#storybook');
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(book.locator('[data-chapter] h2')).toHaveText(titles);
  await expectChapter(book, 0);
  await page.keyboard.press('ArrowRight');
  await expectChapter(book, 1);
  await page.keyboard.press('ArrowLeft');
  await expectChapter(book, 0);
  await page.keyboard.press('End');
  const last = await page.locator('.tl-session-num').last().textContent();
  await expectChapter(book, Number(last!.match(/\d+/)![0]));
  await page.keyboard.press('Home');
  await expectChapter(book, 0);
  await page.keyboard.press('Escape');
  await expect(book).toBeHidden();
  await expect(opener).toBeFocused();
});

test('catch-up chapters stay inside the chosen range and open the corresponding recap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/catch-up/session-9/?from=8');
  await expect(page.locator('[data-catchup-entry]:visible')).toHaveCount(2);
  await page.getByRole('button', { name: 'Open storybook' }).click();
  const book = page.locator('#storybook');
  await expect(book.locator('.story-track')).toHaveCSS('scroll-behavior', 'auto');
  await expectChapter(book, 8);
  await expect(book.locator('[data-chapter]:not([hidden])')).toHaveCount(2);
  await expect(book.locator('[data-chapter="10"], a[href^="/sessions/session-10/"]')).toHaveCount(0);
  await expect(book.getByRole('button', { name: 'Previous chapter' })).toBeDisabled();
  await book.getByRole('button', { name: 'Next chapter' }).click();
  const recap = await expectChapter(book, 9);
  await expect(book.getByRole('button', { name: 'Next chapter' })).toBeDisabled();
  await recap.click();
  await expect(page).toHaveURL('/sessions/session-9/');
});

test('home playback is opt-in and manual navigation pauses it', async ({ page }) => {
  await page.goto('/');
  const book = page.locator('#storybook');
  const play = book.getByRole('button', { name: 'Play storybook' });
  await expect(book).toBeHidden();
  await page.getByRole('button', { name: 'Open storybook' }).click();
  await expectChapter(book, 0);
  await play.click();
  await expect(book.getByRole('button', { name: 'Pause storybook' })).toBeVisible();
  await book.getByRole('button', { name: 'Next chapter' }).click();
  await expectChapter(book, 1);
  await expect(play).toBeVisible();
  await book.getByRole('button', { name: 'Close storybook' }).click();
  await expect(book).toBeHidden();
});

test('playback stops at the chosen ending and replays only that range', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/catch-up/session-9/?from=7');
  const open = page.getByRole('button', { name: 'Open storybook' });
  await open.click();
  const book = page.locator('#storybook');
  await book.getByRole('button', { name: 'Play storybook' }).click();
  // Complete the real chapter timer without waiting for the reader's dwell time.
  for (const chapter of [8, 9]) {
    const fill = book.locator('.story-progress .current span');
    await fill.evaluate(el => el.getAnimations()[0].finish());
    await expectChapter(book, chapter);
  }
  await book.getByRole('button', { name: 'Replay storybook' }).click();
  await expectChapter(book, 7);
  await book.getByRole('button', { name: 'Pause storybook' }).click();
  await page.keyboard.press('Escape');
  await open.click();
  await expectChapter(book, 7);
  await expect(book.getByRole('button', { name: 'Play storybook' })).toBeVisible();
});

test('phone swipes move one chapter in either direction and stop playback', async ({ page, browserName, isMobile }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Open storybook' }).tap();
  const book = page.locator('#storybook');
  const play = book.getByRole('button', { name: 'Play storybook' });
  const session = await page.context().newCDPSession(page);
  const track = book.locator('.story-track');
  const box = (await track.boundingBox())!;
  const y = box.y + box.height / 2;
  const left = { x: box.x + 32, y };
  const right = { x: box.x + box.width - 32, y };
  await play.tap();
  await touchGesture(page, session, [{ from: right, to: left }]);
  await expectChapter(book, 1);
  await expect(play).toBeVisible();
  await expect.poll(() => track.evaluate(el => Math.abs(el.scrollLeft - el.clientWidth))).toBeLessThan(2);
  await touchGesture(page, session, [{ from: left, to: right }]);
  await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBeLessThan(1);
  await expectChapter(book, 0);
  await expect(page).toHaveURL('/');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the storybook stays hidden and catch-up remains readable and navigable', async ({ page }) => {
    await page.goto('/catch-up/session-9/?from=8');
    await expect(page.getByRole('button', { name: 'Open storybook' })).toHaveCount(0);
    await expect(page.locator('#storybook')).toBeHidden();
    await expect(page.locator('#session-9')).toBeVisible();
    await expect(page.locator('#session-10')).toHaveCount(0);
    await page.getByRole('link', { name: 'Through Session 3', exact: true }).click();
    await expect(page.locator('[data-catchup-entry]:visible')).toHaveCount(4);
  });
});
