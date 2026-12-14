import type { Fog, Point, Scale } from './battle-scene.ts';

export type FogTool = 'area' | 'tiles' | 'brush' | 'box';
type Grid = Extract<Scale, { kind: 'grid' }>;
type Span = (left: number, top: number, right: number, bottom: number) => void;

// Keep endpoints in cells with at least one visible pixel. On the standard
// sheets the 42nd row ends at 1837.818px, which rounds to the full height.
function gridPoint(point: Point, { origin, pixels }: Grid, width: number, height: number): Point {
  function axis(value: number, start: number, length: number) {
    const position = (Math.max(0, Math.min(length, value)) - start) / pixels;
    const index = Math.floor(position);
    if (Math.round(start + index * pixels) >= length) return index - 1e-7;
    if (Math.round(start + (index + 1) * pixels) <= 0) return index + 1;
    return position;
  }
  return { x: axis(point.x, origin.x, width), y: axis(point.y, origin.y, height) };
}

// Both end cells are included. Count cells before clipping the edge tiles,
// since the visible pixel width can be smaller than the calibrated pitch.
export function tileArea(points: Point[], scale: Scale | undefined, width: number, height: number) {
  if (!points.length || scale?.kind !== 'grid' || !(scale.pixels >= 1)) return;
  const a = gridPoint(points[0], scale, width, height);
  const b = gridPoint(points[points.length - 1], scale, width, height);
  const x = Math.floor(Math.min(a.x, b.x)), y = Math.floor(Math.min(a.y, b.y));
  const endX = Math.floor(Math.max(a.x, b.x)) + 1, endY = Math.floor(Math.max(a.y, b.y)) + 1;
  const { origin, pixels } = scale;
  const left = Math.max(0, Math.round(origin.x + x * pixels));
  const top = Math.max(0, Math.round(origin.y + y * pixels));
  const right = Math.min(width, Math.round(origin.x + endX * pixels));
  const bottom = Math.min(height, Math.round(origin.y + endY * pixels));
  if (left >= right || top >= bottom) return;
  return { left, top, right, bottom, columns: endX - x, rows: endY - y };
}

// Follow the pointer through grid crossings, including between widely spaced
// events. An exact corner crossing steps diagonally, leaving side rooms dark.
function tiles(points: Point[], size: number, grid: Grid, span: Span) {
  const { pixels, origin } = grid;
  const reach = Math.floor(size / 2);
  function stamp(x: number, y: number) {
    for (let row = y - reach; row <= y + reach; row++) {
      span(origin.x + (x - reach) * pixels, origin.y + row * pixels,
        origin.x + (x + reach + 1) * pixels, origin.y + (row + 1) * pixels);
    }
  }
  let a = points[0];
  let x = Math.floor(a.x), y = Math.floor(a.y);
  stamp(x, y);
  for (let i = 1; i < points.length; i++) {
    const b = points[i];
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
  if (tool === 'area') {
    const area = tileArea(points, scale, width, height);
    if (!area) return [];
    const { left, top, right, bottom } = area;
    return [{ x: left, y: top, width: right - left, height: bottom - top, reveal }];
  }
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
    return rows.values().next().value ?? [];
  }
  if (tool === 'tiles' && scale?.kind === 'grid' && scale.pixels >= 1) {
    tiles(points.map(p => gridPoint(p, scale, width, height)), size, scale, span);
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
