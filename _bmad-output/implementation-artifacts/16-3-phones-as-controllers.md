---
baseline_commit: 8ba4c7f
---

# Story 16.3: Phones as controllers

Status: review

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

## Tasks / Subtasks

- [x] T1 One input sender for the phone game and the controller: `sim/InputStepper.ts`, taken out of `NetSimHost` (AC 3, 4, 12)
- [x] T2 The run without a picture: `ControllerHost`, `ControllerGame`, `controllerView`, `controllerLayout` (AC 2, 3, 4, 5, 6, 7, 10)
- [x] T3 The online flow starts and stops it in a TV room only: `controllerRun` (AC 1, 7, 9, 12)
- [x] T4 The screen: `ui/ControllerScreen.tsx` and its CSS (AC 2, 5, 6, 10)
- [x] T5 The screen stays awake, the Behemoth's buzz, no sound (AC 8, 11)
- [x] T6 A dropped player's clock runs while the room is frozen, on the server (AC 5, 16.2 L8)
- [x] T7 Tests: unit, real server with four controllers, real browser with real touches

## Dev Agent Record

### Decisions (small ones, made by the builder)

- **D1** The controller is a page screen (Preact) with pointer events, not a Phaser scene. `ControllerGame` uses the phone game's own `TouchSticks`, `HudButtons`, `InputRouter`, consumable gate, ping wheel state, `ReadyRequest` and vote pacing, so no rule was copied.
- **D2** The sticks float as today: a thumb that lands elsewhere on its half takes the stick there. The two pads show where they rest.
- **D3** Phaser's loop sleeps during a run on a controller, and wakes at the lobby (not under `?lag`, which that loop drives).
- **D4** Touch only: a mouse drags like a finger; the keyboard does nothing on a controller.
- **D5** Results come at once, without the dawn: the dawn plays over the map, which is on the TV.
- **D6** During the vote only the vote panel and ☰ show, as in the phone game. The sticks and buttons are hidden while I am down, out or flying out.
- **D7** Shop and Build (16.7) have the top row of the middle column between waves (`layout.later`); it is empty now.
- **D8** L8 is fixed on the server: while the room is frozen it sets `heldUntilTick` again from the real clock whenever it is a second off. Every phone and the TV are right without a client change or a protocol bump.
- **D9** "Reconnecting" chips take two lines on the controller, left of the middle column.

### Completion notes

- No protocol bump.
- **What a phone still downloads:** the start page fetches the street, effect and city pictures in the background before it knows which kind of room it will join, as for every player. Those files are not used on a controller. The run itself adds no download, no drawing worker and no scene (checked in the browser). Holding them back until the room is known would change the start page for every player, so it was left.
- **Not verified:** a real iPhone or Android phone (screen lock, a call, the wake lock and vibration on a device). The wake lock is tested with a fake browser; coming back is tested with cut lines on a real server and with a page reload in Chromium.
- An admin's or a dev build's ⚙ button lies over the controller's middle column on small phones. Players never see it.
- E8-A1: the new four-controller test failed twice under load. Repeated with its state printed: the phone was back, firing and reloading, but its nearest zombie could not be hit. The test now puts zombies within reach; 20 of 20 runs passed, four at a time.

### Notes for the merge

- `sim/NetSimHost.ts` (16.4 owns its TV side): the input accumulator, latches, numbering and encoding moved to `sim/InputStepper.ts`; `stepInputs` calls `this.inputs.run(…)` and `predictStep` holds what followed each send. The TV branch is unchanged.
- `scenes/BootScene.ts`: one line, so the title's delayed start screen doesn't cover a controller. `GameScene.ts` and `render/**` are not touched.
- `main.ts`: the `ui` given to the phase handler in a room without a TV card is `controllerUi(…)`; the Phaser loop's sleep and wake; the report's seed and wave.
- `RunRoom.ts`: `holdLeftTicks` (one formula for three writers) and `keepHeldClocks`, called from `step` while frozen.

### File List

- `apps/client/src/controller/ControllerGame.ts`, `ControllerGame.test.ts`, `ControllerHost.ts`, `controllerLayout.ts`, `controllerLayout.test.ts`, `controllerRun.ts`, `controllerRun.test.ts`, `controllerView.ts`, `wakeLock.ts`, `wakeLock.test.ts` (new)
- `apps/client/src/sim/InputStepper.ts`, `apps/client/src/sim/NetSimHost.sentBytes.test.ts` (new)
- `apps/client/src/ui/ControllerScreen.tsx` (new)
- `apps/client/src/sim/NetSimHost.ts`, `apps/client/src/main.ts`, `apps/client/src/scenes/BootScene.ts`, `apps/client/src/ui/App.tsx`, `apps/client/src/ui/overlay.css`
- `apps/server/src/rooms/RunRoom.ts`, `apps/server/src/rooms/RunRoom.screenAway.test.ts`
- `tools/bots/controllersInRun.test.ts`, `tools/checks/controllerDomLayout.test.ts` (new), `tools/checks/hordeLineAckWiring.test.ts`
- `_bmad-output/implementation-artifacts/deferred-work.md`, `sprint-status.yaml`, this file

### Change Log

- 2026-12-25: built, ready for review.
