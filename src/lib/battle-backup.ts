import type { Fog, Scale, Scene, Token } from './battle-scene.ts';
import { tokenId, type TurnEntry, type Turns } from './battle-turns.ts';
import { CONDITIONS, MAX_HP } from './battle-vitals-data.ts';

export const MAX_BACKUP_BYTES = 8 * 1024 ** 2;
export type MapIdentity = { key: string; width: number; height: number };
export type BattleBackup = { version: 1; map: MapIdentity; name: string; savedAt: number; scene: Scene };

function check(valid: unknown): asserts valid {
  if (!valid) throw Error('This checkpoint is incomplete or damaged.');
}

// Read only plain JSON records. Rebuild each object so no imported fields
// can leak into the live scene, storage keys or player view.
function record(value: unknown, ...keys: string[]): Record<string, unknown> {
  check(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype);
  check(Object.keys(value).every(key => keys.includes(key)));
  return value as Record<string, unknown>;
}

function list(value: unknown, limit: number): unknown[] {
  check(Array.isArray(value) && value.length <= limit);
  return value;
}

function number(value: unknown, min: number, max: number): number {
  check(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max);
  return value;
}

function integer(value: unknown, min = 1, max = Number.MAX_SAFE_INTEGER): number {
  check(Number.isSafeInteger(value));
  return number(value, min, max);
}

function text(value: unknown): string {
  // Names and initiative notes render as plain text, including comparisons.
  check(typeof value === 'string' && value.length <= 64 && value.trim());
  const cleaned = value.replaceAll('\t', ' ');
  check(!/\p{Cc}/u.test(cleaned));
  return cleaned;
}

function area(value: unknown, map: MapIdentity): Fog {
  const r = record(value, 'x', 'y', 'width', 'height', 'reveal');
  const x = integer(r.x, 0, map.width - 1), y = integer(r.y, 0, map.height - 1);
  const width = integer(r.width, 1, map.width - x), height = integer(r.height, 1, map.height - y);
  check(typeof r.reveal === 'boolean');
  return { x, y, width, height, reveal: r.reveal };
}

function calibration(value: unknown, map: MapIdentity): Scale {
  const s = record(value, 'kind', 'pixels', 'length', 'units', 'origin', 'snap');
  const length = number(s.length, 0.01, 100000);
  if (s.kind === 'bar') {
    const pixels = number(s.pixels, 2, Math.hypot(map.width, map.height));
    check((s.units === 'ft' || s.units === 'mi') && s.origin === undefined && s.snap === undefined);
    return { kind: 'bar', pixels, length, units: s.units };
  }
  check(s.kind === 'grid' && typeof s.snap === 'boolean' && s.units === undefined);
  const pixels = number(s.pixels, 2, Math.max(map.width, map.height));
  const p = record(s.origin, 'x', 'y');
  const origin = { x: number(p.x, 0, map.width), y: number(p.y, 0, map.height) };
  return { kind: 'grid', pixels, length, origin, snap: s.snap };
}

function initiative(value: unknown, ids: Set<string>): Turns {
  const t = record(value, 'order', 'round', 'current');
  const order: TurnEntry[] = [];
  const seen = new Set<string>();
  for (const item of list(t.order, ids.size)) {
    const { id, score, note } = record(item, 'id', 'score', 'note');
    check(typeof id === 'string' && ids.has(id) && !seen.has(id));
    const entry: TurnEntry = { id, score: integer(score, Number.MIN_SAFE_INTEGER) };
    check(!order.length || entry.score <= order[order.length - 1].score);
    if (note !== undefined) entry.note = text(note);
    order.push(entry);
    seen.add(id);
  }
  check(typeof t.current === 'string' && seen.has(t.current));
  return { order, current: t.current, round: integer(t.round) };
}

export function readScene(value: unknown, map: MapIdentity): Scene {
  const { width, height } = map;
  check(integer(width, 1, 8192) * integer(height, 1, 8192) <= 16_000_000);
  const raw = record(value, 'fog', 'lastReveal', 'tokens', 'size', 'nextEnemy', 'scale', 'icons', 'turns', 'roof');
  const nextEnemy = integer(raw.nextEnemy);
  const maxSize = Math.max(24, width, height);
  const size = number(raw.size, 1, maxSize);
  const tokens: Token[] = [];
  const ids = new Set<string>();
  for (const item of list(raw.tokens, 1000)) {
    const t = record(item, 'x', 'y', 'hidden', 'party', 'enemy', 'size', 'squares', 'hp', 'conditions');
    const x = number(t.x, 0, width), y = number(t.y, 0, height);
    check(x < width && y < height && typeof t.hidden === 'boolean');
    const token: Token = { x, y, hidden: t.hidden };
    if (t.party !== undefined) {
      // Old encounters can include heroes who have since left the party.
      check(t.enemy === undefined && typeof t.party === 'string' && t.party.length <= 120 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.party) && !/^(enemy-\d+|constructor|prototype)$/.test(t.party));
      token.party = t.party;
    } else token.enemy = integer(t.enemy, 1, nextEnemy - 1);
    if (t.size !== undefined) token.size = number(t.size, 1, maxSize * 4);
    if (t.squares !== undefined) token.squares = integer(t.squares, 1, 4);
    if (t.hp !== undefined) {
      const hp = record(t.hp, 'current', 'max');
      const max = integer(hp.max, 1, MAX_HP);
      token.hp = { current: integer(hp.current, 0, max), max };
    }
    if (t.conditions !== undefined) {
      const conditions: string[] = [];
      for (const name of list(t.conditions, CONDITIONS.length)) {
        check(typeof name === 'string' && CONDITIONS.includes(name) && !conditions.includes(name));
        conditions.push(name);
      }
      token.conditions = conditions;
    }
    const id = tokenId(token);
    check(!ids.has(id));
    ids.add(id);
    tokens.push(token);
  }
  const fog = Array.from(list(raw.fog, 100000), item => area(item, map));
  const scene: Scene = { fog, tokens, size, nextEnemy };
  if (raw.roof !== undefined) {
    check(typeof raw.roof === 'boolean');
    scene.roof = raw.roof;
  }
  if (raw.lastReveal !== undefined) {
    scene.lastReveal = area(raw.lastReveal, map);
    check(scene.lastReveal.reveal);
  }
  if (raw.icons !== undefined) {
    check(raw.icons === 'portrait' || raw.icons === 'name' || raw.icons === 'initials');
    scene.icons = raw.icons;
  }
  if (raw.scale !== undefined) scene.scale = calibration(raw.scale, map);
  if (raw.turns !== undefined) scene.turns = initiative(raw.turns, ids);
  return scene;
}

export function readBackup(value: unknown, map: MapIdentity): BattleBackup {
  const raw = record(value, 'version', 'map', 'name', 'savedAt', 'scene');
  check(raw.version === 1);
  const { key, width, height } = record(raw.map, 'key', 'width', 'height');
  if (key !== map.key || width !== map.width || height !== map.height) {
    throw Error('This checkpoint belongs to a different map. Open the matching map first.');
  }
  return {
    version: 1, map: { key, width, height }, name: text(raw.name),
    savedAt: integer(raw.savedAt, 0, 8.64e15), scene: readScene(raw.scene, map),
  };
}
