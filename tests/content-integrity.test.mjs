import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentReferenceErrors, contentImages, contentMedia } from '../src/lib/content-integrity.ts';
import { resolveSessionParty } from '../src/lib/session-party.ts';

const entry = (id, data) => ({ id, data });
function fixture() {
  return {
    sessions: [entry('nested/session-zero', { sessionNumber: 0, draft: true, playersPresent: ['Player'], encounters: [] })],
    characters: [entry('hero', { player: 'Player', portrait: '/images/hero.webp' })],
    npcs: [entry('witness', { faction: 'guild', firstAppearance: 0 })],
    factions: [entry('guild', {})], lore: [entry('rumor', {})],
    locations: [entry('hidden', { status: 'unknown', firstVisited: 0, lore: 'rumor', faction: 'guild' })],
    journey: [entry('trip', { session: 0, route: ['hidden'], events: [{ at: 'hidden' }] })],
  };
}

test('valid hidden/draft references, nested IDs, and session zero are accepted', () => {
  assert.deepEqual(contentReferenceErrors(fixture()), []);
});

test('profile review checkpoints require published session IDs, including nested session zero', () => {
  const content = fixture();
  content.characters[0].data.reviewedThrough = 'nested/session-zero';
  content.npcs[0].data.reviewedThrough = 'missing';
  assert.equal(contentReferenceErrors(content).length, 2);
  content.sessions[0].data.draft = false;
  content.npcs[0].data.reviewedThrough = 'nested/session-zero';
  assert.deepEqual(contentReferenceErrors(content), []);
});
test('duplicate session numbers and journey assignments name both sources', () => {
  const content = fixture();
  content.sessions.push(entry('duplicate', { ...content.sessions[0].data }));
  content.journey.push(entry('duplicate', { ...content.journey[0].data }));
  assert.deepEqual(contentReferenceErrors(content), [
    'journey/duplicate: duplicate session 0 (also journey/trip)',
    'sessions/duplicate: duplicate sessionNumber 0 (also sessions/nested/session-zero)',
  ]);
});
test('orphaned journeys and hidden route/event typos are diagnosed', () => {
  const content = fixture();
  content.journey[0].data = { session: 99, route: ['typo'], events: [{ at: 'also-typo' }] };
  const errors = contentReferenceErrors(content);
  assert.equal(errors.length, 3);
  assert.ok(errors.some(error => error.includes('session references missing entry 99')));
  assert.ok(errors.some(error => error.includes('route references missing entry "typo"')));
  assert.ok(errors.some(error => error.includes('events.at references missing entry "also-typo"')));
});
test('attendance and entity references are checked without inferring knowledge', () => {
  const content = fixture();
  content.sessions[0].data.playersPresent.push('Typo');
  content.npcs[0].data = { faction: 'missing', firstAppearance: 99 };
  content.locations[0].data = { faction: 'missing', lore: 'missing', firstVisited: 99 };
  const errors = contentReferenceErrors(content);
  assert.equal(errors.length, 6);
  for (const field of ['playersPresent', 'firstAppearance', 'firstVisited', 'lore', 'faction']) {
    assert.ok(errors.some(error => error.includes(field)));
  }
});
test('image inventory includes draft covers, encounters and both portrait collections', () => {
  const content = fixture();
  content.npcs[0].data.portrait = '/images/witness.webp';
  content.sessions[0].data.cover = { image: '/images/sessions/cover.webp', alt: 'A runed stone on a tavern counter' };
  content.sessions[0].data.encounters = [{ name: 'Creature', image: '/images/creature.webp' }];
  assert.equal(contentImages(content).length, 4);
  assert.ok(contentImages(content).some(image => image.source.includes('nested/session-zero') && image.path === '/images/creature.webp'));
  assert.ok(contentImages(content).some(image => image.source === 'sessions/nested/session-zero: cover.image' && image.path === '/images/sessions/cover.webp'));
});

