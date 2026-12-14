import { decodeMap, displayName, mapKey, readMap, savePlayerMap } from './battle-library';
import { loadSheet, rememberLastMap, setupPicker } from './battle-picker';
import { BattleGuide, clearHighlights, setupTutorialLink } from './battle-guide';
import { practiceBoard } from './battle-practice';
import { BattleDisplay } from './battle-display';
import { closeCheckpoints, openCheckpoints } from './battle-checkpoint-dialog';
import { readScene } from './battle-backup';
import { BattlePing } from './battle-ping';
import { RoutePlan } from './battle-route';
import { setupInitiative } from './battle-initiative';
import { removeTurn, tokenId } from './battle-turns';
import { distance, drawBoard, paintRooms, visible,
  type Line, type Point, type Scene, type Token } from './battle-scene';
import { hitToken, resizeToken, tokenDestination, tokenDiameter } from './battle-token-size';
import { labelAt, type Nameplate, type PartyIcon } from './battle-token-labels';
import { anchoredZoom, boundedCamera, compactFog, fittedCamera, partyCamera, revealedBounds } from './battle-camera';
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
const keepPlacing = element<HTMLInputElement>('keep');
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
let partyFrame = { ...camera };
let hasReveals = false;
type Edit = { scene: Scene; checkpoint: boolean };
const undo: Edit[] = [];
const redo: Edit[] = [];
let viewKey: string | undefined;

let image: ImageBitmap;
let playerImage: ImageBitmap | undefined;
let pairing: 'shared' | 'bundled' | 'local' | 'missing' = 'shared';
let scene: Scene;
let saveKey: string | undefined;
let mode = 'move';
let placing: string | undefined;
let copy: Token | undefined;
let selected: Token | undefined;
let line: Line | undefined;
let preview = false;
let mapTitle = '';
let practice = false;
let guide: BattleGuide | undefined;

const ping = new BattlePing(board, () => render());
const route = new RoutePlan(camera, () => scene, tokenName);
const display = new BattleDisplay(board, refresh, () => render(), () => ping.clear());
const syncTurns = setupInitiative(partyIcons, () => scene, turns => {
  if (drag) cancelDrag();
  remember();
  scene.turns = turns;
  save();
});

function repaint() {
  const bounds = revealedBounds(scene.fog, board.width, board.height);
  hasReveals = !!bounds;
  autoCamera = fittedCamera(bounds, board.width, board.height);
  paintRooms(playerRooms, playerImage, scene.fog, scene.scale);
  if (playerImage !== image) paintRooms(dmRooms, image, scene.fog);
}

function playerCamera() {
  if (framing.value === 'follow') return camera;
  if (framing.value === 'party') return partyFrame;
  return framing.value === 'hold' ? heldCamera : autoCamera;
}

framing.onchange = refresh;
element('frame').onclick = () => {
  heldCamera = { ...camera };
  framing.value = 'hold';
  refresh();
};

function render(current = scene, focus = selected) {
  // A token picked up in fog can pass through a lit room en route to
  // another dark room. Withhold it until the DM commits the drop.
  const { turns, ...shared } = current;
  if (drag?.privateToken) shared.tokens = current.tokens.filter(token => token !== focus);
  // Let the token move on a stationary TV image until the DM drops it.
  if (framing.value === 'party' && !drag) {
    partyFrame = partyCamera(shared, board.width, board.height, autoCamera);
  }
  if (preview) drawBoard(board, playerRooms, shared, playerCamera(), partyIcons);
  else {
    const active = turns && current.tokens.find(token => tokenId(token) === turns.current);
    nameplates = drawBoard(board, playerImage === image ? playerRooms : dmRooms, current, camera, partyIcons,
      { image, selected: focus, active, line });
    if (mode === 'ping' && !display.paused) ping.drawFrame(camera, playerCamera());
    guide?.draw(board, camera);
  }
  ping.draw(board, preview ? playerCamera() : camera);
  const ruler = !preview && line && mode !== 'scale' && scene.scale ? distance(line, scene.scale) : '';
  const warning = drag?.privateToken && focus && visible(focus, current.fog)
    ? 'Drop to reveal token · Esc to cancel' : '';
  if (mode === 'route' && !preview) route.draw();
  else element('distance').textContent = [warning, ruler].filter(Boolean).join(' · ');
  display.draw(target => {
    drawBoard(target, playerRooms, shared, playerCamera(), partyIcons);
    ping.draw(target, playerCamera());
  });
  // Selecting Hold captures the last displayed (or privately previewed) frame.
  if (framing.value !== 'hold') heldCamera = { ...playerCamera() };
}

