// Build a small file list for each page on the Library shelf. Never crawl
// navigation, the search corpus or image directories. The shelf is rendered
// from the same publication gates as the recap pages themselves.
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import sharp from 'sharp';

function* elements(node, enclosingLink) {
  if (node.tagName) {
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    if (node.tagName === 'a') enclosingLink = attrs.href;
    yield [node.tagName, attrs, enclosingLink];
    // The atlas inserts the selected place's panel only after a click.
    // Include published study thumbnails without walking unrelated templates.
    if (node.tagName === 'template' && 'data-loc' in attrs) yield* elements(node.content, enclosingLink);
  }
  for (const child of node.childNodes ?? []) yield* elements(child, enclosingLink);
}

async function buildLibrary(directory, origin) {
  const read = file => readFile(join(directory, file), 'utf8');
  const pages = new Set(['/library/']);
  const files = {};
  const previews = new Map();
  const sizes = new Map();
  const allowed = /^\/(?:_astro|images|lore-illustrations|portraits|session-covers)\/[\w./-]+\.(?:css|js|webp|png|svg|jpe?g|woff2)$/;
  const deps = new Map();

  // Reuse the site's mountain mark, rasterized at the two install sizes.
  const mark = await read('favicon.svg');
  for (const size of [192, 512]) {
    await sharp(Buffer.from(mark), { density: 576 }).resize(size).flatten({ background: '#141a20' })
      .png().toFile(join(directory, `icespire-${size}.png`));
  }

  // Include the linked fonts and the modules Astro splits into other files.
  async function dependencies(file) {
    if (!deps.has(file)) {
      const pattern = file.endsWith('.css')
        ? /url\(\s*["']?([^"'\s)]+)["']?\s*\)/g
        : /["']((?:\.{1,2}\/|\/_astro\/)[\w./-]+\.js)["']/g;
      deps.set(file, Array.from((await read(file)).matchAll(pattern), match => match[1]));
    }
    return deps.get(file);
  }

  for (const route of pages) {
    const entry = route + 'index.html';
    const assets = new Set(route === '/library/' ? ['/favicon.svg', '/favicon-96.png', '/apple-touch-icon.png'] : []);
    function add(href, base = route) {
      if (!href) return;
      const url = new URL(href, new URL(base, origin));
      if (url.origin === origin && !url.search && allowed.test(url.pathname)) assets.add(url.pathname);
    }
    for (const [tag, attrs, enclosingLink] of elements(parse(await read(entry)))) {
      if (route === '/library/' && tag === 'a' && 'data-library-page' in attrs) {
        if (!/^\/(?:play|briefing|campaign|table|map|(?:map|characters|sessions)(?:\/[\w-]+)+)\/$/.test(attrs.href)) {
          throw new Error(`Unexpected library entry ${attrs.href}`);
        }
        pages.add(attrs.href);
      }
      if (tag === 'link' && ['stylesheet', 'modulepreload'].includes(attrs.rel)) add(attrs.href);
      if (tag === 'script') add(attrs.src);
      if (tag === 'image') add(attrs.href);
      if (tag !== 'img') continue;
      // Keep a single responsive image for each illustration. A different
      // screen density or device orientation can still use it offline.
      const candidates = (attrs.srcset ?? '').split(',').map(part => part.trim().split(/\s+/));
      const preview = candidates.find(([, w]) => parseInt(w) >= 800)?.[0] || candidates.at(-1)?.[0] || attrs.src;
      add(preview);
      if (assets.has(preview)) {
        // The viewer requests the enclosing link's original. Let it display
        // the saved size offline, even when a portrait uses different sizes
        // on the briefing and the recap. Never download the master for this.
        const original = /\.(webp|png|jpe?g)$/.test(enclosingLink) ? enclosingLink : undefined;
        for (const candidate of [original, attrs.src, ...candidates.map(([src]) => src)]) {
          if (!candidate || candidate === preview || !allowed.test(candidate)) continue;
          if (!previews.has(candidate)) previews.set(candidate, []);
          if (!previews.get(candidate).includes(preview)) previews.get(candidate).push(preview);
        }
      }
    }
    for (const file of assets) {
      if (/\.(js|css)$/.test(file)) {
        for (const dep of await dependencies(file)) add(dep, file);
      }
    }
    let bytes = (await stat(join(directory, entry))).size;
    for (const asset of assets) {
      if (!sizes.has(asset)) sizes.set(asset, (await stat(join(directory, asset))).size);
      bytes += sizes.get(asset);
    }
    files[route] = { assets: [...assets], bytes };
  }
  const worker = await readFile(new URL('./library-worker.js', import.meta.url), 'utf8');
  const config = `const pages = new Set(${JSON.stringify([...pages])});\nconst previews = new Map(${JSON.stringify([...previews])});\n`;
  await writeFile(join(directory, 'library-worker.js'), config + worker);
  await writeFile(join(directory, 'library-files.json'), JSON.stringify(files));
}

/** @returns {import('astro').AstroIntegration} */
export default function offlineLibrary() {
  return {
    name: 'icespire:offline-library',
    hooks: {
      'astro:build:done': ({ dir }) => buildLibrary(fileURLToPath(dir), 'https://icespire.ghostbloods.net'),
    },
  };
}
