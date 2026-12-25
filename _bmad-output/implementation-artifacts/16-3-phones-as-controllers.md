---
baseline_commit: 8ba4c7f
---

# Story 16.3: Phones as controllers

Status: ready-for-dev

Read first: `epics.md` › Epic 16, `16-2-the-tvs-seat.md` (what a TV room does), `docs/art/tv-mode/index.html` (the picked phone, PH A). The designer tests only at the end (16.9).

## Story

As a player, I want to log in on my phone and use it as my controller, so that I keep my name, look and unlocks.

## Acceptance criteria

1. The QR code or the 4-letter code joins as today: guest or account, name, look, Ready. The first phone in is host and has today's lobby choices.
2. In a run, a phone in a TV room shows a **controller, not the fight**: move stick left, aim-and-fire stick right, my health, ammo, money, both weapons with Swap, the consumable, the ping button, my colour. No city, no zombies.
3. The sticks feel as in a phone game today: same dead zones, sizes, fire rule, left/right separation and aim assist. One input per 50 ms step.
4. Swap and the consumable fire once per tap, as today.
5. State is shown on the phone: paused for the TV, get ready, downed with its countdown, being revived, out until the next wave, reconnecting, held by a Grabber. The clock of a dropped player keeps running while the room is frozen (deferred-work, 16.2 L8).
6. Between waves: the phone shows the time left and Ready. The shop and building are 16.7; leave a clear place for them.
7. The vote works on the phone. Results: my rewards and Back to lobby (host rules as today).
8. The screen stays awake during a run where the browser can do it, without an error elsewhere (NR-2). Vibration follows today's setting.
9. A lock, a call or an app switch comes back to the controller of the same run, within the 2 minutes of today.
10. Landscape, safe areas, 320 px high and up. Portrait shows today's "rotate" overlay.
11. No sound of the fight on the phone; it comes from the TV.
12. A phone in a normal room is unchanged.

## Design notes

- Build the controller as its own screen, **without starting `GameScene` or `HudScene`**: the phone then loads and draws no city, which saves battery. Reuse the rules, not the scenes: `input/stick.ts`, `routePointer.ts`, the balance's control numbers, `net/lobbyStore.ts`, `seatStore.ts`, the vote panel and `ResultsScreen`. If a rule sits inside `TouchSticks` or `HudButtons`, move it to a pure module both use.
- `lobbyStore.joinedInfo().controller` is true in a TV room (16.2).
- The run code that numbers inputs, acks ticks and answers pings is in `sim/NetSimHost.ts`. The controller needs those parts without the mirror world; keep one implementation.
- Inputs carry no view tick; the server uses the TV's (16.2 AC 7).
- **Story 16.4 runs at the same time and owns `scenes/GameScene.ts`, `render/**` and the TV side of `sim/NetSimHost.ts`.** Keep edits there to a minimum and list them in the notes for the merge.
- Look: the existing menu and HUD style, as on the picked page. No new art.
- Until 16.8 nothing in the menus links to `/tv`.

## Tests

- Unit: stick to input equal to the phone game's for a sweep of positions; two thumbs; a thumb crossing the middle; a tap during a drag; one swap per tap at 0, 150 and 300 ms.
- Real server: a TV and 4 controllers play a wave; kills happen; drop and return in build, wave and vote.
- Browser (Chromium, phone sizes 568 × 320 up to 932 × 430): every state of AC 5 on screen, nothing overlapping, touch works; the city and the zombies are never loaded.
- A normal room: no change in what a phone sends.

## Out of scope

Shop and building (16.7), the TV's display (16.6), the split (16.4).
