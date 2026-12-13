import type { APIRoute, GetStaticPaths } from 'astro';
import { officialSheets } from '../../../lib/battle-sheets';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

export const getStaticPaths: GetStaticPaths = async () => {
  const catalog = [];
  const routes = [];
  for (const { name, edition, image, thumbnail, player, source } of await officialSheets) {
    catalog.push({ name, edition, image, thumbnail, player });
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
