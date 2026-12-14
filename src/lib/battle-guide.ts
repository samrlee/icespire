import { distance, visible, type Camera, type Point, type Scene, type Token } from './battle-scene';
import type { Cue } from './battle-demonstration';

const entry = { x: 180, y: 180, width: 360, height: 360, reveal: true };
const start = { x: 270, y: 330 };
const ambush = { x: 870, y: 330 };
const hidingPlace = { x: 330, y: 450 };
const tasks = [
  ['Reveal the first room', 'fog'],
  ['Place a hero', 'tokens'],
  ['Move across the grid', 'move'],
  ['Put an enemy in fog', 'visibility'],
  ['Hide an enemy in plain sight', 'visibility'],
  ['Check the player screen', 'tv'],
];

const get = (id: string) => document.getElementById('battle-' + id)!;
const action = get('guide-action');
const tool = (name: string) => document.querySelector<HTMLElement>('[data-tool="' + name + '"]')!;
const tileArea = document.querySelector<HTMLElement>('[data-fog="area"]')!;
const hide = get('ambush') as HTMLInputElement;
const lit = (point: Point, scene: Scene) => visible({ ...point, hidden: false }, scene.fog);

function text(id: string, value: string) {
  if (get(id).textContent !== value) get(id).textContent = value;
}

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

// The guide observes the practice encounter. A completed demonstration
// applies one edit to the same scene the DM uses for hands-on practice.
export class BattleGuide {
  step = 0;
  done = false;
  private origin?: Token;
  private previewed = false;
  get last() { return this.step === tasks.length - 1; }

  next(scene: Scene) {
    this.step++;
    this.done = false;
    if (this.step === 2) this.origin = structuredClone(scene.tokens.find(t => t.party && visible(t, scene.fog)));
  }

  private target() {
    if (this.step === 1) return start;
    if (this.step === 3) return ambush;
    if (this.step === 4) return hidingPlace;
    const { x, y } = this.origin ?? start;
    return { x: x + (x > 360 ? -180 : 180), y };
  }

  cues(scene: Scene, reveal: (start: Point, point: Point) => void, move: (hero: Token, point: Point) => void): Cue[] {
    const control = (control: HTMLElement) => ({ control });
    const tap = this.target();
    switch (this.step) {
      case 0: {
        const from = { x: 210, y: 210 };
        return [control(tool('reveal')), control(tileArea),
          { from, to: { x: 510, y: 510 }, drag: point => reveal(from, point) }];
      }
      case 1: return [control(document.querySelector<HTMLElement>('[data-party]')!), { tap }];
      case 2: {
        const from = scene.tokens.find(t => t.party === this.origin?.party) ?? this.origin!;
        return [control(tool('move')), { from, to: tap, drag: point => move(from, point) }];
      }
      case 3:
      case 4: {
        const change = hide.checked !== (this.step === 4);
        return [...(change ? [control(hide)] : []), control(get('enemy')), { tap }];
      }
      default: return [control(get('preview'))];
    }
  }

  commit(scene: Scene, firstParty: string) {
    if (this.step === 0) {
      scene.fog.push(entry);
      scene.lastReveal = entry;
      return;
    }
    const where = this.target();
    const reveal = this.step !== 3;
    if (lit(where, scene) !== reveal) {
      const area = { x: where.x - 30, y: where.y - 30, width: 60, height: 60, reveal };
      scene.fog.push(area);
      if (reveal) scene.lastReveal = area;
    }
    if (this.step === 1 || this.step === 2) {
      const party = this.origin?.party ?? firstParty;
      const hero = scene.tokens.find(t => t.party === party);
      if (hero) Object.assign(hero, where, { hidden: false });
      else scene.tokens.push({ ...this.origin, ...where, hidden: false, party });
    } else {
      scene.tokens.push({ ...where, enemy: scene.nextEnemy++, hidden: this.step === 4 });
    }
  }

