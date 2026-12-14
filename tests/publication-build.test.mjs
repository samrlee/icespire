import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { parse } from 'parse5';

const root = fileURLToPath(new URL('../', import.meta.url));
const prefix = 'publication-fixture';
const drafts = [
  { id: `${prefix}-draft`, number: 1001, flag: 'true' },
  { id: `${prefix}/nested-draft`, number: 1003, flag: 'true' },
  { id: `${prefix}-comment-draft`, number: 1005, flag: 'true # awaiting review' },
];
const published = [
  { id: `${prefix}-body`, number: 1002, body: 'draft: true\n\nPUBLICATION_BODY_SENTINEL' },
  { id: `${prefix}/nested-published`, number: 1004, body: 'PUBLICATION_NESTED_SENTINEL' },
  { id: `${prefix}-last`, number: 1006, body: 'PUBLICATION_LAST_SENTINEL' },
];
const places = [
  { id: `${prefix}-a`, name: 'Fixture Visited A', status: 'visited', interiorSeen: false },
  { id: `${prefix}-b`, name: 'Fixture Visited B', status: 'visited', interiorSeen: true },
  { id: `${prefix}-known`, name: 'Fixture Known Place', status: 'known', interiorSeen: true },
  { id: `${prefix}-rumored`, name: 'Fixture Rumored Place', status: 'rumored', interiorSeen: true },
  { id: `${prefix}-unknown`, name: 'Fixture Unknown Place', status: 'unknown', interiorSeen: true },
  { id: `${prefix}-interior-only`, name: 'Fixture Shut Entrance', status: 'visited', interiorSeen: false },
];
const [a, b, known, rumored, unknown, shut] = places;

async function put(site, relative, contents) {
  const target = path.join(site, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents);
}

async function fixtures(site) {
  const source = await readFile(path.join(site, 'src/content/sessions/session-10.md'), 'utf8');
  const strip = source.match(/<figure id="recap-comic-goodberries"[\s\S]*?\n<\/figure>/)[0]
    .replaceAll('#scene-goodberries', '#scene-fixture-start');
  for (const session of [...drafts, ...published]) {
    const body = session.body ?? `PUBLICATION_DRAFT_${session.number}`;
    // Unique source bytes let the assembled-build test distinguish generated
    // published cover routes from draft originals in public/. Keep the latest
    // fixture without a cover to exercise the optional-art fallback too.
    const hasCover = session !== published.at(-1);
    if (hasCover) {
      const width = session === published[1] ? 320 : 800;
      const image = await sharp({ create: { width, height: width * 9 / 16, channels: 3,
        background: { r: session.number % 20, g: 230, b: 70 } } }).webp().toBuffer();
      await put(site, `public/images/sessions/${prefix}-${session.number}.webp`, image);
    }
    await put(site, `src/content/sessions/${session.id}.md`, `---
title: Publication fixture ${session.number}
sessionNumber: ${session.number}
date: 2026-09-19
summary: ${body.split('\n').at(-1)}
${hasCover ? `cover:
  image: /images/sessions/${prefix}-${session.number}.webp
  alt: PUBLICATION_COVER_ALT_${session.number}
  caption: PUBLICATION_COVER_CAPTION_${session.number}
` : ''}encounters:
  - name: PUBLICATION_REPORTED_ENCOUNTER
    image: /images/creatures/orc.webp
    href: /map/#${known.id}
  - name: PUBLICATION_UNSEEN_ENCOUNTER
    image: /images/creatures/orc.webp
    href: /map/${shut.id}/
  - name: PUBLICATION_VISITED_ENCOUNTER
    image: /images/creatures/orc.webp
    href: /map/#${a.id}
${session.flag ? `draft: ${session.flag}\n` : ''}---
<span id="scene-fixture-start" data-scene-label="Fixture part" class="recap-scene-anchor" tabindex="-1"></span>

${body}

The report mentioned ${known.name} and ${rumored.name}.
${session.number === 1006 ? 'Only the queen was mentioned.' : 'Dax heard about Thornton. Dax discussed Thornton again.'}
${session.number === published[1].number ? 'Moment Fixture Hero watched.' : ''}

${session.flag || session === published[1] ? strip.replace('Two goodberries', `COMIC_FIXTURE_${session.number}`) : ''}
`);
    const route = session.number === 1002
      ? [a.id, known.id, b.id, rumored.id, unknown.id]
      : [a.id, b.id, a.id];
    await put(site, `src/content/journey/${prefix}-${session.number}.yaml`, `session: ${session.number}
route: ${JSON.stringify(route)}
events:
  - at: ${a.id}
    title: ${session.flag ? `PUBLICATION_DRAFT_EVENT_${session.number}` : `PUBLICATION_EVENT_${session.number}`}
  - at: ${unknown.id}
    title: PUBLICATION_UNMAPPED_EVENT
`);
  }
  for (const place of places) {
    await put(site, `src/content/locations/${place.id}.md`, `---
name: ${place.name}
x: ${place === b ? 123 : 100}
y: 100
status: ${place.status}
interiorSeen: ${place.interiorSeen}
lore: ${place.id}
summary: PUBLICATION_LOCATION_${place.status}_${place.id}
---
PUBLICATION_LOCATION_BODY_${place.id}
`);
    await put(site, `src/content/lore/${place.id}.md`, `---
title: Report about ${place.name}
---
PUBLICATION_REPORT mentions ${place.name}.
`);
  }
  for (const [name, width, height, background] of [
    ['master', 800, 450, '#6c8674'], ['detail', 320, 320, '#8e6c4e'], ['unregistered', 41, 29, '#42556d'],
  ]) {
    await put(site, `public/images/artifacts/${prefix}-${name}.webp`,
      await sharp({ create: { width, height, channels: 3, background } }).webp().toBuffer());
  }
  const illustration = title => `  - title: ${title}
    image: /images/artifacts/${prefix}-master.webp
    detailImage: /images/artifacts/${prefix}-detail.webp
    alt: PUBLICATION_ARTIFACT_ALT
    caption: PUBLICATION_ARTIFACT_CAPTION
    credit: Generated fixture illustration
    sourceSession: ${published[1].id}
    sourceScene: scene-fixture-start
`;
  await put(site, `src/content/lore/${prefix}-illustrated.md`, `---
title: PUBLICATION_ILLUSTRATED_LORE
illustrations:
${illustration('PUBLICATION_ARTIFACT_A')}${illustration('PUBLICATION_ARTIFACT_B').replace(/^    detailImage:.*\n/m, '')}---
PUBLICATION_ILLUSTRATED_PROSE
`);
  await put(site, `src/content/lore/${prefix}-illustrated-single.md`, `---
title: PUBLICATION_SINGLE_ILLUSTRATION
illustrations:
${illustration('PUBLICATION_ARTIFACT_SINGLE')}---
PUBLICATION_SINGLE_PROSE
`);
  for (const [name, width, height, background] of [
    ['hero', 960, 540, '#9b8e7c'], ['hero-detail', 320, 320, '#5a7281'],
  ]) {
    await put(site, `public/images/moments/${prefix}-${name}.webp`,
      await sharp({ create: { width, height, channels: 3, background } }).webp().toBuffer());
  }
  await put(site, `src/content/characters/${prefix}-hero.md`, `---
name: Moment Fixture Hero
player: MomentFixturePlayer
ancestry: Wood Elf
class: Ranger
portrait: /images/characters/sage.webp
reviewedThrough: ${published[1].id}
illustrations:
  - title: PUBLICATION_CHARACTER_MOMENT
    image: /images/moments/${prefix}-hero.webp
    detailImage: /images/moments/${prefix}-hero-detail.webp
    alt: PUBLICATION_CHARACTER_MOMENT_ALT
    caption: PUBLICATION_CHARACTER_MOMENT_CAPTION
    credit: Generated character fixture
    sourceSession: ${published[1].id}
    sourceScene: scene-fixture-start
---
PUBLICATION_CHARACTER_PROSE
`);
  // Synthetic geometry/legend exist only in the disposable copy. Every state
  // has a registered map, so missing output actually exercises the gates.
  await put(site, 'src/components/map/submaps/PublicationFixture.astro', `---
interface Props { interior?: boolean }
const { interior = false } = Astro.props;
---
<g id="PUBLICATION_EXTERIOR"><path d="M0 0 H10" /></g>
{interior && <g id="PUBLICATION_INTERIOR_GEOMETRY"><title>PUBLICATION_INTERIOR_TOOLTIP</title><path d="M1 1 H9" /></g>}
`);
  await put(site, `src/pages/${prefix}-shrine-exterior.astro`, `---
import ShrineOfSavras from '../components/map/submaps/ShrineOfSavras.astro';
---
<svg><ShrineOfSavras interior={false} /></svg>
`);
  const registryPath = path.join(site, 'src/components/map/submaps/registry.ts');
  const registry = await readFile(registryPath, 'utf8');
  await writeFile(registryPath,
    `import PublicationFixture from './PublicationFixture.astro';\n` + registry.replace(
      'export const submaps: Record<string, SubmapEntry> = {',
      'export const submaps: Record<string, SubmapEntry> = {\n' + places.map(place => `
  '${place.id}': {
    Component: PublicationFixture, width: 10, height: 10,
    interiorOnly: ${place === shut},
    legend: [
      { label: 'PUBLICATION_EXTERIOR_KEY' },
      { label: 'PUBLICATION_INTERIOR_KEY', note: 'PUBLICATION_INTERIOR_NOTE', interior: true },
    ],
  },`).join('\n')));
}

