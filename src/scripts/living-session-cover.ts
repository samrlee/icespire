// The base painting never moves or changes. These treatments animate only source
// pixels behind local masks, or dust inside an existing painted light beam.
import { isSceneMotionEnabled, subscribeSceneMotion } from './scene-motion-preference';

for (const cover of document.querySelectorAll<HTMLElement>('[data-scene-motion]')) {
  const image = cover.querySelector<HTMLImageElement>(':scope > img');
  if (!image || typeof window.IntersectionObserver !== 'function' || typeof image.animate !== 'function' || typeof image.decode !== 'function') continue;
  const print = window.matchMedia('print');
  const effects = cover.querySelector<SVGSVGElement>('.scene-motion-effects')!;
  const animations: Animation[] = [];
  const nativeAnimations = [...effects.querySelectorAll<SVGAnimationElement>('[data-scene-native]')];
  const nativeSupported = nativeAnimations.length === 0 || typeof effects.pauseAnimations === 'function';
  let nativeStarted = false;
  if (nativeAnimations.length && nativeSupported) { effects.pauseAnimations(); effects.setCurrentTime(0); }
  let ready = false;
  let inView = false;
  let pageActive = true;

  const prepare = () => {
    if (animations.length) return;
    if (cover.dataset.sceneKind === 'dust') {
      for (const [index, mote] of [...effects.querySelectorAll('[data-scene-mote]')].entries()) {
        const dx = -78 - index % 4 * 18;
        const dy = index % 3 === 0 ? -84 : 110 + index % 4 * 20;
        const animation = mote.animate([
          { transform: 'translate(0px, 0px)', opacity: 0 },
          { transform: `translate(${dx * .13}px, ${dy * .13}px)`, opacity: index % 4 === 0 ? .55 : .36, offset: .13 },
          { transform: `translate(${dx * .72}px, ${dy * .72}px)`, opacity: index % 4 === 0 ? .4 : .26, offset: .72 },
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
        ], { duration: 10500 + index % 5 * 1300, iterations: Infinity, easing: 'linear' });
        animation.currentTime = index * 1137;
        animations.push(animation);
      }
    }
  };
  const update = () => {
    const enabled = isSceneMotionEnabled() && !print.matches && nativeSupported;
    const playing = enabled && ready && inView && pageActive && !document.hidden;
    if (playing) {
      prepare();
      if (nativeAnimations.length && !nativeStarted) {
        effects.pauseAnimations();
        effects.setCurrentTime(0);
        for (const animation of nativeAnimations) animation.beginElement();
        nativeStarted = true;
      }
    }
    if (nativeAnimations.length && nativeSupported) playing ? effects.unpauseAnimations() : effects.pauseAnimations();
    for (const animation of animations) playing ? animation.play() : animation.pause();
    cover.dataset.motionState = !enabled || !ready ? 'static' : playing ? 'playing' : 'paused';
  };
  const syncSource = async () => {
    try {
      await image.decode();
      for (const copy of effects.querySelectorAll<SVGImageElement>('[data-source-pixels]')) copy.setAttribute('href', image.currentSrc);
      ready = true;
      update();
    } catch { ready = false; update(); }
  };
  const observer = new IntersectionObserver(entries => {
    inView = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .15);
    update();
  }, { threshold: [0,.15] });
  observer.observe(cover);
  subscribeSceneMotion(update);
  print.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => { pageActive = false; update(); });
  window.addEventListener('pageshow', () => { pageActive = true; update(); });
  image.addEventListener('load', syncSource);
  void syncSource();
}
