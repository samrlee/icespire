import type { BattleBackup } from './battle-backup';

export type CheckpointSummary = {
  id: number;
  name: string;
  savedAt: number;
  tokens: number;
  round?: number;
};

type Entry = CheckpointSummary & { key: string };
const missing = 'This checkpoint is no longer available for this map.';

// Keep fog histories out of the picker. A summary and its scene share one
// transaction so the list can never point at a partially saved checkpoint.
function transaction<T>(
  mode: IDBTransactionMode,
  run: (entries: IDBObjectStore, backups: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const fail = (error: unknown) => reject(new Error(
      error instanceof DOMException && error.name === 'QuotaExceededError'
        ? 'Browser storage is full. Free up space and try saving again.'
        : 'Could not access checkpoints. Check that this browser allows site storage.',
    ));
    let open: IDBOpenDBRequest;
    try {
      open = indexedDB.open('icespire-battle-checkpoints', 1);
    } catch (error) {
      fail(error);
      return;
    }
    open.onupgradeneeded = () => {
      const entries = open.result.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('map', 'key');
      open.result.createObjectStore('backups', { autoIncrement: true });
    };
    open.onerror = () => fail(open.error);
    open.onblocked = () => {
      open.onsuccess = () => open.result.close();
      reject(new Error('Close other battle map tabs and try again.'));
    };
    open.onsuccess = () => {
      const db = open.result;
      let tx: IDBTransaction | undefined;
      try {
        tx = db.transaction(['entries', 'backups'], mode);
        const request = run(tx.objectStore('entries'), tx.objectStore('backups'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => fail(tx?.error);
      } catch (error) {
        tx?.abort();
        fail(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function listCheckpoints(key: string): Promise<CheckpointSummary[]> {
  const list: Entry[] = await transaction('readonly', entries => entries.index('map').getAll(IDBKeyRange.only(key)));
  return list.sort((a, b) => b.savedAt - a.savedAt || b.id - a.id)
    .map(({ key: _, ...summary }) => summary);
}

export async function addCheckpoint(backup: BattleBackup): Promise<number> {
  const id = await transaction('readwrite', (entries, backups) => {
    const { map, name, savedAt, scene } = backup;
    const summary = { key: map.key, name, savedAt, tokens: scene.tokens.length, round: scene.turns?.round };
    const request = backups.add(backup);
    request.onsuccess = () => entries.add({ id: request.result, ...summary });
    return request;
  });
  return Number(id);
}

export async function readCheckpoint(key: string, id: number): Promise<BattleBackup> {
  if (!Number.isSafeInteger(id)) throw new Error(missing);
  const backup: BattleBackup | undefined = await transaction('readonly', (_, backups) => backups.get(id));
  if (!backup || backup.map?.key !== key) throw new Error(missing);
  return backup;
}

export async function deleteCheckpoint(key: string, id: number): Promise<void> {
  if (!Number.isSafeInteger(id)) throw new Error(missing);
  const entry: Entry | undefined = await transaction('readwrite', (entries, backups) => {
    const request = entries.get(id);
    request.onsuccess = () => {
      if (request.result?.key !== key) return;
      entries.delete(id);
      backups.delete(id);
    };
    return request;
  });
  if (entry?.key !== key) throw new Error(missing);
}
