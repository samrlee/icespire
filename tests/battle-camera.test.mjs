import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchoredZoom, boundedCamera, compactFog, fittedCamera, partyCamera, revealedBounds } from '../src/lib/battle-camera.ts';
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

test('restore keeps valid fractional positions and fits missing or malformed cameras', () => {
  const saved = { x: 20.5, y: 10.25, zoom: 2.5 };
  assert.deepEqual(boundedCamera(saved, 800, 480), saved);
  for (const value of [undefined, null, false, [], {}, { zoom: 2 }, { ...saved, x: '20' },
    { ...saved, y: Infinity }, { ...saved, zoom: NaN }]) {
    assert.deepEqual(boundedCamera(value, 800, 480), { x: 0, y: 0, zoom: 1 });
  }
});

test('pan limits depend on the restored zoom and never expose space past the map', () => {
  const bound = camera => boundedCamera(camera, 800, 480);
  assert.deepEqual(bound({ x: -40, y: 500, zoom: 2 }), { x: 0, y: 240, zoom: 2 });
  assert.deepEqual(bound({ x: 1000, y: -20, zoom: 10 }), { x: 700, y: 0, zoom: 8 });
  assert.deepEqual(bound({ x: 30, y: 40, zoom: 0.5 }), { x: 0, y: 0, zoom: 1 });
});

test('cursor anchoring is reversible after panning and remains stable at the zoom limit', () => {
  const camera = { x: 200, y: 90, zoom: 2 };
  const anchor = { x: 280, y: 250 };
  const zoom = (view, factor) => anchoredZoom(view, factor, anchor, 800, 480);
  const closer = zoom(camera, 2);
  assert.deepEqual(closer, { x: 240, y: 170, zoom: 4 });
  assert.deepEqual(zoom(closer, 0.5), camera);
  const max = zoom(closer, 5);
  assert.deepEqual(max, { x: 260, y: 210, zoom: 8 });
  assert.deepEqual(zoom(max, 2), max);
  assert.deepEqual(zoom(max, 0), { x: 0, y: 0, zoom: 1 });
});

test('zooming out near the edge clamps the view even when the cursor cannot stay anchored', () => {
  const camera = { x: 600, y: 0, zoom: 4 };
  assert.deepEqual(anchoredZoom(camera, 0.5, { x: 610, y: 60 }, 800, 480), { x: 400, y: 0, zoom: 2 });
});

test('follow party ignores enemies and hidden or fogged heroes, falling back when the last hero disappears', () => {
  const fallback = { x: 20, y: 10, zoom: 2 };
  const scene = {
    size: 20, fog: [area(0, 0, 1200, 720), area(0, 0, 100, 100, false)],
    tokens: [
      { x: 600, y: 360, party: 'hero', hidden: false },
      { x: 1100, y: 100, enemy: 1, hidden: false },
      { x: 100, y: 600, party: 'hidden', hidden: true },
      { x: 40, y: 40, party: 'covered', hidden: false },
    ],
  };
  assert.deepEqual(partyCamera(scene, 1200, 720, fallback), { x: 450, y: 270, zoom: 4 });
  scene.fog.push(area(590, 350, 20, 20, false));
  assert.deepEqual(partyCamera(scene, 1200, 720, fallback), fallback);
});

test('follow party centers the full token footprints with four grid squares of breathing room', () => {
  const scene = {
    size: 10, scale: { kind: 'grid', pixels: 50 }, fog: [area(0, 0, 2400, 1600)],
    tokens: [
      { x: 800, y: 800, party: 'left', size: 40, hidden: false },
      { x: 1500, y: 800, party: 'right', squares: 2, hidden: false },
    ],
  };
  const camera = partyCamera(scene, 2400, 1600, { x: 0, y: 0, zoom: 1 });
  const viewWidth = 2400 / camera.zoom;
  assert.ok(Math.abs(camera.x - (800 - 20 - 200)) < 1e-6);
  assert.ok(Math.abs(camera.x + viewWidth - (1500 + 46.5 + 200)) < 1e-6);
  assert.equal(camera.y + 800 / camera.zoom, 800);
});

test('follow party clamps zoom and pan on both edges of ungridded maps', () => {
  const scene = {
    size: 8, scale: { kind: 'bar', pixels: 500 }, fog: [area(0, 0, 1600, 800)],
    tokens: [{ x: 1596, y: 4, party: 'scout', hidden: false }],
  };
  const follow = () => partyCamera(scene, 1600, 800, { x: 0, y: 0, zoom: 1 });
  assert.deepEqual(follow(), { x: 1400, y: 0, zoom: 8 });
  scene.tokens.push({ x: 4, y: 796, party: 'rear', hidden: false });
  assert.deepEqual(follow(), { x: 0, y: 0, zoom: 1 });
});
