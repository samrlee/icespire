// Each plate is a real fragment target. Without JS all entries stay open.
// With JS the index turns the pages in place, including on Back or Forward.
function bindJournal(journal: HTMLElement) {
  const pages = [...journal.querySelectorAll('article')];
  const index = journal.querySelector<HTMLElement>('.index')!;
  const links = [...index.querySelectorAll('a')];
  const [prev, next] = journal.querySelectorAll('button');
  const picker = document.querySelector<HTMLSelectElement>('#find-plate');
  const status = journal.querySelector('[role=status]')!;
  let current = -1;

  function revealLink() {
    const link = links[current];
    index.scrollLeft = link.offsetLeft - (index.clientWidth - link.offsetWidth) / 2;
  }
  function turn(page: number) {
    if (current === page) return;
    current = page;
    for (const [i, plate] of pages.entries()) {
      plate.classList.toggle('open', i === page);
      if (i === page) links[i].setAttribute('aria-current', 'location');
      else links[i].removeAttribute('aria-current');
    }
    revealLink();
    if (picker?.value) picker.value = pages[page].id;
    if (journal.hasAttribute('data-bound')) {
      status.textContent = `${links[page].textContent?.trim()}, plate ${page + 1} of ${pages.length}`;
    }
  }
  function restore() {
    turn(Math.max(0, links.findIndex(link => link.hash === location.hash)));
  }
  function choose(target: number) {
    const page = (target + pages.length) % pages.length;
    if (page !== current) {
      history.pushState(null, '', links[page].hash);
      turn(page);
    }
  }
  links.forEach((link, page) => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
      event.preventDefault();
      choose(page);
    });
    link.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      choose(page + (event.key === 'ArrowLeft' ? -1 : 1));
      links[current].focus({ preventScroll: true });
    });
  });
  if (picker) {
    picker.value = '';
    picker.hidden = false;
    picker.addEventListener('change', () => {
      const target = pages.findIndex(page => page.id === picker.value);
      if (target >= 0) choose(target);
    });
  }
  prev.hidden = next.hidden = pages.length < 2;
  prev.addEventListener('click', () => choose(current - 1));
  next.addEventListener('click', () => choose(current + 1));
  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', restore);
  window.addEventListener('resize', revealLink);
  restore();
  journal.setAttribute('data-bound', '');

  // Leave the thumbnail strip to native scrolling. Only a single horizontal
  // swipe over the illustration turns a page. Never block pinch or scrolling.
  let start: Touch | undefined;
  for (const art of journal.querySelectorAll<HTMLElement>('.art')) {
    art.addEventListener('touchstart', event => {
      start = event.touches.length === 1 && (visualViewport?.scale ?? 1) <= 1 ? event.touches[0] : undefined;
    }, { passive: true });
    art.addEventListener('touchcancel', () => { start = undefined; });
    art.addEventListener('touchend', event => {
      if (!start) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - start.clientX;
      const dy = end.clientY - start.clientY;
      start = undefined;
      if (Math.abs(dx) > 54 && Math.abs(dx) > 2 * Math.abs(dy)) choose(current + (dx < 0 ? 1 : -1));
    });
  }
}

const journal = document.querySelector<HTMLElement>('.bestiary');
if (journal) bindJournal(journal);
