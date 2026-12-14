import { decodeMap, displayName, mapKey, readMap, savePlayerMap } from './battle-library';
import { loadSheet, rememberLastMap, setupPicker, sheetKey } from './battle-picker';
import { BattleGuide, clearHighlights, setupTutorialLink } from './battle-guide';
import { demonstrate } from './battle-demonstration';
import { practiceBoard } from './battle-practice';
import { BattleDisplay } from './battle-display';
import { closeCheckpoints, openCheckpoints } from './battle-checkpoint-dialog';
import { readScene } from './battle-backup';
import { BattlePing } from './battle-ping';
import { RoutePlan } from './battle-route';
import { syncFocus } from './battle-focus';
import { groupOffset, translateGroup } from './battle-group';
import { SpellTemplates } from './battle-spells';
import { openVitals, closeVitals } from './battle-vitals';
import { privateStats } from './battle-vitals-data';
import { setupInitiative } from './battle-initiative';
import { removeTurn, tokenId } from './battle-turns';
import { distance, drawBoard, paintRooms, visible,
  type Line, type Point, type Scene, type Token } from './battle-scene';
import { hitToken, resizeToken, tokenDestination, tokenDiameter } from './battle-token-size';
import { labelAt, type Nameplate, type PartyIcon } from './battle-token-labels';
import { anchoredZoom, boundedCamera, compactFog, fittedCamera, partyCamera, revealedBounds } from './battle-camera';
import { extent, FogControls } from './battle-fog-controls';
import { exteriorFor, paintPlayerRooms, type Exterior } from './battle-exterior';
import { closeOutside, previewOutside } from './battle-outside-dialog';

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
const fog = new FogControls(camera, () => guide?.update(scene, preview, mode, placing, !!demo));
const showRoofs = element<HTMLInputElement>('show-roofs');
let exterior: Exterior | undefined;
const framing = element<HTMLSelectElement>('camera');
let heldCamera = { ...camera };
let heldForLookup = false;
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
let playerSheet: string | undefined;
let scene: Scene;
let saveKey: string | undefined;
let mode = 'move';
let placing: string | undefined;
let copy: Token | undefined;
let selected: Token | undefined;
const group = new Set<Token>();
let line: Line | undefined;
let preview = false;
let mapTitle = '';
let practice = false;
let guide: BattleGuide | undefined;
let demo: AbortController | undefined;
let example: Edit | undefined;

const ping = new BattlePing(board, () => render());
const route = new RoutePlan(camera, () => scene, tokenName);
const spells = new SpellTemplates(camera, () => scene, tokenName);
const display = new BattleDisplay(board, refresh, () => render(), () => ping.clear());
const syncTurns = setupInitiative(partyIcons, () => scene, turns => {
  if (drag) cancelDrag();
  const newTurn = turns?.current !== scene.turns?.current || turns?.round !== scene.turns?.round;
  // Starting combat with the already selected token keeps its quick actions.
  const startingSelected = !scene.turns && mode === 'move' && selected && tokenId(selected) === turns?.current;
  remember();
  scene.turns = turns;
  if (newTurn && !startingSelected) choose('move');
  save();
}, locateToken);

function repaint() {
  const bounds = revealedBounds(scene.fog, board.width, board.height);
  hasReveals = !!bounds;
  autoCamera = fittedCamera(bounds, board.width, board.height);
  paintPlayerRooms(playerRooms, playerImage, scene, exterior);
  if (playerImage !== image) paintRooms(dmRooms, image, scene.fog);
}

function playerCamera() {
  if (framing.value === 'follow') return camera;
  if (framing.value === 'party') return partyFrame;
  return framing.value === 'hold' ? heldCamera : autoCamera;
}

