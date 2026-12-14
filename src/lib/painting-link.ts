import { url } from '../utils/url';

// Public masters have stable descriptive filenames. Imported landscapes
// acquire a new Astro hash at build time, so use the published place ID.
export function paintingId(original: string, location?: string) {
  if (location && !original.startsWith(url('/images/'))) return `place-${location}`;
  return original.split('/').at(-1)!.replace(/\.[^.]+$/, '');
}

export function paintingLink(original: string, location?: string) {
  return url(`/gallery/${paintingId(original, location)}/`);
}
