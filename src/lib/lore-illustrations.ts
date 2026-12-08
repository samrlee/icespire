import { getCollection } from 'astro:content';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { validateContent } from './validate-content';
import { url } from '../utils/url';

const widths = [320, 640, 960, 1440, 1920];

async function collectLoreIllustrations() {
  // Lore and character pages all publish. Keep the original endpoint/helper
  // names and URLs while sharing the registry with character scene studies.
  // Their evidence must still refer to an exact published recap scene.
  await validateContent();
  const collections = await Promise.all([getCollection('lore'), getCollection('characters')]);
  const sources = [...new Set(collections.flat().flatMap(entry => entry.data.illustrations.flatMap(illustration =>
    illustration.detailImage ? [illustration.image, illustration.detailImage] : [illustration.image]
  )))];
  return Promise.all(sources.map(async source => {
    const file = resolve('public', '.' + decodeURIComponent(source));
    const bytes = await readFile(file);
    const metadata = await sharp(bytes).metadata();
    if (!metadata.width || !metadata.height) throw new Error(`Cannot size scene illustration ${source}`);
    return {
      source, file,
      key: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
      width: metadata.width,
      height: metadata.height,
      widths: [...new Set(widths.map(width => Math.min(width, metadata.width!)))],
    };
  }));
}

let buildIllustrations: ReturnType<typeof collectLoreIllustrations> | undefined;
export function getLoreIllustrations() {
  return import.meta.env.PROD ? (buildIllustrations ??= collectLoreIllustrations()) : collectLoreIllustrations();
}

export async function loreIllustrationSources(source: string, maximum = 1920) {
  const illustration = (await getLoreIllustrations()).find(item => item.source === source || url(item.source) === source);
  if (!illustration) throw new Error(`Unregistered scene illustration ${source}`);
  const candidates = illustration.widths.filter(width => width <= maximum);
  const href = (width: number) => url(`/lore-illustrations/${illustration.key}-${width}.webp`);
  return {
    src: href(candidates[candidates.length - 1] ?? illustration.widths[0]),
    srcset: candidates.map(width => `${href(width)} ${width}w`).join(', '),
    width: illustration.width,
    height: illustration.height,
  };
}
