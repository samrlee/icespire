import { formatDistance, measurePath } from './battle-distance';
import { visible, type Camera, type Point, type Scene, type Token } from './battle-scene';
import { tokenDestination, tokenDiameter } from './battle-token-size';

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-' + id) as T;
const ink = get<HTMLCanvasElement>('ink');
const limit = get<HTMLInputElement>('allowance');
const note = get('route-note');
const back = get<HTMLButtonElement>('route-back');
const apply = get<HTMLButtonElement>('route-apply');
const output = get('distance');

// A route belongs to the DM's temporary ink layer. The real token never
// moves through the intervening squares, even when those squares are lit.
export class RoutePlan {
  private points: Point[] = [];
  private removed: { point: Point; token?: Token }[] = [];
  private token?: Token;
  private hover?: Point;

  constructor(private camera: Camera, private scene: () => Scene, private name: (token: Token) => string) {
    limit.oninput = () => this.draw();
    back.onclick = () => this.back();
    get('route-clear').onclick = () => this.start();
  }

  reset() {
    this.token = this.hover = undefined;
    this.points = [];
    this.removed = [];
    limit.value = '';
    note.textContent = '';
    output.removeAttribute('data-over');
  }

  start(token?: Token) {
    this.token = token;
    this.removed = [];
    this.points = token ? [{ x: token.x, y: token.y }] : [];
    this.update();
  }

  private destination(point: Point) {
    return tokenDestination(point, this.token, this.scene(), ink.width, ink.height);
  }

  add(point: Point, hit?: Token) {
    if (!this.points.length && hit) return this.start(hit);
    const target = this.destination(point);
    const last = this.points.at(-1);
    if (!last || last.x !== target.x || last.y !== target.y) {
      this.removed = [];
      this.points.push(target);
    }
    this.update();
  }

  // While plotting, Undo must never undo the last reveal or token edit.
  syncHistory() {
    get<HTMLButtonElement>('undo').disabled = !this.points.length;
    get<HTMLButtonElement>('redo').disabled = !this.removed.length;
  }

  back() {
    const point = this.points.pop();
    if (!point) return;
    this.removed.push({ point, token: this.token });
    if (!this.points.length) this.token = undefined;
    this.update();
  }

  redo() {
    const removed = this.removed.pop();
    if (!removed) return;
    this.token = removed.token;
    this.points.push(removed.point);
    this.update();
  }

  preview(point?: Point) {
    const last = this.points.at(-1);
    const next = point && last && this.destination(point);
    if (this.hover?.x === next?.x && this.hover?.y === next?.y) return;
    this.hover = next;
    this.draw();
  }

  // Only a deliberate click can set a destination. The dotted mouse
  // preview must never become the committed endpoint.
  get move() {
    const token = this.token;
    const end = this.points.at(-1);
    if (!token || !end || (token.x === end.x && token.y === end.y)) return;
    return { token, end };
  }

  private update() {
    this.hover = undefined;
    const { scale, fog } = this.scene();
    get('allowance-unit').textContent = scale?.kind === 'bar' ? scale.units : 'ft';
    const token = this.token;
    const move = this.move;
    const shown = move && visible({ ...move.token, ...move.end }, fog);
    const reveal = shown && !visible(move.token, fog);
    const status = token?.hidden ? 'Stays hidden' : move && !shown ? 'Ends in fog' :
      reveal ? 'Leaves fog' : move ? 'Private route' : 'Tap a destination';
    note.textContent = token ? this.name(token) + ' · ' + status :
      this.points.length ? 'Tap each corner to extend the route.' : 'Tap a start or a token, then each corner. Only you see the route.';
    this.syncHistory();
    back.disabled = !this.points.length;
    get<HTMLButtonElement>('route-clear').disabled = !this.points.length;
    apply.hidden = !token;
    apply.disabled = !move;
    apply.textContent = reveal ? 'Move & show' : 'Move here';
    this.draw();
  }

  draw() {
    const scene = this.scene();
    const scale = scene.scale;
    const ctx = ink.getContext('2d')!;
    ctx.clearRect(0, 0, ink.width, ink.height);
    const last = this.points.at(-1);
    if (!last || !scale) {
      output.textContent = '';
      output.removeAttribute('data-over');
      return;
    }
    const preview = this.hover && (this.hover.x !== last.x || this.hover.y !== last.y) ? this.hover : undefined;
    const path = preview ? [...this.points, preview] : this.points;
    const total = measurePath(path, scale);
    const remaining = Number((limit.valueAsNumber - total.length).toFixed(2));
    const budget = limit.valueAsNumber >= 0;
    const over = budget && remaining < 0;
    output.toggleAttribute('data-over', over);
    output.textContent = formatDistance(total) + (budget ? ' · ' + Math.abs(remaining) + ' ' + total.units +
      (over ? ' over' : ' left') : '');

    const { zoom, x, y } = this.camera;
    const unit = ink.width / (ink.clientWidth || ink.width) / zoom;
    const color = over ? '#ff9e82' : '#ffda82';
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);
    ctx.lineJoin = ctx.lineCap = 'round';
    const stroke = () => {
      ctx.strokeStyle = '#111a21';
      ctx.lineWidth = 6 * unit;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5 * unit;
      ctx.stroke();
    };
    ctx.beginPath();
    for (const point of this.points) ctx.lineTo(point.x, point.y);
    stroke();
    if (preview) {
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(preview.x, preview.y);
      ctx.setLineDash([5 * unit, 6 * unit]);
      stroke();
      ctx.setLineDash([]);
    }
    const end = preview ?? last;
    if (this.token && path.length > 1) {
      ctx.beginPath();
      if (scale.kind === 'grid' && scale.snap) {
        const side = scale.pixels * (this.token.squares ?? 1);
        ctx.rect(end.x - side / 2, end.y - side / 2, side, side);
      } else ctx.arc(end.x, end.y, tokenDiameter(this.token, scene) / 2, 0, Math.PI * 2);
      ctx.fillStyle = color + '40';
      ctx.fill();
      stroke();
    }
    for (const point of path) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, unit * (point === last ? 5 : 3.5), 0, Math.PI * 2);
      ctx.fillStyle = point === last ? color : '#111a21';
      ctx.fill();
      ctx.lineWidth = 2 * unit;
      ctx.strokeStyle = point === last ? '#111a21' : color;
      ctx.stroke();
    }
    ctx.restore();
  }
}