framing.onchange = () => {
  heldForLookup = false;
  refresh();
};
element('frame').onclick = () => {
  heldForLookup = false;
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
    const moving = drag?.group?.targets;
    const dm = moving?.size ? { ...current, tokens: current.tokens.map(t => moving.get(t) ?? t) } : current;
    const active = turns && dm.tokens.find(token => tokenId(token) === turns.current);
    nameplates = drawBoard(board, playerImage === image ? playerRooms : dmRooms, dm, camera, partyIcons,
      { image, selected: focus, group: moving?.size ? new Set(moving.values()) : group, active, line });
    if (mode === 'ping' && !display.paused) ping.drawFrame(camera, playerCamera());
    guide?.draw(board, camera);
  }
  ping.draw(board, preview ? playerCamera() : camera);
  const ruler = !preview && line && mode !== 'scale' && scene.scale ? distance(line, scene.scale) : '';
  const warning = drag?.group?.targets.size ? 'Release to move group · Esc cancels' :
    drag?.privateToken && focus && visible(focus, current.fog)
    ? 'Drop to reveal token · Esc to cancel' : '';
  if (mode === 'route' && !preview) route.draw();
  else if (mode === 'spell' && !preview) spells.draw();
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
  let hidden = 0, fogged = 0;
  if (!inLibrary && !preview) {
    for (const token of scene.tokens) {
      if (token.hidden) hidden++;
      else if (!visible(token, scene.fog)) fogged++;
    }
  }
  element('concealed').hidden = !hidden && !fogged;
  element('hidden').hidden = !hidden;
  element('fogged').hidden = !fogged;
  element('hidden').querySelector('span')!.textContent = hidden + ' hidden';
  element('fogged').querySelector('span')!.textContent = fogged + ' in fog';
  syncFocus(inLibrary, preview, !!guide);
  element('role').textContent = guide ? 'DM tutorial · Practice only' : preview ? 'Player preview' : 'Dungeon master';
  element('title').textContent = inLibrary ? 'Battle map' : preview ? 'Party view' : mapTitle;
  board.setAttribute('aria-label', preview ? 'Player map' : 'Dungeon master map');
  element('preview').textContent = preview ? 'Back to DM' : 'Player preview';
  element('library').hidden = preview && !guide;
  element('library').textContent = guide ? 'Exit tutorial' : 'Map library';
  element('storage').hidden = inLibrary || preview || !!guide;
  element('checkpoints').hidden = !saveKey || inLibrary || preview || !!guide;
  display.sync(gridNote, message, inLibrary, preview);
  if (heldForLookup && !inLibrary && !preview) {
    element('live').append(' · TV held for lookup. Choose Follow DM to relink.');
  }
  element('pair').hidden = inLibrary || preview || pairing === 'shared';
  element('pair-add').hidden = !!playerSheet || pairing === 'bundled';
  element('pair-retry').hidden = !playerSheet || pairing !== 'missing';
  element('pair-add').title = 'Choose a player-safe copy of this location with the same crop (' +
    board.width + ' × ' + board.height + ' pixels). It stays in this browser.';
  element('pair-add').textContent = pairing === 'local' ? 'Change player map' : 'Add player map';
  element('pair-status').textContent = pairing === 'missing'
    ? (playerSheet ? 'Player map unavailable' : 'No player map') + ' · Players see a blank ' +
      (scene.scale?.kind === 'grid' ? 'grid' : 'board') + ' and tokens.'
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
  element('outside').hidden = !exterior || mode !== 'reveal';
  element('roofs').hidden = !exterior?.roofs || scene.roof === undefined || !hasReveals;
  showRoofs.checked = !!scene.roof;
  const planning = mode === 'route';
  const casting = mode === 'spell';
  const grouping = mode === 'group';
  const measuring = mode === 'measure' || planning || casting;
  board.setAttribute('aria-describedby', casting ? 'battle-spell-note' : grouping ? 'battle-group-tools' : planning ? 'battle-route-note' :
    measuring ? 'battle-line-note' : preview ? 'battle-hint' : 'battle-hint battle-lesson');
  element('measuring').hidden = !measuring;
  element('route-options').hidden = !planning;
  element('spell-options').hidden = !casting;
  const spell = element<HTMLButtonElement>('spell');
  spell.disabled = !scale || (scale.kind === 'bar' && scale.units !== 'ft');
  spell.title = spell.disabled ? 'Set a grid or a scale in feet to use spells.' : 'Check a spell area in feet (A)';
  spell.setAttribute('aria-pressed', String(casting));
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
    String(button.dataset.tool === (measuring ? 'measure' : grouping ? 'move' : mode)));
  for (const [id, button] of party) {
    const placed = scene.tokens.some(t => t.party === id);
    button.toggleAttribute('data-placed', placed);
    button.title = (placed ? 'Move ' : 'Place ') + name(id) + ' on the map';
    button.setAttribute('aria-pressed', String(placing === id));
  }
  element('enemy').setAttribute('aria-pressed', String(placing === 'enemy'));
  element('repeat').hidden = placing !== 'enemy';
  if (planning) route.syncHistory();
  else if (casting) spells.syncHistory();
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
  board.toggleAttribute('data-target', mode !== 'move' && !grouping);
  element('selection').hidden = !selected;
  element('hint').hidden = !!selected || measuring || grouping;
  element('group-tools').hidden = !grouping;
  if (grouping) {
    element('group-count').textContent = group.size + ' selected';
    element<HTMLButtonElement>('group-party').disabled = !scene.tokens.some(t => t.party && !group.has(t));
  }
  if (selected) {
    const label = tokenName(selected);
    const vitals = element('vitals');
    const { hp, conditions } = selected;
    const stats = privateStats(selected);
    vitals.toggleAttribute('data-marked', !!stats);
    vitals.textContent = hp ? hp.current + '/' + hp.max + ' HP' : 'HP & conditions';
    if (conditions?.length) vitals.textContent += ' · ' + conditions.length;
    vitals.title = stats || 'Track hit points and conditions privately';
    vitals.setAttribute('aria-label', 'HP & conditions' + (stats ? ' · ' + stats : ''));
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
    element('visibility').title = selected.hidden
      ? (visible({ ...selected, hidden: false }, scene.fog) ? 'Show this token to the party.' :
        'This token will stay in fog until you also reveal its square.')
      : 'Keep this token hidden even when its square is revealed.';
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
  element('hint-text').textContent = preview ? (gridNote || 'Player preview') + ' · Use Back to DM to edit.' :
    mode === 'move' && !hasReveals ? (exterior
      ? 'Choose Reveal → Reveal outside to preview the grounds, or reveal one room at a time.'
      : 'The party sees fog. Choose Reveal, then click or drag on the map.') : hint;
  guide?.update(scene, preview, mode, placing, !!demo);
  element('try').hidden = !guide?.done || !example || undo.at(-1) !== example || !!demo;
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
type MapOptions = { guided?: boolean; official?: boolean; local?: boolean; player?: File; playerSheet?: string; resume?: boolean };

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

function matchedExterior(dmKey?: string, playerKey?: string) {
  if (pairing !== 'bundled' || !dmKey || !playerSheet || playerKey !== sheetKey(playerSheet)) return;
  // Corrected PNGs are fingerprinted at build time. Match them to the
  // reviewed scan without ever loading that uncorrected original.
  const original = Object.keys(replacements).find(hash => replacements[hash] === playerSheet);
  return exteriorFor(dmKey.slice('battle-map:v1:'.length), original ?? playerSheet.split('.')[0], image.width, image.height);
}

async function openMap(source: File | 'practice', title?: string, options: MapOptions = {}) {
  stopDemo();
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
      const candidate = options.player ?? (!options.playerSheet && key && await readMap('player:' + key));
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
      const oldKey = options.playerSheet ? playerKey ?? sheetKey(options.playerSheet) : undefined;
      const saved = localStorage.getItem(key) ?? (oldKey && localStorage.getItem(oldKey));
      if (saved) restored = readScene(JSON.parse(saved), { key, width: next.width, height: next.height });
    } catch {
      loadWarning = 'Could not read the autosave. Check for a checkpoint before editing.';
    }
  }
  // An image can finish decoding while the previous map's order is open.
  element<HTMLDialogElement>('order').close();
  closeOutside();
  closeCheckpoints();
  closeVitals();
  drag = undefined;
  preview = false;
  practice = source === 'practice';
  guide = options.guided ? new BattleGuide() : undefined;
  example = undefined;
  mapTitle = title || (source instanceof File ? displayName(source.name) : 'Practice board');
  if (playerImage !== image) playerImage?.close();
  image?.close();
  image = next;
  pairing = nextPairing;
  playerSheet = options.playerSheet;
  playerImage = referenceOnly || practice ? companion : image;
  exterior = matchedExterior(key, playerKey);
  board.width = playerRooms.width = image.width;
  board.height = playerRooms.height = image.height;
  dmRooms.width = playerImage !== image ? image.width : 1;
  dmRooms.height = playerImage !== image ? image.height : 1;
  display.changeMap();
  saveKey = key;
  if (key && (options.official || options.local)) rememberLastMap(key, !!options.official);
  scene = restored ?? freshScene();
  framing.value = 'auto';
  heldForLookup = false;
  fog.reset(board, scene.scale);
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
playerFile.onchange = () => {
  const source = playerFile.files?.[0];
  playerFile.value = '';
  if (source && !playerSheet && (pairing === 'missing' || pairing === 'local')) void attachPlayer(source);
};
element('pair-retry').onclick = () => {
  if (playerSheet && pairing === 'missing') void attachPlayer(playerSheet);
};
async function attachPlayer(fileOrSheet: File | string) {
  const current = image;
  const key = saveKey;
  const bundled = typeof fileOrSheet === 'string';
  const button = element<HTMLButtonElement>(bundled ? 'pair-retry' : 'pair-add');
  button.disabled = true;
  if (bundled) button.textContent = 'Retrying…';
  element('alert').textContent = '';
  try {
    const source = typeof fileOrSheet === 'string' ? await loadSheet(fileOrSheet) : fileOrSheet;
    const match = await matchPlayer(source, current, key);
    if (current !== image) { match.player.close(); return; }
    // Make the change privately. Only a deliberate End blackout can put
    // newly attached artwork on an already connected TV.
    display.pause();
    playerImage?.close();
    playerImage = match.player;
    pairing = bundled ? 'bundled' : 'local';
    exterior = matchedExterior(key, match.key);
    repaint();
    refresh();
    if (key && !bundled) {
      try { await savePlayerMap(key, source); }
      catch {
        if (current === image) element('alert').textContent =
          'Player map active for this session only. This browser could not save the image.';
      }
    }
  } catch (error) {
    if (current === image) element('alert').textContent = bundled ?
      'Player map still unavailable. The blank board is safe to use. Retry when connected.' :
      error instanceof Error && error.message || 'Could not open the player image.';
  } finally {
    button.disabled = false;
    if (bundled) button.textContent = 'Retry player map';
  }
}