function togglePreview() {
  if (drag) cancelDrag();
  preview = !preview;
  choose('move');
}
element('preview').onclick = element('monitor').onclick = togglePreview;

function updatePresentation(gridNote: string) {
  const message = hasReveals ? '' : 'Waiting for the first reveal';
  element('wait').hidden = !preview || !message;
  element('wait').textContent = message;
  element('workspace').toggleAttribute('data-preview', preview);
  const inLibrary = !!element('workspace').hidden;
  element('role').textContent = guide ? 'DM tutorial · Practice only' : preview ? 'Player preview' : 'Dungeon master';
  element('title').textContent = inLibrary ? 'Battle map' : preview ? 'Party view' : mapTitle;
  board.setAttribute('aria-label', preview ? 'Player map' : 'Dungeon master map');
  element('preview').textContent = preview ? 'Back to DM' : 'Player preview';
  element('library').hidden = preview && !guide;
  element('library').textContent = guide ? 'Exit tutorial' : 'Map library';
  element('storage').hidden = inLibrary || preview || !!guide;
  element('checkpoints').hidden = !saveKey || inLibrary || preview || !!guide;
  display.sync(gridNote, message, inLibrary, preview);
  element('pair').hidden = inLibrary || preview || pairing === 'shared';
  element('pair-add').hidden = pairing === 'bundled';
  element('pair-add').title = 'Choose a player-safe copy of this location with the same crop (' +
    board.width + ' × ' + board.height + ' pixels). It stays in this browser.';
  element('pair-add').textContent = pairing === 'local' ? 'Change player map' : 'Add player map';
  element('pair-status').textContent = pairing === 'missing'
    ? 'No player map · Players see a blank ' + (scene.scale?.kind === 'grid' ? 'grid' : 'board') + ' and tokens.'
    : pairing === 'bundled' ? 'DM + player editions' : 'Local player map';
}

function name(id: string) {
  return party.get(id)?.textContent?.trim() || 'Enemy';
}

function tokenName(token: Token) {
  return token.party ? name(token.party) : 'Enemy ' + token.enemy;
}

