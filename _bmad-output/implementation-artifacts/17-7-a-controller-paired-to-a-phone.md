---
baseline_commit: d734cde
---

# Story 17.7: A controller paired to a phone

Status: done

## Story

As a phone player,
I want to use a Bluetooth controller,
so that my thumbs don't hide the screen.

## Acceptance Criteria

1. On a phone or tablet (touch device: Android Chrome, iPhone Safari, later the Capacitor app) with a controller paired: a button press makes the controller my input. The touch sticks hide and the prompts follow the controller's family, in the fight and in the menus, exactly as on a computer (17.1, 17.2).
2. A touch on the **play area** hands control back to touch: the sticks return under the thumbs, the controller's prompts and the ring hide. A press on the controller takes over again.
3. A tap on a **menu** does not hand control back: the tapped button acts, the ring and the prompt strip stay, the controller goes on.
4. A text field takes the focus from the controller (17.2-B6). Where the phone's keyboard does not open by itself, the field shows "tap to type" and the strip says so; a tap on the field opens the keyboard and the controller is still my input afterwards.
5. Phone layouts: on the phone sizes of the existing checks (iPhone 13 and Pixel 7, landscape, with their safe areas) the prompt strip sits inside the safe area (never under a notch or the home bar), never covers the control the ring is on and never takes a touch; the controller's HUD labels stay on screen; the portrait "rotate your phone" screen stops the controller as it stops touch; the install prompt on Results is reachable.
6. Everything else is as in 17.1 and 17.2: the button map, the fire rule, the disconnect rule, building, every menu.
7. Rumble follows the Vibration setting, with a no-op fallback (NR-2); see B4 for where the buzz goes on a phone.
8. No server change, no protocol change, no new saved data. Numbers in `controls.json`.
9. What could not be checked without a real phone and controller is listed for the designer's phone test (below, and `docs/controllers/phone-test-17-7.html` with OK / problem buttons and "Copy answer").

## Builder's choices (B-codes; the designer was not asked, the simplest option that fits the picks is taken)

