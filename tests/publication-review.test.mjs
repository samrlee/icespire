import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRecord, reviewReport } from '../scripts/publication-review.mjs';

const md = data => `---\n${data}\n---\nBody draft: true is not frontmatter.\n`;
const initial = () => new Map([
  ['src/content/sessions/session-1.md', md('sessionNumber: 1\nplayersPresent: [Sam]')],
  ['src/content/characters/dax.md', md('player: Sam')],
  ['src/content/locations/mine.md', md('status: known\ninteriorSeen: false')],
  ['src/content/current-state/current.yaml', 'sourceSession: session-1\ngroups:\n  - characters: [dax]\n    location: mine'],
]);

test('profile freshness distinguishes absent, older, current and invalid explicit reviews', () => {
  const after = initial();
  after.set('src/content/sessions/nested/latest.md', md('sessionNumber: 2'));
  after.set('src/content/sessions/draft.md', md('sessionNumber: 3\ndraft: true'));
  after.set('src/content/npcs/older.md', md('reviewedThrough: session-1'));
  after.set('src/content/npcs/current.md', md('reviewedThrough: nested/latest'));
  after.set('src/content/npcs/invalid.md', md('reviewedThrough: draft'));
  const report = reviewReport(initial(), after, 'base');
  assert.match(report, /characters\/dax: No review checkpoint recorded/);
  assert.match(report, /npcs\/older: Reviewed through Session 1\. Newer recap available/);
  assert.match(report, /npcs\/current: Reviewed through Session 2\. Matches latest/);
  assert.match(report, /npcs\/invalid: Invalid checkpoint/);
  assert.match(report, /reviewedThrough must reference a published session ID/);
});

test('unchanged records report no transitions and current snapshot', () => {
  const windows = new Map([...initial()].map(([file, text]) => [file, text.replaceAll('\n', '\r\n')]));
  const report = reviewReport(initial(), windows, 'base');
  assert.match(report, /No campaign files changed/);
  assert.match(report, /No publication gate changes/);
  assert.match(report, /current by source session number/);
  assert.match(report, /No collection-reference problems/);
});

test('nested YAML-comment drafts, visit/interior gates, removals and stale state are distinct', () => {
  const before = initial();
  const after = initial();
  after.set('src/content/sessions/nested/draft.md', md('sessionNumber: 3\ndraft: true # unpublished'));
  after.set('src/content/sessions/session-2.md', md('sessionNumber: 2'));
  after.set('src/content/locations/mine.md', md('status: visited\ninteriorSeen: true'));
  let report = reviewReport(before, after, 'base');
  assert.match(report, /Added: src\/content\/sessions\/nested\/draft.md/);
  assert.doesNotMatch(report, /Recap nested\/draft:/);
  assert.match(report, /Recap session-2: newly eligible/);
  assert.match(report, /Region marker mine: newly eligible/);
  assert.match(report, /Interior gate mine: newly eligible/);
  assert.match(report, /Snapshot is behind/);
  report = reviewReport(after, before, 'base');
  assert.match(report, /Deleted: src\/content\/sessions\/session-2.md/);
  assert.match(report, /Interior gate mine: no longer eligible/);
  assert.match(report, /Recap session-2: no longer eligible/);
});

test('missing references and invalid snapshot sources are visible; report escapes repository text', () => {
  const after = initial();
  after.set('src/content/npcs/<img>.md', md('faction: "<script>"'));
  after.set('src/content/current-state/current.yaml', 'sourceSession: absent\ngroups:\n  - characters: [dax, dax, missing]\n    location: nowhere');
  const report = reviewReport(initial(), after, '<base>');
  assert.match(report, /references missing entry/);
  assert.match(report, /unknown or repeated character dax/);
  assert.match(report, /unknown or repeated character missing/);
  assert.match(report, /unknown location nowhere/);
  assert.match(report, /source must reference a published recap/);
  assert.doesNotMatch(report, /<img>|<script>|<base>/);
  assert.match(report, /&#60;/);
});

test('only parsed frontmatter controls gates; malformed records fail explicitly', () => {
  assert.equal(parseRecord('nested.md', md('draft: false')).draft, false);
  assert.throws(() => parseRecord('bad.md', 'body'), /missing frontmatter/);
  assert.throws(() => parseRecord('bad.md', '---\ndraft: true'), /unclosed frontmatter/);
  assert.throws(() => parseRecord('bad.yaml', 'draft: [broken'));
  const after = initial();
  after.set('src/content/locations/mine.md', md('status: known\ninteriorSeen: true'));
  assert.match(reviewReport(initial(), after, 'base'), /No publication gate changes/);
});

test('review resolves character and artifact scene citations from Markdown bodies, excluding frontmatter', () => {
  const after = initial();
  const marker = '<span id="scene-found-book" data-scene-label="The book" class="recap-scene-anchor" tabindex="-1"></span>';
  const frontmatterMarker = marker.replace('scene-found-book', 'scene-frontmatter-only');
  // BOM and CRLF are accepted frontmatter forms; scene parsing still receives
  // just the authored body and must never treat the summary as a source scene.
  after.set('src/content/sessions/nested/latest.md', `\uFEFF---\r\nsessionNumber: 2\r\nsummary: ${JSON.stringify(frontmatterMarker)}\r\n---\r\n\r\n${marker}\r\n\r\nA book was recovered.\r\n`);
  const illustration = `illustrations:
  - title: The recovered book
    image: /images/book.webp
    alt: A closed book
    caption: An illustration of the book
    credit: Generated campaign illustration
    sourceSession: nested/latest
    sourceScene: scene-found-book`;
  after.set('src/content/characters/dax.md', md(`player: Sam\n${illustration}`));
  after.set('src/content/lore/book.md', md(`title: The book\n${illustration}`));
  assert.match(reviewReport(initial(), after, 'base'), /No collection-reference problems/);
  after.set('src/content/lore/book.md', md(`title: The book\n${illustration.replace('sourceScene: scene-found-book', 'sourceScene: scene-frontmatter-only')}`));
  const report = reviewReport(initial(), after, 'base');
  assert.match(report, /lore\/book: illustrations&#91;0&#93;\.sourceScene must reference a scene in nested\/latest/);
  assert.doesNotMatch(report, /characters\/dax: illustrations.*sourceScene/);
});

test('review reports malformed authored recap scenes rather than losing their bodies', () => {
  const after = initial();
  const marker = '<span id="scene-repeated" data-scene-label="The meeting" class="recap-scene-anchor" tabindex="-1"></span>';
  after.set('src/content/sessions/session-1.md', `---\nsessionNumber: 1\nplayersPresent: [Sam]\n---\n${marker}\n\nThe first scene.\n\n${marker}\n\nThe repeated scene.\n`);
  assert.match(reviewReport(initial(), after, 'base'), /sessions\/session-1: Duplicate recap scene: scene-repeated/);
});
