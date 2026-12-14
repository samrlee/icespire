import { url } from '../utils/url';

const get = (id: string) => document.getElementById('battle-' + id)!;
const playerPath = url('/battle-map/display/');
type Still = { image: HTMLCanvasElement; legend: string; message: string };

// The monitor and TV receive only the player rendering. Freeze captures the
// exact public frame (including its scale), never the DM or preview canvas.
export class BattleDisplay {
  private player: Window | null = null;
  private timeout?: number;
  private screen?: HTMLCanvasElement;
  private legend?: HTMLElement;
  private waiting?: HTMLElement;
  private frozen?: Still;
  private blackout = false;
  private readonly monitor = document.querySelector<HTMLCanvasElement>('#battle-monitor canvas')!;
  private readonly observer: ResizeObserver;

  get paused() { return this.blackout || !!this.frozen; }

  constructor(private board: HTMLCanvasElement, private refresh: () => void, private redraw: () => void, private clearPointer: () => void) {
    this.observer = new ResizeObserver(() => {
      if (!get('workspace').hidden) redraw();
    });
    this.observer.observe(board);

    const help = get('tv') as HTMLDialogElement;
    get('help').onclick = () => help.showModal();
    get('tv-open').onclick = get('project').onclick = () => this.open();
    get('blackout').onclick = () => {
      this.blackout = !this.blackout;
      refresh();
    };
    get('freeze').onclick = () => {
      if (this.blackout || !this.screen || !this.legend || !this.waiting) return;
      if (this.frozen) this.frozen = undefined;
      else this.freeze();
      refresh();
    };
    window.addEventListener('message', event => {
      if (!this.player || this.player.closed || event.source !== this.player ||
          event.origin !== location.origin || event.data !== 'icespire:display-ready') return;
      // The same WindowProxy survives navigation. A queued ready message
      // may belong to a document that has already been replaced.
      const doc = this.playerDocument();
      const screen = doc?.querySelector<HTMLCanvasElement>('canvas[data-display-ready]');
      const legend = doc?.getElementById('legend');
      const waiting = doc?.getElementById('waiting');
      if (!screen || !legend || !waiting || screen === this.screen) return;
      this.detach();
      this.screen = screen;
      this.legend = legend;
      this.waiting = waiting;
      screen.width = board.width;
      screen.height = board.height;
      screen.hidden = false;
      this.observer.observe(screen);
      this.player.addEventListener('pagehide', () => {
        if (this.screen !== screen) return;
        // A reload can rejoin automatically. Stop presenting until the
        // replacement document has identified its own display canvas.
        this.connecting();
      }, { once: true });
      refresh();
    });
    window.setInterval(() => {
      if (!this.player) return;
      if (this.player.closed) {
        this.disconnect();
        refresh();
      } else if (this.screen && !this.connected()) {
        this.connecting();
      } else if (!this.screen && this.leftDisplay()) {
        this.failed();
      }
    }, 1000);
    window.addEventListener('pagehide', () => {
      // Never close a tab that the user has since taken elsewhere.
      const display = this.connected() ? this.player : null;
      if (display && this.screen) this.screen.width = 1;
      this.disconnect();
      display?.close();
    });
  }

  private playerDocument() {
    try {
      const doc = this.player?.document;
      if (doc?.location.pathname === playerPath) return doc;
    } catch { /* The player tab has left this origin. */ }
  }

  private leftDisplay() {
    try {
      return this.player?.location.href !== 'about:blank' && !this.playerDocument();
    } catch { return true; }
  }

  private connected() {
    return this.screen?.isConnected && this.screen.ownerDocument === this.playerDocument();
  }

  private detach() {
    clearTimeout(this.timeout);
    if (this.screen) this.observer.unobserve(this.screen);
    this.screen = this.legend = this.waiting = undefined;
  }

  private disconnect() {
    // Closing or reloading the tab must never end a private setup.
    this.detach();
    this.player = null;
  }

  private failed() {
    this.disconnect();
    get('alert').textContent = 'Player tab disconnected. Check your connection and open player view again.';
    this.refresh();
  }

  private connecting() {
    this.detach();
    this.timeout = window.setTimeout(() => this.failed(), 8000);
    this.refresh();
  }

