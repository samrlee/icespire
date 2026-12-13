import { getCollection } from 'astro:content';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { getRecapComics } from './recap-comics';
import { validateContent } from './validate-content';
import { url } from '../utils/url';

// The two smallest sizes serve search. Regular page srcsets still start at 320.
const widths = [80, 160, 320, 640, 960, 1440, 1920];

async function collectLoreIllustrations() {
  // Lore and profile pages share a single image registry. Validate their
  // published source scenes before generating responsive files.
  await validateContent();
  const collections = await Promise.all([getCollection('lore'), getCollection('characters'), getCollection('npcs')]);
  const sources = new Set(collections.flat().flatMap(entry => entry.data.illustrations.flatMap(illustration =>
    illustration.detailImage ? [illustration.image, illustration.detailImage] : [illustration.image]
  )));
  // Only the first panel of each published comic needs search thumbnails.
  // Its existing page sizes stay in the authored panel's srcset.
  const panels = getRecapComics(await getCollection('sessions')).map(strip => strip.panels[0].image);
  return Promise.all([...new Set([...sources, ...panels])].map(async source => {
    const file = resolve('public', '.' + decodeURIComponent(source));
    const bytes = await readFile(file);
    const metadata = await sharp(bytes).metadata();
    if (!metadata.width || !metadata.height) throw new Error(`Cannot size scene illustration ${source}`);
    return {
      source, file,
      key: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
      width: metadata.width,
      height: metadata.height,
      widths: [...new Set((sources.has(source) ? widths : [80, 160]).map(width => Math.min(width, metadata.width!)))],
    };
  }));
}

let buildIllustrations: ReturnType<typeof collectLoreIllustrations> | undefined;
export function getLoreIllustrations() {
  return import.meta.env.PROD ? (buildIllustrations ??= collectLoreIllustrations()) : collectLoreIllustrations();
}

export async function loreIllustrationSources(source: string, maximum = 1920, minimum = 320) {
  const illustration = (await getLoreIllustrations()).find(item => item.source === source || url(item.source) === source);
  if (!illustration) throw new Error(`Unregistered scene illustration ${source}`);
  const candidates = illustration.widths.filter(width => width >= Math.min(illustration.width, minimum) && width <= maximum);
  const href = (width: number) => url(`/lore-illustrations/${illustration.key}-${width}.webp`);
  return {
    src: href(candidates[candidates.length - 1] ?? illustration.widths[0]),
    srcset: candidates.map(width => `${href(width)} ${width}w`).join(', '),
    width: illustration.width,
    height: illustration.height,
  };
}
