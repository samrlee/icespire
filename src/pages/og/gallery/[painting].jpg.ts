import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { getCampaignPaintings } from '../../../lib/campaign-paintings';
import { getLoreIllustrations } from '../../../lib/lore-illustrations';
import { getSessionCovers } from '../../../lib/session-covers';

// The preview a chat app fetches has the same publication gate and stable
// key as the page. Preserve the whole composition inside the social frame.
export async function getStaticPaths() {
  const [{ byId }, covers, scenes] = await Promise.all([
    getCampaignPaintings(), getSessionCovers(), getLoreIllustrations(),
  ]);
  const masters = new Map([...covers, ...scenes].map(({ source, file }) => [source, file]));
  return Array.from(byId, ([painting, { work: { image } }]) => {
    const file = typeof image === 'string' ? masters.get(image) : 'fsPath' in image && image.fsPath;
    if (typeof file !== 'string') throw new Error(`Missing gallery master for ${painting}`);
    return { params: { painting }, props: { file } };
  });
}

export const GET: APIRoute = async ({ props }) => {
  const preview = await sharp(props.file)
    .resize(1200, 630, { fit: 'contain', background: '#101419' })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Response(new Uint8Array(preview), { headers: { 'Content-Type': 'image/jpeg' } });
};
