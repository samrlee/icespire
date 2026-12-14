import { expect, test } from '@playwright/test';
import { settledScroll, touchGesture } from './touch';

test.use({ reducedMotion: 'reduce' });

test('the graph uses seals and small portraits, leaving the unseen dragon unillustrated', async ({ page }) => {
  await page.goto('/graph/');
  const graph = page.locator('#graph-svg');
  await expect(graph.locator('.g-node.party .party-seal')).toHaveCount(1);
  const factions = graph.locator('.g-node.faction');
  await expect(graph.locator('[data-node="faction:gnomengarde"] .faction-emblem')).toHaveCount(1);
  await expect(factions.locator('.faction-emblem')).toHaveCount(await factions.count());
  const dragon = graph.locator('.g-node.npc[data-node="npc:the-white-dragon"]');
  await expect(dragon).toHaveCount(1);
  await expect(dragon.locator('image')).toHaveCount(0);
  await expect(graph.locator('[data-node="npc:adabra-gwynn"] image')).toHaveCount(1);
  const portraits = graph.locator('.g-node.npc image');
  await expect(portraits).toHaveCount(await page.locator('.rollcall-list a img').count());
  for (const href of await portraits.evaluateAll(images => images.map(image => image.getAttribute('href')))) {
    expect(href).toMatch(/^\/portraits\/[^/]+-128\.webp$/);
  }
});

test('the party seal opens the roster and highlights ties without motion when requested', async ({ page, isMobile }) => {
  await page.goto('/graph/');
  const seal = isMobile ? page.getByRole('button', { name: 'Show party connections' }) : page.locator('.g-node.party');
  await seal.focus();
  await page.keyboard.press('Enter');
  const detail = page.locator('#graph-panel-detail');
  await expect(detail.locator('.graph-detail-art .party-seal')).toBeVisible();
  await expect(detail.getByRole('link', { name: 'Full roster →' })).toHaveAttribute('href', '/characters/');
  await expect(detail.locator('.party-seal .flame')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.g-edge.lit:not(.member)')).toHaveCount(await page.locator('.g-node:not(.party)').count());
  await expect(page.locator('.g-edge.lit.member')).toHaveCount(0);
  await expect(page.locator('.g-edge.lit').first()).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(seal).toBeFocused();
});

test('only the selected connections animate, and only once', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The inline drawing is collapsed on phones.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/graph/');
  await page.locator('.g-node[data-node="faction:gnomengarde"] .g-hit').click();
  const trace = page.locator('.g-edge.lit:not(.member)');
  await expect(trace).toHaveCSS('animation-name', 'trace-tie');
  await expect(trace).toHaveCSS('animation-iteration-count', '1');
  await expect(page.locator('.g-edge:not(.lit)').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.g-edge.lit.member').first()).toHaveCSS('animation-name', 'trace-membership');
});

test('faction cards support arrow keys and restore focus after inspecting ties', async ({ page, isMobile }) => {
  await page.goto('/graph/');
  const cards = page.locator('#faction-cards > .rollcall-group');
  const headings = cards.locator('.rollcall-head a');
  await expect(headings).toHaveCount(await page.locator('#graph-svg .g-node.faction').count());
  if (isMobile) {
    await expect(page.locator('#graph-canvas')).toBeHidden();
    const previous = page.getByRole('button', { name: 'Previous faction' });
    await expect(previous).toBeDisabled();
    await page.getByRole('button', { name: 'Next faction' }).tap();
    await expect(previous).toBeEnabled();
    await previous.tap();
    await expect(previous).toBeDisabled();
  }
  await headings.first().press('ArrowRight');
  await expect(headings.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(headings.first()).toBeFocused();
  const ties = cards.locator('button[data-view-ties="faction:gnomengarde"]');
  await expect(ties).toBeVisible();
  await ties.press('ArrowRight');
  await expect(cards.nth(1).locator('button[data-view-ties]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(ties).toBeFocused();
  await page.keyboard.press('Enter');
  const detail = page.locator('#graph-panel-detail');
  await expect(detail.locator('.graph-detail-art .faction-emblem')).toBeVisible();
  await expect(detail.locator('#graph-detail-title')).toHaveText('Gnomengarde');
  await expect(detail.locator('#graph-detail-title')).toBeFocused();
  if (isMobile) await expect(page.locator('#graph-canvas')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await expect(ties).toBeFocused();
});

test('a native swipe reveals the next faction without following a link', async ({ page, browserName, isMobile }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Native touch injection requires mobile Chromium.');
  await page.goto('/graph/');
  const track = page.locator('#faction-cards');
  const headings = track.locator('.rollcall-head a');
  await headings.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await settledScroll(page);
  const box = (await track.boundingBox())!;
  const title = (await headings.first().boundingBox())!;
  const y = title.y + title.height / 2;
  const session = await page.context().newCDPSession(page);
  await touchGesture(page, session, [{ from: { x: box.x + box.width - 32, y }, to: { x: box.x + 32, y } }]);
  await expect(headings.nth(1)).toBeInViewport({ ratio: .95 });
  await expect(headings.first()).not.toBeInViewport();
  await expect(page).toHaveURL('/graph/');
  expect(Math.abs(await settledScroll(page) - before)).toBeLessThan(2);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the roll call keeps ordinary faction and member links', async ({ page }) => {
    await page.goto('/graph/');
    const cards = page.locator('#faction-cards > .rollcall-group');
    await expect(cards.locator('button[data-view-ties]:visible')).toHaveCount(0);
    const gnomes = cards.filter({ has: page.locator('.rollcall-head a[href="/factions/gnomengarde/"]') });
    await expect(gnomes.locator('.rollcall-head a')).toBeVisible();
    await gnomes.locator('.rollcall-list a[href="/npcs/king-korboz/"]').click();
    await expect(page).toHaveURL('/npcs/king-korboz/');
    await page.goBack();
    await gnomes.locator('.rollcall-head a').click();
    await expect(page).toHaveURL('/factions/gnomengarde/');
  });
});
