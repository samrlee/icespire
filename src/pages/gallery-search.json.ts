import type { APIRoute } from 'astro';
import { getGalleryCatalog } from '../lib/gallery-catalog';
import type { SearchDoc } from '../lib/search-rank';

// Use exactly the works admitted to the gallery. The palette fetches this
// index separately so artwork cannot become evidence for Ask.
const labels: Record<string, string> = {
  places: 'Places', party: 'Character moments', artifacts: 'Artifacts', covers: 'Recap covers',
};

export const GET: APIRoute = async () => {
  const works = await getGalleryCatalog();
  const docs: SearchDoc[] = works.map(({ title, type, number, href, characters, locations, text }) => ({
    title, href, text, sessionNumber: number,
    kind: type === 'comics' ? 'Comic' : 'Painting',
    sub: [
      `Session ${number}`,
      type === 'comics' ? 'Comics' : `Paintings · ${labels[type]}`,
      ...characters, ...locations,
    ].join(' · '),
  }));
  return Response.json(docs);
};
