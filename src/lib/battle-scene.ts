// Coordinates and token diameters are pixels of the original file, regardless
// of the two screens' sizes. Only the JSON scene ever goes into local storage.
export type Point = { x: number; y: number };
export type Token = Point & { party?: string; enemy?: number; hidden: boolean };
export type Fog = Point & { width: number; height: number; reveal: boolean };
export type Scale = { pixels: number; length: number } & (
  { kind: 'grid'; origin: Point; snap: boolean } | { kind: 'bar'; units: string }
);
export type Scene = { fog: Fog[]; tokens: Token[]; size: number; nextEnemy: number; scale?: Scale };
export type Camera = Point & { zoom: number };
export type Line = { start: Point; end: Point };

// The first intersection used to calibrate the grid anchors every cell.
export function snap(point: Point, scale?: Scale): Point {
  if (scale?.kind !== 'grid' || !scale.snap) return point;
  const { pixels, origin } = scale;
  const center = (n: number) => (Math.floor(n / pixels) + 0.5) * pixels;
  return { x: origin.x + center(point.x - origin.x), y: origin.y + center(point.y - origin.y) };
}

export function distance({ start, end }: Line, scale: Scale) {
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  if (scale.kind === 'bar') {
    const value = Math.hypot(dx, dy) / scale.pixels * scale.length;
    return Number(value.toFixed(2)) + ' ' + scale.units;
  }
  // Standard 5e grid movement charges one square for a diagonal step.
  const count = Math.round(Math.max(dx, dy) / scale.pixels);
  return Number((count * scale.length).toFixed(2)) + ' ft · ' + count + (count === 1 ? ' square' : ' squares');
}

export function rectangle(a: Point, b: Point, reveal: boolean): Fog {
  const x = Math.round(Math.min(a.x, b.x));
  const y = Math.round(Math.min(a.y, b.y));
  return { x, y, width: Math.round(Math.max(a.x, b.x)) - x,
    height: Math.round(Math.max(a.y, b.y)) - y, reveal };
}

export function visible(token: Token, fog: Fog[]) {
  if (token.hidden) return false;
  // The last rectangle touching the token's centre wins.
  return fog.findLast(r => token.x >= r.x && token.x < r.x + r.width &&
    token.y >= r.y && token.y < r.y + r.height)?.reveal ?? false;
}

const darkness = '#080b0e';

// Copy only whole, revealed pixels to an opaque canvas *before* applying
// camera zoom. Image filtering at room edges can then only sample safe pixels.
export function paintRooms(layer: HTMLCanvasElement, image: ImageBitmap | undefined, fog: Fog[], scale?: Scale) {
  const ctx = layer.getContext('2d', { alpha: false })!;
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, layer.width, layer.height);
  for (const { x, y, width, height, reveal } of fog) {
    ctx.fillRect(x, y, width, height);
    if (!reveal) continue;
    if (image) {
      ctx.drawImage(image, x, y, width, height, x, y, width, height);
      continue;
    }
    // With no player edition, the party can still play on a blank board.
    // Never sample a reference image, even for the grid or the scale bar.
    ctx.save();
    ctx.fillStyle = '#364653';
    ctx.fillRect(x, y, width, height);
    if (scale?.kind === 'grid' && scale.pixels >= 2) {
      ctx.beginPath();
      ctx.rect(x, y, width, height);
      ctx.clip();
      const { pixels, origin } = scale;
      ctx.strokeStyle = '#8093a2';
      ctx.lineWidth = Math.max(1, pixels / 35);
      ctx.beginPath();
      for (let i = origin.x + Math.ceil((x - origin.x) / pixels) * pixels; i < x + width; i += pixels) {
        ctx.moveTo(i, y);
        ctx.lineTo(i, y + height);
      }
      for (let i = origin.y + Math.ceil((y - origin.y) / pixels) * pixels; i < y + height; i += pixels) {
        ctx.moveTo(x, i);
        ctx.lineTo(x + width, i);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawBoard(
  canvas: HTMLCanvasElement, rooms: HTMLCanvasElement, scene: Scene, camera: Camera,
  portraits: Map<string, HTMLImageElement>, dm?: { image: ImageBitmap; selected?: Token; box?: Fog; line?: Line },
) {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.save();
  const factor = camera.zoom * canvas.width / rooms.width;
  ctx.scale(factor, factor);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(rooms, 0, 0);
  if (dm) {
    ctx.globalAlpha = 0.42;
    ctx.drawImage(dm.image, 0, 0);
    ctx.globalAlpha = 1;
  }
  const radius = scene.size / 2;
  for (const token of scene.tokens) {
    const shown = visible(token, scene.fog);
    if (!shown && !dm) continue;
    ctx.save();
    ctx.translate(token.x, token.y);
    ctx.lineWidth = radius * 0.12;
    if (token === dm?.selected) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.25, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = token.party ? '#141a20' : '#7a2a1f';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const portrait = token.party && portraits.get(token.party);
    if (portrait && portrait.naturalWidth) {
      const side = Math.min(portrait.naturalWidth, portrait.naturalHeight);
      ctx.drawImage(portrait, (portrait.naturalWidth - side) / 2, (portrait.naturalHeight - side) * 0.24,
        side, side, -radius, -radius, scene.size, scene.size);
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + radius + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(token.party?.[0].toUpperCase() ?? String(token.enemy), 0, 0, radius * 1.6);
    }
    ctx.restore();
    ctx.strokeStyle = token.party ? '#dfba76' : '#ff9282';
    if (!shown) ctx.setLineDash([radius * 0.4, radius * 0.25]);
    ctx.stroke();
    ctx.restore();
  }
  if (dm?.box) {
    const { x, y, width, height, reveal } = dm.box;
    ctx.lineWidth = 2 / camera.zoom;
    ctx.strokeStyle = '#dfba76';
    ctx.fillStyle = reveal ? 'rgba(255,235,170,.3)' : 'rgba(0,0,0,.6)';
    ctx.fillRect(x, y, width, height);
    ctx.strokeRect(x, y, width, height);
  }
  if (dm?.line) {
    const { start, end } = dm.line;
    const unit = canvas.width / canvas.clientWidth / camera.zoom;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.lineCap = 'round';
    ctx.lineWidth = 5 * unit;
    ctx.strokeStyle = '#141a20';
    ctx.stroke();
    ctx.lineWidth = 2 * unit;
    ctx.strokeStyle = '#ffda89';
    ctx.stroke();
  }
  ctx.restore();
}
