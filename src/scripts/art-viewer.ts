import { attachDismissGesture } from './art-dismiss';
import { slidePicker } from './slide-picker';
import { paintingLink } from '../lib/painting-link';
import { paintingShare } from './painting-share';
import { minimizeMotion } from './motion';

// Full-image links work without JS and still open normally in new tabs.
const viewer = document.querySelector<HTMLDialogElement>('#art-viewer');
if (viewer && typeof viewer.showModal === 'function') setup(viewer);

function setup(dialog: HTMLDialogElement) {
  const sources = Array.from(document.querySelectorAll<HTMLAnchorElement>(
    '.gallery-full:not(.map-study-full), .session-cover-full, .lore-illustration-full, .recap-comic-full, ' +
    '.party-panorama-full, .camp-portrait-link, .profile-portrait-full, .npc-portrait-full, ' +
    '.position-scene, .position-portrait, .painting-full',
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
  const picker = slidePicker(track);
  const counter = dialog.querySelector<HTMLElement>('.art-counter')!;
  const crest = dialog.querySelector<HTMLElement>('.art-crest')!;
  const original = dialog.querySelector<HTMLAnchorElement>('.art-original')!;
  const caption = dialog.querySelector<HTMLElement>('.art-caption')!;
  const role = dialog.querySelector<HTMLElement>('.art-role')!;
  const credit = dialog.querySelector<HTMLElement>('.art-credit')!;
  const share = paintingShare(dialog.querySelector<HTMLElement>('.painting-share')!);
  const comicLinks: Record<string, string> = JSON.parse(dialog.dataset.comicLinks ?? '{}');
  const [close, previous, next] = dialog.querySelectorAll<HTMLButtonElement>('header > button, footer > button');
  let links: HTMLAnchorElement[] = [];
  let slides: HTMLImageElement[] = [];
  let current = -1;
  let opener: HTMLAnchorElement | undefined;
  let thumbnailGroup: HTMLElement | null = null;

  function createSlide(link: HTMLAnchorElement) {
    const image = new Image();
    // Some portrait links have only a background, crest or decorative thumbnail.
    image.alt = link.dataset.name ? `Portrait of ${link.dataset.name}` : link.querySelector('img')!.alt;
    image.decoding = 'async';
    image.setAttribute('aria-hidden', 'true');
    return image;
  }

  function portraitEmblem(link: HTMLAnchorElement) {
    if (link.matches('.camp-portrait-link, .position-portrait')) return link.querySelector('svg');
    if (link.matches('.npc-portrait-full')) {
      const row = link.closest<HTMLElement>('.npc-entry');
      if (!row) return document.querySelector('.npc-faction-link .faction-emblem');
      const template = document.getElementById(`faction-art-${row.dataset.faction}`);
      if (template instanceof HTMLTemplateElement) return template.content.querySelector('svg');
    }
    return link.closest('.character-card')?.querySelector('.char-crest svg');
  }

  function revealShortcut() {
    if (panels.scrollWidth > panels.clientWidth) {
      panels.querySelector('[aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }
  // Rotating to landscape hides the row and can reset its scroll position.
  if ('ResizeObserver' in window) new ResizeObserver(revealShortcut).observe(panels);

  // On tall phones give the current strip or party a row of direct links.
  function updatePanels(link: HTMLAnchorElement) {
    const group = link.closest<HTMLElement>('.comic-strip, [data-recap-comic], .party-positions');
    if (thumbnailGroup !== group) {
      thumbnailGroup = group;
      const positions = !!group?.matches('.party-positions');
      const comic = positions ? null : group;
      series.hidden = !comic;
      series.textContent = comic?.dataset.title ?? comic?.querySelector('h3')?.textContent ?? '';
      panels.hidden = !group || links.length < 2;
      panels.classList.toggle('art-positions', positions);
      panels.setAttribute('aria-label', positions ? 'Party positions' : 'Comic panels');
      panels.replaceChildren();
      const selector = positions ? '.position-scene, .position-portrait' : '.recap-comic-full';
      group?.querySelectorAll<HTMLAnchorElement>(selector).forEach((target, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', positions ? target.getAttribute('aria-label')! : `Show panel ${i + 1}`);
        const head = target.querySelector('.position-head');
        if (head) {
          button.append(head.cloneNode(true));
        } else {
          const thumbnail = target.querySelector('img')!.cloneNode(false) as HTMLImageElement;
          thumbnail.alt = '';
          thumbnail.sizes = positions ? '44px' : '100px';
          button.append(thumbnail);
        }
        const index = links.indexOf(target);
        button.value = String(index);
        button.addEventListener('click', () => picker.pick(index));
        panels.append(button);
      });
    }
    for (const button of panels.querySelectorAll('button')) {
      if (Number(button.value) === current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    revealShortcut();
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
    const recap = links[index].dataset.recap;
    const source = recap ?? links[index].dataset.scene ?? panel?.querySelector<HTMLAnchorElement>('.recap-comic-source')?.href;
    scene.textContent = recap ? 'Read recap' : 'Read scene';
    scene.hidden = !source;
    if (source) scene.href = source;
    else scene.removeAttribute('href');
    const description = panel?.querySelector(
      '.gallery-title, .painting-title, .lore-illustration-caption, .position-caption, .party-panorama-caption, .recap-comic-caption, .session-cover figcaption > span:not(.session-cover-credit)',
    );
    const text = description?.textContent?.trim();
    caption.textContent = name || (description?.querySelector('.recap-comic-number') ? text?.replace(/^\d+\s+/, '') : text) || slides[index].alt;
    const link = links[index];
    // An inline recap and the gallery render the same strip differently.
    // Both use the gallery's stable anchor, regardless of the active panel.
    const comic = link.closest<HTMLElement>('.comic-strip, [data-recap-comic]');
    const strip = comic?.dataset.comicLink ??
      comicLinks[comic?.querySelector('.recap-comic-full')?.getAttribute('href') ?? ''];
    const path = strip ?? link.dataset.share ?? (link.matches('.gallery-full, .session-cover-full, .painting-full, .position-scene')
      ? paintingLink(link.getAttribute('href')!, slug ?? link.dataset.location)
      : undefined);
    share(path, strip ? series.textContent! : link.dataset.title || caption.textContent, !!strip);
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
    const behavior = minimizeMotion() ? 'instant' : 'smooth';
    picker.pick(current + direction, behavior);
  }

  function open(event: MouseEvent, trigger: HTMLAnchorElement, source: HTMLAnchorElement | undefined) {
    if (!source || event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    // A recap's closing paintings form their own set. Its cover and
    // embedded comic panels still share a reading order.
    const section = (link: HTMLAnchorElement) =>
      link.closest('.party-positions, .session-paintings') ?? (link.closest('.comic-strip') ? 'comics' : 'artwork');
    const reading = section(source);
    links = sources.filter(link => !link.closest('.npc-entry[hidden], [data-gallery-work][hidden]') &&
      section(link) === reading);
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
  // The storybook moves its original links into the dialog. Bind them in
  // the template so each remains the focus target when the art closes.
  const pages = document.querySelector<HTMLTemplateElement>('#story-pages')?.content;
  for (const set of document.querySelectorAll<HTMLTemplateElement>('template[data-story-paintings]')) {
    const trigger = pages?.querySelector<HTMLAnchorElement>(`[data-paintings="${set.dataset.storyPaintings}"]`);
    const works = set.content.querySelectorAll<HTMLAnchorElement>('.painting-full');
    if (!trigger || !works.length) continue;
    sources.push(...works);
    bind(trigger, works[0]);
  }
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
    if (event.target instanceof HTMLInputElement) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  attachDismissGesture(dialog, track);
  dialog.addEventListener('close', () => {
    share();
    picker.cancel();
    track.replaceChildren();
    opener?.focus({ preventScroll: true });
  });
}
