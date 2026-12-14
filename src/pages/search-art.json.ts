import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { getCampaignPaintings } from '../lib/campaign-paintings';
import { loreIllustrationSources } from '../lib/lore-illustrations';
import { paintingLink } from '../lib/painting-link';
import { portraitSources } from '../lib/portraits';
import { getRecapComics } from '../lib/recap-comics';
import { sessionCoverSources } from '../lib/session-covers';
import { url } from '../utils/url';

// Keep visual metadata out of the ranked documents and Ask's corpus hash.
// Use only works and comic strips admitted to the published gallery.
export const GET: APIRoute = async () => {
  const art: Record<string, string> = {};
  for (const collection of ['characters', 'npcs'] as const) {
    for (const entry of await getCollection(collection)) {
      if (!entry.data.portrait) continue;
      const portrait = await portraitSources(entry.data.portrait, 128);
      art[url(`/${collection}/${entry.id}/`)] = portrait.srcset;
    }
  }

  const { byId, sessions } = await getCampaignPaintings();
  for (const { group, work, original } of byId.values()) {
    let srcset: string;
    if (typeof work.image !== 'string') {
      const image = await getImage({ src: work.image, width: 160, widths: [80, 160], format: 'webp' });
      srcset = image.srcSet.attribute;
    } else if (group === 'covers') {
      srcset = (await sessionCoverSources(work.image, 160, 80)).srcset;
      art[work.source] = srcset;
    } else {
      srcset = (await loreIllustrationSources(work.image, 160, 80)).srcset;
    }
    if (group === 'places' && work.location) art[url(`/map/#${work.location}`)] = srcset;
    art[paintingLink(original, work.location)] = srcset;
  }
  for (const strip of getRecapComics(sessions)) {
    art[strip.href] = (await loreIllustrationSources(strip.panels[0].image, 160, 80)).srcset;
  }
  return Response.json(art);
};
