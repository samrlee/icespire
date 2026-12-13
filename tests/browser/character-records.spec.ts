import { expect, test } from '@playwright/test';

const party = ['barnaby', 'bean-hootwhistle', 'dax', 'hamish', 'rut', 'sage', 'thom'];

test.describe('personal accounts without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });

  test('each profile separates accounts and links illustrated passages in order', async ({ page }) => {
    for (const id of party) {
      await page.goto(`/characters/${id}/#knowledge`, { waitUntil: 'domcontentloaded' });
      const knowledge = page.locator('#knowledge');
      await expect(knowledge).toBeVisible();
      await expect(knowledge).toContainText('Firsthand');
      await expect(knowledge).toContainText('Heard from others');
      await expect(knowledge).toContainText('Still uncertain');
      await expect(knowledge.locator('a[href^="/sessions/"][href*="#scene-"]')).toHaveCount(2);
      const history = page.locator('#history');
      await expect(history.locator('img[loading="lazy"]')).toHaveCount(3);
      await expect(history.locator('img[src^="/lore-illustrations/"]')).toHaveCount(1);
      await expect(history.locator('a.connection')).toHaveCount(3);
      const scenes = await history.locator('li').evaluateAll(items => items.map(item => ({
        source: item.querySelector('a')?.getAttribute('href'),
        quote: item.querySelector('blockquote')?.getAttribute('cite'),
      })));
      const numbers = scenes.map(({ source, quote }) => {
        expect(source).toMatch(/^\/sessions\/session-\d+\/#scene-/);
        expect(quote).toBe(source);
        return Number(source!.match(/session-(\d+)/)![1]);
      });
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
});

test('Dax gets the first report and can choose to read the other accounts', async ({ page }) => {
  await page.goto('/play/#reference');
  const entry = page.locator('details[name="character-reference"]').filter({ hasText: 'Dax’s notes' });
  await entry.locator('summary').click();
  await expect(entry).toContainText('at least seven');
  await expect(entry).toContainText('Sage and the sentry on the tower');
  await expect(entry).not.toContainText(/three counts|ogres/i);
  await entry.locator('a[href="/characters/dax/#knowledge"]').click();
  const knowledge = page.locator('#knowledge');
  await expect(knowledge).toBeInViewport();
  await expect(knowledge.locator('a[href="/sessions/session-10/#scene-the-northeast-tower"]')).toBeVisible();
  await expect(knowledge.locator('.knowledge-list')).not.toContainText(/three counts|ogres/i);
  const fullAccount = knowledge.locator('a[href="/evidence/#shrine-counts"]');
  await expect(fullAccount).toBeHidden();
  await knowledge.locator('summary').click();
  await fullAccount.click();
  await expect(page.locator('#shrine-counts')).toBeInViewport();
});

test('the illustrated private offer goes to its precise source', async ({ page }) => {
  await page.goto('/characters/dax/');
  const history = page.locator('#history');
  await expect(history.locator('a[href="/npcs/norbus-ithermel/"]')).toBeVisible();
  await history.getByRole('link', { name: /A private offer/ }).click();
  await expect(page).toHaveURL('/sessions/session-7/#scene-s09baa7db28');
  await expect(page.locator('#scene-s09baa7db28')).toHaveCount(1);
});
