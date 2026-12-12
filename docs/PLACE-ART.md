# Illustrated places

Three exterior studies extend the painterly campaign series on existing place
lore pages: [Phandalin](../src/content/lore/phandalin.md),
[Umbrage Hill](../src/content/lore/umbrage-hill.md) and
[the Temple of Abbathor](../src/content/lore/temple-of-abbathor.md). All three places
have already been visited. These paintings interpret witnessed exteriors;
they do not establish new campaign events, measured layouts or unseen rooms.

## Sources and captions

| Study | Caption | Published source |
| --- | --- | --- |
| The inn at Phandalin | The party visited Phandalin’s inn before setting out for Gnomengarde. | Session 1, `scene-sbb71839c09` — The road, the contract, and the boar |
| Adabra’s windmill | Adabra’s windmill at Umbrage Hill, before she left for Phandalin. | Session 7, `scene-s0829ab43a5` — Adabra packs |
| The broken black-stone gate | The ruined settlement lay behind a broken black-stone gate in the canyon. | Session 5, `scene-s3b523e72cc` — Adabra and the first temple rooms |

The captions describe historical views. They do not imply that the party has
returned to either site or that its present condition has been inspected.

## Reference and knowledge limits

**Phandalin:** the public local map's asymmetric, joined inn footprint supplies
the broad building form: `src/components/map/submaps/Phandalin.astro`. A tight
eye-level daylight view leaves the other landmarks outside the frame rather
than inventing their relationship. Facade materials, windows and lighting are
illustrative details. The caption cites the first inn visit; a frontage without
figures does not establish that the inn was empty then. Add no named watcher,
unseen interior, underground route, dragon attack or readable invented sign.

**Umbrage Hill:** the public local map's square windmill footprint is the
geometry reference: `src/components/map/submaps/UmbrageHill.astro`. It
supersedes the rounded outline in the Session 4 cover. That cover can still
supply the stone, sail materials and painterly palette; it is not a measured
building reference. Keep the view outside. The location's `interiorSeen`
remains false, and the painting adds no workshop layout or view through the
walls. This is the windmill before Adabra's evacuation, not a depiction of the
later reported dragon attack or an invented inspection of its destruction.

**Dwarven excavation:** use the Session 5 arrival after dark, at the broken
black-stone gate and ruined settlement in the canyon. The prospectors still
occupied their camp then. Do not turn the exterior into an abandoned camp,
show underground rooms or add hidden passages, a treasury or new map geometry.
The painted perspective and surface details are illustrative; the existing
local map remains the layout reference.

## Assets and website placement

The masters are `public/images/places/phandalin-inn.webp`,
`public/images/places/umbrage-hill.webp` and
`public/images/places/dwarven-excavation.webp`. Each page has one `illustrations`
entry, rendered as a full-composition landscape before its prose. Existing
`SceneIllustrations.astro` markup supplies descriptive alt text, the caption,
the credit “AI-generated place illustration,” an ordinary full-image link and
the exact recap-scene citation. Place galleries use the accessible label
“Illustrated place”; artifact labels remain unchanged.

The existing lore asset registry generates content-hashed 320, 640, 960, 1440
and 1920px WebPs, capped at source width, under `/lore-illustrations/`. The
existing validators check the public image and published source scene. No new
schema, registry, CSS or JavaScript is required. Prompts, references, export
details and review notes are recorded in [place-art.json](place-art.json).

These are already-public lore pages; their publication does not derive from
location flags. Adding art changes no discovery status, map marker, map link,
interior gate or existing prose. Future artwork still needs its own source
review. Animation and video remain deferred.

## Campaign gallery landscapes

Five additional landscapes join the original three lore paintings in the
gallery and the regional map. Each image links to a published scene.

| Painting | Source scene | Reference details |
| --- | --- | --- |
| The falls at Gnomengarde | Session 2, `scene-s079c229890` | The mushrooms in the pond and the waterfall gorge from the published location notes |
| Mountain’s Toe Gold Mine | Session 9, `scene-sebbc09e689` | The tunnel among bushes at the foot of the snowy mountain |
| A roof in Conyberry | Session 10, `scene-the-cowbell` | The ruined farmhouse door that Sage and Phantom found hanging from one hinge in the rain |
| First watch at Wayside Camp | Session 1, `scene-sbb71839c09` | The party’s first night on the road to Gnomengarde, before the boar appeared. Moonlight and the fire follow the published cover. |
| The belfry in the mist | Session 10, `scene-seven-squeaks` | The first glimpse of the belfry and peaked roof above the mist at sunrise. The view leaves the opening in shadow. |

The paintings interpret the materials, perspective and light. They leave
interiors out of view. The map and the gallery both use `getPlaceStudies`
to match the artwork to visited locations and published sessions, and
to verify the source scene. Selecting a map location loads its thumbnail.
Opening the viewer loads the original and its neighbors. Browsing the artwork
leaves the selected map location unchanged.
Astro generates responsive thumbnails from the WebP originals in
`src/assets/places/`. [Generation and export record](gallery-place-art.json)
