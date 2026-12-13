import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { getCampaignPaintings } from '../lib/campaign-paintings';
import { loreIllustrationSources } from '../lib/lore-illustrations';
import { portraitSources } from '../lib/portraits';
import { sessionCoverSources } from '../lib/session-covers';
import { url } from '../utils/url';

// Keep visual metadata out of the ranked documents and Ask's corpus hash.
// Only the gallery's published covers and visited places can supply scenes.
export const GET: APIRoute = async () => {
  const art: Record<string, string> = {};
  for (const collection of ['characters', 'npcs'] as const) {
    for (const entry of await getCollection(collection)) {
      if (!entry.data.portrait) continue;
      const portrait = await portraitSources(entry.data.portrait, 128);
      art[url(`/${collection}/${entry.id}/`)] = portrait.srcset;
    }
  }

  const { groups } = await getCampaignPaintings();
  for (const group of groups) {
    for (const work of group.works) {
      if (group.id === 'covers' && typeof work.image === 'string') {
        art[work.source] = (await sessionCoverSources(work.image, 160, 80)).srcset;
      }
      if (group.id !== 'places' || !work.location) continue;
      const href = url(`/map/#${work.location}`);
      if (typeof work.image === 'string') {
        art[href] = (await loreIllustrationSources(work.image, 160, 80)).srcset;
      } else {
        const image = await getImage({ src: work.image, width: 160, widths: [80, 160], format: 'webp' });
        art[href] = image.srcSet.attribute;
      }
    }
  }
  return Response.json(art);
};
