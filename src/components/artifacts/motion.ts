const system = matchMedia('(prefers-reduced-motion: reduce)');

export function motion() {
  const preference = document.documentElement.dataset.motion;
  if (system.matches || preference === 'off') return 'off';
  return preference === 'subtle' ? 'subtle' : 'full';
}

export function finishOnChange(finish: () => void) {
  window.addEventListener('icespire:motion', finish);
  system.addEventListener('change', finish);
  window.addEventListener('pagehide', finish);
}
