import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officialSheets } from '../src/lib/battle-sheets.ts';
import { exteriorFor } from '../src/lib/battle-exterior.ts';
import { visible } from '../src/lib/battle-scene.ts';
import { readScene } from '../src/lib/battle-backup.ts';

// Coordinates in the player editions. Sample one approach and each separate
// building, basement, roof source or inset that should remain out of play.
const locations = [
  ['Butterskull Ranch', [680, 680], [[2100, 300], [2100, 920], [2010, 1480]]],
  ['Circle of Thunder', [1444, 900], [[460, 422], [438, 1440], [2390, 839]]],
  ['Falcon’s Hunting Lodge', [381, 680], [[810, 460], [619, 683], [1118, 397], [960, 940],
    [1201, 906], [1357, 596], [1362, 723], [615, 1219], [822, 1347], [2465, 888]], 3],
  ['Icespire Hold', [1340, 982], [[777, 950], [570, 766], [1099, 897], [1008, 1116],
    [1561, 894], [1680, 1380], [817, 1558], [2230, 411], [2475, 1672]], 1],
  ['Loggers’ Camp', [1555, 600], [[999, 730], [805, 846], [979, 1008]]],
  ['Shrine of Savras', [650, 500], [[1008, 330], [416, 329], [1599, 329], [418, 1489], [1599, 1489],
    [734, 822], [1304, 900], [1008, 642], [973, 1100], [1008, 1302], [2270, 860], [2037, 329]], 2],
  ['Umbrage Hill', [1210, 905], [[985, 1214], [1832, 334], [2276, 314]]],
  ['Woodland Manse', [420, 470], [[826, 620], [1147, 771], [1010, 984], [739, 1162], [2160, 890]]],
];

for (const [name, approach, rooms, roofCount = 0] of locations) {
  test(name + ' reveals only the approach on the matching pair', async () => {
    const sheets = await officialSheets;
    const { hash, width, height, player } = sheets.find(s => s.name === name && s.player);
    const sheet = sheets.find(s => s.image === player);
    const playerHash = sheet.maskedOriginal ?? sheet.hash;
    assert.equal(exteriorFor(hash, 'unverified', width, height), undefined);
    assert.equal(exteriorFor(hash, playerHash, width - 1, height), undefined);
    const { grounds, roofs = [] } = exteriorFor(hash, playerHash, width, height);
    assert.equal(roofs.length, roofCount);
    assert.ok(grounds.every(r => r.reveal));
    const shown = ([x, y]) => visible({ x, y, hidden: false }, grounds);
    assert.ok(shown(approach));
    for (const point of rooms) assert.equal(shown(point), false, String(point));
    for (const { areas, dx, dy } of roofs) {
      for (const { x, y, width: w, height: h } of areas) {
        assert.ok(x + dx >= 0 && x + dx + w <= width && y + dy >= 0 && y + dy + h <= height);
        assert.ok(!shown([x, y]) && !shown([x + w - 1, y + h - 1]));
      }
    }
    const scene = { fog: grounds, roof: !!roofCount, tokens: [], nextEnemy: 1, size: 41 };
    assert.deepEqual(readScene(scene, { width, height }), scene);
  });
}
