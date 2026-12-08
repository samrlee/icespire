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

Before adding a cover, inspect the full generated image against the recap,
including backgrounds, visible characters, creature counts, ownership and
knowledge boundaries. Then inspect its desktop card, phone crop, full recap and
1200×630 social preview. Keep future recaps without art usable. A draft flag
withholds derived cover and social routes; it cannot make files committed to
the public source directory private.

## Living covers

The painting remains fixed. Source-specific ambient loops animate existing
light, material or air in small inspected regions, without a camera move or
controls over the picture. The original responsive image retains its alt text,
source bytes and composition. Archive/home cards and social previews stay still.

`src/lib/scene-motion.ts` binds these treatments to exact source paths:

| Session | Treatment | Boundaries |
| --- | --- | --- |
| 0 | Original candle flame and painted brass/table reflections | The source flame is already cut at the top; do not stretch it. |
| 1 | Original campfire pixels and nearby coals/rock light | Boar, trees, moon and bedroll stay still. |
| 2 | Light inside the original lantern panes and adjacent lit rock | Ballista, cage geometry, gears and bolt stay still. |
| 3 | Three original chandelier flames and subdued shared table light | Mimics, saliva and fixture remain still. |
| 4 | Original foreground grass texture bends sideways | Motion tapers to zero at roots and feathered edges; stone, mill and creatures stay still. |
| 5 | Original left-jelly interior texture flexes | Fixed noise and scale ±32; no color/gain/glow, moving outline, axe or floor. |
| 6 | Sparse neutral dust in the daylight strip behind the orc | No moving metal glints, bearings or anatomy. |
| 7 | Mixed-depth dust within the existing light shaft | No added beam pulse, emerald aura or hand/gem glints. |
| 8 | Original painted candle flame and brass/table light | One irregular flame signal drives the smaller reflected-light changes. No invented flame, halo or moving hatch. |
| 9 | Original sky texture drifts inside a conservative inward-feathered clip | Ridge, trees, miner, sign and mine opening remain fixed. No new wisps or fog. |

Light effects are feathered copies of the decoded base image's `currentSrc`,
with irregular brightness gains. This reuses the responsive asset rather than
requesting a new image. Reflections follow the same flame signal at smaller
amplitude; multiple chandelier flames combine into the shared light signal.
Masks use the originals' 1672×941 coordinates and are aligned inside the frame's
border. Never apply a source's mask to unrelated replacement art.

Dust uses a few soft neutral specks of varied depth, including only a handful
of phone-readable foreground motes. Grass, jelly and sky use local original
texture, with native SVG animation and fixed masks. Noise seed and frequency
never animate. The SVG timeline begins at zero only after enhancement is
allowed, and is paused with the same lifecycle as dust Web Animations. Light gains use
native SVG component-transfer slopes, with identical sRGB gains for all three
color channels, so the painted materials retain their colors across browsers.

A **Animate scene details** checkbox lives quietly in the footer. The shared
`scene-motion-preference.ts` module gives OS reduced motion priority over an
explicit locally remembered pause and informs other tabs of changes. The
controller pauses outside the viewport or in hidden tabs, and hides effects
for a paused preference, reduced motion or print. No-JavaScript and unsupported
API cases preserve the original still. Decorative SVG receives no pointer,
keyboard or assistive-technology interaction.

Inspect actual phone and desktop playback, registered-source alignment and
material fidelity. Test source identity, an untransformed/unfiltered base image,
unchanged pixels outside local effect regions, genuine changing scene pixels,
production CSP, SVG/WAAPI timelines, visibility, preference and decode behavior.
The secure test harness omits only Playwright's empty screenshot-sync stylesheet;
negative controls prove that other inline styles remain blocked by production CSP.
