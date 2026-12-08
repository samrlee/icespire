import type { CollectionEntry } from 'astro:content';
import { resolveSessionParty } from './session-party.ts';
import { isSessionPublished } from './session-publication.ts';
import { recapScenes } from './recap-scenes.ts';

type Collections = 'sessions' | 'characters' | 'npcs' | 'factions' | 'lore' | 'locations' | 'journey';
export type CampaignCollections = { [K in Collections]: CollectionEntry<K>[] };

/** Existence is not publication, participation, or proof of a campaign fact. */
export function contentReferenceErrors(content: CampaignCollections): string[] {
  const errors: string[] = [];
  const sessions = new Map<number, string>();
  const journeys = new Map<number, string>();
  const players = new Set(content.characters.map(entry => entry.data.player));
  const factions = new Set(content.factions.map(entry => entry.id));
  const lore = new Set(content.lore.map(entry => entry.id));
  const locations = new Set(content.locations.map(entry => entry.id));
  const publishedSessions = new Set(content.sessions.filter(isSessionPublished).map(entry => entry.id));
  const publishedScenes = new Map<string, Set<string>>();
  for (const collection of ['characters', 'npcs'] as const) {
    for (const entry of content[collection]) {
      if (entry.data.reviewedThrough !== undefined && !publishedSessions.has(entry.data.reviewedThrough)) {
        errors.push(`${collection}/${entry.id}: reviewedThrough must reference a published session ID (${JSON.stringify(entry.data.reviewedThrough)})`);
      }
    }
  }
  const duplicate = (seen: Map<number, string>, number: number, source: string, field: string) => {
    const previous = seen.get(number);
    if (previous !== undefined) errors.push(`${source}: duplicate ${field} ${number} (also ${previous})`);
    else seen.set(number, source);
  };
  const reference = <T extends string | number>(known: { has(value: T): boolean }, value: T | undefined, source: string, field: string) => {
    if (value === undefined) return;
    if (!known.has(value)) errors.push(`${source}: ${field} references missing entry ${JSON.stringify(value)}`);
  };
  for (const entry of content.sessions) {
    const source = `sessions/${entry.id}`;
    try {
      const scenes = recapScenes(entry.body ?? '');
      if (publishedSessions.has(entry.id)) publishedScenes.set(entry.id, new Set(scenes.map(scene => scene.id)));
    } catch (error) { errors.push(`${source}: ${(error as Error).message}`); }
    duplicate(sessions, entry.data.sessionNumber, source, 'sessionNumber');
    for (const player of entry.data.playersPresent) reference(players, player, source, 'playersPresent');
    errors.push(...resolveSessionParty(entry, content.characters).errors.map(error => `${source}: ${error}`));
  }
  for (const collection of ['lore', 'characters'] as const) {
    for (const entry of content[collection]) {
      for (const [index, illustration] of (entry.data.illustrations ?? []).entries()) {
        const source = `${collection}/${entry.id}: illustrations[${index}]`;
        if (!publishedSessions.has(illustration.sourceSession)) {
          errors.push(`${source}.sourceSession must reference a published session ID (${JSON.stringify(illustration.sourceSession)})`);
        } else if (!publishedScenes.get(illustration.sourceSession)?.has(illustration.sourceScene)) {
          errors.push(`${source}.sourceScene must reference a scene in ${illustration.sourceSession} (${JSON.stringify(illustration.sourceScene)})`);
        }
      }
    }
  }
  for (const entry of content.sessions) {
    if (!entry.data.trailer) continue;
    const trailer = entry.data.trailer;
    let previousEnd = 0;
    for (const [index, cue] of trailer.transcript.entries()) {
      const source = `sessions/${entry.id}: trailer.transcript[${index}]`;
      if (cue.end <= cue.start) errors.push(`${source}.end must be after start`);
      if (cue.start < previousEnd) errors.push(`${source}.start must not overlap or precede the previous entry`);
      if (cue.end > trailer.duration) errors.push(`${source}.end must not exceed trailer.duration`);
      previousEnd = cue.end;
      if (!publishedSessions.has(cue.sourceSession)) {
        errors.push(`${source}.sourceSession must reference a published session ID (${JSON.stringify(cue.sourceSession)})`);
      } else if (!publishedScenes.get(cue.sourceSession)?.has(cue.sourceScene)) {
        errors.push(`${source}.sourceScene must reference a scene in ${cue.sourceSession} (${JSON.stringify(cue.sourceScene)})`);
      }
      if (cue.artSource) {
        if (!publishedSessions.has(cue.artSource.sourceSession)) {
          errors.push(`${source}.artSource.sourceSession must reference a published session ID (${JSON.stringify(cue.artSource.sourceSession)})`);
        } else if (!publishedScenes.get(cue.artSource.sourceSession)?.has(cue.artSource.sourceScene)) {
          errors.push(`${source}.artSource.sourceScene must reference a scene in ${cue.artSource.sourceSession} (${JSON.stringify(cue.artSource.sourceScene)})`);
        }
      }
    }
  }
  for (const entry of content.journey) {
    const source = `journey/${entry.id}`;
    duplicate(journeys, entry.data.session, source, 'session');
    reference(sessions, entry.data.session, source, 'session');
    for (const slug of entry.data.route) reference(locations, slug, source, 'route');
    for (const event of entry.data.events) reference(locations, event.at, source, 'events.at');
  }
  for (const entry of content.npcs) {
    reference(factions, entry.data.faction, `npcs/${entry.id}`, 'faction');
    reference(sessions, entry.data.firstAppearance, `npcs/${entry.id}`, 'firstAppearance');
  }
  for (const entry of content.locations) {
    reference(factions, entry.data.faction, `locations/${entry.id}`, 'faction');
    reference(lore, entry.data.lore, `locations/${entry.id}`, 'lore');
    reference(sessions, entry.data.firstVisited, `locations/${entry.id}`, 'firstVisited');
  }
  return errors.sort();
}

export function contentImages(content: CampaignCollections): { source: string; path: string }[] {
  const images: { source: string; path: string }[] = [];
  for (const collection of ['characters', 'npcs'] as const) {
    for (const entry of content[collection]) {
      if (entry.data.portrait) images.push({ source: `${collection}/${entry.id}: portrait`, path: entry.data.portrait });
    }
  }
  for (const entry of content.sessions) {
    if (entry.data.cover) images.push({ source: `sessions/${entry.id}: cover.image`, path: entry.data.cover.image });
    if (entry.data.trailer) images.push({ source: `sessions/${entry.id}: trailer.poster`, path: entry.data.trailer.poster });
    for (const encounter of entry.data.encounters) {
      images.push({ source: `sessions/${entry.id}: encounters.image (${encounter.name})`, path: encounter.image });
    }
  }
  for (const collection of ['lore', 'characters'] as const) {
    for (const entry of content[collection]) {
      for (const [index, illustration] of (entry.data.illustrations ?? []).entries()) {
        images.push({ source: `${collection}/${entry.id}: illustrations[${index}].image`, path: illustration.image });
        if (illustration.detailImage) {
          images.push({ source: `${collection}/${entry.id}: illustrations[${index}].detailImage`, path: illustration.detailImage });
        }
      }
    }
  }
  return images;
}

/** Media sources are checked even when their owning session is still a draft. */
export function contentMedia(content: CampaignCollections): { source: string; path: string }[] {
  return content.sessions.flatMap(entry => entry.data.trailer ? [
    { source: `sessions/${entry.id}: trailer.video`, path: entry.data.trailer.video },
    { source: `sessions/${entry.id}: trailer.captions`, path: entry.data.trailer.captions },
  ] : []);
}