const reloadLibrary = setupPicker(openMap);
function exitTutorial() {
  ++loading;
  stopDemo();
  example = undefined;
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
  stopDemo();
  ambush.checked = false;
  void openMap('practice', 'Practice board', { guided: true });
}
element('restart').onclick = startTutorial;
element('try').onclick = () => {
  if (!guide || !example || undo.at(-1) !== example || drag) return;
  example = undefined;
  preview = ambush.checked = false;
  choose('move');
  restore(undo, redo);
  element('guide-action').focus({ preventScroll: true });
};

function stopDemo() {
  demo?.abort();
}

async function showExample(lesson: BattleGuide) {
  const controller = new AbortController();
  const { signal } = controller;
  demo = controller;
  example = undefined;
  const wasHidden = ambush.checked;
  preview = false;
  Object.assign(camera, { x: 0, y: 0, zoom: 1 });
  choose('move');
  const listen = { signal, capture: true };
  // Take over any time. Never let a delayed demonstration edit another
  // lesson, change a live encounter or paint private gestures on the TV.
  window.addEventListener('pointerdown', event => {
    if (!element('guide-action').contains(event.target as Node)) stopDemo();
  }, listen);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      stopDemo();
    } else if (event.key !== 'Enter' && event.key !== ' ') stopDemo();
  }, listen);
  window.addEventListener('wheel', stopDemo, listen);
  window.addEventListener('icespire:motion', stopDemo, listen);
  document.addEventListener('visibilitychange', stopDemo, listen);
  signal.addEventListener('abort', () => {
    demo = undefined;
    ambush.checked = wasHidden;
    choose('move');
  }, { once: true });

  let started = false;
  const cues = lesson.cues(scene, (start, point) => {
    if (!started) fog.start(start, true);
    started = true;
    fog.preview(point, true);
  }, (hero, point) => {
    const moving = { ...hero, ...point };
    const tokens = scene.tokens.map(t => t === hero ? moving : t);
    const line = { start: hero, end: moving };
    if (scene.scale) element('distance').textContent = distance(line, scene.scale);
    drawBoard(board, dmRooms, { ...scene, tokens }, camera, partyIcons,
      { image, selected: moving, line });
    lesson.draw(board, camera);
  });
  try {
    await demonstrate(cues, board, signal);
    if (signal.aborted || guide !== lesson) return;
    if (!lesson.last) {
      remember();
      example = undo.at(-1);
      lesson.commit(scene, [...party.keys()][0]);
      repaint();
    }
    element('guide').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    controller.abort();
  }
}

