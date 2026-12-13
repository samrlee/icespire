import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

// This is the sole exception to the atlas's reference-only scan rule. Keep an
// explicit list so dropping other source art in the repo never publishes it.
// No filenames, titles or landscapes from this list go in the client bundle.
// Each row lists the reference, display name, category and optional matching player art.
const sheets = [
  ['map-00.02-sword-coast.jpg', 'Sword Coast', 'Region'],
  ['map-00.04-phandalin.jpg', 'Phandalin', 'Town'],
  ['map-01.02-axeholm.jpg', 'Axeholm'],
  ['map-02.02-butterskull-ranch.jpg', 'Butterskull Ranch'],
  ['map-03.02-circle-of-thunder.jpg', 'Circle of Thunder'],
  ['map-04.02-dragon-barrow.jpg', 'Dragon Barrow'],
  ['map-05.02-dwarven-excavation.jpg', 'Dwarven Excavation'],
  ['map-06.02-falcons-hunting-lodge.jpg', 'Falcon’s Hunting Lodge'],
  ['map-07.02-gnomengarde.png', 'Gnomengarde'],
  ['map-08.02-icespire-hold.jpg', 'Icespire Hold'],
  ['map-09.02-loggers-camp.jpg', 'Loggers’ Camp'],
  ['map-10.02-mountains-toe-gold-mine.jpg', 'Mountain’s Toe Gold Mine'],
  ['map-11.02-shrine-of-savras.jpg', 'Shrine of Savras'],
  ['map-12.02-tower-of-storms.jpg', 'Tower of Storms'],
  ['map-13.02-umbrage-hill.jpg', 'Umbrage Hill', 'DM edition', 'map-13.01-umbrage-hill-player.jpg'],
  ['map-14.02-woodland-manse.jpg', 'Woodland Manse'],
];

async function sheet(file: string, name: string, edition: string) {
  const source = resolve('offical-assets/Maps', file);
  const bytes = await readFile(source);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const image = hash + (file.endsWith('.png') ? '.png' : '.jpg');
  return { name, edition, image, thumbnail: hash + '.webp', source, hash };
}

async function readSheets() {
  const result = [];
  for (const [file, name, edition = 'Encounter', companion] of sheets) {
    const dm = await sheet(file, name, edition);
    if (companion) {
      const player = await sheet(companion, name, 'Player edition');
      const a = await sharp(dm.source).metadata();
      const b = await sharp(player.source).metadata();
      if (dm.hash === player.hash || a.width !== b.width || a.height !== b.height) {
        throw Error('Check the DM and player map pairing for ' + name);
      }
      result.push({ ...player, player: undefined });
      result.push({ ...dm, player: player.image });
    } else result.push({ ...dm, player: undefined });
  }
  return result;
}

export const officialSheets = readSheets();
