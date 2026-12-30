---
baseline_commit: ab60118e
---

# Story 17.2: Menus, shop and building with a controller

Status: done

## Story

As a player,
I want to do everything with the controller,
so that I never reach for the mouse.

## Acceptance Criteria

1. With a controller as my input on a computer (alone or online), on every screen — start screen, lobby (the host's choices too: difficulty, map, Random city code, Start), the shop and its cards, the Build panel, the vote, Results, Settings, Account, Report a problem, the in-run menu, the unlock / training / survivor editor screens — the d-pad or the left stick moves a visible focus, A / ✕ confirms and B / ○ goes back.
2. It is ONE focus system (no per-screen code): spatial navigation over the focusable controls, a ring readable on the dark menus, hold-to-repeat (first repeat 400 ms, then every 120 ms; numbers in `controls.json`), the focus kept when a screen is redrawn and given back when a panel closes. Sliders and switches work with ◀ ▶.
3. Text fields (name, room code, city code, account forms, the report note) take the focus from the controller and are typed on the keyboard (no on-screen keyboard).
4. Building uses Story 5.23's no-pointer path: the building is carried in front of my survivor; A places, B puts away, X / □ rotates, or picks up a building with empty hands, Y / △ undoes, d-pad ◀ ▶ previous / next build tile, d-pad ▲ opens my shop. In the build phase the fight buttons of 17.1 do not fire by accident (see "How the two button sets switch").
5. Every button hint a screen shows follows the controller's family (17.1's `padPrompts`) while the controller is the input.
6. 17.1's B10 ends: the in-run menu and the "Controller disconnected" notice are fully usable by controller.
7. The focus system can run up to four focuses at once, each driven by its own controller inside its own panel (Story 17.4). The TV part is not built.
8. Every action is reachable; a test walks each screen by controller only (a real browser, at 1280 × 720 and 1920 × 1080), and building by controller is tested end to end.
9. No protocol change. `input/gamepads.ts` and `InputRouter.ts` are not changed.

## Builder's choices (B-codes; the designer was not asked, the recommendation is taken)

