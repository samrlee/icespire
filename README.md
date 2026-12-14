# Dragon of Icespire Peak — Campaign Website

The chronicle of our D&D campaign: session recaps, a running campaign summary,
the party roster, an NPC directory, and a faction & lore codex.

Built with [Astro](https://astro.build) and deployed to Cloudflare Pages at
**https://icespire.ghostbloods.net/** (deploys automatically on every push
to `main`).

**Picking this up cold — or handing it to an AI coding tool?** Start with
[`AGENTS.md`](AGENTS.md): how the repo works, what is generated, and what must
never be published. Then [`docs/TABLE-FACTS.md`](docs/TABLE-FACTS.md) for who is
at the table and the house rules they play by,
[`docs/CAMPAIGN-CANON.md`](docs/CAMPAIGN-CANON.md) for what is established in
play and who knows it, [`docs/SESSION-WORKFLOW.md`](docs/SESSION-WORKFLOW.md) for turning a recorded
session into a published recap, and
[`docs/WRITING-STYLE.md`](docs/WRITING-STYLE.md) for the chronicle's voice.
[`docs/TRANSCRIPT-BRIEF.md`](docs/TRANSCRIPT-BRIEF.md) packs all of that into
one prompt you can paste into a chat that has no access to this repo.
This README stays the reference manual for the collections and subsystems below.

## Site structure

| Nav item | Route | Source |
| --- | --- | --- |
| Recaps | `/sessions/` | `src/content/sessions/` |
| Campaign history | `/campaign/` | `src/pages/campaign.md` (single running page, edit in place) |
| Map | `/map/` | `src/content/locations/` + `src/content/journey/` |
| Battle map | `/battle-map/` | Official campaign maps, optional local art and party portraits |
| Party | `/characters/` | `src/content/characters/` |
| NPCs | `/npcs/` | `src/content/npcs/` |
| Relationships | `/graph/` | derived from `src/content/npcs/` + `factions/` + `characters/` |
| Codex | `/codex/` | factions (`src/content/factions/`) + lore (`src/content/lore/`) |
| At the table | `/play/` | current state, player notes, published maps and table rules |
| Search (`⌘K`) | `/search-index.json` and `/gallery-search.json` | published text and gallery catalog |
| Ask | `POST /api/ask` | `functions/api/ask.ts` (Cloudflare Pages Function) |

## Adding content

All content lives as Markdown files — one file per entry. Copy an existing file,
rename it, and edit. Everything here is the real campaign — Sessions 0–10 as
played, with the roster, NPCs, factions, lore and places they turned up in. The
design system's original sample data is gone; match what is already written
rather than the shape of a fresh install. [`docs/WRITING-STYLE.md`](docs/WRITING-STYLE.md)
covers the voice, and [`docs/SESSION-WORKFLOW.md`](docs/SESSION-WORKFLOW.md) the
process for adding a session.

