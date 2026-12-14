import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, formatDistance, measurePath } from '../src/lib/battle-distance.ts';
import { distance as lineDistance } from '../src/lib/battle-scene.ts';

const p = (x, y) => ({ x, y });
const grid = { kind: 'grid', pixels: 10, length: 5, origin: p(0, 0), snap: true };
const bar = { kind: 'bar', pixels: 30, length: 1, units: 'mi' };

test('snapped paths count diagonal and backtracking movement one leg at a time', () => {
  const points = [p(5, 5), p(35, 25), p(25, 35), p(25, 15)];
  assert.deepEqual(measurePath(points, grid), { length: 30, squares: 6, units: 'ft' });
  assert.equal(measurePath([p(0, 0), p(6, 0), p(6, 6)], grid).squares, 2);
});

test('free grid paths round once across all legs, regardless of intermediate points', () => {
  const free = { ...grid, snap: false };
  const points = [p(0, 0), p(4, 4), p(8, 8), p(8, 4)];
  assert.deepEqual(measurePath(points, free), { length: 5, squares: 1, units: 'ft' });
  assert.equal(measurePath([p(0, 0), p(6, 0), p(6, 6)], free).squares, 1);
  assert.deepEqual(measurePath(points, free), measurePath([points[0], ...points.slice(2)], free));
});

test('scale bars add Euclidean lengths before conversion and display rounding', () => {
  const result = measurePath([p(0, 0), p(3, 4), p(0, 8)], bar);
  assert.deepEqual(result, { length: 1 / 3, units: 'mi' });
  assert.equal(formatDistance(result), '0.33 mi');
});

test('no movement reports zero and duplicate points add no cost', () => {
  for (const points of [[], [p(1, 1)], [p(1, 1), p(1, 1)]]) {
    assert.equal(formatDistance(measurePath(points, grid)), '0 ft · 0 squares');
    assert.equal(formatDistance(measurePath(points, bar)), '0 mi');
  }
  assert.equal(measurePath([p(5, 5), p(15, 5), p(15, 5), p(15, 25)], grid).squares, 3);
});

test('existing line measurements retain their labels and precision', () => {
  assert.equal(lineDistance, distance);
  assert.equal(distance({ start: p(5, 5), end: p(15, 15) }, grid), '5 ft · 1 square');
  assert.equal(distance({ start: p(25, 5), end: p(5, 5) }, grid), '10 ft · 2 squares');
  assert.equal(distance({ start: p(0, 0), end: p(3, 4) }, bar), '0.17 mi');
  assert.equal(formatDistance({ length: 2.5, squares: 1, units: 'm' }), '2.5 m · 1 square');
});
