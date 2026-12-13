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

function render() {
  drawBoard(board, rooms, scene, camera, portraits, { image, selected, box, line });
  element('distance').textContent = line && mode !== 'scale' && scene.scale ? distance(line, scene.scale) : '';
  if (!screen || !player || player.closed) return;
  if (blackout) {
    const ctx = screen.getContext('2d', { alpha: false })!;
    ctx.fillStyle = '#080b0e';
    ctx.fillRect(0, 0, screen.width, screen.height);
  } else {
    drawBoard(screen, rooms, scene, camera, portraits);
  }
}

// The second window has no site shell, file picker or DM controls. It only
// receives a painted canvas, even when sharing the whole window on a call.
element('project').onclick = () => {
  element('alert').textContent = '';
  // A reloaded about:blank window leaves the old canvas attached to a
  // discarded document. Reopen the view instead of focusing a blank screen.
  if (!player || player.closed || screen?.ownerDocument.defaultView !== player) {
    player = window.open('', '_blank', 'popup,width=1100,height=740');
    if (!player) {
      element('alert').textContent = 'Allow pop-ups for this site, then open player view again.';
      return;
    }
    player.opener = null;
    const doc = player.document;
    doc.title = 'Battle map · Player view';
    doc.body.style.cssText = 'margin:0;background:#080b0e;overflow:hidden;display:grid;height:100vh;grid-template-rows:minmax(0,1fr) auto';
    screen = doc.createElement('canvas');
    screen.width = board.width;
    screen.height = board.height;
    screen.style.cssText = 'display:block;width:100vw;height:100%;min-height:0;object-fit:contain';
    legend = doc.createElement('div');
    legend.style.cssText = 'color:#ffda89;text-align:center;font:18px/1.7 sans-serif';
    doc.body.append(screen, legend);
    refresh();
  }
  player.focus();
};

window.addEventListener('pagehide', () => player?.close());
element('blackout').onclick = () => {
  blackout = !blackout;
  refresh();
};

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
  if (legend) legend.textContent = blackout ? '' : gridNote;
  for (const button of tools) button.setAttribute('aria-pressed', String(button.dataset.tool === mode));
  for (const [id, button] of party) {
    button.toggleAttribute('data-placed', scene.tokens.some(t => t.party === id));
    button.setAttribute('aria-pressed', String(placing === id));
  }
  element('enemy').setAttribute('aria-pressed', String(placing === 'enemy'));
  element('blackout').setAttribute('aria-pressed', String(blackout));
  element('blackout').textContent = blackout ? 'End blackout' : 'Blackout';
  element<HTMLButtonElement>('undo').disabled = !undo.length;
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
  const hint = placing ? 'Tap the map to place ' + (placing === 'enemy' ? enemy : name(placing)) + '.' :
    mode === 'move' ? 'Drag tokens to move them. Zoom in and drag the map to pan both screens.' :
    mode === 'measure' ? 'Drag to measure a single move. Only you see the ruler.' :
    mode === 'scale' ? 'Release to save the scale for this file. Escape cancels.' :
      'Drag a rectangle to ' + mode + ' an area. Release to apply, or press Esc to cancel.';
  element('hint').textContent = (blackout ? 'Player screen dark. ' : '') + hint;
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
  return { fog: [], tokens: [], nextEnemy: 1, size: Math.max(8, Math.round(board.width / 60)) };
}

let loading = 0;
async function openMap(source: File) {
  const request = ++loading;
  element('alert').textContent = '';
  let next: ImageBitmap;
  try {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(source.type) || source.size > 32 * 1024 ** 2) throw Error();
    next = await createImageBitmap(source);
    if (next.width * next.height > 16_000_000 || Math.max(next.width, next.height) > 8192) {
      next.close();
      throw Error();
    }
  } catch {
    if (request === loading) element('alert').textContent =
      'Choose a readable JPEG, PNG or WebP up to 32 MB, 16 megapixels and 8,192 pixels per side.';
    return;
  }
  // Match by bytes, never by a reused filename that could reveal a new map.
  let key, restored: Scene | undefined;
  try {
    const hash = await crypto.subtle.digest('SHA-256', await source.arrayBuffer());
    key = 'battle-map:v1:' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    const data = localStorage.getItem(key);
    if (data) restored = JSON.parse(data);
  } catch {
    key = undefined;
  }
  if (request !== loading) { next.close(); return; }
  drag = undefined;
  image?.close();
  image = next;
  board.width = rooms.width = image.width;
  board.height = rooms.height = image.height;
  if (screen && player && !player.closed) {
    screen.width = image.width;
    screen.height = image.height;
    blackout = true;
  }
  saveKey = key;
  scene = restored ?? freshScene();
  element('save').textContent = !key ? 'Browser storage unavailable. Changes will be lost when you leave.' :
    restored ? 'Restored fog and tokens from this browser' : 'New map · Fully covered';
  size.min = String(Math.max(4, Math.round(image.width / 160)));
  size.max = String(Math.max(24, Math.round(image.width / 10)));
  undo.length = 0;
  Object.assign(camera, { x: 0, y: 0, zoom: 1 });
  paintRooms(rooms, image, scene.fog);
  element('start').hidden = true;
  element('workspace').hidden = element('actions').hidden = false;
  choose('move');
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-open-map]')) {
  button.onclick = () => file.click();
}
file.onchange = () => {
  if (file.files?.[0]) void openMap(file.files[0]);
  file.value = '';
};
document.addEventListener('paste', event => {
  const source = event.clipboardData?.files[0];
  if (source && !document.querySelector('dialog[open]')) void openMap(source);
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
  if (event.button !== 0 || drag) return;
  line = undefined;
  const start = point(event);
  board.setPointerCapture(event.pointerId);
  if (mode === 'move') {
    selected = scene.tokens.findLast(t => Math.hypot(t.x - start.x, t.y - start.y) <= scene.size / 2);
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
  if (event.key === 'Escape' && image && !document.querySelector('dialog[open]')) {
    cancelDrag();
    choose('move');
  }
});
