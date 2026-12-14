// The build supplies the published pages and responsive image alternatives.
// Only explicit Save actions in the library can write to Cache Storage.
const prefix = 'icespire-library-v1:';
const library = '/library/';

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && !pages.has(key.slice(prefix.length))) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function savedResponse(request, path) {
  if (request.mode === 'navigate') {
    if (pages.has(path)) {
      const page = await caches.match(request, { cacheName: prefix + path });
      if (page) return page;
    }
    if (path !== library && await caches.has(prefix + library)) {
      return Response.redirect(new URL(library + '#not-saved', self.location.origin));
    }
  } else {
    for (const cacheName of await caches.keys()) {
      if (!cacheName.startsWith(prefix) || !pages.has(cacheName.slice(prefix.length))) continue;
      const response = await caches.match(request, { cacheName });
      if (response) return response;
      if (request.destination === 'image') {
        for (const candidate of previews.get(path) ?? []) {
          const preview = await caches.match(candidate, { cacheName });
          if (preview) return preview;
        }
      }
    }
  }
  return Response.error();
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    // Follow unsaved internal links normally online. A failed document
    // navigation can otherwise strand a standalone reader with no Back.
    if (request.destination !== 'document' || !/^\/(?:[\w-]+\/)*$/.test(url.pathname) ||
        /^\/(?:api|_astro|og|images|portraits|session-covers|lore-illustrations)\//.test(url.pathname)) return;
  } else {
    const icon = ['/favicon.svg', '/favicon-96.png', '/apple-touch-icon.png'].includes(url.pathname);
    if (!icon && (!['image', 'font', 'style', 'script'].includes(request.destination) ||
        !/^\/(?:_astro|images|lore-illustrations|portraits|session-covers)\//.test(url.pathname))) return;
  }

  // An HTTP response (including a 404) always wins. Never mask an online
  // correction, removal or server error with a previously saved edition.
  event.respondWith(fetch(request).catch(() => savedResponse(request, url.pathname)));
});
