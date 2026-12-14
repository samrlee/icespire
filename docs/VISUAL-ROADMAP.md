# Campaign visuals — production plan

Planned December 7, 2026. Samuel initially approved living-cover work and
planning the other five formats. Cover motion shipped in PR #111 and was later
withdrawn for visual quality; Phase 1 is deferred and all recap covers are now
static. Three artifact studies, the first two character moments and the first
three-panel comic merged in PRs #112, #113 and #114; the party panorama merged
in PR #121. The character series is complete across all seven profiles after
PRs #123 and #124. The second Session 8 comic strip, showing the third window
boost, merged in PR #125. Two historical exterior studies on existing place
lore pages merged in PR #126. The timeline reuses the published recap
paintings as illustrated chapter headers after PR #127. A daylight study of
Phandalin’s inn and an isolated great-emerald study extended the existing place
and artifact series in PR #128. The Final Offering Note now has its own study,
and the Codex index reuses existing paintings on its lore cards. This plan
builds on the painterly recap covers in
[SESSION-ART.md](SESSION-ART.md). The silent trailer proposed in PR #122 was
rejected and closed without shipping. Animation and video are deferred;
continuing the still-art series does not restart either format. The ensemble
illustration establishes no new campaign event or current location.

## Release order

| Phase | Deliverable | First subjects | Ready when |
| --- | --- | --- | --- |
| 1 — withdrawn; deferred | Cover animation | Current covers, Sessions 0–10 | Revisit only with a new agreed concept and a convincing source-faithful pilot reviewed at normal phone and desktop sizes. |
| 2 — merged in PR #112 | Illustrated artifacts | Sending stones, temple ledger, Barnaby's temple sword | Each image has a cited source, clear provenance and an inspected full-size and thumbnail crop. |
| 3 — complete in PRs #113, #123 and #124 | Character moments | One scene for each of the seven party profiles | Named figures match their portraits and the selected session's appearance, cast and knowledge. |
| 4 — extended after PRs #114 and #125 | Three comic strips | The concealed hatch, the third window boost and two goodberries | A source-checked three-panel storyboard works before finished panels are generated. |
| 5 — merged in PR #121 | One party panorama | A campaign ensemble at camp | A seven-character reference lineup is consistent before the wide scene is composed. |
| 6 — PR #122 rejected; deferred | Session trailer | The silent Session 7 proposal did not ship | Agree on a deliberate audiovisual concept and review a short prototype before resuming production. |

Artifact studies establish reusable props. Character studies establish reusable
likenesses. Those references support comics and the more difficult ensemble
scene. Further source-checked stills can reuse those references. A trailer is
not the next automatic phase.

## 1. Living covers

**Status: withdrawn and deferred.** PR #111 shipped local source-pixel light
and texture animation plus dust for Sessions 0–9. It was withdrawn because the
clouds looked unnatural, candle effects read as a wiggle and dust was too hard
to see. The complete original paintings now remain static across all recap
covers, currently Sessions 0–10. Their assets, captions, responsive variants and
Open Graph previews are unchanged; the animation runtime and footer preference
have been removed. [SESSION-ART.md](SESSION-ART.md) retains this history.

Motion remains deferred following the user's visual feedback. Any future
attempt requires a newly agreed concept and one convincing, source-faithful authored loop.
Inspect actual playback at normal phone and desktop sizes for natural,
perceptible motion, stable composition and faithful material colors. Obtain
a visual review before rolling motion out across all current
recap covers (Sessions 0–10). Correct masks, running timelines and changing
pixels do not establish visual quality. Expansion remains deferred until that
visual review.

## 2. Illustrated artifacts

Five studies are implemented on existing item and document pages.
[ARTIFACT-ART.md](ARTIFACT-ART.md) records the inspected assets, source boundaries
and detail crops. The first character moments are merged as Phase 3.

**First output:** three individual object studies, each with a landscape crop
and a square detail crop. Match the oils, materials and subdued lighting of
the recap series. Keep lettering in real page text, not generated inscriptions.

1. **Sending stones:** smooth stones cut with runes; the exact rune shapes are
   interpretive. A paired studio arrangement is illustrative rather than a
   claim that both sat together in the tavern. Thom has one; do not invent a
   permanent owner for the other. Source: Session 7 and `magic-item-haul.md`.
2. **Temple ledger:** worn book with indistinct writing and a separate HTML
   caption quoting or summarizing only the established contents. Source:
   Session 6 and `abbathor-ledger.md`; Sage carries it.
