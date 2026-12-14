import { tokenDiameter } from './battle-token-size.ts';
import type { Turns } from './battle-turns.ts';
import { TokenLabels, type PartyIcon } from './battle-token-labels.ts';

// Coordinates and token diameters are pixels of the original file, regardless
// of the two screens' sizes. Only the JSON scene ever goes into local storage.
export type Point = { x: number; y: number };
export type Token = Point & {
  party?: string; enemy?: number; hidden: boolean; size?: number; squares?: number;
  hp?: { current: number; max: number }; conditions?: string[];
};
export type Fog = Point & { width: number; height: number; reveal: boolean };
export type Scale = { pixels: number; length: number } & (
  { kind: 'grid'; origin: Point; snap: boolean } | { kind: 'bar'; units: string }
);
export type Scene = {
  fog: Fog[]; lastReveal?: Fog; tokens: Token[]; size: number; nextEnemy: number; scale?: Scale;
  roof?: boolean;
  icons?: 'portrait' | 'name' | 'initials';
  turns?: Turns;
};
export type Camera = Point & { zoom: number };
export type Line = { start: Point; end: Point };

export { distance } from './battle-distance.ts';

export function visible(token: Token, fog: Fog[]) {
  if (token.hidden) return false;
  // The last rectangle touching the token's centre wins.
  return fog.findLast(r => token.x >= r.x && token.x < r.x + r.width &&
    token.y >= r.y && token.y < r.y + r.height)?.reveal ?? false;
}

const darkness = '#080b0e';

// Copy only whole, revealed pixels to an opaque canvas *before* applying
// camera zoom. Image filtering at room edges can then only sample safe pixels.
export function paintRooms(layer: HTMLCanvasElement, image: ImageBitmap | undefined, fog: Fog[], scale?: Scale,
  roofs?: { dx: number; dy: number; areas: Fog[] }[]) {
  const ctx = layer.getContext('2d', { alpha: false })!;
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, layer.width, layer.height);
  if (image && roofs) {
    for (const { dx, dy, areas } of roofs) {
      for (const { x, y, width, height } of areas) {
        ctx.drawImage(image, x + dx, y + dy, width, height, x, y, width, height);
      }
    }
  }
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

// Keep markers close to the rim to leave adjacent squares and names clear.
function drawVitals(ctx: CanvasRenderingContext2D, token: Token, radius: number) {
  if (token.hp) {
    const { current, max } = token.hp;
    const width = radius * 1.36;
    ctx.fillStyle = '#0d1114';
    ctx.fillRect(-width / 2 - radius * 0.05, radius * 0.53, width + radius * 0.1, radius * 0.28);
    ctx.fillStyle = '#516070';
    ctx.fillRect(-width / 2, radius * 0.59, width, radius * 0.16);
    ctx.fillStyle = current * 2 > max ? '#96c9a4' : '#ff9282';
    ctx.fillRect(-width / 2, radius * 0.59, width * current / max, radius * 0.16);
  }
  if (token.conditions?.length) {
    ctx.beginPath();
    ctx.arc(radius * 0.68, -radius * 0.68, radius * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#dfba76';
    ctx.fill();
    ctx.strokeStyle = '#0d1114';
    ctx.lineWidth = radius * 0.09;
    ctx.stroke();
    ctx.fillStyle = '#0d1114';
    ctx.font = 'bold ' + radius * 0.56 + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(token.conditions.length), radius * 0.68, -radius * 0.65, radius * 0.59);
  }
}

// DM only. Fit fewer dashes on small pieces and give the gaps a solid dark
// backing so they stay distinct against pale artwork and the selection ring.
function drawPrivateRim(ctx: CanvasRenderingContext2D, radius: number, unit: number, color: string) {
  const width = Math.min(radius * 0.3, Math.max(2 * unit, radius * 0.11));
  const rim = radius - width * 0.25;
  const count = Math.max(4, Math.min(12, Math.round(rim / unit)));
  const pitch = Math.PI * 2 / count;
  ctx.beginPath();
  ctx.arc(0, 0, rim, 0, Math.PI * 2);
  ctx.lineWidth = width * 1.8;
  ctx.strokeStyle = darkness;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  // A dashed circular stroke can render as a solid ring in Safari.
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let i = 0; i < count; ++i) {
    const start = pitch * i;
    ctx.moveTo(rim * Math.cos(start), rim * Math.sin(start));
    ctx.arc(0, 0, rim, start, start + pitch * 0.54);
  }
  ctx.stroke();
}

