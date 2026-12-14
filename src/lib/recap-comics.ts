import type { CollectionEntry } from 'astro:content';
import { parseFragment, type DefaultTreeAdapterTypes as HTML } from 'parse5';
import { url } from '../utils/url';
import { recapScenes } from './recap-scenes';
import { isSessionPublished } from './session-publication';

export interface ComicStrip {
  id: string;
  href: string;
  kind: string;
  title: string;
  intro: string;
  number: number;
  panels: {
    image: string;
    src: string;
    srcset: string;
    alt: string;
    caption: string;
    source: string;
  }[];
}

function attr(element: HTML.Element | undefined, name: string) {
  return element?.attrs.find(a => a.name === name)?.value;
}

function hasClass(element: HTML.Element, name: string) {
  return attr(element, 'class')?.split(/\s+/).includes(`recap-comic-${name}`);
}

function descendants(element: HTML.Element): HTML.Element[] {
  return element.childNodes.flatMap(child => 'tagName' in child ? [child, ...descendants(child)] : []);
}

function textOf(node: HTML.ChildNode): string {
  if ('value' in node) return node.value;
  if (!('tagName' in node) || hasClass(node, 'number')) return '';
  return node.childNodes.map(textOf).join('');
}

/** Reuse only the marked figures, in the author's reading order within each recap. */
export function getRecapComics(sessions: CollectionEntry<'sessions'>[]): ComicStrip[] {
  return sessions.filter(isSessionPublished)
    .sort((a, b) => b.data.sessionNumber - a.data.sessionNumber)
    .flatMap(({ id, body, data }) => {
      if (!body?.includes('data-recap-comic')) return [];
      const scenes = new Set(recapScenes(body).map(scene => `#${scene.id}`));
      return parseFragment(body).childNodes.flatMap(figure => {
        if (!('tagName' in figure) || figure.tagName !== 'figure' || attr(figure, 'data-recap-comic') === undefined) return [];
        const elements = descendants(figure);
        const heading = elements.find(el => el.tagName === 'h3');
        const intro = elements.find(el => hasClass(el, 'intro'));
        const panels = elements.filter(el => hasClass(el, 'panel')).map(panel => {
          const parts = descendants(panel);
          const part = (name: string) => parts.find(el => hasClass(el, name));
          const thumbnail = part('image');
          const caption = part('caption');
          const href = attr(part('full'), 'href');
          const src = attr(thumbnail, 'src');
          const srcset = attr(thumbnail, 'srcset');
          const alt = attr(thumbnail, 'alt');
          const anchor = attr(part('source'), 'href');
          if (!href || !src || !srcset || !alt || !caption || !anchor || !scenes.has(anchor)) {
            throw new Error(`Invalid comic panel or scene link in ${id}`);
          }
          return {
            image: url(href), src: url(src), alt,
            srcset: srcset.split(',').map(candidate => candidate.trim().replace(/^\S+/, url)).join(', '),
            caption: textOf(caption).trim(),
            source: url(`/sessions/${id}/${anchor}`),
          };
        });
        const kind = panels[0]?.image.match(/\/session-\d+-([^/]+)\/[^/]+$/)?.[1];
        if (!kind || !heading || !intro) throw new Error(`Incomplete comic strip in ${id}`);
        const comicId = `comic-${data.sessionNumber}-${kind}`;
        return [{ id: comicId, href: url(`/gallery/#${comicId}`), kind, title: textOf(heading).trim(), intro: textOf(intro).trim(), number: data.sessionNumber, panels }];
      });
    });
}
