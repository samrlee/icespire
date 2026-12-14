// The ⌘K palette. Global search ranks both the chronicle and the gallery
// locally, but only the chronicle supplies evidence for Ask. Catch-up
// searches the displayed chapters without requesting either index.
//
// The ranking itself lives in lib/search-rank.ts, shared with the Ask
// endpoint so both retrieve from the index by the same rules.

import { contentTokens, index, pickAll, searchMatchSpans, tokenize } from '../lib/search-rank';
import type { Hit, Indexed, SearchDoc } from '../lib/search-rank';
import { safeSourceHref } from '../lib/ask-safety';
import { createAsk } from './ask';
import { url } from '../utils/url';

const MAX_HITS = 8;
const SNIPPET_RADIUS = 90;
const INDEX_TIMEOUT_MS = 5_000;

const dialog = document.querySelector<HTMLDialogElement>('#search-dialog');
const input = document.querySelector<HTMLInputElement>('#search-input');
const list = document.querySelector<HTMLElement>('#search-results');
const statusLine = document.querySelector<HTMLElement>('#search-status');
const askBox = document.querySelector<HTMLElement>('#search-ask');
const intro = document.querySelector<HTMLElement>('#search-intro');
const openers = document.querySelectorAll<HTMLButtonElement>('[data-search-open]');

if (dialog && input && list && statusLine) {
  wire(dialog, input, list, statusLine);
}

/** Read the actual applied range, ignoring unsubmitted changes to the selectors. */
function catchUpRange() {
  const entries = [...document.querySelectorAll<HTMLElement>('[data-catchup-entry]:not([hidden])')];
  if (!entries.length) return;
  const first = entries[0].dataset.sessionNumber;
  const last = entries.at(-1)!.dataset.sessionNumber;
  const label = first === last ? `Session ${first}` : `Sessions ${first}–${last}`;
  const docs = entries.flatMap<SearchDoc>(entry => {
    const sessionNumber = Number(entry.dataset.sessionNumber);
    const sub = 'Session ' + sessionNumber;
    const summary = {
      title: entry.querySelector('h2')!.textContent!, text: entry.querySelector('[data-catchup-summary]')?.textContent ?? '',
      href: '#' + entry.id, sub, sessionNumber, kind: 'Recap',
    };
    const parts = [...entry.querySelectorAll('.catchup-passage')].map(passage => {
      const heading = passage.querySelector('h3')!;
      return {
        title: heading.textContent!, text: Array.from(passage.querySelectorAll('p'), p => p.textContent).join(' '),
        href: '#' + heading.id, sub, sessionNumber, kind: 'Recap part',
      };
    });
    return [summary, ...parts];
  });
  return { label, docs };
}

async function fetchDocs(path: string, signal: AbortSignal): Promise<SearchDoc[]> {
  const response = await fetch(path, { cache: 'no-cache', signal });
  if (!response.ok) throw new Error(String(response.status));
  const raw: unknown = await response.json();
  if (!Array.isArray(raw) || !raw.every(isSearchDoc)) throw new Error('Invalid search index');
  return raw;
}

