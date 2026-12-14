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

test('chapter paintings pause the chosen range, follow scene order and restore focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const originals: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/images/moments/') || path.startsWith('/images/artifacts/')) originals.push(path);
  });
  await page.goto('/catch-up/session-9/?from=7');
  await expect(page.locator('template[data-story-paintings="10"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open storybook' }).click();
  const book = page.locator('#storybook');
  const viewer = page.locator('#art-viewer');
  await expect(book.locator('[data-paintings]')).toHaveCount(3);
  await expectChapter(book, 7);
  const opener = book.getByRole('link', { name: 'View 7 paintings' });
  await book.getByRole('button', { name: 'Play storybook' }).click();
  await expect(book.getByRole('button', { name: 'Pause storybook' })).toBeVisible();
  expect(originals).toEqual([]);
  await opener.click();
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 7');
  await expect(viewer.locator('.art-caption')).toHaveText('The last locked chest');
  await expect(viewer.locator('.art-credit')).toContainText('AI-generated');
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', '/sessions/session-7/#scene-s5100d73fb7');
  await expect.poll(() => [...originals].sort()).toEqual([
    '/images/artifacts/final-offering-note.webp', '/images/moments/bean-opens-the-offering.webp',
  ]);
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.art-caption')).toHaveText('The final offering note');
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', '/sessions/session-7/#scene-s5100d73fb7');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.art-caption')).toHaveText('Thom’s burden');
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', '/sessions/session-7/#scene-s9647e4181d');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(opener).toBeFocused();
  await expectChapter(book, 7);
  await expect(book.getByRole('button', { name: 'Play storybook' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expectChapter(book, 8);
  await book.getByRole('link', { name: 'View 1 painting' }).click();
  await expect(viewer.locator('.art-track img')).toHaveCount(1);
  await expect(viewer.locator('.art-counter')).toBeHidden();
  const href = await viewer.locator('.art-scene').getAttribute('href');
  expect(href).toContain('/sessions/session-8/#scene-');
  await viewer.locator('.art-scene').click();
  await expect(page).toHaveURL(href!);
});

test('a swipe inside a painting keeps the same chapter behind it', async ({ page, browserName, isMobile }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Open storybook' }).tap();
  const book = page.locator('#storybook');
  await expect(book.locator('[data-chapter="0"] [data-paintings]')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expectChapter(book, 1);
  const opener = book.locator('[data-chapter="1"]').getByRole('link', { name: 'View 2 paintings' });
  await opener.tap();
  const viewer = page.locator('#art-viewer');
  await expect(viewer).toHaveCount(1);
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 2');
  const box = (await viewer.locator('.art-track').boundingBox())!;
  const y = box.y + box.height / 2;
  const session = await page.context().newCDPSession(page);
  await touchGesture(page, session, [{ from: { x: box.x + box.width - 32, y }, to: { x: box.x + 32, y } }]);
  await expect(viewer.locator('.art-caption')).toHaveText('The inn at Phandalin');
  await viewer.getByRole('button', { name: 'Close viewer' }).tap();
  await expect(opener).toBeFocused();
  await expectChapter(book, 1);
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
