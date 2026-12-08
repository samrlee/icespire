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

All full recap covers use one brief camera move through the existing painting.
The image glides from its original framing to a six-percent closer crop with a
one-percent horizontal pan and one-and-a-half-percent downward offset, then stops after
4.2 seconds. The final crop stays still. This deliberately presents a moving
camera, not simulated scene animation: there are no synthetic flame, cloud,
dust or magic layers and no overlay buttons. The original WebPs, source alt
text, captions, archive/home cards and social previews remain unchanged.
The broader production plan is in [VISUAL-ROADMAP.md](VISUAL-ROADMAP.md).

`LivingSessionCover.astro` contains the original responsive image inside a
fixed frame. `src/scripts/living-session-cover.ts` waits for image decoding and
viewport visibility before starting a single finite Web Animation. The small
scale and translation keep the image covering every edge of its frame. Check
important subjects near the edge when adding future artwork.

Motion pauses while the frame is offscreen or the tab is hidden, then resumes
its remaining time. It never restarts on scrolling back after completion.
Reduced motion on arrival skips the move for that visit. Turning reduced motion
on later cancels it immediately and returns to the full original framing;
relaxing that preference does not start another move. Without JavaScript,
IntersectionObserver or Web Animations, the image stays still. Print removes
the cover and stops its animation. There is no storage, media download or
additional generated asset.

Inspect the one-way camera movement on a 390-pixel phone and a desktop, including
its steady final frame, key subjects and covered edges. The tests in
`tests/browser/living-cover-motion.spec.ts` exercise actual rendered frames,
source identity, finite completion and production CSP on the secure local test
origin. The screenshot harness omits only Playwright's empty `body {}` utility
stylesheet during capture; negative controls confirm other inline styles still
fail the unchanged production CSP. Lifecycle tests cover reduced motion, image decoding, viewport and tab
visibility, static cards, unsupported APIs, no JavaScript and print. No scene
preset or `cover.motion` field is needed for a recap to receive this treatment.
