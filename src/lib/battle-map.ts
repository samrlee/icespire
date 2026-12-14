import { decodeMap, displayName, mapKey, readMap, savePlayerMap } from './battle-library';
import { loadSheet, setupPicker } from './battle-picker';
import { BattleGuide, clearHighlights, setupTutorialLink } from './battle-guide';
import { practiceBoard } from './battle-practice';
import { url } from '../utils/url';
import { distance, drawBoard, paintRooms, visible,
  type Line, type Point, type Scene, type Token } from './battle-scene';
import { hitToken, resizeToken, tokenDestination, tokenDiameter } from './battle-token-size';
import { labelAt, type Nameplate, type PartyIcon } from './battle-token-labels';
import { compactFog, fittedCamera, revealedBounds } from './battle-camera';
import { extent, FogControls } from './battle-fog-controls';

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-' + id) as T;
const board = element<HTMLCanvasElement>('board');
const playerRooms = document.createElement('canvas');
const dmRooms = document.createElement('canvas');
const file = element<HTMLInputElement>('file');
const playerFile = element<HTMLInputElement>('player-file');
const dmKeys = new Set(file.dataset.dmHashes!.split(' ').map(hash => 'battle-map:v1:' + hash));
const replacements: Record<string, string> = JSON.parse(file.dataset.replacements!);
const size = element<HTMLInputElement>('size');
const footprint = element<HTMLSelectElement>('footprint');
const icons = element<HTMLSelectElement>('icons');
const presets = [...footprint.options].filter(option => Number(option.value))
  .map(option => ({ option, gridLabel: option.text }));
const ambush = element<HTMLInputElement>('ambush');
const reference = element<HTMLSelectElement>('reference');
const squareCount = element<HTMLInputElement>('count');
const length = element<HTMLInputElement>('length');
const units = element<HTMLSelectElement>('units');
const snapping = element<HTMLInputElement>('snap');
const party = new Map<string, HTMLButtonElement>();
const partyIcons = new Map<string, PartyIcon>();
let nameplates: Nameplate[] = [];
const tools = document.querySelectorAll<HTMLButtonElement>('[data-tool]');
const camera = { x: 0, y: 0, zoom: 1 };
const fog = new FogControls(camera);
const framing = element<HTMLSelectElement>('camera');
let heldCamera = { ...camera };
let autoCamera = { ...camera };
let hasReveals = false;
const undo: Scene[] = [];

let image: ImageBitmap;
let playerImage: ImageBitmap | undefined;
let pairing: 'shared' | 'bundled' | 'local' | 'missing' = 'shared';
let scene: Scene;
let saveKey: string | undefined;
let mode = 'move';
let placing: string | undefined;
let selected: Token | undefined;
let line: Line | undefined;
let player: Window | null = null;
let screen: HTMLCanvasElement | undefined;
let legend: HTMLElement | undefined;
let blackout = false;

const monitor = document.querySelector<HTMLCanvasElement>('#battle-monitor canvas')!;
let preview = false;
let mapTitle = '';
let practice = false;
let guide: BattleGuide | undefined;

function repaint() {
  const bounds = revealedBounds(scene.fog, board.width, board.height);
  hasReveals = !!bounds;
  autoCamera = fittedCamera(bounds, board.width, board.height);
  paintRooms(playerRooms, playerImage, scene.fog, scene.scale);
  if (playerImage !== image) paintRooms(dmRooms, image, scene.fog);
}

function playerCamera() {
  if (framing.value === 'follow') return camera;
  return framing.value === 'hold' ? heldCamera : autoCamera;
}

framing.onchange = refresh;
element('frame').onclick = () => {
  heldCamera = { ...camera };
  framing.value = 'hold';
  refresh();
};

function playerFrame(target: HTMLCanvasElement, current: Scene) {
  if (!blackout) {
    drawBoard(target, playerRooms, current, playerCamera(), partyIcons);
    return;
  }
  const ctx = target.getContext('2d', { alpha: false })!;
  ctx.fillStyle = '#080b0e';
  ctx.fillRect(0, 0, target.width, target.height);
}