test('trailer inventory checks posters, video and captions even on draft recaps', () => {
  const content = fixture();
  assert.deepEqual(contentMedia(content), []);
  content.sessions[0].data.trailer = {
    poster: '/media/trailer/poster.webp', video: '/media/trailer/trailer.mp4', captions: '/media/trailer/english.vtt',
  };
  for (const draft of [true, false]) {
    content.sessions[0].data.draft = draft;
    assert.deepEqual(contentImages(content).filter(image => image.source.startsWith('sessions/nested/session-zero: trailer.')), [
      { source: 'sessions/nested/session-zero: trailer.poster', path: '/media/trailer/poster.webp' },
    ]);
    assert.deepEqual(contentMedia(content), [
      { source: 'sessions/nested/session-zero: trailer.video', path: '/media/trailer/trailer.mp4' },
      { source: 'sessions/nested/session-zero: trailer.captions', path: '/media/trailer/english.vtt' },
    ]);
  }
});

test('trailer text cites published scenes in the exact recap, including nested session zero', () => {
  const content = fixture();
  content.sessions[0].data.draft = false;
  content.sessions[0].body = '<span id="scene-found-stone" data-scene-label="The stone" class="recap-scene-anchor" tabindex="-1"></span>\n\nA stone was found.';
  content.sessions.push({ ...entry('trailer-draft', { sessionNumber: 1, draft: true, playersPresent: [], encounters: [],
    trailer: { duration: 6, transcript: [{ start: 0, end: 6, text: 'The stone was found.', sourceSession: 'nested/session-zero', sourceScene: 'scene-found-stone' }] },
  }), body: '' });
  content.sessions.push({ ...entry('another-recap', { sessionNumber: 2, draft: false, playersPresent: [], encounters: [] }),
    body: '<span id="scene-other-stone" data-scene-label="Another stone" class="recap-scene-anchor" tabindex="-1"></span>\n\nA different stone.' });
  const cue = content.sessions[1].data.trailer.transcript[0];
  cue.artSource = { sourceSession: 'another-recap', sourceScene: 'scene-other-stone' };
  assert.deepEqual(contentReferenceErrors(content), []);
  cue.sourceSession = 'missing-trailer-source';
  assert.match(contentReferenceErrors(content).join('\n'), /sessions\/trailer-draft: trailer\.transcript\[0\]\.sourceSession must reference a published session ID/);
  cue.sourceSession = 'nested/session-zero';
  content.sessions[0].data.draft = true;
  assert.match(contentReferenceErrors(content).join('\n'), /trailer\.transcript\[0\]\.sourceSession must reference a published session ID/);
  content.sessions[0].data.draft = false;
  cue.sourceScene = 'scene-other-stone';
  assert.match(contentReferenceErrors(content).join('\n'), /trailer\.transcript\[0\]\.sourceScene must reference a scene in nested\/session-zero/);
  cue.sourceScene = 'scene-found-stone';
  cue.artSource.sourceSession = 'missing-art-source';
  assert.match(contentReferenceErrors(content).join('\n'), /trailer\.transcript\[0\]\.artSource\.sourceSession must reference a published session ID/);
  cue.artSource.sourceSession = 'trailer-draft';
  assert.match(contentReferenceErrors(content).join('\n'), /trailer\.transcript\[0\]\.artSource\.sourceSession must reference a published session ID/);
  cue.artSource.sourceSession = 'another-recap';
  cue.artSource.sourceScene = 'scene-found-stone';
  assert.match(contentReferenceErrors(content).join('\n'), /trailer\.transcript\[0\]\.artSource\.sourceScene must reference a scene in another-recap/);
  delete cue.artSource;
  assert.deepEqual(contentReferenceErrors(content), []);
});

