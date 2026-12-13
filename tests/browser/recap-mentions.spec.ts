import { test, expect } from '@playwright/test';

test.use({ javaScriptEnabled: false, reducedMotion: 'reduce' });
for (const [profile, newest, title, date] of [
  ['/characters/dax/', '/sessions/session-10/', 'A Deed', 'Dec 7, 2026'],
  ['/npcs/holia-thornton/', '/sessions/session-9/', 'An Alibi', 'Sep 18, 2026'],
]) {
  test(`${profile} links to mentioned recaps without JavaScript`, async ({ page }) => {
    await page.route('https://**', route => route.abort());
    await page.goto(profile);
    const section = page.getByRole('region', { name: 'Mentioned in recaps' });
    await expect(section).toBeVisible();
    const links = section.locator('ul > li > a');
    await expect(links.first()).toHaveAttribute('href', newest);
    const cover = links.first().locator('img');
    await expect(cover).toHaveAttribute('alt', '');
    await expect(cover).toHaveAttribute('loading', 'lazy');
    const coverPath = await cover.getAttribute('src');
    await expect(cover).toHaveAttribute('src', /^\/session-covers\/[^/]+-480\.webp$/);
    await expect(section).toContainText(date);
    const texts = await links.allTextContents();
    const numbers = texts.map(text => Number(text.match(/Session (\d+)/)?.[1]));
    expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Exercise native no-script navigation without pointer stability polling
    // on a below-the-fold, wrapping link in mobile browser emulation.
    await links.first().focus();
    await expect(links.first()).toBeFocused();
    await links.first().press('Enter');
    await expect(page).toHaveURL(newest);
    await expect(page.locator('h1')).toContainText(title);
    expect(await page.locator('.session-cover img').getAttribute('srcset')).toContain(coverPath);
  });
}

test.describe('illustrated profile histories', () => {
  test.use({ javaScriptEnabled: true, viewport: { width: 320, height: 740 } });

  test('narrow histories preserve scene targets and keep print text-only', async ({ page }) => {
    await page.goto('/characters/sage/');
    const section = page.getByRole('region', { name: 'Mentioned in recaps' });
    await section.scrollIntoViewIfNeeded();
    const mark = section.locator('.mention-mark').first();
    await expect(mark).toBeVisible();
    await expect(mark).not.toHaveClass(/traced/);
    expect(await section.evaluate(list => {
      const links = Array.from(list.querySelectorAll('a'));
      return links.every(link => link.getBoundingClientRect().height >= 44)
        && document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);
    const scene = section.locator('.recap-scenes a').first();
    const href = (await scene.getAttribute('href'))!;
    await page.emulateMedia({ media: 'print' });
    await expect(mark).toBeHidden();
    await expect(section.locator('img').first()).toBeHidden();
    await expect(scene).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    await scene.click();
    await expect(page).toHaveURL(href);
    await expect(page.locator(new URL(page.url()).hash)).toHaveCount(1);
  });

  test('chapter emblems illuminate once while covers stay still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/npcs/phantom/');
    const entry = page.locator('.recap-mentions li').first();
    await entry.scrollIntoViewIfNeeded();
    const mark = entry.locator('.mention-mark');
    await expect(mark).toHaveClass(/traced/);
    expect(await mark.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('mention-light');
    expect(await mark.evaluate(el => getComputedStyle(el, '::before').animationIterationCount)).toBe('1');
    await expect(entry.locator('img')).toHaveCSS('animation-name', 'none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => mark.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
  });
});