async function build(site) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'node_modules/astro/bin/astro.mjs'), 'build'], {
      cwd: site, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`Fixture build failed (${code}):\n${output}`)));
  });
}

async function filesIn(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(full));
    else files.push(full);
  }
  return files;
}

function jsonIsland(html, id) {
  const match = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`));
  assert.ok(match, `missing ${id} JSON island`);
  return JSON.parse(match[1]);
}

test('production publication across assembled routes, indexes, maps and navigation', async t => {
  const site = await mkdtemp(path.join(tmpdir(), 'icespire-publication-'));
  try {
    // No writes to campaign files or the real dist/. No old build/cache is copied.
    for (const item of ['src', 'public', 'offical-assets/Maps', 'docs', 'integrations', 'astro.config.mjs', 'tsconfig.json', 'package.json']) {
      await cp(path.join(root, item), path.join(site, item), { recursive: true });
    }
    // Dependencies are reused through a symlink, but Astro's default
    // node_modules/.astro cache contains parsed content. Keep every fixture's
    // mutable content and Vite caches inside its disposable directory so a
    // parallel real build can never read synthetic campaign entries.
    const configPath = path.join(site, 'astro.config.mjs');
    const config = await readFile(configPath, 'utf8');
    const configStart = 'export default defineConfig({';
    assert.equal(config.split(configStart).length, 2, 'fixture cache override needs the expected config entry point');
    await writeFile(configPath, config.replace(configStart, `${configStart}
  cacheDir: './.publication-cache/',
  vite: { cacheDir: './.publication-vite-cache/' },`));
    await symlink(path.join(root, 'node_modules'), path.join(site, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    await fixtures(site);
    // Review metadata is authored only in this disposable fixture, never inferred.
    for (const [profile, checkpoint] of [['characters/dax', published[1].id], ['npcs/holia-thornton', published[2].id], ['characters/rut', null]]) {
      const file = `src/content/${profile}.md`;
      const original = await readFile(path.join(site, file), 'utf8');
      const withoutReview = original.replace(/^reviewedThrough:.*\n/m, '');
      await put(site, file, checkpoint ? withoutReview.replace('---', `---\nreviewedThrough: ${checkpoint}`) : withoutReview);
    }
    await build(site);
    const dist = path.join(site, 'dist');
    const files = await filesIn(dist);
    const html = relative => readFile(path.join(dist, relative), 'utf8');
    const map = await html('map/index.html');
    const timeline = await html('timeline/index.html');
    const recap = await html(`sessions/${published[0].id}/index.html`);
    const search = JSON.parse(await html('search-index.json'));
    const sitemap = (await Promise.all(files.filter(f => /sitemap.*\.xml$/.test(f)).map(f => readFile(f, 'utf8')))).join('\n');
    const textFiles = files.filter(f => /\.(html|json|xml|js|txt)$/.test(f));
    const allText = (await Promise.all(textFiles.map(f => readFile(f, 'utf8')))).join('\n');

    await t.test('fixture content cache stays in its disposable directory', async () => {
      const cache = await readFile(path.join(site, '.publication-cache/data-store.json'), 'utf8');
      for (const session of [...drafts, ...published]) {
        assert.ok(cache.includes(session.id), `isolated content cache contains ${session.id}`);
      }
    });

    await t.test('plain, nested and YAML-comment drafts emit no artifacts or public contributions', () => {
      for (const draft of drafts) {
        assert.ok(!files.includes(path.join(dist, `sessions/${draft.id}/index.html`)));
        assert.ok(!files.includes(path.join(dist, `og/sessions/${draft.id}.png`)));
        assert.ok(!allText.includes(draft.id), `draft URL leaked: ${draft.id}`);
        assert.ok(!allText.includes(`Publication fixture ${draft.number}`));
        assert.ok(!allText.includes(`PUBLICATION_DRAFT_${draft.number}`));
        assert.ok(!allText.includes(`PUBLICATION_DRAFT_EVENT_${draft.number}`));
        assert.ok(!allText.includes(`PUBLICATION_COVER_ALT_${draft.number}`));
        assert.ok(!allText.includes(`PUBLICATION_COVER_CAPTION_${draft.number}`));
        assert.ok(!allText.includes(`COMIC_FIXTURE_${draft.number}`));
        assert.ok(!map.includes(`data-session="${draft.number}"`));
      }
    });

    await t.test('comics follow published nested recaps and stay out of the search and Ask prose', async () => {
      for (const file of ['index.html', 'gallery/index.html']) {
        const page = await html(file);
        assert.ok(page.includes(`COMIC_FIXTURE_${published[1].number}`));
        assert.ok(page.includes(`data-scene="/sessions/${published[1].id}/#scene-fixture-start"`));
      }
      assert.ok(!JSON.stringify(search).includes('COMIC_FIXTURE_'));
    });

    await t.test('storybook templates respect cutoffs, draft gaps and coverless chapters', async () => {
      const pages = html => html.match(/<template\b[^>]*id="story-pages"[^>]*>([\s\S]*?)<\/template>/)?.[1] ?? '';
      const limited = pages(await html(`catch-up/${published[0].id}/index.html`));
      assert.ok(limited.includes('PUBLICATION_COVER_ALT_1002'));
      assert.ok(!limited.includes('PUBLICATION_COVER_ALT_1004'));
      assert.ok(!limited.includes('data-chapter="1004"'));
      for (const file of ['index.html', 'timeline/index.html', `catch-up/${published[2].id}/index.html`]) {
        const chapters = pages(await html(file));
        const numbers = [...chapters.matchAll(/data-chapter="(\d+)"/g)].map(m => Number(m[1]));
        assert.deepEqual(numbers.filter(n => n > 1000), [1002, 1004, 1006]);
        assert.ok(chapters.includes(`href="/sessions/${published[1].id}/"`));
        const last = chapters.slice(chapters.indexOf('data-chapter="1006"'));
        assert.ok(last.includes('Publication fixture 1006'));
        assert.ok(!last.includes('<img'));
      }
    });

    await t.test('search thumbnails match published destinations and stay outside Ask documents', async () => {
      const art = JSON.parse(await html('search-art.json'));
      const gallery = JSON.parse(await html('gallery-search.json'));
      assert.ok(!sitemap.includes('/search-art.json'));
      assert.ok(!sitemap.includes('/gallery-search.json'));
      assert.ok(gallery.some(doc => doc.kind === 'Comic' && doc.sessionNumber === published[1].number));
      assert.ok(gallery.every(doc => art[doc.href] && !search.some(source => source.href === doc.href)));
      assert.ok(search.every(doc => !('srcset' in doc) && !('thumbnail' in doc)));
      for (const draft of drafts) assert.ok(!art[`/sessions/${draft.id}/`]);
      for (const place of [known, rumored, unknown]) assert.ok(!art[`/map/#${place.id}`]);
      for (const session of published.slice(0, 2)) {
        assert.match(art[`/sessions/${session.id}/`], /^\/session-covers\//);
      }
      assert.ok(!art[`/sessions/${published[2].id}/`], 'coverless fixture stays text-only');
      assert.match(art[`/characters/${prefix}-hero/`], /^\/portraits\//);
      for (const [href, srcset] of Object.entries(art)) {
        assert.ok([...search, ...gallery].some(doc => doc.href === href), `thumbnail has a published search result at ${href}`);
        for (const candidate of srcset.split(',')) {
          const [file, descriptor] = candidate.trim().split(/\s+/);
          const image = await sharp(await readFile(path.join(dist, file))).metadata();
          assert.equal(image.format, 'webp');
          assert.equal(descriptor, `${image.width}w`);
          assert.ok(image.width <= 160);
        }
      }
    });

    await t.test('covers generate responsive published images, retain dimensions and preserve optional-art fallbacks', async () => {
      assert.ok(!sitemap.includes('/session-covers/'));
      const sources = new Map();
      const timelineChapters = [];
      const attrsOf = node => Object.fromEntries((node.attrs ?? []).map(attr => [attr.name, attr.value]));
      const textOf = node => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(textOf).join('');
      const walk = (node, images) => {
        const attrs = attrsOf(node);
        if (node.tagName === 'a' && attrs.class?.split(' ').includes('tl-chapter')) timelineChapters.push({ node, attrs });
        if (node.tagName === 'img' && attrs.src?.startsWith('/session-covers/')) {
          assert.ok(attrs.width && attrs.height && attrs.sizes, 'cover reserves dimensions and declares display size');
          images?.push(attrs);
          for (const candidate of attrs.srcset.split(', ')) {
            const [href, descriptor] = candidate.split(' ');
            sources.set(href, Number(descriptor.slice(0, -1)));
          }
        }
        for (const child of node.childNodes ?? []) walk(child, images);
      };
      walk(parse(timeline));
      const timelineNumbers = timelineChapters.map(chapter => Number(chapter.attrs['aria-labelledby'].replace('timeline-session-', '')));
      assert.ok(timelineNumbers.every(Number.isFinite), 'timeline chapter names identify session headings');
      assert.deepEqual(timelineNumbers, [...timelineNumbers].sort((a, b) => a - b), 'timeline chapters stay chronological');
      for (const draft of drafts) assert.ok(!timelineNumbers.includes(draft.number), 'drafts have no timeline chapter');
      const firstChapterImage = timelineChapters[0].node.childNodes.find(node => node.tagName === 'img');
      assert.equal(attrsOf(firstChapterImage).loading, 'eager');
      assert.equal(attrsOf(firstChapterImage).fetchpriority, 'high');
      for (const session of published.slice(0, 2)) {
        const page = await html(`sessions/${session.id}/index.html`);
        assert.ok(page.includes(`alt="PUBLICATION_COVER_ALT_${session.number}"`));
        assert.ok(page.includes(`PUBLICATION_COVER_CAPTION_${session.number}`));
        assert.doesNotMatch(page, /data-scene-motion(?:=|-)|scene-motion-effects|living-session-cover/, 'published art has no motion layers or preference');
        walk(parse(page));
        const image = await readFile(path.join(site, `public/images/sessions/${prefix}-${session.number}.webp`));
        const hash = createHash('sha256').update(image).digest('hex').slice(0, 16);
        const generated = files.filter(file => file.includes(`/session-covers/${hash}-`));
        assert.ok(generated.length > 0, 'published artwork emits responsive routes');
        const original = await sharp(image).metadata();
        const chapter = timelineChapters.find(chapter => chapter.attrs.href === `/sessions/${session.id}/`);
        assert.ok(chapter, `published Session ${session.number} has a native timeline chapter link`);
        const headerImage = chapter.node.childNodes.find(node => node.tagName === 'img');
        assert.ok(headerImage, `Session ${session.number} retains its timeline artwork`);
        const headerAttrs = attrsOf(headerImage);
        assert.ok(headerAttrs.class.split(' ').includes('tl-chapter-cover'));
        assert.equal(headerAttrs.alt, '', 'chapter artwork is decorative beside its named recap link');
        assert.equal(Number(headerAttrs.width), original.width);
        assert.equal(Number(headerAttrs.height), original.height);
        assert.equal(headerAttrs.loading, 'lazy');
        assert.equal(headerAttrs.fetchpriority, 'auto');
        assert.ok(headerAttrs.src.startsWith(`/session-covers/${hash}-`), 'timeline fallback source matches its recap artwork');
        for (const candidate of headerAttrs.srcset.split(', ')) {
          const [href, width] = candidate.split(' ');
          assert.ok(href.startsWith(`/session-covers/${hash}-`), 'timeline artwork belongs to the matching published recap');
          assert.ok(Number(width.slice(0, -1)) <= Math.min(1200, original.width), 'timeline artwork is capped without enlarging small sources');
        }
        for (const file of generated) {
          const variant = await sharp(await readFile(file)).metadata();
          assert.ok(variant.width <= original.width, 'small source artwork is not enlarged');
          assert.equal(variant.format, 'webp');
          assert.ok(Math.abs(variant.height - variant.width * 9 / 16) <= 1);
        }
        // The synthetic green artwork must appear in the actual social PNG,
        // rather than a route silently falling back to the text-only card.
        const social = await sharp(await readFile(path.join(dist, `og/sessions/${session.id}.png`)))
          .removeAlpha().raw().toBuffer({ resolveWithObject: true });
        assert.equal(social.info.width, 1200);
        assert.equal(social.info.height, 630);
        let artPixels = 0;
        for (let i = 0; i < social.data.length; i += social.info.channels) {
          if (social.data[i + 1] > social.data[i] + 20 && social.data[i + 1] > social.data[i + 2] + 20) artPixels++;
        }
        assert.ok(artPixels > social.info.width * social.info.height / 10, 'social preview contains its session artwork');
      }
      for (const session of published) {
        const chapter = timelineChapters.find(chapter => chapter.attrs.href === `/sessions/${session.id}/`);
        assert.ok(chapter, `Session ${session.number} remains linked with or without artwork`);
        const headingId = `timeline-session-${session.number}`;
        assert.equal(chapter.attrs['aria-labelledby'], headingId);
        const copy = chapter.node.childNodes.find(node => attrsOf(node).class?.split(' ').includes('tl-chapter-copy'));
        assert.ok(copy, 'timeline chapter retains its text equivalent');
        const heading = copy.childNodes.find(node => node.tagName === 'h2');
        assert.equal(attrsOf(heading).id, headingId);
        assert.ok(textOf(heading).includes(`Publication fixture ${session.number}`));
        assert.ok(textOf(copy).includes('September 19, 2026'));
        assert.ok(textOf(copy).includes(session.body.split('\n').at(-1)));
        if (session === published.at(-1)) assert.ok(!chapter.node.childNodes.some(node => node.tagName === 'img'), 'a coverless recap keeps a native text-only chapter link');
      }
      const recapCovers = page => {
        const images = [];
        walk(parse(page), images);
        const isPreview = image => image.class?.split(' ').includes('pager-cover');
        const previews = images.filter(isPreview);
        for (const preview of previews) {
          assert.equal(preview.alt, '', 'the neighboring session title names its link');
          assert.equal(preview.loading, 'lazy');
        }
        return { covers: images.filter(image => !isPreview(image)), previews };
      };
      for (let number = 0; number <= 10; number++) {
        const page = await html(`sessions/session-${number}/index.html`);
        const { covers: images, previews } = recapCovers(page);
        assert.ok(previews.length > 0, `Session ${number} has illustrated adjacent navigation`);
        assert.equal(images.length, 1, `Session ${number} retains one responsive cover`);
        assert.ok(images[0].alt.trim(), `Session ${number} retains its image description`);
        assert.equal(images[0].loading, 'eager');
        assert.equal(images[0].fetchpriority, 'high');
        assert.doesNotMatch(page, /data-scene-motion(?:=|-)|scene-motion-effects|living-session-cover/, `Session ${number} has no motion layers or preference`);
      }
      for (const route of ['sessions/index.html', 'index.html']) {
        const page = await html(route);
        assert.doesNotMatch(page, /data-scene-motion(?:=|-)|scene-motion-effects|living-session-cover/, 'recap cards and home remain static without a motion preference');
        assert.ok(!/<(?:video|canvas)\b/i.test(page));
        walk(parse(page));
      }
      const fallback = await html(`sessions/${published.at(-1).id}/index.html`);
      const { covers, previews } = recapCovers(fallback);
      assert.equal(covers.length, 0, 'coverless recap has no header illustration');
      assert.equal(previews.length, 1, 'coverless recap retains the preceding session preview');
      const previous = await html(`sessions/${published.at(-2).id}/index.html`);
      assert.equal(previews[0].src, recapCovers(previous).covers[0].src);
      assert.ok(sources.size > 0);
      for (const [href, width] of sources) {
        const metadata = await sharp(await readFile(path.join(dist, href))).metadata();
        assert.equal(metadata.width, width, href);
        assert.equal(metadata.format, 'webp');
      }
      for (const draft of drafts) {
        const image = await readFile(path.join(site, `public/images/sessions/${prefix}-${draft.number}.webp`));
        const hash = createHash('sha256').update(image).digest('hex').slice(0, 16);
        assert.ok(!files.some(file => file.includes(`/session-covers/${hash}-`)), 'draft artwork has no responsive route');
      }
      const socialCard = await sharp(await readFile(path.join(dist, `og/sessions/${published.at(-1).id}.png`))).metadata();
      assert.equal(socialCard.width, 1200);
      assert.equal(socialCard.height, 630);
    });

    await t.test('lore galleries publish only registered responsive art with full-image links and exact source scenes', async () => {
      assert.ok(!sitemap.includes('/lore-illustrations/'));
      const hashes = new Map();
      for (const name of ['master', 'detail', 'unregistered']) {
        const bytes = await readFile(path.join(site, `public/images/artifacts/${prefix}-${name}.webp`));
        hashes.set(name, createHash('sha256').update(bytes).digest('hex').slice(0, 16));
      }
      const advertised = new Map();
      const imagesIn = (page, className = 'lore-illustration-image') => {
        const images = [];
        const walk = node => {
          const attrs = Object.fromEntries((node.attrs ?? []).map(attr => [attr.name, attr.value]));
          if (node.tagName === 'img' && attrs.class?.split(' ').includes(className)) images.push(attrs);
          for (const child of node.childNodes ?? []) walk(child);
        };
        walk(parse(page));
        return images;
      };
      const gallery = await html(`lore/${prefix}-illustrated/index.html`);
      const images = imagesIn(gallery);
      assert.equal(images.length, 2);
      assert.ok(images[0].src.includes(hashes.get('detail')), 'multi-image cards display an authored detail crop');
      assert.ok(images[1].src.includes(hashes.get('master')), 'cards without a detail use the master');
      assert.deepEqual(images.map(image => [Number(image.width), Number(image.height)]), [[320, 320], [800, 450]]);
      const single = await html(`lore/${prefix}-illustrated-single/index.html`);
      const hero = imagesIn(single);
      assert.equal(hero.length, 1);
      assert.ok(hero[0].src.includes(hashes.get('master')), 'a singleton feature keeps the complete master even when a detail is authored');
      assert.deepEqual([Number(hero[0].width), Number(hero[0].height)], [800, 450]);
      for (const page of [gallery, single]) {
        assert.ok(page.includes(`href="/images/artifacts/${prefix}-master.webp"`));
        assert.ok(page.includes(`href="/sessions/${published[1].id}/#scene-fixture-start"`));
        assert.ok(page.includes('PUBLICATION_ARTIFACT_CAPTION'));
        assert.ok(page.includes('Generated fixture illustration'));
        assert.ok(!/<(?:video|canvas)\b/i.test(page));
        for (const image of imagesIn(page)) {
          assert.ok(image.alt && image.width && image.height && image.sizes && image.srcset);
          for (const candidate of image.srcset.split(', ')) {
            const [href, descriptor] = candidate.split(' ');
            advertised.set(href, Number(descriptor.slice(0, -1)));
          }
        }
      }
      const codex = await html('codex/index.html');
      const attrsOf = node => Object.fromEntries((node.attrs ?? []).map(attr => [attr.name, attr.value]));
      const textOf = node => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(textOf).join('');
      const cards = [];
      const walkCards = node => {
        if (node.tagName === 'article' && attrsOf(node).class?.split(' ').includes('codex-lore-card')) cards.push(node);
        for (const child of node.childNodes ?? []) walkCards(child);
      };
      walkCards(parse(codex));
      const titles = [];
      for (const card of cards) {
        const links = card.childNodes.filter(node => node.tagName === 'a');
        assert.equal(links.length, 1, 'each Codex lore card keeps one native link');
        const copy = links[0].childNodes.find(node => attrsOf(node).class?.split(' ').includes('codex-lore-copy'));
        const heading = copy.childNodes.find(node => node.tagName === 'h2');
        assert.equal(attrsOf(links[0])['aria-labelledby'], attrsOf(heading).id, 'the card link is named by its unique title');
        titles.push(textOf(heading).trim());
      }
      assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b)), 'Codex lore stays sorted by title');
      for (const [id, title, hasArt] of [
        [`${prefix}-illustrated`, 'PUBLICATION_ILLUSTRATED_LORE', true],
        [`${prefix}-illustrated-single`, 'PUBLICATION_SINGLE_ILLUSTRATION', true],
        [a.id, `Report about ${a.name}`, false],
      ]) {
        const card = cards.find(card => card.childNodes.some(node => node.tagName === 'a' && attrsOf(node).href === `/lore/${id}/`));
        assert.ok(card, `${id} remains a native Codex destination`);
        const link = card.childNodes.find(node => node.tagName === 'a');
        assert.equal(attrsOf(link)['aria-labelledby'], `codex-lore-${id}`);
        assert.ok(textOf(link).includes(title));
        assert.ok(textOf(link).includes('general'), 'default category remains readable without artwork');
        const cardImages = link.childNodes.filter(node => node.tagName === 'img').map(attrsOf);
        assert.equal(cardImages.length, hasArt ? 1 : 0, 'coverless lore keeps its text-only card');
        if (hasArt) {
          assert.ok(cardImages[0].src.includes(hashes.get('master')), 'Codex cards display the complete first master, even when a detail crop exists');
          assert.ok(cardImages[0].srcset.split(', ').every(candidate => candidate.includes(`/lore-illustrations/${hashes.get('master')}-`)), 'responsive Codex candidates also use the complete master');
          assert.deepEqual([Number(cardImages[0].width), Number(cardImages[0].height)], [800, 450]);
        }
      }
      for (const image of imagesIn(codex, 'codex-lore-image')) {
        assert.equal(image.alt, '', 'Codex artwork is decorative beside its named lore link');
        assert.equal(image.loading, 'lazy');
        assert.equal(image.fetchpriority, 'auto');
        assert.ok(image.width && image.height && image.sizes && image.srcset);
        for (const candidate of image.srcset.split(', ')) {
          const [href, descriptor] = candidate.split(' ');
          const width = Number(descriptor.slice(0, -1));
          assert.ok(width <= 1440, 'Codex variants are capped at their intended card size');
          advertised.set(href, width);
        }
      }
      assert.ok(advertised.size > 0);
      for (const [href, width] of advertised) {
        const metadata = await sharp(await readFile(path.join(dist, href))).metadata();
        assert.equal(metadata.width, width);
        assert.equal(metadata.format, 'webp');
      }
      for (const name of ['master', 'detail']) {
        const bytes = await readFile(path.join(site, `public/images/artifacts/${prefix}-${name}.webp`));
        const original = await sharp(bytes).metadata();
        const variants = files.filter(file => file.includes(`/lore-illustrations/${hashes.get(name)}-`));
        assert.ok(variants.length > 0);
        for (const variant of variants) {
          const metadata = await sharp(await readFile(variant)).metadata();
          assert.ok(metadata.width <= original.width, 'artifact variants never enlarge small originals');
          assert.ok(Math.abs(metadata.height - metadata.width * original.height / original.width) <= 1);
        }
      }
      // Original public files remain public; merely adding one to that folder
      // must never register a generated gallery-image endpoint.
      assert.ok(!files.some(file => file.includes(`/lore-illustrations/${hashes.get('unregistered')}-`)));
    });

    await t.test('character moments use the shared registry after profile prose and retain portrait, review and recap links', async () => {
      const page = await html(`characters/${prefix}-hero/index.html`);
      const prose = page.indexOf('PUBLICATION_CHARACTER_PROSE');
      const moment = page.indexOf('class="character-moments"');
      const mentions = page.indexOf('class="recap-mentions"');
      assert.ok(prose >= 0 && moment > prose && mentions > moment);
      assert.ok(page.includes('/images/characters/sage.webp'), 'original profile portrait remains in use');
      assert.ok(page.includes('aria-label="Profile review"'));
      assert.ok(page.includes('Session 1004'));
      assert.ok(page.includes(`href="/sessions/${published[1].id}/#scene-fixture-start"`));
      assert.ok(page.includes(`href="/images/moments/${prefix}-hero.webp"`));
      const image = page.match(/<img\b[^>]*class="lore-illustration-image"[^>]*>/)?.[0];
      assert.ok(image, 'character moment uses a responsive static image');
      assert.ok(image.includes('loading="lazy"'));
      assert.ok(image.includes('width="960"') && image.includes('height="540"'));
      assert.ok(image.includes('alt="PUBLICATION_CHARACTER_MOMENT_ALT"'));
      const sources = image.match(/srcset="([^"]+)"/)?.[1];
      assert.ok(sources);
      for (const candidate of sources.split(', ')) {
        const [href, descriptor] = candidate.split(' ');
        const metadata = await sharp(await readFile(path.join(dist, href))).metadata();
        assert.equal(metadata.width, Number(descriptor.slice(0, -1)));
        assert.ok(Math.abs(metadata.height - metadata.width * 9 / 16) <= 1);
      }
      for (const name of ['hero', 'hero-detail']) {
        const bytes = await readFile(path.join(site, `public/images/moments/${prefix}-${name}.webp`));
        const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        assert.ok(files.some(file => file.includes(`/lore-illustrations/${hash}-`)), 'character artwork is registered independently of lore');
        if (name === 'hero') assert.ok(image.includes(hash), 'profile feature uses the landscape master, including when a detail is authored');
      }
    });

    await t.test('explicit profile reviews link published checkpoints, distinguish freshness and omit missing claims', async () => {
      const review = page => page.match(/<aside[^>]*aria-label="Profile review"[\s\S]*?<\/aside>/)?.[0] ?? '';
      const older = review(await html('characters/dax/index.html'));
      assert.ok(older.includes(`href="/sessions/${published[1].id}/"`));
      assert.ok(older.includes('Session 1004'));
      assert.ok(older.includes('newer recap'));
      const current = review(await html('npcs/holia-thornton/index.html'));
      assert.ok(current.includes('Session 1006'));
      assert.ok(!current.includes('newer recap'));
      assert.equal(review(await html('characters/rut/index.html')), '');
    });
    await t.test('profile mentions include published body aliases once and exclude draft or unnamed recaps', async () => {
      for (const profile of ['characters/dax', 'npcs/holia-thornton']) {
        const page = await html(`${profile}/index.html`);
        const links = page.match(/<section class="recap-mentions"[\s\S]*?<\/section>/)?.[0] ?? '';
        assert.ok(links.includes('Mentioned in recaps'));
        for (const session of published.slice(0, 2)) {
          assert.equal(links.split(`href="/sessions/${session.id}/"`).length - 1, 1);
          assert.ok(links.includes(`/sessions/${session.id}/#scene-fixture-start`));
        }
        assert.ok(links.indexOf(`/sessions/${published[1].id}/`) < links.indexOf(`/sessions/${published[0].id}/`));
        assert.ok(!links.includes(`/sessions/${published[2].id}/`));
        for (const session of drafts) assert.ok(!links.includes(`/sessions/${session.id}/`));
      }
    });
    await t.test('scene search records resolve published anchors and exclude draft scenes', async () => {
      for (const session of published) {
        assert.ok((await html(`sessions/${session.id}/index.html`)).includes('id="scene-fixture-start"'));
        assert.ok(search.some(doc => doc.href === `/sessions/${session.id}/#scene-fixture-start` && doc.kind === 'Recap part'));
      }
      for (const session of drafts) assert.ok(!search.some(doc => doc.href.includes(session.id)));
    });
    await t.test('body draft text and nested published recaps build and preserve previous/next ordering', async () => {
      assert.ok(recap.includes('draft: true'));
      for (const [i, session] of published.entries()) {
        const page = await html(`sessions/${session.id}/index.html`);
        assert.ok(page.includes(session.body.split('\n').at(-1)));
        assert.ok(files.includes(path.join(dist, `og/sessions/${session.id}.png`)));
        assert.ok(sitemap.includes(`/sessions/${session.id}/`));
        assert.ok(search.some(doc => doc.href === `/sessions/${session.id}/`));
        const pager = page.match(/<nav class="session-pager"[\s\S]*?<\/nav>/)?.[0];
        assert.ok(pager);
        const prev = i === 0 ? 'session-10' : published[i - 1].id;
        assert.ok(pager.includes(`href="/sessions/${prev}/"`));
        if (i + 1 < published.length) assert.ok(pager.includes(`href="/sessions/${published[i + 1].id}/"`));
        else assert.ok(!pager.includes('pager-link next'));
      }
      assert.ok((await html('sessions/session-10/index.html')).includes(`href="/sessions/${published[0].id}/"`));
      assert.ok((await html('index.html')).includes(`href="/sessions/${published.at(-1).id}/"`));
    });

    await t.test('reported places remain readable without unavailable marker links or location payloads', () => {
      for (const place of [known, rumored]) {
        assert.ok(recap.includes(place.name));
        assert.ok(timeline.includes(place.name));
        assert.ok(search.some(doc => doc.kind === 'Recap' && doc.text.includes(place.name)));
      }
      assert.ok(recap.includes('PUBLICATION_REPORTED_ENCOUNTER'));
      assert.ok(recap.includes('PUBLICATION_UNSEEN_ENCOUNTER'));
      const entities = jsonIsland(recap, 'entity-link-data');
      for (const place of [known, rumored, unknown]) {
        assert.ok(!allText.includes(`/map/#${place.id}`));
        assert.ok(!map.includes(place.id));
        assert.ok(!map.includes(place.name));
        assert.ok(!search.some(doc => doc.href === `/map/#${place.id}`));
        assert.ok(!entities.some(entity => entity.href === `/map/#${place.id}`));
        assert.ok(!allText.includes(`PUBLICATION_LOCATION_BODY_${place.id}`));
        assert.ok(!files.includes(path.join(dist, `map/${place.id}/index.html`)));
      }
      assert.ok(!map.includes('PUBLICATION_UNMAPPED_EVENT'));
    });

    await t.test('unseen interiors withhold geometry, tooltips, legend, pages and links', async () => {
      const exterior = await html(`map/${a.id}/index.html`);
      assert.ok(exterior.includes('PUBLICATION_EXTERIOR'));
      assert.ok(exterior.includes('PUBLICATION_EXTERIOR_KEY'));
      for (const sentinel of ['GEOMETRY', 'TOOLTIP', 'KEY', 'NOTE']) {
        assert.ok(!exterior.includes(`PUBLICATION_INTERIOR_${sentinel}`));
        assert.ok(!map.includes(`PUBLICATION_INTERIOR_${sentinel}`));
        assert.ok((await html(`map/${b.id}/index.html`)).includes(`PUBLICATION_INTERIOR_${sentinel}`));
      }
      assert.ok(!files.includes(path.join(dist, `map/${shut.id}/index.html`)));
      assert.ok(!allText.includes(`/map/${shut.id}/`));
      assert.ok(map.includes(`data-slug="${shut.id}"`));
    });

    await t.test('recap journeys show artwork only for complete, visited routes', async () => {
      const illustrated = await html('sessions/session-4/index.html');
      assert.ok(illustrated.includes('id="journey-places"'));
      assert.ok(!recap.includes('id="journey-places"'));
      assert.ok(recap.includes('aria-label="Route this session"'));
      assert.ok(recap.includes(`href="/map/?session=1002#${a.id}"`));
      for (const place of [known, rumored, unknown]) {
        assert.ok(!recap.includes(`/map/?session=1002#${place.id}`));
      }
    });

    await t.test('the bestiary includes only published notes, scenes and map destinations', async () => {
      const journal = await html('codex/bestiary/index.html');
      // All three fixture encounters share artwork but remain distinct records.
      for (const subject of ['reported', 'unseen', 'visited']) {
        assert.ok(journal.includes(`id="plate-publication-${subject}-encounter"`));
      }
      for (const session of published) {
        assert.equal(journal.split(`href="/sessions/${session.id}/#scene-fixture-start"`).length - 1, 3);
      }
      for (const session of drafts) assert.ok(!journal.includes(`/sessions/${session.id}/`));
      assert.ok(journal.includes(`href="/map/#${a.id}"`));
      assert.ok(!journal.includes(`/map/#${known.id}`));
      assert.ok(!journal.includes(`/map/${shut.id}/`));
    });

    await t.test('hidden stops never create shortcut arcs, journey arrows or replay routes', () => {
      const routeTags = [...map.matchAll(/<g\b[^>]*class="map-route-leg[^>]*>/g)].map(m => m[0]);
      assert.ok(!routeTags.some(tag => tag.includes('data-session="1002"')));
      assert.equal(routeTags.filter(tag => tag.includes('data-session="1004"')).length, 2);
      const replay = jsonIsland(map, 'scrub-data');
      assert.equal(replay.find(rung => rung.session === 1002).route, `${a.name} … ${b.name}`);
      assert.equal(replay.find(rung => rung.session === 1004).route, `${a.name} → ${b.name} → ${a.name}`);
      const route = map.match(/<li class="mj-leg" data-session="1002">[\s\S]*?<p class="mj-route">([\s\S]*?)<\/p>/)?.[1];
      assert.ok(route);
      assert.ok(route.includes('…'));
      assert.ok(!route.includes('→'));
      assert.ok(!drafts.some(draft => replay.some(rung => rung.session === draft.number)));
    });

    await t.test('existing published map destinations, recap links and generated headers survive', async () => {
      assert.ok(map.includes('data-slug="phandalin"'));
      assert.ok(map.includes('href="/map/phandalin/"'));
      assert.ok(map.includes('href="/sessions/session-9/"'));
      assert.ok(recap.includes(`href="/map/#${a.id}"`));
      assert.ok(timeline.includes(`href="/map/#${a.id}"`));
      const encounter = recap.match(/<div class="creature-name">([^<]*|<a[^>]*>PUBLICATION_VISITED_ENCOUNTER<\/a>)<\/div>/g);
      assert.ok(encounter?.some(item => item.includes(`href="/map/#${a.id}"`)));
      assert.ok((await html(`lore/${a.id}/index.html`)).includes(`href="/map/${a.id}/"`));
      assert.ok((await html(`lore/${shut.id}/index.html`)).includes(`href="/map/#${shut.id}"`));
      assert.ok((await html('map/gnomengarde/index.html')).includes('gn-room-walls'));
      assert.ok((await html('map/mountains-toe-gold-mine/index.html')).includes('Zeleen’s chamber'));
      const shrine = await html('map/shrine-of-savras/index.html');
      const exterior = await html(`${prefix}-shrine-exterior/index.html`);
      for (const drawing of [shrine, exterior]) assert.match(drawing, /<path class="ref-building sv-footprint"/);
      for (const detail of ['fill="url(#sv-sight)"', 'class="sv-room"', 'Hole in the closed door']) {
        assert.ok(shrine.includes(detail), `explored shrine is missing ${detail}`);
        assert.ok(!exterior.includes(detail), `exterior-only drawing leaked ${detail}`);
      }
      assert.ok(!files.some(f => f.includes('offical-assets')));
      const headers = await html('_headers');
      assert.match(headers, /script-src 'self' 'sha256-/);
      assert.doesNotMatch(headers, /script-src[^;]*'unsafe-inline'/);
      assert.match(headers, /\/session-covers\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
      assert.match(headers, /\/lore-illustrations\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
    });
    await t.test('official scans are confined to the on-demand battle map catalog', async () => {
      const folder = 'battle-map/official/';
      const catalog = JSON.parse(await html(folder + 'catalog.json'));
      assert.equal(catalog.length, 32);
      assert.equal(new Set(catalog.map(item => item.image)).size, 32);
      const references = catalog.filter(sheet => sheet.edition !== 'Player edition');
      assert.equal(new Set(references.map(sheet => sheet.name)).size, 16);
      const players = catalog.filter(sheet => sheet.edition === 'Player edition');
      assert.equal(players.length, 16);
      const originals = new Map();
      const scans = path.join(site, 'offical-assets/Maps');
      for (const name of await readdir(scans)) {
        const bytes = await readFile(path.join(scans, name));
        originals.set(createHash('sha256').update(bytes).digest('hex'), name);
      }
      const prepared = new Set(['Sword Coast', 'Phandalin', 'Icespire Hold', 'Woodland Manse']);
      for (const { name, edition, image, thumbnail } of catalog) {
        const bytes = await readFile(path.join(dist, folder, image));
        const hash = createHash('sha256').update(bytes).digest('hex');
        if (edition === 'Player edition' && prepared.has(name)) {
          assert.ok(!originals.has(hash));
          assert.ok(image.endsWith('.png'));
        } else {
          assert.ok(originals.has(hash));
          assert.equal(originals.get(hash).endsWith('-player.jpg'), edition === 'Player edition');
        }
        assert.equal(image.split('.')[0], hash);
        assert.equal(thumbnail, hash + '.webp');
        const meta = await sharp(path.join(dist, folder, thumbnail)).metadata();
        assert.ok(meta.width <= 400 && meta.height <= 260);
      }
      assert.deepEqual(new Set(await readdir(path.join(dist, folder))),
        new Set(['catalog.json', ...catalog.flatMap(s => [s.image, s.thumbnail])]));
      for (const name of ['battle-map/index.html', 'battle-map/display/index.html', 'map/index.html',
        'search-index.json', 'library-files.json']) {
        assert.ok(!(await html(name)).includes(folder), name);
      }
      assert.ok(!sitemap.includes(folder));
      assert.ok((await html('_headers')).includes('/battle-map/official/*\n  X-Robots-Tag: noindex'));
    });
    await t.test('each player sheet is registered to its DM image, including both resized overviews', async () => {
      const folder = 'battle-map/official/';
      const catalog = JSON.parse(await html(folder + 'catalog.json'));
      const gray = image => sharp(path.join(dist, folder, image)).greyscale().raw().toBuffer({ resolveWithObject: true });
      for (const dm of catalog.filter(sheet => sheet.edition !== 'Player edition')) {
        const counterpart = catalog.find(sheet => sheet.edition === 'Player edition' && sheet.name === dm.name);
        assert.equal(dm.player, counterpart.image);
        const reference = await gray(dm.image);
        const player = await gray(dm.player);
        const { width, height } = reference.info;
        assert.equal(player.info.width, width);
        assert.equal(player.info.height, height);
        // Sample the entire artwork. Matching dimensions alone wouldn't catch
        // a wrong companion or a one-pixel shift in the shared coordinate space.
        function difference(offset) {
          let error = 0;
          for (let y = 3; y < height - 3; y += 7) {
            for (let x = 3; x < width - 3; x += 7) {
              const i = y * width + x;
              error += Math.abs(reference.data[i] - player.data[i + offset]);
            }
          }
          return error;
        }
        const aligned = difference(0);
        for (const offset of [-2, -1, 1, 2, -width, width]) {
          assert.ok(aligned < difference(offset), dm.name + ' is out of alignment');
        }
      }
    });
    await t.test('all seven player markings are replaced with clean wall and floor pixels', async () => {
      const folder = 'battle-map/official/';
      const catalog = JSON.parse(await html(folder + 'catalog.json'));
      // Check a vertical span through each glyph against its clean donor.
      for (const [name, file, samples] of [
        ['Icespire Hold', 'map-08.01-icespire-hold-player.jpg', [
          [570, 766, 657, 1075], [798, 897, 798, 941], [828, 897, 828, 941],
          [1099, 897, 658, 1076], [1008, 1116, 658, 1074],
          // Undercroft wall, arrow shaft and arrowhead.
          [2474, 1670, 2515, 1670, 9], [2474, 1658, 2482, 1658, 2], [2474, 1687, 2486, 1687, 7],
        ]],
        ['Woodland Manse', 'map-14.01-woodland-manse-player.jpg', [[1928, 1161, 1928, 1201]]],
      ]) {
        const source = path.join(site, 'offical-assets/Maps', file);
        const output = path.join(dist, folder, catalog.find(c => c.name === name && c.player).player);
        const strip = (image, x, y, radius = 11) => sharp(image)
          .extract({ left: x - 3, top: y - radius, width: 7, height: radius * 2 + 1 }).raw().toBuffer();
        for (const [x, y, fromX, fromY, radius] of samples) {
          const cleaned = await strip(output, x, y, radius);
          assert.notDeepEqual(cleaned, await strip(source, x, y, radius));
          assert.deepEqual(cleaned, await strip(source, fromX, fromY, radius));
        }
        assert.deepEqual(await strip(output, 200, 200), await strip(source, 200, 200));
      }
    });
    await t.test('the party panorama retains its master, full proportions and all individual portraits', async () => {
      const page = await html('characters/index.html');
      const nodes = [];
      const walk = node => {
        if (node.tagName) nodes.push(node);
        for (const child of node.childNodes ?? []) walk(child);
      };
      walk(parse(page));
      const attrs = node => Object.fromEntries(node.attrs.map(attr => [attr.name, attr.value]));
      const matching = className => nodes.filter(node => (attrs(node).class ?? '').split(' ').includes(className));
      assert.equal(matching('party-panorama').length, 1);
      const [image] = matching('party-panorama-image').map(attrs);
      const [full] = matching('party-panorama-full').map(attrs);
      assert.ok(image && full, 'the panorama has a responsive image and a native full-image link');
      assert.match(image.alt, /camp/i);
      assert.equal(image.loading, 'eager');
      assert.equal(image.decoding, 'async');
      assert.ok(image.sizes);
      assert.match(full.href, /^\/_astro\/.+\.webp$/);
      assert.match(full['aria-label'], /^View full illustration:/);
      const source = await readFile(path.join(site, 'src/assets/party/camp-panorama.webp'));
      const original = await sharp(source).metadata();
      assert.deepEqual(await readFile(path.join(dist, decodeURIComponent(full.href))), source, 'the native link keeps the full original master bytes');
      assert.equal(Number(image.width), Math.min(1920, original.width));
      assert.ok(Math.abs(Number(image.height) - Number(image.width) * original.height / original.width) <= 1, 'intrinsic dimensions preserve the entire composition');
      const candidates = image.srcset.split(',').map(candidate => {
        const [href, width] = candidate.trim().split(/\s+/);
        assert.match(href, /^\/_astro\/.+\.webp$/);
        assert.match(width, /^\d+w$/);
        return { href, width: Number(width.slice(0, -1)) };
      });
      const expectedWidths = [...new Set([640, 960, 1440, 1920].map(width => Math.min(width, original.width)))];
      assert.deepEqual(candidates.map(candidate => candidate.width).sort((a, b) => a - b), expectedWidths.sort((a, b) => a - b));
      for (const candidate of candidates) {
        const metadata = await sharp(await readFile(path.join(dist, decodeURIComponent(candidate.href)))).metadata();
        assert.equal(metadata.format, 'webp');
        assert.equal(metadata.width, candidate.width);
        assert.ok(metadata.width <= original.width, 'responsive panorama candidates are never enlarged');
        assert.ok(Math.abs(metadata.height - metadata.width * original.height / original.width) <= 1, 'responsive candidates keep the uncropped composition');
      }
      for (const id of ['barnaby', 'bean-hootwhistle', 'dax', 'hamish', 'rut', 'sage', 'thom']) {
        const profileLinks = nodes.filter(node => node.tagName === 'a' && attrs(node).href === `/characters/${id}/`);
        assert.equal(profileLinks.length, 1, `${id} retains a roster profile link`);
        let card = profileLinks[0].parentNode;
        while (card && card.tagName !== 'article') card = card.parentNode;
        assert.ok(card && (attrs(card).class ?? '').split(' ').includes('character-card'), `${id}'s profile link belongs to its roster card`);
        const portrait = await readFile(path.join(site, `public/images/characters/${id}.webp`));
        assert.deepEqual(await readFile(path.join(dist, `images/characters/${id}.webp`)), portrait, `${id}'s original portrait remains available`);
        const hash = createHash('sha256').update(portrait).digest('hex').slice(0, 16);
        const belongsToCard = node => {
          for (let parent = node.parentNode; parent; parent = parent.parentNode) if (parent === card) return true;
          return false;
        };
        assert.equal(nodes.filter(node => node.tagName === 'img' && belongsToCard(node) && attrs(node).srcset?.includes(`/portraits/${hash}-`)).length, 1, `${id}'s individual portrait remains on its card`);
      }
      assert.match(await html('_headers'), /\/_astro\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
      assert.ok(!sitemap.includes(full.href));
    });
    await t.test('portrait candidates exist at advertised widths and retain original art', async () => {
      assert.ok(!sitemap.includes('/portraits/'));
      const sources = new Map();
      const walk = node => {
        const attrs = Object.fromEntries((node.attrs ?? []).map(attr => [attr.name, attr.value]));
        if (node.tagName === 'img' && attrs.src?.startsWith('/portraits/')) {
          assert.ok(attrs.width && attrs.height && attrs.sizes, 'reserve dimensions and declare display size');
          for (const candidate of attrs.srcset.split(', ')) {
            const [href, descriptor] = candidate.split(' ');
            sources.set(href, Number(descriptor.slice(0, -1)));
          }
        }
        for (const child of node.childNodes ?? []) walk(child);
      };
      for (const page of ['index.html', 'characters/index.html', 'sessions/session-9/index.html']) walk(parse(await html(page)));
      let originalBytes = 0;
      let thumbnailBytes = 0;
      for (const entity of jsonIsland(recap, 'entity-link-data').filter(entity => entity.portrait)) {
        const original = await readFile(path.join(site, 'public', entity.portrait));
        assert.deepEqual(await readFile(path.join(dist, entity.portrait)), original);
        const originalMetadata = await sharp(original).metadata();
        const thumbnail = await readFile(path.join(dist, entity.previewPortrait.src));
        const metadata = await sharp(thumbnail).metadata();
        assert.ok(Math.abs(metadata.height - metadata.width * originalMetadata.height / originalMetadata.width) <= 1);
        originalBytes += original.length;
        thumbnailBytes += thumbnail.length;
        for (const candidate of entity.previewPortrait.srcset.split(', ')) {
          const [href, descriptor] = candidate.split(' ');
          sources.set(href, Number(descriptor.slice(0, -1)));
        }
      }
      assert.ok(sources.size > 0);
      for (const [href, width] of sources) {
        const metadata = await sharp(await readFile(path.join(dist, href))).metadata();
        assert.equal(metadata.width, width, href);
        assert.equal(metadata.format, 'webp');
      }
      assert.ok(thumbnailBytes < originalBytes / 2, 'small portraits should substantially reduce image bytes');
    });
    await t.test('shared current state supports split groups, source freshness and gated map links', async () => {
      const statePath = 'src/content/current-state/current.yaml';
      const original = await readFile(path.join(site, statePath), 'utf8');
      try {
        await put(site, statePath, `sourceSession: ${published[1].id}
illustration: { npc: phantom, location: phandalin }
groups:
  - label: CURRENT_GROUP_A
    characters: [dax]
    location: phandalin
    summary: CURRENT_STATE_A
  - label: CURRENT_GROUP_B
    characters: [sage, hamish]
    location: ${known.id}
    summary: CURRENT_STATE_B
`);
        await build(site);
        for (const route of ['index.html', 'campaign/index.html', 'briefing/index.html']) {
          const page = await html(route);
          for (const sentinel of ['CURRENT_GROUP_A', 'CURRENT_GROUP_B', 'newer recap is available']) assert.ok(page.includes(sentinel));
          assert.ok(!page.includes(`/map/#${known.id}`));
          // The homepage still tells Session 10 in the storybook. Only that
          // chapter can keep its painting when the current party moves on.
          const chapter = route === 'index.html'
            ? page.match(/<template\b[^>]*data-story-paintings="10"[^>]*>[\s\S]*?<\/template>/)?.[0]
            : undefined;
          if (route === 'index.html') {
            assert.ok(chapter?.includes('phantom-at-the-tower.webp'));
            assert.ok(chapter.includes('data-scene="/sessions/session-10/#scene-the-northeast-tower"'));
          }
          const outsideChapter = chapter ? page.replace(chapter, '') : page;
          assert.ok(!outsideChapter.includes('phantom-at-the-tower.webp'), 'the painting belongs only to Session 10');
          assert.ok(!page.includes('class="position-scene"'), 'an earlier illustration cannot stand in for the new session');
          assert.equal((page.match(/class="position-portrait"/g) ?? []).length, 3);
        }
        const campaignPage = await html('campaign/index.html');
        const play = await html('play/index.html');
        for (const label of ['CURRENT_GROUP_A', 'CURRENT_GROUP_B', 'newer recap']) {
          assert.ok(play.includes(label), 'game night falls back to the current split groups');
        }
        for (const page of [play, await html('map/shrine-of-savras/index.html')]) {
          assert.ok(!page.includes('id="map-party"'), 'do not carry the Session 10 positions into a newer recap');
        }
        assert.ok((await html('index.html')).includes('href="/campaign/#where-we-left-off"'));
        for (const detail of ['CURRENT_STATE_A', 'CURRENT_STATE_B', 'href="/map/#phandalin"', `/sessions/${published[1].id}/`]) {
          assert.ok(campaignPage.includes(detail));
        }
        assert.ok(campaignPage.indexOf('id="open-threads"') < campaignPage.indexOf('id="the-story-so-far"'));
        const snapshot = JSON.parse(await html('search-index.json')).find(doc => doc.href === '/campaign/#where-we-left-off');
        assert.match(snapshot.text, /As of Session 1004/);
        assert.match(snapshot.text, /CURRENT_STATE_A/);
        assert.match(snapshot.text, /CURRENT_STATE_B/);
      } finally { await put(site, statePath, original); }
    });
    await t.test('current state refuses draft sources and invalid character/location references', async () => {
      const statePath = 'src/content/current-state/current.yaml';
      const original = await readFile(path.join(site, statePath), 'utf8');
      try {
        for (const [source, characters, location, expected] of [
          [drafts[0].id, '[dax]', 'phandalin', 'must reference a published recap'],
          ['session-9', '[missing-person]', 'phandalin', 'unknown or repeated character'],
          ['session-9', '[dax, dax]', 'phandalin', 'unknown or repeated character'],
          ['session-9', '[dax]', 'missing-place', 'unknown location'],
        ]) {
          await put(site, statePath, `sourceSession: ${source}\ngroups:\n  - label: Fixture\n    characters: ${characters}\n    location: ${location}\n    summary: Fixture\n`);
          await assert.rejects(build(site), error => error.message.includes(expected));
        }
      } finally { await put(site, statePath, original); }
    });
    await t.test('profile reviews reject draft and missing checkpoints in assembled builds', async () => {
      const file = 'src/content/characters/dax.md';
      const original = await readFile(path.join(site, file), 'utf8');
      try {
        for (const checkpoint of [drafts[0].id, 'missing-review-source']) {
          await put(site, file, original.replace(/^reviewedThrough:.*$/m, `reviewedThrough: ${checkpoint}`));
          await assert.rejects(build(site), error => error.message.includes('reviewedThrough must reference a published session ID'));
        }
      } finally { await put(site, file, original); }
    });
    await t.test('replacement characters cannot retroactively enter a recap cast', async () => {
      const recapPath = `src/content/sessions/${published[0].id}.md`;
      const original = await readFile(path.join(site, recapPath), 'utf8');
      try {
        for (const id of ['fixture-original', 'fixture-replacement']) {
          await put(site, `src/content/characters/${id}.md`, `---\nname: ${id}\nplayer: FixturePlayer\nancestry: Human\nclass: Fighter\n---\nFixture.\n`);
        }
        await put(site, recapPath, original.replace('---', '---\nplayersPresent: [FixturePlayer]'));
        await assert.rejects(build(site), error => error.message.includes('playersPresent is ambiguous'));
        for (const chosen of ['fixture-original', 'fixture-replacement']) {
          await put(site, recapPath, original.replace('---', `---\nplayersPresent: [FixturePlayer]\ncharactersPresent: [${chosen}]`));
          await build(site);
          const page = await html(`sessions/${published[0].id}/index.html`);
          const cast = page.match(/<section class="dramatis"[\s\S]*?<\/section>/)?.[0] ?? '';
          assert.ok(cast.includes(`/characters/${chosen}/`));
          const other = chosen === 'fixture-original' ? 'fixture-replacement' : 'fixture-original';
          assert.ok(!cast.includes(`/characters/${other}/`));
        }
      } finally {
        await put(site, recapPath, original);
        for (const id of ['fixture-original', 'fixture-replacement']) await unlink(path.join(site, `src/content/characters/${id}.md`));
      }
    });
    await t.test('the assembled build rejects missing pages, images and fragments', async () => {
      await put(site, 'src/pages/link-fixture.astro', `<a href="/missing-fixture/">Missing</a>
<a href="/campaign/#missing-fixture-anchor">Missing anchor</a>
<img src="/missing-fixture-image.png" alt="Fixture" />`);
      await assert.rejects(build(site), error => {
        for (const diagnostic of ['Generated link validation failed', 'missing target /missing-fixture/',
          'missing fragment #missing-fixture-anchor', 'missing target /missing-fixture-image.png']) {
          assert.ok(error.message.includes(diagnostic), `missing diagnostic: ${diagnostic}\n${error.message}`);
        }
        return true;
      });
      await unlink(path.join(site, 'src/pages/link-fixture.astro'));
    });

    await t.test('the assembled build rejects broken references even in draft content', async () => {
      await put(site, 'src/content/sessions/integrity-broken.md', `---
title: Integrity fixture
sessionNumber: 1001
date: 2026-09-19
draft: true
playersPresent: [UnknownPlayer]
cover:
  image: /images/integrity-missing-cover.webp
  alt: Missing cover
encounters:
  - name: Missing creature
    image: /images/integrity-missing.webp
---
Disposable draft.
`);
      await put(site, 'src/content/npcs/integrity-broken.md', `---
name: Integrity witness
faction: integrity-missing
firstAppearance: 99999
portrait: /images/integrity-missing-npc.webp
---
Disposable witness.
`);
      await put(site, `src/content/characters/${prefix}-broken-moments.md`, `---
name: Invalid Moment Fixture
player: InvalidMomentPlayer
ancestry: Human
class: Fighter
illustrations:
  - title: Draft character source
    image: /images/creatures/orc.webp
    alt: Fixture
    caption: Fixture
    credit: Fixture
    sourceSession: ${drafts[0].id}
    sourceScene: scene-fixture-start
  - title: Missing character source
    image: /images/creatures/orc.webp
    alt: Fixture
    caption: Fixture
    credit: Fixture
    sourceSession: missing-character-moment-source
    sourceScene: scene-fixture-start
  - title: Wrong character scene and missing artwork
    image: /images/missing-character-master.webp
    detailImage: /images/missing-character-detail.webp
    alt: Fixture
    caption: Fixture
    credit: Fixture
    sourceSession: ${published[0].id}
    sourceScene: scene-unrecorded-character
---
Disposable character moment.
`);
      await put(site, `src/content/lore/${prefix}-broken-illustrations.md`, `---
title: Invalid illustration sources
illustrations:
  - title: Draft source
    image: /images/creatures/orc.webp
    alt: Fixture
    caption: Fixture
    credit: Fixture
    sourceSession: ${drafts[0].id}
    sourceScene: scene-fixture-start
  - title: Missing source
    image: /images/creatures/orc.webp
    alt: Fixture
    caption: Fixture
    credit: Fixture
    sourceSession: missing-artifact-source
    sourceScene: scene-fixture-start
  - title: Wrong scene and missing artwork
    image: /images/missing-artifact-master.webp
    detailImage: /images/missing-artifact-detail.webp
    alt: Fixture
    caption: Fixture
    credit: Fixture
    sourceSession: ${published[0].id}
    sourceScene: scene-unrecorded-artifact
---
Disposable illustrated lore.
`);
      await assert.rejects(build(site), error => {
        for (const diagnostic of ['Content reference validation failed', 'duplicate sessionNumber 1001',
          'UnknownPlayer', 'npcs/integrity-broken: faction', 'firstAppearance',
          'encounters.image (Missing creature): missing public image', 'portrait: missing public image',
          'cover.image: missing public image',
          `lore/${prefix}-broken-illustrations: illustrations[0].sourceSession must reference a published session ID`,
          `lore/${prefix}-broken-illustrations: illustrations[1].sourceSession must reference a published session ID`,
          `lore/${prefix}-broken-illustrations: illustrations[2].sourceScene must reference a scene`,
          'illustrations[2].image: missing public image', 'illustrations[2].detailImage: missing public image',
          `characters/${prefix}-broken-moments: illustrations[0].sourceSession must reference a published session ID`,
          `characters/${prefix}-broken-moments: illustrations[1].sourceSession must reference a published session ID`,
          `characters/${prefix}-broken-moments: illustrations[2].sourceScene must reference a scene`,
          `characters/${prefix}-broken-moments: illustrations[2].image: missing public image`,
          `characters/${prefix}-broken-moments: illustrations[2].detailImage: missing public image`]) {
          assert.ok(error.message.includes(diagnostic), `missing diagnostic: ${diagnostic}\n${error.message}`);
        }
        return true;
      });
    });
  } finally {
    assert.equal(path.dirname(path.resolve(site)), path.resolve(tmpdir()));
    assert.ok(path.basename(site).startsWith('icespire-publication-'));
    // Remove the dependency link first; never traverse the real dependencies.
    await unlink(path.join(site, 'node_modules')).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    await rm(site, { force: true, recursive: true });
  }
});
