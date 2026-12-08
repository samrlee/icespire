# Illustrated character moments

Created December 7, 2026 as Phase 3 of [VISUAL-ROADMAP.md](VISUAL-ROADMAP.md).
Two landscape scenes extend the painterly recap and artifact series. The
existing portraits remain the identity references and profile portraits.
Each new scene appears once, after its character's prose, with a direct source
scene citation and a full-illustration link.

## Reference sheet

| Figure | Identity reference | Preserve | Session-specific limits |
| --- | --- | --- | --- |
| Sage | `public/images/characters/sage.webp` | Familiar angular face, pointed ears, long chestnut hair and narrow braids, olive cloak, fur shoulder, cream sleeves, leather gear, tree brooch, pendant and bow | Adult wood elf ranger; no invented exact age or height. The first meeting is an attentive approach without contact. Hamish is present outside the crop. |
| Panther | Sage's portrait and `public/images/npcs/phantom.webp` | Black coat with subtle rosettes, broad muzzle, rounded ears, amber eyes and natural big-cat proportions | No collar, saddle or aura. He is not yet named aloud in Session 7. |
| Thom | `public/images/characters/thom.webp` | Recognizable adult half-elf face, short tousled brown hair, pointed ears, light stubble, torn navy/gold uniform, dirty cream shirt, loose tie and pack | Twenty-two after the Session 5 aging. The emerald stays inside the closed pack; no visible gem, glow or spell. His companions are ahead outside the crop. |

The scene compositions and landscape details are illustrative, not measured
maps or new facts about the figures. Preserve the established chronological
changes when reusing these references in earlier scenes.

## Sources and captions

**The panther finds Sage** — Session 7, `scene-sec840c7d26`:

> The panther approached Sage on the road north. She used Speak with Animals
> to hear him.

Sage crouches at a distance from the approaching cat. Neither figure touches
the other. The caption does not apply his later name to their conversation or
turn the two scouts' journey into a solo expedition.

**Thom's burden** — Session 7, `scene-s9647e4181d`:

> Thom came last from the temple at dawn, slowed by the emerald in his pack.

The closed backpack and tired forward lean convey the recorded burden. The
sun stays below the local crags; distant ridge light is interpretive framing.
The scene precedes the panther meeting and the later emerald sale. No other
party member or animal needs an invented background pose.

## Assets and review

Final masters: `public/images/moments/phantom-finds-sage.webp` and
`public/images/moments/thoms-burden.webp`. Keep their landscape aspect ratio
to preserve the space between Sage and the cat, and Thom's walking posture.
Responsive variants reuse the existing illustration asset pipeline.

Exact generation prompts, repository-relative portrait references, original
PNG filenames, identity/anatomy checks and independent review notes are in
[character-moments-art.json](character-moments-art.json). The original portraits
and PNG sources remain unchanged. Both final paintings were inspected for
recognizable likenesses, natural hands/ears/paws, appropriate clothing, cast,
source timing and visible item state.

Character `illustrations` use the same metadata as lore: title, image, optional
detail image, displayed-image alt text, caption, credit and a published source
session/scene. `SceneIllustrations.astro` renders both kinds. Character scenes
load lazily after prose; a single lore feature retains its eager placement.
Original profile portraits, prose and review checkpoints are preserved.
