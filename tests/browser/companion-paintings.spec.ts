import { expect, test } from '@playwright/test';

const moments = [
  ['facktore-takes-flight', 2, 'scene-s079c229890'],
  ['adabras-note', 5, 'scene-s3b523e72cc'],
  ['zeleen-marks-the-map', 10, 'scene-the-price-of-leaving'],
] as const;

test('each companion painting cites the same scene on its share page and in its recap', async ({ page }) => {
  for (const [id, session, scene] of moments) {
    const original = `/images/moments/${id}.webp`;
    const source = `/sessions/session-${session}/#${scene}`;
    const address = `/gallery/${id}/`;
    await page.goto(address);
    const link = page.locator('.gallery-full');
    await expect(link).toHaveAttribute('href', original);
    await expect(link).toHaveAttribute('data-share', address);
    await expect(link).toHaveAttribute('data-credit', /AI-generated/);
    await expect(link.locator('img')).toHaveAttribute('alt', /\S/);
    await expect(page.locator('figcaption a').first()).toHaveAttribute('href', source);
    await page.goto(source);
    await expect(page.locator('.recap-scene-anchor:target')).toHaveAttribute('id', scene);
    const painting = page.locator(`#session-paintings-track a[href="${original}"]`);
    await expect(painting).toHaveAttribute('data-scene', source);
  }
});

test('the catch-up storybook only embeds artwork published by the selected ending', async ({ page }) => {
  await page.goto('/catch-up/session-5/');
  const works = await page.locator('template[data-story-paintings]').evaluateAll(templates =>
    templates.flatMap(node => Array.from((node as HTMLTemplateElement).content.querySelectorAll('a'),
      link => link.getAttribute('href'))));
  expect(works).toContain('/images/moments/facktore-takes-flight.webp');
  expect(works).toContain('/images/moments/adabras-note.webp');
  expect(works).not.toContain('/images/moments/zeleen-marks-the-map.webp');
});