function refresh() {
  const scale = scene.scale;
  if (display.paused) ping.clear();
  syncTurns(scene, preview);
  fog.sync(mode, scale);
  const planning = mode === 'route';
  const measuring = mode === 'measure' || planning;
  board.setAttribute('aria-describedby', planning ? 'battle-route-note' :
    measuring ? 'battle-line-note' : preview ? 'battle-hint' : 'battle-hint battle-lesson');
  element('measuring').hidden = !measuring;
  element('route-options').hidden = !planning;
  element('line-note').hidden = mode !== 'measure';
  element('route').setAttribute('aria-pressed', String(planning));
  element('line').setAttribute('aria-pressed', String(!planning));
  element('plan').hidden = !scale;
  element('calibration').hidden = mode !== 'scale';
  element<HTMLButtonElement>('measure').disabled = !scale;
  element('snap-label').hidden = scale?.kind !== 'grid';
  snapping.checked = scale?.kind === 'grid' && scale.snap;
  const gridNote = scale?.kind === 'grid' ? '1 square = ' + scale.length + ' ft' : '';
  element('scale-note').textContent = gridNote || (scale?.kind === 'bar'
    ? 'Straight line · ' + scale.units : 'Set scale to measure moves');
  updatePresentation(gridNote);
  for (const button of tools) button.setAttribute('aria-pressed',
    String(button.dataset.tool === (planning ? 'measure' : mode)));
  for (const [id, button] of party) {
    const placed = scene.tokens.some(t => t.party === id);
    button.toggleAttribute('data-placed', placed);
    button.title = (placed ? 'Move ' : 'Place ') + name(id) + ' on the map';
    button.setAttribute('aria-pressed', String(placing === id));
  }
  element('enemy').setAttribute('aria-pressed', String(placing === 'enemy'));
  element('repeat').hidden = placing !== 'enemy';
  if (planning) route.syncHistory();
  else {
    element<HTMLButtonElement>('undo').disabled = !undo.length;
    element<HTMLButtonElement>('redo').disabled = !redo.length;
  }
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
  element('hint').hidden = !!selected || measuring;
  if (selected) {
    const label = tokenName(selected);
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
    element('copy-enemy').hidden = !selected.enemy;
  }
  const enemy = copy ? (copy.hidden || ambush.checked ? 'a hidden copy of ' : 'a copy of ') + 'Enemy ' + copy.enemy :
    ambush.checked ? 'a hidden enemy' : 'an enemy';
  const placement = placing && scene.tokens.some(t => t.party === placing) ? 'move ' : 'place ';
  const hint = placing === 'enemy' ? 'Tap to place ' + enemy + '. ' + (keepPlacing.checked ? 'Choose Done when finished.' : 'Shift-click to repeat.') :
    placing ? 'Tap the map to ' + placement + name(placing) + '. Esc cancels.' :
    mode === 'ping' ? (display.paused ? 'The TV is paused. Pings are off.' :
      'Click a revealed spot to ping it for 3 seconds. Shaded areas are outside the TV frame. Esc returns to Move.') :
    mode === 'move' ? 'Select a token to resize it. Scroll to zoom. Hold Space and drag to pan. ' +
      (framing.value === 'follow' ? 'The TV follows your view.' : framing.value === 'party'
        ? 'The TV follows visible heroes.' : framing.value === 'hold'
        ? 'TV framing is locked.' : 'The TV fits revealed areas.') :
    measuring ? '' :
    mode === 'scale' ? 'Release to save the scale for this file. Escape cancels.' :
      'Release to ' + mode + '. Shift to ' + (mode === 'reveal' ? 'cover' : 'reveal') + '. Esc cancels.';
  element('hint').textContent = preview ? (gridNote || 'Player preview') + ' · Use Back to DM to edit.' :
    mode === 'move' && !hasReveals ? 'The party sees fog. Choose Reveal, then click or drag on the map.' : hint;
  guide?.update(scene, preview, mode);
  render();
}

function remember(checkpoint = false) {
  ping.clear();
  // Paint runs are immutable. Share them across undo snapshots while copying
  // the mutable token positions, scale and the list itself.
  undo.push({ checkpoint, scene: { ...structuredClone({ ...scene, fog: [] }), fog: scene.fog.slice() } });
  if (undo.length > 50) undo.shift();
  redo.length = 0;
}

function save() {
  try {
    if (saveKey) {
      localStorage.setItem(saveKey, JSON.stringify(scene));
      element('save').removeAttribute('data-error');
      element('save').textContent = 'Saved in this browser';
    }
  } catch {
    element('save').setAttribute('data-error', '');
    element('save').textContent = 'Autosave failed. Download a backup in Checkpoints before leaving.';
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
    display.pause();
    void reloadLibrary();
  }
  refresh();
}

