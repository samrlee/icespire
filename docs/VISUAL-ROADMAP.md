# Campaign visuals — production plan

Planned December 7, 2026. Samuel approved implementing living covers now and
planning the other five formats. Continuing that plan, Phase 2 now supplies
three illustrated artifacts. Phase 3 now supplies two portrait-referenced
character moments. This plan builds on the painterly recap covers
in [SESSION-ART.md](SESSION-ART.md). The three later formats remain planned work,
not already generated assets or approved changes to campaign canon.

## Release order

| Phase | Deliverable | First subjects | Ready when |
| --- | --- | --- | --- |
| 1 — implemented in PR #111 | Three living recap covers | Emerald chamber, Exchange hatch, Mountain's Toe exterior | Movement is readable at normal phone size within 3–5 seconds, pauses reliably, and has a complete still fallback. |
| 2 — implemented in PR #112 | Illustrated artifacts | Sending stones, temple ledger, Barnaby's temple sword | Each image has a cited source, clear provenance and an inspected full-size and thumbnail crop. |
| 3 — this change | Character moments | The panther finds Sage; Thom carrying the emerald | Named figures match their portraits and the selected session's appearance, cast and knowledge. |
| 4 | One comic strip | The concealed hatch, or Rut stuck under the door | A source-checked three-panel storyboard works before finished panels are generated. |
| 5 | One party panorama | A campaign ensemble at camp | A seven-character reference lineup is consistent before the wide scene is composed. |
| 6 | One short session trailer | Session 7, using the established cover and selected stills | Storyboard, mobile playback, captions/transcript and export have been checked together. |

Artifact studies establish reusable props. Character studies establish reusable
likenesses. Those references support comics and the more difficult ensemble
scene; finished stills then supply the trailer. Deliver one finished example of
each format before increasing its volume.

## 1. Living covers

**Current deliverable:** use the existing stills for Sessions 7, 8 and 9, with
local decorative layers on the full recap page. Keep the source image, alt
description, caption and intrinsic dimensions intact. Archive/home cards and
social previews use the still artwork.

- **Session 7:** a few dust motes in the chamber's light shaft, very restrained
  highlights on the Mage Hand and emerald facets. The emerald reflects light;
  it does not acquire a new magical aura. Preserve the instant before the blast.
- **Session 8:** candlelight at the flame and its nearby reflection, with the
  closed shutters and open concealed hatch retained. No visible thieves,
  moving hatch or newly revealed passage.
- **Session 9:** slowly drifting cloud/haze in the sky. The entrance remains
  opaque; Don-Jon and the mountain stay anchored. No dragon silhouette or
  interior reveal.

Use lightweight decorative CSS/SVG layers aligned to the original picture's
coordinates. Avoid whole-image zooms, scroll-linked parallax or large animated
blur filters. The treatment should be noticeable when looking at the picture
and quiet when reading the recap.

Provide a keyboard-operable pause/resume control. Reduced-motion preferences
start with an ordinary still image; motion can be explicitly requested, and a
later OS preference change revokes that override. JavaScript failure leaves the
still image. Print follows the existing policy of hiding covers and must stop
their animation. Suspend work
outside the viewport and in a hidden tab; returning to the page must retain
the reader's manual pause. No audio, video download, third-party player or
new image request is needed for this phase.

**Next batch:** evaluate the candlelit Session 0 setup, Session 1 campfire,
Session 2 lantern and Session 3 chandelier against the reviewed lighting preset.
Evaluate wind/clouds at Umbrage Hill separately. Leave the jelly and ball-bearing
covers still until a local effect improves their composition; movement is not
a requirement for every picture. Inspect each new source alignment rather
than applying a preset based only on its session number.

## 2. Illustrated artifacts

The first three studies are implemented on the existing item and ledger pages.
[ARTIFACT-ART.md](ARTIFACT-ART.md) records the inspected assets, source boundaries
and detail crops. Character moments follow as Phase 3.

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

An emerald detail can reuse the cover as a visual reference, but its caption
must preserve the Session 9 sale to Barthen. Do not present it as currently
carried by Thom.

**Website placement:** add illustrations to the existing item/lore entries or
source recap at useful reading points. This is not a new treasury or ownership
dashboard; the earlier decision against a loot index still applies. Captions
link to the establishing recap scene, with art credit separate from narrative.