element('guide-action').onclick = () => {
  if (!guide || drag) return;
  if (demo) return stopDemo();
  if (!guide.done) return void showExample(guide);
  if (guide.last) {
    exitTutorial();
    element('official').click();
    return;
  }
  preview = ambush.checked = false;
  example = undefined;
  guide.next(scene);
  // Each lesson's target must be in frame, even after practicing the zoom controls.
  Object.assign(camera, { x: 0, y: 0, zoom: 1 });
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
  spells.reset();
  group.clear();
  if (tool === 'group' && source) group.add(source);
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
  if (tool === 'spell') spells.start();
  refresh();
}

element('line').onclick = () => choose('measure');
element('spell').onclick = () => { if (mode !== 'spell') choose('spell'); };
element('group').onclick = () => choose('group', undefined, selected);
element('group-party').onclick = () => {
  for (const token of scene.tokens) if (token.party) group.add(token);
  refresh();
};
element('group-done').onclick = () => choose('move');
element('vitals').onclick = () => {
  if (!selected || drag || preview) return;
  const token = selected;
  openVitals(token, tokenName(token), changes => {
    if (!scene.tokens.includes(token)) return;
    remember();
    Object.assign(token, changes);
    save();
  });
};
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
element('outside').onclick = () => {
  if (drag || preview || !exterior || !playerImage || mode !== 'reveal') return;
  fog.clear();
  previewOutside(exterior, playerImage, scene, partyIcons, draft => {
    remember();
    scene = draft;
    repaint();
    save();
  });
};
showRoofs.onchange = () => {
  if (!exterior?.roofs || drag || preview) return;
  remember();
  scene.roof = showRoofs.checked;
  repaint();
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
  if (mode === 'spell') return from === undo ? spells.back() : undefined;
  if (!from.length) return;
  ping.clear();
  fog.clear();
  const edit = from.pop()!;
  // Crossing a restore boundary can expose an entirely different encounter.
  if (edit.checkpoint) display.freeze();
  to.push({ scene, checkpoint: edit.checkpoint });
  scene = edit.scene;
  if (mode === 'group') {
    group.clear();
    mode = 'move';
  }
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

function locateToken(token: Token) {
  if (!scene.tokens.includes(token) || preview) return;
  if (drag) cancelDrag();
  // Privately finding a hidden combatant must not take the TV there too.
  if (framing.value === 'follow') {
    heldCamera = { ...camera };
    framing.value = 'hold';
    heldForLookup = true;
  }
  const padding = Math.max(tokenDiameter(token, scene) * 3,
    (scene.scale?.kind === 'grid' ? scene.scale.pixels : scene.size) * 10);
  const view = fittedCamera({ x: token.x - padding / 2, y: token.y - padding / 2,
    width: padding, height: padding }, board.width, board.height);
  Object.assign(camera, view);
  saveView();
  choose('move');
  selected = token;
  refresh();
  board.focus({ preventScroll: true });
  board.scrollIntoView({ block: 'nearest' });
}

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
    else if (mode === 'spell') spells.preview();
    else fog.clear();
  }
}

