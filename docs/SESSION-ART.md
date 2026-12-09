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
| 10 | Rut in weasel form among the breakfast pots | Ground-level view on his way to the western room, before his report to Thom. |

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

The chronological timeline also reuses each available painting as a decorative
chapter image. Its complete landscape sits beside the linked session heading
on desktop and above it on phones and tablets. The image, date, heading and
summary share one native recap link; all journey events, routes and scene
citations remain available below. The first chapter's cover loads eagerly and
later covers lazily, using the existing responsive variants capped at 1200px.
Printing hides the art and retains the text; coverless sessions need no
placeholder. No new artwork, frontmatter or campaign facts are added for this
presentation.

Before adding a cover, inspect the full generated image against the recap,
including backgrounds, visible characters, creature counts, ownership and
knowledge boundaries. Then inspect its desktop card, phone crop, full recap and
1200×630 social preview. Keep future recaps without art usable. A draft flag
withholds derived cover and social routes; it cannot make files committed to
the public source directory private.

## Static covers and withdrawn motion

All recap covers, currently Sessions 0–10, use their complete original still
paintings. Source assets, framing, alt text, captions, credits, responsive WebP
variants and Open Graph previews are unchanged. The animation runtime and
footer **Animate scene details** setting have been removed.

PR #111 introduced procedural local motion for the Session 0–9 paintings:
masked source-pixel light flicker, grass/jelly/sky texture movement and dust.
That work was built and shipped, then withdrawn for visual quality. The cloud
effect looked unnatural, the candle effect read as a wiggle, and the emerald
scene's dust remained too difficult to see. Source alignment, unchanged outer
regions and changing pixels were not sufficient evidence of convincing natural
motion. The paintings and their generation provenance remain intact.

Cover animation is deferred. Before any future rollout across all current
recap covers (Sessions 0–10), produce one convincing, source-faithful authored
loop and inspect its visual result at normal phone and desktop sizes before
expansion. The proof must preserve the
painting's composition, material colors, subject identities and source facts;
animation declarations and pixel-change thresholds alone do not meet this
gate. Expansion remains deferred until that visual review.
