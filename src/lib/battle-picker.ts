import { url } from '../utils/url';
import { forgetMap, importMap, listMaps, pairedMapKeys, readMap, type LibraryEntry } from './battle-library';

// The website never requests the archive. Extract only bounded image entries
// from a file the DM supplies, and never write the archive paths to disk.
async function unpack(zip: File) {
  if (zip.size > 96 * 1024 ** 2) throw Error('ZIP too large. Select up to 96 MB at a time.');
  const { unzipSync } = await import('fflate');
  let remaining = 96 * 1024 ** 2;
  let count = 0;
  const images = unzipSync(new Uint8Array(await zip.arrayBuffer()), {
    filter(entry) {
      if (entry.name.startsWith('__MACOSX/') || !/\.(jpe?g|png|webp)$/i.test(entry.name)) return false;
      remaining -= entry.originalSize;
      if (remaining < 0 || ++count > 100 || entry.originalSize > 32 * 1024 ** 2) throw Error('Oversized map pack');
      return true;
    },
  });
  return Object.entries(images).map(([name, bytes]) => {
    const type = /\.webp$/i.test(name) ? 'image/webp' : /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';
    return new File([new Uint8Array(bytes)], name.split('/').pop()!, { type });
  });
}

const officialRoot = url('/battle-map/official/');
type Sheet = { name: string; edition: string; image: string; thumbnail: string; player?: string };
type Open = (file: File, title?: string, options?: {
  official?: boolean; local?: boolean; player?: File; playerSheet?: string; resume?: boolean;
}) => Promise<void>;

export const sheetKey = (image: string) => 'battle-map:v1:' + image.split('.')[0];
const lastKey = 'battle-map:last';

// The shortcut stores only an image key and its source. Resolve the current
// editions on demand, without showing a map name or loading any artwork.
export function rememberLastMap(key: string, official: boolean) {
  try { localStorage.setItem(lastKey, JSON.stringify({ key, official })); }
  catch { /* Storage is optional. */ }
}

function lastMap(): { key: string; official: boolean } | undefined {
  try {
    const last = JSON.parse(localStorage.getItem(lastKey) ?? 'null');
    if (typeof last?.official === 'boolean' && typeof last.key === 'string' &&
        /^battle-map:v1:[a-f0-9]{64}$/.test(last.key)) return last;
  } catch { /* Ignore malformed or unavailable storage. */ }
}

