import type { Point, Scene, Token } from './battle-scene.ts';

// Calibrated pitches can be fractional. Resolve exact boundary ties toward
// the right or bottom even when a calculation lands just below the line.
const epsilon = 1e-9;

export function tokenDiameter(token: Token, scene: Scene): number {
  if (token.squares && scene.scale?.kind === 'grid') return token.squares * scene.scale.pixels * 0.93;
  return token.size ?? scene.size;
}

// Grow toward the lower right from the original cell. On returning to an
// odd span (including a custom diameter), use that same cell, so repeated
// changes between 1 × 1 and 2 × 2 don't walk the piece across the map.
export function resizeToken(token: Token, size: Pick<Token, 'size' | 'squares'>,
  scene: Scene, width: number, height: number): Token {
  const resized = { ...token, size: size.size, squares: size.squares };
  if (resized.squares) {
    resized.size = scene.scale?.kind === 'grid'
      ? Math.round(tokenDiameter(resized, scene)) : scene.size * resized.squares;
  }
  const grid = scene.scale;
  if (grid?.kind === 'grid' && grid.snap && (token.squares || resized.squares)) {
    const offset = (token.squares ?? 1) % 2 === 0 ? grid.pixels / 2 : 0;
    const anchor = { x: token.x - offset, y: token.y - offset };
    Object.assign(resized, tokenDestination(anchor, resized, scene, width, height));
  }
  return resized;
}

export function tokenDestination(point: Point, token: Token | undefined, scene: Scene,
  width: number, height: number): Point {
  const { scale } = scene;
  if (scale?.kind !== 'grid' || !scale.snap) {
    return { x: Math.max(0, Math.min(width - 1, point.x)), y: Math.max(0, Math.min(height - 1, point.y)) };
  }
  const { origin, pixels } = scale;
  const span = token?.squares ?? 1;
  // Snap the top-left cell of the footprint. Its centre lands on a grid
  // intersection for even spans and in the middle of a cell for odd ones.
  function center(value: number, offset: number, extent: number) {
    const first = Math.ceil(-offset / pixels - epsilon);
    const last = Math.floor((extent - offset) / pixels + epsilon) - span;
    if (last < first) return extent / 2;
    const cell = Math.round((value - offset) / pixels - span / 2 + epsilon);
    return offset + (Math.max(first, Math.min(last, cell)) + span / 2) * pixels;
  }
  return { x: center(point.x, origin.x, width), y: center(point.y, origin.y, height) };
}

export function hitToken(point: Point, scene: Scene): Token | undefined {
  const { tokens, scale } = scene;
  // Give a direct portrait hit priority over the corners of a larger token,
  // preserving the topmost token within each pass.
  const hit = tokens.findLast(t => Math.hypot(point.x - t.x, point.y - t.y) <= tokenDiameter(t, scene) / 2);
  if (hit || scale?.kind !== 'grid' || !scale.snap) return hit;
  const { origin, pixels } = scale;
  const column = Math.floor((point.x - origin.x) / pixels + epsilon);
  const row = Math.floor((point.y - origin.y) / pixels + epsilon);
  function occupies(cell: number, center: number, offset: number, span: number) {
    const start = (center - offset) / pixels - span / 2;
    const first = Math.round(start);
    // A token placed with snapping disabled may no longer align with the grid.
    return Math.abs(start - first) <= epsilon && cell >= first && cell < first + span;
  }
  return tokens.findLast(t => {
    const span = t.squares ?? 1;
    return occupies(column, t.x, origin.x, span) && occupies(row, t.y, origin.y, span);
  });
}
