import type { SceneCitation } from '../lib/provenance';

// A character's presence in the cast, a painting or an excerpt is never
// evidence that the character heard something. Review these separately.
export const characterReview = 'session-10';

type Note = {
  kind: 'Firsthand' | 'Told';
  text: string;
  source: SceneCitation;
};
type Passage = {
  source: SceneCitation;
  title: string;
  excerpt: string;
  with: string;
  place?: string;
};
type CharacterRecord = {
  notes: [Note, Note];
  uncertain: string;
  passages: Passage[];
};

const scene = (session: number, id: string): SceneCitation => ({
  sessionId: `session-${session}`, sceneId: `scene-${id}`,
});
const road = scene(1, 'sbb71839c09');
const gnomengarde = scene(2, 's079c229890');
const windmill = scene(4, 's24c3e47fe8');
const temple = scene(5, 's3b523e72cc');
const battle = scene(6, 'se9e35161b2');
const chamber = scene(7, 's5100d73fb7');
const inn = scene(9, 's326fe50dfd');
const breakfast = scene(9, 'sc1f02db775');
const scouts = scene(10, 'seven-squeaks');
const tower = scene(10, 'the-northeast-tower');

export const characterRecords: Partial<Record<string, CharacterRecord>> = {
  barnaby: {
    notes: [
      { kind: 'Firsthand', source: tower, text: 'Barnaby reached the north gatehouse. He stopped outside the lowered portcullis, close enough to talk with the others.' },
      { kind: 'Told', source: inn, text: 'At the inn Thom and Bean told the party about the hall beneath the Exchange. Bean put the number of guards at about twenty.' },
    ],
    uncertain: 'There is no record of the scouts’ counts reaching Barnaby.',
    passages: [
      { source: road, title: 'The boar in the camp', with: 'sage', excerpt: "Barnaby hit it with Dragon's Breath for substantial damage" },
      { source: battle, title: 'The last of his healing', with: 'dax', excerpt: 'Barnaby got up and went straight for Dax, taking a swing on the way, and knelt and pushed the last of the light in his hands into him — six points of nothing much, and enough.' },
      { source: scene(10, 'goodberries'), title: 'The second berry', with: 'rut', excerpt: 'Rut threw the second a good deal harder. It burst against Barnaby’s eye. Barnaby wiped it off his face and ate it.' },
    ],
  },
  'bean-hootwhistle': {
    notes: [
      { kind: 'Firsthand', source: tower, text: 'Bean shot the sentry through the wounds Sage’s daggers had opened. He fell into Sage’s arms.' },
      { kind: 'Told', source: scouts, text: 'After Bean reported seven orcs on the west side, Thom brought her the combined reports of three counts of seven and two ogres.' },
    ],
    uncertain: 'It is unclear whether the scouts counted the sentry.',
    passages: [
      { source: windmill, title: 'Two manticores', with: 'sage', excerpt: "Bean landed the kill on the first manticore, and Sage put an arrow through the second one's eye to close it out." },
      { source: chamber, title: 'The offering', with: 'thom', excerpt: 'Thom tried the latch with a mage hand and found it locked. Bean stepped up and had it open in a moment.' },
      { source: tower, title: 'An arrow from below', with: 'dax', place: 'shrine-of-savras', excerpt: 'Bean came up behind Dax, drew her shortbow and put an arrow straight into the wounds Sage’s daggers had opened.' },
    ],
  },
  dax: {
    notes: [
      { kind: 'Told', source: scouts, text: 'Thom told Dax by sending stone that there were at least seven orcs. He was still waiting for the other scouts.' },
      { kind: 'Firsthand', source: tower, text: 'Dax saw Sage and the sentry on the tower. His handaxe missed them both, struck the tower and fell to the ground.' },
    ],
    uncertain: 'No later count is recorded for Dax.',
    passages: [
      { source: gnomengarde, title: 'A new company', with: 'thom', excerpt: 'Sage and Hamish partially disabled the machine, Thom cast Sleep on the gnome, and Dax tied her up.' },
      { source: scene(7, 's09baa7db28'), title: 'A private offer', with: 'norbus-ithermel', excerpt: '"If you ever come across another job that needs a sword, come find me."' },
      { source: scene(10, 'the-price-of-leaving'), title: 'Terms at the mine', with: 'don-jon-raskin', place: 'mountains-toe-gold-mine', excerpt: 'Dax wanted Thom to get it in plain words. If the wererats walked out alive, would Don-Jon still pay triple?' },
    ],
  },
  hamish: {
    notes: [
      { kind: 'Firsthand', source: scouts, text: 'Hamish held back with Dax and Barnaby while the scouts approached the shrine.' },
      { kind: 'Told', source: inn, text: 'Hamish asked Thom what Thornton wanted with the orcs. Thom thought her people might be tracking them to stay out of their way.' },
    ],
    uncertain: 'There is no record of the scouts reporting back to Hamish.',
    passages: [
      { source: gnomengarde, title: 'The ballista', with: 'sage', excerpt: 'Sage and Hamish partially disabled the machine, Thom cast Sleep on the gnome, and Dax tied her up.' },
      { source: scene(8, 's689dc0dbb5'), title: 'Keeping watch in the ruins', with: 'sage', excerpt: 'Hamish went a different way and lost anything that might have been following him.' },
      { source: scouts, title: 'Behind the scouts', with: 'dax', place: 'shrine-of-savras', excerpt: 'Behind him, Dax held back with Hamish and Barnaby, ready for anything that came within reach of his sword.' },
    ],
  },
  rut: {
    notes: [
      { kind: 'Firsthand', source: scouts, text: 'Rut looked through the hole in the western door. Some of the bodies in the chamber looked like the people at the mine. He could not squeeze through.' },
      { kind: 'Told', source: scene(9, 's7bb5ada9e8'), text: 'Barnaby told Rut he was a fake dragon and would never eat them. Sage assured Rut that Phantom would never eat him either.' },
    ],
    uncertain: 'The dead remain unidentified. There is no record of Rut telling the others what he saw.',
    passages: [
      { source: temple, title: 'At the windmill', with: 'barnaby', excerpt: 'Rut spent his last spell slot on Goodberry and Barnaby used Lay on Hands to get everyone back on their feet.' },
      { source: breakfast, title: 'A name for a friend', with: 'sage', excerpt: "It's good to have friends." },
      { source: scouts, title: 'A count for Thom', with: 'thom', excerpt: '“Squeak. Squeak. Squeak. Squeak. Squeak. Squeak. Squeak.”' },
    ],
  },
  sage: {
    notes: [
      { kind: 'Firsthand', source: scouts, text: 'From the eastern wall Sage counted seven orcs and spotted two ogres in another courtyard. She reported both sightings to Thom.' },
      { kind: 'Told', source: tower, text: 'On the tower Sage heard from Thom that there were fourteen more orcs on the far side. She asked him whether to go ahead with the sentry.' },
    ],
    uncertain: 'Sage caught the sentry as he fell and lowered him quietly. Whether anyone else noticed is still open.',
    passages: [
      { source: windmill, title: 'At Umbrage Hill', with: 'bean-hootwhistle', excerpt: "Bean landed the kill on the first manticore, and Sage put an arrow through the second one's eye to close it out." },
      { source: scene(7, 'sec840c7d26'), title: 'A panther on the trail', with: 'phantom', excerpt: 'I found you. I finally found you.' },
      { source: tower, title: 'The last few feet', with: 'phantom', place: 'shrine-of-savras', excerpt: 'Phantom waited at the foot of the northeastern tower while Sage climbed.' },
    ],
  },
  thom: {
    notes: [
      { kind: 'Told', source: scouts, text: 'Bean, Rut and Sage each reported seven orcs to Thom. Sage also reported two ogres.' },
      { kind: 'Firsthand', source: scouts, text: 'Thom saw the lowered portcullis and the broken winch. He found a gap in the wall beside the gate.' },
    ],
    uncertain: 'The reports leave open whether the three counts included the sentry.',
    passages: [
      { source: road, title: 'On the road', with: 'rut', place: 'wayside-camp', excerpt: 'Thom made a "friend" named "Friend."' },
      { source: scene(7, 's9647e4181d'), title: 'The great emerald', with: 'sage', excerpt: 'Thom came last, well behind everyone, hauling a backpack that seemed to be trying to sit down.' },
      { source: scene(10, 'the-price-of-leaving'), title: 'A promise from Zeleen', with: 'zeleen-varnaster', place: 'mountains-toe-gold-mine', excerpt: '“Because if he’s dead, he can’t pay us.”' },
    ],
  },
};
