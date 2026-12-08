# Session Seven illustrated trailer

Created December 8, 2026 as Phase 6 of [VISUAL-ROADMAP.md](VISUAL-ROADMAP.md).
The first trailer is a **26-second silent edit of existing approved paintings**
for Session 7. It uses fixed compositions, 0.4-second dissolves, on-screen story
text and two closing text cards. No new AI actor/action footage, cover effects,
music or narration were generated. The original still artwork remains intact.

The checked storyboard, complete text track, source filenames, source hashes,
font paths, render settings and current output assets are recorded in
[session-7-trailer.json](session-7-trailer.json).

## Storyboard and source boundaries

| Time | Visual and on-screen text | Session 7 source |
| --- | --- | --- |
| 0–5s | Emerald cover. “Thom lifted the emerald. The statue burst.” | `scene-s5100d73fb7` |
| 5–10s | Thom's burden painting. “Thom came last, with the emerald in his pack.” | `scene-s9647e4181d` |
| 10–15s | Sage and the approaching panther. “A panther found Sage.” | `scene-sec840c7d26` |
| 15–20s | Sending-stone studio study, labeled **Illustrative paired study**. “Dazlyn was dead. His brother answered.” Norbus's exact excerpt: “P.S. Pay me what you owe.” | Message: `scene-s177f7214f4`; paired-art provenance: `scene-s79837e251b` |
| 20–23.5s | Text only: “A messenger reported Umbrage Hill destroyed by a dragon.” | `scene-s67c94f30b5` |
| 23.5–26s | “Read the full Session Seven recap.” The site and `/sessions/session-7/` appear beneath it. | Closing link to the full recap |

These beats retain the recap's order. The emerald painting shows the moment
before the statue bursts; its caption reports the recorded outcome without
inventing explosion footage. Thom's pack stays closed, with the emerald inside.
Sage's companion is still unnamed in Session 7, and Hamish remains outside that
illustration's frame rather than being removed from the scouting scene.

The two stones were recovered separately. Hamish found the first in Dazlyn's
hand, and Thom used it to reach Norbus. Norbus later surrendered the other at
the inn. The studio arrangement is illustrative, and its source is kept
separate from the earlier message's source in both metadata and the HTML
transcript. Norbus gave an instruction about his brother and a demand for
payment; the trailer claims neither a witnessed burial nor full settlement of
the party's debt. It reveals no private payment or item ownership beyond the
source scenes.

The final report is explicitly attributed to a messenger. The party did not
witness the dragon attack or inspect its aftermath, so the trailer shows no
dragon, attack or destroyed-windmill footage.

## Assets and playback

The output is a 1920×1080, 24fps H.264 MP4 using `yuv420p`, with no audio stream.
Its metadata precedes media data for fast-start playback. A WebP poster and
English WebVTT text track accompany it. Files live under
`public/media/sessions/` with a 12-character SHA-256 prefix in each filename.
The JSON manifest's `output` entries are authoritative for the **current full
paths, byte counts and complete SHA-256 hashes**; re-rendering can change them.
The checked-in MP4 stays below the authoring limit of 15 MiB.

Session 7's optional `trailer` frontmatter declares its video, poster, captions,
duration, credit and timed transcript. Each transcript cue cites an existing
published session/scene; an optional `artSource` records distinct illustration
provenance. Keep these paths and cues synchronized with the render manifest.

`SessionTrailer.astro` places the native player inside a **closed disclosure**
below the recap cover. Playback is deliberate: `controls`, `playsinline` and
`preload="none"`, with no autoplay or loop. The optional English caption track
has no `default` attribute, so it does not duplicate the burned-in text by
default. An ordered HTML transcript describes the visuals and story text with
message/art source links. Ordinary MP4 and VTT links are available in the same
disclosure. The credit identifies the AI-generated source paintings and the
silent edit.

On narrow pages the player reserves extra height for native controls, with the
complete 16:9 picture letterboxed inside it. This keeps the story text readable
when controls are visible.

The cover and recap prose retain their existing presentation. The homepage,
archive artwork and other static covers are unchanged. Cover animation remains
withdrawn and deferred; this optional video does not restore that runtime.

## Reproducing the edit

Run from the repository root in an authoring environment with `ffmpeg` and
`ffprobe` available:

```sh
node scripts/render-session-trailer.mjs
```

The script reads the JSON storyboard, uses the four existing WebP paintings,
renders story text from temporary text files, and writes content-hashed MP4,
poster and VTT assets. It uses the bundled display/body fonts directly:
`src/assets/og-fonts/cinzel-600.woff` and
`src/assets/og-fonts/crimson-600.woff`. No remote fonts or font substitution are
needed. It records source hashes, output hashes and the ffmpeg version back
into the manifest. Site builds consume the checked-in media; ffmpeg is an
authoring tool rather than a production runtime dependency.

After any edit, inspect actual playback and representative frames at normal
phone and desktop sizes, including with native controls visible. Keep all
critical text clear of those controls. Verify reading time, complete faces and
objects, paired-study labeling, the reported nature of the dragon news, optional
captions and the equivalent HTML transcript. Recheck codec, duration, size,
fast-start layout, asset references and source anchors before publishing.
