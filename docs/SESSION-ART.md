# Session recap artwork

Created December 8, 2026 with OpenAI image generation. Samuel selected the
Session 7 emerald example as the series' visual direction and authorized covers
for every existing recap. Final optimized assets live in
`public/images/sessions/session-N.webp`; source PNGs remain outside the repo.
Generation prompts, reproduction briefs, final source filenames, alt text and
review notes are recorded in [session-cover-art.json](session-cover-art.json).

## The series' hand

One memorable scene or object per session, rendered as a wide landscape oil
painting with visible brushwork, tactile materials, cold slate and charcoal
shadows, restrained antique-gold highlights and natural local color. Keep the
focal subject central enough for card crops. No typography or parchment texture
inside the artwork. Titles and dates belong to the website or social overlay.

Choose moments established in the published recap. Use objects, creatures or
environments when a scene does not need a recognizable face; use the existing
portrait as an identity reference if showing a named character prominently.
Architecture, lighting and creature details are artistic interpretations,
not measured maps or new canon. Do not illustrate an unobserved report as a
witnessed event or reveal a later session's discoveries in an earlier cover.

## Published covers

| Session | Subject | Source boundary |
| --- | --- | --- |
| 0 | Journal, dice and candle at a table | Symbolic setup illustration; its window scenery establishes no campaign location. |
| 1 | A wild boar charging into camp | The midnight encounter on the road to Gnomengarde. |
| 2 | Facktoré's heavy crossbow ballista | Operator and party outside the crop; mechanism is illustrative. |
| 3 | Two revealed mimics in the storeroom | Barrels, tables and chandelier are recorded; monster forms are interpretive. |
| 4 | Two manticores attacking the windmill | The witnessed attack, with windmill still standing; not its later reported destruction. |
| 5 | An ochre jelly split around a handaxe | Dax's thrown axe splits the jelly. No character face is invented. |
| 6 | Ball bearings at the temple threshold | The approach of the orcs; one cropped figure avoids inventing a full battle arrangement. |
| 7 | Mage Hand lifting the great emerald | Before the intact statue explodes; the other statue is already shattered. |
| 8 | The opened Exchange hatch and ladder | The thieves are invisible; no tunnel layout or later rooms revealed. |
| 9 | Don-Jon entering Mountain's Toe | Viewed from behind; mine interior remains opaque and unseen. |

The Session 7 and Session 9 examples were retained from the initial comparison.
The sending-stone example remains a concept outside the published asset set.
Session 6 was corrected to remove unsupported snow. Session 8 was corrected
to remove a visible hatch handle and close the window shutters, matching the
concealed hatch and shuttered room in the recap. No prose or discovery flags
were changed to fit the pictures.

## Website use and maintenance

Each recap's optional `cover` frontmatter owns its image, alt text, caption and
credit. The caption describes the moment; `AI-generated campaign illustration`
identifies the art's provenance. Credit stays separate from the narrative.
The responsive component, public-source validation, derived variants and social
card behavior are documented in the README's **Recap artwork** section.

Before adding a cover, inspect the full generated image against the recap,
including backgrounds, visible characters, creature counts, ownership and
knowledge boundaries. Then inspect its desktop card, phone crop, full recap and
1200×630 social preview. Keep future recaps without art usable. A draft flag
withholds derived cover and social routes; it cannot make files committed to
the public source directory private.

## Living covers

The first set adds local motion to the full-page covers for Sessions 7–9,
selected by optional `cover.motion: emerald`, `candle` or `clouds`. The original
WebPs and generated social images are unchanged. The broader production plan,
including the other visual formats, is in [VISUAL-ROADMAP.md](VISUAL-ROADMAP.md).

`LivingSessionCover.astro` layers decorative SVG over `SessionCover.astro`.
Coordinates use the originals' 1672×941 space: dust follows the emerald
chamber's light shaft, faint facet/hand highlights reflect existing light,
candle effects align to the Exchange flame at approximately (302, 264), and
cloud haze is clipped to the mine picture's upper-left sky. No figure or
architecture moves, no mine interior is revealed, and the emerald gains no
new aura or identified property. Animation is an illustration treatment.

Calibrate motion at a 390-pixel viewport, where the artwork is only about
358 pixels wide. Dust must visibly drift within a few seconds; small source
coordinates and very low opacity can produce a running animation that looks
still. The emerald treatment combines drifting motes with a soft moving light
shaft and reflected light on the stone palms. The candle has a swaying flame
and local warm reflections. Separate light and grey cloud wisps use normal
compositing in the clipped sky, since screen blending washes into pale clouds.
Keep these changes local; the underlying image never pans, zooms, or changes.

Keep the readable image and its alt text as the content. Effects are hidden
from assistive technology and do not receive pointer or keyboard events. The
controller in `src/scripts/living-session-cover.ts` enables the visible control
and motion only when supported. It respects initial and changed reduced-motion
preferences, explicit Play, manual pause, viewport visibility and tab/page
lifecycle. A new OS preference revokes an explicit reduced-motion override.
No-JavaScript and unsupported-observer cases remain still; print removes the
cover and stops animation. Archive/home cards and OG previews do not animate.

For a new motion cover, inspect its own source image and design new masks or
anchors. The preset name is not a generic filter for arbitrary art. Verify
desktop and phone alignment, light/dark themes, keyboard pause/resume,
reduced motion, hidden/offscreen suspension, no JavaScript and print. Removing
the optional `motion` field restores the standard still hero.

`tests/browser/living-cover-motion.spec.ts` captures actual rendered effect
regions at several points within four seconds, excluding the playback control.
It checks visible pixel and brightness changes while the source image stays
fixed, under the production Content Security Policy. Inspect the attached
frames as well: declared animation counts alone do not establish useful motion.
