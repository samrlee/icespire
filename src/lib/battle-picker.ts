import { forgetMap, importMap, listMaps, readMap, type LibraryEntry } from './battle-library';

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

type Open = (file: File, title?: string) => Promise<void>;

export function setupPicker(open: Open) {
  const shelf = document.querySelector<HTMLElement>('#battle-shelf')!;
  const search = document.querySelector<HTMLInputElement>('#battle-search')!;
  const input = document.querySelector<HTMLInputElement>('#battle-import')!;
  const status = document.querySelector<HTMLElement>('#battle-import-status')!;
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-import]');
  const start = document.querySelector<HTMLElement>('#battle-start')!;
  const error = document.querySelector<HTMLElement>('#battle-alert')!;
  let maps: LibraryEntry[] = [];
  let version = 0;

  function display() {
    start.toggleAttribute('data-populated', !!maps.length);
    const query = search.value.toLowerCase().trim();
    const matches = maps.filter(m => m.name.toLowerCase().includes(query));
    shelf.replaceChildren();
    if (!matches.length && query) shelf.textContent = 'No maps match this search.';
    for (const map of matches) {
      const card = document.createElement('article');
      const button = document.createElement('button');
      const img = document.createElement('img');
      img.alt = '';
      const reader = new FileReader();
      reader.onload = () => img.src = String(reader.result);
      reader.readAsDataURL(map.thumbnail);
      const title = document.createElement('strong');
      title.textContent = map.name;
      const caption = document.createElement('span');
      const grid = map.width === 2888 && map.height === 1838;
      let saved = false;
      try { saved = !!localStorage.getItem(map.key); } catch { /* Storage is optional. */ }
      caption.textContent = [saved ? 'Resume' : 'Open', grid ? '5 ft grid' : 'Set scale'].join(' · ');
      button.append(img, title, caption);
      button.onclick = async () => {
        try { await open(await readMap(map.key), map.name); }
        catch { error.textContent = 'Could not open that map. Import the file again.'; }
      };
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
      card.append(button, remove);
      shelf.append(card);
    }
  }

  async function reload() {
    const current = ++version;
    try {
      const next = await listMaps();
      if (current !== version) return;
      maps = next;
      search.value = '';
      display();
    } catch {
      status.textContent = 'Local library unavailable. You can still open a single image.';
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
  void reload();
  return reload;
}
