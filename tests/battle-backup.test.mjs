import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BACKUP_BYTES, readBackup, readScene } from '../src/lib/battle-backup.ts';

const map = { key: 'battle-map:v1:' + 'a'.repeat(64), width: 2888, height: 1838 };
const area = { x: 20, y: 40, width: 420, height: 1, reveal: true };
const hero = { party: 'retired-hero', x: 20.375, y: 100.5, hidden: false };
const enemy = { enemy: 3, x: 128.9, y: 97.25, hidden: true, squares: 2, size: 81 };
const scale = { kind: 'grid', pixels: map.width / 66, length: 5, snap: true, origin: { x: 0.5, y: 0 } };
const turns = {
  order: [{ id: 'enemy-3', score: 22, note: 'Concentration' }, { id: hero.party, score: -1 }],
  current: hero.party, round: 2,
};
const scene = { fog: [area], lastReveal: area, tokens: [hero, enemy], icons: 'initials', nextEnemy: 4, size: 41, scale, turns };
const backup = { version: 1, map, name: 'Before the next room', savedAt: 1797206400000, scene };
const roundTrip = value => JSON.parse(JSON.stringify(value));
const invalid = changes => assert.throws(() => readScene({ ...scene, ...changes }, map), /checkpoint/);

test('checkpoints preserve the roof setting but never accept custom roof artwork or geometry', () => {
  for (const roof of [true, false, undefined]) assert.equal(readScene({ ...scene, roof }, map).roof, roof);
  invalid({ roof: { x: 100, y: 100 } });
  invalid({ roof: 'true' });
});

test('a checkpoint restores a fresh copy with fractional positions, hidden tokens and DM notes', () => {
  const saved = roundTrip(backup);
  const restored = readBackup(saved, map);
  assert.deepEqual(restored, saved);
  restored.scene.turns.order[0].note = 'New turn';
  restored.scene.tokens[0].hidden = true;
  restored.scene.fog[0].width = 1;
  assert.deepEqual(saved, backup);
  assert.equal(MAX_BACKUP_BYTES, 8 * 1024 ** 2);
});

test('autosaves accept omitted options, one-pixel runs and either calibration mode', () => {
  const fresh = { fog: [], tokens: [], size: 41, nextEnemy: 1 };
  assert.deepEqual(readScene(fresh, map), fresh);
  const first = { ...fresh, fog: [area], lastReveal: area, scale: undefined, turns: undefined };
  assert.deepEqual(readScene(first, map), roundTrip(first));
  const old = {
    ...fresh, tokens: [{ ...hero, size: undefined, squares: undefined }],
    fog: [area, { ...area, y: 41 }, { ...area, x: 2887, y: 1837, width: 1 }],
    scale: { kind: 'bar', pixels: 2900.25, length: 1.5, units: 'mi' },
  };
  assert.deepEqual(readScene(old, map), roundTrip(old));
  assert.deepEqual(readScene({ ...scene, fog: [] }, map).lastReveal, area);
});

test('map key and both dimensions must match before reading scene contents', () => {
  for (const changed of [{ key: map.key + 'b' }, { width: 100 }, { height: 100 }]) {
    assert.throws(() => readBackup({ ...backup, scene: null, map: { ...map, ...changed } }, map), /different map/);
  }
  assert.throws(() => readScene(scene, { ...map, width: 8193 }));
  assert.throws(() => readScene(scene, { ...map, width: 5000, height: 4000 }));
});

test('names and notes preserve literal comparisons and angle brackets as plain text', () => {
  const saved = roundTrip(backup);
  saved.name = '<Before> round 3';
  saved.scene.turns.order[0].note = 'HP < 5, AC > 12';
  assert.deepEqual(readBackup(saved, map), saved);
  saved.scene.turns.order[0].note = 'HP\t12';
  assert.equal(readBackup(saved, map).scene.turns.order[0].note, 'HP 12');
});

test('rejects malformed metadata, control characters, artwork, extra fields and inherited state', () => {
  for (const changes of [
    { version: 2 }, { savedAt: Infinity }, { savedAt: -1 }, { name: ' ' }, { name: 'x'.repeat(65) },
    { name: 'Hidden\0name' }, { image: 'artwork' }, { map: { ...map, source: 'artwork' } },
  ]) assert.throws(() => readBackup({ ...backup, ...changes }, map));
  invalid({ ...JSON.parse('{"__proto__":{"hidden":false}}') });
  invalid({ tokens: [{ ...hero, portrait: 'anything' }], turns: undefined });
  invalid({ tokens: [Object.create(hero)], turns: undefined });
  invalid({ turns: { ...turns, order: [{ id: hero.party, score: 1, note: 'bad\rnote' }] } });
  invalid({ icons: 'html' });
  assert.throws(() => readBackup(null, map));
});

