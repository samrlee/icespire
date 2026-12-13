import { getCollection } from 'astro:content';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { validateContent } from './validate-content';
import { isSessionPublished } from './session-publication';
import { url } from '../utils/url';

// The two smallest sizes serve search. Regular page srcsets still start at 480.
const widths = [80, 160, 480, 800, 1200, 1680];

async function collectSessionCovers() {
  // Report a missing authored image against its frontmatter field first.
  await validateContent();
  const sessions = await getCollection('sessions', isSessionPublished);
  const sources = [...new Set(sessions.flatMap(session => session.data.cover ? [session.data.cover.image] : []))];
  return Promise.all(sources.map(async source => {
    const file = resolve('public', '.' + decodeURIComponent(source));
    const bytes = await readFile(file);
    const metadata = await sharp(bytes).metadata();
    if (!metadata.width || !metadata.height) throw new Error(`Cannot size session cover ${source}`);
    const key = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    return {
      source, file, key,
      width: metadata.width,
      height: metadata.height,
      widths: [...new Set(widths.map(width => Math.min(width, metadata.width!)))],
    };
  }));
}

let buildCovers: ReturnType<typeof collectSessionCovers> | undefined;
export function getSessionCovers() {
  return import.meta.env.PROD ? (buildCovers ??= collectSessionCovers()) : collectSessionCovers();
}

export async function sessionCoverSources(source: string, maximum = 1680, minimum = 480) {
  const cover = (await getSessionCovers()).find(item => item.source === source || url(item.source) === source);
  if (!cover) throw new Error(`Unregistered published session cover ${source}`);
  const candidates = cover.widths.filter(width => width >= Math.min(cover.width, minimum) && width <= maximum);
  const href = (width: number) => url(`/session-covers/${cover.key}-${width}.webp`);
  return {
    src: href(candidates[candidates.length - 1] ?? cover.widths[0]),
    srcset: candidates.map(width => `${href(width)} ${width}w`).join(', '),
    width: cover.width,
    height: cover.height,
  };
}