test('trailer intervals allow gaps but reject reversed, overlapping and overlong text', () => {
  const content = fixture();
  content.sessions[0].data.draft = false;
  content.sessions[0].body = '<span id="scene-camp" data-scene-label="Camp" class="recap-scene-anchor" tabindex="-1"></span>\n\nThe party rested.';
  const cue = { text: 'At camp.', sourceSession: 'nested/session-zero', sourceScene: 'scene-camp' };
  content.sessions[0].data.trailer = { duration: 6, transcript: [{ ...cue, start: 0, end: 2 }, { ...cue, start: 3, end: 6 }] };
  assert.deepEqual(contentReferenceErrors(content), []);
  for (const [change, diagnostic] of [
    [{ end: 3 }, '.end must be after start'],
    [{ end: 2 }, '.end must be after start'],
    [{ start: 1 }, '.start must not overlap or precede the previous entry'],
    [{ end: 7 }, '.end must not exceed trailer.duration'],
  ]) {
    const invalid = structuredClone(content);
    Object.assign(invalid.sessions[0].data.trailer.transcript[1], change);
    assert.deepEqual(contentReferenceErrors(invalid), [`sessions/nested/session-zero: trailer.transcript[1]${diagnostic}`]);
  }
});

test('lore illustrations inventory both the master and optional detail image', () => {
  const content = fixture();
  content.lore[0].data.illustrations = [{
    title: 'A recovered ledger', image: '/images/artifacts/ledger.webp',
    detailImage: '/images/artifacts/ledger-detail.webp', alt: 'A tattered closed book',
    caption: 'Illustrative detail of the recovered book', credit: 'Generated campaign illustration',
    sourceSession: 'nested/session-zero', sourceScene: 'scene-ledger',
  }];
  const images = contentImages(content).filter(image => image.source.startsWith('lore/rumor:'));
  assert.deepEqual(images, [
    { source: 'lore/rumor: illustrations[0].image', path: '/images/artifacts/ledger.webp' },
    { source: 'lore/rumor: illustrations[0].detailImage', path: '/images/artifacts/ledger-detail.webp' },
  ]);
  delete content.lore[0].data.illustrations[0].detailImage;
  assert.equal(contentImages(content).filter(image => image.source.startsWith('lore/rumor:')).length, 1);
});

test('lore illustrations cite an exact scene in a published recap, including nested session zero', () => {
  const content = fixture();
  content.sessions[0].body = '<span id="scene-ledger" data-scene-label="The ledger" class="recap-scene-anchor" tabindex="-1"></span>\n\nA book was recovered.';
  content.sessions[0].data.draft = false;
  content.lore[0].data.illustrations = [{
    title: 'The ledger', image: '/images/artifacts/ledger.webp', alt: 'A closed book',
    caption: 'Illustration of the recovered ledger', credit: 'Generated campaign illustration',
    sourceSession: 'nested/session-zero', sourceScene: 'scene-ledger',
  }];
  assert.deepEqual(contentReferenceErrors(content), []);
  content.lore[0].data.illustrations[0].sourceSession = 'missing-recap';
  assert.match(contentReferenceErrors(content).join('\n'), /lore\/rumor: illustrations\[0\]\.sourceSession must reference a published session ID/);
  content.lore[0].data.illustrations[0].sourceSession = 'nested/session-zero';
  content.sessions[0].data.draft = true;
  assert.match(contentReferenceErrors(content).join('\n'), /illustrations\[0\]\.sourceSession must reference a published session ID/);
  content.sessions[0].data.draft = false;
  content.sessions.push({ ...entry('other-session', { sessionNumber: 1, draft: false, playersPresent: [], encounters: [] }),
    body: '<span id="scene-wrong-book" data-scene-label="Another book" class="recap-scene-anchor" tabindex="-1"></span>\n\nA different session.' });
  content.lore[0].data.illustrations[0].sourceScene = 'scene-wrong-book';
  assert.match(contentReferenceErrors(content).join('\n'), /illustrations\[0\]\.sourceScene must reference a scene in nested\/session-zero/);
  content.sessions[0].body = '';
  content.lore[0].data.illustrations[0].sourceScene = 'scene-ledger';
  assert.match(contentReferenceErrors(content).join('\n'), /illustrations\[0\]\.sourceScene must reference a scene in nested\/session-zero/);
});

