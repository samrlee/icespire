import { decodeMap, displayName, mapKey } from './battle-library';
import { setupPicker } from './battle-picker';
import { BattleGuide, clearHighlights, setupTutorialLink } from './battle-guide';
import { practiceBoard } from './battle-practice';
import { url } from '../utils/url';
import { distance, drawBoard, paintRooms, rectangle, snap, visible,
  type Fog, type Line, type Point, type Scene, type Token } from './battle-scene';

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-' + id) as T;
const board = element<HTMLCanvasElement>('board');
const rooms = document.createElement('canvas');
const file = element<HTMLInputElement>('file');
const size = element<HTMLInputElement>('size');
const ambush = element<HTMLInputElement>('ambush');
const reference = element<HTMLSelectElement>('reference');
const squareCount = element<HTMLInputElement>('count');
const length = element<HTMLInputElement>('length');
const units = element<HTMLSelectElement>('units');
const snapping = element<HTMLInputElement>('snap');
const party = new Map<string, HTMLButtonElement>();
const portraits = new Map<string, HTMLImageElement>();
const tools = document.querySelectorAll<HTMLButtonElement>('[data-tool]');
const camera = { x: 0, y: 0, zoom: 1 };
const undo: Scene[] = [];

let image: ImageBitmap;
let scene: Scene;
let saveKey: string | undefined;
let mode = 'move';
let placing: string | undefined;
let selected: Token | undefined;
let box: Fog | undefined;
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

function playerFrame(target: HTMLCanvasElement) {
  if (!blackout) {
    drawBoard(target, rooms, scene, camera, portraits);
    return;
  }
  const ctx = target.getContext('2d', { alpha: false })!;
  ctx.fillStyle = '#080b0e';
  ctx.fillRect(0, 0, target.width, target.height);
}

function render() {
  // A private preview can be inspected before lifting the TV blackout.
  if (preview) drawBoard(board, rooms, scene, camera, portraits);
  else {
    drawBoard(board, rooms, scene, camera, portraits, { image, selected, box, line });
    guide?.draw(board, camera);
  }
  element('distance').textContent = !preview && line && mode !== 'scale' && scene.scale ? distance(line, scene.scale) : '';
  playerFrame(monitor);
  if (screen && player && !player.closed) playerFrame(screen);
}

// Open a regular tab so the DM can cast it by itself, or move it to a TV.
// A reload reconnects to this presenting window. The display gets no library,
// map source, file name, hidden tokens, ruler or fog editing controls.
window.addEventListener('message', event => {
  if (!player || event.source !== player || event.origin !== location.origin ||
      event.data !== 'icespire:display-ready') return;
  screen = player.document.querySelector('canvas')!;
  screen.width = board.width;
  screen.height = board.height;
  legend = player.document.getElementById('legend')!;
  refresh();
  screen.hidden = false;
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
  const noRooms = !scene.fog.some(r => r.reveal);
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
  element<HTMLButtonElement>('room').disabled = !scene.fog.some(area => area.reveal);
  element<HTMLButtonElement>('out').disabled = element<HTMLButtonElement>('fit').disabled = camera.zoom === 1;
  element<HTMLButtonElement>('in').disabled = camera.zoom >= 8;
  size.value = String(scene.size);
  board.toggleAttribute('data-target', mode !== 'move');
  element('selection').hidden = !selected;
  element('hint').hidden = !!selected;
  if (selected) {
    const label = selected.party ? name(selected.party) : 'Enemy ' + selected.enemy;
    element('name').textContent = label + (selected.hidden ? ' · Hidden' :
      visible(selected, scene.fog) ? ' · Revealed' : ' · In fog');
    element('visibility').textContent = selected.hidden ? 'Show token' : 'Hide token';
  }
  const enemy = ambush.checked ? 'a hidden enemy' : 'an enemy';
  const placement = placing && scene.tokens.some(t => t.party === placing) ? 'move ' : 'place ';
  const hint = placing ? 'Tap the map to ' + placement + (placing === 'enemy' ? enemy : name(placing)) + '. Esc cancels.' :
    mode === 'move' ? 'Drag tokens to move them. Zoom in and drag the map to pan both screens.' :
    mode === 'measure' ? 'Drag to measure a single move. Only you see the ruler.' :
    mode === 'scale' ? 'Release to save the scale for this file. Escape cancels.' :
      'Drag a rectangle to ' + mode + ' an area. Release to apply, or press Esc to cancel.';
  element('hint').textContent = preview ? (gridNote || 'Player preview') + ' · Use Back to DM to edit.' :
    mode === 'move' && !scene.fog.length ? 'The party sees fog. Choose Reveal and drag across the starting room.' :
    mode === 'reveal' && scene.fog.some(area => area.reveal) ?
      'Drag to reveal more. Zoom to room frames your last reveal on both screens. Fit shows the full map.' : hint;
  guide?.update(scene, preview, mode);
  render();
}

function remember() {
  undo.push(structuredClone(scene));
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
async function openMap(source: File | HTMLCanvasElement, title?: string, guided = false) {
  const request = ++loading;
  element('alert').textContent = '';
  let next: ImageBitmap;
  try {
    next = source instanceof File ? await decodeMap(source) : await createImageBitmap(source);
  } catch {
    if (request === loading) element('alert').textContent =
      'Choose a readable JPEG, PNG or WebP up to 32 MB, 16 megapixels and 8,192 pixels per side.';
    return;
  }
  let key, restored: Scene | undefined;
  if (source instanceof File) {
    try {
      key = await mapKey(source);
      const data = localStorage.getItem(key);
      if (data) restored = JSON.parse(data);
    } catch { key = undefined; }
  }
  if (request !== loading) { next.close(); return; }
  drag = undefined;
  preview = false;
  practice = !(source instanceof File);
  guide = guided ? new BattleGuide() : undefined;
  mapTitle = title || (source instanceof File ? displayName(source.name) : 'Practice board');
  image?.close();
  image = next;
  board.width = rooms.width = image.width;
  board.height = rooms.height = image.height;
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
  size.min = String(Math.max(4, Math.round(image.width / 160)));
  size.max = String(Math.max(24, Math.round(image.width / 10)));
  undo.length = 0;
  Object.assign(camera, { x: 0, y: 0, zoom: 1 });
  paintRooms(rooms, image, scene.fog);
  showLibrary(false);
  choose('move');
  window.scrollTo(0, 0);
}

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
element('demo').onclick = () => void openMap(practiceBoard());
function startTutorial() {
  ambush.checked = false;
  void openMap(practiceBoard(), 'Practice board', true);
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
    paintRooms(rooms, image, scene.fog);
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
  box = undefined;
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
  } else {
    scene.scale = { kind: 'bar', pixels, length: value, units: units.value };
  }
  mode = 'move';
  save();
}
element('preset').onclick = () => calibrate({ start: { x: 0, y: 0 }, end: { x: board.width, y: 0 } }, true);
snapping.onchange = () => {
  if (scene.scale?.kind !== 'grid') return;
  remember();
  scene.scale.snap = snapping.checked;
  save();
};
for (const button of tools) button.onclick = () => choose(button.dataset.tool!);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-party]')) {
  const id = button.dataset.party!;
  party.set(id, button);
  const portrait = button.querySelector('img');
  if (portrait) {
    portraits.set(id, portrait);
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
  scene = undo.pop()!;
  selected = undefined;
  line = undefined;
  if (mode === 'measure' && !scene.scale) mode = 'move';
  paintRooms(rooms, image, scene.fog);
  save();
};
element('reset').onclick = () => {
  if (!confirm('Cover the whole map and remove all tokens from this image?')) return;
  remember();
  scene = freshScene();
  paintRooms(rooms, image, scene.fog);
  choose('move');
  save();
};
size.onchange = () => {
  remember();
  scene.size = size.valueAsNumber;
  save();
};

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));
function pan(x: number, y: number) {
  camera.x = clamp(x, board.width * (1 - 1 / camera.zoom));
  camera.y = clamp(y, board.height * (1 - 1 / camera.zoom));
}

