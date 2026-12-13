import { expect, test, type Page } from '@playwright/test';

const recap = '/sessions/session-10/';
const scene = recap + '#scene-seven-squeaks';

async function selectWords(page: Page, words: string) {
  await page.locator('.session-layout .prose').evaluate((prose, words) => {
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const start = text.textContent!.indexOf(words);
      if (start < 0) continue;
      text.parentElement!.scrollIntoView({ block: 'center' });
      const range = new Range();
      range.setStart(text, start);
      range.setEnd(text, start + words.length);
      const selection = document.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    throw new Error('Missing recap phrase');
  }, words);
}

test('quote and scene links follow selected prose and omit reader state', async ({ page, isMobile }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async (link: string) => { document.body.dataset.copied = link; } },
  }));
  await page.goto(recap + '?private=1#scene-the-stone-arrow');
  const panel = page.locator('#passage-share');
  await expect(panel).toBeHidden();
  await selectWords(page, 'She could see seven.');
  await expect(panel).toContainText('The scouts at the shrine');
  const expected = new URL(scene, page.url()).href;
  const quote = panel.getByRole('button', { name: 'Copy quote link' });
  if (isMobile) await quote.tap();
  else await quote.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', expected + ':~:text=She%20could%20see%20seven.');
  await expect(panel.getByRole('status')).toHaveText('Link copied');
  await panel.getByRole('button', { name: 'Copy scene link' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', expected);
  await panel.getByRole('button', { name: 'Dismiss passage links' }).click();
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(recap + '?private=1#scene-the-stone-arrow');
  await page.goto(expected);
  await expect(page.locator('#scene-seven-squeaks')).toBeInViewport();
  await page.locator('h1').selectText();
  await expect(panel).toBeHidden();
});

test('ambiguous words use the scene alone and blocked clipboard permits manual copy', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto(recap);
  await selectWords(page, 'Don-Jon');
  const panel = page.locator('#passage-share');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Copy quote link' })).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Copy scene link' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('textbox')).toBeFocused();
  await expect(panel.getByRole('textbox')).toHaveValue(new URL(recap + '#scene-rats-at-the-door', page.url()).href);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await selectWords(page, 'She could see seven.');
  await expect(panel).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(panel).toBeHidden();
  await expect(page.locator('#passage-hint')).toBeHidden();
});