// The largest player sheet is over 17 MB. Time out a stalled connection,
// but allow a slow download to finish while bytes are still arriving.
async function fetchAsset(name: string, cancel?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (cancel?.aborted) throw Error();
  cancel?.addEventListener('abort', abort);
  let timer = window.setTimeout(abort, 20000);
  try {
    const response = await fetch(officialRoot + name, { signal: controller.signal });
    if (!response.ok || !response.body) throw Error();
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    for (;;) {
      clearTimeout(timer);
      timer = window.setTimeout(abort, 20000);
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    return new Blob(chunks, { type: response.headers.get('Content-Type')?.split(';')[0] });
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', abort);
  }
}

export async function loadSheet(image: string, cancel?: AbortSignal) {
  const blob = await fetchAsset(image, cancel);
  return new File([blob], image, { type: blob.type });
}

export function setupPicker(open: Open) {
  const shelf = document.querySelector<HTMLElement>('#battle-shelf')!;
  const officialShelf = document.querySelector<HTMLElement>('#battle-official-shelf')!;
  const officialButton = document.querySelector<HTMLButtonElement>('#battle-official')!;
  const resume = document.querySelector<HTMLButtonElement>('#battle-resume')!;
  const returnToMap = document.querySelector<HTMLButtonElement>('#battle-return')!;
  const back = document.querySelector<HTMLButtonElement>('#battle-back')!;
  const category = document.querySelector<HTMLElement>('#battle-category')!;
  const note = document.querySelector<HTMLElement>('#battle-official-note')!;
  const search = document.querySelector<HTMLInputElement>('#battle-search')!;
  const input = document.querySelector<HTMLInputElement>('#battle-import')!;
  const status = document.querySelector<HTMLElement>('#battle-import-status')!;
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-import]');
  const start = document.querySelector<HTMLElement>('#battle-start')!;
  const error = document.querySelector<HTMLElement>('#battle-alert')!;
  let maps: LibraryEntry[] = [];
  let catalog: Sheet[] | undefined;
  let paired = new Set<string>();
  let official = false;
  let version = 0;

  function pickerRequest() {
    const request = new AbortController();
    returnToMap.addEventListener('click', () => request.abort(), { signal: request.signal });
    return request;
  }

  async function getCatalog(signal?: AbortSignal) {
    if (!catalog) {
      const data = await fetchAsset('catalog.json', signal);
      const sheets: Sheet[] = JSON.parse(await data.text());
      catalog = sheets.filter(m => m.edition !== 'Player edition');
    }
    return catalog;
  }

  async function select(button: HTMLButtonElement, caption: HTMLElement, map?: LibraryEntry | Sheet) {
    const request = pickerRequest();
    const resuming = !map;
    const details = caption.textContent;
    caption.textContent = 'Opening…';
    button.setAttribute('aria-busy', 'true');
    start.inert = true;
    error.textContent = '';
    try {
      if (!map) {
        const last = lastMap();
        map = last?.official ? (await getCatalog(request.signal)).find(m => sheetKey(m.image) === last.key)
          : maps.find(m => m.key === last?.key);
        if (request.signal.aborted) return;
        if (!map) {
          resume.hidden = true;
          try { if (last && lastMap()?.key === last.key) localStorage.removeItem(lastKey); }
          catch { /* Storage is optional. */ }
          error.textContent = 'The last map is no longer available. Choose a map to continue.';
          return;
        }
      }
      // Return can cancel the download. Once decoding starts, finish the
      // handoff before letting the DM operate the old board again.
      if ('image' in map) {
        // A broken companion request must never prevent play on the blank grid.
        const [dm, player] = await Promise.all([
          loadSheet(map.image, request.signal),
          map.player ? loadSheet(map.player, request.signal).catch(() => undefined) : undefined,
        ]);
        if (request.signal.aborted) return;
        returnToMap.disabled = true;
        await open(dm, map.name, { official: true, player, playerSheet: map.player, resume: resuming });
      } else {
        const file = await readMap(map.key);
        if (request.signal.aborted) return;
        returnToMap.disabled = true;
        await open(file, map.name, { local: true, resume: resuming });
      }
    } catch {
      if (request.signal.aborted) return;
      error.textContent = !map || 'image' in map ? 'Could not load the official map. Check your connection and try again.'
        : 'Could not open that map. Import the file again.';
    } finally {
      request.abort();
      returnToMap.disabled = false;
      start.inert = false;
      button.removeAttribute('aria-busy');
      caption.textContent = details;
      if (error.textContent) error.scrollIntoView({ block: 'center' });
    }
  }
  resume.onclick = () => void select(resume, resume);

  function display() {
    start.toggleAttribute('data-populated', !!maps.length);
    start.toggleAttribute('data-official', official);
    officialButton.setAttribute('aria-expanded', String(official));
    back.hidden = note.hidden = officialShelf.hidden = !official;
    shelf.hidden = official;
    category.textContent = official ? 'Official maps' : 'My maps';
    const target = official ? officialShelf : shelf;
    const choices = official ? catalog ?? [] : maps;
    const fold = (value: string) => value.toLowerCase().replace(/[’']/g, '');
    const query = fold(search.value.trim());
    const matches = choices.filter(m => {
      const hasPlayer = 'image' in m && (m.player || paired.has(sheetKey(m.image)));
      return fold(m.name + ('edition' in m ? ' ' + m.edition + (hasPlayer ? ' player' : '') : '')).includes(query);
    });
    target.replaceChildren();
    if (!matches.length && query) target.textContent = 'No maps match this search.';
    for (const map of matches) {
      const card = document.createElement('article');
      const button = document.createElement('button');
      const img = document.createElement('img');
      img.alt = '';
      const title = document.createElement('strong');
      title.textContent = map.name;
      const caption = document.createElement('span');
      let key, detail;
      if ('image' in map) {
        img.src = officialRoot + map.thumbnail;
        key = sheetKey(map.image);
        detail = ['Region', 'Town'].includes(map.edition) ? map.edition : '5 ft grid';
        detail += map.player ? ' · DM + player' : paired.has(key) ? ' · Local player map' : ' · DM only';
      } else {
        const reader = new FileReader();
        reader.onload = () => img.src = String(reader.result);
        reader.readAsDataURL(map.thumbnail);
        key = map.key;
        detail = map.width === 2888 && map.height === 1838 ? '5 ft grid' : 'Custom map';
      }
      let saved = false;
      try {
        saved = !!localStorage.getItem(key) || ('player' in map && !!map.player &&
          !!localStorage.getItem(sheetKey(map.player)));
      } catch { /* Storage is optional. */ }
      caption.textContent = [saved ? 'Resume' : 'Open', detail].join(' · ');
      button.append(img, title, caption);
      button.onclick = () => void select(button, caption, map);
      card.append(button);
      target.append(card);
      if ('image' in map) continue;
      const remove = document.createElement('button');
      remove.textContent = '×';
      remove.title = 'Remove from library';
      remove.setAttribute('aria-label', 'Remove from library');
      remove.onclick = async () => {
        if (!confirm('Remove ' + map.name + ' from this browser? Reimport the image to resume play.')) return;
        try {
          await forgetMap(map.key);
          status.textContent = '';
          await reload();
        } catch { error.textContent = 'Could not remove this map.'; }
      };
      card.append(remove);
    }
  }

  // Keep even the list of locations out of the initial page and the TV tab.
  officialButton.onclick = async () => {
    const request = pickerRequest();
    error.textContent = '';
    officialButton.disabled = true;
    status.textContent = 'Loading official maps…';
    try {
      await getCatalog(request.signal);
      paired = await pairedMapKeys().catch(() => new Set<string>());
      if (request.signal.aborted || start.hidden) return;
      official = true;
      search.value = '';
      display();
      search.focus({ preventScroll: true });
    } catch {
      if (!request.signal.aborted && !start.hidden) {
        error.textContent = 'Could not load official maps. Check your connection and try again.';
      }
    } finally {
      request.abort();
      status.textContent = '';
      officialButton.disabled = false;
    }
  };
  back.onclick = () => {
    official = false;
    search.value = '';
    display();
    officialButton.focus();
  };

  async function reload() {
    const last = lastMap();
    resume.hidden = !last?.official;
    if (official) {
      paired = await pairedMapKeys().catch(() => new Set<string>());
      search.value = '';
      display();
      return;
    }
    const current = ++version;
    try {
      const next = await listMaps();
      if (current !== version) return;
      maps = next;
      if (last && !last.official) resume.hidden = !maps.some(m => m.key === last.key);
      search.value = '';
      display();
    } catch {
      status.textContent = 'Local storage unavailable. Official maps and single images still work.';
    }
  }

  async function add(files: File[]) {
    if (!files.length || input.disabled) return;
    input.disabled = true;
    for (const b of buttons) b.disabled = true;
    let successes = 0;
    let failed = 0;
    error.textContent = '';
    status.textContent = 'Reading maps…';
    try {
      for (const file of files) {
        const group = /\.zip$/i.test(file.name) ? await unpack(file) : [file];
        for (const item of group) {
          try {
            await importMap(item);
            status.textContent = 'Adding maps · ' + ++successes;
          } catch { failed++; }
        }
      }
      status.textContent = successes ? 'Saved on this device' : '';
      if (failed || !successes) error.textContent = failed
        ? 'Could not save ' + failed + ' file(s). Check the image format and available browser storage.'
        : 'No JPEG, PNG or WebP images found.';
    } catch {
      status.textContent = '';
      error.textContent = 'Could not read the ZIP. Try a smaller pack (up to 96 MB) or select the images directly.';
    } finally {
      if (successes) official = false;
      await reload();
      input.disabled = false;
      for (const b of buttons) b.disabled = false;
    }
  }
  search.oninput = display;
  for (const button of buttons) button.onclick = () => input.click();
  input.onchange = () => {
    void add(Array.from(input.files ?? []));
    input.value = '';
  };
  start.ondragover = event => event.preventDefault();
  start.ondrop = event => {
    event.preventDefault();
    void add(Array.from(event.dataTransfer?.files ?? []));
  };
  return reload;
}
