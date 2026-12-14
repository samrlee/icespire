# Campaign comic strips

Four three-panel strips accompany their source scenes in Sessions 2, 8 and 10.
All retain the original recap prose and scene anchors, with selectable HTML
captions, source citations and a short text equivalent.

## Too many questions

The [Gnomengarde kitchen](../src/content/sessions/session-2.md#scene-s079c229890)
comes just before the encounter with Facktoré. In the first panel, the baker
kneads dough among the mushrooms, oil and wine. In the second, Rut steals
a slice. In the third, the baker kicks Thom in the shins for asking too many
questions. His uniform is still intact. The strip keeps Hamish’s lesson and
the directions to the king in the original paragraph.

The baker’s appearance, the kitchen and the food are illustrative. The first
painting supplied the reference for the other two. The portraits of Rut and
Thom supplied their likenesses, allowing for Thom’s later change in age.
The [art record](kitchen-comic-art.json) lists the prompts, references,
captions and file hashes. The 4:3 paintings retain the full frame at 1448,
960 and 480 pixels wide. A small drawing of a steaming loaf and mushrooms
marks the strip in the gallery.

## Three moments at the hatch

Created December 8, 2026 as the first scene strip in
[VISUAL-ROADMAP.md](VISUAL-ROADMAP.md). Three separate 4:3 paintings follow the
concealed Exchange hatch from a flat floor to an open ladder. The Session 8
cover supplies the room's visual reference. The furnishings, camera and exact
geometry remain illustrative rather than a measured office map.

### Checked hatch storyboard

| Panel | Depiction | Selectable caption | Published source |
| --- | --- | --- | --- |
| 1 — Closed | Ordinary floorboards continue across the concealed hatch, with no hatch outline, handle or exposed hardware. | The trap door closed. The floor was flat. | Session 8, `scene-sb893d2e8ff` |
| 2 — Released | The near edge lifts just enough for fingers; only a narrow dark gap is visible. | Bean worked the catch. The door lifted off the floor. | Session 8, `scene-s4fb47213c9` |
| 3 — Open | The lid stands open and upper ladder rungs disappear into darkness. | They went down the ladder. Thom could see; Bean could not. | Session 8, `scene-s4fb47213c9` |

The sequence and captions were checked before generating the finished panels.
The intervening office search and Thom's unsuccessful dagger attempt remain in
the recap and in the figure's short text equivalent. The panels select moments;
they do not replace the prose or imply the catch opened immediately after the
last guard left.

Session 8's `scene-s52e62f9e6b` establishes that Thom, Bean and everything they
wore or carried were invisible. The paintings therefore contain no visible
people, ghost outlines, hands, carried tools, personal shadows or footprints.
The physical hatch remains visible. Its catch is worked out of sight; the
paintings do not invent an exposed lock, keyhole, lever or mechanism diagram.

Thornton and all three guards have left, and the shutters are closed. Only the
upper ladder is shown. No underground floor plan, hall, occupants, traps or
treasure appear. The caption records that Thom could see and Bean could not;
these source scenes do not name the mechanism of his vision.

### Hatch files and website placement

Masters and responsive variants live in
`public/images/comics/session-8-hatch/`: `closed`, `catch` and `open`, each with
a full-size WebP and 480px/960px variants. All retain the 4:3 composition.
The PNG originals stay outside the repository. [comic-art.json](comic-art.json)
records prompts, reference dependencies, source scenes, inspection notes,
dimensions, byte counts and hashes.

One authored HTML figure sits within Session 8's existing
`scene-s4fb47213c9` scene, after Bean releases the catch. The anchor still leads
to the original prose, and the original ending follows the strip. All existing
recap prose is preserved. An ordered list gives the panels a fixed reading order: three
columns on desktop and one column on phones. Captions, numbers, source links,
the short text equivalent and art credit are real page text. Each descriptive,
lazy-loaded image has intrinsic dimensions, responsive candidates and an
ordinary full-panel link. The strip works without JavaScript.

## The third window boost

The second strip follows Hamish and Barnaby's third attempt to reach the
Exchange's high back window. All three panels cite Session 8's existing
`scene-s8d4edca676` scene. The existing Hamish and Barnaby portraits supply the
likenesses, clothing and relative proportions. The window, building and camera
remain illustrative rather than a measured exterior map.

### Checked window storyboard

| Panel | Depiction | Selectable caption | Published source |
| --- | --- | --- | --- |
| 1 — Seated | Hamish sits on Barnaby's shoulders beneath the high window. | On the third attempt, Hamish sat on Barnaby’s shoulders. | Session 8, `scene-s8d4edca676` |
| 2 — Straining | Hamish grips the ledge but remains seated, unable to pull himself higher. | He caught the ledge, but had no leverage to lift himself. | Session 8, `scene-s8d4edca676` |
| 3 — Retreat | Both have come down and hurry away from the window. | “Go, go, go.” They came down and hurried away. | Session 8, `scene-s8d4edca676` |

Keep the awkward seated position distinct from a successful standing boost.
Hamish can see only the tops of the heads inside. The short text equivalent
also records that their noise made the people inside turn toward the glass.
Do not add an outside pursuer, invent a successful view of the room or place
the rest of the party in the two-character composition. The only dialogue is
the recap's “Go, go, go,” kept in real page text.

### Window files and website placement

Masters and 480px/960px responsive variants live in
`public/images/comics/session-8-window/`: `seated`, `straining` and `retreat`.
Each has a full-size WebP and preserves the same 4:3 composition. Exact prompts,
portrait references, source boundaries, export details and review notes are in
[window-comic-art.json](window-comic-art.json).

The new figure follows the third-window scene's final paragraph, before the
divider and the next scene marker. Its outer ID is `recap-comic-window`; its
title ID is `recap-comic-window-title`. The original hatch figure, its IDs and
all original prose remain unchanged.

## Two goodberries

The Session 10 strip follows the last paragraph of
[`scene-goodberries`](../src/content/sessions/session-10.md#scene-goodberries),
“Supper by the road.” The storyboard was checked against that scene before
painting. Rut makes fresh berries. Dax had already spat out an older one.

| Panel | Painting | Caption |
| --- | --- | --- |
| 1 | Rut peers from a bush as the first berry bounces away from Barnaby’s tabard. | The first berry bounced off Barnaby’s chest and into his lap. |
| 2 | A close view of a burst of golden fruit against a closed eyelid. | Rut threw the second one harder. It burst against Barnaby’s eye. |
| 3 | Barnaby tastes the pulp from his glove as Rut glowers at him. | Barnaby wiped it off his face and ate it. Rut scowled. |

The original character portraits supplied the likenesses for the opening
panel. Each later painting used the preceding art for continuity. The skin
of the fruit, the light and the road are artistic interpretations. The
reactions share one frame in the last panel. The other campers stay outside
the frame.

The 1448 × 1086 original WebPs and their 960px and 480px variants live in
`public/images/comics/session-10-goodberries/`. The [art record](goodberries-comic-art.json)
includes prompts, references, inspection notes, dimensions and hashes. The
generated PNGs stay outside the repository.

## Shared HTML pattern

Each strip lives in an outer `figure[data-recap-comic]` in the recap Markdown.
Keep the title in an `h3`, the introduction in `.recap-comic-intro` and the
panels in the existing numbered list. Each `.recap-comic-panel` needs the
original link, responsive image, descriptive alt text, caption and a
`.recap-comic-source` link to a scene in that recap. Use an image folder
named `session-<number>-<kind>`. The kind selects a title drawing from
`ComicFlourish.astro`.
Each ordered list forms three equal columns on desktop and stacks in reading
order on phones. Full images open through ordinary links. Generated HTML
validation checks image, master and source links, including image/source
`srcset` candidates. Draft sessions retain the existing route, search and
social-card publication gates.

The homepage and gallery read these figures from published recaps. Their
strips use the same native scrolling as the homepage recap rows. The loaf,
berry, window and hatch drawings move once on entering view, unless the reader
prefers reduced motion. All panel paintings stay still. The full-screen
reader links to the exact scene for each panel and offers thumbnail buttons
on tall phones. The original image and recap links work without scripts.
