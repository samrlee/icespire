type SceneMotionListener = (enabled: boolean) => void;

const storageKey = 'icespire-scene-motion';
const listeners = new Set<SceneMotionListener>();
let media: MediaQueryList | undefined;
let storage: Storage | undefined;
let paused = false;

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (typeof preference.addEventListener === 'function') media = preference;
  try {
    storage = window.localStorage;
    paused = storage.getItem(storageKey) === 'paused';
  } catch { storage = undefined; }
}

/** The OS preference always wins; an explicit pause survives page visits. */
export function isSceneMotionEnabled(): boolean {
  return !!media && !media.matches && !paused;
}

/** Subscribe to changes; read the initial value with isSceneMotionEnabled(). */
export function subscribeSceneMotion(listener: SceneMotionListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

let enabled = isSceneMotionEnabled();
const wrapper = typeof document === 'undefined' ? null
  : document.querySelector<HTMLElement>('[data-scene-motion-preference]');
const checkbox = wrapper?.querySelector<HTMLInputElement>('[data-scene-motion-toggle]');
const description = wrapper?.querySelector<HTMLElement>('[data-scene-motion-description]');

function update(): void {
  const next = isSceneMotionEnabled();
  if (checkbox && media) {
    checkbox.checked = next;
    checkbox.disabled = media.matches;
    if (description) description.hidden = !media.matches;
    if (media.matches && description?.id) checkbox.setAttribute('aria-describedby', description.id);
    else checkbox.removeAttribute('aria-describedby');
    wrapper!.hidden = false;
  }
  if (next !== enabled) {
    enabled = next;
    for (const listener of [...listeners]) listener(next);
  }
}

if (media) {
  media.addEventListener('change', update);
  window.addEventListener('storage', event => {
    if (!storage || event.storageArea !== storage || (event.key !== storageKey && event.key !== null)) return;
    paused = event.key === storageKey && event.newValue === 'paused';
    update();
  });
  checkbox?.addEventListener('change', () => {
    paused = !checkbox.checked;
    try {
      if (paused) storage?.setItem(storageKey, 'paused');
      else storage?.removeItem(storageKey);
    } catch { /* The choice still applies to this page when storage is blocked. */ }
    update();
  });
  update();
}