function render(current = scene, focus = selected) {
  // A private preview can be inspected before lifting the TV blackout.
  if (preview) drawBoard(board, playerRooms, current, playerCamera(), partyIcons);
  else {
    nameplates = drawBoard(board, playerImage === image ? playerRooms : dmRooms, current, camera, partyIcons,
      { image, selected: focus, line });
    guide?.draw(board, camera);
  }
  element('distance').textContent = !preview && line && mode !== 'scale' && scene.scale ? distance(line, scene.scale) : '';
  playerFrame(monitor, current);
  if (screen && player && !player.closed) playerFrame(screen, current);
  // Selecting Hold captures the last displayed (or privately previewed) frame.
  if (framing.value !== 'hold') heldCamera = { ...playerCamera() };
}

// Reflow labels when the TV switches to full screen or the laptop resizes.
const displays = new ResizeObserver(() => {
  if (image && !element('workspace').hidden) render();
});
displays.observe(board);

// Open a regular tab so the DM can cast it by itself, or move it to a TV.
// A reload reconnects to this presenting window. The display gets no library,
// map source, file name, hidden tokens, ruler or fog editing controls.
window.addEventListener('message', event => {
  if (!player || event.source !== player || event.origin !== location.origin ||
      event.data !== 'icespire:display-ready') return;
  if (screen) displays.unobserve(screen);
  screen = player.document.querySelector('canvas')!;
  screen.width = board.width;
  screen.height = board.height;
  legend = player.document.getElementById('legend')!;
  screen.hidden = false;
  displays.observe(screen);
  refresh();
});
const tvHelp = element<HTMLDialogElement>('tv');
element('help').onclick = () => tvHelp.showModal();
element('tv-open').onclick = () => element('project').click();
element('project').onclick = () => {
  element('alert').textContent = '';
  if (!player || player.closed) {
    player = window.open(url('/battle-map/display/'), '_blank');
    if (!player) {
      element('alert').textContent = 'Allow pop-ups for this site, then open player view again.';
      return;
    }
    element('live').textContent = 'Connecting player tab…';
  }
  player.focus();
};
window.setInterval(() => {
  if (player?.closed) {
    if (screen) displays.unobserve(screen);
    player = null;
    screen = legend = undefined;
    blackout = false;
    refresh();
  }
}, 1000);
window.addEventListener('pagehide', () => {
  if (screen) screen.width = 1;
  player?.close();
});

function togglePreview() {
  preview = !preview;
  drag = undefined;
  choose('move');
}
element('preview').onclick = element('monitor').onclick = togglePreview;
element('blackout').onclick = () => {
  blackout = !blackout;
  refresh();
};

function updatePresentation(gridNote: string) {
  const noRooms = !hasReveals;
  const message = noRooms ? 'Waiting for the first reveal' : '';
  if (legend) {
    legend.textContent = blackout ? '' : gridNote;
    legend.ownerDocument.getElementById('waiting')!.textContent = blackout ? 'Paused' : message;
  }
  element('wait').hidden = !preview || !message;
  element('wait').textContent = message;
  element('monitor-note').textContent = blackout ? 'Paused' : noRooms ? 'Party sees fog' : 'Player preview';
  element('workspace').toggleAttribute('data-preview', preview);
  const inLibrary = element('workspace').hidden;
  element('role').textContent = guide ? 'DM tutorial · Practice only' : preview ? 'Player preview' : 'Dungeon master';
  element('title').textContent = inLibrary ? 'Battle map' : preview ? 'Party view' : mapTitle;
  board.setAttribute('aria-label', preview ? 'Player map' : 'Dungeon master map');
  element('preview').textContent = preview ? 'Back to DM' : 'Player preview';
  element('library').hidden = preview && !guide;
  element('library').textContent = guide ? 'Exit tutorial' : 'Map library';
  element('save').hidden = inLibrary || preview || !!guide;
  element('project').textContent = element('tv-open').textContent = screen ? 'Focus player tab' : 'Open player view';
  element('pair').hidden = inLibrary || preview || pairing === 'shared';
  element('pair-add').hidden = pairing === 'bundled';
  element('pair-add').title = 'Choose a player-safe copy of this location with the same crop (' +
    board.width + ' × ' + board.height + ' pixels). It stays in this browser.';
  element('pair-add').textContent = pairing === 'local' ? 'Change player map' : 'Add player map';
  element('pair-status').textContent = pairing === 'missing'
    ? 'No player map · Players see a blank ' + (scene.scale?.kind === 'grid' ? 'grid' : 'board') + ' and tokens.'
    : pairing === 'bundled' ? 'DM + player editions' : 'Local player map';
  element('feedback').hidden = inLibrary && !screen;
  element('feedback').toggleAttribute('data-live', !!screen && !blackout);
  element('feedback').toggleAttribute('data-paused', blackout);
  element('live').textContent = blackout
    ? inLibrary ? 'TV paused while you choose a map.' : preview ? 'TV paused · Only you see this preview.' :
      'TV paused · Check Player preview, then choose End blackout.'
    : screen ? 'Live · Cast only the player tab, or move it to your TV.' :
      player ? 'Connecting player tab…' : 'Laptop only · Use TV setup for casting instructions.';
}

