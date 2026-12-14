import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitToken, resizeToken, tokenDestination, tokenDiameter } from '../src/lib/battle-token-size.ts';

const point = (x, y) => ({ x, y });
const grid = { kind: 'grid', pixels: 10, length: 5, snap: true, origin: point(0, 0) };
const board = { tokens: [], size: 7, scale: grid };

test('switching between grid sizes and custom sizes keeps the original square and default', () => {
  const start = { ...point(35, 35), enemy: 1, hidden: false };
  const large = resizeToken(start, { squares: 2 }, board, 100, 100);
  assert.deepEqual([large.x, large.y, large.squares], [40, 40, 2]);
  for (const size of [{}, { squares: 1 }, { squares: 3 }, { size: 17 }]) {
    const smaller = resizeToken(large, size, board, 100, 100);
    assert.deepEqual([smaller.x, smaller.y], [35, 35]);
    assert.equal(smaller.squares, size.squares);
    assert.deepEqual(resizeToken(smaller, { squares: 2 }, board, 100, 100), large);
  }
  assert.equal(tokenDiameter(resizeToken(large, {}, board, 100, 100), board), board.size);
  assert.equal(tokenDiameter(start, board), board.size);
});

test('gridless multiples fix the diameter at selection, and free resizing never shifts a token', () => {
  const start = { ...point(34.2, 10), party: 'a', hidden: true };
  const free = { ...board, scale: undefined };
  const large = resizeToken(start, { squares: 2 }, free, 100, 100);
  assert.deepEqual(large, { ...start, squares: 2, size: 14 });
  assert.equal(tokenDiameter(large, { ...free, size: 20 }), 14);
  const unsnapped = { ...board, scale: { ...grid, snap: false } };
  const huge = resizeToken(large, { squares: 3 }, unsnapped, 100, 100);
  assert.deepEqual(huge, { ...start, squares: 3, size: 28 });
});

test('per-token pixels and grid sizes override the map diameter and respond to recalibration', () => {
  assert.equal(tokenDiameter({}, board), 7);
  assert.equal(tokenDiameter({ size: 17 }, board), 17);
  const large = { squares: 2, size: 17 };
  assert.equal(tokenDiameter(large, board), 20 * 0.93);
  assert.equal(tokenDiameter(large, { ...board, scale: { ...grid, pixels: 15, snap: false } }), 30 * 0.93);
  assert.equal(tokenDiameter(large, { ...board, scale: undefined }), 17);
  assert.equal(tokenDiameter({ squares: 3 }, { ...board, scale: { kind: 'bar', pixels: 15 } }), 7);
});

test('odd, pixel and default tokens centre in a cell while even ones centre on intersections', () => {
  for (const token of [undefined, {}, { size: 40 }, { squares: 1 }, { squares: 3 }]) {
    assert.deepEqual(tokenDestination(point(30, 49), token, board, 100, 100), point(35, 45));
  }
  for (const squares of [2, 4]) {
    assert.deepEqual(tokenDestination(point(35, 54.9), { squares }, board, 100, 100), point(40, 50));
  }
});

test('fractional grid ties resolve down and right, even with a calibration origin past the target', () => {
  const pixels = 2888 / 66;
  const scene = { ...board, scale: { ...grid, pixels, origin: point(12 * pixels, 17 * pixels) } };
  for (const squares of [1, 2, 3, 4]) {
    const line = squares % 2 ? 7 : 7.5;
    const p = tokenDestination(point(line * pixels, line * pixels), { squares }, scene, 2888, 1838);
    assert.ok(Math.abs(p.x - (line + 0.5) * pixels) < 1e-8);
    assert.ok(Math.abs(p.y - (line + 0.5) * pixels) < 1e-8);
  }
});

test('snapped footprints avoid partial cells at the edges and centre if they cannot fit', () => {
  const scene = { ...board, scale: { ...grid, origin: point(24, 32) } };
  for (const squares of [1, 2, 3, 4]) {
    const half = squares * 5;
    assert.deepEqual(tokenDestination(point(0, 0), { squares }, scene, 100, 85), point(4 + half, 2 + half));
    assert.deepEqual(tokenDestination(point(100, 85), { squares }, scene, 100, 85), point(94 - half, 82 - half));
  }
  assert.deepEqual(tokenDestination(point(1, 2), { squares: 4 }, scene, 20, 85), point(10, 22));
});

test('free placement constrains only the centre and ignores footprint corners', () => {
  const token = { x: 20, y: 20, squares: 2, hidden: true };
  for (const scale of [undefined, { kind: 'bar', pixels: 4 }, { ...grid, snap: false }]) {
    const scene = { ...board, scale, tokens: [token] };
    assert.deepEqual(tokenDestination(point(7.3, 19), token, scene, 100, 80), point(7.3, 19));
    assert.deepEqual(tokenDestination(point(101, -9), token, scene, 100, 80), point(99, 0));
    assert.equal(hitToken(point(10, 10), scene), undefined);
    assert.equal(hitToken(point(20, 20), scene), token);
  }
});

test('a snapped token can be grabbed in every occupied cell, including far corners', () => {
  for (const squares of [1, 2, 3, 4]) {
    const center = 10 + squares * 5;
    const token = { ...point(center, center), squares };
    const scene = { ...board, tokens: [token] };
    for (let x = 1; x <= squares; x++) for (let y = 1; y <= squares; y++) {
      assert.equal(hitToken(point(x * 10, y * 10), scene), token);
    }
    assert.equal(hitToken(point(10 + squares * 10, 10), scene), undefined);
  }
});

test('direct circle hits come first, then the topmost occupied cell', () => {
  const small = { x: 15, y: 15, size: 2 };
  const large = { x: 30, y: 30, squares: 4 };
  const scene = { ...board, tokens: [small, large] };
  assert.equal(hitToken(point(15, 15), scene), small);
  assert.equal(hitToken(point(10, 10), scene), large);
  assert.equal(hitToken(point(46, 30), scene), large);
  assert.equal(hitToken(point(10, 10), { ...scene, tokens: [large, small] }), small);
});
