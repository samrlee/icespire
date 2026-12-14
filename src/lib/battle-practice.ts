// Original practice dungeon. Each flagstone is a 60 px square on the same
// 20 × 12 grid used for snapping, measurement and the tutorial.
export async function practiceBoard() {
  const board = document.createElement('canvas');
  board.width = 1200;
  board.height = 720;
  const ctx = board.getContext('2d')!;
  ctx.lineJoin = ctx.lineCap = 'round';
  let seed = 129;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  function draw(path: Path2D, fill: string, stroke?: string, width = 1) {
    ctx.fillStyle = fill;
    ctx.fill(path);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }
  function glow(x: number, y: number, radius: number, color: string) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, 'transparent');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Chipped rock around the two halls and the narrow connecting passage.
  ctx.fillStyle = '#101b28';
  ctx.fillRect(0, 0, board.width, board.height);
  for (let i = 0; i < 850; i++) {
    const x = random() * board.width;
    const y = random() * board.height;
    const rock = new Path2D();
    const size = 10 + random() * 42;
    for (let j = 0; j < 6; j++) {
      const a = (j + random() / 2) * Math.PI / 3;
      rock.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size * 0.7);
    }
    ctx.globalAlpha = 0.06 + 0.47 * random();
    draw(rock, random() > 0.6 ? '#25374a' : '#162739', '#091323', 3);
  }
  ctx.globalAlpha = 1;
  const floor = new Path2D('M60 300H180V180H540V300H720V180L780 120H1020L1080 180' +
    'V540L1020 600H780L720 540V420H540V540H180V420H60Z');
  ctx.shadowColor = '#030915';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 13;
  draw(floor, '#152336', '#080f19', 70);
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  draw(floor, '#182431', '#586375', 59);
  draw(floor, '#182431', '#364051', 52);
  ctx.lineCap = 'butt';
  ctx.setLineDash([3, 36]);
  draw(floor, '#182431', '#111c29', 59);
  ctx.setLineDash([]);
  draw(floor, '#182431', '#131e2d', 9);

  ctx.save();
  ctx.clip(floor);
  for (let x = 0; x < board.width; x += 60) {
    for (let y = 0; y < board.height; y += 60) {
      if (!ctx.isPointInPath(floor, x + 30, y + 30)) continue;
      ctx.save();
      ctx.translate(x, y);
      const cut = () => 3 + random() * 8;
      const tile = new Path2D(`M${cut()} 2H${60 - cut()}L58 ${cut()}V${60 - cut()}` +
        `L${60 - cut()} 58H${cut()}L2 ${60 - cut()}V${cut()}Z`);
      draw(tile, `hsl(211 13% ${48 + random() * 11}%)`, '#d6e7ee77');
      draw(new Path2D('M4 49L10 55H51L56 50V13L58 49L51 58H10Z'), '#06152655');
      if (random() < 0.23) {
        if (random() < 0.5) {
          ctx.translate(60, 60);
          ctx.rotate(Math.PI);
        }
        ctx.translate(random() * 35, 0);
        ctx.scale(random() > 0.5 ? 1 : 0.52, 0.45 + random() * 0.8);
        draw(new Path2D('M3 2L13 16L11 21L25 39L9 22L10 16L1 2Z'), '#16222d88');
      }
      ctx.restore();
    }
  }
  // Steps entering from the west.
  for (let x = 60; x < 180; x += 15) {
    ctx.fillStyle = `hsl(211 14% ${(x - 60) / 3 + 16}%)`;
    ctx.fillRect(x, 300, 14, 120);
    ctx.fillStyle = '#c5cfd780';
    ctx.fillRect(x + 11, 300, 3, 120);
  }

  // Brass star inlaid in the eastern hall.
  ctx.save();
  ctx.translate(900, 360);
  const inlay = new Path2D('M0 -133 L24 -57 L0 0 L-24 -57Z');
  for (let i = 0; i < 8; i++) {
    draw(inlay, '#eed79930', '#57412999', 2);
    draw(new Path2D('M0 -125L21 -57L0 -5Z'), '#513d2677');
    ctx.rotate(Math.PI / 4);
  }
  for (const radius of [142, 151]) {
    const ring = new Path2D();
    ring.arc(0, 0, radius, 0, 2 * Math.PI);
    draw(ring, 'transparent', '#dec89695', 3);
  }
  ctx.restore();

  // Fine texture on the stone in both rooms.
  for (let i = 0; i < 12000; i++) {
    ctx.fillStyle = random() > 0.5 ? '#ffefd918' : '#090e1d20';
    ctx.fillRect(random() * board.width, random() * board.height, 1 + random() * 3, random() * 2);
  }
  ctx.shadowColor = '#020813';
  ctx.shadowBlur = 34;
  draw(floor, 'transparent', '#111b28', 12);
  ctx.restore();

  // Sconces sit outside the play area, leaving the middle rows clear.
  for (const [x, y] of [[225, 168], [225, 552], [551, 263], [551, 457],
    [708, 263], [708, 457], [990, 108], [990, 612], [1092, 360]]) {
    ctx.save();
    ctx.translate(x, y);
    draw(new Path2D('M-25 -18L-18 -25H18L25 -18V18L18 25H-18L-25 18Z'), '#384557', '#101824', 4);
    const brazier = new Path2D();
    brazier.arc(0, 0, 17, 0, 2 * Math.PI);
    draw(brazier, '#211717', '#978164', 3);
    ctx.globalCompositeOperation = 'screen';
    glow(0, 0, 155, '#ef7219b3');
    glow(0, 0, 52, '#ff8c17');
    ctx.rotate(random() * Math.PI);
    draw(new Path2D('M-11 5L-7 -11L-2 -5L5 -17L11 3L3 11L-6 10Z'), '#ffdb65');
    glow(0, 0, 14, '#fffde0');
    ctx.restore();
  }
  // Capture the clean player floor before adding the DM's secret door.
  const player = await createImageBitmap(board);
  ctx.translate(450, 206);
  draw(new Path2D('M0 -23 L23 0 L0 23 L-23 0 Z'), '#141a20', '#ffda89', 3);
  ctx.fillStyle = '#ffda89';
  ctx.font = 'bold 25px serif';
  ctx.textAlign = 'center';
  ctx.fillText('S', 0, 8);
  return { dm: await createImageBitmap(board), player };
}