| Code | Choice taken | Why |
| --- | --- | --- |
| B1 | The ring: a 3 px yellow line (`#ffd84a`) outside the control, a dark gap inside it and a soft glow; the same yellow ring on HUD buttons. **A new look the designer has not picked**: one CSS rule and three HUD constants to change | Readable on the dark menus and the light buttons; not red (red = danger) |
| B2 | The first press of a controller only takes over: the ring appears, nothing is pressed or moved | As in a fight (17.1): the player must see where the focus is before A acts |
| B3 | The mouse (a move over 4 px, a button, the wheel), a touch or a key hands the menus back: the ring and the prompt strip hide, the focus stays where it was. Typing in a text field does not hand back | 17.1-B4's rule; fields are typed on the keyboard as part of the controller's flow |
| B4 | B / ○ presses the screen's own Back / Cancel / Close (`data-pad-back`). Lobby: B closes the districts sheet, **never leaves the room** (Leave is a button). Start screen, Results, the recovery-code card: B does nothing. Shop and screens with no marked button: B is Esc | An accidental B must not drop a player out of a room or past a code they must save |
| B5 | Slider: ◀ ▶ change it by its own step (5). Switch: ▶ on, ◀ off, A flips. A 2–3 choice row: ◀ ▶ move between the choices, A picks | AC 2 |
| B6 | A text field gets the keyboard's focus as soon as the ring lands on it; the d-pad and the stick move on to the next control; A does nothing more there. The prompt strip says "Type on the keyboard" | AC 3 |
| B7 | The survivor editor's free colour picker (the browser's own colour window) is skipped by the controller; the colour swatches are buttons and reachable | No controller can drive the system colour window |
| B8 | Hands empty in a build phase: **A is Ready** (the epic's map), but not in the 300 ms after the hand emptied (`barQuietMs`) | The last A of a chain of placements must not also press Ready |
| B9 | **d-pad ▼ selects the nearest building** within 3 m (any owner: a teammate's can be repaired): the action bar opens with the ring on it; ◀ ▶ move the ring, A presses, B closes, ▼ again goes to the next building in reach, X is Move | The epic's map has no button for Repair / Upgrade / Sell; ▼ was free |
| B10 | X / □ with empty hands picks up **my nearest building within 3 m**, carried at once (a pick-up by tap stays pinned where it stands) | No pointer can drag a pinned building |
| B11 | d-pad ◀ ▶ with empty hands puts the ring on the build tiles (the Build panel opens when there is one); the d-pad moves the ring, A takes the tile, B closes. With a building in my hands ◀ ▶ swap it for the previous / next tile I can take (cap and money as the bar judges; tiles I can't take are skipped) | The panel shows prices and "too dear" before a pick; in the hand the swap is instant |
| B12 | d-pad ▲ with a building in my hands (or a building selected) puts it away / closes the bar and opens the shop when the build bar is back (within 3 s) | "▲ opens my shop" from every build state |
| B13 | Start / Options is not a menu button: in a run it opens and closes the in-run menu (17.1), elsewhere it does nothing | One meaning |
| B14 | The left stick is a four-way switch in menus: on from 50 % of its tilt, off under 35 % (balance) | No flicker on a diagonal |
| B15 | The prompt strip (bottom left, small): "A Select · B Back" in the family's names; on a slider "◀ ▶ Change"; on a field "Type on the keyboard". On the HUD each build button shows its controller button (A on Place and Ready, B on ✕, X on ⟳ and Move, Y on ↶, ◀ ▶ on Build, ▲ on the Shop chip). The shop's two hint lines say "press ▼" instead of "tap" | AC 5 |
| B16 | Not started on the TV page (`/tv`): 17.3 / 17.4 own it | Scope |
| B17 | The dev-only panels (⚙ cheats, tuning) and the new-zombie card (it closes by itself) are not controller-driven | Not player screens / no action lost |

### How the two button sets switch (AC 4)

The fight set (17.1) is the two sticks, RB / R1, LB / L1, LT / L2 and Start. The build set is A, B, X, Y and the d-pad. They share no button, so nothing is switched by hand:

- The build set acts only in a build phase while placing is possible (my survivor standing, no menu, shop or dialog up). In a wave those eight buttons do nothing. Behind a menu they are dropped: they are taken every frame, so a press never acts later (an A that closed a menu cannot place a building; the menu driver also keeps them dropped for 150 ms after the last dialog closed).
- The fight set works in a build phase as it does on touch. While a building is in my hands the right stick neither aims nor fires (Story 5.15's `holdBuildingInput`, unchanged); the left stick always walks (it carries the building).
- While a menu, the shop or the vote is up the left stick and the d-pad move the focus; my survivor already stands still there (Story 2.11 / 3.3 / 6.11 rules, unchanged).

## Tasks / Subtasks

- [x] T1 Balance: `controls.json › pad.menu` (`repeatFirstMs` 400, `repeatMs` 120, `stickThreshold` 0.5, `stickRelease` 0.35) and `pad.build` (`reachM` 3, `shopWaitMs` 3000), schema defaults (AC 2)
- [x] T2 `input/focusNav.ts` (pure): `nextFocus` (spatial navigation), `nearestFocus`, `NavRepeat`, `padNavDir` (AC 1, 2)
- [x] T3 `input/focusScope.ts`: `FocusScope<T>` over a `FocusHost<T>` — layer follow, kept on redraw, memory per layer, `padIndex` (AC 2, 7)
- [x] T4 `ui/domFocus.ts`: the DOM host (top dialog, focusables, ring attribute, activate / adjust / back) (AC 1–3)
- [x] T5 `ui/padMenu.ts`: the menu driver (its own `GamepadReader`, take-over, hand-back, `captured`), `ui/PadHints.tsx`, CSS, `main.ts` (AC 1, 5)
- [x] T6 Screens: `data-pad-back` on Back / Cancel / Close, the shop's default card and hints, the dawn's skip, the graphics banner (AC 1, 6)
- [x] T7 `scenes/padBuild.ts` (pure: `routePadBuild`, `nearBuilding`, `cycleTile`), `scenes/hudPadFocus.ts` (the HUD host), GameScene `padBuild` / `padCycle`, HudScene ring + build prompts, `HudButtons.press` (AC 4, 5)
- [x] T8 Unit tests: navigation geometry, repeat timing, scopes, restore, the build routing, the HUD host
- [x] T9 Browser tests: every screen by controller only at both sizes; building end to end
- [x] T10 gate:fast, PR, CI (results in the hand-back message)

## Dev Notes

### Today's code (read before changing)

- **Every overlay screen is a Preact `role="dialog"` / `"alertdialog"` element under `#ui`** (`ui/App.tsx`): Start, Lobby (+ its remove confirm, nested), Progress hub, Account, Survivor editor, Settings (+ delete / report cards), EvacVote, Results (+ report card; Results is `inert` under it), Shop, InRunMenu (every page), ConnectionOverlay's panel, ServerNotice, GfxNotice (reset). That is why one DOM host needs no per-screen code. Not dialogs: the dawn (`role="presentation"`, now `data-pad-layer`), the graphics banner (`role="status"`, now `data-pad-float`).
- Controls are real `<button>`s, `<input>`s (text, password, range, color), a `<textarea>`, `role="switch"` buttons (`SettingsPanel`), `role="tab"` buttons, and my lobby card (`role="button" tabindex=0`). EvacVote's buttons answer `pointerdown`, not `click`: the host sends both.
- Preact rewrites a control's `class` on redraw: the ring is an **attribute** (`data-pad-ring`), never a class.
- `input/gamepads.ts › GamepadReader`: per-controller latches (`take(i, PAD.a)`), `clearPressed`, `activeIndex`. Each reader has its own latches: the menu driver has its own reader, the Game scene's `InputRouter.pads` keeps the fight and build latches. **Not changed.**
- `GameScene.update` (~2700–2760): `router.pollPads` → `router.build` → `takeMenu` (Start: the Esc path) → `padLinkFrame` → `updateShop` → `standsStill` → `pingFrame` → `buildKeys` → **`padBuild` (new)** → `runPendingFrame` …
- The HUD's build controls are Phaser, driven by press flags on `HudModel` (`confirmPressed`, `cancelPressed`, `rotatePressed`, `undoPressed`, `readyPressed`, `shopPressed`, `movePressed`, `repairClosePressed`, `buildPick`) set by `HudButtons` handlers; the GameScene consumes them. The controller sets the same flags, or presses a HUD button through `HudButtons.press(id)`.
- `stepBuildBar` takes a pick only if the bar was on screen last frame and not in the quiet window; `updateShop` opens the shop only with the bar on screen: hence B12's short wait.
- `GameScene.pickUp(host, id)` pins the building where it stands; `Placement.unpin(true)` carries it.
- 5.23's carry: with a source that is not the mouse the ghost is carried in front of the survivor (walk direction): the controller gets this path as it is.

### Design

- **One system, two hosts.** `FocusScope<T>` knows nothing of the DOM or Phaser. `DomFocusHost` (menus) and `HudPadFocus` (the Build tiles, the action bar) implement `FocusHost<T>`. Both use `nextFocus` and the same memory / restore rules.
- **Layers.** The DOM layer is the last shown dialog in document order inside the host's container (a nested or later card wins; `inert` subtrees are skipped). Its name is test id + label text, so a menu and its confirm step are two layers and each remembers its place; when a panel closes the layer under it gets its focus back.
- **Kept on redraw.** The focused control is found again by key (test id, id, or tag + label); when it is gone the layer's default (`data-pad-default`, `autofocus`) or the control nearest to where it was.
- **Story 17.4.** A scope has no global state: `new FocusScope(new DomFocusHost(() => seatPanelEl, { domFocus: false }), padIndex)` per seat, stepped with `frameScope(scope, reader, padIndex, …)` (exported from `ui/padMenu.ts`). The ring is an attribute on the seat's own control, so four rings can show at once; `domFocus: false` because four players cannot share the page's one keyboard focus. The HUD host takes any `HudButtons`.
- **No allocation per frame in a run:** `routePadBuild`, `takePadBuild`, `HudPadFocus.frame` and the scope's `sync` reuse their objects; the DOM host looks for the dialog on top every frame a controller is known (one `querySelectorAll` over `#ui`, whose result list is the browser's own), and collects the layer's controls only when the focus moves or its control is gone. With no controller plugged in the browser's list is read every 30th frame.
- NR-1: nothing saved. NR-2: `navigator.getGamepads` is guarded (`browserGamepads`); no Gamepad API = nothing happens. NR-3: no protocol change.
- §5: no new texture (the HUD ring is a `Graphics`, the prompts are Phaser texts); no gameplay number inline (`controls.pad.menu`, `controls.pad.build`); menu timers are wall-clock ms (menus are not the simulation).

### Testing

- Unit (`unit` project): `focusNav.test.ts`, `focusScope.test.ts`, `padBuild.test.ts`, `hudPadFocus.test.ts`, `padHints.test.ts`.
- Browser (`slow`, DOM checks): `tools/checks/padMenusDomLayout.test.ts` (every screen by controller only, 1280 × 720 and 1920 × 1080) and `tools/checks/padBuildDomLayout.test.ts` (place, rotate, pick up, undo, change tile, open the shop, buy a card), Chromium with a stubbed `navigator.getGamepads` as in 17.1's check.

### References

- `_bmad-output/planning-artifacts/epics.md` › Epic 17 (button map, Story 17.2)
- `_bmad-output/implementation-artifacts/17-1-a-controller-in-a-fight.md` (B-codes, Notes for the merge)
- `_bmad-output/implementation-artifacts/5-23-placement-feel-and-owner-marks.md` (BX-11, D12–D16)
- `AGENTS.md` §2, §5, §6, §7

## Dev Agent Record

### Agent Model Used

Claude (Claude Code cloud session)

### Debug Log References

- The ring was first a CSS class: it vanished when a screen redrew the control (Preact rewrites `class`). It is the attribute `data-pad-ring` now.
- `NavRepeat` after one long frame fired a burst of repeats: it now restarts its clock from that frame.
- A screen that opens puts the keyboard in its first field by itself; the ring could be on another field (the place remembered from the last visit). The ring now follows the field that has the keyboard (`DomFocusHost.typingIn`). Found by the every-screen walk at its second size.
- The press that makes the controller my input in a build phase could also have been Ready: `GameScene.padBuild` now ignores the buttons of that first frame, and tells the menu driver (`PadMenu.adopt`) so the shop opened with ▲ has the ring at once.
- CI (first run of PR #116): `padBuildDomLayout.test.ts` timed out. CI's Chromium draws about 4 frames a second (2.6 while a building is carried, with the keyboard too): the five long cases were split into nine short ones, a press is one round trip of 4 frames, and `PAD_TEST_SLOW=300` (every frame waits 300 ms) reproduces CI's pace locally (9 pass in 91 s). `pad.build.shopWaitMs` 1000 → 3000 so ▲ with full hands still opens the shop at that frame rate.
- Merge of master (17.1 with its review fixes, 17.5a): 17.1's review L2 (a press nobody takes stays latched). Here nothing stays latched: `GameScene.padBuild` takes the eight build buttons every frame whatever the phase, and the menu driver has its own reader, cleared on every frame without a dialog. Tested in the browser: A, B, ▼ pressed in a wave, then Start: the menu is open with the ring on Resume; A on Resume is not Ready.
- The layers' memory was "every layer remembers its place": a confirm step opened a second time started on the button the ring was last on (Delete, not Cancel). It is a trail now: only the layers UNDER the one on top keep their place; a closed layer starts fresh, and with no dialog left everything is forgotten (the HUD's build tiles keep theirs). Found by the browser tests after the merge.
- 17.5a's phone screens reachable on a computer (TV code entry, My TVs) got `data-pad-back` and are in the walk (29 screens × 2 sizes).
- With one or two buildings there is no Build button (BU-3): the ◀ ▶ prompt then shows over the first tile.

### Completion Notes List

- ONE focus system: `input/focusNav.ts` (pure geometry, repeat, stick) + `input/focusScope.ts` (`FocusScope<T>` over a `FocusHost<T>`). Two hosts: `ui/domFocus.ts` (every dialog of the overlay; no per-screen code, only `data-pad-*` marks) and `scenes/hudPadFocus.ts` (the HUD's build tiles and action bar).
- Menus: `ui/padMenu.ts` reads the controllers with its own `GamepadReader` (the fight's router keeps its own latches), one animation-frame loop, started in `main.ts` except on `/tv`.
- Building: `scenes/padBuild.ts › routePadBuild` (pure, table-tested) sets the same `HudModel` press flags the mouse, touch and keys set; nothing new in the simulation, no net message, no protocol change.
- Tests: 5 unit files (focusNav 16, focusScope, padBuild, hudPadFocus, padHints: 47 tests); `tools/checks/padMenusDomLayout.test.ts` (29 screens × 2 sizes + 5 step tests = 63) and `tools/checks/padBuildDomLayout.test.ts` (14: the page load and the run start are four short cases, not `beforeAll` work, to stay under CI's 30 s outside tests) in Chromium; 17.1's `gamepadDomLayout.test.ts` still green (7).
- `carCorner.test.ts` golden digest re-pinned (now 1362768179 on master d1ef7158 with the review's two numbers): only `balance.version` changed (checked: without the two new keys the old digest comes back).

**Not verified**

- A real controller (Xbox, DualSense, Switch): everything ran on a stubbed `navigator.getGamepads` in headless Chromium. Safari and Firefox not run.
- The ring's look (B1) is a builder's choice, not a designer pick.
- Online: the lobby, the account forms, the vote and the in-run menu were walked with the page's stores faked (every control reached, A and B checked); no real server answered. Building by controller ran in a Practice solo run only.
- The walk asks the focus system's own list for "every control": a control that the list's rule misses (not a button, link, input, `role=button`, `tabindex`) would not be noticed.
- The every-screen walk drives one poll per button change; the 60 Hz loop with real repeat timing is covered by unit tests and by the build test only.
- Screens not walked: the TV link question after a scan (it needs the server's ticket; its No / Close buttons are marked as B), the TV page (17.3 / 17.4), the admin panel, the dev panels, the connection overlay and the server notice (no buttons, or dev only), the new-zombie card (B17), the install hint.
- Up to four focus scopes at once (17.4) is unit-tested on `FocusScope` only; no page uses it yet.

### Notes for the merge (files 17.3 / 17.4 also touch)

- `input/gamepads.ts` and `input/InputRouter.ts`: **not changed**.
- No net message, no server file, no `NET_PROTOCOL_VERSION` change; nothing under the TV page, `TvScreen`, `NetSimHost`, `RunRoom`.
- `scenes/GameScene.ts`: one call `this.padBuild(host, router, menuOpen || shopOpen)` after `this.buildKeys(...)` in `update`, new private fields and methods `padBuild` / `padCycle` next to `buildKeys`, two imports. 17.3 may touch `update`: keep both.
- `scenes/HudScene.ts`: `drawPadBuild()` called after `drawPadPrompts()`, fields created in `create` next to 17.1's `shownPadFamily`, constants `PAD_RING_*`, `PAD_PANEL_IDS`.
- `scenes/hudModel.ts`: `padGroup`, `padNav`, `padPress`. `input/HudButtons.ts`: `press(id)`. `input/padPrompts.ts`: `BUILD_PROMPTS`, `buildPrompt`, `MENU_BUTTONS` (appended).
- `packages/shared/src/config/balanceSchema.ts` + `balance/controls.json`: `pad.menu`, `pad.build` (both `.prefault({})`). `carCorner.test.ts`: the golden digest: **whoever merges second re-pins it** (17.3 if it adds balance keys).
- `main.ts`: `if (!tvPage) padMenu().start();`. `ui/App.tsx`: `<PadHints />`. `ui/overlay.css`: rules appended at the end.
- `data-pad-back` / `data-pad-default` / `data-pad-focus` / `data-pad-layer` / `data-pad-float` attributes on: AccountScreen, ProgressScreen, SurvivorEditor, SettingsScreen, ReportScreen, InRunMenu, LobbyScreen, ShopScreen, ResultsScreen, GfxNotice, TvLinkScreen (17.5a's file: five `data-pad-back` attributes). A new screen needs none to work (B then sends Esc); a Back button should get `data-pad-back`.
- For 17.4: one `FocusScope` + `new DomFocusHost(() => seatPanel, { domFocus: false })` per seat, `scope.padIndex` = the seat's controller, stepped with `ui/padMenu.ts › frameScope(scope, reader, index, repeat, dirState, nowMs, cfg, input)`; the ring CSS works on any element (`[data-pad-ring]`). `tools/checks/padStub.ts` is the gamepad stub for browser checks.

### File List

New: `docs/art/17-2/` (four ring stills); `apps/client/src/input/focusNav.ts`, `focusNav.test.ts`, `focusScope.ts`, `focusScope.test.ts`; `apps/client/src/ui/domFocus.ts`, `padMenu.ts`, `PadHints.tsx`, `padHints.test.ts`; `apps/client/src/scenes/padBuild.ts`, `padBuild.test.ts`, `hudPadFocus.ts`, `hudPadFocus.test.ts`; `tools/checks/padMenusDomLayout.test.ts`, `padBuildDomLayout.test.ts`, `padStub.ts`.

Changed: `packages/shared/src/config/balanceSchema.ts`, `packages/shared/src/config/balance/controls.json`, `packages/shared/src/zombies/carCorner.test.ts`, `tools/checks/progressionWiring.test.ts` (one count: a third `buildBarItems(…, localUnlocks(host))` use); `apps/client/src/main.ts`; `apps/client/src/input/HudButtons.ts`, `padPrompts.ts`; `apps/client/src/scenes/GameScene.ts`, `HudScene.ts`, `hudModel.ts`; `apps/client/src/ui/App.tsx`, `overlay.css`, `shopStore.ts`, `AccountScreen.tsx`, `GfxNotice.tsx`, `InRunMenu.tsx`, `LobbyScreen.tsx`, `ProgressScreen.tsx`, `ReportScreen.tsx`, `ResultsScreen.tsx`, `SettingsScreen.tsx`, `ShopScreen.tsx`, `SurvivorEditor.tsx`, `TvLinkScreen.tsx`.

## Senior Developer Review (AI)

Review of PR #116 at `3dc8e94` (a fresh reviewer session, 2026-12-29): changes requested, 0 high, 4 medium, 7 low. Reachability was clean (30 screens × 3 sizes, nothing unreachable). Every finding below is fixed on `story-17-2` with its test.

| # | Finding | Fix | Test |
|---|---|---|---|
| M1 | A = Ready fired right after a placing chain (only 5.18's 300 ms): with a small wallet the hand empties and the next A started the wave. | New `controls.json › pad.build.readyQuietMs` (1200). A is Ready only that long after the hand last held something, the last build press (also an A that did nothing, so mashing A never becomes Ready) or the moment placing became possible. The A prompt over Ready shows only when A would be Ready (`HudModel.padReadyOk`). | `padBuild.test.ts` (readyQuiet); browser: `padBuildDomLayout` "review M1" (B, then twenty A presses two frames apart: no wave). |
| M2 | The action bar remembered Sell: after a Sell, ▼ on another building opened on Sell and A sold it. | The action bar keeps no place (`HudPadFocus.frame(..., forget, subject)`, `FocusScope.forget(layer)` / `restart()`): it always opens on its first action, also when ▼ goes to the next building with the bar still open (`HudModel.padActionId`). The tiles keep their place. | `hudPadFocus.test.ts` "review M2"; browser: `padBuildDomLayout` "review M2". |
| M3 | A dialog that opened took a held stick and A at once (walking + the in-run menu: the ring ran to Leave; an A two frames after the vote appeared cast a vote). | `PadMenu.poll`: on every layer change a held direction moves nothing until it is let go; a dialog this controller did not open itself (no A / B in a menu, Start or ▲ in the run in the last 600 ms) takes no A / B for `pad.menu.openGuardMs` (400). | browser: `padMenusDomLayout` "review M3" (vote and in-run menu, the case's own clock; fails without the fix). |
| M4 | A mouse nudge blurred the text field being typed in. | `DomFocusHost.mark`: a ring that is only hidden leaves the keyboard where it is. | browser: `padMenusDomLayout` "review M4 + L1" (fails without the fix). |
| L1 | B dropped typed text. | B does nothing while a text field of the layer holds text typed since the layer opened or since A last pressed one of its buttons (leave with the screen's own Back button, or clear the field). | same browser case. |
| L2 | With the district sheet open the ring walked onto lobby controls under it. | The sheet is a layer (`data-pad-layer`); B closes it through the line that opened it (`[data-pad-back][aria-expanded="true"]` in the screen around a sheet). | browser: `padMenusDomLayout` "review L2" (24 steps, none outside the sheet); the sheet's kit now counts its own 3 controls. |
| L3 | `captured` could be stale while no controller was known to the menu driver (it then looks only every 30th frame). | `captured` looks again when asked in a frame without a poll. | covered by the build browser cases (menu / shop open: nothing built). Not separately reproduced. |
| L4 | A stick between 35 % and 50 % kept its old direction when pointed the opposite way. | `padNavDir`: more than 90° away from the kept direction lets it go (none under 50 %, the new direction from 50 %). | `focusNav.test.ts` "review L4". |
| L5 | A string made per frame in `HudScene.drawPadBuild`. | The font size is kept as a number and set only when it changes. | — (read). |
| L6 | Two false sentences (story file: "queries the page only when the focus moves"; carCorner comment: "without them"). | Both corrected; the digest claim was re-checked with the two blocks removed from the file and from the schema (4280750095 came back). | `carCorner.test.ts`. |
| L7 | No change asked. | — | — |

Found by CI while fixing (not a review finding): 17.1's `gamepadDomLayout.test.ts` went red on this branch twice, on two different cases (`['R1', null]` MENU prompt; `[80, 80]` rumbles). Cause, reproduced and not flaky: that test presses ✕ on a SECOND controller in the build phase; the press made that controller my input and, the same frame, was read as A = Ready, so the wave started early (zombies then hit the survivor, the ping chips or a death hid the prompt). Fix: a press that changes which controller is my input only takes over (`GameScene.padBuild`: `padWasIndex`). Test: `padBuildDomLayout` "another controller's first press only takes over" (fails without the fix: `phase: 'wave'`).

Also asked: four stills of the focus ring (B1, not a designer pick yet) under `docs/art/17-2/`: `ring-1-start-screen.png`, `ring-2-settings-menu.png`, `ring-3-build-tiles.jpg`, `ring-4-action-bar.jpg` (real Chromium, 1280×720 at 2×, stubbed controller).

Side effects of the fixes to know: Ready by A needs 1.2 s without a build press (its prompt tells when); a dialog the game opens ignores A / B for 0.4 s; the golden digest is re-pinned again (1362768179) for the two new numbers. The walk test gives itself a clock half a second per poll, so the guard never hides a press there; the M3 case drives real gaps.

### Narrow re-review, round 1 (2026-12-30)

The fixes held (no high, no medium). Three new lows, leftovers of M3 / L1, fixed with their tests:

| # | Finding | Fix | Test |
|---|---|---|---|
| L8 | The open guard was a fixed 400 ms: A every 220 ms got through 646 ms after the vote appeared. | A dropped A / B starts the guard again (400 ms without a press), as M1 does for Ready. | browser: "review M3" (A every 220 ms for 2.7 s: no vote; then one A after 400 ms of quiet: cast). |
| L9 | The own-open window also covered a dialog the controller did not open (A on Resume, the vote 200 ms later; ▲ in a wave). | The controller's own act answers for ONE change of the dialog on top (the menu it closes or the panel it opens), then is forgotten. ▲ counts only when it opens my shop (`PadMenu.ownOpen()`, called by `GameScene.padBuild`); Start is still read by the menu driver. | browser: "review M3" (A on Resume, vote 200 ms later, A 100 ms after: no vote); the build cases (▲ → shop → A at once still selects a card). |
| L10 | The strip still said "B Back" while typed text held B back. | `PadMenuState.backHeld`; the strip drops its B entry. Layers without a text field are not searched. | `padHints.test.ts`; browser: "review M4 + L1" (no "Back" while typed, back after). |

The district sheet's way out with typed text: the line that opened the sheet is now part of the sheet's layer (the ring reaches it, A closes the sheet); B closes it while nothing is typed. Browser: "review L2". Not checked in a real room (no server here); the fake room's sheet was walked, its city code field was not typed in.

Known rest of L9: an A that changes no dialog (a switch) followed within 600 ms by a vote leaves that vote unguarded once.

## Change Log

- 2026-12-29: Story written from the code and built (branch `story-17-2` on `story-17-1`): the focus system, the menus' driver, building by controller, tests. Status → review.
- 2026-12-29: CI fix (the build check split for CI's frame rate, `shopWaitMs` 3000); master merged (17.1 + review fixes, 17.5a); the layers' memory became a trail; 17.5a's screens added to the walk.
- 2026-12-29: review fixes (M1–M4, L1–L6): Ready wait and prompt, action bar opens on its first action, dialogs take no held direction and (when not opened by the controller) no A / B for 0.4 s, typing survives a mouse nudge, B keeps typed text, the district sheet is a layer, stale `captured`, stick reversal, per-frame string, two false sentences; four ring stills in `docs/art/17-2/`. Master merged twice (17.1, 17.5a, 17.1 follow-up); build browser check's load moved out of `beforeAll`.
- 2026-12-30: re-review round 1 (L8–L10): the guard restarts on a dropped press, an own act covers one dialog change, the strip drops B while it is held back; a sheet's opener is in its layer. Master merged (PR #119).

## Main session close-out (2026-12-30)

- Full review at 3dc8e94: 0 high, 4 medium, 7 low; every screen reachable by controller (30 screens x 3 sizes). Fixes 9cd018c + ffd2c6d.
- Narrow re-review round 1 (e35f3b9..ffd2c6d): fixes hold, 3 new lows (L8, L9, L10). Fix ea6a60c.
- Narrow re-review round 2 (ea6a60c): clean. Leftover lows L11, L12 logged in deferred-work.md.
- CI green on ea6a60c; merged as a1452fa3 (PR #116).
- Open for the designer: the focus ring look (B1, 3 px yellow) was not picked; stills in `docs/art/17-2/`.
- Not verified: a real controller, Safari / Firefox, the city code field typed in a real room.
