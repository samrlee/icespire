// The same reader serves the full chronology and a limited catch-up range.
const dialog = document.querySelector<HTMLDialogElement>('#storybook');
if (dialog && typeof dialog.showModal === 'function') setup(dialog);

function setup(book: HTMLDialogElement) {
  const open = document.querySelector<HTMLButtonElement>('.story-open')!;
  const template = document.querySelector<HTMLTemplateElement>('#story-pages')!;
  const track = book.querySelector<HTMLElement>('.story-track')!;
  const progress = book.querySelector<HTMLElement>('.story-progress')!;
  const position = book.querySelector<HTMLElement>('.story-position')!;
  const announcement = book.querySelector<HTMLElement>('[role=status]')!;
  const close = book.querySelector<HTMLButtonElement>('.story-close')!;
  const previous = book.querySelector<HTMLButtonElement>('.story-prev')!;
  const next = book.querySelector<HTMLButtonElement>('.story-next')!;
  const play = book.querySelector<HTMLButtonElement>('.story-play')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let pages: HTMLElement[] = [];
  let current = -1;
  let timer: Animation | undefined;

  function controls() {
    const playing = timer?.playState === 'running';
    const last = current === pages.length - 1;
    const label = playing ? 'Pause' : last ? 'Replay' : 'Play';
    play.dataset.action = label;
    play.querySelector('span')!.textContent = label;
    play.setAttribute('aria-label', label + ' storybook');
    previous.setAttribute('aria-disabled', String(current === 0));
    next.setAttribute('aria-disabled', String(last));
  }

  function pause() {
    if (timer?.playState !== 'running') return;
    timer.pause();
    controls();
  }

  function move(index: number, instant = false) {
    if (!pages[index]) return;
    const smooth = !instant && Math.abs(index - current) === 1 && !motion.matches;
    track.scrollTo({ left: index * track.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
    if (!smooth) select(index);
  }

  // Let the progress bar itself keep time, including pause and resume.
  // Allow three seconds for the painting plus reading time at 200 wpm.
  function start() {
    if (timer) {
      timer.play();
    } else {
      const words = pages[current].innerText.trim().split(/\s+/).length;
      timer = progress.children[current].firstElementChild!.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        { duration: Math.max(9000, 3000 + words * 300), fill: 'forwards' },
      );
      timer.onfinish = () => move(current + 1);
    }
    controls();
  }

  function select(index: number) {
    if (current === index || !pages[index]) return;
    const page = pages[index];
    const playing = timer && timer.playState !== 'paused';
    timer?.cancel();
    timer = undefined;
    if (pages[current]?.contains(document.activeElement)) close.focus({ preventScroll: true });
    current = index;
    pages.forEach((item, i) => {
      item.inert = i !== index;
      if (i === index) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      progress.children[i].classList.toggle('read', i < index);
      progress.children[i].classList.toggle('current', i === index);
    });
    position.textContent = (index + 1) + ' / ' + pages.length;
    announcement.textContent = 'Session ' + page.dataset.chapter + ', ' + page.querySelector('h2')!.textContent;
    if (playing && current + 1 < pages.length) start();
    else controls();
  }

  open.hidden = false;
  open.addEventListener('click', () => {
    // The server has already excluded later recaps. A ?from= choice can
    // narrow this further. Match the applied range, not unsaved form edits.
    const first = document.querySelector<HTMLElement>('[data-catchup-entry]:not([hidden])')?.dataset.sessionNumber;
    const all = [...template.content.querySelectorAll<HTMLElement>('[data-chapter]')];
    pages = all.slice(Math.max(0, all.findIndex(item => item.dataset.chapter === first)));
    track.replaceChildren(...pages);
    progress.replaceChildren(...pages.map(() => {
      const segment = document.createElement('div');
      segment.append(document.createElement('span'));
      return segment;
    }));
    book.querySelector('footer')!.hidden = progress.hidden = position.hidden = pages.length === 1;
    book.showModal();
    move(0, true);
  });
  close.addEventListener('click', () => book.close());
  book.addEventListener('close', () => {
    timer?.cancel();
    timer = undefined;
    for (const page of pages) {
      page.scrollTop = 0;
      template.content.append(page);
    }
    current = -1;
    open.focus({ preventScroll: true });
  });
  track.addEventListener('scroll', () => {
    if (book.open && track.clientWidth) select(Math.round(track.scrollLeft / track.clientWidth));
  });
  for (const event of ['pointerdown', 'wheel', 'focusin', 'click']) track.addEventListener(event, pause, { passive: true });
  previous.addEventListener('click', () => { pause(); move(current - 1); });
  next.addEventListener('click', () => { pause(); move(current + 1); });
  play.addEventListener('click', () => {
    if (timer?.playState === 'running') return pause();
    if (current === pages.length - 1) move(0, true);
    start();
  });
  book.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const keys: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: pages.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    pause();
    move(keys[event.key]);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  motion.addEventListener('change', pause);
  window.addEventListener('pagehide', pause);
}

export {};
