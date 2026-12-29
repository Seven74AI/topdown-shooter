---
baseline_commit: 77d39f39a93da17e43041e61d859ed7c4ce7d32e
---

# Story 17.1: A controller in a fight

Status: done

## Story

As a player on a computer,
I want to fight with my controller,
so that I can play from the sofa.

## Acceptance Criteria

1. An Xbox or PlayStation controller connected by cable or Bluetooth to a computer (Chrome, Edge, Safari, Firefox): when I press a button in the game, the controller becomes my input. Sticks, swap (RB / R1), consumable (LB / L1), ping wheel (hold LT / L2, right stick picks) and menu (Start) follow the button map, with the same fire rule and aim assist as touch (FR A: tilting the right stick aims and fires).
2. The prompts on screen follow the controller's family (A B X Y names or the PlayStation names), and the mouse or keyboard takes over again when used.
3. A controller that disconnects mid-run opens the in-run menu and stops all input (Story 2.11's stand-still rule); it resumes when it is back.
4. Rumble follows today's vibration setting, with a no-op fallback (NR-2).
5. The input code is one module that can read several controllers at once and gives each one's input separately (17.3), allocates nothing per frame, and its numbers are in the balance files (dead zone 15 %, fire threshold 35 %, rumble 80 ms).
6. A report (`docs/controllers/delay-17-1.md`) gives the measured delay from a button to the picture against the phone controller's 87 ms.
7. No protocol change. Menus, shop and building by controller are Story 17.2: not built here, not blocked.

## Builder's choices (B-codes; the designer was not asked, the recommendation is taken)

| Code | Choice taken | Why |
| --- | --- | --- |
| B1 | Only controllers the browser reports with the **standard** layout are read; others are ignored | Xbox and PlayStation pads are "standard" in Chrome, Edge, Safari; a guessed layout would press the wrong buttons |
| B2 | Family: PlayStation when the controller's name says Sony (vendor `054c`, DualSense, DualShock, PlayStation, "Wireless Controller"); everything else gets the Xbox names | A B X Y is the common layout of other pads |
| B3 | Right stick: under 15 % nothing (stick drift), 15–35 % aims without firing, from 35 % fires. A launcher's or throw's distance grows from 35 % to 100 % as on touch | Touch has the same three zones (5 % / 30 %) |
| B4 | The controller takes over on a button press or when a stick leaves its dead zone; a key, a mouse button, a mouse move over 4 px or a touch takes over again. Start switches too (Esc does not switch from touch today; kept). After the review (M2, accepted in the re-review as L-b): a stick takes over only from 35 %, so with keyboard / mouse as the source a push under 35 % does nothing until the controller takes over | AC 1, 2 |
| B5 | Ping: holding LT / L2 opens today's four chips; pushing the right stick ▲ ▶ ▼ ◀ sends chip 1 / 2 / 3 / 4 at once; letting go of LT closes. While LT is held, and until the stick comes back under 35 %, the right stick does not fire | The chips are a column or a 2 × 2 block, not a circle; each chip shows its arrow |
| B6 | No key hint is shown in play today (desktop has none). New small labels on the HUD buttons while the controller is my input: swap `RB` / `R1`, quick-use `LB` / `L1`, ping `LT` / `L2`, menu `MENU` / `OPTIONS`; the arrows on the ping chips | AC 2 needs something to follow the family |
| B7 | Disconnect: only when the controller is my current input and a run is on screen. The in-run menu opens (solo pauses, online my survivor stands still) and a notice says "Controller disconnected". When it is back the menu closes by itself only if the disconnect opened it and it is still on its first page | AC 3 |
| B8 | Rumble: 80 ms when my survivor is hurt; today's buzzes (placed, refused, sold, boss target) also rumble for their length while the controller is my input. The Vibration row in Settings also shows when a controller is connected (a desktop hid it) | AC 4 |
| B9 | LT / L2 counts as held from 50 % (balance) | Analogue trigger |
| B10 | Until 17.2: with a controller, the in-run menu closes with Start again, its buttons need the mouse; building needs the mouse or keyboard (the controller walks while a building is held) | Scope |
| B11 | "Always full speed" applies to the left stick as it does to the touch stick | Same setting, same meaning |

## Tasks / Subtasks

- [x] T1 Balance: `controls.json › pad` (`moveDeadZone` 0.15, `aimDeadZone` 0.15, `fireThreshold` 0.35, `triggerHold` 0.5, `rumbleMs` 80, `rumbleStrong`, `rumbleWeak`) with schema defaults (`padSchema.prefault({})`, like `tv`) (AC 5)
- [x] T2 `input/gamepads.ts`: `GamepadReader` — up to 4 pads, one preallocated `PadState` each; `poll(list)`; edge latches per pad (swap, consumable, menu, ping-down) and "activity" (AC 1, 5); family detection; disconnect resets the pad's state (AC 3)
- [x] T3 `input/padPrompts.ts`: the button names per family, all buttons of the map (17.2 reuses) (AC 2)
- [x] T4 `selectSource` + `InputRouter`: source `"pad"`, `pollPads`, `build` for the pad (move, aim, fire, lob, assist bit as touch), `takeMenu` (AC 1, 2)
- [x] T5 GameScene: poll each frame, Start → the Esc path, ping (B5), disconnect / resume (B7), rumble (B8); HudScene + PingHud: sticks hidden under the pad, prompts (B6) (AC 1–4)
- [x] T6 `audio/haptics.ts`: `rumble` + the pad sink, no-op fallback; Settings row (AC 4)
- [x] T7 Unit tests (fake Gamepad): mapping, dead zones, latches, family, several pads, disconnect, router switching, ping, rumble
- [x] T8 Real-browser check `tools/checks/gamepadDomLayout.test.ts` (Chromium, stubbed `navigator.getGamepads`): moves, aims, fires, swaps; prompts change family; disconnect opens the menu
- [x] T9 `docs/controllers/delay-17-1.md` + its script `tools/perf/padDelay.ts` (linted and typechecked; not under `docs/`)
- [x] T10 gate:fast, PR, CI

## Dev Notes

### Today's code (read before changing)

- `apps/client/src/input/InputRouter.ts`: owns `TouchSticks` + `KeyboardMouse`; `source: "touch" | "mouse"`; `build(out, hudSwap, …)` fills the one reused `PlayerInput` per frame; the touch branch sets `isMouse = !settings.aimAssist` (the "no assist" bit). `apply()` runs `selectSource` and resets the other device. **Keep:** every existing call and the 208-line `selectSource.test.ts` behaviour for touch ↔ mouse.
- `selectSource.ts`: pure; the last meaningful event wins. Add `"pad"` as an event and a source; from `"pad"` the existing events behave as from `"touch"` (the mouse must move > 4 px from where it was when the pad took over: the router's anchor).
- `KeyboardMouse.ts`: latches taken once (`takeSwap`, `takeMenu`, `takePing` …). The pad's latches follow the same "true once per press" contract; `LocalSimHost` / `NetSimHost` latch `swap` / `consumable` per input seq already.
- `TouchSticks.ts` / `stick.ts`: `stickVector(originX, originY, x, y, radius, deadZone, out, fullSpeed)` is the move maths (dead zone, linear to the rim). As built (review L8): the reader re-implements the same rule in `gamepads.ts › sticks` (no origin or radius, raw tilt kept for the take-over rule) instead of calling it.
- `lobAim.ts › touchLobDistance(lob, deflection, deadZone)`: reuse with the pad's deflection and `fireThreshold`.
- `GameScene.ts` ~2660–2730 (`update`): `router.build(...)` → `takeMenu` (Esc: closes the ping wheel, then the Build panel, then puts a held building away, then the shop, then toggles the menu) → `standsStill` → `pingFrame` → `buildKeys`. The pad's Start joins `menuKey`; nothing else of the order changes.
- `GameScene.onMenu("toggle")` opens the menu and calls `router.releaseAll()`.
- `HudScene.update`: `touch = !router.isMouse && …` draws the sticks: must become "source is touch".
- `pingFrame.ts` + `pingWheelState.ts`: `togglePingWheel`, `pickPing` (needs `open`), `stepPingWheel` closes after 3 s (a held LT keeps it open).
- `audio/haptics.ts › vibrate(pattern)`: behind `getSettings().haptics`; 4 callers in GameScene.
- `ui/SettingsPanel.tsx`: `canVibrate()` hides the Vibration row on desktops.
- `debug/stressScenario.ts`, `controller/*` (the phone controller, removed in 17.6), the TV page: not touched.

### Design

- `GamepadReader` (pure, no DOM types needed: a `GamepadLike` interface) is the ONE reader. It knows nothing of "the active pad": 17.3 reads `reader.pads[i]` for each seat; 17.1's `InputRouter` keeps `padIndex` (the pad that last showed activity).
- No per-frame allocation: `navigator.getGamepads()` itself returns a fresh array in Chromium (the browser's cost, measured in the report as not avoidable); our code allocates nothing: states are preallocated, the family string is parsed only when a pad's `id` changes.
- Standard layout indices: axes 0/1 left stick, 2/3 right stick; buttons 4 LB, 5 RB, 6 LT, 7 RT, 9 Start, 0–3 A B X Y, 12–15 d-pad. The reader keeps every button's held bit and edge bit (`pressed`, `down`) so 17.2 adds A / B / X / Y / d-pad without touching the reader's core.
- Simulation rules untouched: the pad only fills `PlayerInput`; aim assist rides the existing "no assist" bit; timers in the sim stay ticks.
- NR-1: nothing saved. NR-2: `navigator.getGamepads` and `vibrationActuator` are optional browser APIs: both guarded, no-op when missing. NR-3: no protocol bump.
- §5: no new texture (the prompts are Phaser texts like the HUD's other labels); no gameplay number inline.
- Proposal / report scripts: `docs/controllers/` is not in the eslint ignores (`docs/art/**`, `docs/audio/**` are); the delay script is a `.test.ts`-free tool under `tools/perf/` (linted), not under `docs/`.

### Testing

- Unit (vitest `unit`): `gamepads.test.ts`, `padPrompts.test.ts`, `InputRouter.pad.test.ts` (the `selectSource` pad cases are in it too, review L8), `padLink.test.ts`, `pingFrame` pad cases, `haptics.test.ts`.
- Browser (`slow`, shard 1's DOM checks): `tools/checks/gamepadDomLayout.test.ts`, Practice solo via the Vite dev client like `textureFailureDomLayout.test.ts`; asserts that something happened (the survivor moved ≥ 0.5 m, a shot event, the weapon changed).
- Not verifiable here: a real controller (button layout per browser and OS, Bluetooth delay, real rumble, stick drift), Safari and Firefox.

### References

- `_bmad-output/planning-artifacts/epics.md` › Epic 17 (picks, button map, Story 17.1)
- `_bmad-output/planning-artifacts/sprint-change-proposal-2026-12-29-controllers.md`
- `docs/art/tv-mode/spike/report.md` (87 ms)
- `AGENTS.md` §2, §5, §6, §7

## Dev Agent Record

### Agent Model Used

Claude (Claude Code cloud session)

### Debug Log References

- The delay script's first full run hung: a solo run's wave 1 killed the walking survivor. Fixed in the script (`&zdmg=0`, and a trial with no change in 3 s is dropped and counted); the reported runs dropped none.

### Completion Notes List

- **AC 1:** `input/gamepads.ts › GamepadReader` reads the standard layout; `InputRouter` has the source `"pad"` (`pollPads`, `buildPad`, `takeMenu`). Left stick walks, right stick aims from 15 % and fires from 35 % (touch's rule and the same "no assist" bit), RB / R1 swap and LB / L1 consumable once per press, Start is the Esc path, LT / L2 + right stick is the ping (B5).
- **AC 2:** `input/padPrompts.ts`; labels on swap, quick-use, ping and ☰ and arrows on the ping chips while the controller is my input (`hudModel.padFamily`); keys, mouse (> 4 px) and touch take over again.
- **AC 3:** the reader resets a controller that is gone; `input/padLink.ts` + `GameScene.padLinkFrame` open the in-run menu and close it when it is back (B7). Not opened over the open shop (I already stand still there).
- **AC 4:** `audio/haptics.ts › rumble` behind the Vibration setting, no-op without a controller or motor support; 80 ms when hurt; today's buzzes rumble too. The Vibration row shows with a controller connected.
- **AC 5:** one reader, 4 controllers, states made once, no allocation per poll (the browser's own `getGamepads()` array is the browser's); numbers in `controls.json › pad`.
- **AC 6:** `docs/controllers/delay-17-1.md`: 22 ms median / 45 ms 95th, alone and online, against the phone's 87 ms.
- **AC 7:** no protocol change (no shared net file touched).
- First press of a controller only takes over: a button that is already down when the browser first shows the controller does nothing (browsers reveal a controller on its first press).

- **Gate:** `npm run gate:fast` green (typecheck, lint, the unit project, build + cheat scan; load 5 on 4 cores); `tools/checks/gamepadDomLayout.test.ts` 7 / 7 in Chromium. `carCorner.test.ts`'s golden digest re-pinned (406767955 → 3507199046) only because `controls.pad` changes `balance.version` (checked: without it the old digest comes back). Two `objective.test.ts` cases timed out once while two gate runs overlapped on this box (49 s against the 30 s limit); they pass alone and in the clean gate run.

**Not verified:** a real controller (layout per browser and system, Bluetooth delay, real rumble, drift against the dead zones); Safari and Firefox; several real controllers at once; the ping chips' arrows and the LT / L2 prompt in a real browser (pings are online only: unit-tested, not screenshotted); how the "Controller disconnected" notice reads under the open menu. After the review: the Vibration row appearing when a controller is plugged in with Settings open (L5: no browser test), and the unfocused-page rule on real hardware (L6).

### Notes for the merge (files 17.2 and 17.3 will also touch)

- `apps/client/src/input/gamepads.ts`: the reader. 17.2 reads A / B / X / Y / d-pad with `take(i, PAD.a)` … (already latched for every button); 17.3 reads `reader.states[i]` per seat (a second `GamepadReader` is not needed: `router.pads` is public). `MAX_PADS` = 4.
- `apps/client/src/input/InputRouter.ts`: `source: "pad"`, `padIndex`, `pollPads`, `buildPad`, `padPing`, `takeMenu`. 17.2 adds its building / menu latches here or next to it; 17.3 needs one input per seat: `buildPad` is written for the followed controller only.
- `apps/client/src/input/selectSource.ts`: `"pad"` source and event.
- `apps/client/src/input/padPrompts.ts`: every button's name per family (17.2's prompts).
- `apps/client/src/scenes/GameScene.ts`: `update` (poll, `takeMenu`, `padLinkFrame`, `pingFrame`'s last argument, the hurt rumble), `create` (`setRumblePad`). The TV page (`watchingTv`) does not poll: 17.3 starts there.
- `apps/client/src/scenes/HudScene.ts` + `PingHud.ts`: `padSwap` / `padCons` / `padMenu` labels, `drawPadPrompts`; the sticks hide on `source !== "touch"`.
- `apps/client/src/scenes/hudModel.ts`: `padFamily`. `scenes/pingFrame.ts`: the `pad` argument.
- `apps/client/src/audio/haptics.ts`: `rumble`, `setRumblePad` (one controller: 17.3 needs one per seat).
- `packages/shared/src/config/balanceSchema.ts` + `balance/controls.json`: `controls.pad`.
- `apps/client/src/ui/SettingsPanel.tsx`: the Vibration row's rule.
- sprint-status: not touched by this branch (the main session sets it).
- **After the review (additions only, nothing renamed or removed):**
  - `GamepadReader.poll(list, neutral = false)` and `InputRouter.pollPads(list, focused = true)`: a second, optional argument (L6).
  - `PadState`: new fields `down` (this poll's presses), `moveTilt` (left stick's raw tilt) and internal `stale`.
  - `GamepadReader.clearAllPressed()`, `GamepadReader.keepNewPresses(i)`, `InputRouter.dropPadPresses()` (L2). **17.2: a press nobody takes stays latched** (A / B / X / Y / d-pad are taken by nobody in a fight), so call `router.dropPadPresses()` on every screen change (menu, shop, building bar opening or closing) before reading buttons there. When the router starts following another controller it keeps only that poll's presses.
  - `InputRouter.pingChipsOpen` (public field, set by the scene each frame before `build`) (M1).
  - `padLink.ts › padNotice` (a small store: the in-run menu's "Controller disconnected" line) (L1). `InRunMenu.tsx` and `settingsRows.ts` (the Vibration hint) are touched: 17.2 touches the menu too.
  - Behaviour 17.2 / 17.3 should know: a stick takes the input over only from the fire threshold (35 %), a button press as before (M2); `activity` follows that rule.

### File List

New:
- apps/client/src/input/gamepads.ts, gamepads.test.ts, fakeGamepad.ts (test helper)
- apps/client/src/input/padPrompts.ts, padPrompts.test.ts
- apps/client/src/input/padLink.ts, padLink.test.ts
- apps/client/src/input/InputRouter.pad.test.ts
- tools/checks/gamepadDomLayout.test.ts
- tools/perf/padDelay.ts
- docs/controllers/delay-17-1.md
- _bmad-output/implementation-artifacts/17-1-a-controller-in-a-fight.md

Changed:
- apps/client/src/input/InputRouter.ts, selectSource.ts
- apps/client/src/audio/haptics.ts, haptics.test.ts
- apps/client/src/scenes/GameScene.ts, HudScene.ts, PingHud.ts, hudModel.ts, pingFrame.ts, pingFrame.test.ts
- apps/client/src/ui/SettingsPanel.tsx
- packages/shared/src/config/balanceSchema.ts, balance/controls.json
- packages/shared/src/zombies/carCorner.test.ts (golden digest re-pinned)

## Open items for the designer

- **Ping chips with a controller (review L4):** the arrows ▲ ▶ ▼ ◀ pick chips 1–4 in list order, but the chips are not laid out up / right / down / left on screen, and the quality plate sits over chip 1's arrow. No change in this story; to decide with a look proposal (lay the chips out as a cross under a controller, or keep the row and move the arrows).

## Senior Developer Review (AI)

Review by a fresh agent on PR #115 at `ab60118e` (2026-12-29): changes needed — 1 high, 3 medium, lows. All fixed on `story-17-1`, each with its test.

| # | Finding | Fix | Test |
|---|---|---|---|
| H1 | LT / L2 pressed while the right stick is already tilted sent a ping at once; the chips never showed | `InputRouter.buildPad`: a direction is emitted only after the stick was under the fire threshold once since LT went down (`padPingArmed`) | `InputRouter.pad.test.ts` "review H1" (120 frames tilted: nothing; another way without centring: nothing; centre then push: once) |
| M1 | LT held blocked firing even where no chips can open (solo, downed, cooldown, menu) | the aim is locked only while the chips are open (`router.pingChipsOpen`, set by the scene from `hudModel.ping.open`), then until the stick is back under 35 % | "review M1"; "B5" case updated |
| M2 | A stick resting at the dead-zone edge stole the input from keyboard / mouse on every crossing | `gamepads.ts`: a stick counts as use from the fire threshold (35 %, `controls.json › pad.fireThreshold`) and stops counting only back under its dead zone (hysteresis); no new number | `gamepads.test.ts` "review M2" (600 frames ±0.004 at 0.15: 0 edges; at 0.35: 1 edge, both sticks); router "review M2" (0 take-overs at 0.15, 1 at 0.35 against the mouse) |
| M3 | A disconnect outside "playing" (the shop open) was swallowed for good | `padLink`: returns "none" without setting `lost` until a run is on screen | `padLink.test.ts` "review M3" ×2 |
| L1 | The notice was only a toast | `padNotice` store + an alert line in the in-run menu while the disconnect opened it and the controller is still gone | browser check (line present with role=alert after the unplug, absent after Start); store test |
| L2 | Untaken presses stayed latched for ever | `keepNewPresses` on a controller change, `clearAllPressed` / `dropPadPresses` for 17.2 | reader and router "review L2" |
| L3 | ±Infinity axes got through; `padUsable` did not check `axes` / `buttons` | `Number.isFinite`; `padUsable` requires both lists | "review L3" |
| L5 | The Vibration row did not appear when a controller was plugged in with Settings open; the hint spoke of the phone only | the panel re-renders on `gamepadconnected` / `gamepaddisconnected`; hint: "A short buzz when you place a building; a controller also rumbles when you are hurt" | not tested in a browser (the stub fires no such event): see Not verified |
| L6 | A page without the focus still read the controller | `poll(list, neutral)`: connected but untouched, held buttons let go, and back in focus a button still down presses nothing | reader and router "review L6". **Needs a check on real hardware** (browsers differ on what they report to an unfocused page) |
| L7 | — | one line in `docs/controllers/delay-17-1.md`: a tap shorter than one picture is lost (polling) | — |
| L8 | Two story-file nits | fixed above (Dev Notes, Testing) | — |
| L4 | Chip arrows vs places | no change; listed under "Open items for the designer" | — |

Checks after the fixes: `apps/client/src/input`, `pingFrame`, `ui` unit tests green; `tools/checks/gamepadDomLayout.test.ts` 7 / 7 in Chromium; gate:fast after the fixes: typecheck 0, test:fast 0 (8074 passed), release:check 0; lint failed once on an unused variable in a new test, fixed and re-run green (lint 0).

## Change Log

- 2026-12-29: Story 17.1 built (controller reader, router source, prompts, ping, disconnect, rumble, browser check, delay report).
- 2026-12-29: Review fixes (H1, M1–M3, L1–L3, L5–L8); L4 left as an open item for the designer.

## Main session close-out

PR #115 merged as eac2a189 on 2026-12-29 after the full review and one narrow re-review (clean). Re-review lows L-c (trigger hysteresis), L-d (schema refine for moveDeadZone), L-e (notice when the controller dies in an open menu) go to a small follow-up; L-a and L-b are accepted (judge in play).
- 2026-12-29: Follow-up after the re-review (branch `story-17-1-lows`): L-c a held trigger lets go only under `controls.json › pad.triggerRelease` 0.4 (`PadConfig.triggerRelease` is optional: absent = `triggerHold`; the carCorner golden digest is re-pinned 3507199046 → 4280750095 only because the new number changes `balance.version`); L-d the schema also refuses `moveDeadZone > fireThreshold` (and `triggerRelease > triggerHold`); L-e the menu's "Controller disconnected" line also shows when the controller dies under a menu that was already open (`padLostNote`); L-b one line in B4. gate:fast green (8154 passed); browser check 7 / 7.
