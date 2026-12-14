import { visible, type Camera, type Fog, type Point } from './battle-scene';

// A ping is a short-lived pointer in map coordinates. It never edits a
// scene, opens fog, follows a token or changes either camera.
export class BattlePing {
  private spot?: Point;
  private timer?: number;

  constructor(private map: HTMLCanvasElement, private render: () => void) {}

  clear() {
    window.clearTimeout(this.timer);
    this.spot = undefined;
  }

  // Shade only the laptop outside the player camera. The TV and the
  // private player preview both keep their normal, unmarked artwork.
  drawFrame(dm: Camera, tv: Camera) {
    const { width, height } = this.map;
    const x = (tv.x - dm.x) * dm.zoom;
    const y = (tv.y - dm.y) * dm.zoom;
    const w = width * dm.zoom / tv.zoom;
    const h = height * dm.zoom / tv.zoom;
    if (x <= 0 && y <= 0 && x + w >= width && y + h >= height) return;
    const ctx = this.map.getContext('2d')!;
    const unit = width / (this.map.clientWidth || width);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.rect(x, y, w, h);
    ctx.fillStyle = 'rgba(5, 10, 14, .46)';
    ctx.fill('evenodd');
    ctx.strokeStyle = '#111a21';
    ctx.lineWidth = 4 * unit;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = '#ffda78';
    ctx.lineWidth = 2 * unit;
    ctx.setLineDash([8 * unit, 5 * unit]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  show(point: Point, fog: Fog[], camera: Camera) {
    if (!visible({ ...point, hidden: false }, fog)) return 'That spot is in fog. Ping a revealed spot.';
    if (point.x < camera.x || point.y < camera.y ||
        point.x >= camera.x + this.map.width / camera.zoom ||
        point.y >= camera.y + this.map.height / camera.zoom) {
      return 'Outside the player view. Reframe the TV or choose another spot.';
    }
    this.clear();
    this.spot = point;
    this.render();
    this.timer = window.setTimeout(() => {
      this.clear();
      this.render();
    }, 3000);
    return 'Ping sent to the player view. Click another spot or press Esc to finish.';
  }

  draw(canvas: HTMLCanvasElement, camera: Camera) {
    if (!this.spot) return;
    const ctx = canvas.getContext('2d')!;
    const x = (this.spot.x - camera.x) * camera.zoom * canvas.width / this.map.width;
    const y = (this.spot.y - camera.y) * camera.zoom * canvas.height / this.map.height;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(canvas.width / 900, canvas.width / 900);
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, 2 * Math.PI);
    for (let i = 0; i < 4; ++i) {
      ctx.moveTo(0, 10);
      ctx.lineTo(0, 25);
      ctx.rotate(Math.PI / 2);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#101419';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#ffda78';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}
