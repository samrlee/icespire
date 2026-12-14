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
- The final offering note is one loose sheet, partly unfolded on neutral
  slate. Soft brushwork suggests ordinary handwriting. Keep the exact words
  in Common in the original HTML. The paper, creases and light are
  interpretive. The author and date remain unknown.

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

The fifth master is `public/images/artifacts/final-offering-note.webp`.
The painting page and Codex card both use the complete landscape.

## Website use

Optional `lore.illustrations` metadata owns the title, master image, optional
detail image, displayed-image alt text, caption, credit and exact source recap
scene. A single landscape normally precedes the article. The ledger, the
Final Offering Note and galleries of multiple studies follow the article.
Full illustrations and source passages open through ordinary links and
work without JavaScript.

The Codex's lore cards reuse each entry's first full master. Each painting
has empty alt text beside the linked heading and summary. Unillustrated
entries retain text-only cards. Printing keeps the card text without artwork.

The source validator requires a published recap and an existing stable scene
anchor, and checks master/detail assets. The responsive endpoint registers
only the authored illustrations, caps candidates at source width and caches
content-hashed WebPs. Existing lore publication behavior stays the same; an
invalid or draft source is an authoring error rather than permission to publish
an illustration. See the README for metadata fields.

Review full-size art, detail crop, phone layout, alt text and source citation
together. Keep art credits separate from narrative claims. Future illustrations
should enrich existing entries rather than introduce a treasury dashboard.

## The Final Offering Note

The December 2026 chest painting appears at the original blockquote in
[Session 7](../src/content/sessions/session-7.md) (`scene-s5100d73fb7`) and
[the Codex](../src/content/lore/final-offering-note.md). The reference
painting of Bean opening the chest supplied the wood, metalwork and light.
The fold, wear and arrangement of the coins are illustrative. The author
remains unknown.

`FinalOffering.astro` keeps the chest painting outside the gallery. The image
stays still while three CSS panels unfold. Each page supplies the inscription
from its own Markdown, with the recap’s attribution below the painting. Keep
the two blockquotes in sync. Print and readers without JavaScript get the
full quote, and reduced motion skips the unfolding. See `finalOffering` in
[artifact-art.json](artifact-art.json) for the prompt and file details.

The separate loose-sheet painting follows the lore article. Its gallery
page, Codex card and Session 7 painting carousel use the same full master.
In the recap and storybook it follows the painting of Bean at the chest.
The inscription appears only in the interactive document on each page.

## Interactive studies

The studies in `src/components/artifacts/` link to published recap scenes.
The illustrated gallery and its captions remain available independently.

- On the item haul, `#sending-stones` uses the complete landscape painting.
  The SVG follows its six carved marks. It traces Thom’s message for the
  reader. Session 7 (`scene-s177f7214f4`) supplies the twenty-five words and
  the spoken ending. Replay uses local timers and sends nothing.
- On the ledger page, `#abbathor-ledger` illustrates the decline Sage read
  about in Session 6 (`scene-s340036aba3`). Shorter pen strokes suggest
  smaller entries. They encode no dates, sums or translations.
- On the item haul, drag `#great-emerald` or use the turn button to see
  light reflected on the facets. The cut is modeled after the painting.
  The candle is illustrative. The sale and price come from Session 9
  (`scene-s9ba2a11016`).
- On Holia Thornton’s profile, `#dragon-pin` illustrates the moment in
  Session 4 (`scene-s24c3e47fe8`) when Hamish recognized the dragon symbol.
  The design follows the curled dragon in her campaign portrait.
