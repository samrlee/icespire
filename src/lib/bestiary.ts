import { getCollection } from 'astro:content';
import { isSessionPublished } from './session-publication';
import { recapScenes } from './recap-scenes';
import { url } from '../utils/url';

// A note can describe a band, the aftermath, or a report. Group the
// recorded labels, never infer a subject or a sighting from the artwork.
const subjects = new Map([
  ['Orc', 'Orcs'],
  ['Orc Encampment', 'Orcs'],
  ['Seven Orcs', 'Orcs'],
  ['Seven Dead Orcs', 'Orcs'],
  ['Ochre Jellies', 'Ochre Jelly'],
  ['Two ogres', 'Ogres'],
]);

// In longer recaps the establishing scene is an editorial choice. A new
// note without one still has a reliable link to the whole published recap.
const sources = new Map([
  ['session-6/Ochre Jelly', 'scene-s4a378accf5'],
  ['session-6/Seven Orcs', 'scene-se9e35161b2'],
  ['session-7/Seven Dead Orcs', 'scene-s771ec41d32'],
  ['session-7/The White Dragon', 'scene-s67c94f30b5'],
  ['session-10/Don-Jon Raskin', 'scene-the-price-of-leaving'],
  ['session-10/Orc', 'scene-seven-squeaks'],
  ['session-10/Two ogres', 'scene-seven-squeaks'],
]);

export function plateId(name: string) {
  const subject = subjects.get(name) ?? name;
  return 'plate-' + subject.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

interface FieldNote {
  name: string;
  note?: string;
  href?: string;
  session: number;
  date: Date;
  recap: string;
  label: string;
}

interface Plate {
  id: string;
  title: string;
  image: string;
  notes: FieldNote[];
}

export async function getBestiary() {
  const sessions = await getCollection('sessions', isSessionPublished);
  const plates = new Map<string, Plate>();
  for (const { id, data, body } of sessions.sort((a, b) => a.data.sessionNumber - b.data.sessionNumber)) {
    if (!data.encounters.length) continue;
    const scenes = recapScenes(body ?? '');
    for (const { name, image, note, href } of data.encounters) {
      const key = plateId(name);
      const title = subjects.get(name) ?? name;
      const plate: Plate = plates.get(key) ?? { id: key, title, image, notes: [] };
      if (plate.title !== title) throw new Error(`Ambiguous bestiary entry: ${title} and ${plate.title}`);
      const source = sources.get(`${id}/${name}`);
      const scene = source ? scenes.find(scene => scene.id === source) : scenes.length === 1 ? scenes[0] : undefined;
      if (source && !scene) throw new Error(`Missing bestiary source: ${id}/${source}`);
      plate.notes.push({
        name, note, href, date: data.date, session: data.sessionNumber,
        recap: url(`/sessions/${id}/${scene ? '#' + scene.id : ''}`),
        label: scene?.label ?? data.title,
      });
      plates.set(key, plate);
    }
  }
  return [...plates.values()];
}