function name(id: string) {
  return party.get(id)?.textContent?.trim() || 'Enemy';
}

function refresh() {
  const scale = scene.scale;
  fog.sync(mode, scale);
  element('calibration').hidden = mode !== 'scale';
  element<HTMLButtonElement>('measure').disabled = !scale;
  element('snap-label').hidden = scale?.kind !== 'grid';
  snapping.checked = scale?.kind === 'grid' && scale.snap;
  const gridNote = scale?.kind === 'grid' ? '1 square = ' + scale.length + ' ft' : '';
  element('scale-note').textContent = gridNote || (scale?.kind === 'bar'
    ? 'Straight line · ' + scale.units : 'Set scale to measure moves');
  updatePresentation(gridNote);
  for (const button of tools) button.setAttribute('aria-pressed', String(button.dataset.tool === mode));
  for (const [id, button] of party) {
    const placed = scene.tokens.some(t => t.party === id);
    button.toggleAttribute('data-placed', placed);
    button.title = (placed ? 'Move ' : 'Place ') + name(id) + ' on the map';
    button.setAttribute('aria-pressed', String(placing === id));
  }
  element('enemy').setAttribute('aria-pressed', String(placing === 'enemy'));
  element('blackout').setAttribute('aria-pressed', String(blackout));
  element('blackout').hidden = !player;
  element('blackout').textContent = blackout ? 'End blackout' : 'Blackout';
  element<HTMLButtonElement>('undo').disabled = !undo.length;
  element<HTMLButtonElement>('room').disabled = !hasReveals;
  element<HTMLButtonElement>('out').disabled = element<HTMLButtonElement>('fit').disabled = camera.zoom === 1;
  element<HTMLButtonElement>('in').disabled = camera.zoom >= 8;
  icons.value = scene.icons ?? 'portrait';
  const diameter = selected ? Math.round(tokenDiameter(selected, scene)) : scene.size;
  size.min = String(Math.min(diameter, Math.max(4, Math.round(board.width / 160))));
  size.max = String(Math.max(diameter, 24, Math.round(board.width / 10)));
  size.value = String(diameter);
  element('dimensions').textContent = diameter + ' px';
  element('size-label').textContent = 'Default size';
  size.title = 'Applies to tokens set to Default. Select a token to resize it individually.';
  board.toggleAttribute('data-target', mode !== 'move');
  element('selection').hidden = !selected;
  element('hint').hidden = !!selected;
  if (selected) {
    const label = selected.party ? name(selected.party) : 'Enemy ' + selected.enemy;
    element('size-label').textContent = label + ' size';
    size.title = 'Resize only ' + label + '. Choose Default above the map to reset.';
    for (const { option, gridLabel } of presets) {
      option.text = scale?.kind === 'grid' ? gridLabel : option.value + '× default';
    }
    footprint.value = selected.squares && (scale?.kind === 'grid' || selected.size === scene.size * selected.squares)
      ? String(selected.squares) : selected.size ? 'custom' : 'default';
    element('name').textContent = label + (selected.hidden ? ' · Hidden' :
      visible(selected, scene.fog) ? ' · Revealed' : ' · In fog');
    element('visibility').textContent = selected.hidden ? 'Show token' : 'Hide token';
  }
  const enemy = ambush.checked ? 'a hidden enemy' : 'an enemy';
  const placement = placing && scene.tokens.some(t => t.party === placing) ? 'move ' : 'place ';
  const hint = placing ? 'Tap the map to ' + placement + (placing === 'enemy' ? enemy : name(placing)) + '. Esc cancels.' :
    mode === 'move' ? 'Select a token to resize it or drag to move. Drag empty space to pan when zoomed in. ' +
      (framing.value === 'follow' ? 'The TV follows your view.' : framing.value === 'hold'
        ? 'TV framing is locked.' : 'The TV fits revealed areas.') :
    mode === 'measure' ? 'Drag to measure a single move. Only you see the ruler.' :
    mode === 'scale' ? 'Release to save the scale for this file. Escape cancels.' :
      'Release to ' + mode + '. Shift to ' + (mode === 'reveal' ? 'cover' : 'reveal') + '. Esc cancels.';
  element('hint').textContent = preview ? (gridNote || 'Player preview') + ' · Use Back to DM to edit.' :
    mode === 'move' && !hasReveals ? 'The party sees fog. Choose Reveal, then click or drag on the map.' : hint;
  guide?.update(scene, preview, mode);
  render();
}