let loading = 0;
type MapOptions = { guided?: boolean; official?: boolean; local?: boolean; player?: File; resume?: boolean };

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
  let loadWarning = '';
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
      if (saved) restored = readScene(JSON.parse(saved), { key, width: next.width, height: next.height });
    } catch {
      loadWarning = 'Could not read the autosave. Check for a checkpoint before editing.';
    }
  }
  // An image can finish decoding while the previous map's order is open.
  element<HTMLDialogElement>('order').close();
  closeCheckpoints();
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
  display.changeMap();
  saveKey = key;
  if (key && (options.official || options.local)) rememberLastMap(key, !!options.official);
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
  element('save').toggleAttribute('data-error', !!loadWarning);
  element('save').textContent = practice ? 'Practice only · Changes are temporary' : loadWarning ? loadWarning :
    !key ? 'Browser storage unavailable. Changes will be lost when you leave.' :
    restored ? 'Restored from this browser' : 'New map · Fully covered';
  undo.length = redo.length = 0;
  // Only the explicit resume action restores a private DM viewpoint.
  // Opening a map normally starts at Fit. The TV starts on Auto-fit either way.
  viewKey = key && (options.official || options.local) ? 'battle-map:view:' + key : undefined;
  let view: unknown;
  try {
    if (viewKey && options.resume) view = JSON.parse(localStorage.getItem(viewKey) ?? 'null');
  } catch { /* No stored camera. */ }
  Object.assign(camera, boundedCamera(view, board.width, board.height));
  saveView();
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
    display.pause();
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

function enemyTemplate(source: Token) {
  return { ...source, hidden: !visible(source, scene.fog) };
}

function choose(tool: string, id?: string, source?: Token) {
  if (drag) cancelDrag();
  ping.clear();
  route.reset();
  copy = tool === 'place' && source ? enemyTemplate(source) : undefined;
  keepPlacing.checked = false;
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
  if (tool === 'route') route.start(source);
  refresh();
}

element('line').onclick = () => choose('measure');
element('route').onclick = () => { if (mode !== 'route') choose('route'); };
element('plan').onclick = () => choose('route', undefined, selected);
element('route-apply').onclick = () => {
  const move = route.move;
  if (mode !== 'route' || drag || !move || !scene.tokens.includes(move.token)) return;
  remember();
  Object.assign(move.token, move.end);
  route.reset();
  mode = 'move';
  selected = move.token;
  save();
};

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
  if (mode === 'route') choose('move');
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
element('copy-enemy').onclick = () => {
  if (selected?.enemy) choose('place', 'enemy', selected);
};
keepPlacing.onchange = refresh;
element('done').onclick = () => choose('move');
ambush.onchange = refresh;
element('visibility').onclick = () => {
  if (!selected) return;
  remember();
  selected.hidden = !selected.hidden;
  save();
};
element('remove').onclick = () => {
  if (!selected) return;
  remember();
  scene.turns = removeTurn(scene.turns, selected);
  scene.tokens = scene.tokens.filter(t => t !== selected);
  selected = undefined;
  save();
};
element('checkpoints').onclick = () => {
  if (!saveKey || preview || guide || drag || element('workspace').hidden) return;
  const map = { key: saveKey, width: board.width, height: board.height };
  openCheckpoints(map, mapTitle, scene, saved => {
    display.freeze();
    remember(true);
    scene = saved;
    repaint();
    choose('move');
    save();
  });
};

function restore(from: Edit[], to: Edit[]) {
  if (drag) return;
  if (mode === 'route') return from === undo ? route.back() : route.redo();
  if (!from.length) return;
  ping.clear();
  fog.clear();
  const edit = from.pop()!;
  // Crossing a restore boundary can expose an entirely different encounter.
  if (edit.checkpoint) display.freeze();
  to.push({ scene, checkpoint: edit.checkpoint });
  scene = edit.scene;
  selected = undefined;
  line = undefined;
  if (copy) {
    const source = scene.tokens.find(token => token.enemy === copy?.enemy);
    copy = source && enemyTemplate(source);
    if (!copy) {
      placing = undefined;
      keepPlacing.checked = false;
      mode = 'move';
    }
  }
  if (mode === 'measure' && !scene.scale) mode = 'move';
  repaint();
  save();
}
element('undo').onclick = () => restore(undo, redo);
element('redo').onclick = () => restore(redo, undo);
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
function saveView() {
  if (!viewKey) return;
  try { localStorage.setItem(viewKey, JSON.stringify(camera)); }
  catch { /* A camera is optional. Don't overwrite the map save status. */ }
}

