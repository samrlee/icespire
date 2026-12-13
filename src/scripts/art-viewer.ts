// Full-image links work without JS and still open normally in new tabs.
const viewer = document.querySelector<HTMLDialogElement>('#art-viewer');
if (viewer && typeof viewer.showModal === 'function') setup(viewer);

function setup(dialog: HTMLDialogElement) {
  const sources = Array.from(document.querySelectorAll<HTMLAnchorElement>(
    '.gallery-full:not(.map-study-full), .session-cover-full, .lore-illustration-full, .recap-comic-full, ' +
    '.party-panorama-full, .camp-portrait-link, .profile-portrait-full, .npc-portrait-full',
  ));
  // Map panels are cloned on selection. Use the inert templates for slide
  // order and metadata, then delegate activation to the actual panel link.
  const mapPanel = document.getElementById('map-panel-detail');
  if (mapPanel) {
    for (const template of document.querySelectorAll<HTMLTemplateElement>('template[data-loc]')) {
      const artwork = template.content.querySelector<HTMLAnchorElement>('.map-study-full');
      if (artwork) sources.push(artwork);
    }
  }
  const place = dialog.querySelector<HTMLAnchorElement>('.art-place')!;
  const profile = dialog.querySelector<HTMLAnchorElement>('.art-profile')!;
  const scene = dialog.querySelector<HTMLAnchorElement>('.art-scene')!;
  const series = dialog.querySelector<HTMLElement>('.art-series')!;
  const panels = dialog.querySelector<HTMLElement>('.art-panels')!;
  const track = dialog.querySelector<HTMLElement>('.art-track')!;
  const counter = dialog.querySelector<HTMLElement>('.art-counter')!;
  const crest = dialog.querySelector<HTMLElement>('.art-crest')!;
  const original = dialog.querySelector<HTMLAnchorElement>('.art-original')!;
  const caption = dialog.querySelector<HTMLElement>('.art-caption')!;
  const role = dialog.querySelector<HTMLElement>('.art-role')!;
  const credit = dialog.querySelector<HTMLElement>('.art-credit')!;
  const [close, previous, next] = dialog.querySelectorAll('button');
  let links: HTMLAnchorElement[] = [];
  let slides: HTMLImageElement[] = [];
  let current = -1;
  let opener: HTMLAnchorElement | undefined;
  let strip: HTMLElement | null = null;

  function createSlide(link: HTMLAnchorElement) {
    const image = new Image();
    // Some portrait links have only a background, crest or decorative thumbnail.
    image.alt = link.dataset.name ? `Portrait of ${link.dataset.name}` : link.querySelector('img')!.alt;
    image.decoding = 'async';
    image.setAttribute('aria-hidden', 'true');
    return image;
  }

  function portraitEmblem(link: HTMLAnchorElement) {
    if (link.matches('.camp-portrait-link')) return link.querySelector('svg');
    if (link.matches('.npc-portrait-full')) {
      const row = link.closest<HTMLElement>('.npc-entry');
      if (!row) return document.querySelector('.npc-faction-link .faction-emblem');
      const template = document.getElementById(`faction-art-${row.dataset.faction}`);
      if (template instanceof HTMLTemplateElement) return template.content.querySelector('svg');
    }
    return link.closest('.character-card')?.querySelector('.char-crest svg');
  }

  // On tall phones use the space below the landscape artwork for direct
  // panel selection. Only the current strip needs thumbnail controls.
  function updatePanels(link: HTMLAnchorElement) {
    const comic = link.closest<HTMLElement>('.comic-strip, [data-recap-comic]');
    if (strip !== comic) {
      strip = comic;
      series.hidden = panels.hidden = !comic;
      series.textContent = comic?.dataset.title ?? comic?.querySelector('h3')?.textContent ?? '';
      panels.replaceChildren();
      comic?.querySelectorAll<HTMLAnchorElement>('.recap-comic-full').forEach((target, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', `Show panel ${i + 1}`);
        const thumbnail = target.querySelector('img')!.cloneNode(false) as HTMLImageElement;
        thumbnail.alt = '';
        thumbnail.sizes = '100px';
        button.append(thumbnail);
        const index = links.indexOf(target);
        button.value = String(index);
        button.addEventListener('click', () => track.scrollTo({ left: index * track.clientWidth, behavior: 'instant' }));
        panels.append(button);
      });
    }
    for (const button of panels.querySelectorAll('button')) {
      if (Number(button.value) === current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
  }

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
    const { place: slug, profile: profileUrl, name, role: roleLabel, credit: creditLabel } = links[index].dataset;
    const emblem = portraitEmblem(links[index]);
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
    const panel = links[index].closest('figure');
    updatePanels(links[index]);
    const source = links[index].dataset.scene ?? panel?.querySelector<HTMLAnchorElement>('.recap-comic-source')?.href;
    scene.hidden = !source;
    if (source) scene.href = source;
    else scene.removeAttribute('href');
    const description = panel?.querySelector(
      '.gallery-title, .lore-illustration-caption, .party-panorama-caption, .recap-comic-caption, .session-cover figcaption > span:not(.session-cover-credit)',
    );
    const text = description?.textContent?.trim();
    caption.textContent = name || (description?.querySelector('.recap-comic-number') ? text?.replace(/^\d+\s+/, '') : text) || slides[index].alt;
    role.hidden = !roleLabel;
    role.textContent = roleLabel ?? '';
    credit.hidden = !creditLabel;
    credit.textContent = creditLabel ?? '';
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

  function open(event: MouseEvent, trigger: HTMLAnchorElement, source: HTMLAnchorElement | undefined) {
    if (!source || event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    // Keep the gallery's comic reader separate from its paintings. Within
    // a recap, the cover and the embedded panels still share a reading order.
    const readingComics = !!source.closest('.comic-strip');
    links = sources.filter(link => !link.closest('.npc-entry[hidden]') &&
      !!link.closest('.comic-strip') === readingComics);
    const index = links.indexOf(source);
    if (index < 0) return;
    event.preventDefault();
    opener = trigger;
    current = -1;
    slides = links.map(createSlide);
    counter.hidden = previous.hidden = next.hidden = links.length === 1;
    track.replaceChildren(...slides);
    dialog.showModal();
    select(index);
    track.scrollLeft = index * track.clientWidth;
  }

  function bind(trigger: HTMLAnchorElement, source = trigger) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => open(event, trigger, source));
  }

  sources.forEach(link => {
    if (link.matches('.map-study-full')) return;
    bind(link);
    if (!link.matches('.party-panorama-full')) return;
    const alternate = link.closest('figure')?.querySelector<HTMLAnchorElement>('.party-panorama-view');
    if (alternate) bind(alternate, link);
  });
  mapPanel?.addEventListener('click', event => {
    const trigger = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('.map-study-full');
    if (trigger) open(event, trigger, sources.find(link => link.dataset.place === trigger.dataset.place));
  });

  track.addEventListener('scroll', () => {
    if (dialog.open && track.clientWidth) select(Math.round(track.scrollLeft / track.clientWidth));
  });
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  close.addEventListener('click', () => dialog.close());
  scene.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (scene.pathname !== location.pathname) return;
    // Let the native fragment link land on the prose without returning
    // focus to the panel further down this same recap.
    opener = undefined;
    dialog.close();
  });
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
