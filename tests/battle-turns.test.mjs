import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceTurn, removeTurn, setOrder, tokenId } from '../src/lib/battle-turns.ts';

const entry = (id, score) => ({ id, score });
const order = [entry('dax', 20), entry('enemy-2', 14), entry('sage', 12)];

test('party and enemy identities survive movement, resizing and hiding', () => {
  assert.equal(tokenId({ party: 'sage', hidden: true }), 'sage');
  assert.equal(tokenId({ enemy: 2, x: 50, y: 80, squares: 3 }), 'enemy-2');
});

test('highest initiative starts, preserving the supplied order of ties and the original input', () => {
  const entries = Object.freeze([entry('sage', 0), entry('dax', 20), entry('enemy-2', 0), entry('enemy-1', -1)]);
  assert.deepEqual(setOrder(entries), {
    order: [entries[1], entries[0], entries[2], entries[3]], current: 'dax', round: 1,
  });
  assert.equal(setOrder([]), undefined);
});

test('next and previous cross rounds in both directions and stop at the start', () => {
  const first = setOrder(order);
  assert.deepEqual(advanceTurn(first, -1), first);
  const second = advanceTurn(first, 1);
  assert.deepEqual(second, { order, current: 'enemy-2', round: 1 });
  const last = advanceTurn(second, 1);
  const nextRound = advanceTurn(last, 1);
  assert.deepEqual(nextRound, { order, current: 'dax', round: 2 });
  assert.deepEqual(advanceTurn(nextRound, -1), last);
  assert.deepEqual(advanceTurn(last, -1), second);
  assert.equal(first.current, 'dax');
});

test('editing scores or adding participants keeps the active turn and round', () => {
  const previous = Object.freeze({ order, current: 'enemy-2', round: 3 });
  const changed = [entry('sage', 22), entry('dax', 20), entry('enemy-4', 15), entry('enemy-2', 1)];
  assert.deepEqual(setOrder(changed, previous), { ...previous, order: changed });
  assert.deepEqual(removeTurn(previous, { party: 'dax' }), { ...previous, order: order.slice(1) });
  assert.deepEqual(removeTurn(previous, { enemy: 99 }), previous);
});

test('private notes stay with their participants after reordering, moving and deleting turns', () => {
  const marked = { ...order[1], note: 'Concentration check' };
  const first = setOrder([order[2], marked, order[0]]);
  const active = advanceTurn(first, 1);
  assert.deepEqual(active.order.find(t => t.id === active.current), marked);
  assert.deepEqual(removeTurn(active, { party: 'sage' }).order, [order[0], marked]);
  assert.deepEqual(removeTurn(active, { enemy: 2 }).order, [order[0], order[2]]);
});

test('removing the active token follows the old sequence, skipping other deletions and wrapping if needed', () => {
  const previous = { order, current: 'enemy-2', round: 4 };
  assert.deepEqual(removeTurn(previous, { enemy: 2 }), { order: [order[0], order[2]], current: 'sage', round: 4 });
  const remaining = [entry('enemy-3', 23), order[0]];
  assert.deepEqual(setOrder(remaining, previous), { order: remaining, current: 'dax', round: 5 });
  assert.deepEqual(removeTurn({ ...previous, current: 'sage' }, { party: 'sage' }),
    { order: order.slice(0, 2), current: 'dax', round: 5 });
  assert.equal(setOrder([], previous), undefined);
});

test('a lone participant cycles rounds until removed', () => {
  const first = setOrder([entry('dax', 12)]);
  const next = advanceTurn(first, 1);
  assert.equal(next.round, 2);
  assert.deepEqual(advanceTurn(next, -1), first);
  assert.equal(removeTurn(next, { party: 'dax' }), undefined);
  assert.equal(removeTurn(undefined, { enemy: 1 }), undefined);
});
