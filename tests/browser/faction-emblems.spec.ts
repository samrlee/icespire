import { expect, test } from '@playwright/test';

const factions = ['gnomengarde', 'orc-raiders', 'the-zhentarim', 'wererats'];
const emblem = 'svg.faction-emblem[aria-hidden="true"]';

test('the Codex pairs each faction with an emblem and illustrated lore with responsive thumbnails', async ({ page }) => {
  await page.goto('/codex/');
  for (const id of factions) {
    const panel = page.locator('.faction-panel').filter({ has: page.locator(`a[href="/factions/${id}/"]`) });
    await expect(panel.locator(emblem)).toBeVisible();
  }

  const thumbnails = page.locator('.faction-panel.sidebar img');
  await expect(thumbnails.first()).toBeVisible();
  for (const image of await thumbnails.all()) {
    await expect(image).toHaveAttribute('srcset', /\/lore-illustrations\/\S+ \d+w/);
    await expect(image).toHaveAttribute('sizes', /\S/);
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await image.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('/lore-illustrations/');
  }
});

test('faction pages link only recorded members and respect reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/npcs/');
  // The directory stores explicit faction IDs separately from free-form affiliations.
  const directory = await page.locator('#npc-directory > li').evaluateAll(rows => rows.map(row => ({
    faction: row.getAttribute('data-faction'),
    href: row.querySelector<HTMLAnchorElement>('.npc-name a')!.pathname,
    portrait: !!row.querySelector('img'),
  })));

  for (const id of factions) {
    await page.goto(`/factions/${id}/`);
    const badge = page.locator(`.faction-heading ${emblem}`);
    await expect(badge).toBeVisible();
    expect(await badge.evaluate(svg => svg.getAnimations({ subtree: true }).length)).toBe(0);

    const members = directory.filter(npc => npc.faction === id);
    const profiles = page.locator('.faction-people a[href^="/npcs/"]:not([href="/npcs/"])');
    expect(await profiles.evaluateAll(links => links.map(link => link.getAttribute('href')).sort()))
      .toEqual(members.map(npc => npc.href).sort());
    for (const member of members.filter(npc => npc.portrait)) {
      const image = page.locator(`.faction-people a[href="${member.href}"] img`);
      await expect(image).toBeVisible();
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    if (id === 'gnomengarde') {
      await page.locator('.faction-people a[href="/npcs/queen-gnerkli/"] img').click();
      await expect(page).toHaveURL('/npcs/queen-gnerkli/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Queen Gnerkli');
    }
  }
});
