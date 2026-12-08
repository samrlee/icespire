import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { getLoreIllustrations } from '../../lib/lore-illustrations';

export const getStaticPaths: GetStaticPaths = async () => {
  const unique = new Map((await getLoreIllustrations()).map(illustration => [illustration.key, illustration]));
  return [...unique.values()].flatMap(illustration => illustration.widths.map(width => ({
    params: { image: `${illustration.key}-${width}` },
    props: { file: illustration.file, width },
  })));
};

export const GET: APIRoute = async ({ props }) => {
  const bytes = await sharp(props.file).resize({ width: props.width, withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/webp' } });
};
