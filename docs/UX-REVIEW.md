# Campaign website UX review

December 8, 2026

**Keep the current site structure.** A returning player can go straight from the homepage to the latest recap, the place where play resumes, or search. The most disruptive problems were inside individual pages. Reading controls interrupted the story, some routes ran past their cards, and map controls covered part of the drawing.

| Player task | Finding and outcome |
| --- | --- |
| Read a recap | Scene bookmarks inserted a button into the narrative after every scene break. Removing bookmarks, the jump menu and saved reading positions restores a continuous reading order. Citations from profiles, the timeline, search and the briefing still open the relevant scene. |
| Review encounters and travel | The ogre source contains the full figure. The encounter frame now grows around a square, proportionally fitted image with space on every side. The itinerary puts each place on its own numbered line. Long previous and next session titles wrap, and archive previews show the full painting. |
| Find a place or trace a relationship | The old zoom controls covered the top right of the drawing, including the local map legend. The controls now have a row below the drawing, including in the expanded viewer. Landmark descriptions wrap and their popups reposition at the edges. Wayside Camp and Umbrage Hill have new label placements in the crowded part of the region map. |
| Resume play | The homepage, campaign summary and briefing share one current-state record. It now lists Hamish with the group outside the shrine. Sage’s position on the tower remains a separate entry because it matters when play resumes. |
| Look someone up | The NPC directory offers filters and profile links. Party, faction and lore pages link back to recap evidence. On phones, the relationship list and picker let a reader find an entry without navigating a small diagram. |
| Search or ask a question | The header exposes search directly on phones. Keyboard navigation, the close control, source links and the return to the opener support a lookup in the middle of reading. The homepage Ask button now appears when search is ready. |

## One navigation improvement to consider

**“Story so far,” “Next session” and “Catch up” sound similar before a player opens them.** They serve different needs. Story so far gives the full campaign history, Next session prepares the table for play, and Catch up stops at a chosen session to avoid later spoilers. A small follow-up would be to try “Campaign history,” “Next-session briefing” and “Catch up by session” with players. The existing pages already support all three tasks.

## Review coverage

The layout sweep covered every generated HTML page, including the 404 page, at 320, 390, 768, 1024 and 1440 CSS pixels. It checked document overflow and text and image bounds within components. Representative pages were also reviewed visually. The interaction review included navigation, search, scene citations, directories, print views, and the region, local and relationship viewers. Automated accessibility checks sampled 20 routes in both themes. This was a browser-based review without observed player sessions or physical-device testing.