function wire(
  dialog: HTMLDialogElement,
  input: HTMLInputElement,
  list: HTMLElement,
  statusLine: HTMLElement
) {
  const indexUrl = dialog.dataset.index ?? '/search-index.json';
  const scope = dialog.querySelector<HTMLElement>('.search-scope')!;
  const galleryWarning = dialog.querySelector<HTMLElement>('[data-gallery-unavailable]')!;
  const placeholder = input.placeholder;
  let limited = false;
  // Use the published menu itself. These shortcuts never enter Ask's corpus.
  const shortcuts = index([
    ...Array.from(document.querySelectorAll<HTMLAnchorElement>('.footer-nav a[href]'), link => ({
      title: link.textContent!.trim(), kind: 'Page', href: link.getAttribute('href')!, text: '',
    })),
    { title: 'Open threads', kind: 'Page', href: url('/campaign/#open-threads'), text: '' },
    { title: 'Briefing', kind: 'Page', href: url('/briefing/'), text: '' },
    { title: 'Next session briefing', kind: 'Page', href: url('/briefing/'), text: '' },
  ]);
  // The Ask panel is optional: without the endpoint configured the palette is
  // exactly the search it was before.
  const ask =
    askBox && dialog.dataset.ask ? createAsk(askBox, dialog.dataset.ask, query => { input.value = query; limit = MAX_HITS; render(); input.focus(); }) : null;
  let docs: Indexed[] | null = null;
  let loading: Promise<void> | null = null;
  let loadingController: AbortController | null = null;
  let state: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  const retry = dialog.querySelector<HTMLButtonElement>('[data-search-retry]');
  const filters = dialog.querySelector<HTMLElement>('#search-filters');
  const filterNote = dialog.querySelector<HTMLElement>('#search-filter-note');
  const more = dialog.querySelector<HTMLButtonElement>('[data-search-more]');
  const body = dialog.querySelector<HTMLElement>('.search-body');
  let kind = '';
  let limit = MAX_HITS;
  let hits: Hit[] = [];
  let active = -1;
  let returnFocus: HTMLElement | null = null;

  function setDocs(records: SearchDoc[], append = false) {
    docs = append && docs ? docs.concat(index(records)) : index(records);
    if (!append) filters?.replaceChildren();
    // Keep existing filter buttons in place, including any that have focus.
    const existing = Array.from(filters?.querySelectorAll('button') ?? []);
    for (const value of ['', ...new Set(records.map(doc => doc.kind).sort())]) {
      if (existing.some(button => button.dataset.kind === value)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'search-close';
      button.textContent = value || 'All types';
      button.dataset.kind = value;
      button.setAttribute('aria-controls', 'search-results');
      button.setAttribute('aria-pressed', String(value === kind));
      button.addEventListener('click', () => {
        kind = value;
        limit = MAX_HITS;
        render();
        if (body) body.scrollTop = 0;
      });
      filters?.insertBefore(button, existing.find(item => item.dataset.kind! > value) ?? null);
    }
    state = 'ready';
  }

  const load = () => {
    if (loading) return loading;
    if (state === 'ready') return Promise.resolve();
    const controller = new AbortController();
    loadingController = controller;
    const timer = window.setTimeout(() => controller.abort(), INDEX_TIMEOUT_MS);
    state = 'loading';
    ask?.prepare();
    render();
    galleryWarning.hidden = true;
    // Start both requests, but let readers use the text results immediately.
    // Separate controllers also work in Safari versions without AbortSignal.any.
    const gallery = new AbortController();
    controller.signal.addEventListener('abort', () => gallery.abort(), { once: true });
    const galleryTimer = window.setTimeout(() => gallery.abort(), 3000);
    const catalog = fetchDocs(url('/gallery-search.json'), gallery.signal).catch(() => null);
    loading = fetchDocs(indexUrl, controller.signal)
      .then(async raw => {
        if (loadingController !== controller) return;
        controller.signal.throwIfAborted();
        await ask?.setCorpus(raw);
        if (loadingController !== controller) {
          if (limited) ask?.prepare();
          return;
        }
        controller.signal.throwIfAborted();
        setDocs(raw);
        render();

        const artwork = await catalog;
        if (loadingController !== controller || !dialog.open) return;
        galleryWarning.hidden = artwork !== null;
        if (!artwork?.length) return;
        setDocs(artwork, true);
        if (!kind) render(active >= 0 || list.contains(document.activeElement) || list.matches(':hover'));
      })
      .catch(() => {
        if (loadingController !== controller) return;
        state = 'error';
        if (dialog.open) render();
      })
      .finally(() => {
        window.clearTimeout(timer);
        window.clearTimeout(galleryTimer);
        gallery.abort();
        if (loadingController !== controller) return;
        loadingController = null;
        loading = null;
      });
    return loading;
  };

  const open = (opener?: HTMLElement) => {
    if (dialog.open) return;
    returnFocus = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const range = catchUpRange();
    limited = !!range;
    scope.hidden = !range;
    galleryWarning.hidden = true;
    // Refresh on open, but keep a failed global search on its explicit retry.
    if (state === 'ready') state = 'idle';
    docs = null;
    ask?.prepare();
    if (range) {
      scope.querySelector('span')!.textContent = range.label + ' only';
      input.placeholder = 'Search ' + range.label;
      setDocs(range.docs);
    }
    dialog.showModal();
    if (body) body.scrollTop = 0;
    input.select();
    render();
    if (state === 'idle') void load();
  };

  scope.querySelector('button')!.addEventListener('click', () => {
    limited = false;
    scope.hidden = true;
    input.placeholder = placeholder;
    input.focus();
    kind = '';
    limit = MAX_HITS;
    state = 'idle';
    void load();
  });

  retry?.addEventListener('click', () => {
    input.focus({ preventScroll: true });
    void load();
  });
  more?.addEventListener('click', () => {
    limit += MAX_HITS;
    render();
    // Keep focus available even when the final batch hides this button.
    input.focus({ preventScroll: true });
  });

  // Virtual keyboards can submit without the input's Enter keydown. Submitting
  // a query must never dismiss the dialog or implicitly run a model request.
  dialog.querySelector('form')?.addEventListener('submit', (e) => e.preventDefault());
  dialog.querySelector('[data-search-close]')?.addEventListener('click', () => dialog.close());

  for (const button of openers) {
    button.hidden = false;
    button.addEventListener('click', () => open(button));
  }

  // On a long recap a short upward scroll brings search back within reach.
  // Keep its position stable while the dialog owns focus (including on iOS).
  const quickSearch = document.querySelector<HTMLButtonElement>('.recap-search');
  if (quickSearch) {
    let last = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (dialog.open || Math.abs(last - y) < 24) return;
      quickSearch.classList.toggle('is-visible', y > window.innerHeight && y < last);
      last = y;
    }, { passive: true });
  }

  // ⌘K / Ctrl-K anywhere, and a bare "/" when the reader isn't already typing.
  document.addEventListener('keydown', (e) => {
    const typing =
      document.activeElement instanceof HTMLElement &&
      (document.activeElement.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName));
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      dialog.open ? dialog.close() : open();
    } else if (e.key === '/' && !typing && !dialog.open) {
      e.preventDefault();
      open();
    }
  });

  // Close before a same-document fragment navigates, so its destination is no
  // longer inert. The native link still updates history and scroll position.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) { dialog.close(); return; }
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname !== window.location.pathname) return;
    let target: HTMLElement | null = null;
    let mapMarker: HTMLElement | null = null;
    try {
      const fragment = decodeURIComponent(destination.hash.slice(1));
      target = document.getElementById(fragment);
      mapMarker = document.querySelector<HTMLElement>(`.map-marker[data-slug="${CSS.escape(fragment)}"]`);
    } catch { /* Invalid fragments cannot identify a focus target. */ }
    // Place links in the index point to the generic region map. On a replay,
    // follow the fragment in place so the map can keep the selected session.
    if (mapMarker && !destination.search && location.search) {
      link.search = location.search;
    } else if (destination.search !== location.search) return;
    // Map navigation selects the marker and focuses its detail heading itself.
    if (mapMarker) returnFocus = null;
    else if (target) {
      target.dispatchEvent(new Event('search-reveal'));
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
        target.addEventListener('blur', () => target?.removeAttribute('tabindex'), { once: true });
      }
      returnFocus = target;
    }
    dialog.close();
  });

  // Escape dismisses search without reaching the underlying map or graph,
  // even when focus is on a filter or Ask control.
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    dialog.close();
  });

  dialog.addEventListener('close', () => {
    if (loadingController) {
      loadingController.abort();
      loadingController = null;
      loading = null;
      docs = null;
      state = 'idle';
    }
    input.value = '';
    input.placeholder = placeholder;
    kind = '';
    limit = MAX_HITS;
    if (filters) filters.hidden = true;
    if (filters) filters.scrollLeft = 0;
    if (body) body.scrollTop = 0;
    if (filterNote) filterNote.hidden = true;
    if (more) more.hidden = true;
    list.replaceChildren();
    statusLine.textContent = '';
    ask?.clear();
    hits = [];
    active = -1;
    input.removeAttribute('aria-activedescendant');
    if (intro) intro.hidden = false;
    if (retry) retry.hidden = true;
    // WebKit does not necessarily focus a clicked button before showModal().
    // A shortcut can originate inside a navigation disclosure that closes when
    // focus enters the dialog. Return to its visible trigger in that case.
    if (returnFocus?.closest('.header-panel') && !returnFocus.getClientRects().length) {
      const candidates = [
        returnFocus.closest('[data-nav-group]')?.querySelector<HTMLElement>('.nav-trigger'),
        document.querySelector<HTMLElement>('.site-menu-toggle'),
      ];
      returnFocus = candidates.find(candidate => candidate && candidate.getClientRects().length > 0) ?? null;
    }
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  });

  for (const example of document.querySelectorAll<HTMLButtonElement>('[data-search-example]')) {
    example.addEventListener('click', () => {
      input.value = example.textContent?.trim() ?? '';
      limit = MAX_HITS;
      input.focus();
      render();
      if (body) body.scrollTop = 0;
    });
  }

  input.addEventListener('input', () => {
    limit = MAX_HITS;
    render();
    if (body) body.scrollTop = 0;
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (hits.length === 0) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive(active < 0
        ? (step > 0 ? 0 : hits.length - 1)
        : (active + step + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active >= 0) (list.children[active] as HTMLAnchorElement)?.click();
    }
  });

  function setActive(next: number) {
    active = next;
    const rows = Array.from(list.children) as HTMLElement[];
    rows.forEach((row, i) => {
      row.classList.toggle('is-active', i === active);
      row.setAttribute('aria-selected', i === active ? 'true' : 'false');
    });
    if (active >= 0) {
      rows[active]?.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', rows[active].id);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function render(keepRows = false) {
    const tokens = tokenize(input.value);
    if (!keepRows) {
      list.replaceChildren();
      active = -1;
      hits = [];
      input.removeAttribute('aria-activedescendant');
    }

    const query = input.value.trim();
    if (more) more.hidden = true;
    if (filters) {
      filters.hidden = state !== 'ready' || tokens.length === 0;
      for (const button of filters.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
      }
    }
    if (filterNote) filterNote.hidden = limited || state !== 'ready' || tokens.length === 0 || !kind;
    if (intro) intro.hidden = limited || tokens.length > 0;
    if (retry) retry.hidden = state !== 'error';
    statusLine.classList.toggle('search-loading', state === 'loading');

    if (state !== 'ready') {
      ask?.clear();
      statusLine.textContent = state === 'error'
        ? "The chronicle couldn't load. Try again."
        : 'Loading the chronicle…';
      return;
    }

    if (tokens.length === 0) {
      statusLine.textContent = '';
      ask?.clear();
      hits = [];
      return;
    }
    const session = query.match(/\bsession\s*#?(\d+)\b/i);
    const eligible = (docs ?? []).filter(doc => {
      if (kind && doc.kind !== kind) return false;
      // "Session 1 comics" must not include art from Session 10.
      return !session || (doc.kind !== 'Painting' && doc.kind !== 'Comic') || doc.sessionNumber === Number(session[1]);
    });
    let matches = pickAll(eligible, tokens, eligible.length);
    const shortcut = !limited && shortcuts.find(doc => (!kind || kind === doc.kind) && doc.titleLc === tokens.join(' '));
    if (shortcut) {
      matches = matches.filter(hit => hit.doc.href !== shortcut.href);
      matches.unshift({ doc: shortcut, score: 1, at: -1 });
    }
    // Late artwork can fill open slots without moving a keyboard or pointer
    // target. The next query or filter change ranks the full collection.
    if (keepRows) {
      const shown = new Set(hits.map(hit => hit.doc));
      matches = [...hits, ...matches.filter(hit => !shown.has(hit.doc))];
    }
    hits = matches.slice(0, limit);
    // Match on everything the reader typed, but only mark the words that
    // carry meaning — highlighting every "the" in a typed-out question is
    // noise, and the Ask box invites exactly those questions.
    const marks = tokens.length === 2 && tokens[0] === 'session' && /^\d+$/.test(tokens[1])
      ? [tokens.join(' ')] : contentTokens(input.value);
    // Offered either way — a question the keyword list can't answer is exactly
    // where asking earns its keep.
    if (!limited) ask?.offer(query);

    if (hits.length === 0) {
      statusLine.textContent = kind
        ? `No ${kind} results. Try All types.`
        : limited ? 'No matches in these sessions.' : 'Nothing in the chronicle matches. Try different keywords.';
      return;
    }

    statusLine.textContent = hits.length < matches.length
      ? `Showing ${hits.length} of ${matches.length} results.`
      : `${hits.length} result${hits.length === 1 ? '' : 's'}.`;
    if (more) more.hidden = hits.length >= matches.length;
    for (let i = list.childElementCount; i < hits.length; i++) list.append(row(hits[i], marks, i, !limited));
    // Typing is not a choice to navigate. Only arrow keys select a result.
  }
}

function isSearchDoc(value: unknown): value is SearchDoc {
  if (!value || typeof value !== 'object') return false;
  const doc = value as Record<string, unknown>;
  return ['title', 'kind', 'href', 'text'].every((key) => typeof doc[key] === 'string')
    && safeSourceHref(doc.href)
    && (doc.sub === undefined || typeof doc.sub === 'string');
}

function row(hit: Hit, tokens: string[], i: number, withArtwork: boolean): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = 'search-hit';
  a.id = `search-hit-${i}`;
  a.href = hit.doc.href;
  a.setAttribute('role', 'option');
  a.setAttribute('aria-selected', 'false');
  if (withArtwork) illustrate(a, hit.doc);

  const head = document.createElement('span');
  head.className = 'search-hit-head';
  const title = document.createElement('span');
  title.className = 'search-hit-title';
  title.append(highlight(hit.doc.title, tokens));
  const kind = document.createElement('span');
  kind.className = 'search-hit-kind';
  kind.textContent = hit.doc.kind;
  head.append(title, kind);
  a.append(head);

  if (hit.doc.sub) {
    const sub = document.createElement('span');
    sub.className = 'search-hit-sub';
    sub.textContent = hit.doc.sub;
    a.append(sub);
  }

  const text = snippet(hit.doc.text, hit.at);
  if (text) {
    const line = document.createElement('span');
    line.className = 'search-hit-snippet';
    line.append(highlight(text, tokens));
    a.append(line);
  }

  return a;
}

