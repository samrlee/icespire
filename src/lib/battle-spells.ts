import type { Camera, Point, Scene, Token } from './battle-scene';
import { inSpell, spellArea, type SpellShape } from './battle-spell-area';
import { tokenDiameter } from './battle-token-size';

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-' + id) as T;
const ink = get<HTMLCanvasElement>('ink');
const output = get('distance');
const shape = get<HTMLSelectElement>('spell-shape');
const length = get<HTMLInputElement>('spell-length');
const width = get<HTMLInputElement>('spell-width');
const clear = get<HTMLButtonElement>('spell-clear');
const note = get('spell-note');

// Only the DM's temporary canvas knows about the template or its targets.
export class SpellTemplates {
  private origin?: Point;
  private aim?: Point;
  private hover?: Point;

  constructor(private camera: Camera, private scene: () => Scene, private name: (t: Token) => string) {
    shape.onchange = () => {
      length.value = { circle: '20', cone: '15', line: '30' }[this.shape];
      get('spell-dimension').textContent = this.shape === 'circle' ? 'Radius' : 'Length';
      get('spell-width-label').hidden = this.shape !== 'line';
      this.start();
    };
    length.oninput = width.oninput = () => this.draw();
    clear.onclick = () => this.start();
  }

  private get shape() { return shape.value as SpellShape; }

  reset() {
    this.origin = this.aim = this.hover = undefined;
    note.textContent = '';
  }

  start() {
    this.reset();
    this.update();
  }

  syncHistory() {
    get<HTMLButtonElement>('undo').disabled = !this.origin;
    get<HTMLButtonElement>('redo').disabled = true;
  }

  back() {
    if (this.aim) this.aim = undefined;
    else this.origin = undefined;
    this.update();
  }

  // Clicking a portrait anchors exactly at its center, even on a free map.
  private anchor(point: Point) {
    const scene = this.scene();
    const token = scene.tokens.findLast(t => Math.hypot(t.x - point.x, t.y - point.y) <= tokenDiameter(t, scene) / 2);
    return token ? { x: token.x, y: token.y } : point;
  }

  preview(point?: Point) {
    if (this.aim || (this.origin && this.shape === 'circle')) return;
    this.hover = point && !this.origin ? this.anchor(point) : point;
    this.draw();
  }

  add(point: Point) {
    if (!this.origin || this.aim || this.shape === 'circle') {
      this.origin = this.anchor(point);
      this.aim = undefined;
    } else if (this.origin.x !== point.x || this.origin.y !== point.y) this.aim = point;
    this.update();
  }

  private update() {
    this.hover = undefined;
    this.syncHistory();
    clear.disabled = !this.origin;
    const circle = this.shape === 'circle';
    const hint = !this.origin ? (circle ? 'Tap the center.' : 'Tap the origin.') :
      circle ? 'Tap to reposition.' : this.aim ? 'Tap to start again.' : 'Aim, then tap to lock.';
    note.textContent = 'DM only · ' + hint;
    this.draw();
  }

  draw() {
    const ctx = ink.getContext('2d')!;
    ctx.clearRect(0, 0, ink.width, ink.height);
    output.removeAttribute('data-over');
    const scene = this.scene();
    const origin = this.origin ?? this.hover;
    const area = origin && spellArea(this.shape, origin, this.aim ?? this.hover,
      length.valueAsNumber, width.valueAsNumber, scene.scale);
    const targets = area ? scene.tokens.filter(t => inSpell(area, t)) : [];
    const names = targets.slice(0, 3).map(t => this.name(t)).join(', ');
    output.textContent = area ? targets.length + (targets.length === 1 ? ' token' : ' tokens') +
      (names ? ' · ' + names : '') + (targets.length > 3 ? ' +' + (targets.length - 3) : '') : '';
    if (!origin) return;

    const { zoom, x, y } = this.camera;
    const unit = ink.width / (ink.clientWidth || ink.width) / zoom;
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);
    ctx.lineJoin = 'round';
    const stroke = () => {
      ctx.strokeStyle = '#111a21';
      ctx.lineWidth = 5 * unit;
      ctx.stroke();
      ctx.strokeStyle = '#80f4ed';
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
    };
    if (area) {
      ctx.save();
      ctx.translate(origin.x, origin.y);
      ctx.rotate(Math.atan2(area.direction.y, area.direction.x));
      ctx.beginPath();
      if (area.shape === 'circle') ctx.arc(0, 0, area.length, 0, 2 * Math.PI);
      else if (area.shape === 'line') ctx.rect(0, -area.width / 2, area.length, area.width);
      else {
        ctx.moveTo(0, 0);
        ctx.lineTo(area.length, -area.width / 2);
        ctx.lineTo(area.length, area.width / 2);
        ctx.closePath();
      }
      ctx.fillStyle = '#80f4ed38';
      ctx.fill();
      if (this.hover) ctx.setLineDash([6 * unit, 5 * unit]);
      stroke();
      ctx.restore();
      for (const token of targets) {
        ctx.beginPath();
        ctx.arc(token.x, token.y, tokenDiameter(token, scene) / 2 + 3 * unit, 0, 2 * Math.PI);
        stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 4 * unit, 0, 2 * Math.PI);
    stroke();
    ctx.restore();
  }
}