function zoom(factor: number, anchor = {
  x: camera.x + board.width / (2 * camera.zoom),
  y: camera.y + board.height / (2 * camera.zoom),
}) {
  if (drag || preview) return;
  fog.clear();
  Object.assign(camera, anchoredZoom(camera, factor, anchor, board.width, board.height));
  saveView();
  refresh();
}
element('room').onclick = () => {
  const room = scene.lastReveal ?? scene.fog.findLast(area => area.reveal);
  if (!room) return;
  Object.assign(camera, fittedCamera(room, board.width, board.height));
  saveView();
  choose('move');
};
element('in').onclick = () => zoom(1.5);
element('out').onclick = () => zoom(1 / 1.5);
element('fit').onclick = () => zoom(0);

function point(event: MouseEvent): Point {
  const rect = board.getBoundingClientRect();
  return {
    x: camera.x + clamp((event.clientX - rect.left) / rect.width, 1) * board.width / camera.zoom,
    y: camera.y + clamp((event.clientY - rect.top) / rect.height, 1) * board.height / camera.zoom,
  };
}

board.addEventListener('wheel', event => {
  if (preview || drag || event.ctrlKey || event.metaKey || !event.deltaY) return;
  if (camera.zoom === 1 && event.deltaY > 0) return;
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 32);
  zoom(Math.exp(-Math.max(-120, Math.min(120, delta)) / 300), point(event));
}, { passive: false });

let space = false;
function panMode(active: boolean) {
  space = active;
  board.toggleAttribute('data-pan', active || !!drag?.pan);
  if (active && !drag) {
    if (mode === 'route') route.preview();
    else fog.clear();
  }
}

let drag: { id: number; start: Point; origin?: Point; privateToken?: boolean; pan?: typeof camera } | undefined;
function editingFog() {
  return mode === 'reveal' || mode === 'cover';
}
function destination(point: Point, token?: Token) {
  return tokenDestination(point, token, scene, board.width, board.height);
}
board.onpointerdown = event => {
  if (preview || (event.button !== 0 && event.button !== 1) || drag) return;
  const start = point(event);
  board.setPointerCapture(event.pointerId);
  if (space || event.button === 1) {
    event.preventDefault();
    board.focus({ preventScroll: true });
    fog.clear();
    drag = { id: event.pointerId, start, pan: { ...camera } };
    board.setAttribute('data-pan', '');
    return;
  }
  line = undefined;
  if (editingFog()) fog.start(start, (mode === 'reveal') !== event.shiftKey);
  if (mode === 'move') {
    selected = labelAt(nameplates, start) ?? hitToken(start, scene);
    if (!selected) {
      drag = { id: event.pointerId, start, pan: { ...camera } };
      return;
    }
  }
  drag = { id: event.pointerId, start, origin: selected && { ...selected },
    privateToken: selected && !visible(selected, scene.fog) };
};

