// A tap can arrive after a swipe reaches its destination but before the
// browser finishes snapping. An immediate scroll then gets undone by the
// last frame of the swipe. Keep only the latest choice until it settles.
export function slidePicker(track: HTMLElement, stride = () => track.clientWidth) {
  let pending: (() => void) | undefined;
  let timer: number | undefined;

  function settle() {
    clearTimeout(timer);
    timer = undefined;
    const move = pending;
    pending = undefined;
    move?.();
  }

  function cancel() { pending = undefined; }
  track.addEventListener('pointerdown', cancel);
  track.addEventListener('wheel', cancel, { passive: true });
  track.addEventListener('scrollend', settle);
  track.addEventListener('scroll', () => {
    // Older mobile browsers do not send scrollend.
    clearTimeout(timer);
    timer = window.setTimeout(settle, 140);
  });

  function pick(index: number, behavior: ScrollBehavior = 'instant') {
    pending = () => track.scrollTo({ left: index * stride(), behavior });
    if (timer === undefined) settle();
  }

  return { pick, cancel };
}
