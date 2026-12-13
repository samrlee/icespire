// Full-image links work without JS and still open normally in new tabs.
const viewer = document.querySelector<HTMLDialogElement>('#art-viewer');
if (viewer && typeof viewer.showModal === 'function') setup(viewer);

function setup(dialog: HTMLDialogElement) {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(
    '.gallery-full:not(.map-study-full), .session-cover-full, .lore-illustration-full, .recap-comic-full, ' +
    '.party-panorama-full, .camp-portrait-link, .profile-portrait-full',
  ));
  // Map panels are cloned on selection. Use the inert templates for slide
  // order and metadata, then delegate activation to the actual panel link.
  const mapPanel = document.getElementById('map-panel-detail');
  if (mapPanel) {
    for (const template of document.querySelectorAll<HTMLTemplateElement>('template[data-loc]')) {
      const artwork = template.content.querySelector<HTMLAnchorElement>('.map-study-full');
      if (artwork) links.push(artwork);
    }
  }
  const place = dialog.querySelector<HTMLAnchorElement>('.art-place')!;
  const profile = dialog.querySelector<HTMLAnchorElement>('.art-profile')!;
  const track = dialog.querySelector<HTMLElement>('.art-track')!;
  const counter = dialog.querySelector<HTMLElement>('.art-counter')!;
  const crest = dialog.querySelector<HTMLElement>('.art-crest')!;
  const original = dialog.querySelector<HTMLAnchorElement>('.art-original')!;
  const caption = dialog.querySelector<HTMLElement>('.art-caption')!;
  const role = dialog.querySelector<HTMLElement>('.art-role')!;
  const [close, previous, next] = dialog.querySelectorAll('button');
  const slides = links.map(link => {
    const image = new Image();
    // Portraits open from the profile's background image or a camp crest.
    image.alt = link.dataset.name ? `Portrait of ${link.dataset.name}` : link.querySelector('img')!.alt;
    image.decoding = 'async';
    return image;
  });
  let current = -1;
  let opener: HTMLAnchorElement | undefined;
  const single = links.length === 1;
  counter.hidden = previous.hidden = next.hidden = single;

  function select(index: number) {
    if (index === current || !links[index]) return;
    // Only request full-resolution files at the user's position and either side.
    if (current >= 0) slides[current].setAttribute('aria-hidden', 'true');
    current = index;
    for (const i of [index, index - 1, index + 1]) {
      if (slides[i] && !slides[i].src) slides[i].src = links[i].href;
    }
    slides[index].removeAttribute('aria-hidden');
    original.href = links[index].href;
    const { place: slug, profile: profileUrl, name, role: roleLabel } = links[index].dataset;
    const emblem = profileUrl ? links[index].querySelector('svg')
      : links[index].closest('.character-card')?.querySelector('.char-crest svg');
    crest.replaceChildren();
    if (emblem) crest.append(emblem.cloneNode(true));
    profile.hidden = !profileUrl;
    if (profileUrl) profile.href = profileUrl;
    else profile.removeAttribute('href');
    place.hidden = !slug;
    if (slug) {
      place.href = mapPanel ? `${dialog.dataset.gallery}#place-${slug}` : `${dialog.dataset.map}#${slug}`;
      place.textContent = mapPanel ? 'View in gallery' : 'View on map';
    }
    const description = links[index].closest('figure')?.querySelector(
      '.gallery-title, .lore-illustration-caption, .party-panorama-caption, .recap-comic-caption, .session-cover figcaption > span:not(.session-cover-credit)',
    );
    caption.textContent = name || description?.textContent?.trim() || slides[index].alt;
    role.hidden = !roleLabel;
    role.textContent = roleLabel ?? '';
    counter.textContent = `${index + 1} / ${links.length}`;
    // Keep the focused button in the dialog at either end, so the next
    // arrow key still reaches the viewer.
    previous.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === links.length - 1));
  }

  function step(direction: number) {
    if (!links[current + direction]) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    track.scrollTo({ left: (current + direction) * track.clientWidth, behavior });
  }

  function open(event: MouseEvent, trigger: HTMLAnchorElement, index: number) {
    if (index < 0 || event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    opener = trigger;
    track.replaceChildren(...slides);
    dialog.showModal();
    select(index);
    track.scrollLeft = index * track.clientWidth;
  }

  function bind(trigger: HTMLAnchorElement, index: number) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => open(event, trigger, index));
  }

  links.forEach((link, index) => {
    slides[index].setAttribute('aria-hidden', 'true');
    if (link.matches('.map-study-full')) return;
    bind(link, index);
    if (!link.matches('.party-panorama-full')) return;
    const alternate = link.closest('figure')?.querySelector<HTMLAnchorElement>('.party-panorama-view');
    if (alternate) bind(alternate, index);
  });
  mapPanel?.addEventListener('click', event => {
    const trigger = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('.map-study-full');
    if (trigger) open(event, trigger, links.findIndex(link => link.dataset.place === trigger.dataset.place));
  });

  track.addEventListener('scroll', () => {
    if (dialog.open && track.clientWidth) select(Math.round(track.scrollLeft / track.clientWidth));
  });
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  // Native scrolling owns horizontal swipes and pinch zoom. A downward flick
  // dismisses only at normal scale and never after a second finger joins.
  let start: Touch | undefined;
  track.addEventListener('touchstart', event => {
    start = event.touches.length === 1 && (visualViewport?.scale ?? 1) <= 1 ? event.touches[0] : undefined;
  }, { passive: true });
  track.addEventListener('touchcancel', () => { start = undefined; });
  track.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dy = end.clientY - start.clientY;
    if (dy > 80 && dy > Math.abs(end.clientX - start.clientX) * 2) dialog.close();
    start = undefined;
  });
  dialog.addEventListener('close', () => {
    track.replaceChildren();
    opener?.focus({ preventScroll: true });
  });
}
