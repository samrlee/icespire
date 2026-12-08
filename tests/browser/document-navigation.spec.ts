import { test, expect } from '@playwright/test';

for (const javaScriptEnabled of [true, false]) {
  test.describe(`document navigation with JavaScript ${javaScriptEnabled ? 'enabled' : 'disabled'}`, () => {
    test.use({ javaScriptEnabled, reducedMotion: 'reduce' });
    test.beforeEach(async ({ page }) => {
      await page.route('https://**', route => route.abort());
    });

    test('campaign sections remain reachable in a compact phone disclosure', async ({ page, isMobile }) => {
      await page.goto('/campaign/');
      const disclosure = page.locator('.doc-toc-mobile');
      const navigation = page.getByRole('navigation', { name: 'On this page', exact: true });
      if (isMobile) {
        await expect(disclosure).toBeVisible();
        await expect(disclosure).not.toHaveAttribute('open', '');
        await expect(navigation).toHaveCount(0);
        expect((await disclosure.boundingBox())!.height).toBeLessThan(80);
        // The disclosure precedes the campaign snapshot and works with native
        // touch interaction even when JavaScript cannot run.
        expect(await disclosure.evaluate(element => !!(
          element.compareDocumentPosition(document.querySelector('.current-state')!) & Node.DOCUMENT_POSITION_FOLLOWING
        ))).toBe(true);
        await disclosure.locator('summary').tap();
      } else {
        await expect(disclosure).toBeHidden();
      }
      await expect(navigation).toHaveCount(1);
      await expect(navigation).toBeVisible();
      const openThreads = navigation.getByRole('link', { name: 'Open threads', exact: true });
      await openThreads.focus();
      await openThreads.press('Enter');
      await expect(page).toHaveURL(/\/campaign\/#open-threads$/);
      await expect(page.locator('#open-threads')).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });

    test('recaps open directly at cited scenes without reading controls', async ({ page }) => {
      const fragment = '#scene-sa6a70d9cc0';
      await page.goto(`/sessions/session-9/${fragment}`);
      await expect(page.locator(fragment)).toBeInViewport();
      await expect(page.getByText(/bookmark|jump to:|jump within this recap|remember my place/i)).toHaveCount(0);
    });
  });
}
