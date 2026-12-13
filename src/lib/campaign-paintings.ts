import { getCollection, type CollectionEntry } from 'astro:content';
import { isMapLocationPublished } from './map-publication';
import { getPlaceStudies, publishedStudies, type Study } from './place-studies';
import { recapScenes } from './recap-scenes';
import { isSessionPublished } from './session-publication';
import { url } from '../utils/url';

interface Painting extends Study {
  source: string;
  sourceScene: string;
  number: number;
  credit: string;
  caption?: string;
}

export interface SessionPainting extends Painting {
  sceneLabel: string;
}

async function collectPaintings() {
  const [sessions, locations, characters, npcs, lore] = await Promise.all([
    getCollection('sessions', isSessionPublished),
    getCollection('locations', isMapLocationPublished),
    getCollection('characters'),
    getCollection('npcs'),
    getCollection('lore'),
  ]);
  const profiles = [...characters, ...npcs].sort((a, b) => a.data.name.localeCompare(b.data.name));
  const studies: { id: string; label: string; works: Painting[] }[] = [
    { id: 'places', label: 'Places', works: getPlaceStudies(locations, sessions, lore) },
    { id: 'party', label: 'Character moments', works: publishedStudies(
      profiles.flatMap(entry => entry.data.illustrations), sessions,
    ) },
    // Item captions can include discoveries made after the pictured scene.
    { id: 'artifacts', label: 'Artifacts', works: publishedStudies(
      lore.filter(entry => entry.data.category !== 'places').flatMap(entry => entry.data.illustrations)
        .map(({ caption: _laterContext, ...work }) => work), sessions,
    ) },
  ];

  // Several paintings can cite one scene. Keep their gallery order within
  // that scene and leave covers and comic strips in their own collections.
  const byScene = new Map<string, Painting[]>();
  for (const group of studies) {
    for (const work of group.works) {
      const paintings = byScene.get(work.source) ?? [];
      paintings.push(work);
      byScene.set(work.source, paintings);
    }
  }
  const covers = sessions.slice().sort((a, b) => b.data.sessionNumber - a.data.sessionNumber)
    .flatMap(({ data, id }) => data.cover ? [{ ...data.cover, title: data.title, sourceSession: id }] : []);
  const groups = [
    ...studies,
    { id: 'covers', label: 'Recap covers', works: publishedStudies<Study>(covers, sessions) },
  ].filter(group => group.works.length);
  return { groups, sessions, byScene };
}

let buildPaintings: ReturnType<typeof collectPaintings> | undefined;
export function getCampaignPaintings() {
  return import.meta.env.PROD ? (buildPaintings ??= collectPaintings()) : collectPaintings();
}

export async function getSessionPaintings(session: CollectionEntry<'sessions'>): Promise<SessionPainting[]> {
  if (!isSessionPublished(session)) return [];
  const { byScene } = await getCampaignPaintings();
  return recapScenes(session.body ?? '').flatMap(scene => {
    const paintings = byScene.get(url(`/sessions/${session.id}/#${scene.id}`)) ?? [];
    return paintings.map(work => ({ ...work, sceneLabel: scene.label }));
  });
}
