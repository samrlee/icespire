import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { getSessionCovers } from '../../lib/session-covers';

export const getStaticPaths: GetStaticPaths = async () => {
  const unique = new Map((await getSessionCovers()).map(cover => [cover.key, cover]));
  return [...unique.values()].flatMap(cover => cover.widths.map(width => ({
    params: { image: `${cover.key}-${width}` },
    props: { file: cover.file, width },
  })));
};

export const GET: APIRoute = async ({ props }) => {
  const bytes = await sharp(props.file).resize({ width: props.width, withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/webp' } });
};
