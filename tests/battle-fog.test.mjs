import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fogStroke } from '../src/lib/battle-fog.ts';
import { visible } from '../src/lib/battle-scene.ts';

const point = (x, y) => ({ x, y });
const grid = { kind: 'grid', origin: point(0, 0), pixels: 10, length: 5, snap: false };
const tileStroke = (points, size = 1, scale = grid) => fogStroke('tiles', points, size, true, scale, 100, 80);

test('tile clicks use the calibrated grid even with token snapping off, including partial edge cells', () => {
  const offset = { ...grid, origin: point(24, 22) };
  assert.deepEqual(tileStroke([point(1, 1)], 1, offset), [{ x: 0, y: 0, width: 4, height: 2, reveal: true }]);
  assert.deepEqual(tileStroke([point(100, 80)]), [{ x: 90, y: 70, width: 10, height: 10, reveal: true }]);
  assert.deepEqual(tileStroke([point(35, 44)], 3), [{ x: 20, y: 30, width: 30, height: 30, reveal: true }]);
  assert.deepEqual(tileStroke([point(2, 1)], 5), [{ x: 0, y: 0, width: 30, height: 30, reveal: true }]);
});

test('sparse tile drags fill fractional grid cells without seams or duplicate passes', () => {
  const scale = { ...grid, pixels: 10.65 };
  const points = [point(4, 5), point(92, 5), point(44, 5)];
  assert.deepEqual(tileStroke(points, 1, scale), [{ x: 0, y: 0, width: 96, height: 11, reveal: true }]);
});

test('a diagonal tile stroke leaves corner neighbors hidden and follows turns', () => {
  const path = [point(45, 45), point(5, 5), point(5, 45)];
  const fog = tileStroke(path);
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 5; column++) {
      assert.equal(visible(point(column * 10 + 5, row * 10 + 5), fog), column === 0 || column === row);
    }
  }
});

test('brush follows sparse turns with round ends, clips to the board, and never paints a pixel twice', () => {
  const path = [point(0, 5), point(36, 5), point(14, 33), point(14, 44), point(14, 33), point(36, 5)];
  const fog = fogStroke('brush', path, 10, false, undefined, 40, 40);
  const pixels = new Uint8Array(40 * 40);
  for (const { x, y, width, height, reveal } of fog) {
    assert.ok([x, y, width, height].every(Number.isInteger));
    assert.ok(!reveal && x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 40 && y + height <= 40);
    for (let row = y; row < y + height; row++) {
      for (let col = x; col < x + width; col++) pixels[row * 40 + col]++;
    }
  }
  // Independent reference: each pixel centre should be within one radius of the path.
  for (let i = 0; i < pixels.length; i++) {
    const x = i % 40 + 0.5, y = Math.floor(i / 40) + 0.5;
    const touched = path.slice(1).some((b, j) => {
      const a = path[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - a.x - dx * t, y - a.y - dy * t) < 5;
    });
    assert.equal(pixels[i], Number(touched), `pixel ${x}, ${y}`);
  }
});

test('box preserves exact drag bounds and a click alone still paints', () => {
  const a = point(30, 30);
  assert.deepEqual(fogStroke('box', [a, point(35, 35), point(2, 4)], 5, false, grid, 100, 80),
    [{ x: 2, y: 4, width: 28, height: 26, reveal: false }]);
  assert.deepEqual(fogStroke('box', [a, a], 5, true, grid, 100, 80), tileStroke([a]));
  const stamp = fogStroke('box', [a], 5, true, undefined, 100, 80);
  assert.ok(visible(a, stamp));
  assert.ok(!visible(point(35, 35), stamp));
});
