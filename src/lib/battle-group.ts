import { visible, type Point, type Scene, type Token } from './battle-scene.ts';

// Constrain the entire formation by its closest edge. Clamping every token
// separately would stack a whole group on the last square of the board.
export function groupOffset(members: ReadonlySet<Token>, delta: Point, scene: Scene,
  width: number, height: number): Point {
  const scale = scene.scale;
  const pitch = scale?.kind === 'grid' && scale.snap ? scale.pixels : 0;
  const bound = (axis: 'x' | 'y', extent: number) => {
    let min = -Infinity, max = Infinity;
    for (const member of members) {
      const position = member[axis];
      const margin = pitch * (member.squares ?? 1) / 2;
      // A piece already over an edge after recalibration may move back in.
      min = Math.max(min, Math.min(0, margin - position));
      max = Math.min(max, Math.max(0, extent - (margin || 1) - position));
    }
    if (!pitch) return Math.max(min, Math.min(max, delta[axis]));
    const low = Math.ceil(min / pitch - 1e-9);
    const high = Math.floor(max / pitch + 1e-9);
    return Math.max(low, Math.min(high, Math.round(delta[axis] / pitch))) * pitch || 0;
  };
  return { x: bound('x', width), y: bound('y', height) };
}

// Preview copies exist on the DM view only. A group move must never reveal
// a hidden or fogged piece just because another member crossed into the light.
export function translateGroup(members: ReadonlySet<Token>, offset: Point, scene: Scene) {
  const moved = new Map<Token, Token>();
  if (offset.x || offset.y) {
    for (const member of members) {
      const target = { ...member, x: member.x + offset.x, y: member.y + offset.y };
      if (!visible(member, scene.fog) && visible(target, scene.fog)) target.hidden = true;
      moved.set(member, target);
    }
  }
  return moved;
}