test('character moments inventory master and detail art without replacing the portrait', () => {
  const content = fixture();
  content.characters[0].data.illustrations = [{ image: '/images/moments/meeting.webp', detailImage: '/images/moments/meeting-detail.webp' }];
  const images = contentImages(content).filter(image => image.source.startsWith('characters/hero:'));
  assert.deepEqual(images, [
    { source: 'characters/hero: portrait', path: '/images/hero.webp' },
    { source: 'characters/hero: illustrations[0].image', path: '/images/moments/meeting.webp' },
    { source: 'characters/hero: illustrations[0].detailImage', path: '/images/moments/meeting-detail.webp' },
  ]);
});

test('character moments require a published source and a scene in that exact recap', () => {
  const content = fixture();
  content.sessions[0].data.draft = false;
  content.sessions[0].body = '<span id="scene-meeting" data-scene-label="The meeting" class="recap-scene-anchor" tabindex="-1"></span>\n\nA companion arrived.';
  content.sessions.push({ ...entry('another-recap', { sessionNumber: 1, draft: false, playersPresent: [], encounters: [] }),
    body: '<span id="scene-another-meeting" data-scene-label="Another meeting" class="recap-scene-anchor" tabindex="-1"></span>\n\nAnother encounter.' });
  content.characters[0].data.illustrations = [{ image: '/images/moments/meeting.webp', sourceSession: 'nested/session-zero', sourceScene: 'scene-meeting' }];
  assert.deepEqual(contentReferenceErrors(content), []);
  const moment = content.characters[0].data.illustrations[0];
  moment.sourceSession = 'missing-moment-source';
  assert.match(contentReferenceErrors(content).join('\n'), /characters\/hero: illustrations\[0\]\.sourceSession must reference a published session ID/);
  moment.sourceSession = 'nested/session-zero';
  content.sessions[0].data.draft = true;
  assert.match(contentReferenceErrors(content).join('\n'), /characters\/hero: illustrations\[0\]\.sourceSession must reference a published session ID/);
  content.sessions[0].data.draft = false;
  moment.sourceScene = 'scene-another-meeting';
  assert.match(contentReferenceErrors(content).join('\n'), /characters\/hero: illustrations\[0\]\.sourceScene must reference a scene in nested\/session-zero/);
});

test('replacement characters require explicit selection even for retired originals and draft recaps', () => {
  const content = fixture();
  content.characters[0].data.status = 'retired';
  content.characters.push(entry('replacement', { player: 'Player', status: 'active' }));
  assert.match(contentReferenceErrors(content).join('\n'), /playersPresent is ambiguous.*charactersPresent/);
  content.sessions[0].data.charactersPresent = ['hero'];
  assert.deepEqual(contentReferenceErrors(content), []);
  assert.deepEqual(resolveSessionParty(content.sessions[0], content.characters).party.map(c => c.id), ['hero']);
  content.sessions[0].data.charactersPresent = ['replacement'];
  assert.deepEqual(resolveSessionParty(content.sessions[0], content.characters).party.map(c => c.id), ['replacement']);
  content.sessions[0].data.charactersPresent = [];
  assert.deepEqual(resolveSessionParty(content.sessions[0], content.characters).party, []);
});

test('explicit cast rejects missing/duplicate IDs and remains separate from player attendance', () => {
  const content = fixture();
  content.sessions[0].data.charactersPresent = ['hero', 'hero', 'missing'];
  const errors = contentReferenceErrors(content);
  assert.equal(errors.length, 2);
  assert.ok(errors.some(error => error.includes('repeats character')));
  assert.ok(errors.some(error => error.includes('missing character')));
  content.sessions[0].data.charactersPresent = ['hero'];
  content.sessions[0].data.playersPresent = [];
  assert.deepEqual(contentReferenceErrors(content), []);
  assert.equal(resolveSessionParty(content.sessions[0], content.characters).party.length, 1);
});
