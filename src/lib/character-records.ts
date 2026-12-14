import { getCollection } from 'astro:content';
import { characterRecords, characterReview } from '../data/character-records';
import { referenceResolver } from './provenance';
import { getPlaceStudies } from './place-studies';
import { recapScenes } from './recap-scenes';
import { isSessionPublished } from './session-publication';

async function collectCharacterRecords() {
  const [sessions, characters, npcs, locations, lore] = await Promise.all([
    getCollection('sessions', isSessionPublished), getCollection('characters'), getCollection('npcs'),
    getCollection('locations'), getCollection('lore'),
  ]);
  const places = getPlaceStudies(locations, sessions, lore);
  const { named, citation, checkpoint } = referenceResolver(sessions, characters, characterReview);
  const reviewed = checkpoint.data.sessionNumber;
  const newer = sessions.some(session => session.data.sessionNumber > reviewed);
  const profiles = new Map<string, { name: string; href: string }>([
    ...characters.map(({ id, data }) => [id, { name: data.name, href: `/characters/${id}/` }] as const),
    ...npcs.map(({ id, data }) => [id, { name: data.name, href: `/npcs/${id}/` }] as const),
  ]);
  return new Map(Object.entries(characterRecords).map(([id, record]) => {
    const context = `Character record for ${id}`;
    const [character] = named([id], context);
    const illustrations = characters.find(item => item.id === id)!.data.illustrations;
    if (!record) throw new Error(`${context}: missing record`);
    const notes = record.notes.map(note => ({ ...note, source: citation(note.source, context) }));
    const passages = record.passages.map(passage => {
      const source = citation(passage.source, context);
      const session = sessions.find(item => item.id === source.sessionId)!;
      const scene = recapScenes(session.body ?? '').find(item => item.id === source.sceneId)!;
      // Preserve typographic quotes and punctuation. The excerpts must still
      // occur in the cited scene if an editor later corrects a recap.
      const prose = scene.body.replace(/^> ?/gm, '').replace(/\s+/g, ' ');
      if (!passage.excerpt.trim() || !prose.includes(passage.excerpt)) {
        throw new Error(`${context}: excerpt missing from ${source.href}`);
      }
      const connection = profiles.get(passage.with);
      if (!connection) throw new Error(`${context}: missing profile ${passage.with}`);
      const illustration = illustrations.find(item =>
        item.sourceSession === source.sessionId && item.sourceScene === source.sceneId)
        ?? places.find(place => place.location === passage.place && place.number <= source.sessionNumber);
      return { ...passage, source, connection, illustration, cover: session.data.cover };
    }).sort((a, b) => a.source.sessionNumber - b.source.sessionNumber);
    return [id, { character, notes, uncertain: record.uncertain, passages, reviewed, newer }] as const;
  }));
}

let records: ReturnType<typeof collectCharacterRecords> | undefined;
export async function getCharacterRecord(characterId: string) {
  const all = await (import.meta.env.PROD ? (records ??= collectCharacterRecords()) : collectCharacterRecords());
  return all.get(characterId);
}
