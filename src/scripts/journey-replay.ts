import type { MapViewer } from './map-viewer';

interface ReplayControls {
  svg: SVGSVGElement;
  viewer: MapViewer;
  range: HTMLInputElement;
  playBtn: HTMLElement;
  legs: SVGGElement[];
  hereAnchor: HTMLElement | null;
  applyScrub: (index: number, replay: boolean) => { session: number; hereX?: number; hereY?: number } | undefined;
}

// Each journey segment already has its own published curve. Never interpolate
// between stops: a gap can represent a deliberately withheld part of the route.
export function initJourneyReplay({
  svg, viewer, range, playBtn, legs, hereAnchor, applyScrub,
}: ReplayControls) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const playSymbol = playBtn.querySelector('path')!;
  const restart = document.getElementById('scrub-restart')!;
  const last = Number(range.max);
  const legTime = 1150;
  let frame = 0;
  let elapsed = 0;
  let previous = 0;
  let step: ReturnType<typeof prepare> | undefined;

  function setPlaying(playing: boolean) {
    const label = playing ? 'Pause the journey' : 'Play the journey';
    if (step) svg.dataset.replay = playing ? 'playing' : 'paused';
    playBtn.title = label;
    playBtn.setAttribute('aria-label', label);
    playBtn.setAttribute('aria-pressed', String(playing));
    playSymbol.setAttribute('d', playing ? 'M4 3 H7 V13 H4 Z M10 3 H13 V13 H10 Z' : 'M5 3 L13 8 L5 13 Z');
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    setPlaying(false);
  }

  function clearTrail() {
    for (const { leg, path, stop } of step?.segments ?? []) {
      leg.classList.remove('in-transit');
      path.style.removeProperty('stroke-dasharray');
      stop?.classList.remove('arrived');
    }
    step = undefined;
  }

  function endReplay() {
    if (!step) return;
    pause();
    clearTrail();
    svg.removeAttribute('data-replay');
    applyScrub(Number(range.value), false);
    // Manual scrubbing must still reach places outside the last shot.
    viewer.reset();
  }

  function prepare(index: number) {
    clearTrail();
    elapsed = 0;
    range.value = String(index);
    svg.dataset.replay = 'playing';
    const rung = applyScrub(index, true);
    const segments = legs.flatMap(leg => {
      if (Number(leg.dataset.session) !== rung?.session || motion.matches) return [];
      const path = leg.querySelector<SVGPathElement>('.leg')!;
      const length = path.getTotalLength();
      if (!length) return [];
      leg.classList.add('in-transit');
      path.style.strokeDasharray = `0 ${length + 1}`;
      const stop = svg.querySelector<SVGGElement>(`.map-marker[data-slug="${leg.dataset.end}"]`);
      return [{ leg, path, length, stop }];
    });

    // Frame all the curves in this session together so the camera stays
    // still as the marker walks a multi-stop or out-and-back route.
    const box = svg.viewBox.baseVal;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2, zoom: 1344 / box.width };
    let to = from;
    if (segments.length) {
      const bounds = segments.map(({ path }) => path.getBBox());
      const left = Math.min(...bounds.map(b => b.x));
      const right = Math.max(...bounds.map(b => b.x + b.width));
      const top = Math.min(...bounds.map(b => b.y));
      const bottom = Math.max(...bounds.map(b => b.y + b.height));
      to = {
        x: (left + right) / 2, y: (top + bottom) / 2,
        zoom: Math.min(3.5, 1344 / (right - left + 260), 1872 / (bottom - top + 180)),
      };
    } else if (motion.matches) {
      viewer.reset();
    } else if (rung?.hereX != null && rung.hereY != null) {
      to = { x: rung.hereX, y: rung.hereY, zoom: 3.5 };
    }
    const pan = motion.matches ? 0 : 600;
    const duration = segments.length ? pan + segments.length * legTime + 750 : 2200;
    return { segments, from, to, pan, duration, framed: !pan, rung };
  }

  function draw() {
    if (!step) return;
    const { segments, from, to, pan, rung } = step;
    if (!step.framed) {
      const mix = (1 - Math.cos(Math.PI * Math.min(1, elapsed / pan))) / 2;
      viewer.centerOn(from.x + (to.x - from.x) * mix, from.y + (to.y - from.y) * mix, from.zoom + (to.zoom - from.zoom) * mix);
      step.framed = elapsed >= pan;
    }
    const position = Math.max(0, (elapsed - pan) / legTime);
    for (const [i, { leg, path, stop, length }] of segments.entries()) {
      if (position < i) break;
      if (!leg.classList.contains('in-transit')) continue;
      const progress = Math.min(1, position - i);
      if (progress === 1) {
        leg.classList.remove('in-transit');
        path.style.removeProperty('stroke-dasharray');
        stop?.classList.add('arrived');
      } else {
        path.style.strokeDasharray = `${length * progress} ${length + 1}`;
      }
      const point = path.getPointAtLength(length * progress);
      if (progress === 1 && i === segments.length - 1 && rung?.hereX != null && rung.hereY != null) {
        // A disconnected final stop gets a cut, never an invented path.
        point.x = rung.hereX;
        point.y = rung.hereY;
      }
      hereAnchor?.setAttribute('transform', `translate(${point.x} ${point.y})`);
    }
  }

  function tick(now: number) {
    if (!step) return;
    if (previous) elapsed += now - previous;
    previous = now;
    if (elapsed >= step.duration) {
      const next = Number(range.value) + 1;
      if (next > last) return endReplay();
      step = prepare(next);
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function play() {
    if (!step) {
      if (svg.dataset.exploring === 'true') viewer.finishExploring(false);
      const current = Number(range.value);
      step = prepare(current === last ? 0 : current);
      draw();
    }
    setPlaying(true);
    frame = requestAnimationFrame(tick);
  }

  playBtn.addEventListener('click', () => frame ? pause() : play());
  restart.addEventListener('click', () => {
    endReplay();
    range.value = '0';
    play();
  });
  motion.addEventListener('change', endReplay);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', endReplay);
  document.getElementById('map-explore')?.addEventListener('click', endReplay);
  svg.addEventListener('pointerdown', () => {
    if (svg.dataset.exploring === 'true') endReplay();
  });
  svg.closest('.map-frame')?.querySelector('.map-controls')?.addEventListener('click', endReplay, true);
  svg.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || svg.dataset.exploring === 'true') endReplay();
  }, { capture: true, passive: true });
  svg.addEventListener('keydown', e => {
    if (svg.dataset.exploring === 'true' && e.key.startsWith('Arrow')) endReplay();
  }, true);
  return endReplay;
}