test('requires on-board, positive whole-pixel fog and bounded input arrays', () => {
  for (const changes of [{ x: 0.5 }, { y: -1 }, { width: 0 }, { height: 1838 }, { width: 2888 }, { reveal: 1 }]) {
    invalid({ fog: [{ ...area, ...changes }] });
  }
  invalid({ lastReveal: { ...area, reveal: false } });
  invalid({ fog: Array(100001).fill(area) });
  invalid({ tokens: Array(1001).fill(hero) });
  invalid({ size: 0 });
  invalid({ size: Infinity });
});

test('rejects missing or duplicated token identities, collisions and invalid coordinates or sizes', () => {
  for (const changes of [
    { party: undefined }, { party: '../other' }, { party: 'enemy-1' }, { party: 'constructor' },
    { enemy: 1 }, { hidden: 'no' }, { x: NaN }, { x: map.width }, { y: -0.01 }, { squares: 5 },
    { squares: 1.5 }, { size: -1 },
  ]) invalid({ tokens: [{ ...hero, ...changes }], turns: undefined });
  invalid({ tokens: [hero, hero], turns: undefined });
  invalid({ nextEnemy: 3 });
  invalid({ tokens: [{ ...enemy, enemy: 0 }], turns: undefined });
});

test('calibration must stay within the map and use recognized units', () => {
  for (const changes of [
    { kind: 'custom' }, { pixels: 0.1 }, { pixels: 3000 }, { length: 0 }, { length: 100001 },
    { snap: 1 }, { origin: { x: -1, y: 0 } },
  ]) invalid({ scale: { ...scale, ...changes } });
  invalid({ scale: { kind: 'bar', pixels: 10, length: 5, units: '<a>' } });
});

test('turns require ordered unique token references, a current actor and a valid round', () => {
  const [a, b] = turns.order;
  for (const changes of [
    { round: 0 }, { round: 1.5 }, { current: 'missing' }, { order: [] }, { order: [b, b] },
    { order: [b, a] }, { order: [{ ...a, id: 'enemy-2' }, b] }, { order: [{ ...b, score: NaN }] },
    { order: [{ ...b, note: 'x'.repeat(65) }] },
  ]) invalid({ turns: { ...turns, ...changes } });
  const tied = { ...turns, order: [{ ...b, score: a.score }, a] };
  assert.deepEqual(readScene({ ...scene, turns: tied }, map).turns, tied);
});

test('checkpoints copy private hit points and conditions independently of token visibility', () => {
  const saved = roundTrip(backup);
  saved.scene.tokens[0].hp = { current: 0, max: 29 };
  saved.scene.tokens[0].conditions = ['Invisible', 'Concentrating'];
  saved.scene.tokens[1].hp = { current: 9999, max: 9999 };
  saved.scene.tokens[1].conditions = ['Prone'];
  const restored = readBackup(saved, map);
  assert.deepEqual(restored, saved);
  restored.scene.tokens[0].hp.current = 1;
  restored.scene.tokens[1].conditions.pop();
  assert.equal(saved.scene.tokens[0].hp.current, 0);
  assert.deepEqual(saved.scene.tokens[1].conditions, ['Prone']);
  const cleared = { ...hero, hp: undefined, conditions: undefined };
  assert.deepEqual(readScene({ ...scene, tokens: [cleared, enemy] }, map), scene);
});

test('rejects malformed or out-of-range hit points and unknown or repeated conditions', () => {
  for (const hp of [
    null, {}, { current: 5 }, { current: 0, max: 0 }, { current: -1, max: 1 }, { current: 2, max: 1 },
    { current: 1, max: 10000 }, { current: 1.5, max: 2 }, { current: 0, max: 1.5 },
    { current: '1', max: 1 }, { current: 1, max: 1, extra: true },
  ]) invalid({ tokens: [{ ...hero, hp }, enemy] });
  for (const conditions of [
    null, 'Prone', ['unknown'], ['prone'], [true], ['Prone', 'Prone'], Array(17).fill('Stunned'),
  ]) invalid({ tokens: [hero, { ...enemy, conditions }] });
});