function remember() {
  // Paint runs are immutable. Share them across undo snapshots while copying
  // the mutable token positions, scale and the list itself.
  undo.push({ ...structuredClone({ ...scene, fog: [] }), fog: scene.fog.slice() });
  if (undo.length > 50) undo.shift();
}

function save() {
  try {
    if (saveKey) {
      localStorage.setItem(saveKey, JSON.stringify(scene));
      element('save').textContent = 'Map settings saved in this browser';
    }
  } catch {
    element('save').textContent = 'Browser storage unavailable. Changes will be lost when you leave.';
  }
  refresh();
}

function freshScene(): Scene {
  // The full-size encounter sheets have 66 columns and 42 rows. The DM
  // can recalibrate a different image that happens to share these dimensions.
  const columns = practice ? 20 : board.width === 2888 && board.height === 1838 ? 66 : 0;
  const scene: Scene = { fog: [], tokens: [], nextEnemy: 1, size: Math.max(8, Math.round(board.width / 60)) };
  if (columns) {
    const pixels = board.width / columns;
    scene.scale = { kind: 'grid', pixels, origin: { x: 0, y: 0 }, length: 5, snap: true };
    scene.size = Math.round(pixels * 0.93);
  }
  return scene;
}

function showLibrary(show: boolean) {
  element('start').hidden = element('notes').hidden = !show;
  element('home-actions').hidden = !show;
  element('workspace').hidden = element('actions').hidden = show;
  element('guide').hidden = !guide || show;
  element('alert').textContent = '';
  if (show) {
    element('return').hidden = false;
    if (player && !player.closed) blackout = true;
    void reloadLibrary();
  }
  refresh();
}

let loading = 0;
type MapOptions = { guided?: boolean; official?: boolean; player?: File };

// Exact copies from old imports and saved attachments must use the same
// protected pixels as the picker. Never fall back to an unmasked original.
async function decodeSheet(source: File, key?: string) {
  const replacement = key && replacements[key.slice('battle-map:v1:'.length)];
  if (!replacement) return decodeMap(source);
  try { return await decodeMap(await loadSheet(replacement)); }
  catch { throw Error('Could not load the protected player map. Check your connection and try again.'); }
}

async function matchPlayer(source: File, dm: ImageBitmap, dmKey?: string) {
  const key = await mapKey(source);
  if (key === dmKey || dmKeys.has(key)) throw Error('That is a DM map. Choose the matching player edition.');
  const player = await decodeSheet(source, key);
  if (player.width !== dm.width || player.height !== dm.height) {
    player.close();
    throw Error('Choose a player image with the same crop and dimensions as the DM map (' +
      dm.width + ' × ' + dm.height + ' pixels).');
  }
  return { player, key };
}

