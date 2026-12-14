import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fogStroke, tileArea } from '../src/lib/battle-fog.ts';
import { visible } from '../src/lib/battle-scene.ts';

const point = (x, y) => ({ x, y });
const grid = { kind: 'grid', origin: point(0, 0), pixels: 10, length: 5, snap: false };
const tileStroke = (points, size = 1, scale = grid) => fogStroke('tiles', points, size, true, scale, 100, 80);

test('tile area fills the whole rectangle between opposite cells regardless of drag direction or detours', () => {
  for (const [a, b] of [[point(18, 29), point(33, 42)], [point(32, 21), point(11, 48)]]) {
    for (const points of [[a, point(97, 7), b], [b, a]]) {
      assert.deepEqual(tileArea(points, grid, 100, 80),
        { left: 10, top: 20, right: 40, bottom: 50, columns: 3, rows: 3 });
      for (const reveal of [true, false]) {
        assert.deepEqual(fogStroke('area', points, 5, reveal, grid, 100, 80),
          [{ x: 10, y: 20, width: 30, height: 30, reveal }]);
      }
    }
  }
});

test('tile area taps and straight drags include both endpoint cells', () => {
  const area = (...points) => fogStroke('area', points, 1, true, grid, 100, 80);
  const a = point(12, 23);
  assert.deepEqual(area(a), tileStroke([a]));
  assert.deepEqual(area(a, point(18, 29)), area(a));
  assert.deepEqual(area(a, point(40, 23)), [{ x: 10, y: 20, width: 40, height: 10, reveal: true }]);
  assert.deepEqual(area(a, point(12, 4)), [{ x: 10, y: 0, width: 10, height: 30, reveal: true }]);
  assert.deepEqual(area(point(100, 80)), tileStroke([point(100, 80)]));
});

test('offset tile areas count partial cells and round fractional grid edges only once', () => {
  const scale = { ...grid, origin: point(26, 24), pixels: 10.5 };
  const start = point(-5, 2), end = point(33, 35);
  assert.deepEqual(tileArea([start, end], scale, 100, 80),
    { left: 0, top: 0, right: 37, bottom: 45, columns: 4, rows: 5 });
  assert.deepEqual(fogStroke('area', [start, end], 1, true, scale, 100, 80),
    [{ x: 0, y: 0, width: 37, height: 45, reveal: true }]);
  assert.deepEqual(fogStroke('area', [point(45, 46), point(120, 95)], 1, false, scale, 100, 80),
    [{ x: 37, y: 45, width: 63, height: 35, reveal: false }]);
});

test('the standard encounter grid has no invisible 43rd row at the bottom edge', () => {
  const scale = { ...grid, pixels: 2888 / 66 };
  const corner = point(2888, 1838);
  assert.deepEqual(tileArea([point(0, 0), corner], scale, 2888, 1838),
    { left: 0, top: 0, right: 2888, bottom: 1838, columns: 66, rows: 42 });
  for (const tool of ['area', 'tiles']) {
    assert.deepEqual(fogStroke(tool, [corner], 1, true, scale, 2888, 1838),
      [{ x: 2844, y: 1794, width: 44, height: 44, reveal: true }]);
  }
  const offset = { ...grid, origin: point(0.25, 0.15) };
  assert.deepEqual(tileArea([point(0, 0), point(100, 80)], offset, 100, 80),
    { left: 0, top: 0, right: 100, bottom: 80, columns: 10, rows: 8 });
});

test('tile area needs a point and a usable grid', () => {
  assert.deepEqual(fogStroke('area', [], 1, true, grid, 100, 80), []);
  for (const scale of [undefined, { kind: 'bar', pixels: 10, length: 5, units: 'ft' }, { ...grid, pixels: 0 }]) {
    const points = [point(1, 2), point(42, 36)];
    assert.equal(tileArea(points, scale, 100, 80), undefined);
    assert.deepEqual(fogStroke('area', points, 1, true, scale, 100, 80), []);
  }
});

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

test('free box preserves exact pixel bounds and never paints on hover, taps or zero-area drags', () => {
  const a = point(30, 30);
  assert.deepEqual(fogStroke('box', [a, point(35, 35), point(2, 4)], 5, false, grid, 100, 80),
    [{ x: 2, y: 4, width: 28, height: 26, reveal: false }]);
  for (const scale of [grid, undefined]) {
    for (const path of [[a], [a, a], [a, point(30, 40)], [a, point(2, 30)], [a, point(30.2, 56)]]) {
      assert.deepEqual(fogStroke('box', path, 5, true, scale, 100, 80), []);
    }
  }
});
