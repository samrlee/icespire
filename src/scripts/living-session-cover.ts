// A short camera move on the painting, once per document visit. The ordinary
// responsive image is the complete fallback; the final camera crop stays still.
for (const cover of document.querySelectorAll<HTMLElement>('[data-living-cover="camera"]')) {
  const image = cover.querySelector<HTMLImageElement>(':scope > img');
  if (!image || typeof window.IntersectionObserver !== 'function' || typeof image.animate !== 'function' || typeof image.decode !== 'function') continue;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const print = window.matchMedia('print');
  // A visit begun with reduced motion stays still, even if the preference is
  // later relaxed. There is no delayed surprise or replay control.
  if (reduced.matches || print.matches) continue;

  let decoded = false;
  let inView = false;
  let pageActive = true;
  let settled = false;
  let animation: Animation | undefined;
  const finalTransform = 'scale(1.06) translate(-1%, 1.5%)';

  const settle = (state: 'finished' | 'static') => {
    settled = true;
    image.style.transform = state === 'finished' ? finalTransform : '';
    animation?.cancel();
    animation = undefined;
    cover.dataset.motionState = state;
    observer.disconnect();
  };
  const update = () => {
    if (reduced.matches || print.matches) { settle('static'); return; }
    if (settled) return;
    const visible = inView && !document.hidden && pageActive;
    if (!decoded || (!animation && !visible)) {
      cover.dataset.motionState = 'waiting';
      return;
    }
    if (!animation) {
      // Glide one way from the original framing to a modest camera crop.
      // Translation never exceeds the extra image margin supplied by scale,
      // so the clipped frame has no uncovered edges at any point.
      animation = image.animate([
        { transform: 'none' },
        { transform: finalTransform },
      ], { duration: 4200, iterations: 1, fill: 'forwards', easing: 'ease-in-out' });
      animation.addEventListener('finish', () => {
        if (!settled && !reduced.matches && !print.matches) settle('finished');
      }, { once: true });
    }
    if (visible) {
      animation.play();
      cover.dataset.motionState = 'playing';
    } else {
      animation.pause();
      cover.dataset.motionState = 'paused';
    }
  };

  const observer = new IntersectionObserver(entries => {
    inView = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .15);
    update();
  }, { threshold: [0, .15] });
  observer.observe(cover);

  reduced.addEventListener('change', update);
  print.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => { pageActive = false; update(); });
  window.addEventListener('pageshow', () => { pageActive = true; update(); });
  cover.dataset.motionState = 'waiting';

  // Decode before moving the artwork; failed image loads retain the ordinary
  // image fallback rather than animating an empty placeholder.
  image.decode().then(() => { decoded = true; update(); }, () => settle('static'));
}
