// One cut shared by the static illustration and the live rotation. Rotate
// about the gem's axis before tipping it toward the reader. Larger z is nearer.
type Point = { x: number; y: number; z: number };

export function facets(angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  function project(a: number, radius: number, height: number): Point {
    const u = 216 * radius * Math.cos(a), v = 176 * radius * Math.sin(a);
    const x = c*u - s*v;
    const depth = s*u + c*v;
    const y = height * .951 + depth * .309;
    return {
      x: Math.round(475 + x*.978 - y*.208),
      y: Math.round(216 + y*.978 + x*.208),
      z: depth * .951 - height * .309,
    };
  }
  const octagon = (radius: number, height: number, offset = 0) =>
    Array.from({ length: 8 }, (_, i) => project(i * Math.PI/4 + offset, radius, height));
  const table = octagon(.52, -93);
  const crown = octagon(.78, -61, Math.PI/8);
  const edge = octagon(1, 0);
  const base = octagon(1, 7);
  const tip = project(0, 0, 195);
  const pieces: { points: string; fill: string; depth: number; }[] = [];
  function face(points: Point[], light: number, warm = false) {
    const level = Math.max(0, Math.min(1, light));
    const channels = warm
      ? [12 + 243*level, 46 + 193*level, 36 + 158*level]
      : [1 + 40*level**3, 22 + 203*level, 16 + 126*level];
    pieces.push({
      points: points.map(({ x, y }) => x + ',' + y).join(' '),
      fill: 'rgb(' + channels.map(n => Math.round(n)).join(',') + ')',
      depth: points.reduce((sum, p) => sum + p.z, 0) / points.length,
    });
  }
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const a = angle + (i+.5)*Math.PI/4;
    const gleam = Math.max(0, Math.cos(a-2.18)) ** 12;
    const light = .22 + .12*Math.sin(3*a+i) + .07*Math.cos(a);
    face([table[i], table[j], crown[i]], light + .22*gleam);
    face([table[i], crown[i], edge[i]], light*.52 + .79*gleam, true);
    face([table[j], crown[i], edge[j]], light*1.2);
    face([edge[i], edge[j], crown[i]], light*.76 + .77*gleam, true);
    face([edge[i], edge[j], base[j], base[i]], light + .22);

    // Split the pavilion into long reflections running down to the point.
    const flash = .46 * Math.max(0, Math.cos(3*a + 1.05)) ** 6;
    const seam = {
      x: Math.round(.38*tip.x + .31*(base[i].x + base[j].x)),
      y: Math.round(.38*tip.y + .31*(base[i].y + base[j].y)),
      z: .38*tip.z + .31*(base[i].z + base[j].z),
    };
    face([base[i], base[j], seam], light * .61 + flash*.21);
    for (const side of [base[i],base[j]]) {
      const t = side === base[i] ? .46 : .23;
      const split = {
        x: Math.round(side.x*(1-t) + tip.x*t),
        y: Math.round(side.y*(1-t) + tip.y*t),
        z: side.z*(1-t) + tip.z*t,
      };
      face([side, seam, split], light * .28 + flash*t);
      face([split, seam, tip], light*t + flash*3*t);
    }
  }
  face(table, .15 + .09*Math.sin(2*angle), true);

  // The reflected flame follows the nearest ridge. Fade it completely
  // before the next ridge comes into view.
  const increment = Math.PI/4;
  const index = (2.02 - angle) / increment - .5;
  const vertex = project((Math.round(index)+.5)*increment, .78, -61);
  const highlight = Math.cos(index*Math.PI) ** 6;
  return {
    pieces: pieces.sort((a,b) => a.depth - b.depth),
    reflection: `translate(${vertex.x} ${vertex.y}) scale(${highlight.toFixed(3)})`,
  };
}
