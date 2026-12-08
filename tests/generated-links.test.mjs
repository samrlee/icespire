import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { generatedLinkErrors } from '../integrations/generated-links.mjs';

async function fixture(t, files) {
  const directory = await mkdtemp(path.join(tmpdir(), 'icespire-links-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(directory, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  return directory;
}

test('resolves nested, encoded, query, absolute and fragment links with HTML entities', async t => {
  const directory = await fixture(t, {
    'index.html': '<a href="/nested/?q=1&amp;x=2#one&amp;two">go</a><a href="https://example.com/nested#one%26two">go</a><a href="/guide">guide</a>',
    'nested/index.html': '<h2 id="one&amp;two">Heading</h2><a href="../#top">home</a><a name="legacy"></a><a href="#legacy">old</a><img src="../a%20b.png">',
    'a b.png': '', 'guide.html': '<a href="/#:~:text=hello">text fragment</a>',
  });
  // HTML's #top fallback scrolls to the top even without a named element.
  assert.deepEqual(await generatedLinkErrors(directory, 'https://example.com'), []);
});

test('reports missing pages, assets, fragments and malformed encoded targets', async t => {
  const directory = await fixture(t, { 'index.html': '<a href="/missing/">bad</a><img src="/absent.png"><a href="#absent">bad</a><a href="/%zz">bad</a>' });
  const errors = await generatedLinkErrors(directory, 'https://example.com');
  assert.equal(errors.length, 4);
  for (const reason of ['missing target /missing/', 'missing target /absent.png', 'missing fragment #absent', 'invalid URL or encoding']) assert.ok(errors.some(error => error.includes(reason)));
});

test('does not fetch external URLs or mistake scripts and comments for links', async t => {
  const directory = await fixture(t, { 'index.html': '<script>const example = \'<a href="/missing">\';</script><!-- <img src="/absent"> --><a href="https://elsewhere.example/missing">external</a><a href="mailto:hi@example.com">mail</a><img src="data:image/png;base64,abc">' });
  assert.deepEqual(await generatedLinkErrors(directory, 'https://example.com'), []);
});

test('map fragments require published rendered markers', async t => {
  const directory = await fixture(t, {
    'index.html': '<a href="/map/#visited">yes</a><a href="/map/#hidden">no</a>',
    'map/index.html': '<svg><g class="map-marker" data-slug="visited"></g></svg><div data-slug="hidden"></div>',
  });
  const errors = await generatedLinkErrors(directory, 'https://example.com');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /missing fragment #hidden/);
});

test('configured base prefixes are resolved without checking another site root', async t => {
  const directory = await fixture(t, { 'index.html': '<a href="/campaign/next/">yes</a><a href="/outside/">no</a>', 'next/index.html': '<a href="../">home</a>' });
  const errors = await generatedLinkErrors(directory, 'https://example.com', '/campaign');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /outside configured site base/);
});

test('resolves responsive width and density candidates on img and picture sources', async t => {
  const directory = await fixture(t, {
    'index.html': `<picture><source srcset="/images/small.webp 480w,/images/wide.webp?crop=1,2&amp;fit=cover 960w">
<img src="/images/small.webp" srcset="images/small.webp 1x, images/a%20b.webp 2x"></picture>`,
    'images/small.webp': '', 'images/wide.webp': '', 'images/a b.webp': '',
    'nested/index.html': '<img srcset="../images/small.webp, ../images/a%20b.webp 2x">',
  });
  assert.deepEqual(await generatedLinkErrors(directory, 'https://example.com'), []);
});

test('reports missing srcset candidates with their source attribute and existing URL diagnostics', async t => {
  const directory = await fixture(t, {
    'index.html': `<img src="/present.webp" srcset="/present.webp 480w, /missing-wide.webp 960w">
<picture><source srcset="/missing-density.webp 2x, /%zz 3x"></picture>`,
    'present.webp': '',
  });
  const errors = await generatedLinkErrors(directory, 'https://example.com');
  assert.equal(errors.length, 3);
  assert.ok(errors.some(error => /index\.html:1 img\[srcset\].*missing target \/missing-wide\.webp/.test(error)));
  assert.ok(errors.some(error => /index\.html:2 source\[srcset\].*missing target \/missing-density\.webp/.test(error)));
  assert.ok(errors.some(error => /source\[srcset\].*invalid URL or encoding/.test(error)));
});

test('srcset keeps data and external URLs out of local lookup and honors a configured document base', async t => {
  const directory = await fixture(t, {
    'index.html': `<base href="/campaign/images/">
<img srcset="data:image/svg+xml,%3Csvg%3E%3C/svg%3E 1x, local.webp 2x, https://elsewhere.example/missing,wide.webp 3x">
<source srcset="//elsewhere.example/missing.webp 1x, local.webp 2x">
<script>const sample = '<img srcset="/missing.webp 2x">';</script><!-- <img srcset="/also-missing.webp 2x"> -->`,
    'images/local.webp': '',
  });
  assert.deepEqual(await generatedLinkErrors(directory, 'https://example.com', '/campaign'), []);
});

test('caption tracks resolve relative local VTT files without fetching external tracks', async t => {
  const directory = await fixture(t, {
    'nested/index.html': `<video><track kind="captions" src="../captions/english%20text.vtt?download=1" srclang="en">
<track kind="captions" src="https://elsewhere.example/missing.vtt" srclang="fr"></video>`,
    'captions/english text.vtt': 'WEBVTT\n\n00:00.000 --> 00:02.000\nAt camp.\n',
  });
  assert.deepEqual(await generatedLinkErrors(directory, 'https://example.com'), []);
});

test('a missing local caption track reports the VTT URL and its source attribute', async t => {
  const directory = await fixture(t, {
    'index.html': '<video><track kind="captions" src="/captions/missing.vtt" srclang="en"></video>',
  });
  const errors = await generatedLinkErrors(directory, 'https://example.com');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /index\.html:1 track\[src\].*missing target \/captions\/missing\.vtt/);
});
