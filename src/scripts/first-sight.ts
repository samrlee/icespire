// A single pass when the ornament comes into view. No timer or scroll
// listener keeps running while the reader is elsewhere.
export function firstSight(ornament: Element) {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    ornament.classList.add('in-sight');
  }, { rootMargin: '0px 0px 2% 0px' });
  observer.observe(ornament);
}
