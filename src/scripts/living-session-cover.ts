// The image is the default. Effects and controls are progressively enhanced;
// no timers, persistence, media downloads, or canvas rendering are needed.
for (const cover of document.querySelectorAll<HTMLElement>('[data-living-cover]')) {
  const button = cover.querySelector<HTMLButtonElement>('.living-cover-toggle');
  const label = button?.querySelector<HTMLElement>('[data-cover-motion-label]');
  if (!button || !label || !('IntersectionObserver' in window)) continue;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let manualPause = false;
  let reducedConsent = false;
  let inView = false;
  let pageActive = true;

  const update = () => {
    const permitted = !reduced.matches || reducedConsent;
    const wantsMotion = !manualPause && permitted;
    const playing = wantsMotion && inView && !document.hidden && pageActive;
    cover.dataset.motionState = !permitted ? 'static' : playing ? 'playing' : 'paused';
    cover.toggleAttribute('data-motion-consent', reducedConsent);
    cover.dataset.motionIntent = wantsMotion ? 'play' : 'pause';
    label.textContent = manualPause ? 'Resume animation' : permitted ? 'Pause animation' : 'Play animation';
  };

  const observer = new IntersectionObserver(entries => {
    inView = entries.some(entry => entry.isIntersecting);
    update();
  }, { threshold: 0 });
  observer.observe(cover);

  button.addEventListener('click', () => {
    if (manualPause || (reduced.matches && !reducedConsent)) {
      manualPause = false;
      reducedConsent = reduced.matches;
    } else {
      manualPause = true;
      reducedConsent = false;
    }
    update();
  });
  reduced.addEventListener('change', () => {
    // A new OS preference takes effect immediately. A deliberate pause is
    // independent of it, and survives changes in either direction.
    reducedConsent = false;
    update();
  });
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => { pageActive = false; update(); });
  window.addEventListener('pageshow', () => { pageActive = true; update(); });

  cover.setAttribute('data-motion-enhanced', '');
  button.hidden = false;
  update();
}
