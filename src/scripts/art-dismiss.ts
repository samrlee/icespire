// Observe the native gesture without taking control of horizontal scrolling
// or pinch zoom. Only a clear downward start can move the sheet.
export function attachDismissGesture(dialog: HTMLDialogElement, track: HTMLElement) {
  const device = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => device.matches || ['off', 'subtle'].includes(document.documentElement.dataset.motion ?? '');
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1;
  let start: Touch | undefined;
  let dragging = false;
  let settling: Animation | undefined;

  function reset() {
    start = undefined;
    dragging = false;
    settling?.cancel();
    settling = undefined;
    dialog.style.removeProperty('transform');
    dialog.style.removeProperty('border-radius');
  }

  function release(dismiss: boolean) {
    start = undefined;
    dragging = false;
    if (!dialog.style.transform || still()) {
      reset();
      if (dismiss) dialog.close();
      return;
    }

    const end = dismiss
      ? { transform: 'translateY(100vh) scale(.91)', borderRadius: '24px', opacity: 0 }
      : { transform: 'translateY(0) scale(1)', borderRadius: '0px', opacity: 1 };
    const animation = dialog.animate([
      { transform: dialog.style.transform, borderRadius: dialog.style.borderRadius, opacity: 1 },
      end,
    ], {
      duration: dismiss ? 175 : 230,
      easing: dismiss ? 'ease-in' : 'cubic-bezier(.19, .9, .35, 1.12)',
      fill: 'forwards',
    });
    settling = animation;
    animation.onfinish = () => {
      if (settling !== animation) return;
      reset();
      if (dismiss) dialog.close();
    };
  }

  track.addEventListener('touchstart', event => {
    reset();
    if (event.touches.length === 1 && !zoomed()) start = event.touches[0];
  }, { passive: true });

  // A second finger may land outside the artwork, on the header or caption.
  dialog.addEventListener('touchstart', event => {
    if (event.touches.length > 1) reset();
  }, { passive: true });

  track.addEventListener('touchmove', event => {
    if (!start) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== start.identifier || zoomed()) return reset();
    const dx = Math.abs(touch.clientX - start.clientX);
    const dy = touch.clientY - start.clientY;
    if (!dragging) {
      if (Math.max(dx, Math.abs(dy)) < 8) return;
      if (dy <= dx * 2) return reset();
      dragging = true;
    }
    if (still()) return;
    const pull = Math.max(0, dy);
    const progress = Math.min(1, pull / 160);
    dialog.style.transform = `translateY(${pull}px) scale(${1 - .065 * progress})`;
    dialog.style.borderRadius = `${22 * progress}px`;
  }, { passive: true });

  track.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    if (event.touches.length || end.identifier !== start.identifier || zoomed()) return reset();
    const dy = end.clientY - start.clientY;
    release(dy > 80 && dy > Math.abs(end.clientX - start.clientX) * 2);
  }, { passive: true });

  track.addEventListener('touchcancel', reset);
  dialog.addEventListener('close', reset);
  window.addEventListener('icespire:motion', reset);
  device.addEventListener('change', reset);
}