- **Sessions**: `session-8.md` etc. Frontmatter: `title`, `sessionNumber`, `date`,
  `summary` (the card excerpt), `playersPresent`, optional `charactersPresent`
  (explicit character IDs for the recap cast), optional `draft: true` to omit
  the recap and its social image from the website entirely. Optional `cover`
  contains `image` (a local public path), descriptive `alt`, and optional
  `caption` and `credit`; see [Recap artwork](#recap-artwork).
- **Characters**: `name`, `player`, `ancestry`, `class`, optional `level`,
  `status` (active/retired/dead/missing), `tagline` (one-line bio on the card),
  `traits` (short pill labels), optional `portrait`.
- **NPCs**: `name`, `role`, `affiliation` (shown as "Role · Affiliation"),
  `status`, plus `note` (directory blurb), optional `faction` (a faction
  file's name, for linking) and `firstAppearance`. `status` is the NPC's
  disposition toward the party and drives both the status pill and the colour
  of their line on the relationship graph — so keep the bar for `ally` high:
  - `ally` — has given the party real, material aid, or is a committed
    friend/asset who'd take their side. **Not merely polite** — an NPC *earns*
    ally, they don't start there.
  - `hostile` — actively opposed (renders in ember, "Hostile").
  - `unresolved` — a relationship the story hasn't settled, owed a reckoning
    either way (renders as "Unresolved Thread").
  - `at-large` — a wildcard the party has lost track of: escaped, fled, or
    otherwise unaccounted for and still out there. Renders as "At Large".
  - `deceased` — dead, and known to the party to be dead. The relationship is
    over; what they left behind may not be.
  - `neutral` — met and non-hostile but uncommitted: townsfolk, patrons,
    one-off contacts, the newly-met. Renders as "Neutral". This is the
    default.
- **Factions**: `name`, `type`, `status`, `alignment`, `summary` (codex panel text).
- **Lore**: `title`, `category` (places/history/items/…), `summary`.
- **Locations** (`src/content/locations/`): places on the campaign map. `name`,
  `x`/`y` (map coordinates in the SVG's 1344×1872 space), `kind`
  (town/settlement/landmark/dungeon/camp/lair), `status`
  (`visited`/`known`/`rumored`/`unknown` — only `visited` places get map
  markers, panels, location search results, or prose links), optional `danger` (ember marker,
  reserved for real threats), `firstVisited` (session number), `summary`
  (tooltip/panel one-liner), `labelPlacement` (top/bottom/left/right), and
  optional `lore`/`faction` slugs to link from the detail panel. The body is
  the panel write-up.
- **Journey** (`src/content/journey/session-N.yaml`): one YAML file per
  session. `route` is the ordered list of location slugs the party travelled
  through (consecutive stops become route segments on the map — include
  intermediate stops on return trips so the trail overlaps instead of cutting
  a new line). `events` pins notable moments to a location: `title`, `at`
  (location slug), optional `note`, and `kind`
  (`battle`/`discovery`/`social`/`omen` — battles pin in ember). Unknown slugs
  fail the build.

### NPC directory

Select a portrait to swipe through the visible NPCs in alphabetical order.
The viewer shows the role and artwork credit and links to the current profile.
Profiles also open the original at full size. The directory requests responsive
thumbnails up to 256 pixels wide. Disposition and faction filters combine,
show a live result count, and reset to the complete list. Faction options
use explicit `faction` references. **No faction recorded** means only that the
reference is absent. Without JavaScript, the filters stay hidden, all profiles
remain available and portrait links open the original artwork directly.

The Codex uses the first illustration on each illustrated lore entry. Factions
have decorative emblems in `FactionEmblem.astro` keyed by faction ID. Their
details move briefly on hover, keyboard focus or arrival at the faction page.
They also appear with affiliated NPCs in the portrait viewer on tall screens.
The animations respect reduced motion. Faction pages link back to NPCs with
that explicit `faction` reference.

### The maps

`/map/` renders a custom SVG of the Sword Coast
(`src/components/map/MapTerrain.astro` — terrain only; markers, route, and
event pins are generated from the content collections by
`src/pages/map/index.astro`). The geography follows the official Sword Coast
map in `offical-assets/Maps/`. The atlas uses a tracing. Only the separate
[DM battle map](#battle-map-for-the-dm) serves original scans. The full reference sheet uses a 1344×1872 coordinate space
and five-mile hexes. Only visited places are labelled; all other terrain is unnamed.
Ordinary scrolling over the map moves the page. On phones and narrow windows,
**Explore map** opens a viewport-sized native dialog: drag/pinch or use the
zoom buttons, then **Done** returns to the same page position. The dialog keeps
its exit and zoom controls visible, locks background scrolling, and restores
keyboard focus. Selecting a region marker closes it and opens that place's
page details. The page preview is bounded in height, including landscape phones;
SVG coordinates and marker sizing account for letterboxing without stretching
the drawing. On wider windows, Explore enables inline drag/pinch or arrow-key
panning. Ctrl/⌘ with the wheel zooms without Explore, and zoom buttons remain
available in both views. Local maps use the same viewer, with an expandable
key containing the same published landmarks as the page. The key scrolls
independently, and compact/enlarged-text layouts preserve the canvas and controls.
The viewer also follows the visual viewport after browser pinch zoom; at very
large zoom, its keyboard-focusable zoom toolbar scrolls horizontally.
Markers and the visited-place picker's **View place** button open
a detail panel with links to recaps and codex entries, and
`/map/#location-slug` deep-links to a location. A recap links to
`/map/?session=N` to replay its published journey step. Opening a later
place advances the route to its first appearance. Play follows each session’s
published curves, pausing at discoveries. The controls let readers pause,
resume or restart. Reduced motion advances the same steps with a fixed overview.
The place notes always
show current information. Terrain colors live in the
Campaign Map section of `src/styles/global.css` and follow both themes.

**Local sub-maps** live in `src/components/map/submaps/` (one SVG component
per site, registered in `registry.ts` with a numbered legend). A sub-map page
(`/map/<slug>/`) is only built — and only linked from the region map's
detail panel — while its location's status is `visited`. Every official site
has a component, including the places the party has not found, but nine of
those are old placeholders rather than publishable tracings. Before revealing
one after a session, redraw and audit its component and registry entry, then
flip its location's `status` (`unknown` → `visited` shows both the region
marker and the local map). The full status ladder:

- `unknown` — undiscovered, not published as a location
- `rumored` — heard about, but not labelled or linked on the map
- `known` — sighted, but not labelled or linked on the map
- `visited` — labelled on the region map; local map published when its interior gate allows

The visited-only rule lives in `src/lib/map-publication.ts` and is shared by
map data, recap/timeline/lore map links, encounter destinations, location search
documents, and prose links.
The same module owns local-map and interior eligibility. Map events and replay
also exclude unvisited locations and draft sessions. Unvisited waypoints do
not create shortcut route arcs or arrows in the journey list/replay text;
an ellipsis separates visible stops when the route between them is withheld.
The published recaps remain the record of
what the party heard or saw; the map does not label those places early.

Every published atlas map is a measured tracing of its official scan, redrawn in
the site's palette. The coordinate spaces, working order, publication gates,
pre-publish audit, and list of placeholder maps still to redraw are in
[`docs/MAP-STYLE.md`](docs/MAP-STYLE.md). Read it before drawing or editing one.

Because the sub-maps are our own drawings and still being reworked, every
sub-map page carries a "work in progress" caveat above the map, and the region
map repeats it in one line under the local-map quick links (`.map-wip` /
`.map-wip-note` in `global.css`). Drop both if the maps ever settle.

Frontmatter is validated at build time (`src/content.config.ts`); a bad field
fails the build with a pointed error.

### The relationship graph

`/graph/` ("The Political Web") renders an inline SVG force-of-allegiance
diagram — the party at the centre, factions on an inner ring, and every NPC on
an outer ring clustered beside the faction they answer to
(`src/pages/graph/index.astro`). Nothing new to author: it is generated from
the existing `npcs`, `factions`, and `characters` collections at build time.

- **Lines carry disposition.** A solid line's colour is a figure's stance
  toward the party — ally (green), hostile (ember), unresolved thread (gold),
  or at-large/neutral (frost) — reusing the NPC `status` values and the same
  status tokens as the pills. A faction's free-text `alignment` collapses onto
  the same four buckets.
- **Dashed lines are membership** — an NPC's `faction` slug draws a quiet grey
  tie to that faction's hub.
- The party has a seven-star campfire seal. Factions use their Codex emblems.
  NPCs use 128px portrait thumbnails where available and a question mark
  otherwise. Selecting a node traces the connections once and opens its
  detail panel. Reduced motion keeps the highlight static.
- On phones the party seal opens the roster. Swipe the faction cards or use
  the arrows to browse allegiances. **Show connections** opens a faction's
  details without expanding the drawing. Closing returns focus to the opening
  control. Ordinary profile links work without JavaScript.
- The drawing uses the maps' explicit Explore mode and zoom buttons
  (`src/scripts/map-viewer.ts`). On phones **Show relationship graph** expands it.

To grow the web, just add NPCs and factions as normal — set an NPC's `faction`
to cluster it, and its `status` to colour its line.

### Design elements inside recaps

Markdown blockquotes render as gold-bordered pull quotes automatically. Add an
attribution with a `<footer>` line inside the quote:

```markdown
> May all offerings to Abbathor forever cease. If you have found this room and
> you have survived, take what remains.
>
> <footer>— the note left in the last offering chest</footer>
```

Attribute the quote the way the chronicle would — a character, a document, a
voice — never with a player's real name; those stay in frontmatter.

Callout boxes (game mechanics stay out of narrative prose per the design system):

```html
<div class="callout loot">           <!-- or magic-item / house-rule -->
  <div class="callout-label">Loot</div>
  <div class="callout-title">The Great Emerald &amp; the Last Offering</div>
  <div class="callout-body">150 gold and 70 tarnished silver, left with written
  permission to take it.</div>
</div>
```

The `house-rule` variant is for a ruling the DM made at the table; the standing
ones are collected in [`docs/TABLE-FACTS.md`](docs/TABLE-FACTS.md).

Character portraits go in `public/images/characters/` and are referenced as
`portrait: /images/characters/sage.webp`.

NPCs also accept `portrait`, plus optional `portraitCredit` for the profile
caption. Generated campaign portraits live in `public/images/npcs/`; existing
official artwork can use `public/images/creatures/`. Credits must distinguish
generated art from official illustrations. Portraits feed recap casts and
entity hover cards automatically. See [the NPC art inventory](docs/NPC-ART.md)
for sources and remaining gaps.

Keep those original portrait paths in frontmatter. `src/lib/portraits.ts` and
the static `/portraits/[image].webp` endpoint generate 64, 128, 256, 512, and
768-pixel-wide WebP variants (capped at source width) from character/NPC portraits.
Content hashes in their filenames change when the art changes. No new source
art or manual thumbnail files are needed. The shared `Portrait.astro` component
supplies responsive sources and dimensions to recap avatars, the homepage party
strip, and roster cards; entity previews use the same variants. Existing CSS
keeps each display crop, while profile pages retain original images and credits.
The generated images stay out of the sitemap. The publication suite validates
the candidates, source proportions, original bytes, and reduced thumbnail size.

## Current campaign state

`src/content/current-state/current.yaml` supplies **Where we left off** on the
homepage, campaign summary and briefing, plus a search/Ask document. Update it
once after publishing a recap. Keep the historical prose separate.

| Field | Meaning |
| --- | --- |
| `sourceSession` | Published recap ID, such as `session-9`; supplies the as-of number and date |
| `illustration` | Optional `{ npc: phantom, location: shrine-of-savras }`. Selects that NPC's first illustration from the source session when a group is at that visited location. Remove or replace the selection when the party moves on. |
| `groups` | One or more groups at the continuation point; separate them when the party splits |
| `groups[].label` | Short heading shown on the homepage and in the full update. When the party splits, identify who is where. |
| `groups[].characters` | Nonempty list of character IDs; no character may repeat across groups |
| `groups[].summary` | Brief situation grounded in the cited recap |
| `groups[].details` | Optional plain-text bullet points; preserve knowledge, agreements and payment distinctions |
| `groups[].location` | Optional location ID; only visited locations receive region-map links |

The build rejects missing/draft source recaps, unknown characters or locations,
and repeated members. A newer published recap produces a visible freshness
notice; the old snapshot never silently claims to describe that newer session.
Do not infer present spell slots, health or resources from an earlier rest.

`CurrentState.astro` renders the compact homepage and both full updates through
`getCurrentState()`. Open the painting or a portrait and swipe through the
party in group order. Groups without eligible artwork keep their labels and
portraits. The print view keeps names and details. Search uses the same
snapshot text without adding any illustration captions or credits.
The campaign Markdown retains its history and open threads,
with open threads first. Its `showCurrentState: true` frontmatter makes
`MarkdownPage.astro` render the page title and snapshot ahead of the contents rail.
Existing campaign routes and heading anchors remain available.

## Search

Open Search from the header, `⌘K`/`Ctrl-K`, or `/`. Global search fetches
the published chronicle from `/search-index.json` and the gallery from
`/gallery-search.json`. The browser ranks matches and highlights the
original text. Ask uses only the chronicle. An unavailable gallery index
leaves text search usable. Catch up starts with a limited search described
under [Player tools](#player-tools).

The first illustrated global result loads a separate
`/search-art.json` lookup. Portraits use 64 and 128 pixel versions.
Places, recaps, paintings and first comic panels use images up to 160 pixels wide.
Recap parts reuse their chapter cover. A missing image leaves a small
initial or session number beside the result. This visual lookup stays
outside the text index, Ask citations and saved answer versions.

**The index publishes only what the site publishes**, and that is the rule to
keep when editing it. Each collection is filtered exactly as its page filters:
a `draft` recap and an unvisited location are absent from the index. A place becomes a
location search result when its status changes to `visited`, matching its
map panel. Add a collection to `buildSearchIndex()` and you must bring its
publish gate with it; reaching for a bare `getCollection()` there is how a
spoiler ships.

Ranking is deliberately small: every term has to appear somewhere in an entry
for it to place at all (so "dax mine" means both, not either), and a hit
counts most in a name, then a subtitle, then body prose. Snippets are built
from DOM nodes rather than an HTML string, so campaign prose can never smuggle
markup into the palette.

Nothing about this changes the CSP — the palette's script bundles to an
external file under `/_astro/` (already covered by `script-src 'self'`), and
the index fetch is same-origin, which `connect-src 'self'` already allows.

An exact **Session N** lookup puts the published recap first, then its parts
in reading order and explicit references to that session. Exact menu labels
and **Open threads** can also go straight to a page. These shortcuts live in
the palette only. On phones, scroll up within a long recap to reach Search.

Search initially shows eight ranked matches, with **Show more results** adding
eight at a time until all matches are accessible. Type buttons use the kinds in
the published index and filter before the display limit. Query edits and type
changes reset the batch; closing resets the query, filter and expansion.
Arrow keys select only visible results, and Enter without a selection keeps the
palette open. Filters affect search only: Ask continues to use the published
chronicle and still requires its own explicit button press.

## Ask the Chronicle

The endpoint accepts same-origin browser requests and clients without an Origin
header. Invalid, opaque (`null`), and different origins return JSON 403 responses;
origin checks are not authentication or rate limiting. Request bodies are capped
at 4 KiB of UTF-8 bytes before JSON parsing, independently of Content-Length,
and oversized streams are cancelled with a JSON 413 response. The existing
400-character trimmed question limit remains. Invalid JSON, invalid UTF-8, or
missing/invalid questions return JSON 400. `npm run test:ask` tests these request
paths with mocked retrieval/model calls as well as the passage-selection logic.

Three ways in, because a feature nobody finds may as well not exist: the
header button (**Search or ask**), an **Ask the chronicle** button in the
homepage’s Explore row, and `⌘K`/`/` as before — all opening the same palette. Opening
it empty now shows what the chronicler does, with a few real questions as
one-click examples, rather than an empty box that only looks like search.

Under the search results, the palette offers to put the question to a model:
`functions/api/ask.ts` retrieves the few published entries that bear on it and
hands **only those** to Llama 3.3 70B through Cloudflare's Workers AI binding.
Search answers first and for free; the model runs only when a reader decides
the list didn't answer them, so a call is always a choice rather than a side
effect of typing.

**The Workers AI binding is configured and the feature is live.** It was set
up once in the Cloudflare dashboard: Workers & Pages → icespire → Settings →
Bindings → Add → Workers AI, variable name `AI`. Pages Functions cannot declare
this binding in a config file, so that dashboard entry is the only thing
holding it — if it is ever removed the endpoint answers 503 and the palette
says so, and search carries on unaffected.

There is **no API key anywhere in this repo**. The binding is the credential,
so there is nothing to leak, nothing to rotate, and no spend cap to set.

Three measured numbers shape the code, all from probing the live API (the
working is in `docs/ROADMAP.md`):

- **The context window is 24,000 tokens**, and Cloudflare counts `max_tokens`
  against it — exceed the sum and the call fails `413`/`5021`. The whole
  campaign is ~27,600 tokens, so it does *not* fit. Retrieval is what makes
  this work at all, not an optimisation.
- **~124 Neurons per question** at these prompt sizes, against a free
  allowance of 10,000/day. Bigger questions that pull five long recaps cost
  nearer 400. Call it 25–80 questions a day free, then ~$0.0014 each.
- **The model refuses cleanly** when the entries don't cover the question,
  including when it plainly knows the published module — asked what is inside
  Axeholm, which the party has not found, it answered "The chronicle does not
  record that" rather than reciting the book.

The system prompt is tuned between three failures that pull against each
other, so change it with all of them in mind.

1. **Too loose** and the model answers from its own knowledge of the module,
   telling players what is in rooms they have never entered.
2. **Too strict** and it refuses questions the chronicle plainly answers. The
   first live question was "why do the orcs want the mine", and it refused
   despite Session 6 saying three times that the orcs wanted the ruin as "a
   good fort" — because the reader said *mine* where the recap says *ruin*.
   Hence the instruction to match on meaning rather than wording.
3. **Given licence to say what is missing**, it hedges: the next attempt at
   that same question opened "The chronicle does not record the orcs'
   motivations… it only records that they were scouting the ruin as a
   potential fort" — a disclaimer its own next clause contradicts. Hence the
   instruction to answer directly when the entries do answer, and that what
   someone is recorded saying or intending *is* an answer about their reasons.

Spoiler-safety is inherited rather than re-implemented: the model only ever
sees documents `/search-index.json` was allowed to contain, so the publish
gates that protect search protect this too. A question that retrieves nothing
is answered "The chronicle does not record that." without calling the model at
all — honest, instant, and free.

Long entries are narrowed to question-focused passages by `src/lib/ask-context.ts`.
Overlapping sentence windows retain neighbouring context, merge without duplicate
sentences, and appear in source order with explicit omission markers. Short
entries stay whole. The prompt budget counts headings and separators too; an
entry that cannot fit is skipped so later sources still have a chance. Source
links name only entries actually included. This is lexical retrieval, so a
question using entirely different vocabulary can still miss relevant evidence.
`npm run test:ask` exercises late-recap evidence, ordering, overlap, and budgets.

Ranking lives in `src/lib/search-rank.ts`, shared by the palette and the
endpoint. They differ in strictness on purpose: `pickAll` (palette) needs every
term to land, while `pickAny` (endpoint) drops question scaffolding and ranks
by overlap, because "what did the party find in the temple?" is mostly filler
and demanding every word would answer nothing.

## Design system

The design is implemented from the **Icespire Peak Campaign Design System**
(Claude Design). Key rules, so edits stay on-system:

- Dark theme ("Night in the Wilds") is default; the nav button toggles the light
  "Snowfield" theme via `data-theme="light"`. The button names its destination
  (Light mode / Dark mode). Preferences persist when browser storage is available;
  blocked storage still permits switching on the current page. Without JavaScript,
  the default theme remains usable and the inactive control is hidden.
- Cold slate neutrals everywhere; **gold is the only "pay attention" color**;
  **ember red is reserved for danger/hostility only**.
- Cinzel for display/headings only, Crimson Pro for body, JetBrains Mono for
  stat blocks/dice notation. No emoji, no parchment textures.
- Tokens live in `src/styles/tokens/` (verbatim from the design project);
  component classes in `src/styles/global.css`; Astro components in
  `src/components/`.
- Fonts are self-hosted through `src/styles/fonts.css`, with fingerprinted WOFF2
  assets in `src/assets/fonts/`. Fontsource package versions and exact SIL Open
  Font License notices are documented there; public notices live under
  `/licenses/fonts/`. The original font tokens remain unchanged.

## Battle map for the DM

For a first session, use **Start tutorial** or share the link from **Copy
tutorial link**. The address `/battle-map/?tutorial=1` opens a practice
dungeon on the current site. Follow the gold highlights through six tasks
or select **Show me** to watch a pointer use the controls. With reduced
motion, the example completes immediately. **Stop** or Esc cancels the
demonstration. After an edit, **Try it** undoes just that example so you
can practise the same step yourself. **Restart** resets the exercise.
**Exit tutorial** returns to the library. Choosing an official map at the
end opens the full catalog, including undiscovered locations.

The tutorial works on one screen. Look for the gold S in the first room.
That secret door only appears on the DM sheet. Practice leaves saved
encounters untouched. **TV setup** explains how to present during practice
or play. Open **Tool guide** to read about the current step or search all
16 topics. You can also open it from the map library or the **?** menu.

On the DM laptop, go to **Tools → Battle map → Choose official map**.
Search the 16 locations and choose one thumbnail. The DM always sees the
full reference sheet, with its original grid and scale. **Map library**
returns to the picker. **Resume last map** reopens the most recent official
or imported map on this browser, including your laptop’s zoom and position.
The shortcut shows no location name or thumbnail. The TV starts on Auto-fit.
Practice and one-off images leave this shortcut alone.
Use **Back to website** beside **Map library** to open the campaign homepage
in a new tab while the encounter and player screen stay open.

- **DM + player** opens both editions automatically at all 16 locations.
  Fog, zoom, scale and tokens use the DM sheet’s coordinates. The build
  aligns the two overview maps and covers stray secret-door markings on
  the affected player sheets. The DM sheets and original files stay intact.
  The player preview and TV both use the prepared player edition.
  If the player sheet fails to load, the DM can still use the map.
  Players get the blank board or grid with fog and visible tokens.
  **Retry player map** keeps your edits and pauses an open TV when
  the player artwork arrives. Check **Player preview** before resuming.
- **Add player map** is available for local DM images without a bundled
  companion. Players see a blank board with fog, tokens and any calibrated
  grid until you attach a player image. The tool rejects known DM originals
  and size mismatches. Check the crop and content of custom files in
  **Player preview** before ending blackout.

The picker includes unexplored locations. Anyone with access to the site
can open it. Its spoiler warning and indexing exclusions do not restrict
access. Share only the player tab.

- **Try a practice board** opens a temporary encounter with portraits and enemies.
- **Import maps** optionally saves custom images or a ZIP to this browser.
  Other people using the same browser profile can see those local maps.
- **Open one image** or paste to play without keeping a local copy of the art.
  Use player-safe custom art. Exact copies of official DM sheets are
  recognized by their file hashes. Exact copies of the two player files
  with stray markings also load their protected version from the site.
  Other custom images are shared, including
  any printed labels. Files are limited to 32 MiB, 16 million pixels and 8,192 pixels
  per side. A ZIP can include up to 100 images and 96 MiB total.
- **Player preview** checks the party’s view on the laptop. **Back to DM**
  returns to editing. The small player preview also updates while you play.

1. Choose **Open player view**. Allow the new tab and cast just that tab
   from the browser, or drag it into its own window on an extended TV display.
   Double-click the player map for full screen. Return to the DM tab on
   the laptop. Leave both open. Sharing the desktop or mirroring the laptop
   would show the DM controls. A separate device cannot join by pasting the
   URL. A fresh map waits for the first reveal.
   If the player tab leaves the display page or cannot connect, use
   **Open player view** again. A failed connection times out after eight
   seconds. Cast the new tab. Freeze and blackout survive reconnection.
2. Choose **Set scale** and check the distance printed on the sheet.
   New 2888 × 1838 images default to a 66 × 42 grid of five-foot squares. For another
   square grid, enter the feet per square and drag from a grid intersection
   across the chosen number of squares in a single row or column. Calibrating
   over several squares reduces rounding error. For a printed **Scale bar**,
   enter the distance in feet or miles and trace that length.
3. Choose **Reveal** or **Cover**. On a grid, **Tile area** is selected
   by default. Tap one tile or drag between opposite corner tiles to fill
   the entire rectangle, including both corners. Check the width and height
   in tiles before releasing. **Tile path** paints a trail 1, 3 or 5 tiles
   wide. **Free box** follows the exact rectangle you drag and ignores a
   single tap. Use **Brush** for curves or caves. It is the default on maps
   without a square grid. Only the DM sees the draft. Release to share it or
   press Esc to cancel. **Undo** reverses a whole stroke. **Redo** brings
   it back until you make a different edit. Hold Shift when starting a
   stroke to swap Reveal and Cover for that stroke.

   **Approaching a building?** Choose **Reveal → Reveal outside** to check
   the grounds privately. The preview shows which tokens the party could
   see, including enemies. Cancel to hide any surprises first. Confirm to
   add the grounds in one undoable step. Existing discoveries stay visible.
   Use **Freeze TV** if you want to adjust the edges before going live.

   The shortcut is available on Butterskull Ranch, Circle of Thunder,
   Falcon’s Hunting Lodge, Icespire Hold, Loggers’ Camp, Shrine of Savras,
   Umbrage Hill and Woodland Manse. The lodge, hold and shrine have roof
   drawings for some buildings. **Show roofs** places those drawings over
   the hidden rooms on the player map. Reveal lifts just the part you paint.
   Cover puts it back. The DM keeps the floor plan throughout.
   Turning off roofs leaves those rooms in fog.

4. Choose a portrait or **Add enemy**, then click the map. **Move** drags
   tokens. A token shows when its centre is in a revealed area unless
   you select **Hide token**. On the DM board, a dashed ring and a badge
   mark each concealed token. Three lines on blue mean **In fog**. Reveal
   the centre square to show the token. A crossed-out eye on gold means
   **Hidden** even on lit ground. Choose **Show token** to clear that
   setting. If the centre is still in fog, the blue badge takes over.
   Click the counts above the board for an illustrated key.
   Check **Place enemies hidden** before setting up an ambush in an open room.
   Moving a token never clears fog. A piece that starts in fog stays off
   the TV until you drop it, even when you pass through a lit room.

   - Select one token with **Move**. Choose **Size → 2 × 2 · Large** above
     the map to occupy four squares. With snapping on, even widths centre on
     grid intersections. If this moves a concealed token’s centre into the
     light, it stays hidden until you choose **Show token**. Maps without
     a grid offer multiples of the current default size.
   - Drag the slider labelled with the selected token’s name for a custom
     size. Both screens update live. **Undo** reverses a whole slider drag.
     Click empty space or press Esc to adjust **Default size** for all
     tokens that still use it. Choose **Size → Default** to reset one token.
   - Beside **Party**, choose **Portraits**, **Names** or **Initials**.
     When text won’t fit inside a token, a small label points to its square.
     You can drag the label to move the token.
   - Select a token and choose **Group**, or Shift-click a token in
     **Move**. Tap more tokens to include or exclude them. **Add party**
     adds the heroes already on this map. Drag any selected token to
     move them together. The TV waits for release. One Undo returns the
     whole group. A hidden or fogged piece stays concealed if the move
     takes it into the light. Choose **Done** to leave group selection.
   - Choose **HP & conditions** on any selected token. Enter maximum HP,
     then an optional current value. Enter an amount, choose **Damage**
     or **Heal**, tick any conditions, then **Save changes**. The HP bar
     and condition count appear only on the laptop. Zero HP and Invisible
     are reminders. Owen decides when to hide or remove a token.
   - To place a group, choose **Add enemy** and check **Keep placing**.
     Click each position, then **Done** or Esc. You can also Shift-click
     to keep placing and finish with an ordinary click. Each placement
     has its own Undo.
   - Select an enemy and choose **Copy enemy** to reuse its size. A copy
     gets a new number and no initiative or notes. Copying a hidden enemy
     or one in fog keeps the copy hidden even in a revealed room.
   - Press **I** for **Initiative**. Enter rolls for the tokens in the
     encounter, leaving the others blank. Use ↑ to break ties. Add short
     reminders in **Private note**.
     **Start encounter** highlights the current token on the DM map.
     **Next turn** advances the order and counts rounds. Use the back arrow
     to step back, or **Edit order** to add a late arrival. **End encounter**
     clears the order and notes while keeping the tokens and fog in place.
     Changing turns clears unfinished moves and selections. Click a name
     on the turn strip or in the unedited initiative list to find and
     select the token on the DM map. If **Follow DM** was active, the TV
     switches to **Hold position** first. Select **Follow DM** to relink.
5. Choose **Measure → Line** and drag to check one distance. Dragging a
   token also measures its move. The grid counts a diagonal as one square.
   Turn off **Snap to squares** for free placement. Maps with a scale bar
   use the printed units and straight-line distance for each leg.

   - To measure around corners, choose **Measure → Route**. Tap the start
     and each turn. The dotted line previews the next leg. **Back** or
     Backspace removes the last point. While plotting, **Undo** and
     **Redo** affect only the route. **Clear** starts another route.
   - To plan for a particular token, select it and choose **Plan move**
     or press **G**. You can also start a route on a token. Set **Limit**
     to the movement available to see how much is left. You can still
     allow a longer move. Apply terrain and movement rules at the table.
   - Only the DM sees the route. **Move here** puts the token at the last
     point you clicked. If this brings a token out of fog and into view,
     the button says **Move & show**. Explicitly hidden tokens stay hidden.
     The move leaves fog intact and takes one Undo. Esc discards the plan.
   - For a private spell template choose **Measure → Spell** or press
     **A**. Use a square grid or a scale bar in feet. Choose **Circle**
     and tap its centre, or pick **Cone** or **Line**, tap the origin
     and tap again to aim. Edit the radius, length or line width in feet.
     The count includes hidden tokens whose centres fall inside the
     area. The origin of a line or cone is excluded. Adjudicate walls,
     cover and effects at the table. Esc clears the template.
6. **Zoom to room** frames the last reveal on your laptop. Scroll over
   the map to zoom at the pointer. Hold Space and drag to pan with any
   tool, or drag empty space with **Move**. **Fit** shows the full map.
   Press **?** for shortcuts. On laptops press **X** for **Focus mode**
   and **Sidebar** to reach party and TV settings. Press **X** again
   to return to the full controls. The TV
   starts on **Auto-fit reveals**. It frames the visible areas together,
   widening as the party explores. **Follow party** frames visible heroes
   together after each drop. Enemies and concealed heroes have no effect.
   With no heroes in sight, it falls back to framing the revealed areas.
   Choose **Hold position** to keep the
   current TV frame or **Frame TV here** to hold the view you’ve lined up
   on your laptop. Tokens and fog still update. **Follow DM** links the
   two cameras. In every mode the TV uses only the player artwork.
   To point out a spot, press **P** for **Ping** and click a revealed
   location within the TV frame. A dashed outline on the DM map marks
   the TV frame when the cameras differ. Both views mark the spot for
   three seconds. Esc returns to Move. Pings are off during freeze and blackout.
7. **Freeze TV** keeps the last player image and scale on screen while
   you move pieces or reveal a new room. The small monitor matches the TV.
   Check **Player preview** privately and choose **Go live** when ready.
   **Blackout** blanks the TV and also activates when you return to the
   library with a player tab open. **End blackout** restores a frozen
   frame if one is active. Changing maps discards that frame and keeps
   the TV blank. Reopening the player tab preserves either pause while
   the original DM tab stays open.
8. Before exploring a new room or starting combat, press **S** for
   **Checkpoints** on the DM map. Give the setup a name and choose
   **Save checkpoint**. Each save is a separate copy for this map.
   The tutorial and practice board stay temporary.

   - **Restore** brings back the fog, scale, token positions, sizes,
     visibility, party icon style, turn order and DM notes. It replaces
     the working autosave after confirmation. Save the current setup first
     if you want to keep it. You can also use **Undo** immediately.
   - Restoring a checkpoint or backup freezes a live TV. Undo and Redo
     also freeze it when crossing a restore. Check **Player preview** and
     choose **Go live** when ready. An existing blackout stays in effect.
   - **Delete** removes only the selected checkpoint. It leaves the
     working board and the other saved setups alone.
   - **Download backup** saves the current setup to a private JSON file.
     The download icon on a saved row exports that checkpoint instead.
     Both include hidden tokens, HP, conditions and DM notes. Keep the files private.
     They contain no map images and never go to the server.
   - To move to another computer, browser or site, open the same official
     location there, then choose **Checkpoints → Load backup**. Check the
     details and confirm **Restore backup**. For a custom map, bring the
     exact original image separately and open it first. The tool checks
     the image fingerprint and dimensions before accepting a backup.
     Backup files are limited to 8 MiB.

Select a library thumbnail or reopen the same file in the same browser on
the same site to resume. Local storage holds scale, painted areas, party
icon style, token positions, sizes, visibility, turn order, round and notes
keyed by a SHA-256 digest of the file. The player screen never shows the
tracker or notes. Anyone using the same browser profile can reopen them
on the DM map. Editing or re-encoding the
image changes its key. Paired maps prefer the DM save and can resume an
older official player save when there is no DM save. If an autosave
cannot be read, the map opens covered. Check for a saved checkpoint or
backup before making edits. Imported originals, local player copies,
thumbnails and named checkpoints live in IndexedDB.
Removing an image retains progress for reimport. Clearing site data loses
the local library and progress. Keep your own files. Nothing is uploaded.

The atlas and discovery rules stay separate. The explicit list in
`src/lib/battle-sheets.ts` is the sole exception for shipping scans. To
bundle a player edition, compare its crop, landmarks and grid against the DM
sheet, then add its filename to the same row and update the catalog tests.
The build verifies dimensions and generates originals, WebP previews and a catalog under
`/battle-map/official/`. The picker requests the catalog on demand. The
player window receives a canvas painted
from revealed pixels and visible tokens. It is for screen sharing from a
single computer, with the DM controlling movement.

## Player tools

Choose **Tools → At the table** for game night. The four tabs also work
as links to sections without JavaScript. The menu also links to the
next-session briefing, session catch-up, table reference and evidence.
These pages remain readable without JavaScript. Interactive filtering
and the separate **Battle map** tool require JavaScript.

- `/play/#now` shows where play paused. Portraits open each character’s
  personal notes. The first three reminders come from the briefing in order.
- `/play/#map` uses the same local map and exploration limits as the map
  pages. At the shrine, select a portrait to highlight a landmark or an
  approximate area. Reported sightings stay in the accompanying text.
  The Session 10 overlay switches off when the snapshot changes or a newer
  recap appears. The regional map remains available.
- `/play/#people` looks up names, roles, affiliations and dispositions on
  the page. `/play/#reference` combines personal notes with house rules,
  communication reminders and access to Ask.
- `/characters/<id>/#knowledge` distinguishes firsthand observations,
  later reports and uncertainties. Expand **Full story** for the other
  accounts. The illustrated history at `#history` links each excerpt to a
  scene and another profile. Edit `src/data/character-records.ts` when
  play changes those accounts. The build checks that each excerpt still
  occurs in the cited published scene.
- `/table/` reads standing rules from `docs/TABLE-FACTS.md` and player mappings
  from the roster. Sourced reminders use published recap scenes; recording and
  transcription instructions are excluded.
- The homepage and latest recap link to `/briefing/`. It reuses the shared continuation point and curated source-linked
  reminders in `src/data/player-reference.ts`. `/evidence/` uses the same data
  for the temple, Exchange and Shrine of Savras. A link to a hidden claim
  relaxes conflicting filters and offers **Restore filters**. The **How they
  learned it** filter distinguishes witnesses and readers from recipients.
  `src/lib/provenance.ts` validates published
  scenes, explicit witnesses, tellings and review chronology. Character filters
  select recorded witnessing/telling; they do not establish complete knowledge.
  Advance `referenceReview` and review the curated claims as play progresses;
  newer recaps produce a stale-reference notice rather than inferred updates.
- `/catch-up/` starts at the earliest published recap. Each
  `/catch-up/<session-id>/` route includes only summaries, covers and passages through
  that cutoff. **Start at** optionally hides earlier sessions. For example,
  `/catch-up/session-10/?from=9` shows Sessions 9 and 10. Without JavaScript,
  all entries through the selected cutoff remain readable. Catch-up and
  search omit the illustrated strips that repeat the adjacent prose.
  Search on these pages reads only the displayed sessions. A result opens
  the matching summary or passage in place. **Search all sessions (spoilers)**
  enables global results and Ask until the dialog closes. Drafts have no
  cutoff route. Current entity previews stay disabled here.
- Ask sources can include optional `excerpt` text: exactly the passage admitted
  by `buildAskContext`, including omission markers. The client renders it as
  text in an expandable disclosure, validates it against the current corpus,
  and retains it only through explicit answer saving. Older link-only responses
  remain compatible; consultation is not verification of each answer claim.
- Search folds accents, combining marks and case while mapping match offsets
  back to the original text. Names such as Facktoré match `facktore` without
  corrupting snippets or highlights. Ask uses the same folding and budgets.
- Relationships have a person/faction selector that works without opening the
  phone drawing, plus a dedicated mobile explorer. Individual party members
  highlight the collective Party node; individual NPC ties are not inferred.

Publication fixtures copy the authoritative `docs/` build inputs into their
disposable workspace. Font, storage, provenance and ranking checks are included
in the required integrity/Ask suites.

## Recap artwork

Sessions 0–10 have individual painterly covers. They appear on the recap page,
archive cards, the homepage recap rows, and session social previews.
`docs/SESSION-ART.md` records the subjects and art direction;
`docs/session-cover-art.json` retains generation prompts/briefs and review notes.
These are illustrative interpretations of published play, not additional canon.
The next formats and their production order are planned in
[`docs/VISUAL-ROADMAP.md`](docs/VISUAL-ROADMAP.md).

```yaml
cover:
  image: '/images/sessions/session-7.webp'
  alt: 'A spectral hand lifts an emerald from a horned dwarf statue.'
  caption: 'A Mage Hand lifts the emerald in the hidden chamber.'
  credit: 'AI-generated campaign illustration'
```

Source WebPs live in `public/images/sessions/`. The shared image validator checks
cover paths, including on drafts. `src/lib/session-covers.ts` and
`src/pages/session-covers/[image].webp.ts` generate content-hashed 480, 800, 1200
and 1680px variants only for published recaps, capped at source width. The
`SessionCover.astro` component supplies intrinsic dimensions and responsive
`srcset`; full-page covers load eagerly, archive/card images lazily. Captions and
credits appear under full-page art, while card images are decorative beside the
recap title. Covers are hidden when printing. Recaps without art retain the
text-only layout and original social card. Static public source files are not
confidential: keep unapproved/spoiler originals outside `public/` and Git.

The timeline reuses these paintings as illustrated chapter headers in ascending
session order. Each full landscape shares one native recap link with its date,
heading and summary; artwork is decorative beside the linked title. Headers
use a small image column on desktop and stack on phones and tablets. Only the
first chapter's art loads eagerly; later images load lazily through the same
responsive endpoint, capped at 1200px. Printing hides the artwork and keeps the
text. Sessions without art retain a text-only header, and draft sessions remain
absent from the timeline.

All recap covers are static, including the full-page art for Sessions 0–10.
The original still assets, captions, responsive variants and Open Graph previews
are unchanged. The animation runtime and footer **Animate scene details**
setting have been removed.

Source-pixel animation shipped in PR #111 and was later withdrawn for visual
quality: cloud movement looked unnatural, candle effects read as a wiggle, and
dust was too difficult to see. Any future attempt starts with one convincing,
source-faithful authored loop viewed at normal phone and desktop sizes. Use
visual review of that pilot to decide whether it merits a rollout across all
current recap covers (Sessions 0–10). Passing animation or pixel-change tests
does not satisfy that visual gate. See [docs/SESSION-ART.md](docs/SESSION-ART.md) for the
art history and [docs/VISUAL-ROADMAP.md](docs/VISUAL-ROADMAP.md) for the deferred
motion work.

## Illustrated scene strips

Session 8 includes a three-panel strip at its existing hatch scene. The authored
HTML figure uses an ordered list of separately exported 4:3 images: three across
on desktop and stacked in order on phones. Descriptive lazy images have explicit
dimensions, 480px/960px `srcset` candidates and native full-panel links. Captions,
panel numbers, source citations, a short text equivalent and the AI-art credit
remain selectable page text. No JavaScript or carousel is required.

Keep the existing scene anchor and all recap prose when adding a strip. Source
each panel to its establishing published scene, and inspect its art for the
source's cast, knowledge and appearance. The first storyboard, invisibility
boundaries and file provenance are in [docs/COMIC-ART.md](docs/COMIC-ART.md).

## Illustrated lore

Lore entries can add `illustrations`, each with `title`, `image`, optional
`detailImage`, displayed-image `alt`, `caption`, `credit`, `sourceSession` and
`sourceScene`. Source IDs must identify a published recap and its stable scene
anchor; missing master/detail images fail the shared content validation.

`SceneIllustrations.astro` normally displays a single landscape figure before
the article. Multiple studies follow the text as square detail cards. On the
ledger and Final Offering Note pages, a single landscape follows the text
to leave room for the interactive document. The note’s inscription stays
in the original Markdown blockquote. Captions link directly to the source
scene and offer an ordinary full-illustration link. The responsive
`/lore-illustrations/<hash>-<width>.webp` endpoint emits only registered images
at 320, 640, 960, 1440 and 1920px, capped at source width. These variants have
immutable caching and stay out of the sitemap. Art direction, sources and
generation provenance are in
[`docs/ARTIFACT-ART.md`](docs/ARTIFACT-ART.md).

The Codex index shows the complete first painting on each illustrated lore
card. The image, category, heading and summary share one native link named by
the heading. Index artwork is decorative and loads lazily through the same
endpoint, capped at 1440px for the stacked tablet layout. The printed Codex
keeps the text and omits the paintings. Cards without art remain text-only.

Character and NPC profiles accept the same `illustrations` metadata. Their
scenes load lazily below the prose. Each scene shares a viewer with the
portrait and links to its published source. The shared validator and
`/lore-illustrations/` image registry cover all three collections.
The sources and portrait reference sheet are recorded in
[`docs/CHARACTER-MOMENTS.md`](docs/CHARACTER-MOMENTS.md).

## Campaign storybook

Choose **Open storybook** on the homepage or Timeline to read the published
summaries in chronological order. On Catch Up, choose **Start at** and
**Stop after**, then **Show catch-up** before opening the book. A range such
as `/catch-up/session-9/?from=7` opens with Session 7 and ends at Session 9.
The build excludes later chapters and their illustrations from that page.

Swipe or use the arrows to turn a page. Home and End jump to the first and
last chapters. Play advances at a pace based on the length of the summary.
Moving manually or leaving the tab pauses playback. Escape closes the book.
Reduced motion keeps changes instant. The paintings themselves stay still.

`Storybook.astro` keeps the chapter markup in a template until the reader
opens the dialog. A chapter without a cover keeps its title, summary and
recap link. `ChapterEmblem.astro` supplies a small drawing for each of the
first eleven sessions and a compass for later chapters. Without JavaScript
the ordinary recaps, timeline and Catch Up text remain available.

## Campaign gallery

The World → Gallery (`/gallery/`) collects landscapes, character scenes,
artifact illustrations, recap covers and comics. Each entry links to the published
recap or scene it illustrates. Landscapes also require a visited location.
Choose Map beneath a landscape or View on map in the viewer to open the
corresponding location. Open a painting in the map notes to browse the visited
places in alphabetical order. Closing the viewer preserves the selected place.
View in gallery links to that painting’s permanent `/gallery/#place-<slug>`
anchor. See [Illustrated places](docs/PLACE-ART.md) for sources and export details.

Filter the gallery by text, session, character, location and art type.
The URL keeps the selection, for example
`/gallery/?session=8&character=thom&location=phandalin&type=comics`.
Use `q` for text. The optional subject tags in `src/lib/gallery-catalog.ts`
describe what the painting shows or where the scene happened. They cannot
establish witnesses. A shared link to a hidden work clears conflicting filters.

Open a painting to browse matching artwork on that page. **Read scene**
or **Read recap** follows the displayed work as you swipe. Each painting
page also links to the other works from its session. Swipe horizontally, use
the buttons or press the arrow keys. Pinch to zoom with the browser. Close
the viewer with Escape, the close button or a downward swipe at normal scale.
The same viewer works on individual recaps (including their comics), profiles,
the roster and illustrated lore pages. Full-image links work without JavaScript.

Choose a painting’s title for a permanent page with the original, credit
and published source. **Share** in the viewer or on that page opens the
device’s share sheet. **Copy link** works on other browsers and offers a
selectable URL when clipboard access is unavailable.

Each published painting and recap cover has a `/gallery/<id>/` page and
a matching social preview. Keep the original filename stem stable for
public images. Imported landscapes use `place-<location>` so a build’s
image hash can change without breaking shared links. The same publication
checks apply to the gallery, the painting pages and their previews.

### Session paintings

After the recap and before the next-session links, **Session paintings**
shows the gallery works that cite that recap. Swipe, choose a thumbnail or
use the arrow keys to move between them. Open any painting to browse the
same set full screen. **Read scene** returns to the cited passage.

`src/lib/campaign-paintings.ts` groups published studies by their source URL
and follows the recap’s authored scene order. Paintings tied to the same
scene keep their gallery order. Item captions stay on the lore pages because
they can include later discoveries. The cover and inline comics keep their
own viewing order. Recaps without eligible paintings omit the section.
Print, search, Ask and reading times keep using the original recap text.

### Comics

The homepage features the latest published strip after the party portraits.
The Comics section at `/gallery/#comics` groups strips by session, newest first,
and keeps their reading order within each recap. On phones you can swipe
through a strip, then tap any panel to enlarge it. In the gallery, the viewer
moves between strips. On a recap it shows that session's cover and panels.
**Read scene** follows the current panel’s citation, including when the
panels in one strip draw from different scenes.

Author a strip once in the recap, following [the comic pattern](docs/COMIC-ART.md).
`src/lib/recap-comics.ts` reads the marked figures at build time and checks
each panel's link against the recap's scene IDs. Sharing any panel links
to the full strip in the gallery. The gallery index includes these strips.
The separate chronicle index and Ask use the surrounding prose.

## Party artwork

On the Party Roster (`/characters/`), select a gold crest in the imagined
camp scene to open a portrait. Phantom has a paw print. Swipe through the
portraits in seating order or use the arrows, then choose **View profile**.
On a character’s page, open their portrait to see it alongside their
illustrated scenes. The links open the original images without JavaScript.

**Show crests** switches the markers on and off. The painting stays still
and retains its complete composition on phones. The individual emblems
animate once on keyboard focus, hover or profile entry. Reduced motion
keeps the emblems and the campfire divider still.

`PartyPanorama.astro` imports `src/assets/party/camp-panorama.webp` through
`astro:assets`; `Image` supplies hashed responsive WebPs capped at the 1774px
source width. References, cast order, equipment limits and export provenance
are in [docs/PARTY-PANORAMA.md](docs/PARTY-PANORAMA.md) and
[docs/party-panorama-art.json](docs/party-panorama-art.json).

## Social preview cards

Each published session gets its own Open Graph image, so a recap link shared in Discord
or elsewhere shows that session's title and date rather than one shared card.
The images are generated at build time — no network needed — from
`src/lib/og.ts` (satori lays the card out with the campaign's fonts; sharp
rasterises it to PNG), served at `/og/sessions/<id>.png` via
`src/pages/og/sessions/[...id].png.ts`, and wired to a page through the `ogImage`
prop on `Base.astro`. The card fonts are bundled under `src/assets/og-fonts/`
(Cinzel + Crimson Pro, `.woff`); every other page falls back to the static
`/images/social-card.jpg`. To give another page type its own card, add an
endpoint that calls `renderOgCard(...)` and point its `ogImage` at it.
Recaps with a cover use that art beneath a dark gradient and readable title/date;
the same published-session gate controls both social cards and cover variants.

## Reading and printing

Select text in a recap to copy the scene link. A unique, whole-word
selection of up to 300 characters within a paragraph also offers a quote
link. Browsers that support text fragments can highlight the exact words.
The stable scene ID provides the fallback.

Choose **Print prep sheet** on the briefing or game-night page for the
current party positions and cited reminders in two columns. The standard
Print command still prints the full briefing.

Recap headers show an approximate reading time only at 500 words or more.
`src/lib/reading-time.ts` counts rendered recap prose (including headings and
callouts), excluding HTML attributes, comments, images, code, and hidden text.
The estimate rounds up at 200 words per minute; short recaps show no label.
It is generated from the body, with no new frontmatter to maintain.

Use the browser's Print command on a recap or the campaign summary for a
single-column, dark-on-white document. Print styles remove navigation, search,
preview cards, cast thumbnails, and encounter art, while retaining prose,
cast names, encounter notes, and journey text. Profile and map printing are
outside this document layout. Page breaks can vary with browser, paper, and
font availability; Chromium Letter PDF output is checked during development.

## Dramatis personae

Entity links in prose show a preview on hover or keyboard focus. On touch,
the first tap previews; a second tap or the card's page link navigates. Mouse
clicks and keyboard Enter navigate directly. Tab reaches the card's link next,
and Escape dismisses the card (returning focus to its source when necessary).
The card stays open while hovered or focused and closes after both leave, or
on an outside press. Chromium/WebKit desktop and phone tests cover these paths;
they do not replace physical iPhone or screen-reader testing.

Each recap opens with its cast: the party who were at the table, then the NPCs
and factions the session involves, as chips linking to their pages.
On phones, a Show cast button expands the complete list. Desktop, printing and
the no-JavaScript fallback retain the full cast. The homepage opens with the latest
published recap. Swipe left on the feature to browse older summaries or right
to return to newer ones. The gallery below the continuation point links to all
earlier recaps. Both rows use native horizontal scrolling and snap to cards.
JavaScript adds Newer and Older buttons, arrow keys and a position indicator.
The briefing and campaign update always follow the current state, regardless
of which recap is showing.

The dragon crosses the homepage skyline once on arrival. Browsers with native
cross-document transitions can carry a recap painting or portrait into its
detail page and back. Links to scenes skip this animation. On browsers with CSS view
timelines, a gold line tracks the reader through the timeline chapters.
Reduced motion skips page transitions, decorative animations and smooth scrolling.
The paintings themselves stay static.

The journey in a recap presents the visited stops in travel order. Swipe the
landscapes, use the arrows or follow a painting to its place on the map. The
map link retains the session number. The small route drawing and ordered list
follow the selected stop. A one-stop visit has a single painting. If a stop
lacks a published illustration, the written itinerary remains available and
the whole drawing is omitted to avoid implying a shortcut. Printed copies
keep the list and event notes. Previous and next recap links include cover
previews when available.

Party membership uses optional `charactersPresent` character IDs when supplied.
An explicit empty array selects no party characters. Otherwise `playersPresent`
selects each attendee's sole roster character, preserving existing recap casts.
If an attendee has multiple roster characters, including retired/dead ones,
the build requires an explicit list: it never chooses by current status or
includes both automatically. When adding a replacement, set explicit IDs in
affected historical recaps as well as new ones. Unknown/repeated IDs fail the
build, including in drafts, and appear in the publication review report.

Player attendance and character casting remain separate: a recorded character
can be included without asserting that their usual player attended. Neither
field establishes presence at every scene or character knowledge. The rest is
matched against the recap's Markdown using the same alias table that
auto-links entity mentions in prose, which now lives in `src/lib/entities.ts`
and is shared by both features (`components/EntityLinks.astro` ships it to the
browser; `components/DramatisPersonae.astro` matches against it at build
time). Write a name into a recap and its owner joins the cast.

Two rules keep it honest, both of which cost coverage on purpose:

- **A name has to be written out.** An NPC the prose only ever calls "the
  Queen" is missed — "Queen" is a stop token, and a cast list that guesses is
  worse than one that under-reports. Frontmatter covers the gap where it
  exists: an `encounters` entry that links an NPC, and an NPC whose
  `firstAppearance` names the session, are both taken as assertions and
  outrank the prose scan.
- **A faction that shares a place's name is left out.** "Gnomengarde" is both
  the gnomes and their warren, and recaps mostly mean the ground — "the
  Gnomengarde quest", "business at Gnomengarde". A bare mention cannot tell
  them apart, so the faction stays out and its members appear on their own
  merits as named NPCs.

Sage's panther is the case that shows why the frontmatter fallback earns its
place: he is not named Phantom until Session 8, so the Session 7 recap calls
him "the panther" and has no name to match on. `firstAppearance: 7` puts him in
that session's cast anyway, and Session 8 picks him up from the prose like
anyone else.

## Profile review checkpoints

Character and NPC frontmatter accepts optional `reviewedThrough: session-9`
(a published recap ID, including nested IDs). Set it only after an explicit
editorial review of the complete profile through that session. A review can
confirm unchanged prose; neither a file edit nor a detected mention establishes
review. Do not bulk-fill checkpoints from the latest session or modification date.

Profiles with a checkpoint display a linked “Reviewed through Session N” note,
with a notice when newer published recaps exist. Omitted metadata displays no
review claim. The publication review report lists missing, older, current and
invalid checkpoints. Builds reject missing or draft sources. This is an editorial
checkpoint, not evidence for each assertion, attendance, whereabouts, or character
knowledge. It does not change search/Ask content or create a historical view.

## Profile recap links

Character and NPC profiles end with **Mentioned in recaps**, newest first,
using the shared entity aliases and Markdown body matcher in `entities.ts`.
`recap-mentions.ts` builds one index from published sessions for both profile
types; no sidecar lists or new content fields are maintained. Repeated aliases
produce one link per recap, dates use UTC, and profiles without matches omit
the section. The links work without JavaScript.

A mention does not confirm participation or knowledge. Attendance, encounter
metadata and `firstAppearance` alone do not add a link here. Generic titles
such as “the queen” may be missed, following the existing conservative matcher.
These are whole-recap links; future scene links should use the planned shared
scene representation rather than a second set of manually authored anchors.

## Indexing

`public/robots.txt` allows crawling and points at the sitemap; the sitemap
itself is `@astrojs/sitemap`, configured in `astro.config.mjs`.

Draft recaps and their OG images have no generated route. All session consumers
use `isSessionPublished` in `src/lib/session-publication.ts` on Astro's parsed
collection data, including nested Markdown files and YAML comments. Drafts are
also absent from navigation, previous/next links, timeline, search/Ask input,
and map journeys/replay. The sitemap inherits the generated routes and only
filters out machinery such as OG images and JSON endpoints; it does not scan
Markdown a second time. Local maps likewise inherit their publication gates.

The same rules apply in development: there is no draft-preview switch. Review
draft Markdown in an editor before publishing. These are website publication
rules; this public repository's source files and Git history remain public.

To finish getting indexed, the site has to be verified in Google Search
Console and `https://icespire.ghostbloods.net/sitemap-index.xml` submitted
there — a dashboard step, like the Workers AI binding.

## Roadmap

Planned and possible improvements are tracked in
[`docs/ROADMAP.md`](docs/ROADMAP.md) — check there before starting new work.

## Publishing a session

The pipeline from a recorded game to a live recap — whisperx on the laptop, the
transcript handed to a coding agent, the clarifying round, and the checklist of
every place a session has to be propagated to — is documented in
[`docs/SESSION-WORKFLOW.md`](docs/SESSION-WORKFLOW.md), with the prose
conventions in [`docs/WRITING-STYLE.md`](docs/WRITING-STYLE.md) and the table's
own facts in [`docs/TABLE-FACTS.md`](docs/TABLE-FACTS.md).

To do the writing in a chat that cannot read this repo, paste
[`docs/TRANSCRIPT-BRIEF.md`](docs/TRANSCRIPT-BRIEF.md) along with the
transcript. It carries the roster, the voice, and the questions the tool has to
ask, and hands back a recap plus the list of pages the session changes.

## Publication review report

Run `npm run review:publication -- <base-commit>` to compare that revision with
the working tree, including untracked campaign records. With no argument the
base is `HEAD`. The ignored `.review/publication-review.md` lists changed
campaign files, recap/region-marker/interior-gate transitions, snapshot freshness
and collection-reference findings. Deleted files are included; renames appear
as deletion plus addition. Parsed YAML and the site's publication/reference
helpers handle commented flags and nested records.

CI compares its checked-out PR merge result with the PR base SHA (or a main push
with its previous SHA) and appends the report to the **Build site** job summary.
It runs before the build so reference findings remain visible if validation
later fails. Missing base revisions or malformed records fail explicitly; local
failures remove an older report so it cannot be mistaken for a fresh result.

The report stays outside `dist`. Repository filenames and findings may include
unpublished records; public repository/CI access is not a confidential preview.
The report does not certify canon, knowledge, map geometry, image existence,
schema validity or generated links. Existing build checks and human review
remain authoritative. `npm run test:review` covers report semantics in CI.

## Development

```sh
npm install
npm run dev      # local dev server at localhost:4321
npm run build    # production build (also validates all content)
```

Before committing, run `npm run check`, `npm run test:map`, `npm run test:ask`,
`npm run test:integrity`,
`npm run build`, `npm run test:publication`, and `npm run test:browser`. All run in the required **Build
site** CI job, alongside the shipped-dependency audit.

`test:publication` uses Node's test runner and builds a fresh disposable copy in
the system temporary directory, with synthetic content and maps. It checks draft
HTML/OG/index/sitemap/navigation exclusions, nested files, YAML comments, readable
reported places, map links, unseen interiors, original route adjacency and
previous/next navigation. It links the installed `node_modules`; run `npm ci`
first. It never inserts fixtures into the working campaign or real `dist/` and
removes its copy even after an assertion/build failure. If the process is forcibly
killed, an `icespire-publication-*` directory may remain in the system temporary
directory; it is never deployable output. The checks inspect generated headers,
not actual Cloudflare response headers.

`test:browser` runs Playwright against the existing production build; run
`npm run build` first and install browsers once with `npx playwright install chromium webkit`
(`--with-deps chromium webkit` on Linux CI). It starts and stops its own local static
server on port 4322 and refuses to reuse an existing server. Desktop and phone
viewports (Chromium and phone-sized WebKit) cover search reset/focus, keyboard navigation, delayed/failed index
loads, retry, and explicit Ask success/error/cancellation with mocked responses.
No model calls are made. This server does not emulate Cloudflare Functions or
apply `_headers`; deployment behavior still needs a separate smoke test.
Failure traces are saved under ignored `test-results/`.
Navigation cases also cover the first-focus skip link, disclosure Tab order,
Escape focus return, focus-leave dismissal, and mouse/touch link activation.
Enter after typing preserves the query and results; arrow keys must select a
result before Enter navigates. Form submission also keeps the dialog open.
Ask still requires its explicit button. WebKit emulation is not a physical
iPhone keyboard test.

## Content reference validation

Content references are checked from Astro's parsed collections when the shared
Base layout renders. Production builds share one validation result across pages;
development renders recheck edits. Duplicate session numbers/journey assignments,
orphan journeys, route/event locations, NPC faction/first-appearance references,
location lore/faction/first-visit references, and attendance names outside the
character roster fail the build with source IDs and field names. Portrait and
encounter image paths must name files under `public/`.

Checks include drafts and hidden locations but do not change publication gates.
Roster membership is only a spelling/reference check; it does not prove attendance,
participation, or character knowledge. A referenced session may be a draft.
`test:integrity` covers the reference rules; `test:publication` also proves a real
build rejects broken draft references and missing images in its disposable copy.
After rendering, `integrations/generated-links.mjs` parses every generated HTML
page and checks same-origin `href`, `src`, image/source `srcset`, object `data`, and video `poster`
references against output files. HTML fragments must resolve to an ID, legacy
named anchor, or a rendered region-map marker. Relative URLs, percent encoding,
HTML entities, directory routes, and Cloudflare's extensionless `.html` aliases
are supported. Errors identify the source HTML file, line, attribute and target.

This static check never fetches external URLs or treats the custom 404 fallback
as a valid missing target. It does not inspect CSS URLs, URLs embedded
in scripts/JSON, dynamic Function routes, or browser-created links. Keep browser
and publication tests for those behaviors. Parser fixtures run in `test:integrity`;
the disposable publication suite proves actual builds reject broken links.

## Response headers

`dist/_headers` — the file Cloudflare Pages reads for response headers — is
**generated at build time** by [`integrations/security-headers.mjs`](integrations/security-headers.mjs).
Edit the policy there; don't add a `public/_headers`, it would be overwritten.

It is generated because the Content-Security-Policy's `script-src` names the
SHA-256 hash of every inline script the build emitted (the pre-paint theme
script, the nav and contents-rail scripts, Astro's own small bundles). That
replaces `'unsafe-inline'`, which would have waved through any inline script —
including one arriving in a bad content edit, which is what the policy is here
to stop. Touch a script and the next build recomputes its hash; nothing to
remember.

Two invariants the policy leans on, so change them together:

- `build.inlineStylesheets: 'never'` in `astro.config.mjs` keeps every
  stylesheet a linked file, which is what lets `style-src-elem` drop
  `'unsafe-inline'`. `style-src` keeps it for the `style="…"` attributes on
  the map SVGs — CSP can't hash attributes.
- Fonts and stylesheets are served from the same origin. `src/styles/fonts.css`
  replaces the original token import, and CSP permits only self-hosted fonts and
  stylesheet elements. Keep the font assets and policy in sync.

To check a change locally, `npm run build` and read `dist/_headers`; `npm run
preview` does **not** apply it.

## Offline library

The footer links to `/library/`, the Home Screen app’s start page. In iPhone
Safari, use Share → Add to Home Screen. Open the app once online and save
pages there, since app storage can be separate from Safari.

At build time, `integrations/offline-library.mjs` follows only the library’s
published entries. Save each page separately, including game night, the
briefing, recaps, maps and character profiles. Saving game night includes
its embedded map and local people lookup. The build lists linked styles, fonts,
scripts and one responsive size per image in `library-files.json`. Each Save
or Update downloads the library and the selected page into Cache Storage
without credentials. Remove deletes that page’s copy. The service worker
registers on first save and uses local copies only on network failure.
Saved recap links to `/map/?session=N` open the saved regional map at that session,
including published location thumbnails. Other queries, search data, Ask and
other APIs stay online. A disconnected player display shows a neutral offline
screen so the saved-page list stays private. Test with a built
site on localhost or HTTPS. The development server skips the build hook.

## One-time Cloudflare Pages setup

Deploys are handled by Cloudflare Pages (not GitHub Actions). Connect the repo
once in the Cloudflare dashboard:

1. **Workers & Pages → Create → Pages → Connect to Git**, select this repo.
2. Build settings:
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - Node version is pinned to 22 via `.nvmrc`.
3. **Custom domains → Set up a custom domain →** `icespire.ghostbloods.net`.
   Cloudflare adds the DNS record and provisions TLS automatically since the
   `ghostbloods.net` zone is already on Cloudflare.

After that, every push to `main` triggers a production deploy, and other
branches / PRs get automatic preview URLs.

Two dashboard steps live outside the repo, because nothing in a config file
can express them:

- **Workers AI binding** (done) — Settings → Bindings → Add → Workers AI,
  variable name `AI`. This is what makes Ask the Chronicle work; see above.
- **Google Search Console** (outstanding) — verify the domain and submit
  `https://icespire.ghostbloods.net/sitemap-index.xml`. The repo ships the
  sitemap and a crawler-friendly `robots.txt`, but only this step actually
  asks Google to come and look.

## Stable recap parts and source links

Recaps can contain explicit, stable scene anchors at existing narrative breaks:

```html
<span id="scene-fixed-name" data-scene-label="Part 1" class="recap-scene-anchor" tabindex="-1"></span>
```

Put the first anchor before the prose. Keep IDs when editing prose or renaming a
label; new insertions get new IDs. IDs start with `scene-`, then a lowercase letter
and lowercase letters/digits/hyphens. Labels are plain text without HTML, quotes
or ampersands. Do not reuse an ID within a recap. Existing thematic breaks remain.
The initial migration uses neutral part labels, not newly asserted scene summaries.
`recapScenes` is the shared representation for profile mention links,
timeline part lists and search documents. Draft parts inherit the recap gate.
The build checks IDs and all rendered navigation targets. Profiles say “mentioned
in”; neither matching a part nor attending a session proves character knowledge.

Search keeps whole recap results and adds Recap part results. The index includes
authored summaries, session numbers, dated scene labels and the current snapshot.
Ask resolves “last session” to the highest published session number and treats
“DM” and “Dungeon Master” as one phrase. It uses summaries for overviews,
the snapshot for current whereabouts and scene prose for detailed questions.
For an ending, Ask uses the matching snapshot or the recap’s closing scene
when the snapshot covers a different session. Source links come
from those supplied records, never model-authored URLs. Sources are labelled
“Sources consulted,” not a claim that every answer sentence has been verified.

## Saved Q&A and request limits

Completed answers can be explicitly saved in the current tab when their server
corpus version matches the search index. Search still reopens with an empty query.
Restore saved answer restores its matching question and answer together; Forget
saved answer removes it. One answer is stored per tab. The index is revalidated
when search opens; changed content, invalid records or unmatched source records
invalidate the saved answer. Storage failures do not prevent ordinary search/Ask.
Nothing automatically repeats a model request. Cancel question, editing the query,
and closing search discard the in-flight response; retries require a click.

Both browser search-index loading and the Function's index request have a
five-second timeout, the model wait twenty seconds and the browser Ask request
twenty-five seconds. Closing search cancels an unfinished index load; reopening
loads a fresh index. A timeout/cancel stops waiting and prevents
stale UI updates; the Workers AI binding does not expose cancellation here, so it
must not be described as cancelling provider computation or guaranteeing no charge.
Existing body limits, five-entry retrieval and output/token budgets remain.
Ask recognizes numbered-session and current-position questions, admits exact
body evidence for single-keyword questions, and ranks recap parts by their own
prose rather than repeatedly boosting their parent title. No paid service or
account-level rate-limit setting was changed.
Cloudflare dashboard quotas/rate controls remain an account-owner review item.