  update(scene: Scene, preview: boolean, mode: string, placing: string | undefined, playing: boolean) {
    const hero = scene.tokens.find(t => t.party && visible(t, scene.fog));
    const moved = this.origin && scene.tokens.find(t => t.party === this.origin?.party);
    const from = this.origin;
    const move = from && moved && (from.x !== moved.x || from.y !== moved.y) ? { start: from, end: moved } : null;
    const inFog = scene.tokens.find(t => t.enemy && !t.hidden && !visible(t, scene.fog));
    const hidden = scene.tokens.find(t => t.enemy && t.hidden && lit(t, scene));
    if (this.last && preview) this.previewed = true;

    let squares = 0;
    if (this.step === 0) {
      for (let y = 210; y <= 510; y += 60) {
        for (let x = 210; x <= 510; x += 60) if (lit({ x, y }, scene)) squares++;
      }
    }
    this.done = [squares === 36, !!hero, !!move, !!inFog, !!hidden, this.previewed][this.step];

    let target: HTMLElement | undefined;
    let tip: string;
    switch (this.step) {
      case 0:
        if (mode !== 'reveal') {
          target = tool('reveal');
          tip = 'Choose Reveal to uncover part of the map for the party. Follow the gold highlights or select Show me to watch first.';
        } else if (!tileArea.hidden && tileArea.getAttribute('aria-pressed') !== 'true') {
          target = tileArea;
          tip = 'Choose Tile area to open whole squares together. Tile path paints a trail as you drag.';
        } else {
          tip = (squares ? squares + ' of 36 squares open. ' : '') +
            'Drag between the two gold dots. Release to share the room. Esc cancels the drag.';
        }
        break;
      case 1:
        if (!placing || placing === 'enemy') target = document.querySelector<HTMLElement>('[data-party]')!;
        tip = target ? 'Pick any portrait under Party, then tap the gold ring in the lit room.' :
          'Tap the gold ring to place your hero. The small player preview shows what the party can see.';
        break;
      case 2:
        if (mode !== 'move') target = tool('move');
        tip = 'With Move, drag your hero to the gold ring. Watch the distance as you drag. Moving a token never clears fog.';
        break;
      case 3:
      case 4: {
        const manual = this.step === 4;
        if (hide.checked !== manual) target = hide.closest('label')!;
        else if (placing !== 'enemy') target = get('enemy');
        const check = (manual ? 'Check' : 'Uncheck') + ' Place enemies hidden, then choose Add enemy. ';
        const instruction = target === get('enemy') ? 'Choose Add enemy. ' : target ? check : '';
        tip = instruction + (manual ? 'Place a second enemy on the gold ring in the lit room. Keep it secret even in the light.' :
          'Tap the gold ring in the dark room on the right. Fog alone will hide this enemy.');
        if (lit(this.target(), scene) !== manual) tip = (manual ? 'Reveal' : 'Cover') +
          ' the square under the ring first. Show me can set up that square for you.';
        break;
      }
      default:
        target = get('preview');
        tip = 'Select Player preview. Compare it with your map. Check the hero, the enemies and the gold secret door before sharing.';
    }

    const result = [
      'The gold S is a secret door only you can see. Cover puts fog back. Undo reverses your last edit.',
      'Select your hero to change Size for just that token. Use Names or Initials beside Party if portraits are hard to read.',
      (move && scene.scale ? distance(move, scene.scale) + '. ' : '') +
        'A diagonal costs one square on this grid. For corners, select a token and choose Plan move.',
      'Enemy ' + inFog?.enemy + ' is in fog. The blue lines mean revealing its centre square will make it visible. Try that, then Undo.',
      'Enemy ' + hidden?.enemy + ' has a crossed-out eye. It stays hidden on a lit square until you select it and choose Show token.',
      'To play, open the player view and cast only that tab. Keep the DM tab open. TV setup has instructions. The map picker contains spoilers.',
    ][this.step];

    const count = this.step + 1;
    const [title, topic] = tasks[this.step];
    text('step', 'Step ' + count + ' of ' + tasks.length);
    text('task', (this.done ? '✓ ' : '') + title);
    text('prompt', this.done ? result : preview ? 'Select Back to DM to continue practicing.' : tip);
    text('guide-action', playing ? 'Stop' : !this.done ? 'Show me' : this.last ? 'Choose official map' : 'Next');
    action.classList.toggle('battle-primary', !playing);
    get('guide-help').dataset.toolGuide = topic;
    document.querySelectorAll('.battle-progress i').forEach((mark, i) => mark.toggleAttribute('data-lit', i < count));

    clearHighlights();
    if (!this.done && !playing) (preview ? get('preview') : target)?.setAttribute('data-guide-target', '');
  }

  // Draw last, only on the DM canvas. The TV, monitor and preview never get
  // these marks, even when the DM changes the camera or enters blackout.
  draw(board: HTMLCanvasElement, camera: Camera) {
    if (this.done || this.last) return;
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
      const { x, y } = this.target();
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
