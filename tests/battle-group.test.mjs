import test from 'node:test';
import assert from 'node:assert/strict';
import { groupOffset, translateGroup } from '../src/lib/battle-group.ts';

const a = { party: 'dax', x: 15, y: 15, hidden: false };
const b = { enemy: 1, squares: 2, x: 60, y: 40, hidden: false };
const c = { enemy: 2, x: 25, y: 15, hidden: true };
const members = new Set([a,b,c]);
const scene = {
  scale: { kind: 'grid', pixels: 10, snap: true, length: 5, origin: {x: 0, y: 0} },
  fog: [{ x: 30, y: 0, width: 60, height: 60, reveal: true }],
};

test('group motion uses one snapped offset limited by the edges of every footprint', () => {
  assert.deepEqual(groupOffset(members, {x: 100, y: 100}, scene, 100, 60), {x: 30, y: 10});
  assert.deepEqual(groupOffset(members, {x: -100, y: -100}, scene, 100, 60), {x: -10, y: -10});
  assert.deepEqual(groupOffset(members, {x: 11, y: 3}, scene, 100, 60), {x: 10, y: 0});
  assert.deepEqual(groupOffset(members, {x: 100, y: -100}, {}, 100, 60), {x: 39, y: -15});
  const pitch = 2888 / 66;
  const edge = new Set([{x:pitch/2, y:pitch/2}]);
  const delta = groupOffset(edge, {x: 3000, y: 0}, {scale:{...scene.scale,pixels:pitch}}, 2888, 1838);
  assert.equal(delta.x, pitch * 65);
});

test('group previews leave originals untouched and keep concealed pieces private on drop', () => {
  const targets = translateGroup(members, {x: 20, y: 0}, scene);
  assert.equal(targets.get(a).hidden, true);
  assert.equal(targets.get(c).hidden, true);
  assert.equal(targets.get(b).hidden, false);
  assert.equal(targets.get(b).x - targets.get(a).x, b.x - a.x);
  assert.equal(a.x, 15);
  assert.equal(a.hidden, false);
  assert.equal(translateGroup(members, {x: 0, y: 0}, scene).size, 0);
});