function updateDrag(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return;
  const end = point(event);
  const { start, origin } = drag;
  if (drag.pan) {
    Object.assign(camera, boundedCamera({
      x: camera.x + start.x - end.x, y: camera.y + start.y - end.y, zoom: camera.zoom,
    }, board.width, board.height));
  } else if (mode === 'scale' || mode === 'measure') {
    line = { start, end };
  } else if (selected && origin) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const target = dx || dy ? destination({ x: origin.x + dx, y: origin.y + dy }, selected) : origin;
    Object.assign(selected, target);
    if (scene.scale && (dx || dy)) line = { start: origin, end: target };
  }
  render();
}
board.onpointermove = event => {
  if (mode === 'route' && !drag?.pan && !space && (!drag || drag.id === event.pointerId)) {
    route.preview(point(event));
  } else if (editingFog() && !drag?.pan && (!drag || drag.id === event.pointerId) && (!space || drag)) {
    fog.preview(point(event), (mode === 'reveal') !== event.shiftKey);
  } else updateDrag(event);
};
board.onpointerleave = () => {
  if (!drag && editingFog()) fog.clear();
  if (mode === 'route') route.preview();
};
board.onpointerup = event => {
  if (!drag || drag.id !== event.pointerId) return;
  if (!editingFog() || drag.pan) updateDrag(event);
  const { origin, pan } = drag;
  drag = undefined;
  if (pan) {
    panMode(space);
    saveView();
    refresh();
    return;
  }
  if (mode === 'ping') {
    if (!display.paused) element('hint').textContent = ping.show(point(event), scene.fog, playerCamera());
    return;
  }
  if (mode === 'route') {
    const target = point(event);
    route.add(target, labelAt(nameplates, target) ?? hitToken(target, scene));
    return;
  }
  if (mode === 'scale' && line) {
    const referenceLine = line;
    line = undefined;
    render();
    calibrate(referenceLine);
    return;
  } else if (placing) {
    remember();
    selected = scene.tokens.find(t => t.party === placing);
    const target = destination(point(event), copy ?? selected);
    if (!selected) {
      selected = placing === 'enemy'
        ? { ...target, enemy: scene.nextEnemy++, hidden: !!copy?.hidden || ambush.checked,
            squares: copy?.squares, size: copy?.size }
        : { ...target, party: placing, hidden: false };
      scene.tokens.push(selected);
    } else Object.assign(selected, target);
    if (placing === 'enemy' && (event.shiftKey || keepPlacing.checked)) {
      selected = undefined;
      save();
      return;
    }
    copy = undefined;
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
  if (mode === 'route') route.preview();
  if (selected && drag?.origin) Object.assign(selected, drag.origin);
  if (drag?.pan) Object.assign(camera, drag.pan);
  drag = undefined;
  panMode(false);
  fog.clear();
  refresh();
}
board.onlostpointercapture = board.onpointercancel = event => { if (drag?.id === event.pointerId) cancelDrag(); };
const shortcuts = element<HTMLDialogElement>('keys');
element('shortcuts').onclick = () => shortcuts.showModal();
document.addEventListener('keyup', event => {
  if (event.code === 'Space') panMode(false);
});
window.addEventListener('blur', () => {
  if (drag) cancelDrag();
  else panMode(false);
});
document.addEventListener('keydown', event => {
  if (!image || element('workspace').hidden || document.querySelector('dialog[open]') ||
      event.defaultPrevented || event.isComposing) return;
  if (event.key === 'Escape' && preview) return togglePreview();
  if (event.key === 'Escape') {
    if (drag?.pan) return cancelDrag();
    cancelDrag();
    return choose('move');
  }
  if (preview || drag || event.altKey) return;
  const target = event.target;
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if ((key !== 'z' && key !== 'y') || (target instanceof HTMLInputElement && target.type === 'number')) return;
    event.preventDefault();
    return element(key === 'y' || event.shiftKey ? 'redo' : 'undo').click();
  }
  // Track Space even if pressed before entering the map or just after using
  // the brush slider. Losing the modifier could turn a pan into a reveal.
  if (event.code === 'Space') {
    if (board.matches(':hover') || target === document.body || target === board) event.preventDefault();
    if (!event.repeat) panMode(true);
    return;
  }
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) return;
  if (event.repeat) return;
  if (key === '?') shortcuts.showModal();
  else if (key === 'm') choose('move');
  else if (key === 'r') choose('reveal');
  else if (key === 'c') choose('cover');
  else if (key === 'p') choose('ping');
  else if (key === 'i') element('initiative').click();
  else if (key === 's' && saveKey) element('checkpoints').click();
  else if (key === 'd' && scene.scale) choose('measure');
  else if (key === 'g' && scene.scale && mode !== 'route') choose('route', undefined, selected);
  else if (key === 'backspace' && mode === 'route') {
    event.preventDefault();
    route.back();
  } else if (key === 'f') zoom(0);
});

setupTutorialLink();
if (new URLSearchParams(location.search).get('tutorial') === '1') startTutorial();
else void reloadLibrary();
