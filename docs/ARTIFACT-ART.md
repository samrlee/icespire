# Illustrated artifacts

Created December 7, 2026 as the second phase of
[VISUAL-ROADMAP.md](VISUAL-ROADMAP.md). These five generated object studies
extend the painterly recap series. They illustrate established items, with
imagined appearance and studio arrangement; they add no discoveries or powers.

| Study | Placement | Establishing scene |
| --- | --- | --- |
| Sending stones | Item haul, square detail with full illustration link | Session 7, Norbus at the bar (`scene-s79837e251b`) |
| Temple ledger | Ledger lore page, landscape illustration | Session 6, The ledger (`scene-s340036aba3`) |
| Temple longsword | Item haul, hilt/guard detail with full illustration link | Session 6, What was behind the doors (`scene-sf8d77b5714`) |
| Great emerald | Item haul, complete-gem square detail with full illustration link | Session 9, The mine job and the gem sale (`scene-s9ba2a11016`) |
| Final offering note | Its existing lore page, complete landscape | Session 7, The emerald and the offering (`scene-s5100d73fb7`) |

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
- The great emerald is a historical holding: Thom sold it to Barthen for
  **350 gp** in Session 9 without identifying its properties. Session 7
  establishes its diamond cut, size of two fists and roughly eight-pound
  weight. The existing cover supplies its broad green faceting; the isolated
  arrangement adds no owner, transaction scene, glow or newly identified
  property. Keep the complete gem inside both the master and square detail.
- The final offering note is one loose sheet, partly unfolded on neutral slate.
  Soft lines of ink remain indistinct through painterly rendering; the paper
  is not shown as erased, censored or unreadable to the party. It was in
  Common. Keep the exact quote in the original HTML, with no generated
  translation, rune, signature, date, seal, emblem or author clue. Material,
  folds and studio arrangement are interpretive; authorship and date remain
  unknown.

## Assets and provenance

The originals were generated with OpenAI image generation and remain outside
the repository. Exact prompts, source PNG filenames, inspection notes and crop
coordinates are in [artifact-art.json](artifact-art.json).

Final masters are `public/images/artifacts/<id>.webp` for `sending-stones`,
`temple-ledger`, `temple-longsword` and `great-emerald`. Each also has an 800px
square `<id>-detail.webp`. A detail crop is deliberately partial: the sword detail
shows its grip, guard and lower blade; the full landscape retains the point.
The ledger's square study is retained for future use; its page uses the full
spread. Crops and WebP optimization introduce no changes to the depicted objects.

The emerald extends the first three studies in December 2026. Its caption
records the completed sale, so the gallery does not imply that the party still
carries it. The object study does not locate it after Barthen bought it.

The fifth master is `public/images/artifacts/final-offering-note.webp`. Its
standalone page and Codex card both use the complete landscape, so it needs
no unused square detail asset. The plain sheet is distinct from the bound
ledger; no chest, coins or other props turn the study into a new scene.

## Website use

Optional `lore.illustrations` metadata owns the title, master image, optional
detail image, displayed-image alt text, caption, credit and exact source recap
scene. The component uses a single landscape figure before the article or a
multiple-image detail gallery after it. Full illustrations and source passages
open through ordinary links and work without JavaScript.

The Codex's lore cards reuse each entry's first full master, with decorative
alt text beside the linked heading and summary. They keep the complete image
ratio rather than borrowing the detail gallery's square crop. Unillustrated
entries retain text-only cards; printing keeps all card text without artwork.

The source validator requires a published recap and an existing stable scene
anchor, and checks master/detail assets. The responsive endpoint registers
only the authored illustrations, caps candidates at source width and caches
content-hashed WebPs. Existing lore publication behavior stays the same; an
invalid or draft source is an authoring error rather than permission to publish
an illustration. See the README for metadata fields.

Review full-size art, detail crop, phone layout, alt text and source citation
together. Keep art credits separate from narrative claims. Future illustrations
should enrich existing entries rather than introduce a treasury dashboard.
