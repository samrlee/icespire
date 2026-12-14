import { visible, type Camera, type Fog, type Scene } from './battle-scene.ts';
import { tokenDiameter } from './battle-token-size.ts';

type Bounds = Omit<Fog, 'reveal'>;

// Replay the saved edits in paint order. A later cover can remove an entire
// room or just a single edge, so the union of past reveals can be too large.
function visiblePixels(fog: Fog[], width: number, height: number) {
  const mask = new Uint8Array(width * height);
  for (const area of fog) {
    const left = Math.max(0, area.x);
    const right = Math.min(width, area.x + area.width);
    const bottom = Math.min(height, area.y + area.height);
    if (right <= left) continue;
    for (let y = Math.max(0, area.y); y < bottom; y++) {
      mask.fill(area.reveal ? 1 : 0, y * width + left, y * width + right);
    }
  }
  return mask;
}

// Rebuild a long brush history as disjoint reveals. Matching runs can grow
// vertically only if they touch the current row, never across a covered gap.
export function compactFog(fog: Fog[], width: number, height: number): Fog[] {
  const mask = visiblePixels(fog, width, height);
  const result: Fog[] = [];
  const byStart: Fog[] = [];
  for (let y = 0; y < height; y++) {
    const row = mask.subarray(y * width, (y + 1) * width);
    let x = row.indexOf(1);
    while (x !== -1) {
      const gap = row.indexOf(0, x);
      const end = gap === -1 ? width : gap;
      const previous = byStart[x];
      if (previous && previous.y + previous.height === y && previous.width === end - x) {
        previous.height++;
      } else {
        const run = { x, y, width: end - x, height: 1, reveal: true };
        byStart[x] = run;
        result.push(run);
      }
      x = row.indexOf(1, end);
    }
  }
  return result;
}

export function revealedBounds(fog: Fog[], width: number, height: number): Bounds | undefined {
  if (!fog.some(area => area.reveal)) return;
  const mask = visiblePixels(fog, width, height);
  // Skip covered rows in a single forward pass. The reverse search always
  // stops in this row because we already found at least one visible pixel.
  let first = mask.indexOf(1);
  if (first === -1) return;
  const top = Math.floor(first / width);
  let bottom = top, left = width, right = 0;
  while (first !== -1) {
    const start = first - first % width;
    left = Math.min(left, first - start);
    right = Math.max(right, mask.lastIndexOf(1, start + width - 1) - start + 1);
    bottom = start / width + 1;
    first = mask.indexOf(1, start + width);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function fittedCamera(bounds: Bounds | undefined, width: number, height: number): Camera {
  if (!bounds) return { x: 0, y: 0, zoom: 1 };
  const fit = Math.min(width / bounds.width, height / bounds.height);
  const zoom = Math.max(1, Math.min(8, fit * 0.85));
  const center = (start: number, size: number, extent: number) => {
    const view = extent / zoom;
    return Math.max(0, Math.min(extent - view, start + (size - view) / 2));
  };
  return { x: center(bounds.x, bounds.width, width), y: center(bounds.y, bounds.height, height), zoom };
}

const limitZoom = (zoom: number) => Math.max(1, Math.min(8, zoom));

// Saved maps may predate camera settings or contain invalid values.
export function boundedCamera(camera: unknown, width: number, height: number): Camera {
  const { x, y, zoom } = (camera ?? {}) as Camera;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(zoom)) return { x: 0, y: 0, zoom: 1 };
  const scale = limitZoom(zoom);
  const pan = (value: number, extent: number) => Math.max(0, Math.min(extent - extent / scale, value));
  return { x: pan(x, width), y: pan(y, height), zoom: scale };
}

export function anchoredZoom(camera: Camera, factor: number, anchor: { x: number; y: number },
  width: number, height: number): Camera {
  const zoom = limitZoom(camera.zoom * factor);
  // Preserve the anchor's on-screen offset until a map edge stops the pan.
  const shift = 1 - camera.zoom / zoom;
  return boundedCamera({
    x: camera.x + (anchor.x - camera.x) * shift,
    y: camera.y + (anchor.y - camera.y) * shift,
    zoom,
  }, width, height);
}

export function partyCamera(scene: Scene, width: number, height: number, fallback: Camera): Camera {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const token of scene.tokens) {
    if (!token.party || !visible(token, scene.fog)) continue;
    const radius = tokenDiameter(token, scene) / 2;
    left = Math.min(left, token.x - radius);
    right = Math.max(right, token.x + radius);
    top = Math.min(top, token.y - radius);
    bottom = Math.max(bottom, token.y + radius);
  }
  if (left === Infinity) return fallback;

  // Leave four squares of movement space around the party, even for a lone hero.
  const margin = 4 * (scene.scale?.kind === 'grid' ? scene.scale.pixels : scene.size);
  const zoom = limitZoom(Math.min(width / (right - left + 2 * margin), height / (bottom - top + 2 * margin)));
  return boundedCamera({
    x: (left + right - width / zoom) / 2,
    y: (top + bottom - height / zoom) / 2,
    zoom,
  }, width, height);
}