| Code | Choice taken | Why |
| --- | --- | --- |
| B1 | **Play area** = the game's picture with no menu over it, its HUD buttons included (☰, swap, Ready, the build tiles). A touch there acts as it always did and hands control back to touch | Today's rule (17.1-B4), no new code; a finger on the game's own buttons is the touch controls being used |
| B2 | **Menu** = every screen of the overlay (start, lobby, shop, vote, Results, Settings, the in-run menu, notices…). A touch there presses what it touches and changes nothing else: ring and strip stay where they are. The same on any touch screen (a laptop's too). The mouse, the wheel and the keyboard still hand the menus back (17.2-B3) | The epic's line; one rule for every touch screen is simpler than asking "is this a phone" |
| B3 | "Tap to type": on a touch device (the browser says the main pointer is a finger), while the ring is on a text field and the phone's keyboard is not seen open, the field carries a small yellow "TAP TO TYPE" tag and the strip reads "Tap the field to type". The tag goes when the field is tapped or the keyboard is seen (the visible page got at least 100 px shorter, `controls.json › pad.touch.keyboardPx`), and comes back when the keyboard closes. The field still gets the focus as on a computer, so a phone that does open its keyboard from a controller press (to be seen on Android) just opens it | AC 4; no browser tells a page whether its keyboard will open |
| B4 | Rumble on a phone: while the controller is my input the buzz goes to the controller only; the phone itself vibrates only when the controller could not be asked (no motor the browser can drive) | The phone sits in a clip or on a table; a buzz belongs in the hands |
| B5 | While the "rotate your phone" screen is up the controller does nothing, in menus and in a run (it reads as untouched, like a page that lost focus) | Touch is blocked there too; nobody should press buttons they cannot see |
| B6 | The prompt strip stays bottom left inside the safe area; when it would cover a control of the screen (the ringed one or any other, or the start screen's TV address line) it moves to the first corner that covers none: top right, then top left, then bottom right (all inside the safe area; review M1, re-review M1b). Where every corner has a control (the lobby on a narrow phone) it takes the first corner that leaves the ringed control free | Phone screens are 340–410 px high: a fixed place always covers something |
| B7 | The HUD's buttons are not hidden with a controller: they are the same buttons as on a computer and carry the controller's button names since 17.1 / 17.2 (RB on swap, A on Ready…). Only the two sticks are touch-only, and they already hide | The epic's "touch sticks hide"; hiding Ready or the build tiles would hide their prompts |
| B8 | Nothing is saved and no setting is added: the input is whatever was used last, as on a computer | NR-1 |

## What already works on a touch device (checked in Chromium, iPhone 13 landscape emulation with touch, stubbed controller, before any change)

- A press makes the controller my input: sticks hidden (`HudScene` draws them only for `source === "touch"`), RB / MENU / ▲ / ◀ ▶ labels on the HUD, inside the screen at 750 × 342.
- A touch on the play area: `InputRouter.pointerDown(wasTouch)` → `selectSource("touchDown")` → touch; the menu driver's window listener hands the menus back too.
- Start opens the in-run menu with the ring on Resume; every menu is walked as on a computer.

## The gap (what this story builds)

1. `ui/padMenu.ts › start()`: `onDown` / `onMove` hand the menus back on ANY touch. A tap in the in-run menu left the menus on touch and the run on the controller (ring gone, HUD labels still there). → B2.
2. No "tap to type" (the strip said "Type on the keyboard"). → B3.
3. `audio/haptics.ts › vibrate` buzzes the phone and the controller. → B4.
4. The rotate screen is CSS only: a controller acted on the screens under it. → B5.
5. The strip covered whatever is bottom left at 342 px high. → B6.

## Tasks / Subtasks

- [x] T1 Balance: `controls.json › pad.touch.keyboardPx` (100) + schema (`.prefault({})`); re-pin the carCorner golden digest (AC 8)
- [x] T2 `ui/padMenu.ts`: a touch inside the overlay root does not hand back; a touch elsewhere does (B1, B2) (AC 2, 3)
- [x] T3 `ui/padMenu.ts` + `ui/phoneKeyboard.ts`: "tap to type" state (`tapToType`), the tag attribute `data-pad-tap` on the field, the strip's words (B3) (AC 4)
- [x] T4 `audio/haptics.ts`: the controller's rumble first, the phone only when it could not be asked (B4) (AC 7)
- [x] T5 Rotate screen: `padMenu().blocked`; the menu driver and `GameScene`'s `pollPads` read the controllers as untouched (B5) (AC 5)
- [x] T6 Strip: `hintsTop` in the menu state, CSS `.pad-hints--top` (B6) (AC 5)
- [x] T7 Unit tests: `padMenu.touch.test.ts`, `phoneKeyboard.test.ts`, `padHints.test.ts`, `haptics.test.ts`
- [x] T8 Browser check `tools/checks/padPhoneDomLayout.test.ts` (Chromium, iPhone 13 and Pixel 7 landscape with touch and forced safe areas, stubbed `navigator.getGamepads`)
- [x] T9 `docs/controllers/phone-test-17-7.html` and the list below (AC 9)

## Dev Notes

### Today's code (read before changing)

- `input/InputRouter.ts`: `pointerDown(…, wasTouch, …)` applies `"touchDown"` for every touch the HUD scene feeds it (also one that lands on a HUD button). **Not changed.** `pollPads(list, focused)`: `focused === false` reads every controller as untouched (17.1 review L6).
- `ui/padMenu.ts › PadMenu`: its own `GamepadReader`; `start(win)` adds capture listeners on the window: `pointermove`, `pointerdown`, `wheel`, `keydown` → `pointerUsed()` (the ring hides). The overlay root is `#ui` (`padMenu()` passes `document.getElementById("ui")`); the game canvas is outside it, so the event's target tells a menu touch from a play-area touch.
- `ui/domFocus.ts › DomFocusHost.mark`: a text field gets `focus({ preventScroll: true })` when the ring lands on it. **Not changed.** `typingIn` moves the ring to a field of the dialog that got the keyboard by another way: a tapped field takes the ring by itself.
- `ui/PadHints.tsx`: the strip (`padHintItems(state)`), CSS `.pad-hints` at the end of `ui/overlay.css` (already `pointer-events: none`, already inside `env(safe-area-inset-left / bottom)`).
- `ui/RotateOverlay.tsx`: `.rotate-overlay`, shown by `@media (orientation: portrait)` only (hidden inside `.tv-link-flow`).
- `audio/haptics.ts`: `vibrate(pattern)` (phone) calls `rumble` first when a controller is my input (`setRumblePad`, set by the Game scene).
- `scenes/GameScene.ts` ~2800: `router.pollPads(browserGamepads(), document.hasFocus())`.
- Browser checks: `tools/checks/padStub.ts` (the stubbed controller), `safeAreaDomLayout.test.ts` (devices and `Emulation.setSafeAreaInsetsOverride`), `gamepadDomLayout.test.ts` (the boot split in four short tests).

### Design

- **Touch rule.** In `onDown`: a trusted touch whose target is inside the overlay root does nothing more than note a tap on the ringed field; any other pointer (a touch on the canvas, the mouse) hands back as before. `onMove`: touch moves are ignored (the touch-down decided).
- **Tap to type.** `ui/phoneKeyboard.ts`: a tiny pure tracker (`KeyboardWatch`): the tallest visible-page height seen for the current width is the baseline; the keyboard is "open" while the height is `keyboardPx` under it. Fed by `visualViewport`'s `resize` event (no per-frame work); without `visualViewport` the keyboard is never seen and the tag goes on a tap (NR-2). `PadMenu` keeps `tapped` (the field the player tapped), cleared when the ring moves on or the keyboard closes.
- **The tag** is CSS on the field itself (`[data-pad-tap]`: a background picture at the field's right end), so it moves with the field and no element is added inside Preact's tree.
- **Strip place.** Computed only when the ringed control changes: its box against the strip's box at the bottom left.
- **Rotate.** One `matchMedia("(orientation: portrait)")` made in `start()`; when it matches, the overlay element's own size says whether it shows (the TV link flow hides it).
- NR-1: nothing saved. NR-2: `matchMedia`, `visualViewport`, `navigator.vibrate`, the Gamepad API are all guarded. NR-3: no protocol change.
- §5: no per-frame allocation (two booleans read per poll); the number is in `controls.json`.

### Testing

- Unit (`unit` project): `ui/padMenu.touch.test.ts`, `ui/phoneKeyboard.test.ts`, `ui/padHints.test.ts`, `audio/haptics.test.ts`.
- Browser (`slow`): `tools/checks/padPhoneDomLayout.test.ts`.

### References

- `_bmad-output/planning-artifacts/epics.md` › Epic 17 (picks, button map, Story 17.7)
- `17-1-a-controller-in-a-fight.md`, `17-2-menus-shop-and-building-with-a-controller.md` (B-codes, reviews, Notes for the merge)
- `AGENTS.md` §2, §5, §6, §7

## For the designer's phone test

Nothing below could be checked here (no real phone, no real controller, no Bluetooth). The page `docs/controllers/phone-test-17-7.html` has the same list with OK / problem buttons and "Copy answer".

1. **P1 Pairing.** Pair the controller in the phone's Bluetooth settings, open the game, press a button: the sticks hide and the button names show (Android Chrome; iPhone Safari).
2. **P2 Names.** An Xbox controller shows A B X Y, a PlayStation one ✕ ○ □ △ (phones report controller names differently from computers).
3. **P3 Sticks and buttons.** Left stick walks, right stick aims and fires, RB / R1 swaps, LB / L1 uses the item, LT / L2 opens the pings, Start / Options opens the menu (iPhone Safari may map buttons differently).
4. **P4 The B button on Android.** B / ○ goes back inside the game and does NOT leave the page or close the browser tab.
5. **P5 The d-pad in menus.** The ring moves one step per press and the strip does not flicker or vanish (some phones also send the d-pad as arrow keys).
6. **P6 Touch the play area.** In a fight, put a thumb on the picture: the sticks are back. Press a controller button: the controller again.
7. **P7 Tap a menu.** With the ring showing, tap a menu button with a finger: it works and the ring stays.
8. **P8 Tap to type.** Start screen, ring on Name: does the keyboard open by itself (Android)? If not, is the "TAP TO TYPE" tag there, and does one tap open the keyboard (iPhone: the field already has the focus)? After typing, does the controller still work?
9. **P9 Rumble.** Hurt: the controller buzzes, the phone does not (Android). On an iPhone: any buzz at all?
10. **P10 Notch.** The strip (bottom left, or another corner where that one is taken) and the labels are not under the notch or the home bar, both ways round in landscape.
11. **P11 Lock and unlock, or switch apps and come back.** The controller still works without pressing reconnect.
12. **P12 Controller off mid-fight.** The menu opens with "Controller disconnected"; switching it back on resumes; touching the picture also lets me play by touch.
13. **P13 Installed app (home-screen icon).** The same as in the browser.
14. **P14 Delay.** Does the fight feel as direct as with thumbs (Bluetooth adds its own delay)?

## Dev Agent Record

### Agent Model Used

Claude (Claude Code cloud session)

### Debug Log References

- Before any change, on an emulated iPhone 13 (landscape, touch, stubbed controller): the fight already worked (sticks hidden, labels on screen, a touch on the picture took over). A tap in the in-run menu left the menus on touch and the run on the controller (ring gone, HUD labels still there): the gap of B2.
- The browser check's first run loaded nothing: its recorded `navigator.vibrate` was read-only and Phaser assigns `navigator.vibrate` to itself at boot. The stand-in is writable now.
- The strip's place is worked out only when the ringed control changes; its own box is measured while it stands at the bottom, with room kept for a longer line (a slider's words). In Settings at 750 × 342 it goes to the top for 9 of 25 controls (7 of 25 on the Pixel 7).
- Balance: the new `pad.touch.keyboardPx` changes `balance.version`: the carCorner golden digest is re-pinned (1362768179 → 3374639452).

### Completion Notes List

- AC 1, 2, 6: nothing to build in the fight (17.1 already hides the sticks and hands back on a touch); now checked on phone sizes with safe areas, with a real touch (CDP) on the play area.
- AC 3 (B2): `PadMenu.touchDown`: a finger inside the overlay (`#ui`) changes nothing; a finger anywhere else (the game's picture) hands the menus back. Touch moves no longer hand back. Mouse, wheel and keys unchanged.
- AC 4 (B3): `PadMenuState.tapToType`; the field carries `data-pad-tap` (CSS draws the yellow "TAP TO TYPE" tag at its right end); the strip reads "Tap the field to type". Gone on a tap on the field or when the keyboard is seen (`ui/phoneKeyboard.ts › KeyboardWatch`, fed by `visualViewport`'s resize), back when the keyboard closes or the ring comes back to the field.
- AC 5: B6 `PadMenuState.hintsTop` + `.pad-hints--top`; B5 `PadMenu.blocked` (the rotate screen): the menu driver and the Game scene read the controllers as untouched; the install prompt's button is one of the ring's controls and A presses it.
- AC 7 (B4): `vibrate` asks the controller first and the phone only when the controller could not be asked.
- AC 8: no server file, no net message, no `NET_PROTOCOL_VERSION` change, nothing saved. `input/gamepads.ts`, `InputRouter.ts`, `domFocus.ts`, `focusScope.ts` and every TV file are untouched.
- Tests: unit `ui/phoneKeyboard.test.ts` (4), `ui/padMenu.touch.test.ts` (4), `ui/padHints.test.ts` (+1), `audio/haptics.test.ts` (+1, one line of an older case updated for B4); browser `tools/checks/padPhoneDomLayout.test.ts` (19 cases, 20 s here: iPhone 13 and Pixel 7 landscape with touch and forced safe areas; a Practice solo run on the iPhone 13).
- **Not verified:** a real phone, a real controller, Bluetooth, iPhone Safari (the check is Chromium with an iPhone's size, touch and user agent), the phone's real keyboard (its opening is simulated by the size it takes), real motors, the Capacitor app. Every screen was not walked again at phone size (17.2's walk is at 1280 × 720 and 1920 × 1080); here the start screen, Settings, Results and the in-run menu were used. The install prompt's button was ringed directly, not reached step by step.
- The start screen's strip says "B Back" although B does nothing there (17.2-B4): as on a computer, not changed.

### Notes for the merge

- `ui/padMenu.ts`: new members on `PadMenu` (`touchDown`, `viewportSize`, `blocked`, the private phone fields), `publish` reworked (two new state fields), `start()` gets two media queries and a `visualViewport` listener, `onMove` / `onDown` changed for touch pointers; new exports `PAD_TAP_ATTR`, `padMenuBlocked`. 17.4 (seat scopes) uses `frameScope` and `DomFocusHost`, which are untouched.
- `scenes/GameScene.ts`: ONE line (`router.pollPads(…, document.hasFocus() && !padMenuBlocked())`) and its import. 17.3 touches `update` nearby: keep both.
- `ui/PadHints.tsx`: one new text, the `pad-hints--top` class. `ui/overlay.css`: rules appended at the end.
- `audio/haptics.ts`: one line in `vibrate`. A TV seat's rumble (17.3) that calls `rumble` directly is not affected.
- `balanceSchema.ts` + `controls.json`: `pad.touch` (`.prefault({})`). `carCorner.test.ts`: the golden digest is re-pinned here; **whoever merges after 17.3's balance keys re-pins again** (this branch merged master before hand-back, see the Change Log).
- No file under `tools/tv/**`, no `tvSeats*`, no `TvScreen`.
- `docs/controllers/phone-test-17-7.html`: plain HTML with an inline script (no `.js` / `.ts` file under `docs`).

### File List

- `_bmad-output/implementation-artifacts/17-7-a-controller-paired-to-a-phone.md` (new)
- `apps/client/src/ui/padMenu.ts`
- `apps/client/src/ui/phoneKeyboard.ts` (new)
- `apps/client/src/ui/phoneKeyboard.test.ts` (new)
- `apps/client/src/ui/padMenu.touch.test.ts` (new)
- `apps/client/src/ui/PadHints.tsx`
- `apps/client/src/ui/padHints.test.ts`
- `apps/client/src/ui/overlay.css`
- `apps/client/src/audio/haptics.ts`
- `apps/client/src/audio/haptics.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/config/balance/controls.json`
- `packages/shared/src/zombies/carCorner.test.ts`
- `tools/checks/padPhoneDomLayout.test.ts` (new)
- `docs/controllers/phone-test-17-7.html` (new)
- `apps/client/src/ui/hintsPlace.ts`, `apps/client/src/ui/hintsPlace.test.ts` (new, re-review M1b: the strip's corner and its width, pure)
- `apps/client/src/ui/padHintItems.ts` (new, re-review M1b: the strip's words moved out of `PadHints.tsx`, which re-exports them)
- `apps/client/src/ui/SettingsPanel.tsx` (re-review L6: `data-pad-clear` on the row labels), `apps/client/src/ui/ResultsScreen.tsx` (re-review L7: on the "Wave" header)
- `apps/client/src/ui/StartScreen.tsx` (review M1: one attribute, `data-pad-clear`, on the TV address line)
- `docs/art/17-7/strip-top-right-settings-iphone13.png` (new: review M1, the strip at the top right in Settings)
- `docs/art/17-7/tap-to-type-iphone13.png` (new; retaken after review M1: a still of the "TAP TO TYPE" tag, B3, a look the designer has not picked)

## Senior Developer Review (AI)

Reviewed by a fresh session on PR #120, head 6e9472d (2026-12-30). Outcome: approve after M1; no high.

| # | Finding | Fix |
|---|---------|-----|
| M1 (B6) | At the top left the strip sat on Settings' Back arrow and title (iPhone 13 landscape: Back 47,8–91,52, strip 57,8–320,39), for every low-left control. | The other place is the top RIGHT (`.pad-hints--top`), and the rule (`PadMenu.coveredByHints`) now asks about every control of the screen on top, not only the ringed one, plus lines marked `data-pad-clear` (the start screen's TV address line, which the strip overlapped at the bottom left on an iPhone 13). Browser sweep: with the ring on every control of Settings, the start screen and the in-run menu, on both phones, nothing pressable is under the strip's box (`elementsFromPoint`), both places seen. Stills retaken. |
| L1 (B5) | A d-pad direction held under the rotate screen moved the ring after turning back. | `poll`: when `blocked` goes true → false the same three lines as a dialog opening (the held direction is swallowed until let go). Browser case in the B5 check (red without the fix, green with it, at normal speed and with the browser's CPU slowed 6 times). The case's first version (9d67abc) turned the phone back before holding ▼ and failed on CI's slow browser (Pixel 7); reproduced here with the CPU slowed 6 times and corrected. A unit case was asked; the unit project has no DOM layer to put a ring on, so the case is in the browser check. |
| L2 (B3) | With a hardware keyboard on a touch device the tag stayed while typing worked. | `PadMenu.keyIn`: a trusted key in the ringed text field answers the tag (called from `onKey`). Browser case "review L2". |
| L3–L5 | Logged by the reviewer, no change: a controller whose motor refuses gives no buzz; the strip's place is worked out only when the ringed control changes; turning the phone with the keyboard open. | none |

Checks after the fixes: `gate:fast` green (804 files / 8273 tests, release check); browser checks padPhone (21 cases), padMenus, gamepad, safeArea, installHint: 112/112.

CI note (E8-A1, not this story's code): the PR's first run on 6e9472d and master's run on 1f136b5 were red on two cases of Story 17.2's `tools/checks/padBuildDomLayout.test.ts` ("…B puts it away; Y undoes the last one" and "X with empty hands picks up…"); both went green on a re-run. Cause: the case presses Y to undo the building placed at the end of the previous case, and undo lasts 10 s of real time (`controls.build.undoWindowMs`); on CI's slow browser the presses before Y take about 9 s plus the gap between cases, so Y does nothing (timeout at line 238) and the next case fails at line 250 because that building still stands where it wants to place. Deterministic repro: a 10.5 s wait before `tap(BTN.y)` fails exactly these two cases, the other 15 pass. Owner: the CI helper session (its own PR); this branch does not touch that file.

### Narrow re-review round 1 (6e9472d..3c35822, 2026-12-30)

L1 and L2 clean. One medium on the M1 fix, three lows.

| # | Finding | Fix |
|---|---------|-----|
| M1b | The top-right place covered the shop's Reroll and Close (the rule only asked about the bottom left). | `ui/hintsPlace.ts` (pure, unit-tested): four corners tried in order (bottom left, top right, top left, bottom right); the first whose box covers no control and no `data-pad-clear` line wins; if none, the first that leaves the ringed control free. `PadMenu.placeHints` gives it the boxes of the screen's controls as the page shows them: clipped to the list the ringed control scrolls in, and dropped when a pinned header hides them. The strip's width is worked out from its words before it is drawn (`hintsWidth`: 7 px a letter, never less than Chromium draws), so the answer does not depend on what the strip showed before; the corner depends on the screen and its scroll place only, not on where the ring is in a row. Worked out when the ring moves only: 0.12 ms in Settings (25 controls, load 1.8). Browser sweep, both phones: Settings, start, in-run menu, shop, vote, Results, lobby: nothing pressable and no marked line under the strip; a cover is accepted only where the test itself finds no free corner. |
| L6 | Settings: the strip covered the ringed row's own label. | `data-pad-clear` on `.st-label` (both kinds of row). |
| L7 | Results: the strip covered the small "WAVE" word. | `data-pad-clear` on `.rw-wave`. |
| L8 | Any key cleared the tag. | `keyIn(target, key)`: only a key that types (one character, Backspace). Browser case: Shift and ← leave the tag, a letter clears it. |

Corners seen in the sweep (iPhone 13 / Pixel 7): Settings top right 22, bottom left 3 / top right 25; start top right / bottom left; in-run menu bottom left / bottom left; shop top left / top left; vote top right / bottom left; Results top right / top right; lobby: Pixel 7 top left; **iPhone 13: no corner is free** (district, Progress, Leave along the top from x 210; Copy, Share, Ready along the bottom; the 166 px strip needs 57 to 223 at the top left), so there the strip leaves the ringed control free and sits on two others (bottom left over Copy and Share, or top right over Progress and Leave while the ring is on the bottom row). Not solved here: it needs a place that is not a corner, or a lobby layout change.

## Change Log

- 2026-12-30: Story written from the code and built (B1–B8).
- 2026-12-30: Merged master with Story 17.3 (c7a108b). One conflict, the carCorner golden digest's note and value: both notes kept, re-pinned to 1412423319 (17.3 alone 1869452903, 17.7 alone 3374639452). `GameScene.ts`, `overlay.css`, `controls.json` and `balanceSchema.ts` merged by themselves. gate:fast green on the merged tree (8273 unit tests).
- 2026-12-30: Review fixes M1 (strip to the top right, covers no control), L1 (held direction under the rotate screen), L2 (hardware keyboard answers the tag); B6 reworded.
- 2026-12-30: The L1 browser case corrected (▼ is held while the rotate screen is still up); CI on 9d67abc was red on it.
- 2026-12-30: Merged master be1d091 (PR #122: the browser checks in their own CI job). Re-review round 1: M1b (four corners, `ui/hintsPlace.ts`), L6, L7, L8; B6 reworded.

## Main session close-out (2026-12-30)

- Light review at 6e9472d: 1 medium (the hint strip covered Settings' Back arrow), 5 lows. Fixes 9d67abc + 3c35822.
- Narrow re-review round 1: 1 medium on the fix (the strip covered the shop's Reroll and Close), lows L6-L8. Fix 7434d99 (`ui/hintsPlace.ts`: four corners, first free one).
- Narrow re-review round 2: clean. Left for the designer's eye (L9): the see-through strip sits on words on three screens (the lobby's game code, "SHOP $" on phones, the Results title on phones) and on two buttons in the iPhone 13 lobby (no free corner there).
- CI green on 7434d99; merged as 17548717 (PR #120).
- Not verified: any real phone or controller. The designer's phone test: `docs/controllers/phone-test-17-7.html` (14 checks).
