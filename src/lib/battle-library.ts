export type LibraryEntry = {
  key: string;
  name: string;
  thumbnail: Blob;
  width: number;
  height: number;
};

// Some WebKit storage contexts reject File and Blob values in IndexedDB.
// Store binary buffers and reconstruct the file at read time. Keep accepting
// the original File/Blob records so existing libraries need no migration.
type StoredEntry = Omit<LibraryEntry, 'thumbnail'> & { thumbnail: Blob | ArrayBuffer };
type StoredImage = { bytes: ArrayBuffer; type: string; name: string };

async function pack(file: File): Promise<StoredImage> {
  return { bytes: await file.arrayBuffer(), type: file.type, name: file.name };
}

const invalid = 'Choose a readable JPEG, PNG or WebP up to 32 MB, 16 megapixels and 8,192 pixels per side.';

function checkFile(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 32 * 1024 ** 2) {
    throw new Error(invalid);
  }
}

// Match the existing scene keys. Reusing a filename must never carry visible
// rooms over to a different image.
export async function mapKey(file: File): Promise<string> {
  checkFile(file);
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return 'battle-map:v1:' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

export async function decodeMap(file: File): Promise<ImageBitmap> {
  checkFile(file);
  const image = await createImageBitmap(file).catch(() => { throw new Error(invalid); });
  if (image.width * image.height > 16_000_000 || Math.max(image.width, image.height) > 8192) {
    image.close();
    throw new Error(invalid);
  }
  return image;
}

export function displayName(filename: string) {
  return filename.normalize().replace(/^.*[\\/]/, '').replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/[\p{Cc}\p{Cf}<>]/gu, '').trim()
    .replace(/^(?:map[ ._-]*)?\d+(?:\.\d+)*[ ._-]+/i, '')
    .replace(/[\s_-]+/g, ' ').trim().slice(0, 120)
    .replace(/(^| )\p{Ll}/gu, initial => initial.toUpperCase()) || 'Untitled map';
}

function thumbnail(image: ImageBitmap): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 320 / image.width, 192 / image.height);
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create a map preview.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create a map preview.')), 'image/jpeg', 0.85);
  });
}

// Only the small entries are read when browsing. Commit the original and
// preview together so a failed write never leaves a partial import.
function transaction<T>(
  mode: IDBTransactionMode,
  run: (entries: IDBObjectStore, originals: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('icespire-battle-maps', 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('entries', { keyPath: 'key' });
      open.result.createObjectStore('originals');
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => {
      // The open request can still finish later. Discard it instead of
      // performing a write the caller has already seen fail.
      open.onsuccess = () => open.result.close();
      reject(new Error('Close other battle map tabs and try again.'));
    };
    open.onsuccess = () => {
      const db = open.result;
      let tx: IDBTransaction | undefined;
      try {
        tx = db.transaction(['entries', 'originals'], mode);
        const result = run(tx.objectStore('entries'), tx.objectStore('originals'));
        tx.oncomplete = () => resolve(result.result);
        tx.onabort = () => reject(tx?.error ?? new Error('Could not access saved maps.'));
      } catch (error) {
        tx?.abort();
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function listMaps(): Promise<LibraryEntry[]> {
  const maps: StoredEntry[] = await transaction('readonly', entries => entries.getAll());
  return maps.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map(({ thumbnail, ...entry }) => ({
      ...entry, thumbnail: thumbnail instanceof Blob ? thumbnail : new Blob([thumbnail], { type: 'image/jpeg' }),
    }));
}

export async function readMap(key: string): Promise<File> {
  const file: StoredImage | Blob | undefined = await transaction('readonly', (_, originals) => originals.get(key));
  if (!file) throw new Error('This map is no longer saved. Import the original file again.');
  if (file instanceof File) return file;
  if (file instanceof Blob) return new File([file], 'map', { type: file.type });
  return new File([file.bytes], file.name, { type: file.type });
}

// Local player editions are attached to the exact DM image. They don't need
// a second map card, thumbnail, or independent fog and token save.
export async function savePlayerMap(key: string, file: File) {
  const stored = await pack(file);
  await transaction('readwrite', (_, originals) => originals.put(stored, 'player:' + key));
}

export async function pairedMapKeys() {
  const keys = await transaction('readonly', (_, originals) => originals.getAllKeys());
  return new Set(keys.filter(k => String(k).startsWith('player:')).map(k => String(k).slice(7)));
}

export async function forgetMap(key: string): Promise<void> {
  await transaction('readwrite', (entries, originals) => {
    entries.delete(key);
    return originals.delete(key);
  });
}

export async function importMap(file: File): Promise<LibraryEntry> {
  const image = await decodeMap(file);
  const { width, height } = image;
  let preview: Blob;
  try {
    preview = await thumbnail(image);
  } finally {
    image.close();
  }
  const key = await mapKey(file);
  const entry = { key, name: displayName(file.name), thumbnail: preview, width, height };
  const stored = await pack(file);
  const bytes = await preview.arrayBuffer();
  await transaction('readwrite', (entries, originals) => {
    entries.put({ ...entry, thumbnail: bytes });
    return originals.put(stored, key);
  });
  return entry;
}
