import { expect, type CDPSession, type Page } from '@playwright/test';

async function frame(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
}

// This uses Chromium's native input pipeline. dispatchEvent(PointerEvent) never
// asks the browser to scroll, suppress a click, cancel a pointer, or page-zoom.
export async function touchGesture(page: Page, session: CDPSession, contacts: Array<{
  from: { x: number; y: number }; to: { x: number; y: number };
}>) {
  const points = (progress: number) => contacts.map((contact, id) => ({
    id: id + 1,
    x: contact.from.x + (contact.to.x - contact.from.x) * progress,
    y: contact.from.y + (contact.to.y - contact.from.y) * progress,
  }));
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
  try {
    for (let step = 1; step <= 12; step++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(step / 12) });
      await frame(page);
    }
    // End at rest rather than deliberately flinging a long document.
    await frame(page);
    await frame(page);
  } finally {
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

export async function settledScroll(page: Page) {
  let previous = Number.NaN;
  let stable = 0;
  await expect.poll(async () => {
    const current = await page.evaluate(() => scrollY);
    stable = Math.abs(current - previous) < .5 ? stable + 1 : 0;
    previous = current;
    return stable;
  }, { intervals: [16, 32, 64], timeout: 5_000 }).toBeGreaterThanOrEqual(3);
  return previous;
}