async function openMap(source: File | 'practice', title?: string, options: MapOptions = {}) {
  const request = ++loading;
  element('alert').textContent = '';
  let next: ImageBitmap;
  let companion: ImageBitmap | undefined;
  let key: string | undefined;
  try {
    if (source === 'practice') {
      const example = await practiceBoard();
      next = example.dm;
      companion = example.player;
    } else {
      try { key = await mapKey(source); } catch { /* Unidentified files stay private. */ }
      next = await decodeSheet(source, key);
    }
  } catch (error) {
    if (request === loading) element('alert').textContent = error instanceof Error ? error.message :
      'Choose a readable JPEG, PNG or WebP up to 32 MB, 16 megapixels and 8,192 pixels per side.';
    return;
  }
  let restored: Scene | undefined;
  let playerKey: string | undefined;
  // Official selections and exact local copies of the DM references never
  // get the shared-art path. Missing or unreadable player art stays blank.
  const referenceOnly = options.official || (source instanceof File && (!key || dmKeys.has(key)));
  let nextPairing: typeof pairing = referenceOnly ? 'missing' : 'shared';
  if (referenceOnly) {
    try {
      const candidate = options.player ?? (key && await readMap('player:' + key));
      if (candidate) {
        const match = await matchPlayer(candidate, next, key);
        companion = match.player;
        playerKey = match.key;
        nextPairing = options.player ? 'bundled' : 'local';
      }
    } catch { /* A missing attachment uses the blank board. */ }
  }
  if (request !== loading) { next.close(); companion?.close(); return; }
  if (key) {
    try {
      // Prior releases listed the two editions separately. Prefer an existing
      // DM save, then resume the matching official player save if available.
      const saved = localStorage.getItem(key) ?? (options.player && playerKey && localStorage.getItem(playerKey));
      if (saved) restored = JSON.parse(saved);
    } catch { /* Opening a map also works with storage disabled. */ }
  }
  drag = undefined;
  preview = false;
  practice = source === 'practice';
  guide = options.guided ? new BattleGuide() : undefined;
  mapTitle = title || (source instanceof File ? displayName(source.name) : 'Practice board');
  if (playerImage !== image) playerImage?.close();
  image?.close();
  image = next;
  pairing = nextPairing;
  playerImage = referenceOnly || practice ? companion : image;
  board.width = playerRooms.width = image.width;
  board.height = playerRooms.height = image.height;
  dmRooms.width = playerImage !== image ? image.width : 1;
  dmRooms.height = playerImage !== image ? image.height : 1;
  const ratio = Math.min(360 / board.width, 220 / board.height);
  monitor.width = Math.max(1, Math.round(board.width * ratio));
  monitor.height = Math.max(1, Math.round(board.height * ratio));
  blackout = !!player && !player.closed;
  if (screen && blackout) {
    screen.width = image.width;
    screen.height = image.height;
  }
  saveKey = key;
  scene = restored ?? freshScene();
  framing.value = 'auto';
  fog.reset(board, scene.scale, !!guide);
  if (practice && !guide) {
    scene.fog.push({ x: 240, y: 180, width: 660, height: 360, reveal: true });
    [...party.keys()].slice(0, 3).forEach((id, index) => {
      scene.tokens.push({ party: id, hidden: false, x: 390 + index * 60, y: 330 + index % 2 * 60 });
    });
    scene.tokens.push({ enemy: 1, hidden: false, x: 750, y: 330 }, { enemy: 2, hidden: false, x: 990, y: 330 });
    scene.nextEnemy = 3;
  }
  element('save').textContent = practice ? 'Practice only · Changes are temporary' :
    !key ? 'Browser storage unavailable. Changes will be lost when you leave.' :
    restored ? 'Restored from this browser' : 'New map · Fully covered';
  undo.length = 0;
  Object.assign(camera, { x: 0, y: 0, zoom: 1 });
  repaint();
  showLibrary(false);
  choose('move');
  window.scrollTo(0, 0);
}

element('pair-add').onclick = () => playerFile.click();
playerFile.onchange = async () => {
  const source = playerFile.files?.[0];
  playerFile.value = '';
  if (!source || pairing === 'shared' || pairing === 'bundled') return;
  const current = image;
  const key = saveKey;
  const button = element<HTMLButtonElement>('pair-add');
  button.disabled = true;
  element('alert').textContent = '';
  try {
    const match = await matchPlayer(source, current, key);
    if (current !== image) { match.player.close(); return; }
    // Make the change privately. Only a deliberate End blackout can put
    // newly attached artwork on an already connected TV.
    blackout = !!player && !player.closed;
    playerImage?.close();
    playerImage = match.player;
    pairing = 'local';
    repaint();
    refresh();
    if (key) {
      try { await savePlayerMap(key, source); }
      catch {
        if (current === image) element('alert').textContent =
          'Player map active for this session only. This browser could not save the image.';
      }
    }
  } catch (error) {
    if (current === image) element('alert').textContent = error instanceof Error ?
      error.message : 'Could not open the player image.';
  } finally {
    button.disabled = false;
  }
};

