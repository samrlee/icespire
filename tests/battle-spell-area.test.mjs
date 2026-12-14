import assert from 'node:assert/strict';
import test from 'node:test';
import { inSpell, spellArea } from '../src/lib/battle-spell-area.ts';

const origin = { x: 12.5, y: 6.25 };
const offset = (x, y) => ({ x: origin.x + x, y: origin.y + y });
const grid = { kind: 'grid', pixels: 60, length: 5, snap: true, origin };
const bar = { kind: 'bar', pixels: 62.5, length: 25, units: 'ft' };

test('circle includes centers through its radius and keeps a round footprint on a snapped grid', () => {
  const area = spellArea('circle', origin, undefined, 5, 0, grid);
  assert.equal(area.length, 60);
  assert.ok(inSpell(area, origin));
  assert.ok(inSpell(area, offset(-36, 48)));
  assert.ok(!inSpell(area, offset(60, 60)));
});

test('cone follows the chosen direction to full length, widening from the excluded origin', () => {
  const area = spellArea('cone', origin, offset(0, -10), 15, 0, grid);
  assert.equal(area.width, 180);
  assert.ok(!inSpell(area, origin));
  assert.ok(!inSpell(area, offset(0, 5)));
  assert.ok(inSpell(area, offset(-45, -90)));
  assert.ok(!inSpell(area, offset(46, -90)));
  assert.ok(inSpell(area, offset(90, -180)));
  assert.ok(!inSpell(area, offset(0, -181)));
});

test('angled line uses a calibrated scale bar, square ends, and half the width on each side', () => {
  const area = spellArea('line', origin, offset(3, 4), 30, 5, bar);
  assert.equal(area.length, 75);
  assert.equal(area.width, 12.5);
  assert.ok(!inSpell(area, origin));
  assert.ok(!inSpell(area, offset(-3, -4)));
  assert.ok(inSpell(area, offset(45 - 5, 60 + 3.75)));
  assert.ok(inSpell(area, offset(45 + 5, 60 - 3.75)));
  const beside = offset(45 + 6, 60 - 4.5);
  assert.ok(!inSpell(area, beside));
  assert.ok(!inSpell(area, offset(45.01, 60)));
  assert.ok(inSpell(spellArea('line', origin, offset(3, 4), 30, 15, bar), beside));
});

test('invalid sizes, missing aim, and maps without a distance in feet produce no template', () => {
  for (const scale of [undefined, { ...bar, units: 'mi' }, { ...bar, length: 0 }]) {
    assert.equal(spellArea('circle', origin, undefined, 5, 0, scale), undefined);
  }
  assert.equal(spellArea('circle', origin, undefined, NaN, 0, grid), undefined);
  assert.equal(spellArea('cone', origin, undefined, 5, 0, grid), undefined);
  assert.equal(spellArea('line', origin, origin, 10, 5, bar), undefined);
  assert.equal(spellArea('line', origin, offset(1, 0), 10, 0, bar), undefined);
});
