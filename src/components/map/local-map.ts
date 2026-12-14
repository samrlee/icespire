import { getEntry, type CollectionEntry } from 'astro:content';
import { getCurrentState } from '../../lib/current-state';
import { isMapInteriorPublished } from '../../lib/map-publication';
import { isSessionPublished } from '../../lib/session-publication';
import { url } from '../../utils/url';
import { hasSubmapPage, submaps } from './submaps/registry';

// These describe the pause at the end of Session 10 only. A highlight
// identifies a landmark or a stretch of wall, never an occupied square.
const observations = {
  sage: { zone: 'tower', note: 'On the northeastern tower beside the fallen sentry.' },
  phantom: { zone: 'tower', note: 'At the foot of the northeastern tower, below Sage.' },
  barnaby: { zone: 'gate', note: 'Just outside the north gatehouse, within speaking distance. The portcullis is down.' },
  rut: { zone: 'wall', note: 'Back at the north wall. Rut had returned to gnome form.' },
  dax: { zone: 'outside', note: 'Outside the shrine. Dax ran toward the tower. His exact stopping place is unknown.' },
  'bean-hootwhistle': { zone: 'outside', note: 'Outside the shrine. Bean came up behind Dax to take her shot.' },
  thom: { zone: 'outside', note: 'Outside the shrine. Thom cast Mage Armor. His exact position is unknown.' },
  hamish: { zone: 'outside', note: 'Outside with the group. Hamish’s exact position is unknown.' },
};

async function shrinePositions() {
  const { source, newerRecap, groups } = await getCurrentState();
  if (source.id !== 'session-10' || newerRecap) return;
  const members = groups.filter(group => group.mapLocation?.id === 'shrine-of-savras').flatMap(group => group.members);
  if (!members.length) return;
  const phantom = members.some(member => member.id === 'sage') && await getEntry('npcs', 'phantom');
  return Object.entries(observations).flatMap(([id, observation]) => {
    const person = id === 'phantom' ? phantom : members.find(member => member.id === id);
    if (!person) return [];
    return [{ ...observation, id, name: person.data.name.split(' ')[0], portrait: person.data.portrait }];
  });
}

// The local page and the table view share the same publication gates, drawing,
// and numbered key. A landmark can retain its source after the party moves on.
export async function localMap(location: CollectionEntry<'locations'>) {
  if (!hasSubmapPage(location)) throw new Error('Cannot draw an unpublished map');
  const submap = submaps[location.id];
  const interior = isMapInteriorPublished(location);
  const shrine = location.id === 'shrine-of-savras';
  const session = shrine && await getEntry('sessions', 'session-10');
  const scenes = session && isSessionPublished(session) ? {
    scouts: url('/sessions/session-10/#scene-seven-squeaks'),
    tower: url('/sessions/session-10/#scene-the-northeast-tower'),
  } : undefined;
  const keyItems = submap.legend.flatMap((item, index) => {
    if (!interior && item.interior) return [];
    const n = index + 1;
    return [{ item, n, scene: n === 4 ? scenes?.tower : scenes?.scouts }];
  });
  const positions = scenes && interior ? await shrinePositions() : undefined;
  return { location, submap, interior, keyItems, scenes, positions };
}
export type LocalMap = Awaited<ReturnType<typeof localMap>>;
