import type { Fog, Point, Scale } from './battle-scene.ts';

export type FogTool = 'tiles' | 'brush' | 'box';
type Span = (left: number, top: number, right: number, bottom: number) => void;

// Follow the pointer through grid crossings, including between widely spaced
// events. An exact corner crossing steps diagonally, leaving side rooms dark.
function tiles(points: Point[], size: number, grid: Extract<Scale, { kind: 'grid' }>, span: Span) {
  const { pixels, origin } = grid;
  const reach = Math.floor(size / 2);
  const cell = (p: Point) => ({ x: (p.x - origin.x) / pixels, y: (p.y - origin.y) / pixels });
  function stamp(x: number, y: number) {
    for (let row = y - reach; row <= y + reach; row++) {
      span(origin.x + (x - reach) * pixels, origin.y + row * pixels,
        origin.x + (x + reach + 1) * pixels, origin.y + (row + 1) * pixels);
    }
  }
  let a = cell(points[0]);
  let x = Math.floor(a.x), y = Math.floor(a.y);
  stamp(x, y);
  for (let i = 1; i < points.length; i++) {
    const b = cell(points[i]);
    const dx = b.x - a.x, dy = b.y - a.y;
    const endX = Math.floor(b.x), endY = Math.floor(b.y);
    while (x !== endX || y !== endY) {
      const tx = x === endX ? Infinity : ((dx > 0 ? x + 1 : x) - a.x) / dx;
      const ty = y === endY ? Infinity : ((dy > 0 ? y + 1 : y) - a.y) / dy;
      if (tx <= ty + 1e-10) x += Math.sign(dx);
      if (ty <= tx + 1e-10) y += Math.sign(dy);
      stamp(x, y);
    }
    a = b;
  }
}

// A moving circle sweeps a strip with round ends. Intersect each pixel row
// with the two parallel edges, clamping to the end circles past either tip.
function brush(points: Point[], radius: number, span: Span) {
  const chord = (dy: number) => Math.sqrt(Math.max(0, radius * radius - dy * dy));
  for (let i = points.length === 1 ? 0 : 1; i < points.length; i++) {
    let a = points[i - 1] ?? points[i], b = points[i];
    if (a.y > b.y || (a.y === b.y && a.x > b.x)) [a, b] = [b, a];
    const dx = b.x - a.x, dy = b.y - a.y;
    const slope = dy ? dx / dy : 0;
    const offset = dy ? radius * dx / Math.hypot(dx, dy) : 0;
    for (let y = Math.round(a.y - radius); y < Math.round(b.y + radius); y++) {
      const center = y + 0.5;
      const left = Math.max(a.y, Math.min(b.y, center - offset));
      const right = Math.max(a.y, Math.min(b.y, center + offset));
      span(a.x + (left - a.y) * slope - chord(center - left), y,
        b.x + (right - b.y) * slope + chord(center - right), y + 1);
    }
  }
}

// Keep the existing whole-pixel save format. A stroke is one edit even when
// it contains many separate runs of tiles or pixels on the same row.
export function fogStroke(tool: FogTool, points: Point[], size: number, reveal: boolean,
  scale: Scale | undefined, width: number, height: number): Fog[] {
  if (!points.length) return [];
  const rows = new Map<number, Fog[]>();
  const span: Span = (left, top, right, bottom) => {
    let x = Math.max(0, Math.round(left));
    let end = Math.min(width, Math.round(right));
    const y = Math.max(0, Math.round(top));
    const h = Math.min(height, Math.round(bottom)) - y;
    if (x >= end || h <= 0) return;
    const row = rows.get(y) ?? [];
    let joined: Fog | undefined;
    for (let i = row.length - 1; i >= 0; i--) {
      const r = row[i];
      if (r.x > end || r.x + r.width < x) continue;
      if (r.x <= x && r.x + r.width >= end) return;
      x = Math.min(x, r.x);
      end = Math.max(end, r.x + r.width);
      if (joined) row.splice(i, 1);
      else joined = r;
    }
    if (joined) {
      joined.x = x;
      joined.width = end - x;
    } else {
      row.push({ x, y, width: end - x, height: h, reveal });
      rows.set(y, row);
    }
  };

  if (tool === 'box') {
    const a = points[0], b = points[points.length - 1];
    span(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y));
    if (rows.size) return rows.values().next().value!;
    points = [a];
  }
  if (tool !== 'brush' && scale?.kind === 'grid' && scale.pixels >= 1) {
    // The right and bottom edges belong to the last on-map cells.
    const bounded = points.map(p => ({
      x: Math.max(0, Math.min(width - 1e-7, p.x)), y: Math.max(0, Math.min(height - 1e-7, p.y)),
    }));
    tiles(bounded, tool === 'tiles' ? size : 1, scale, span);
  } else {
    brush(points, Math.max(1, tool === 'brush' ? size / 2 : width / 120), span);
  }

  // Adjacent rows with identical extents collapse to one rectangle.
  const result: Fog[] = [];
  const last = new Map<number, Fog>();
  for (const y of [...rows.keys()].sort((a, b) => a - b)) {
    for (const rect of rows.get(y)!) {
      const above = last.get(rect.x);
      if (above && above.y + above.height === y && above.width === rect.width) above.height += rect.height;
      else {
        result.push(rect);
        last.set(rect.x, rect);
      }
    }
  }
  return result;
}