type GroupGesture = { token: Token; moved: boolean; targets: Map<Token, Token> };
let drag: { id: number; start: Point; origin?: Point; privateToken?: boolean;
  pan?: typeof camera; group?: GroupGesture } | undefined;
function editingFog() {
  return mode === 'reveal' || mode === 'cover';
}
function destination(point: Point, token?: Token) {
  return tokenDestination(point, token, scene, board.width, board.height);
}
// A tap is handled on pointerup. Expanding the selected token's controls
// can put Hide or Remove under the finger before a synthetic click fires.
board.addEventListener('touchend', event => event.preventDefault(), { passive: false });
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
  if (mode === 'move' || mode === 'group') {
    const token = labelAt(nameplates, start) ?? hitToken(start, scene);
    if (!token) {
      selected = undefined;
      drag = { id: event.pointerId, start, pan: { ...camera } };
      return;
    }
    if (mode === 'move' && event.shiftKey) {
      const first = selected;
      choose('group', undefined, first === token ? undefined : first);
    }
    if (mode === 'group') {
      // Entering Group can wrap the contextual toolbar on narrow screens.
      drag = { id: event.pointerId, start: point(event), group: { token, moved: false, targets: new Map() } };
      return;
    }
    selected = token;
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
  } else if (drag.group) {
    const gesture = drag.group;
    const delta = { x: end.x - start.x, y: end.y - start.y };
    const screenDistance = Math.hypot(delta.x, delta.y) * camera.zoom * board.clientWidth / board.width;
    if (!gesture.moved && screenDistance < 4) return;
    gesture.moved = true;
    if (!group.has(gesture.token)) return;
    const offset = groupOffset(group, delta, scene, board.width, board.height);
    gesture.targets = translateGroup(group, offset, scene);
    const target = gesture.targets.get(gesture.token);
    line = target ? { start: gesture.token, end: target } : undefined;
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
  if (demo) return;
  if ((mode === 'route' || mode === 'spell') && !drag?.pan && !space && (!drag || drag.id === event.pointerId)) {
    (mode === 'route' ? route : spells).preview(point(event));
  } else if (editingFog() && !drag?.pan && (!drag || drag.id === event.pointerId) && (!space || drag)) {
    fog.preview(point(event), (mode === 'reveal') !== event.shiftKey);
  } else updateDrag(event);
};
board.onpointerleave = () => {
  if (demo) return;
  if (!drag && editingFog()) fog.clear();
  if (mode === 'route') route.preview();
  if (mode === 'spell') spells.preview();
};
board.onpointerup = event => {
  if (!drag || drag.id !== event.pointerId) return;
  if (!editingFog() || drag.pan) updateDrag(event);
  const { origin, pan, group: gesture } = drag;
  drag = undefined;
  if (pan) {
    panMode(space);
    saveView();
    refresh();
    return;
  }
  if (gesture) {
    line = undefined;
    if (gesture.targets.size) {
      remember();
      for (const [member, target] of gesture.targets) Object.assign(member, target);
      save();
    } else {
      if (!gesture.moved && !group.delete(gesture.token)) group.add(gesture.token);
      refresh();
    }
    return;
  }
  if (mode === 'spell') {
    spells.add(point(event));
    return;
  }
  if (mode === 'ping') {
    if (!display.paused) element('hint-text').textContent = ping.show(point(event), scene.fog, playerCamera());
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
  if (mode === 'spell') spells.preview();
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
  if (event.key === 'Shift' && editingFog()) fog.updateHover(mode === 'reveal');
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
  if (event.key === 'Shift' && editingFog()) fog.updateHover(mode === 'cover');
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
  else if (key === 'x') element('focus').click();
  else if (key === 'a' && mode !== 'spell') element('spell').click();
  else if (key === 'd' && scene.scale) choose('measure');
  else if (key === 'g' && scene.scale && mode !== 'route') choose('route', undefined, selected);
  else if (key === 'backspace' && (mode === 'route' || mode === 'spell')) {
    event.preventDefault();
    (mode === 'route' ? route : spells).back();
  } else if (key === 'f') zoom(0);
});

setupTutorialLink();
if (new URLSearchParams(location.search).get('tutorial') === '1') startTutorial();
else void reloadLibrary();
