import { compactFog } from './battle-camera.ts';
import { fogStroke } from './battle-fog.ts';
import { fortress } from './battle-fortress.ts';
import { paintRooms, type Fog, type Scene } from './battle-scene.ts';

// Measured on the original player sheets. Only a verified pair may use these
// coordinates. A new scan needs a new measurement, even at the same resolution.
type Box = [left: number, top: number, right: number, bottom: number];
type Polygon = { outline: [number, number][] };
type Shape = Box | [centerX: number, centerY: number, radius: number] | Polygon;
export type Plan = {
  player: string;
  grounds: Box;
  hidden: Shape[];
  roofs?: { dx: number; dy: number; footprint: Shape[] }[];
};
const plans: Record<string, Plan> = {
  // Ranch. The farmhouse and cellar are separate plans on the right.
  '80a3583de20114eec0a71aa53c2a1ae554a2f957c6d69210ee599915b15ea82a': {
    player: '8d113db8756d1b47ed146d13a093bb05859e1cde04500dc82c4fa953a44bf56d',
    grounds: [29, 200, 1555, 1808], hidden: [],
  },
  // Stone circle, excluding the three underground insets.
  '4f56ae3ddcada4371ec643142a58e6327eb2021b76f37ffe10a4da5464b38926': {
    player: '5eb9909787cb4ac703f1b4d99e0d2094b039b6cdb9637ad4f9d0aeddfb0527d4',
    grounds: [29, 160, 2859, 1808],
    hidden: [[29, 160, 842, 842], [29, 1000, 842, 1808], [2051, 474, 2859, 1235]],
  },
  // Lodge. Only the gatehouse, tower and stalls have matching roof art.
  '33509e391923527db3baf6285f7546d4cf42025960e7c8d00d7e70e7aa5209b2': {
    player: 'f7a518e6fe84d66f01596fbe66b6c009e1ffca88a6dec6b586534acfa22232eb',
    grounds: [29, 190, 1696, 1808],
    hidden: [[697, 389, 1016, 531], [829, 520, 927, 579], [1092, 367, 1145, 421],
      [1092, 695, 1321, 1144], [780, 823, 1094, 1016], [824, 797, 888, 824],
      [563, 1086, 711, 1407], [605, 1058, 669, 1086]],
    roofs: [
      { dx: 1226, dy: 0, footprint: [[559, 602, 671, 757]] },
      { dx: 1223, dy: -351, footprint: [[1261, 517, 1417, 714], [1362, 723, 68]] },
      { dx: 1229, dy: 0, footprint: [[705, 1301, 924, 1415]] },
    ],
  },
  '9acba9865adb42d11b0ef301dae9aca806044a3b44da91e0244d3e7307b02a69': fortress,
  // Riverside camp and its T-shaped cabin.
  '26bf2ef5a1c5ece0fabbb9b9fb6a43130c188ccc9ab458e85bb4f35a3a1c0ac9': {
    player: '68224645457c7693c319b41b631f9f8dc5f885af61a1ff9c17d1467a0d92ddd9',
    grounds: [29, 320, 2859, 1808],
    hidden: [[906, 645, 1064, 1060], [752, 782, 910, 928]],
  },
  // Walled shrine. The main roof and tower are printed 29 and 10 squares
  // east of the respective floor plans, at exactly the same scale.
  '3e1a05a48e9dfb9dfd00bf4af98971c895fee610fe62ccb8d512cee4ff125d25': {
    player: 'ac73e5abdd76ec8e1469af43776533827c33fd9fda877df08480e27cec14d40d',
    grounds: [29, 176, 1750, 1808],
    hidden: [[874, 245, 1145, 423], [417, 329, 73], [417, 1489, 74], [1599, 1489, 74]],
    roofs: [
      { dx: 1269, dy: 0, footprint: [[834, 569, 1182, 1265], [571, 746, 1448, 1007], [1008, 1247, 112]] },
      { dx: 438, dy: 0, footprint: [[1599, 329, 111]] },
    ],
  },
  // Hill, excluding the windmill and both upper floors.
  '9236e549b614317f9e952aa4c23cfda2ba2fe7ad8c51e0bda73d4c3499b9c74b': {
    player: 'c1855835fea3ffdd7332eb18b14dd3a7b69355d5eedeeeca8bb62cdc49ca982b',
    grounds: [29, 206, 2859, 1808],
    hidden: [[859, 1073, 1115, 1334], [1572, 81, 2717, 620]],
  },
  // Estate. Keep the enclosed courtyard and entire upstairs sheet private.
  'bc53e8161356f95efbc14f01d4e17e9e2df47e111fcfd813d10b57e11045ddab': {
    player: 'fc739efd734a2899e4ef7039a853ac3bb4b9398578437eedbfdab0ebd8f0b981',
    grounds: [29, 29, 1550, 1495],
    hidden: [[769, 534, 1243, 697], [607, 692, 1282, 842], [607, 838, 1235, 957], [564, 953, 1286, 1278]],
  },
};

function rectangle([x, y, right, bottom]: Box, reveal: boolean): Fog {
  return { x, y, width: right - x, height: bottom - y, reveal };
}

// Pair crossings at pixel centres. Round outwards so even a partial pixel
// along a diagonal wall stays protected, without a translucent fringe.
function polygonMask({ outline }: Polygon): Fog[] {
  const rows: Fog[] = [];
  const ys = outline.map(([, y]) => y);
  const bottom = Math.max(...ys);
  for (let y = Math.min(...ys); y < bottom; y++) {
    const crossings: number[] = [];
    for (let i = 0; i < outline.length; i++) {
      const [ax, ay] = outline[i], [bx, by] = outline[(i + 1) % outline.length];
      if ((ay <= y) !== (by <= y)) crossings.push(ax + (y + 0.5 - ay) * (bx - ax) / (by - ay));
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i < crossings.length; i += 2) {
      rows.push(rectangle([Math.floor(crossings[i]), y, Math.ceil(crossings[i + 1]), y + 1], false));
    }
  }
  return rows;
}

function protect(shape: Shape) {
  if ('outline' in shape) return polygonMask(shape);
  if (shape.length === 4) return [rectangle(shape, false)];
  const [x, y, radius] = shape;
  return fogStroke('brush', [{ x, y }], radius * 2, false, undefined, 2888, 1838);
}

export function exteriorFor(dm: string, player: string, width: number, height: number) {
  const plan = plans[dm];
  if (!plan || player !== plan.player || width !== 2888 || height !== 1838) return;
  const roofs = plan.roofs?.map(({ dx, dy, footprint }) => ({ dx, dy, areas: footprint.flatMap(protect) }));
  // Subtract buildings on an isolated mask. Only positive strips reach the
  // scene, so applying the preset never re-covers a room the DM opened.
  const mask = [rectangle(plan.grounds, true), ...plan.hidden.flatMap(protect)];
  for (const roof of roofs ?? []) mask.push(...roof.areas);
  return { grounds: compactFog(mask, width, height), roofs };
}

export type Exterior = NonNullable<ReturnType<typeof exteriorFor>>;

export function paintPlayerRooms(layer: HTMLCanvasElement, player: ImageBitmap | undefined,
  scene: Scene, exterior?: Exterior) {
  const roofs = scene.roof && player && exterior?.roofs;
  if (!roofs) return paintRooms(layer, player, scene.fog, scene.scale);
  // Replay covers first so they restore the roof. A fully covered board
  // stays completely dark. Roof pixels never count as visibility for tokens.
  const lit = compactFog(scene.fog, layer.width, layer.height);
  paintRooms(layer, player, lit, scene.scale, lit.length ? roofs : undefined);
}
