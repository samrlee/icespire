import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import sharp from 'sharp';

// Build-time Open Graph card generator. Sessions (and anything else that wants
// a distinct social preview) render through here, so a link dropped in Discord
// shows the session's own title instead of one shared static card.
//
// Pipeline: satori lays the card out with the campaign's own fonts and emits a
// self-contained SVG (text baked to vector paths), then sharp rasterises it to
// PNG. No network at build time — the fonts are bundled under src/assets.

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

// On-system palette (see src/styles/tokens/colors.css). Cards are always the
// dark "Night in the Wilds" theme — that's the campaign's face.
const COLOR = {
  bg: '#0d1114', // slate-950
  gold: '#c9a35c', // gold-500
  goldSoft: '#dfba76', // gold-400
  title: '#eef2f4', // snow-100
  date: '#aebac5', // frost-300
  muted: '#5e7182', // frost-500
} as const;

// Resolved from the project root: at build time satori runs from a bundled
// chunk under dist/, so a path relative to this module doesn't survive — but
// Astro always builds with the repo root as cwd.
const font = (name: string) => readFileSync(join(process.cwd(), 'src/assets/og-fonts', name));

const fonts = [
  { name: 'Cinzel', data: font('cinzel-600.woff'), weight: 600 as const, style: 'normal' as const },
  { name: 'Cinzel', data: font('cinzel-700.woff'), weight: 700 as const, style: 'normal' as const },
  { name: 'Crimson Pro', data: font('crimson-400.woff'), weight: 400 as const, style: 'normal' as const },
  { name: 'Crimson Pro', data: font('crimson-600.woff'), weight: 600 as const, style: 'normal' as const },
];

// satori takes a React-element-shaped tree; this keeps us in plain TS with no
// JSX build step. Each node is { type, props: { style, children } }.
type Node = { type: string; props: { style: Record<string, unknown>; children?: unknown } };
const h = (type: string, style: Record<string, unknown>, children?: unknown): Node => ({
  type,
  props: { style, children },
});

// Title fills the card, so long titles step down to stay on two lines or fewer.
function titleSize(title: string): number {
  const n = title.length;
  if (n <= 22) return 78;
  if (n <= 34) return 66;
  if (n <= 48) return 56;
  if (n <= 66) return 48;
  return 42;
}

export interface OgCard {
  /** Small label above the title, e.g. "Session 3". */
  kicker: string;
  title: string;
  /** Optional line under the title, e.g. the session date. */
  subtitle?: string;
  /** Validated local cover bytes; omitted retains the original text card. */
  artwork?: Buffer;
}

export async function renderOgCard(card: OgCard): Promise<Buffer> {
  if (card.artwork) {
    const tree = h('div', {
      display: 'flex', flexDirection: 'column', width: OG_WIDTH, height: OG_HEIGHT,
      color: COLOR.title, fontFamily: 'Crimson Pro',
    }, [
      h('div', { display: 'flex', height: 8, width: '100%', backgroundColor: COLOR.gold }),
      h('div', {
        display: 'flex', flexDirection: 'column', flexGrow: 1,
        justifyContent: 'space-between', padding: '42px 56px',
      }, [
        h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, [
          h('div', {
            fontFamily: 'Cinzel', fontWeight: 600, fontSize: 28,
            letterSpacing: 4, textTransform: 'uppercase', color: COLOR.goldSoft,
          }, card.kicker),
          h('div', {
            fontFamily: 'Cinzel', fontWeight: 600, fontSize: 20,
            letterSpacing: 2, color: COLOR.date,
          }, 'Dragon of Icespire Peak'),
        ]),
        h('div', { display: 'flex', flexDirection: 'column' }, [
          h('div', {
            fontFamily: 'Cinzel', fontWeight: 700,
            fontSize: Math.min(titleSize(card.title), 60), lineHeight: 1.1,
          }, card.title),
          ...(card.subtitle
            ? [h('div', { display: 'flex', marginTop: 18, fontSize: 30, color: COLOR.date }, card.subtitle)]
            : []),
        ]),
      ]),
    ]);
    const text = await satori(tree as never, { width: OG_WIDTH, height: OG_HEIGHT, fonts });
    const shade = Buffer.from(`<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1114" stop-opacity=".66"/><stop offset=".32" stop-color="#0d1114" stop-opacity=".08"/><stop offset=".72" stop-color="#0d1114" stop-opacity=".82"/><stop offset="1" stop-color="#0d1114" stop-opacity=".98"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#shade)"/></svg>`);
    return sharp(card.artwork).resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover' })
      .composite([{ input: shade }, { input: Buffer.from(text) }]).png().toBuffer();
  }
  const tree = h(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      width: OG_WIDTH,
      height: OG_HEIGHT,
      backgroundColor: COLOR.bg,
      color: COLOR.title,
      fontFamily: 'Crimson Pro',
    },
    [
      // Thin gold rule along the top — gold is the campaign's one accent.
      h('div', { display: 'flex', height: 8, width: '100%', backgroundColor: COLOR.gold }),
      h(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          justifyContent: 'space-between',
          padding: '68px 80px',
        },
        [
          // Header: kicker on the left, a quiet standing line on the right.
          h(
            'div',
            { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
            [
              h(
                'div',
                {
                  fontFamily: 'Cinzel',
                  fontWeight: 600,
                  fontSize: 30,
                  letterSpacing: 5,
                  textTransform: 'uppercase',
                  color: COLOR.goldSoft,
                },
                card.kicker
              ),
              h(
                'div',
                {
                  fontFamily: 'Cinzel',
                  fontWeight: 600,
                  fontSize: 20,
                  letterSpacing: 4,
                  textTransform: 'uppercase',
                  color: COLOR.muted,
                },
                'A Campaign Chronicle'
              ),
            ]
          ),
          // Body: the title, and its date.
          h('div', { display: 'flex', flexDirection: 'column' }, [
            h(
              'div',
              {
                fontFamily: 'Cinzel',
                fontWeight: 700,
                fontSize: titleSize(card.title),
                lineHeight: 1.08,
                color: COLOR.title,
              },
              card.title
            ),
            ...(card.subtitle
              ? [h('div', { display: 'flex', marginTop: 24, fontSize: 32, color: COLOR.date }, card.subtitle)]
              : []),
          ]),
          // Footer wordmark.
          h(
            'div',
            {
              display: 'flex',
              fontFamily: 'Cinzel',
              fontWeight: 600,
              fontSize: 26,
              letterSpacing: 3,
              textTransform: 'uppercase',
              color: COLOR.muted,
            },
            'Dragon of Icespire Peak'
          ),
        ]
      ),
    ]
  );

  const svg = await satori(tree as never, { width: OG_WIDTH, height: OG_HEIGHT, fonts });
  return sharp(Buffer.from(svg)).png().toBuffer();
}
