import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compactFog, fittedCamera, revealedBounds } from '../src/lib/battle-camera.ts';
import { visible } from '../src/lib/battle-scene.ts';

const area = (x, y, width, height, reveal = true) => ({ x, y, width, height, reveal });

test('repeated brush rows coalesce without crossing a covered gap', () => {
  const fog = Array.from({ length: 2048 }, (_, i) => area(0, i % 8, 10, 1));
  fog.push(area(3, 0, 4, 8, false), area(0, 3, 3, 1, false));
  assert.deepEqual(compactFog(fog, 10, 8), [area(0, 0, 3, 3), area(7, 0, 3, 8), area(0, 4, 3, 4)]);
  fog.push(area(0, 0, 10, 8, false));
  assert.deepEqual(compactFog(fog, 10, 8), []);
});

test('compacted rectangles preserve visibility at every pixel after overlapping edits', () => {
  const fog = [area(-1, -1, 7, 5), area(2, 2, 8, 5), area(4, 0, 4, 4, false), area(5, 3, 2, 1)];
  const compact = compactFog(fog, 9, 6);
  assert.ok(compact.every(r => r.reveal));
  assert.deepEqual(compactFog(compact, 9, 6), compact);
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 9; x++) {
      const token = { x: x + 0.5, y: y + 0.5, hidden: false };
      assert.equal(visible(token, compact), visible(token, fog));
    }
  }
});

test('covers shrink the frame and undo restores the previous edges', () => {
  const fog = [area(20, 10, 40, 20), area(80, 50, 20, 10)];
  const bounds = () => revealedBounds(fog, 100, 60);
  assert.deepEqual(bounds(), { x: 20, y: 10, width: 80, height: 50 });
  fog.push(area(50, 0, 50, 60, false));
  assert.deepEqual(bounds(), { x: 20, y: 10, width: 30, height: 20 });
  fog.push(area(0, 0, 100, 60, false));
  assert.equal(bounds(), undefined);
  fog.push(area(99, 59, 1, 1));
  assert.deepEqual(bounds(), { x: 99, y: 59, width: 1, height: 1 });
  fog.splice(-2);
  assert.deepEqual(bounds(), { x: 20, y: 10, width: 30, height: 20 });
});

test('sparse brush rows clip at the board edges without spilling into adjacent rows', () => {
  const fog = [area(-2, -1, 7, 2), area(2, 3, 4, 1), area(7, 6, 8, 1), area(7, 6, 1, 1, false)];
  assert.deepEqual(revealedBounds(fog, 10, 8), { x: 0, y: 0, width: 10, height: 7 });
  assert.equal(revealedBounds([], 10, 8), undefined);
});

test('frame uses the limiting axis with room around the reveal', () => {
  const box = { x: 300, y: 180, width: 170, height: 100 };
  assert.deepEqual(fittedCamera(box, 850, 510), { x: 285, y: 170, zoom: 4.25 });
  const taller = { ...box, width: 100, height: 102 };
  assert.deepEqual(fittedCamera(taller, 850, 510), { x: 250, y: 171, zoom: 4.25 });
});

test('camera stays on the board at maximum zoom and resets for full or empty views', () => {
  const box = { x: 799, y: 0, width: 1, height: 1 };
  assert.deepEqual(fittedCamera(box, 800, 480), { x: 700, y: 0, zoom: 8 });
  const full = { x: 0, y: 0, width: 800, height: 480 };
  assert.deepEqual(fittedCamera(full, 800, 480), { x: 0, y: 0, zoom: 1 });
  assert.deepEqual(fittedCamera(undefined, 800, 480), { x: 0, y: 0, zoom: 1 });
});
