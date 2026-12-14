import { minimizeMotion } from '../scripts/motion';
import type { Point } from './battle-scene';

export type Cue = { control: HTMLElement } | { tap: Point } |
  { from: Point; to: Point; drag: (point: Point) => void };

// The pointer is an overlay on the DM page, never part of either map.
// Use the live control positions since the toolbar changes as we go.
export async function demonstrate(cues: Cue[], board: HTMLCanvasElement, signal: AbortSignal) {
  const pointer = document.getElementById('battle-pointer')!;
  const origin = document.getElementById('battle-guide-action')!.getBoundingClientRect();
  let position = { x: origin.left + origin.width / 2, y: origin.top + origin.height / 2 };
  const reduced = minimizeMotion();

  function tween(ms: number, draw: (progress: number) => void) {
    if (reduced) {
      draw(1);
      return;
    }
    return new Promise<void>((resolve, reject) => {
      const start = performance.now();
      function frame(time: number) {
        if (signal.aborted) return reject(signal.reason);
        const t = Math.min(1, Math.max(0, (time - start) / ms));
        draw(t * t * (3 - 2 * t));
        if (t === 1) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  function glide(element: HTMLElement, point?: Point) {
    if (!reduced) element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width * (point ? point.x / board.width : 0.5);
    const y = rect.top + rect.height * (point ? point.y / board.height : 0.5);
    const from = position;
    position = { x, y };
    return tween(420, t => {
      pointer.style.transform = 'translate(' + (from.x + t * (x - from.x)) + 'px,' +
        (from.y + t * (y - from.y)) + 'px)';
    });
  }

  function cleanup() {
    pointer.hidden = true;
    pointer.removeAttribute('data-pressed');
    document.querySelector('[data-demo-target]')?.removeAttribute('data-demo-target');
  }
  // Stop immediately, including when switching tabs suspends animation frames.
  signal.addEventListener('abort', cleanup, { once: true });
  pointer.hidden = reduced;
  try {
    for (const cue of cues) {
      signal.throwIfAborted();
      if ('control' in cue) {
        const button = cue.control;
        if (!button.getClientRects().length) continue;
        button.setAttribute('data-demo-target', '');
        await glide(button);
        pointer.toggleAttribute('data-pressed', true);
        await tween(240, () => {});
        button.click();
        if (cue !== cues.at(-1)) await tween(250, () => {});
        button.removeAttribute('data-demo-target');
      } else if ('tap' in cue) {
        await glide(board, cue.tap);
        pointer.toggleAttribute('data-pressed', true);
        await tween(320, () => {});
      } else {
        await glide(board, cue.from);
        pointer.toggleAttribute('data-pressed', true);
        const start = position;
        const rect = board.getBoundingClientRect();
        await tween(1050, t => {
          const x = (cue.to.x - cue.from.x) * t, y = (cue.to.y - cue.from.y) * t;
          pointer.style.transform = 'translate(' + (start.x + x * rect.width / board.width) + 'px,' +
            (start.y + y * rect.height / board.height) + 'px)';
          cue.drag({ x: cue.from.x + x, y: cue.from.y + y });
        });
        await tween(240, () => {});
      }
      pointer.removeAttribute('data-pressed');
    }
  } finally {
    signal.removeEventListener('abort', cleanup);
    if (!signal.aborted) cleanup();
  }
}
