import type { APIRoute, GetStaticPaths } from 'astro';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

// This is the sole exception to the atlas's reference-only scan rule. Keep an
// explicit list so dropping other source art in the repo never publishes it.
// No filenames, titles or landscapes from this list go in the client bundle.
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
  ['map-13.01-umbrage-hill-player.jpg', 'Umbrage Hill', 'Player edition'],
  ['map-13.02-umbrage-hill.jpg', 'Umbrage Hill', 'DM edition'],
  ['map-14.02-woodland-manse.jpg', 'Woodland Manse'],
];

export const getStaticPaths: GetStaticPaths = async () => {
  const catalog = [];
  const routes = [];
  for (const [file, name, edition = 'Encounter'] of sheets) {
    const source = resolve('offical-assets/Maps', file);
    const bytes = await readFile(source);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const image = hash + (file.endsWith('.png') ? '.png' : '.jpg');
    const thumbnail = hash + '.webp';
    catalog.push({ name, edition, image, thumbnail });
    for (const asset of [image, thumbnail]) {
      routes.push({ params: { asset }, props: { source } });
    }
  }
  return [...routes, { params: { asset: 'catalog.json' }, props: { catalog } }];
};

export const GET: APIRoute = async ({ params, props }) => {
  if (props.catalog) return Response.json(props.catalog);
  const preview = params.asset!.endsWith('.webp');
  const bytes = preview
    ? await sharp(props.source).resize(400, 260, { fit: 'inside' }).webp({ quality: 78 }).toBuffer()
    : await readFile(props.source);
  const type = preview ? 'image/webp' : params.asset!.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': type } });
};