// Sit on the upper-left rim, clear of the number, conditions and HP bar.
function drawPrivateBadge(ctx: CanvasRenderingContext2D, token: Token, radius: number, unit: number, color: string) {
  const size = Math.min(radius, 11 * unit, Math.max(7 * unit, radius * 0.45));
  const offset = Math.max(radius, radius * 0.65 + size) * Math.SQRT1_2;
  ctx.save();
  ctx.translate(token.x - offset, token.y - offset);
  ctx.scale(size / 8, size / 8);
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = darkness;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (token.hidden) {
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(0, -8, 6, 0);
    ctx.quadraticCurveTo(0, 8, -6, 0);
    ctx.moveTo(2, 0);
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fillStyle = darkness;
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(4, 4);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.strokeStyle = darkness;
    ctx.lineWidth = 1.9;
    ctx.stroke();
  } else {
    ctx.lineWidth = 2;
    ctx.moveTo(-4, -3.4); ctx.lineTo(2, -3.4);
    ctx.moveTo(-5, 0); ctx.lineTo(5, 0);
    ctx.moveTo(-2, 3.4); ctx.lineTo(4, 3.4);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBoard(
  canvas: HTMLCanvasElement, rooms: HTMLCanvasElement, scene: Scene, camera: Camera,
  party: Map<string, PartyIcon>,
  dm?: { image: ImageBitmap; selected?: Token; group?: ReadonlySet<Token>; active?: Token; line?: Line },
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
  const labels = new TokenLabels(canvas, rooms, camera);
  const unit = dm ? canvas.width / (canvas.clientWidth || canvas.width) / camera.zoom : 0;
  const badges: { token: Token; radius: number; color: string }[] = [];
  for (const token of scene.tokens) {
    const shown = visible(token, scene.fog);
    if (!shown && !dm) continue;
    const diameter = tokenDiameter(token, scene);
    const radius = diameter / 2;
    labels.reserve(token, radius);
    ctx.save();
    ctx.translate(token.x, token.y);
    ctx.lineWidth = radius * 0.12;
    if (token === dm?.active) {
      ctx.save();
      ctx.strokeStyle = '#ffdc89';
      ctx.shadowColor = '#101419';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffdc89';
      ctx.beginPath();
      ctx.moveTo(-radius * 0.46, -radius * 2.24);
      ctx.lineTo(radius * 0.46, -radius * 2.24);
      ctx.lineTo(0, -radius * 1.62);
      ctx.fill();
      ctx.restore();
    }
    if (token === dm?.selected || dm?.group?.has(token)) {
      ctx.strokeStyle = '#fff';
      if (token.squares && token.squares > 1 && scene.scale?.kind === 'grid') {
        const side = token.squares * scene.scale.pixels;
        ctx.lineWidth = Math.min(radius * 0.12, scene.scale.pixels * 0.07);
        ctx.strokeRect(-side / 2, -side / 2, side, side);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.25, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = token.party ? '#141a20' : '#7a2a1f';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const icon = token.party ? party.get(token.party) : undefined;
    const portrait = icon?.portrait;
    if ((!scene.icons || scene.icons === 'portrait') && portrait?.naturalWidth) {
      const side = Math.min(portrait.naturalWidth, portrait.naturalHeight);
      ctx.drawImage(portrait, (portrait.naturalWidth - side) / 2, (portrait.naturalHeight - side) * 0.24,
        side, side, -radius, -radius, diameter, diameter);
    } else if (icon) {
      labels.write(ctx, token, radius, scene.icons === 'name' ? icon.name : icon.initials, shown);
    } else {
      ctx.fillStyle = '#fff';
      const font = shown ? radius : Math.min(radius * 1.4, Math.max(radius, 10 * unit));
      ctx.font = 'bold ' + font + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(token.party?.[0].toUpperCase() ?? String(token.enemy), 0, !shown && token.hp ? -radius * 0.1 : 0,
        radius * (shown ? 1.6 : 1.35));
    }
    ctx.restore();
    if (shown) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = token.party ? '#dfba76' : '#ff9282';
      ctx.stroke();
    } else {
      const color = token.hidden ? '#ffda89' : '#bceaff';
      drawPrivateRim(ctx, radius, unit, color);
      badges.push({ token, radius, color });
    }
    if (dm && (token.hp || token.conditions?.length)) drawVitals(ctx, token, radius);
    ctx.restore();
  }
  // Nearby pieces must not paint over an earlier badge.
  for (const { token, radius, color } of badges) drawPrivateBadge(ctx, token, radius, unit, color);
  ctx.save();
  labels.draw(ctx);
  ctx.restore();
  if (dm?.line) {
    const { start, end } = dm.line;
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
  return labels.plates;
}
