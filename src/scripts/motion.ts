// The head sets the effective mode before first paint. Check the system
// preference too, including while a device setting change is in flight.
export function currentMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'off' : document.documentElement.dataset.motion ?? 'full';
}

export const minimizeMotion = () => currentMotion() !== 'full';
