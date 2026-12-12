import type { CollectionEntry } from 'astro:content';
import { isMapLocationPublished } from './map-publication';
import { isSessionPublished } from './session-publication';
import { recapScenes } from './recap-scenes';
import { url } from '../utils/url';
import gnomengarde from '../assets/places/gnomengarde.webp';
import mine from '../assets/places/mountains-toe.webp';
import conyberry from '../assets/places/conyberry.webp';
import camp from '../assets/places/wayside-camp.webp';
import shrine from '../assets/places/shrine-of-savras.webp';

// Exterior paintings that have no dedicated place lore page.
const landscapes = [
  {
    location: 'gnomengarde', title: 'The falls at Gnomengarde', image: gnomengarde,
    alt: 'Amber and violet mushrooms crowd a mossy bank beside a waterfall in a narrow gorge.',
    sourceSession: 'session-2', sourceScene: 'scene-s079c229890',
  },
  {
    location: 'mountains-toe-gold-mine', title: 'Mountain’s Toe Gold Mine', image: mine,
    alt: 'A trail winds past low shrubs to a timber-framed mine entrance below snowy peaks.',
    sourceSession: 'session-9', sourceScene: 'scene-sebbc09e689',
  },
  {
    location: 'conyberry', title: 'A roof in Conyberry', image: conyberry,
    alt: 'Rain lashes the ruined farmhouse. A wooden door hangs askew in the stone doorway.',
    sourceSession: 'session-10', sourceScene: 'scene-the-cowbell',
  },
  {
    location: 'wayside-camp', title: 'First watch at Wayside Camp', image: camp,
    alt: 'Embers glow beside a rolled blanket. A moonlit road curves away through the trees.',
    sourceSession: 'session-1', sourceScene: 'scene-sbb71839c09',
  },
  {
    location: 'shrine-of-savras', title: 'The belfry in the mist', image: shrine,
    alt: 'The belfry of the Shrine of Savras rises above a peaked stone roof in golden morning mist.',
    sourceSession: 'session-10', sourceScene: 'scene-seven-squeaks',
  },
];

export interface Study {
  title: string;
  image: ImageMetadata | string;
  alt: string;
  credit?: string;
  location?: string;
  sourceSession: string;
  sourceScene?: string;
}

export function publishedStudies<T extends Study>(studies: T[], sessions: CollectionEntry<'sessions'>[]) {
  const published = new Map(sessions.filter(isSessionPublished).map(session => [session.id, session]));
  return studies.flatMap(study => {
    const session = published.get(study.sourceSession);
    if (!session) return [];
    const scene = study.sourceScene;
    if (scene && !recapScenes(session.body ?? '').some(item => item.id === scene)) {
      throw new Error(`Missing source for gallery artwork “${study.title}” in ${session.id}`);
    }
    return [{
      ...study,
      source: url(`/sessions/${session.id}/${scene ? '#' + scene : ''}`),
      number: session.data.sessionNumber,
    }];
  });
}

// Resolve the same scenes for both the gallery and the region map. A painting
// never makes its place or its source recap eligible for publication.
export function getPlaceStudies(
  locations: CollectionEntry<'locations'>[],
  sessions: CollectionEntry<'sessions'>[],
  lore: CollectionEntry<'lore'>[],
) {
  const visited = locations.filter(isMapLocationPublished);
  const views = landscapes.filter(study => visited.some(place => place.id === study.location))
    .map(study => ({ ...study, credit: 'AI-generated place illustration' }));
  const illustratedLore = lore.flatMap(entry => {
    const place = visited.find(location => location.data.lore === entry.id);
    if (!place || entry.data.category !== 'places') return [];
    return entry.data.illustrations.map(study => ({ ...study, location: place.id }));
  });
  return publishedStudies([...views, ...illustratedLore], sessions);
}

export type PlaceStudy = ReturnType<typeof getPlaceStudies>[number];
