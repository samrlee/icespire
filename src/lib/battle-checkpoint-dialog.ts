import { MAX_BACKUP_BYTES, readBackup, type BattleBackup, type MapIdentity } from './battle-backup';
import { addCheckpoint, deleteCheckpoint, listCheckpoints, readCheckpoint, type CheckpointSummary } from './battle-checkpoints';
import type { Scene } from './battle-scene';

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-' + id) as T;
const dialog = get<HTMLDialogElement>('checkpoint-dialog');
const main = get('checkpoint-main');
const confirm = get('checkpoint-confirm');
const list = get('checkpoint-list');
const name = get<HTMLInputElement>('checkpoint-name');
const file = get<HTMLInputElement>('backup-file');
const status = get('checkpoint-status');
const accept = get<HTMLButtonElement>('checkpoint-accept');
const cancel = get('checkpoint-cancel');
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
let session = 0;

function details(tokens: number, round?: number) {
  return tokens + (tokens === 1 ? ' token' : ' tokens') + (round ? ' · Round ' + round : '');
}

function describe({ savedAt, tokens, round }: Omit<CheckpointSummary, 'name' | 'id'>) {
  return date.format(savedAt) + ' · ' + details(tokens, round);
}

function download(backup: BattleBackup) {
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  if (blob.size > MAX_BACKUP_BYTES) throw Error('This setup is too large for a backup file.');
  const link = document.createElement('a');
  const stamp = new Date(backup.savedAt).toISOString().slice(0, 19).replaceAll(':', '-');
  link.download = 'icespire-' + stamp + '.json';
  link.href = URL.createObjectURL(blob);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function message(text: string, error = false) {
  status.toggleAttribute('data-error', error);
  status.textContent = text;
}

export function closeCheckpoints() {
  session++;
  dialog.close();
}

get('checkpoint-close').onclick = closeCheckpoints;
dialog.onclose = () => {
  if (dialog.open) return;
  list.replaceChildren();
  name.value = file.value = '';
  file.onchange = accept.onclick = cancel.onclick = null;
  get<HTMLFormElement>('checkpoint-form').onsubmit = null;
  get('download-backup').onclick = null;
  get('checkpoint-label').textContent = '';
};

export function openCheckpoints(map: MapIdentity, title: string, scene: Scene, restore: (saved: Scene) => void) {
  const id = ++session;
  const active = () => session === id && dialog.open;
  const snapshot = () => readBackup({
    version: 1, map, savedAt: Date.now(), scene,
    name: name.value.trim() || (scene.turns ? 'Round ' + scene.turns.round : 'Current setup'),
  }, map);

  // A map paste may finish decoding or Esc may dismiss the dialog mid-read.
  // Never apply a result or display private labels in a later session.
  async function run(task: () => Promise<void>) {
    if (main.inert || !active()) return;
    main.inert = confirm.inert = true;
    message('');
    try {
      await task();
    } catch (error) {
      if (active()) message(error instanceof Error ? error.message : 'Could not open this checkpoint.', true);
    } finally {
      if (active()) main.inert = confirm.inert = false;
    }
  }

  function review(summary: Omit<CheckpointSummary, 'id'>, action: string, apply: () => void) {
    main.hidden = true;
    confirm.hidden = false;
    message('');
    get('checkpoint-question').textContent = action + '?';
    get('checkpoint-label').textContent = summary.name;
    get('checkpoint-description').textContent = describe(summary);
    const removing = action === 'Delete checkpoint';
    get('checkpoint-impact').textContent = removing
      ? 'This permanently removes this copy from the browser. Your current board stays as it is.'
      : 'This replaces the board and autosave. Use Undo right away to go back. A live TV will freeze until you choose Go live.';
    accept.toggleAttribute('data-delete', removing);
    accept.textContent = action;
    accept.onclick = apply;
    // Wait until the read has released the dialog controls.
    requestAnimationFrame(() => { if (active() && !confirm.hidden) cancel.focus(); });
  }

  function reviewRestore(backup: BattleBackup, action: string) {
    const { name, savedAt, scene } = backup;
    review({ name, savedAt, tokens: scene.tokens.length, round: scene.turns?.round }, action, () => {
      if (!active()) return;
      closeCheckpoints();
      restore(scene);
    });
  }

  function showList() {
    main.hidden = false;
    confirm.hidden = true;
    accept.onclick = null;
    message('');
  }

  // The opening read must not lock the name field or steal focus. A save can
  // finish before that read returns, so only paint the newest list.
  let listVersion = 0;
  async function refresh() {
    const version = ++listVersion;
    let entries: CheckpointSummary[];
    try {
      entries = await listCheckpoints(map.key);
    } catch (error) {
      if (active() && version === listVersion) {
        list.replaceChildren();
        message(error instanceof Error ? error.message : 'Could not load checkpoints.', true);
      }
      return false;
    }
    if (!active() || version !== listVersion) return false;
    list.replaceChildren();
    get('checkpoint-count').textContent = entries.length ? String(entries.length) : '';
    if (!entries.length) list.textContent = 'No checkpoints yet for this map.';
    const template = get<HTMLTemplateElement>('checkpoint-template');
    for (const entry of entries) {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      row.querySelector('strong')!.textContent = entry.name;
      row.querySelector('span')!.textContent = describe(entry);
      const read = async () => readBackup(await readCheckpoint(map.key, entry.id), map);
      row.querySelector<HTMLButtonElement>('[data-restore]')!.onclick = () => run(async () => {
        const backup = await read();
        if (active()) reviewRestore(backup, 'Restore checkpoint');
      });
      row.querySelector<HTMLButtonElement>('[data-download]')!.onclick = () => run(async () => {
        const backup = await read();
        if (active()) download(backup);
      });
      row.querySelector<HTMLButtonElement>('[data-delete]')!.onclick = () =>
        review(entry, 'Delete checkpoint', () => run(async () => {
          await deleteCheckpoint(map.key, entry.id);
          if (!active()) return;
          showList();
          if (await refresh() && active()) message('Checkpoint deleted. Your current board is unchanged.');
        }));
      list.append(row);
    }
    return true;
  }

  get('checkpoint-map').textContent = title;
  get('checkpoint-stats').textContent = details(scene.tokens.length, scene.turns?.round);
  get('checkpoint-count').textContent = '';
  list.textContent = 'Loading checkpoints…';
  name.value = file.value = '';
  main.inert = confirm.inert = false;
  showList();
  dialog.showModal();
  cancel.onclick = () => { showList(); name.focus(); };
  get<HTMLFormElement>('checkpoint-form').onsubmit = event => {
    event.preventDefault();
    void run(async () => {
      const backup = snapshot();
      await addCheckpoint(backup);
      if (!active()) return;
      name.value = '';
      if (await refresh() && active()) {
        list.scrollTop = 0;
        message('Saved “' + backup.name + '” in this browser.');
      }
    });
  };
  get('download-backup').onclick = () => run(async () => download(snapshot()));
  get('import-backup').onclick = () => file.click();
  file.onchange = () => {
    const source = file.files?.[0];
    file.value = '';
    if (!source) return;
    void run(async () => {
      if (source.size > MAX_BACKUP_BYTES) throw Error('Choose a backup up to 8 MB.');
      const data = await source.text();
      if (!active()) return;
      let parsed: unknown;
      try { parsed = JSON.parse(data); }
      catch { throw Error('Choose a JSON file downloaded from Checkpoints.'); }
      reviewRestore(readBackup(parsed, map), 'Restore backup');
    });
  };
  name.focus();
  void refresh();
}