const reloadLibrary = setupPicker(openMap);
function exitTutorial() {
  guide = undefined;
  preview = false;
  ambush.checked = false;
  clearHighlights();
  history.replaceState(history.state, '', location.pathname);
  choose('move');
  showLibrary(true);
  element('return').hidden = true;
  element('tutorial-link').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
element('library').onclick = () => guide ? exitTutorial() : showLibrary(true);
element('return').onclick = () => showLibrary(false);
element('demo').onclick = () => void openMap('practice');
function startTutorial() {
  ambush.checked = false;
  void openMap('practice', 'Practice board', { guided: true });
}
element('restart').onclick = startTutorial;
element('guide-action').onclick = () => {
  if (!guide) return;
  if (guide.step === 4) {
    if (!guide.done) togglePreview();
    else {
      exitTutorial();
      element('official').click();
    }
    return;
  }
  preview = false;
  if (guide.done) {
    guide.next(scene);
    // Each lesson's target must be in frame, even after practicing the zoom controls.
    Object.assign(camera, { x: 0, y: 0, zoom: 1 });
  } else {
    remember();
    guide.demonstrate(scene, [...party.keys()][0]);
    repaint();
  }
  choose('move');
};
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-open-map]')) {
  button.onclick = () => file.click();
}
file.onchange = () => {
  if (file.files?.[0]) void openMap(file.files[0]);
  file.value = '';
};
document.addEventListener('paste', event => {
  const source = event.clipboardData?.files[0];
  if (source && !guide && !document.querySelector('dialog[open]')) void openMap(source);
});

function choose(tool: string, id?: string) {
  if (drag) cancelDrag();
  mode = tool;
  line = undefined;
  if (tool === 'scale') {
    reference.value = scene.scale?.kind ?? 'grid';
    length.value = String(scene.scale?.length ?? 5);
    units.value = scene.scale?.kind === 'bar' ? scene.scale.units : 'ft';
    updateReference();
  }
  placing = id;
  selected = undefined;
  fog.clear();
  refresh();
}
function updateReference() {
  const grid = reference.value === 'grid';
  element('count-label').hidden = !grid;
  units.hidden = grid;
  element('unit-label').textContent = grid ? 'Feet per square' : 'Printed distance';
  element('preset').hidden = !grid || board.width !== 2888 || board.height !== 1838;
  element('instructions').textContent = grid
    ? 'Start at a grid intersection. Drag across the chosen number of squares in one row or column.'
    : 'Drag between two marks on the scale bar spanning the distance above.';
}
reference.onchange = updateReference;
function calibrate({ start, end }: Line, preset = false) {
  const grid = reference.value === 'grid';
  if (!length.reportValidity() || (grid && !preset && !squareCount.reportValidity())) return;
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const pixels = grid ? Math.max(dx, dy) / (preset ? 66 : squareCount.valueAsNumber) : Math.hypot(dx, dy);
  if (pixels < 2) {
    element('instructions').textContent = 'Drag a longer reference on the map to set the scale.';
    return;
  }
  remember();
  const value = length.valueAsNumber;
  if (grid) {
    scene.scale = { kind: 'grid', pixels, length: value, origin: start, snap: true };
    scene.size = Math.max(Number(size.min), Math.min(Number(size.max), Math.round(pixels)));
    alignFootprints();
  } else {
    scene.scale = { kind: 'bar', pixels, length: value, units: units.value };
  }
  mode = 'move';
  if (!playerImage) repaint();
  save();
}
element('preset').onclick = () => calibrate({ start: { x: 0, y: 0 }, end: { x: board.width, y: 0 } }, true);
snapping.onchange = () => {
  if (scene.scale?.kind !== 'grid') return;
  remember();
  scene.scale.snap = snapping.checked;
  if (snapping.checked) alignFootprints();
  save();
};
for (const button of tools) button.onclick = () => choose(button.dataset.tool!);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-party]')) {
  const id = button.dataset.party!;
  party.set(id, button);
  const portrait = button.querySelector('img');
  const initials = id.split('-').slice(0, 2).map(word => word[0]).join('').toUpperCase();
  partyIcons.set(id, { portrait, name: name(id), initials });
  if (portrait) {
    portrait.onload = () => { if (image) render(); };
  }
  button.onclick = () => choose('place', id);
}
element('enemy').onclick = () => choose('place', 'enemy');
ambush.onchange = refresh;
element('visibility').onclick = () => {
  if (!selected) return;
  remember();
  selected.hidden = !selected.hidden;
  save();
};
element('remove').onclick = () => {
  remember();
  scene.tokens = scene.tokens.filter(t => t !== selected);
  selected = undefined;
  save();
};
element('undo').onclick = () => {
  if (!undo.length) return;
  fog.clear();
  scene = undo.pop()!;
  selected = undefined;
  line = undefined;
  if (mode === 'measure' && !scene.scale) mode = 'move';
  repaint();
  save();
};
element('reset').onclick = () => {
  if (!confirm('Cover the whole map and remove all tokens from this image?')) return;
  remember();
  scene = freshScene();
  repaint();
  choose('move');
  save();
};
icons.onchange = () => {
  remember();
  scene.icons = icons.value as Scene['icons'];
  save();
};