3. **Temple longsword:** sound blade despite its age, without added flames,
   glowing runes or new properties. Source: Sessions 6 and 9; Barnaby's sword
   is +1 with no additional special properties.

The emerald detail reuses the Session 7 cover as a visual reference. Its
caption records Thom’s Session 9 sale to Barthen for 350 gp, with the sale
scene as its citation. The isolated arrangement is interpretive and adds no
glow, identified property or claim that Thom still carries it. Both the
landscape and square detail retain the complete stone.

The Final Offering Note's study shows one loose, partly unfolded sheet on
neutral slate. Its soft ink impressions remain indistinct in the painting.
The exact Common wording stays readable in the original page text. No seal,
signature, date, rune or other invented clue identifies its unknown author.
The cited source is Session 7, `scene-s5100d73fb7`. The studio arrangement
adds no location, owner or historical scene. The folded note in the chest
still opens at the blockquote. The loose-sheet study appears after the
article and in the gallery, recap paintings and storybook.

**Website placement:** add illustrations to the existing item/lore entries or
source recap at useful reading points. This is not a new treasury or ownership
dashboard; the earlier decision against a loot index still applies. Captions
link to the establishing recap scene, with art credit separate from narrative.

### Place studies using the same pipeline

Three paintings now accompany existing lore pages for already-visited places:
Phandalin’s inn cited to the first visit, Adabra's windmill before her Session 7
evacuation, and the broken black-stone gate at the excavation during the
Session 5 arrival after dark.
[PLACE-ART.md](PLACE-ART.md) records the exact scene citations, historical
captions, reference limits and existing responsive asset pipeline;
[place-art.json](place-art.json) retains production provenance.

The windmill's square footprint follows the public local map, superseding the
rounded outline in the Session 4 cover. It remains an exterior-only study:
neither the unseen workshop nor the later reported destruction is depicted.
The canyon gate shows no abandoned camp, underground view or new map geometry.
Location flags, map gates, map links and original prose are unchanged. One
illustration per lore page retains the full landscape composition and native
full-image and source links, without a new schema or runtime.

The inn uses a tight daylight frontage based on the public map’s broad joined
building form. It leaves other landmarks outside the frame and adds no named
watcher, readable sign, interior view or new town layout. Facade materials and
lighting remain illustrative.

## 3. Character moments

The seven-profile series is complete: Sage, Thom, Rut, Dax, Hamish, Bean and
Barnaby each have one scene on their existing profile.
[CHARACTER-MOMENTS.md](CHARACTER-MOMENTS.md) records their inspected portrait
references, source scenes and chronology. The first source-checked comic strip
is merged as Phase 4 in PR #114.

**First output:** two landscape scenes: the panther finding Sage in Session 7,
and Thom struggling under the emerald before its Session 9 sale. Use the
existing character/Phantom portraits as identity references and the relevant
recap as the pose, clothing and attendance reference.

Create a small reference sheet recording each figure's portrait, ancestry,
relative scale, distinguishing features and session-specific appearance. Check
hands, ears, equipment, proportions and recognizable face crops before a
scene goes on a page. Thom's aged appearance must not leak into earlier scenes.

PR #123 added Rut telling Sage his name at breakfast in Session 9 and Dax's
private offer to Norbus in Session 7. The final three scenes show Hamish
watching from a burned-out house in Session 8, Bean opening the offering chest
in Session 7, and Barnaby reviving Dax with Lay on Hands in Session 6. Their
exact source markers and composition limits are recorded in
[CHARACTER-MOMENTS.md](CHARACTER-MOMENTS.md).

Keep each scene's cast and timing intact: Dax's offer is private; Hamish's
street is empty; Bean's chest is still closed while she works its lock; and
Barnaby's healing does not acquire additional spell effects. The portraits,
prose and existing profile review checkpoints remain intact. In Sage's
Session 7 scene the panther is not yet named aloud. These distinctions belong
in captions and dialogue too.

**Website placement:** one source-linked illustration within the relevant recap
or character profile, with a static enlargement link if detail warrants it.
Avoid repeating the same full-size picture on every profile involved.

## 4. Comic-style scene strips

Two strips accompany existing Session 8 scenes, merged in PRs #114 and #125.
The first sits at the hatch scene: the apparently unbroken floor, first lift
and open ladder are shown without revealing the invisible people or their carried
tools. The second shows Hamish seated on Barnaby's shoulders, straining at the
high ledge and retreating after their noisy third attempt.

