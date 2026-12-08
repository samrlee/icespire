# Illustrated artifacts

Created December 7, 2026 as the second phase of
[VISUAL-ROADMAP.md](VISUAL-ROADMAP.md). These three generated object studies
extend the painterly recap series. They illustrate established items, with
imagined appearance and studio arrangement; they add no discoveries or powers.

| Study | Placement | Establishing scene |
| --- | --- | --- |
| Sending stones | Item haul, square detail with full illustration link | Session 7, Norbus at the bar (`scene-s79837e251b`) |
| Temple ledger | Ledger lore page, landscape illustration | Session 6, The ledger (`scene-s340036aba3`) |
| Temple longsword | Item haul, hilt/guard detail with full illustration link | Session 6, What was behind the doors (`scene-sf8d77b5714`) |

## Art direction and source limits

Use tactile oil brushwork, cold slate and charcoal, restrained warm reflected
light and plain backgrounds. These are object studies, not reenactments of
the places where the items were found. Keep titles, captions, mechanical facts
and translations in HTML rather than generated lettering.

- The two sending stones are a linked pair. Their rune shapes and this paired
  arrangement are interpretive. Neither has a depicted glow, beam or newly
  assigned owner. Thom carries one; the other remains with the party,
  unassigned.
- The tattered ledger contains indistinct accounting marks, not a readable
  translation, treasure location or invented totals. Sage read and carries it.
  Paper, binding and leather details are illustrative.
- Barnaby's temple longsword remains sound. Its +1 mechanic adds no flaming
  edge, glowing runes or other special property. The simple hilt, grip and
  fuller are design interpretations, not identified lore.

## Assets and provenance

The originals were generated with OpenAI image generation and remain outside
the repository. Exact prompts, source PNG filenames, inspection notes and crop
coordinates are in [artifact-art.json](artifact-art.json).

Final masters are `public/images/artifacts/<id>.webp` for `sending-stones`,
`temple-ledger` and `temple-longsword`. Each also has an 800px square
`<id>-detail.webp`. A detail crop is deliberately partial: the sword detail
shows its grip, guard and lower blade; the full landscape retains the point.
The ledger's square study is retained for future use; its page uses the full
spread. Crops and WebP optimization introduce no changes to the depicted objects.

## Website use

Optional `lore.illustrations` metadata owns the title, master image, optional
detail image, displayed-image alt text, caption, credit and exact source recap
scene. The component uses a single landscape figure before the article or a
multiple-image detail gallery after it. Full illustrations and source passages
open through ordinary links and work without JavaScript.

The source validator requires a published recap and an existing stable scene
anchor, and checks master/detail assets. The responsive endpoint registers
only the authored illustrations, caps candidates at source width and caches
content-hashed WebPs. Existing lore publication behavior stays the same; an
invalid or draft source is an authoring error rather than permission to publish
an illustration. See the README for metadata fields.

Review full-size art, detail crop, phone layout, alt text and source citation
together. Keep art credits separate from narrative claims. Future illustrations
should enrich existing entries rather than introduce a treasury dashboard.