## 3. Character moments

The first two scenes are implemented on Sage's and Thom's existing profiles.
[CHARACTER-MOMENTS.md](CHARACTER-MOMENTS.md) records their inspected portrait
references, source scenes and chronology. A source-checked comic storyboard
is the next production phase.

**First output:** two landscape scenes: the panther finding Sage in Session 7,
and Thom struggling under the emerald before its Session 9 sale. Use the
existing character/Phantom portraits as identity references and the relevant
recap as the pose, clothing and attendance reference.

Create a small reference sheet recording each figure's portrait, ancestry,
relative scale, distinguishing features and session-specific appearance. Check
hands, ears, equipment, proportions and recognizable face crops before a
scene goes on a page. Thom's aged appearance must not leak into earlier scenes.

Further candidates: Rut telling Sage his name at breakfast in Session 9, or
Dax's private offer to Norbus in Session 7. The latter includes only those two;
the other party members did not witness it. In the Session 7 scene the panther
is not yet named aloud. These distinctions belong in captions and dialogue too.

**Website placement:** one source-linked illustration within the relevant recap
or character profile, with a static enlargement link if detail warrants it.
Avoid repeating the same full-size picture on every profile involved.

## 4. Comic-style scene strips

**First output:** a three-panel storyboard, followed by finished panels only
after the sequence and source text have been checked. Prefer one location,
two focal characters and a single clear action.

For the invisible break-in, use the open doorway, apparently empty office,
and opened floor hatch as three readable beats. If invisible figures are shown
for reader orientation, define that as an illustration convention explicitly;
do not imply guards could see them. A literal empty-room treatment is simpler.

For Rut under the door, illustrate only recorded actions. Sage's instruction
to Phantom is not proof that a particular rescue action happened. The guard
threw the knife and missed; do not attribute it to Sage.

Keep any dialogue verbatim from the recap and in selectable HTML with a
descriptive reading order. Do not invent thought bubbles or new punchlines.
Export separate panels so they form a strip on desktop and stack in order on
phones. Include an equivalent short text description. No auto-advancing carousel.

**Website placement:** inline at the source scene, preserving its existing
anchor and jump/bookmark links. A first strip should replace no recap prose.

## 5. Party panoramas

**First output:** a consistent reference lineup, then one wide camp panorama
and an inspected phone crop. Match all seven existing portraits, relative
heights, ancestry, clothing and equipment before assembling the scene.

Treat a seven-person camp composition as a **campaign ensemble illustration**,
not a literal depiction of the Session 1 camp: Dax joined in Session 2. Phantom
joined in Session 7 and should only appear in an appropriate later scene or
clearly labeled ensemble. Do not silently add absent characters to a recap.

Use small group studies to resolve likenesses before generating a crowded
composition. Avoid using the wide crop if it cuts off a party member's face;
a separate mobile composition may be better than squeezing everyone together.

**Website placement:** party page banner first. Consider the homepage only
after the page's existing actions, briefing and latest recap remain prominent.
Keep the existing individual portraits available for identification.

## 6. Short session trailers

**First output:** one 15–30 second Session 7 trailer assembled from approved
stills, slow camera moves, clean title cards and a closing recap link. The
emerald chamber, sending stone and road scenes provide a coherent sequence.
The party did not witness the dragon attack: use the messenger's report as
text, not invented footage of the attack or dragon.

Storyboard four or five shots with exact source links and a timed text track
before rendering. Start with existing art and conventional editing; full
character/action generation is a separate production choice after a suitable
video tool and its output quality are established. Do not promise lip-sync,
consistent multi-shot actors or footage that has not been produced.

Export a 1080p landscape MP4 with a WebP poster; make a portrait edit only if
the crop and titles remain readable. Target a small file (roughly 15 MB or
less for this length) and use native controls with `preload="none"`. Playback
is deliberate, including on phones and with reduced motion. Provide an HTML
transcript; add captions for any speech or meaningful sound. Start silent;
optional music must be licensed/original, independently muteable and credited.

**Website placement:** an optional player below the recap introduction or in
a future media collection once several trailers exist. It should not replace
the fast-loading recap cover or start playing automatically on the homepage.

## Shared production checklist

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
