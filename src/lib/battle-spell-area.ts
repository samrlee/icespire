import type { Point, Scale } from './battle-scene.ts';

export type SpellShape = 'circle' | 'cone' | 'line';
export type SpellArea = {
  shape: SpellShape;
  origin: Point;
  direction: Point;
  length: number;
  width: number;
};

// Templates follow the printed scale even when movement snaps to a grid.
// A cone is as wide at its far end as it is long.
export function spellArea(shape: SpellShape, origin: Point, target: Point | undefined,
  length: number, width: number, scale?: Scale): SpellArea | undefined {
  if (!scale || (scale.kind === 'bar' && scale.units !== 'ft')) return;
  const pixels = scale.pixels / scale.length;
  const span = shape === 'line' ? width : length;
  if (!(length > 0 && span > 0 && pixels > 0 && Number.isFinite((length + span) * pixels))) return;
  let direction = { x: 1, y: 0 };
  if (shape !== 'circle') {
    if (!target) return;
    const x = target.x - origin.x;
    const y = target.y - origin.y;
    const distance = Math.hypot(x, y);
    if (!distance) return;
    direction = { x: x / distance, y: y / distance };
  }
  return { shape, origin, direction, length: length * pixels, width: span * pixels };
}

export function inSpell(area: SpellArea, point: Point) {
  const { shape, origin, direction, length, width } = area;
  const x = point.x - origin.x;
  const y = point.y - origin.y;
  // Allow for roundoff at rotated edges. The caster at the origin of a
  // directional spell is excluded, even with fractional map calibration.
  const epsilon = 1e-8;
  if (shape === 'circle') return Math.hypot(x, y) <= length + epsilon;
  const forward = x * direction.x + y * direction.y;
  const sideways = Math.abs(y * direction.x - x * direction.y);
  return forward > epsilon && forward <= length + epsilon &&
    sideways <= (shape === 'cone' ? forward : width) / 2 + epsilon;
}