// Fetch the small visual index only when the first illustrated hit renders.
// Keep the text and keyboard target stable while art loads or is unavailable.
let artwork: Promise<Record<string, string>> | undefined;
function illustrate(row: HTMLAnchorElement, doc: SearchDoc) {
  const portrait = doc.kind === 'Party' || doc.kind === 'NPC';
  if (!portrait && !['Place', 'Recap', 'Recap part', 'Painting', 'Comic'].includes(doc.kind)) return;
  const href = doc.kind === 'Recap part' ? doc.href.split('#')[0] : doc.href;
  const frame = document.createElement('span');
  frame.className = portrait ? 'search-art portrait' : 'search-art landscape';
  frame.setAttribute('aria-hidden', 'true');
  frame.dataset.initial = doc.sessionNumber?.toString() ?? doc.title.replace(/^The /i, '').slice(0, 1);
  row.classList.add('illustrated');
  row.append(frame);

  artwork ??= fetch(url('/search-art.json')).then(response => response.ok ? response.json() : {}).catch(() => ({}));
  artwork.then(sources => {
    const srcset = sources?.[href];
    if (!frame.isConnected || typeof srcset !== 'string' || !srcset) return;
    const image = new Image();
    image.alt = '';
    image.width = portrait ? 52 : 80;
    image.height = portrait ? 52 : 45;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.addEventListener('error', () => image.remove(), { once: true });
    image.sizes = portrait ? '52px' : '(max-width: 480px) 64px, 80px';
    image.srcset = srcset;
    image.src = srcset.split(' ')[0];
    frame.append(image);
  });
}

/** A window of body text around the match, trimmed to whole words. */
function snippet(text: string, at: number): string {
  if (!text) return '';
  if (at < 0) return text.slice(0, SNIPPET_RADIUS * 2).trim() + (text.length > SNIPPET_RADIUS * 2 ? '…' : '');

  let start = Math.max(0, at - SNIPPET_RADIUS);
  let end = Math.min(text.length, at + SNIPPET_RADIUS);
  if (start > 0) {
    const space = text.indexOf(' ', start);
    if (space !== -1 && space < at) start = space + 1;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space > at) end = space;
  }
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

/**
 * Wraps each matched term in <mark>. Built from DOM nodes rather than an HTML
 * string so campaign prose can never smuggle markup into the palette.
 */
function highlight(text: string, tokens: string[]): DocumentFragment {
  const spans = searchMatchSpans(text, tokens);
  const frag = document.createDocumentFragment();
  if (spans.length === 0) {
    frag.append(text);
    return frag;
  }

  let cursor = 0;
  for (const [start, end] of spans) {
    if (start > cursor) frag.append(text.slice(cursor, start));
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, end);
    frag.append(mark);
    cursor = end;
  }
  if (cursor < text.length) frag.append(text.slice(cursor));
  return frag;
}
