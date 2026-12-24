# New zombie card (Story 15.1)

Three looks for the card shown in the build phase before a new zombie's first wave. Page: https://claude.ai/artifact/5m78kH6txwc3qEXjR8s39n

- `page/`: the page as uploaded. `card.js › drawCard` is the spec (sizes in CSS px, timing in seconds).
- `src/shoot-now.mjs`: the real build-phase screens; `src/bake.mjs`: the zombies from the game's art and relight (both ran on Epic 14's branch; paths at the top); `src/shot.mjs`: checks the page in Chromium.

| Code | Look | Idea |
| --- | --- | --- |
| CD-A (recommended) | Field plate | The banner players already know, with a window on the zombie |
| CD-B | Street notice | Someone taped up a warning before you got here |
| CD-C | Caught in the beam | A flashlight finds it before it finds you |

Picture: MV-A stands still, MV-B (recommended) walks, then does its move once.
Checked in Chromium at 844 x 390, 568 x 320 and 1280 x 720 with the Screamer, the Riot zombie and the Lineman (longest text). Not checked: a real phone, notch insets, the objective marker, teammates' plates.

**Pick: CD-A, MV-B** (designer 2026-12-24, "CDA MVB"; page version `1798123619-c147`).
