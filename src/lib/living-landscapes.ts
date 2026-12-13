import type { Study } from './place-studies';

// Match one published painting and its specific moment. A later view of
// the same place (especially Umbrage Hill) shouldn't inherit an older scene.
const landscapes = [
  {
    painting: 'phandalin-inn', location: 'phandalin', session: 'session-1', scene: 'scene-sbb71839c09',
    title: 'Smoke over Phandalin',
    description: 'Smoke curls above the inn’s gables. Warm light shines through the timber-framed windows.',
  },
  {
    painting: 'place-gnomengarde', location: 'gnomengarde', session: 'session-2', scene: 'scene-s079c229890',
    title: 'By the falls at Gnomengarde',
    description: 'Specks of gold float over amber and violet mushroom caps. The falls fill a pool behind them.',
  },
  {
    painting: 'dwarven-excavation', location: 'dwarven-excavation', session: 'session-5', scene: 'scene-s3b523e72cc',
    title: 'The excavation after dark',
    description: 'Dust catches a thin shaft of light between the broken gateposts at the mouth of the canyon.',
  },
  {
    painting: 'umbrage-hill', location: 'umbrage-hill', session: 'session-7', scene: 'scene-s0829ab43a5',
    title: 'Wind on Umbrage Hill',
    description: 'Four wooden sails turn against a bank of clouds above Adabra’s square stone mill.',
  },
  {
    painting: 'place-conyberry', location: 'conyberry', session: 'session-10', scene: 'scene-the-cowbell',
    title: 'Rain in Conyberry',
    description: 'Slanting rain strikes a puddle below the crooked door of a ruined farmhouse.',
  },
  {
    painting: 'place-shrine-of-savras', location: 'shrine-of-savras', session: 'session-10', scene: 'scene-seven-squeaks',
    title: 'Dawn at the Shrine of Savras',
    description: 'Golden mist drifts across the peaked roof beneath the dark arch of the belfry.',
  },
] as const;

export type Landscape = typeof landscapes[number];

export function landscapeFor(id: string, work: Study) {
  return landscapes.find(view =>
    view.painting === id && view.location === work.location &&
    view.session === work.sourceSession && view.scene === work.sourceScene
  );
}