function alignFootprints() {
  for (const token of scene.tokens) {
    if (!token.squares) continue;
    token.size = Math.round(tokenDiameter(token, scene));
    Object.assign(token, keepConcealed(token, { ...token, ...destination(token, token) }));
  }
}

// A change of footprint can put the centre just over the edge of a reveal.
// Keep the token private until the DM explicitly chooses Show token.
function keepConcealed(before: Token, after: Token) {
  if (!visible(before, scene.fog) && visible(after, scene.fog)) after.hidden = true;
  return after;
}

function resized(token: Token, choice: Pick<Token, 'size' | 'squares'>) {
  return keepConcealed(token, resizeToken(token, choice, scene, board.width, board.height));
}

footprint.onchange = () => {
  if (!selected) return;
  remember();
  Object.assign(selected, resized(selected, footprint.value === 'default' ? {} : { squares: Number(footprint.value) }));
  save();
};

size.oninput = () => {
  element('dimensions').textContent = size.value + ' px';
  if (!selected) return render({ ...scene, size: size.valueAsNumber });
  const draft = resized(selected, { size: size.valueAsNumber });
  render({ ...scene, tokens: scene.tokens.map(t => t === selected ? draft : t) }, draft);
};
size.onchange = () => {
  const current = selected ? Math.round(tokenDiameter(selected, scene)) : scene.size;
  if (current === size.valueAsNumber) return render();
  remember();
  if (selected) {
    Object.assign(selected, resized(selected, { size: size.valueAsNumber }));
  } else scene.size = size.valueAsNumber;
  save();
};

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));
function pan(x: number, y: number) {
  camera.x = clamp(x, board.width * (1 - 1 / camera.zoom));
  camera.y = clamp(y, board.height * (1 - 1 / camera.zoom));
}

function zoom(factor: number) {
  fog.clear();
  const old = camera.zoom;
  camera.zoom = Math.max(1, Math.min(8, old * factor));
  const offset = (1 / old - 1 / camera.zoom) / 2;
  pan(camera.x + board.width * offset, camera.y + board.height * offset);
  refresh();
}
element('room').onclick = () => {
  const room = scene.lastReveal ?? scene.fog.findLast(area => area.reveal);
  if (!room) return;
  Object.assign(camera, fittedCamera(room, board.width, board.height));
  choose('move');
};
element('in').onclick = () => zoom(1.5);
element('out').onclick = () => zoom(1 / 1.5);
element('fit').onclick = () => zoom(0);

function point(event: PointerEvent): Point {
  const rect = board.getBoundingClientRect();
  return {
    x: camera.x + clamp((event.clientX - rect.left) / rect.width, 1) * board.width / camera.zoom,
    y: camera.y + clamp((event.clientY - rect.top) / rect.height, 1) * board.height / camera.zoom,
  };
}

