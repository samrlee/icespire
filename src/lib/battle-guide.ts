import { distance, visible, type Camera, type Scene, type Token } from './battle-scene';

const entry = { x: 180, y: 180, width: 360, height: 360, reveal: true };
const start = { x: 270, y: 330 };
const ambush = { x: 870, y: 330 };
const tasks = [
  'Reveal the first room',
  'Place a hero',
  'Move across the grid',
  'Set an ambush',
  'Check the player screen',
];

const get = (id: string) => document.getElementById('battle-' + id)!;
const action = get('guide-action');

export function setupTutorialLink() {
  const copy = get('copy');
  const label = copy.querySelector('span')!;
  const input = get('url') as HTMLInputElement;
  const link = get('tutorial-link') as HTMLAnchorElement;
  let timer: number;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.href);
      label.textContent = 'Tutorial link copied';
      clearTimeout(timer);
      timer = window.setTimeout(() => label.textContent = 'Copy tutorial link', 2400);
    } catch {
      input.value = link.href;
      input.hidden = false;
      input.select();
    }
  };
}

// A lesson watches the actual practice scene. There is no second editor or
// tutorial save file. Show me performs a sample action on that same scene.
export class BattleGuide {
  step = 0;
  done = false;
  private origin?: Token;
  private previewed = false;

  next(scene: Scene) {
    this.step++;
    this.done = false;
    if (this.step === 2) this.origin = structuredClone(scene.tokens.find(t => t.party && visible(t, scene.fog)));
  }

  private destination() {
    const { x, y } = this.origin ?? start;
    return { x: x + (x > 360 ? -180 : 180), y };
  }

  demonstrate(scene: Scene, firstParty: string) {
    if (this.step === 0) scene.fog.push(entry);
    if (this.step === 1 || this.step === 2) {
      const party = this.origin?.party ?? firstParty;
      const where = this.step === 1 ? start : this.destination();
      if (!visible({ ...where, hidden: false }, scene.fog)) {
        scene.fog.push({ x: where.x - 30, y: where.y - 30, width: 60, height: 60, reveal: true });
      }
      scene.tokens = scene.tokens.filter(t => t.party !== party);
      scene.tokens.push({ ...this.origin, ...where, hidden: false, party });
    }
    if (this.step === 3) {
      scene.fog.push({ x: 720, y: 120, width: 360, height: 480, reveal: false });
      scene.tokens.push({ ...ambush, enemy: scene.nextEnemy++, hidden: false });
    }
  }

  update(scene: Scene, preview: boolean, mode: string) {
    const hero = scene.tokens.find(t => t.party && visible(t, scene.fog));
    const moved = this.origin && scene.tokens.find(t => t.party === this.origin?.party);
    const from = this.origin;
    const move = from && moved && (from.x !== moved.x || from.y !== moved.y) ? { start: from, end: moved } : null;
    const hiddenEnemy = scene.tokens.some(t => t.enemy && !visible(t, scene.fog));
    if (this.step === 4 && preview) this.previewed = true;
    this.done = [visible({ ...start, hidden: false }, scene.fog), !!hero, !!move, hiddenEnemy, this.previewed][this.step];
    const tip = [
      scene.fog.length ? 'Choose Reveal and Tile area. Drag between the two gold dots to light the entire room.' :
        'Choose Reveal. With Tile area, drag from one gold dot to the other. Release to share the room. Esc cancels.',
      'Pick any party portrait, then tap a lit square in the first room. Try the gold ring.',
      'With Move, drag the hero toward the gold ring. Each square costs 5 feet, even diagonally.',
      'Choose Add enemy and tap the dark room on the right. Fog keeps the enemy out of sight.',
      'Select Player preview. Look for the hero, then check that the secret door and hidden enemy are gone.',
    ][this.step];
    const result = [
      'Only you see the gold S. Try Tile path for corridors, Brush for curves or Free box for exact edges. Cover puts fog back.',
      'Select the hero to resize it or choose Group to move several heroes together. Try Names or Initials beside Party.',
      move && scene.scale ? distance(move, scene.scale) + '. Select a token and try Plan move to measure around corners. Ping marks a lit spot on the TV.' :
        'Use Measure to plan a move without moving a token.',
      'Dashed rings mark hidden tokens. Select one to set its size or HP and conditions. Try Measure → Spell for a private area check.',
      'Ready to play. Use Open player view and cast just that tab, or move it to an extended display. The official picker contains spoilers.',
    ][this.step];

    const count = this.step + 1;
    const text = (id: string, value: string) => {
      if (get(id).textContent !== value) get(id).textContent = value;
    };
    text('step', 'Step ' + count + ' of ' + tasks.length);
    text('task', (this.done ? '✓ ' : '') + tasks[this.step]);
    text('prompt', this.done ? result : preview ? 'Select Back to DM to continue practicing.' : tip);
    text('guide-action', !this.done ? 'Show me' : this.step === 4 ? 'Choose official map' : 'Next');
    action.classList.toggle('battle-primary', this.done);
    document.querySelectorAll('.battle-progress i').forEach((mark, i) => mark.toggleAttribute('data-lit', i < count));

    clearHighlights();
    if (this.done) return;
    const selector = preview ? '#battle-preview' : [
      '[data-tool="reveal"]', '.battle-party', '[data-tool="move"]', '#battle-enemy', '#battle-preview',
    ][this.step];
    if ((this.step !== 1 && this.step !== 3) || mode !== 'place') {
      document.querySelector(selector)?.setAttribute('data-guide-target', '');
    }
  }

  // Draw last, only on the DM canvas. The TV, monitor and preview never get
  // these marks, even when the DM changes the camera or enters blackout.
  draw(board: HTMLCanvasElement, camera: Camera) {
    if (this.done || this.step === 4) return;
    const ctx = board.getContext('2d')!;
    ctx.save();
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    ctx.shadowColor = '#080b0e';
    ctx.shadowBlur = 6;
    ctx.lineWidth = 4;
    ctx.fillStyle = ctx.strokeStyle = '#ffda89';
    if (this.step === 0) {
      const { x, y, width, height } = entry;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(x, y, width, height);
      // Aim at the centres of the two corner tiles, away from the grid lines.
      for (const [cx, cy] of [[x + 30, y + 30], [x + width - 30, y + height - 30]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const { x, y } = this.step === 1 ? start : this.step === 2 ? this.destination() : ambush;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function clearHighlights() {
  document.querySelector('[data-guide-target]')?.removeAttribute('data-guide-target');
}
