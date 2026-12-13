import type { APIRoute, GetStaticPaths } from 'astro';
import { officialSheets } from '../../../lib/battle-sheets';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

export const getStaticPaths: GetStaticPaths = async () => {
  const catalog = [];
  const routes = [];
  for (const { name, edition, image, thumbnail, player } of await officialSheets) {
    catalog.push({ name, edition, image, thumbnail, player });
    for (const asset of [image, thumbnail]) {
      routes.push({ params: { asset } });
    }
  }
  return [...routes, { params: { asset: 'catalog.json' }, props: { catalog } }];
};

export const GET: APIRoute = async ({ params, props }) => {
  if (props.catalog) return Response.json(props.catalog);
  const sheet = (await officialSheets).find(s => s.image === params.asset || s.thumbnail === params.asset)!;
  const preview = params.asset === sheet.thumbnail;
  const bytes = preview
    ? await sharp(sheet.prepared ?? sheet.source).resize(400, 260, { fit: 'inside' }).webp({ quality: 78 }).toBuffer()
    : sheet.prepared ?? await readFile(sheet.source);
  const type = preview ? 'image/webp' : params.asset!.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': type } });
};
