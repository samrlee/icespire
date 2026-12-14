import type { Camera, Point, Token } from './battle-scene.ts';

export type PartyIcon = { name: string; initials: string; portrait: HTMLImageElement | null };
type Box = Point & { width: number; height: number };
export type Nameplate = Box & { token: Token; radius: number; text: string; shown: boolean };

export function labelAt(labels: Nameplate[], point: Point) {
  return labels.findLast(({ x, y, width, height }) =>
    point.x >= x && point.y >= y && point.x <= x + width && point.y <= y + height)?.token;
}

// Size text in screen pixels, independently of the map resolution and zoom.
// Use the token itself when possible. Otherwise reserve a nearby nameplate
// and draw it after all the pieces so the next token can't paint over it.
export class TokenLabels {
  readonly plates: Nameplate[] = [];
  private readonly occupied: Box[] = [];
  private readonly view: Box;
  private readonly unit: number;

  constructor(canvas: HTMLCanvasElement, map: HTMLCanvasElement, camera: Camera) {
    const width = map.width / camera.zoom;
    const height = map.height / camera.zoom;
    this.view = { ...camera, width, height };
    // Use the same proportions on the miniature monitor and a full TV.
    // Keep a 13 CSS pixel floor on the interactive map and player window,
    // accounting for the letterboxing from object-fit: contain.
    this.unit = width / 900;
    if (canvas.width === map.width && canvas.height === map.height) {
      this.unit = Math.max(this.unit, width / (canvas.clientWidth || canvas.width),
        height / (canvas.clientHeight || canvas.height));
    }
  }

  reserve(token: Token, radius: number) {
    this.occupied.push({ x: token.x - radius, y: token.y - radius, width: radius * 2, height: radius * 2 });
  }

  write(ctx: CanvasRenderingContext2D, token: Token, radius: number, text: string, shown: boolean) {
    const u = this.unit;
    const font = Math.max(13 * u, Math.min(radius * 1.1, radius * 2.6 / text.length));
    ctx.font = 'bold ' + font + 'px sans-serif';
    ctx.fillStyle = '#fff8e5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (font <= radius * 1.3 && ctx.measureText(text).width <= radius * 1.65) {
      ctx.fillText(text, 0, 0);
      return;
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#dfba76';
    ctx.fill();
    const view = this.view;
    if (token.x < view.x || token.x >= view.x + view.width ||
        token.y < view.y || token.y >= view.y + view.height) return;
    ctx.font = 'bold ' + 13 * u + 'px sans-serif';
    this.plates.push({ x: token.x, y: token.y, width: ctx.measureText(text).width + 12 * u,
      height: 20 * u, token, radius, text, shown });
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (!this.plates.length) return;
    const u = this.unit;
    const view = this.view;
    ctx.font = 'bold ' + 13 * u + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const plate of this.plates) {
      const { token, width, height } = plate;
      const gap = 3 * u;
      // Start on the outside of tight groups. This keeps the lines from
      // running through neighbouring pieces when the DM fits a whole map.
      let awayX = 0, awayY = 0;
      for (const other of this.plates) {
        const x = token.x - other.token.x, y = token.y - other.token.y;
        if (Math.hypot(x, y) > 40 * u) continue;
        awayX += x;
        awayY += y;
      }
      const directions = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
      const score = ([x, y]: number[]) => (x * awayX + y * awayY) / Math.hypot(x, y);
      directions.sort((a, b) => score(b) - score(a));
      const offset = plate.radius + (awayX || awayY ? height / 2 + gap : 6 * u);
      for (let i = 0; i < this.plates.length + 1; ++i) {
        const dx = offset + width / 2 + i * (width + gap);
        const dy = offset + height / 2 + i * (height + gap);
        const placed = directions.some(([x, y]) => {
          plate.x = Math.max(view.x + gap, Math.min(token.x + x * dx - width / 2, view.x + view.width - width - gap));
          plate.y = Math.max(view.y + gap, Math.min(token.y + y * dy - height / 2, view.y + view.height - height - gap));
          return !this.occupied.some(b => plate.x < b.x + b.width + gap && plate.x + width + gap > b.x &&
            plate.y < b.y + b.height + gap && plate.y + height + gap > b.y);
        });
        if (placed) break;
      }
      this.occupied.push(plate);
      ctx.beginPath();
      ctx.moveTo(token.x, token.y);
      ctx.lineTo(plate.x + width / 2, plate.y + height / 2);
      ctx.strokeStyle = '#141a20';
      ctx.lineWidth = 3 * u;
      ctx.stroke();
      ctx.strokeStyle = '#dfba76';
      ctx.lineWidth = 1.5 * u;
      ctx.stroke();
    }
    for (const { x, y, width, height, text, shown } of this.plates) {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, 5 * u);
      ctx.fillStyle = '#141a20';
      ctx.fill();
      ctx.setLineDash(shown ? [] : [4 * u, 3 * u]);
      ctx.stroke();
      ctx.fillStyle = '#fff8e5';
      ctx.fillText(text, x + width / 2, y + height / 2);
    }
  }
}
