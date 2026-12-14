import type { APIRoute } from 'astro';
import { buildSearchIndex } from '../lib/search-index';

// The evidence corpus shared by global search and Ask. The palette alone
// uses the gallery catalog and the on-demand /search-art.json thumbnails.
export const GET: APIRoute = async () => {
  const docs = await buildSearchIndex();
  return new Response(JSON.stringify(docs), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