let drag: { id: number; start: Point; origin?: Point } | undefined;
function editingFog() {
  return mode === 'reveal' || mode === 'cover';
}
function destination(point: Point, token?: Token) {
  return tokenDestination(point, token, scene, board.width, board.height);
}
board.onpointerdown = event => {
  if (preview || event.button !== 0 || drag) return;
  line = undefined;
  const start = point(event);
  board.setPointerCapture(event.pointerId);
  if (editingFog()) fog.start(start, (mode === 'reveal') !== event.shiftKey);
  if (mode === 'move') {
    selected = labelAt(nameplates, start) ?? hitToken(start, scene);
  }
  drag = { id: event.pointerId, start, origin: selected && { ...selected } };
};

function updateDrag(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return;
  const end = point(event);
  const { start, origin } = drag;
  if (mode === 'scale' || mode === 'measure') {
    line = { start, end };
  } else if (selected && origin) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const target = dx || dy ? destination({ x: origin.x + dx, y: origin.y + dy }, selected) : origin;
    Object.assign(selected, target);
    if (scene.scale && (dx || dy)) line = { start: origin, end: target };
  } else if (mode === 'move') {
    pan(camera.x + start.x - end.x, camera.y + start.y - end.y);
  }
  render();
}
board.onpointermove = event => {
  if (editingFog() && (!drag || drag.id === event.pointerId)) {
    fog.preview(point(event), (mode === 'reveal') !== event.shiftKey);
  } else updateDrag(event);
};
board.onpointerleave = () => { if (!drag && editingFog()) fog.clear(); };
board.onpointerup = event => {
  if (!drag || drag.id !== event.pointerId) return;
  if (!editingFog()) updateDrag(event);
  const { origin } = drag;
  drag = undefined;
  if (mode === 'scale' && line) {
    const referenceLine = line;
    line = undefined;
    render();
    calibrate(referenceLine);
    return;
  } else if (placing) {
    remember();
    selected = scene.tokens.find(t => t.party === placing);
    const target = destination(point(event), selected);
    if (!selected) {
      const kind = placing === 'enemy' ? { enemy: scene.nextEnemy++ } : { party: placing };
      selected = { ...kind, ...target, hidden: placing === 'enemy' && ambush.checked };
      scene.tokens.push(selected);
    } else Object.assign(selected, target);
    placing = undefined;
    mode = 'move';
  } else if (editingFog()) {
    const stroke = fog.finish(point(event));
    if (!stroke.length) return;
    remember();
    if (stroke[0].reveal) scene.lastReveal = extent(stroke);
    scene.fog = scene.fog.concat(stroke);
    // Freehand edits can include hundreds of pixel rows. Keep the shorter
    // representation so a long session doesn't fill local storage with overlap.
    if (scene.fog.length >= 2048) {
      const visibleRuns = compactFog(scene.fog, board.width, board.height);
      if (visibleRuns.length < scene.fog.length) scene.fog = visibleRuns;
    }
    repaint();
  } else if (selected && origin && (origin.x !== selected.x || origin.y !== selected.y)) {
    const { x, y } = selected;
    Object.assign(selected, origin);
    remember();
    Object.assign(selected, { x, y });
  } else {
    refresh();
    return;
  }
  save();
};

function cancelDrag() {
  line = undefined;
  if (selected && drag?.origin) Object.assign(selected, drag.origin);
  drag = undefined;
  fog.clear();
  refresh();
}
board.onlostpointercapture = board.onpointercancel = event => { if (drag?.id === event.pointerId) cancelDrag(); };
document.addEventListener('keydown', event => {
  if (!image || element('workspace').hidden || document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape' && preview) return togglePreview();
  if (event.key === 'Escape') {
    cancelDrag();
    choose('move');
  } else if (!preview && !drag && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z'
      && !(event.target instanceof HTMLInputElement)) {
    event.preventDefault();
    element('undo').click();
  }
});

setupTutorialLink();
if (new URLSearchParams(location.search).get('tutorial') === '1') startTutorial();
else void reloadLibrary();
