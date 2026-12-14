import { fogStroke, tileArea, type FogTool } from './battle-fog';
import type { Camera, Fog, Point, Scale } from './battle-scene';

const ink = document.querySelector<HTMLCanvasElement>('#battle-ink')!;
const panel = document.getElementById('battle-fog')!;
const tiles = document.getElementById('battle-tiles')!;
const brush = document.getElementById('battle-brush')!;
const diameter = document.querySelector<HTMLInputElement>('#battle-diameter')!;
const note = document.getElementById('battle-fog-note')!;
const dimensions = document.getElementById('battle-fog-size')!;
const shapes = panel.querySelectorAll<HTMLButtonElement>('[data-fog]');
const widths = panel.querySelectorAll<HTMLButtonElement>('[data-tiles]');

export function extent(areas: Fog[]): Fog {
  let left = Infinity, top = Infinity, right = 0, bottom = 0;
  for (const r of areas) {
    left = Math.min(left, r.x);
    top = Math.min(top, r.y);
    right = Math.max(right, r.x + r.width);
    bottom = Math.max(bottom, r.y + r.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top, reveal: areas[0].reveal };
}

// Pending edits live on a transparent DM-only layer. Nothing in the scene,
// player canvases, camera or undo stack changes until pointer-up.
export class FogControls {
  private tool: FogTool = 'brush';
  private count = 1;
  private scale?: Scale;
  private path: Point[] = [];
  private hover?: Point;
  private reveal = true;

  constructor(private camera: Camera, onShapeChange: () => void) {
    for (const button of shapes) button.onclick = () => {
      this.clear();
      this.tool = button.dataset.fog as FogTool;
      this.updateTools();
      onShapeChange();
    };
    for (const button of widths) button.onclick = () => {
      this.clear();
      this.count = Number(button.dataset.tiles);
      this.updateTools();
    };
    diameter.oninput = () => {
      this.clear();
      this.updateTools();
    };
  }

  reset(board: HTMLCanvasElement, scale?: Scale) {
    ink.width = board.width;
    ink.height = board.height;
    this.count = 1;
    this.setScale(scale);
    this.clear();
  }

  private setScale(scale?: Scale, resetTool = true) {
    if (resetTool) this.tool = scale?.kind === 'grid' ? 'area' : 'brush';
    this.scale = scale;
    const unit = scale?.kind === 'grid' ? scale.pixels : Math.min(ink.width, ink.height) / 32;
    diameter.min = String(Math.max(2, Math.round(unit / 3)));
    diameter.max = String(Math.max(12, Math.round(unit * 8)));
    diameter.value = String(Math.round(unit * 2));
  }

  sync(mode: string, scale?: Scale) {
    panel.hidden = mode !== 'reveal' && mode !== 'cover';
    note.hidden = panel.hidden;
    ink.hidden = panel.hidden && mode !== 'route' && mode !== 'spell';
    if (this.scale?.kind !== scale?.kind) {
      this.setScale(scale);
    } else if (scale?.kind === 'grid' && scale.pixels !== this.scale?.pixels) this.setScale(scale, false);
    // Recalibration and history can change the origin even at the same pitch.
    this.scale = scale;
    if (!panel.hidden) this.updateTools();
  }

  private updateTools() {
    for (const button of shapes) {
      button.hidden = (button.dataset.fog === 'area' || button.dataset.fog === 'tiles') && this.scale?.kind !== 'grid';
      button.setAttribute('aria-pressed', String(button.dataset.fog === this.tool));
    }
    for (const button of widths) button.setAttribute('aria-pressed', String(Number(button.dataset.tiles) === this.count));
    brush.hidden = this.tool !== 'brush';
    tiles.hidden = this.tool !== 'tiles';
    const squares = this.scale?.kind === 'grid' && Number((diameter.valueAsNumber / this.scale.pixels).toFixed(1));
    const hint = this.tool === 'area' ? 'Tap one tile or drag to fill a rectangle.' :
      this.tool === 'tiles' ? 'Drag to paint a path of tiles.' :
      this.tool === 'box' ? 'Drag a rectangle without snapping.' :
      'Brush width · ' + (squares ? squares + (squares === 1 ? ' square' : ' squares') : diameter.value + ' px.');
    note.textContent = this.scale?.kind === 'grid' ? hint : hint + ' Set scale to use tiles.';
  }

  clear() {
    this.path = [];
    this.hover = undefined;
    dimensions.textContent = '';
    panel.inert = false;
    ink.getContext('2d')!.clearRect(0, 0, ink.width, ink.height);
  }

  start(point: Point, reveal: boolean) {
    // A second touch must not change the footprint of an in-progress stroke.
    panel.inert = true;
    this.path = [point];
    this.reveal = reveal;
    this.preview(point, reveal);
  }

  private areas(points: Point[], reveal: boolean) {
    const size = this.tool === 'tiles' ? this.count : diameter.valueAsNumber;
    return fogStroke(this.tool, points, size, reveal, this.scale, ink.width, ink.height);
  }

  // Shift can change the next edit even when the pointer stays still.
  updateHover(reveal: boolean) {
    if (this.hover && !this.path.length) this.preview(this.hover, reveal);
  }

  preview(point: Point, reveal: boolean) {
    const last = this.path.at(-1);
    if (last) {
      reveal = this.reveal;
      if (this.tool === 'area' || this.tool === 'box') this.path[1] = point;
      else if (point.x !== last.x || point.y !== last.y) this.path.push(point);
    } else this.hover = point;
    const areas = this.areas(last ? this.path : [point], reveal);
    const ctx = ink.getContext('2d')!;
    ctx.clearRect(0, 0, ink.width, ink.height);
    if (!areas.length) return;
    const { zoom, x, y } = this.camera;
    if (last && this.tool === 'area') {
      const size = tileArea(this.path, this.scale, ink.width, ink.height)!;
      const label = (reveal ? 'Reveal' : 'Cover') + ' · ' + (size.columns === 1 && size.rows === 1
        ? '1 tile' : size.columns + ' × ' + size.rows + ' tiles');
      if (dimensions.textContent !== label) dimensions.textContent = label;
      dimensions.toggleAttribute('data-top', (point.y - y) * zoom > ink.height * 0.7);
    }
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);
    ctx.fillStyle = reveal ? 'rgba(255,221,135,.44)' : 'rgba(12,8,14,.78)';
    ctx.beginPath();
    for (const r of areas) ctx.rect(r.x, r.y, r.width, r.height);
    ctx.fill();
    ctx.beginPath();
    if (this.tool === 'brush') {
      ctx.arc(point.x, point.y, diameter.valueAsNumber / 2, 0, 2 * Math.PI);
    } else {
      const r = extent(this.tool === 'tiles' ? this.areas([point], reveal) : areas);
      ctx.rect(r.x, r.y, r.width, r.height);
    }
    const unit = ink.width / ink.clientWidth / zoom;
    ctx.lineWidth = 3 * unit;
    ctx.strokeStyle = '#080b0e';
    ctx.stroke();
    ctx.lineWidth = 1.6 * unit;
    ctx.strokeStyle = reveal ? '#ffdf90' : '#ff958a';
    ctx.stroke();
    ctx.restore();
  }

  finish(point: Point) {
    if (!this.path.length) return [];
    this.path.push(point);
    const areas = this.areas(this.path, this.reveal);
    this.clear();
    return areas;
  }
}
