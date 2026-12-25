---
baseline_commit: 8ba4c7f
---

# Story 16.4: Dynamic diagonal split

Status: ready-for-dev

Read first: `epics.md` › Epic 16, `16-2-the-tvs-seat.md`, `docs/art/tv-mode/spike/report.md`, and the demo `docs/art/tv-mode/index.html` (functions `lay`, `choose`, `diag`; SP B is the pick). The designer tests only at the end (16.9).

## Story

As a group on a sofa, I want the screen to split when we separate and join when we meet, so that we can go where we want.

## Acceptance criteria

1. **Together:** one view, 24 to 36 m wide, growing smoothly with the group.
2. **Apart:** when they no longer fit, 2 to 4 views at the 36 m scale. Survivors who fit together share a view. Fewest views first, then the smallest spread.
3. **Diagonal (SP B):** each view lies on the side where its survivors really are, and the lines turn as they move. No view under one fifth of the screen. Every survivor stays at least 2 m inside their view.
4. **Joining:** only at 80 % of the splitting distance. Standing at the limit, or walking back and forth over it, never flickers. A split or a join slides; nobody loses sight of their survivor.
5. **Straight halves and quarters** exist as a fallback layout, by a TV setting kept on the device (NR-1).
6. Arrows in each view point to the survivors in other views, in their colours.
7. Downed survivors keep their place in a view. Out, dropped or waiting survivors have none. Nobody standing or down: today's spectator rule in one view.
8. **Fast response:** the TV moves every survivor from the forwarded inputs with the shared movement code and corrects to the server. The spike's method gives a median of at most 150 ms on a 50 ms ± 10 line, and the survivor stands still in under 2 % of frames where it should move.
9. **No visible fight outside the rules:** a survivor's shots, muzzle flash and gun direction follow the forwarded input; hits, zombies and damage stay the server's.
10. Map edges: a view never shows outside the map.
11. Every number is in the balance JSON. No allocation per frame.
12. A normal phone game draws exactly as before.

## Design notes

- Grouping and layout are pure functions (positions, screen size, last state → views), tested without Phaser.
- The spike drew four Phaser cameras on one `GameScene` (`spike/views.cjs`). A camera is a rectangle: a slanted view needs a cut (stencil, mask or drawing to a texture and composing). Choose by measuring; report frame costs like the spike's table, against its × 1.8 to × 2.1.
- Things that assume one camera: `HudScene` world-to-screen maths, city and rain culling, shake, darkness and fog. **Here: the right things are drawn in every view, and one shared darkness is fine. Darkness, fog, rain and shake per view are 16.5.**
- Today the TV follows the lowest standing slot through a stand-in player in `NetSimHost`; this story replaces it.
- `net/prediction.ts › Predictor` predicts one player from its own inputs and acks. The TV needs one per slot; the ack per player is in the room state. The hold of a Grabber, slows, knocks and pushes go through the same reconcile.
- `BYTES.INPUT_FORWARDED` (`shared/net/screen.ts › decodeForwardedInput`) already reaches the TV; `lobbyStore.ts` has an empty listener.
- **Inputs sent while the room is frozen are forwarded but never applied by the server: ignore them while `frozen`** (16.2 re-review), and drop the prediction's open inputs at the resume.
- Smoothness: a small play-out buffer per survivor (start at half a step) is allowed inside AC 8's limit.
- **Story 16.3 runs at the same time and owns the phone's controller screen and `input/**`.** Stay out of those and keep `lobbyStore.ts` edits small.

## Tests

- Layout sweeps: 2 to 4 survivors walking circles, crossing, meeting and parting in 0.01 m steps with the state kept: no flicker, area and margin rules hold, no jump of a line over a stated limit.
- The exact limit, oscillation of ± 0.1 m, two groups swapping sides, all four in one line, all at one map corner.
- Prediction: 4 bots on a real server with 0, 50 and 150 ms and 1 % loss; the drawn place ends on the server's; knock, slow, Grabber, building pushes, downed; freeze and resume.
- Browser with 4 scripted phones: screenshots of 1, 2, 3 and 4 views at stages 1 and 5, looked at; the straight fallback too.
- A normal game's screenshots before and after are the same.

## Out of scope

Darkness, fog, rain and shake per view (16.5), TV display and sound (16.6).
