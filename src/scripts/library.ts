export {};

// The Library is the only writer. No visit, install or background event
// downloads a recap, an Ask answer or a record of what someone has read.
const prefix = 'icespire-library-v1:';
const home = '/library/';
const root = document.querySelector<HTMLElement>('[data-library]')!;
const status = root.querySelector<HTMLElement>('[role="status"]')!;
const tools = root.querySelector<HTMLElement>('.library-tools')!;
const filter = root.querySelector<HTMLButtonElement>('[data-filter]')!;
const total = root.querySelector<HTMLElement>('[data-total]')!;
const entries = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-library-page]'), link => {
  const row = link.closest('li')!;
  return {
    row, link, route: link.pathname,
    save: row.querySelector<HTMLButtonElement>('[data-save]')!,
    remove: row.querySelector<HTMLButtonElement>('[data-remove]')!,
    label: row.querySelector<HTMLElement>('.availability')!,
  };
});

type Catalog = Record<string, { assets: string[]; bytes: number }>;
let catalog: Catalog = {};
let busy = false;
let savedOnly = !navigator.onLine;

function render() {
  const count = entries.filter(entry => entry.row.hasAttribute('data-saved')).length;
  if (!count) savedOnly = false;
  filter.setAttribute('aria-pressed', String(savedOnly));
  filter.setAttribute('aria-disabled', String(!count || busy));
  total.textContent = `${count} ${count === 1 ? 'page' : 'pages'} saved`;
  for (const { row, route, link, label, save, remove } of entries) {
    const saved = row.hasAttribute('data-saved');
    row.hidden = savedOnly && !saved;
    const bytes = catalog[route]?.bytes;
    label.textContent = saved ? 'Saved' : bytes ? `${Math.ceil(bytes / 1024)} KB` : 'Online only';
    save.textContent = saved ? 'Update' : 'Save';
    save.setAttribute('aria-label', `${save.textContent} ${link.textContent}`);
    save.setAttribute('aria-disabled', String(busy || !navigator.onLine || !bytes));
    remove.hidden = !saved;
    remove.setAttribute('aria-label', `Remove ${link.textContent}`);
    remove.setAttribute('aria-disabled', String(busy));
  }
  for (const section of root.querySelectorAll('section')) {
    section.hidden = !section.querySelector('li:not([hidden])');
  }
}

async function refresh() {
  if (busy) return;
  try {
    if (!('serviceWorker' in navigator) || !window.caches || !window.isSecureContext) throw new Error();
    const keys = await caches.keys();
    for (const { row, route } of entries) {
      const cacheName = prefix + route;
      const saved = keys.includes(cacheName) && await caches.match(route, { cacheName });
      row.toggleAttribute('data-saved', Boolean(saved));
      row.querySelector<HTMLElement>('.actions')!.hidden = false;
    }
    tools.hidden = false;
    render();
  } catch {
    status.textContent = 'Offline storage is unavailable in this browser. You can still read the pages online.';
    return;
  }
  if (!navigator.onLine) {
    status.textContent = location.hash === '#not-saved'
      ? 'That page was not saved. Choose a saved page below.'
      : 'You are offline. Open a saved page or reconnect to save more.';
    return;
  }
  try {
    const response = await fetch('/library-files.json', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error();
    catalog = await response.json();
    status.textContent = root.querySelector('[data-saved]')
      ? 'Update saved copies before going offline.'
      : `First save includes the library (${Math.ceil(catalog[home].bytes / 1024)} KB).`;
    render();
  } catch {
    status.textContent = 'Could not check downloads. Reconnect and reload the library to try again.';
  }
}

// addAll commits one complete packet or none, so an interrupted Update
// leaves the existing copy usable. No cookies or personalized requests.
async function store(route: string) {
  const cacheName = prefix + route;
  const files = [route, ...catalog[route].assets];
  const cache = await caches.open(cacheName);
  try {
    await cache.addAll(files.map(file => new Request(file, {
      cache: 'no-store', credentials: 'omit', redirect: 'error',
    })));
  } catch (error) {
    if (!(await cache.match(route))) await caches.delete(cacheName);
    throw error;
  }
  // Retire superseded hashed assets in this packet only.
  for (const key of await cache.keys()) {
    if (!files.includes(new URL(key.url).pathname)) await cache.delete(key);
  }
}

async function change(entry: typeof entries[number], remove: boolean) {
  const { row, route, link, save } = entry;
  if (busy || (!remove && (!navigator.onLine || !catalog[route]))) return;
  busy = true;
  render();
  entry.label.textContent = remove ? 'Removing…' : 'Saving…';
  status.textContent = remove ? 'Removing the offline copy…' : `Saving ${link.textContent}…`;
  try {
    if (remove) {
      await caches.delete(prefix + route);
      row.removeAttribute('data-saved');
      status.textContent = `Removed ${link.textContent} from this device.`;
    } else {
      await navigator.serviceWorker.register('/library-worker.js', { updateViaCache: 'none' });
      await navigator.serviceWorker.ready;
      await store(home);
      await store(route);
      row.setAttribute('data-saved', '');
      status.textContent = `Saved ${link.textContent} for offline reading.`;
    }
  } catch {
    status.textContent = remove
      ? 'Could not remove this copy. Please try again.'
      : 'Could not save this page. Check your connection and free space, then try again.';
  } finally {
    // A failed first save or removal of the last page should leave no
    // library downloads behind. Another tab may have saved a page too.
    const keys = await caches.keys().catch((): string[] => []);
    if (keys.includes(prefix + home) && !keys.some(key => key.startsWith(prefix) && key !== prefix + home)) {
      await caches.delete(prefix + home).catch(() => {});
    }
    busy = false;
    render();
    if (remove && !row.hasAttribute('data-saved')) (row.hidden ? filter : save).focus();
  }
}

for (const entry of entries) {
  entry.save.addEventListener('click', () => change(entry, false));
  entry.remove.addEventListener('click', () => change(entry, true));
}
filter.addEventListener('click', () => {
  if (filter.getAttribute('aria-disabled') === 'true') return;
  savedOnly = !savedOnly;
  render();
});
window.addEventListener('online', refresh);
window.addEventListener('offline', refresh);
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
refresh();