  private open() {
    get('alert').textContent = '';
    if (!this.player || this.player.closed || !this.connected()) {
      this.disconnect();
      this.player = window.open(playerPath, '_blank');
      if (!this.player) {
        get('alert').textContent = 'Allow pop-ups for this site, then open player view again.';
        this.refresh();
        return;
      }
      this.connecting();
    }
    this.player.focus();
  }

  pause() {
    if (this.player || this.frozen) this.blackout = true;
  }

  freeze() {
    if (this.paused || !this.player) return;
    if (!this.screen || !this.legend || !this.waiting || !this.connected()) {
      // A player tab that is still connecting has no safe frame to hold.
      this.pause();
      return;
    }
    this.clearPointer();
    this.redraw();
    const image = document.createElement('canvas');
    image.width = this.screen.width;
    image.height = this.screen.height;
    image.getContext('2d', { alpha: false })!.drawImage(this.screen, 0, 0);
    this.frozen = { image, legend: this.legend.textContent, message: this.waiting.textContent };
  }

  changeMap() {
    this.pause();
    this.frozen = undefined;
    const { width, height } = this.board;
    const ratio = Math.min(360 / width, 220 / height);
    this.monitor.width = Math.max(1, Math.round(width * ratio));
    this.monitor.height = Math.max(1, Math.round(height * ratio));
    if (this.screen) {
      this.screen.width = width;
      this.screen.height = height;
    }
  }

  draw(drawLive: (target: HTMLCanvasElement) => void) {
    if (this.blackout || this.frozen) return;
    drawLive(this.monitor);
    if (this.screen && this.connected()) drawLive(this.screen);
  }

  private drawStill(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false })!;
    if (this.blackout) {
      ctx.fillStyle = '#080b0e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (this.frozen) {
      ctx.drawImage(this.frozen.image, 0, 0, canvas.width, canvas.height);
    }
  }

  sync(gridNote: string, message: string, inLibrary: boolean, preview: boolean) {
    const { blackout, frozen, screen } = this;
    if (blackout || frozen) {
      this.drawStill(this.monitor);
      if (screen) this.drawStill(screen);
    }
    if (this.legend) this.legend.textContent = blackout ? '' : frozen?.legend ?? gridNote;
    if (this.waiting) this.waiting.textContent = blackout ? 'Paused' : frozen?.message ?? message;
    get('monitor-note').textContent = blackout ? 'Paused' : frozen ? 'TV frozen' : message ? 'Party sees fog' : 'Player preview';
    get('project').textContent = get('tv-open').textContent = screen ? 'Focus player tab' : 'Open player view';
    get('blackout').hidden = !screen;
    get('blackout').setAttribute('aria-pressed', String(blackout));
    get('blackout').textContent = blackout ? 'End blackout' : 'Blackout';
    get('freeze').hidden = !screen || blackout;
    get('freeze').setAttribute('aria-pressed', String(!!frozen));
    get('freeze').textContent = frozen ? 'Go live' : 'Freeze TV';
    get('freeze').title = frozen ? 'Send the current player view to the TV' : 'Keep the last player view on the TV while you edit';
    get('feedback').hidden = inLibrary && !screen;
    get('feedback').toggleAttribute('data-live', !!screen && !blackout && !frozen);
    get('feedback').toggleAttribute('data-paused', blackout || !!frozen);
    get('live').textContent = this.status(inLibrary, preview);
  }

  private status(inLibrary: boolean, preview: boolean) {
    if (!this.screen) {
      if (this.player) return 'Connecting player tab…';
      if (this.blackout || this.frozen) return 'TV disconnected · Reopen player view to continue the paused presentation.';
      return 'Laptop only · Use TV setup for casting instructions.';
    }
    if (this.blackout) {
      if (inLibrary) return 'TV paused while you choose a map.';
      if (this.frozen) return 'TV paused · End blackout to return to the frozen image.';
      return preview ? 'TV paused · Only you see this preview.' : 'TV paused · Check Player preview, then choose End blackout.';
    }
    if (this.frozen) return preview ? 'TV frozen · Go live to share this preview.' :
      'TV frozen · Players see the last frame. Check Player preview before going live.';
    return 'Live · Cast only the player tab, or move it to your TV.';
  }
}
