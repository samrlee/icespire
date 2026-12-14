import { getCollection } from 'astro:content';
import { getCampaignPaintings } from './campaign-paintings';
import { isMapLocationPublished } from './map-publication';
import { paintingLink } from './painting-link';
import { getRecapComics } from './recap-comics';

// These are subjects of the artwork and settings of its cited scene, never
// a list of witnesses. Don't guess from the session cast or every stop on a
// route. The landscape studies already supply their locations. Road scenes
// with no established map location intentionally have no place filter.
const subjects: Record<string, { people?: string[]; place?: string }> = {
  'session-1': { place: 'wayside-camp' },
  'session-2': { place: 'gnomengarde', people: ['facktore'] },
  'session-3': { place: 'gnomengarde' },
  'session-4': { place: 'umbrage-hill' },
  'session-5': { place: 'dwarven-excavation' },
  'session-6': { place: 'dwarven-excavation', people: ['barnaby'] },
  'session-7': { place: 'dwarven-excavation' },
  'session-8': { place: 'phandalin', people: ['bean-hootwhistle', 'thom'] },
  'session-9': { place: 'mountains-toe-gold-mine', people: ['don-jon-raskin'] },
  'session-10': { place: 'shrine-of-savras', people: ['rut'] },
  'adabras-note': { people: ['adabra-gwynn', 'sage'], place: 'umbrage-hill' },
  'facktore-takes-flight': { people: ['facktore', 'rut'], place: 'gnomengarde' },
  'zeleen-marks-the-map': { people: ['zeleen-varnaster', 'thom'], place: 'mountains-toe-gold-mine' },
  'phantom-finds-sage': { people: ['sage', 'phantom'] },
  'phantom-at-the-tower': { people: ['phantom'], place: 'shrine-of-savras' },
  'thoms-burden': { people: ['thom'], place: 'dwarven-excavation' },
  'rut-tells-sage': { people: ['rut', 'sage'], place: 'phandalin' },
  'daxs-private-offer': { people: ['dax', 'norbus-ithermel'], place: 'phandalin' },
  'hamish-keeps-watch': { people: ['hamish'], place: 'phandalin' },
  'bean-opens-the-offering': { people: ['bean-hootwhistle'], place: 'dwarven-excavation' },
  'barnaby-revives-dax': { people: ['barnaby', 'dax'], place: 'dwarven-excavation' },
  'king-korboz-reply': { people: ['king-korboz'], place: 'gnomengarde' },
  'harbin-at-the-door': { people: ['harbin-wester'], place: 'phandalin' },
  'temple-ledger': { place: 'dwarven-excavation' },
  'temple-longsword': { place: 'dwarven-excavation' },
  'sending-stones': { place: 'phandalin' },
  'great-emerald': { place: 'phandalin' },
  'comic-2-kitchen': { people: ['rut', 'thom'], place: 'gnomengarde' },
  'comic-8-hatch': { people: ['bean-hootwhistle', 'thom'], place: 'phandalin' },
  'comic-8-window': { people: ['barnaby', 'hamish'], place: 'phandalin' },
  'comic-10-goodberries': { people: ['barnaby', 'rut'] },
};

// Build navigation only from published gallery works. Keep the illustration
// descriptions in the browser, outside the prose corpus used for Ask.
export async function getGalleryCatalog() {
  const [{ sessions, byId }, characters, npcs, visited] = await Promise.all([
    getCampaignPaintings(), getCollection('characters'), getCollection('npcs'),
    getCollection('locations', isMapLocationPublished),
  ]);
  const people = new Map([...characters, ...npcs].map(entry => [entry.id, entry.data.name]));
  const places = new Map(visited.map(entry => [entry.id, entry.data.name]));
  function tags(id: string, location?: string) {
    const characterIds = subjects[id]?.people ?? [];
    const place = location ?? subjects[id]?.place;
    const name = place && places.get(place);
    return {
      characterIds,
      characters: characterIds.map(person => {
        const label = people.get(person);
        if (!label) throw new Error(`Unknown character "${person}" for gallery work "${id}"`);
        return label;
      }),
      locationId: name ? place : undefined,
      locations: name ? [name] : [],
    };
  }
  return [
    ...Array.from(byId, ([id, { work, group, original }]) => ({
      id, title: work.title, number: work.number, type: group,
      href: paintingLink(original, work.location), text: [work.alt, work.caption].filter(Boolean).join(' '),
      ...tags(id, work.location),
    })),
    ...getRecapComics(sessions).map(({ id, title, number, href, intro, panels }) => ({
      id, title, number, type: 'comics', href,
      text: [intro, ...panels.flatMap(panel => [panel.caption, panel.alt])].join(' '),
      ...tags(id),
    })),
  ];
}
