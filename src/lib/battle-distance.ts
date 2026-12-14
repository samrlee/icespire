import type { Line, Point, Scale } from './battle-scene.ts';

type Measurement = { length: number; squares?: number; units: string };

export function measurePath(points: readonly Point[], scale: Scale): Measurement {
  let pixels = 0;
  let squares = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = Math.abs(points[i].x - points[i - 1].x);
    const dy = Math.abs(points[i].y - points[i - 1].y);
    if (scale.kind === 'bar') {
      pixels += Math.hypot(dx, dy);
    } else {
      // Standard 5e movement charges one square for a diagonal step. Keep
      // partial legs when drawing freely so extra waypoints don't change cost.
      const span = Math.max(dx, dy);
      if (scale.snap) squares += Math.round(span / scale.pixels);
      else pixels += span;
    }
  }
  if (scale.kind === 'bar') return { length: pixels / scale.pixels * scale.length, units: scale.units };
  if (!scale.snap) squares = Math.round(pixels / scale.pixels);
  return { length: squares * scale.length, squares, units: 'ft' };
}

export function formatDistance({ length, units, squares }: Measurement): string {
  const value = Number(length.toFixed(2)) + ' ' + units;
  return squares === undefined ? value : value + ' · ' + squares + (squares === 1 ? ' square' : ' squares');
}

export function distance({ start, end }: Line, scale: Scale): string {
  return formatDistance(measurePath([start, end], scale));
}