function zoom(factor: number) {
  const old = camera.zoom;
  camera.zoom = Math.max(1, Math.min(8, old * factor));
  const offset = (1 / old - 1 / camera.zoom) / 2;
  pan(camera.x + board.width * offset, camera.y + board.height * offset);
  refresh();
}
element('room').onclick = () => {
  const room = scene.fog.findLast(area => area.reveal);
  if (!room) return;
  // Fit the last rectangle with some context, regardless of the previous pan.
  const fit = Math.min(board.width / room.width, board.height / room.height);
  camera.zoom = Math.max(1, Math.min(8, fit * 0.85));
  pan(room.x + (room.width - board.width / camera.zoom) / 2,
      room.y + (room.height - board.height / camera.zoom) / 2);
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
function destination(point: Point) {
  const { x, y } = snap(point, scene.scale);
  return { x: clamp(x, board.width - 1), y: clamp(y, board.height - 1) };
}
board.onpointerdown = event => {
  if (preview || event.button !== 0 || drag) return;
  line = undefined;
  const start = point(event);
  board.setPointerCapture(event.pointerId);
  if (mode === 'move') {
    selected = scene.tokens.findLast(t => Math.hypot(t.x - start.x, t.y - start.y) <= scene.size / 2);
    // A snapped token can be very small on a full sheet. Let the DM grab it
    // anywhere in its square, with a direct hit on the portrait taking priority.
    if (!selected && scene.scale?.kind === 'grid' && scene.scale.snap) {
      const center = destination(start);
      selected = scene.tokens.findLast(t => t.x === center.x && t.y === center.y);
    }
  }
  drag = { id: event.pointerId, start, origin: selected && { ...selected } };
};

function updateDrag(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return;
  const end = point(event);
  const { start, origin } = drag;
  if (mode === 'reveal' || mode === 'cover') {
    box = rectangle(start, end, mode === 'reveal');
  } else if (mode === 'scale' || mode === 'measure') {
    line = { start, end };
  } else if (selected && origin) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const target = dx || dy ? destination({ x: origin.x + dx, y: origin.y + dy }) : origin;
    Object.assign(selected, target);
    if (scene.scale && (dx || dy)) line = { start: origin, end: target };
  } else if (mode === 'move') {
    pan(camera.x + start.x - end.x, camera.y + start.y - end.y);
  }
  render();
}
board.onpointermove = updateDrag;
board.onpointerup = event => {
  if (!drag || drag.id !== event.pointerId) return;
  updateDrag(event);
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
    const target = destination(point(event));
    selected = scene.tokens.find(t => t.party === placing);
    if (!selected) {
      const kind = placing === 'enemy' ? { enemy: scene.nextEnemy++ } : { party: placing };
      selected = { ...kind, ...target, hidden: placing === 'enemy' && ambush.checked };
      scene.tokens.push(selected);
    } else Object.assign(selected, target);
    placing = undefined;
    mode = 'move';
  } else if (box) {
    if (box.width && box.height) {
      remember();
      scene.fog.push(box);
      paintRooms(rooms, image, scene.fog);
    }
    box = undefined;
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
  box = undefined;
  refresh();
}
board.onlostpointercapture = () => { if (drag) cancelDrag(); };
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
