import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

// The sole exception to the atlas's reference-only scan rule. List both
// filenames explicitly so dropping other art in the repo never publishes it.
// Names and filenames stay out of the initial page and the client bundle.
const pairs = [
  ['Sword Coast', 'map-00.02-sword-coast.jpg', 'map-00.01-sword-coast-player.jpg', 'Region'],
  ['Phandalin', 'map-00.04-phandalin.jpg', 'map-00.03-phandalin-player.jpg', 'Town'],
  ['Axeholm', 'map-01.02-axeholm.jpg', 'map-01.01-axeholm-player.jpg'],
  ['Butterskull Ranch', 'map-02.02-butterskull-ranch.jpg', 'map-02.01-butterskull-ranch-player.jpg'],
  ['Circle of Thunder', 'map-03.02-circle-of-thunder.jpg', 'map-03.01-circle-of-thunder-player.jpg'],
  ['Dragon Barrow', 'map-04.02-dragon-barrow.jpg', 'map-04.01-dragon-barrow-player.jpg'],
  ['Dwarven Excavation', 'map-05.02-dwarven-excavation.jpg', 'map-05.01-dwarven-excavation-player.jpg'],
  ['Falcon’s Hunting Lodge', 'map-06.02-falcons-hunting-lodge.jpg', 'map-06.01-falcons-hunting-lodge-player.jpg'],
  ['Gnomengarde', 'map-07.02-gnomengarde.png', 'map-07.01-gnomengarde-player.jpg'],
  ['Icespire Hold', 'map-08.02-icespire-hold.jpg', 'map-08.01-icespire-hold-player.jpg'],
  ['Loggers’ Camp', 'map-09.02-loggers-camp.jpg', 'map-09.01-loggers-camp-player.jpg'],
  ['Mountain’s Toe Gold Mine', 'map-10.02-mountains-toe-gold-mine.jpg', 'map-10.01-mountains-toe-gold-mine-player.jpg'],
  ['Shrine of Savras', 'map-11.02-shrine-of-savras.jpg', 'map-11.01-shrine-of-savras-player.jpg'],
  ['Tower of Storms', 'map-12.02-tower-of-storms.jpg', 'map-12.01-tower-of-storms-player.jpg'],
  ['Umbrage Hill', 'map-13.02-umbrage-hill.jpg', 'map-13.01-umbrage-hill-player.jpg', 'DM edition'],
  ['Woodland Manse', 'map-14.02-woodland-manse.jpg', 'map-14.01-woodland-manse-player.jpg'],
];

// Each mask continues the existing wall using a clean stretch of the same
// player sheet. The two narrow strips preserve the landing between the walls.
// Never use the DM sheet as a source, even for a single pixel.
type Patch = [left: number, top: number, width: number, height: number, fromX: number, fromY: number];
type Correction = { hash: string } & ({ patches: Patch[] } | { shift: number });
const corrections: Record<string, Correction> = {
  'Icespire Hold': {
    hash: 'e7486fa05f121fc7bdc18086535847b059986bf469573f2a97fa0b47920b2f3d',
    patches: [
      [559, 750, 21, 34, 646, 1059],
      [786, 879, 17, 36, 786, 923], [803, 885, 4, 24, 807, 885],
      [821, 879, 18, 36, 821, 923], [818, 885, 3, 24, 814, 885],
      [1089, 879, 21, 35, 648, 1058],
      [997, 1100, 21, 34, 647, 1058],
      // Undercroft: continue the horizontal wall, then cover both ends
      // of the arrow with the adjacent floor on each side of the wall.
      [2455, 1661, 40, 19, 2496, 1661],
      [2471, 1656, 7, 5, 2479, 1656], [2467, 1680, 12, 16, 2479, 1680],
    ],
  },
  'Woodland Manse': {
    hash: 'fc739efd734a2899e4ef7039a853ac3bb4b9398578437eedbfdab0ebd8f0b981',
    patches: [[1914, 1145, 27, 32, 1914, 1185]],
  },
  'Phandalin': { hash: 'e086025c9d9e6fa17f96a34ca84f9ad94797f5d523ac182afea36ed0fa1a753c', shift: 0 },
  'Sword Coast': { hash: '967bc196beb47d6b70ec5964ac516986cb04129addcbf956aae419397dbe9512', shift: -1.84 },
};

function digest(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function preparePlayer(bytes: Buffer, correction: Correction, width: number, height: number) {
  if (digest(bytes) !== correction.hash) throw Error('Player scan changed. Review its alignment and masks.');
  if ('patches' in correction) {
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    const offset = (x: number, y: number) => (y * info.width + x) * info.channels;
    for (const [x, y, w, h, fromX, fromY] of correction.patches) {
      for (let row = 0; row < h; row++) {
        data.copy(data, offset(x, y + row), offset(fromX, fromY + row), offset(fromX + w, fromY + row));
      }
    }
    return sharp(data, { raw: info }).png().toBuffer();
  }

  // The two overviews have different native resolutions. Keep the DM's
  // coordinates (including saved fog), correcting a measured horizontal
  // offset on the coast. Fill the thin trailing edge from the player border.
  const scaled = sharp(bytes).resize(width, height, { fit: 'fill' });
  if (!correction.shift) return scaled.png().toBuffer();
  const { data, info } = await scaled.affine([1, 0, 0, 1], { odx: correction.shift })
    .raw().toBuffer({ resolveWithObject: true });
  const edge = Math.ceil(-correction.shift);
  return sharp(data, { raw: info }).extract({ left: 0, top: 0, width: width - edge, height })
    .extend({ right: edge, extendWith: 'copy' }).png().toBuffer();
}

async function sheet(file: string, name: string, edition: string, dm?: { width: number; height: number }) {
  const source = resolve('offical-assets/Maps', file);
  const bytes = await readFile(source);
  const correction = dm && corrections[name];
  const prepared = correction && await preparePlayer(bytes, correction, dm.width, dm.height);
  const hash = digest(prepared ?? bytes);
  const image = hash + (prepared || file.endsWith('.png') ? '.png' : '.jpg');
  const { width, height } = await sharp(prepared ?? bytes).metadata();
  const maskedOriginal = correction && 'patches' in correction ? correction.hash : undefined;
  return { name, edition, image, thumbnail: hash + '.webp', source, prepared, hash, width, height, maskedOriginal };
}

async function readSheets() {
  const result = [];
  for (const [name, file, companion, edition = 'Encounter'] of pairs) {
    const dm = await sheet(file, name, edition);
    const player = await sheet(companion, name, 'Player edition', dm);
    if (dm.hash === player.hash || dm.width !== player.width || dm.height !== player.height) {
      throw Error('Check the DM and player map pairing for ' + name);
    }
    result.push({ ...player, player: undefined });
    result.push({ ...dm, player: player.image });
  }
  return result;
}

export const officialSheets = readSheets();
