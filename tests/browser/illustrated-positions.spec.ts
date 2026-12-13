import { expect, test } from '@playwright/test';
import { touchGesture } from './touch';

const painting = '/images/moments/phantom-at-the-tower.webp';
const scene = '/sessions/session-10/#scene-the-northeast-tower';
const portraits = ['sage', 'barnaby', 'bean-hootwhistle', 'dax', 'hamish', 'rut', 'thom'];

test.use({ reducedMotion: 'reduce' });

test('the homepage painting opens the party in group order, separately from the comic', async ({ page }) => {
  await page.goto('/');
  const state = page.getByRole('region', { name: 'Where we left off' });
  const trigger = state.locator('.position-scene');
  const viewer = page.locator('#art-viewer');
  const positions = await state.locator('.journal-positions p').allTextContents();
  await trigger.focus();
  await expect(state.locator('.trail-compass .needle')).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Enter');
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 8');
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', scene);
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', new URL(painting, page.url()).href);
  for (const [index, id] of portraits.entries()) {
    await page.keyboard.press('ArrowRight');
    await expect(viewer.locator('.art-profile')).toHaveAttribute('href', `/characters/${id}/`);
    await expect(viewer.locator('.art-role')).toHaveText(positions[index === 0 ? 0 : 1]);
  }
  await expect(viewer.locator('.art-caption')).toHaveText('Thom');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('a native swipe from the tower to the gatehouse changes the portrait and position', async ({ page, browserName, isMobile }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native swipe injection requires mobile Chromium.');
  await page.goto('/briefing/');
  const state = page.getByRole('region', { name: 'Where we left off' });
  const positions = await state.locator('h3').allTextContents();
  const sage = state.locator('.position-portrait').first();
  await sage.tap();
  const viewer = page.locator('#art-viewer');
  await expect(viewer.locator('.art-caption')).toHaveText('Sage');
  await expect(viewer.locator('.art-role')).toHaveText(positions[0]);
  const track = viewer.locator('.art-track');
  const box = (await track.boundingBox())!;
  const y = box.y + box.height / 2;
  const session = await page.context().newCDPSession(page);
  await touchGesture(page, session, [{ from: { x: box.x + box.width - 32, y }, to: { x: box.x + 32, y } }]);
  await expect(track.locator('img').nth(2)).toBeInViewport({ ratio: .95 });
  await expect(viewer.locator('.art-caption')).toHaveText('Barnaby');
  await expect(viewer.locator('.art-role')).toHaveText(positions[1]);
  await expect(viewer.locator('.art-profile')).toHaveAttribute('href', '/characters/barnaby/');
  const picks = viewer.getByRole('group', { name: 'Party positions' }).getByRole('button');
  await expect(picks).toHaveCount(8);
  await expect(picks.nth(2)).toHaveAttribute('aria-current', 'step');
  // Tap as soon as the next portrait is visible, even if the browser is
  // still snapping. The swipe must not undo the new selection.
  await picks.last().tap();
  await expect(viewer.locator('.art-caption')).toHaveText('Thom');
  await expect(picks.last()).toHaveAttribute('aria-current', 'step');
  await expect(track.locator('img').last()).toBeInViewport({ ratio: .99 });
  await picks.first().tap();
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', scene);
  await viewer.getByRole('button', { name: 'Close viewer' }).tap();
  await expect(sage).toBeFocused();
});

test('rotating back to a narrow screen reveals the selected shortcut', async ({ page }) => {
  const portrait = { width: 320, height: 680 };
  await page.setViewportSize(portrait);
  await page.goto('/');
  await page.locator('.position-portrait').last().click();
  const viewer = page.locator('#art-viewer');
  const selected = viewer.locator('.art-positions [aria-current]');
  await expect(selected).toBeInViewport({ ratio: .97 });
  await page.setViewportSize({ width: portrait.height, height: portrait.width });
  await expect(viewer.locator('.art-positions')).toBeHidden();
  await expect(viewer.locator('.art-caption')).toHaveText('Thom');
  await page.setViewportSize(portrait);
  await expect(selected).toHaveAccessibleName('View portrait of Thom');
  await expect(selected).toBeInViewport({ ratio: .97 });
});

test('the compass settles once and the snapshot painting stays still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const compass = page.locator('.positions-heading .needle');
  await compass.scrollIntoViewIfNeeded();
  await expect(compass).not.toHaveCSS('animation-name', 'none');
  await expect(compass).toHaveCSS('animation-iteration-count', '1');
  await expect(page.locator('.position-scene img')).toHaveCSS('animation-name', 'none');
});

test('the briefing prints the party and their location without the interactive art', async ({ page }) => {
  await page.goto('/briefing/');
  await page.emulateMedia({ media: 'print' });
  const state = page.locator('.party-positions');
  await expect(state.locator('.position-painting')).toBeHidden();
  await expect(state.locator('.position-faces').first()).toBeHidden();
  await expect(state.locator('.current-state-members').first()).toContainText('Sage');
  await expect(state.locator('.current-state-members').last()).toBeVisible();
});

test('Phantom’s profile pairs his portrait with the cited painting in one viewer', async ({ page }) => {
  await page.goto('/npcs/phantom/');
  const viewer = page.locator('#art-viewer');
  await expect(viewer).toHaveCount(1);
  await page.locator('.npc-portrait-full').click();
  await expect(viewer.locator('.art-counter')).toHaveText('1 / 2');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.art-original')).toHaveJSProperty('href', new URL(painting, page.url()).href);
  await expect(viewer.locator('.art-scene')).toHaveAttribute('href', scene);
  await expect(viewer.locator('.art-credit')).toContainText('AI-generated');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });

  test('the snapshot keeps tappable full images and direct profile links on narrow screens', async ({ page }) => {
    for (const path of ['/', '/campaign/', '/briefing/']) {
      await page.goto(path);
      const state = page.getByRole('region', { name: 'Where we left off' });
      await expect(state.locator('.position-scene')).toHaveAttribute('href', painting);
      const links = state.locator('.position-portrait');
      await expect(links).toHaveCount(portraits.length);
      expect(await links.evaluateAll(items => items.map(a => a.getAttribute('href'))))
        .toEqual(portraits.map(id => `/images/characters/${id}.webp`));
      expect(await links.evaluateAll(items => items.every(a => {
        const rect = a.getBoundingClientRect();
        return rect.width >= 44 && rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth;
      }))).toBe(true);
      if (path !== '/') {
        expect(await state.locator('.current-state-members a').evaluateAll(items => items.map(a => a.getAttribute('href'))))
          .toEqual(portraits.map(id => `/characters/${id}/`));
      }
    }
  });
});
