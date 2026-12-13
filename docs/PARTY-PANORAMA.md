# Party camp panorama

Created December 8, 2026 as Phase 5 of [VISUAL-ROADMAP.md](VISUAL-ROADMAP.md).
The Party Roster at `/characters/` opens with one static painterly ensemble,
after its heading and before the seven existing character cards. The full
composition brings together the established portraits in an imagined woodland
camp. It depicts no recorded session, named location or current whereabouts.

## References and scale

The identity references are the seven original portraits under
`public/images/characters/` and `public/images/npcs/phantom.webp`. Cast,
chronology and equipment were checked against [TABLE-FACTS.md](TABLE-FACTS.md),
[CAMPAIGN-CANON.md](CAMPAIGN-CANON.md), all seven character profiles and Phantom's
profile before production.

| Figure | Portrait file | Identity and clothing to retain |
| --- | --- | --- |
| Hamish | `hamish.webp` | Adult male wood elf; angular clean-shaven face, long swept-back chestnut hair, pointed ears, green cloak, brown ranger leathers, cream sleeves, red pendant, bow and quiver. |
| Bean Hootwhistle | `bean-hootwhistle.webp` | Small adult halfling; familiar freckled face, curly auburn hair, cheerful expression, burgundy scarf/cloak, cream sleeves, fitted leathers, olive trousers and boots. |
| Barnaby | `barnaby.webp` | Broad blue-scaled dragonborn with cream throat, swept-back horns/spines and amber eye; scuffed silver armor, ivory/navy/gold sun tabard, navy cloak and blue/gold shield. No wings or human face. |
| Rut | `rut.webp` | Small adult forest gnome; bald lined head, large projecting ears and dark brown eyes, ragged moss/brown forest layers, rope belt, modest bone/bead necklace and bare feet. |
| Thom | `thom.webp` | Adult half-elf, twenty-two after Session 5; tousled short brown hair, pointed ears and light stubble, torn navy school jacket with gold trim, dirty cream shirt, loose dark tie and ordinary closed pack. |
| Sage | `sage.webp` | Adult female wood elf; lightly freckled face, wavy chestnut hair with narrow braids/beads, pointed ears, olive cloak, fur shoulder, cream sleeves, brown leathers, tree brooch, daggers, bow and quiver. |
| Dax | `dax.webp` | Human, twenty-five; short shaped brown hair, blue eyes, light scruff and lean build, charcoal/green rolled sleeves, brown leather straps, dark cloak and simple sheathed sword. |
| Phantom | `../npcs/phantom.webp`, also Sage's portrait | Natural adult black panther with subtle rosettes, rounded ears, broad muzzle and amber eyes; no collar, saddle or magical aura. |

Only Dax has a recorded exact height: 5′11″. Other relative heights are
illustrative. Barnaby is broadest/tallest; the elves, human and half-elf have
plausible adult scale, while Bean and Rut are visibly small adults. Phantom
keeps natural big-cat proportions. Seated poses and foreground perspective
must not turn the short characters into children or the panther into a mount.

Two separate lineup studies established the seven identities before the camp
composition. Bean's initially oversized figure was reduced in a targeted study
edit. The final painting was independently inspected for recognizable faces,
distinct Hamish/Sage identities, adult Thom, hands, limbs and panther anatomy.

## Composition and canon limits

The final cast reads left to right as **Hamish, Bean, Barnaby, Rut, Thom, Sage,
Dax**, with Phantom resting beside Sage at the front-right. Each adventurer
appears once. A small campfire, ordinary travel gear and unnamed woodland
provide the setting; no extra people, creatures or identifiable landmarks are
introduced.

- Dax joined in Session 2 and Phantom in Session 7. The ensemble must not be
  presented as the Session 1 camp or another literal historical gathering.
- Thom's stubble and aged appearance belong after Session 5. The emerald and
  smaller gems were sold in Session 9 and are not displayed as current gear.
- Barnaby's temple sword is +1 with no added powers or glow. The portrait's sun
  designs do not establish a named deity. Dax's purchased shield has no
  commissioned emblem; the tree banner behind his portrait is scenery.
- Rut's manticore spike is missing after the mine, and Dax's thrown handaxe has
  no recorded recovery after the Session 10 sentry attack. Neither is restored
  for display. The second sending stone still has no settled permanent owner.
- Clothing, relaxed poses and the camp arrangement are artistic interpretations.
  The picture introduces no dialogue, private disclosure or new campaign event.

The visible caption is:

> Campaign ensemble illustration: seven adventurers and Phantom around an imagined campfire.

The AI-art credit stays separate. Existing individual portraits, roster cards,
profile prose and review checkpoints remain available for identification.

## Asset and website use

The final master is `src/assets/party/camp-panorama.webp`: **1774 × 887**,
**453,338 bytes**, preserving the complete 2:1 composition. Export changed only
format/quality; it introduced no crop, resize or scene edit. Original PNGs stay
outside the public repository. Exact prompts, portrait references, lineup
repair, source filenames, export settings and checksum are recorded in
[party-panorama-art.json](party-panorama-art.json).

`PartyPanorama.astro` imports the master through `astro:assets`. Astro's `Image`
produces hashed WebP variants at 640, 960, 1440 and 1774px, capped at source
width, with intrinsic dimensions and responsive `sizes`. The banner loads
eagerly. Its image and “View full illustration” link open a viewer with the
original hashed master. Without JavaScript, the browser opens the file directly.

The removable gold markers are links over the picture. The seven shields
reuse the roster crests and a paw print identifies Phantom. These symbols are
navigation aids, separate from the painted clothing and equipment. The viewer
uses the existing individual portraits in order from left to right, with
Phantom between Sage and Dax. Character names, roles, links and portraits
come from their profiles. If a portrait is missing its marker is omitted.
The fixed marker positions in `PartyPanorama.astro` belong to this composition.
Check them again at 320px and desktop sizes if the painting ever changes.

The image retains its full aspect ratio on phones and desktops. It is never
cropped to fill a narrow banner, so all seven faces and Phantom remain in the
composition. Caption, credit and full-image link wrap below it. Keep the
individual roster portraits as the close identification views rather than
cropping someone out of the ensemble. This placement is confined to the Party
Roster; the journal homepage and static recap covers retain their existing
layouts. Animation and video remain deferred after the silent trailer proposal
in PR #122 was closed without shipping; see [VISUAL-ROADMAP.md](VISUAL-ROADMAP.md).