Session 10 adds a third strip, drawn from Rut and Barnaby’s supper by the
road. [COMIC-ART.md](COMIC-ART.md) records the checked storyboards, source boundaries
and exported panels. [window-comic-art.json](window-comic-art.json) records the
second strip's portrait references and production provenance. Each sequence
uses one location, a small cast and the recorded action. Captions and the
equivalent short descriptions remain real HTML text; the only spoken line in
the window strip is the recap's “Go, go, go.”

All three use the same authored figures and responsive stills. In a recap,
readers see three columns on desktop and ordered panels on phones. The
homepage and gallery also let readers swipe the strips directly. Each strip
has a small animated drawing above it. The window strip sits
after the original scene's last paragraph; every original prose paragraph,
stable anchor and the original hatch figure remain intact.

## 5. Party panoramas

The first panorama is implemented on the Party Roster. All seven adventurers
and Phantom appear in a portrait-referenced imagined camp, preceded in
production by two inspected lineup studies and a Bean scale correction.
[PARTY-PANORAMA.md](PARTY-PANORAMA.md) records the reference brief, cast order,
canon limits and full-composition phone treatment; exact prompts and export
provenance are in [party-panorama-art.json](party-panorama-art.json).

**First output:** a consistent reference lineup, then one wide camp panorama
and an inspected phone presentation. Match all seven existing portraits,
relative heights, ancestry, clothing and equipment before assembling the scene.

Treat a seven-person camp composition as a **campaign ensemble illustration**,
not a literal depiction of the Session 1 camp: Dax joined in Session 2. Phantom
joined in Session 7 and should only appear in an appropriate later scene or
clearly labeled ensemble. Do not silently add absent characters to a recap.

Use small group studies to resolve likenesses before generating a crowded
composition. Avoid using the wide crop if it cuts off a party member's face;
a separate mobile composition may be better than squeezing everyone together.

**Website placement:** Party Roster banner, preserving its complete aspect
ratio on phones with a native full-image link for zoom. Keep the existing
individual portraits available for identification. The journal homepage
retains its existing layout.

## 6. Short session trailers

**Status: rejected proposal; deferred.** PR #122 prepared a silent Session 7
montage of existing stills. The user expected natural motion and music or
speech; the silent treatment did not meet that expectation. The PR was closed
without merging or shipping. There is no published trailer or player.

Do not resume this format as the next automatic phase. If it is revisited,
first agree on a deliberate audiovisual concept: what moves, how music or
speech contributes, and how the result differs from viewing the stills.
Review a short actual playback prototype at normal phone and desktop sizes
before committing to a full trailer. Do not promise natural acting, lip-sync
or consistent multi-shot characters before a suitable production method has
been demonstrated.

Any future production still needs exact source citations, clear distinctions
between witnessed and reported events, licensed or original audio, deliberate
native playback, a poster, captions for speech and meaningful sound, and an
HTML transcript. Keep the recap's still cover and readable prose available.

## Shared production checklist

The Codex index places each entry's first full landscape above its text.
The heading names the link around the image, category, title and summary.
Entries without art keep their text. Index art loads lazily, uses responsive
variants capped at 1440px for stacked tablets and disappears in print while
all text remains. The Bestiary and faction emblems keep their own links.

The timeline uses the existing cover assets in chronological order, with a
full landscape beside each session's linked heading and summary on desktop,
stacked above them on smaller screens. It adds no new artwork or campaign
facts. Dates, journey events, scene links and visited-place links retain their
existing sources and gates. Only the first chapter's artwork loads eagerly;
later images are lazy and printing keeps the text without the art. Coverless
sessions retain a text-only header. Animation and video remain deferred.

- Attach a published recap/scene to each depicted event. Distinguish literal
  moments, reported events and clearly labeled symbolic/ensemble illustrations.
- Reuse the series' art direction and existing portraits. Verify cast, timing,
  ownership and what each character witnessed; do not add module knowledge.
- Keep prompts, references, generation/edit notes, source files and final art
  credits together. Keep working originals outside the public repo until ready.
- Inspect a full-size proof, small card, phone crop, light/dark page and text
  alternative. For motion/video, inspect the still fallback and pause behavior.
  Compare rendered frames at normal phone size; a running animation declaration
  alone does not establish visible movement.
- Add schema/publication support only when the first asset needs it. Reuse
  existing gates, responsive images and source anchors; drafts stay unlisted.
- Run the relevant type/build/publication/browser checks. Avoid new runtime
  services or dependencies for effects that local assets and native controls
  can deliver.
