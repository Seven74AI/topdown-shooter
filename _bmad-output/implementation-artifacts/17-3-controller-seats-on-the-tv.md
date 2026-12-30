---
baseline_commit: ab60118e (story-17-1 head; 17.1 is in review, PR #115)
---

# Story 17.3: Controller seats on the TV

Status: done

## Story

As a group on a sofa,
I want each of us to join by pressing a button,
so that we play at once.

## Acceptance Criteria

1. On `/tv` with 1 to 4 controllers: a press of A / ✕ on a controller without a seat opens a seat in the next free colour for that controller. Up to 4 seats. The computer's keyboard and mouse can hold ONE seat (pick KB A: Enter or a click joins; today's keyboard and mouse controls in the fight). A fifth is told the game is full.
2. The first seat is host. A readies, B leaves the seat (lobby). The host starts with Start / Options once everyone is ready. The host's other lobby choices stay on the TV computer's mouse (until 17.4).
3. Each seat is a player of the room with its own guest identity, as a phone was; the server's fight rules, rewards, saves, votes, host and reconnect rules are unchanged.
4. The TV reads each controller itself, sends that seat's inputs (one per 50 ms step, 17.1's mapping, touch's fire rule and aim assist) and moves that survivor on the next picture, corrected to the server like a player's own survivor today. Shots keep the TV's view tick.
5. A controller that dies in a run: its survivor is held by the 8.1 rules (safe, 120 s), its plate says "Reconnect controller", and it comes back to the same seat. In the lobby the seat is freed after a short wait.
6. In a run each seat's survivor follows only its own controller in its own view of the split (16.4 unchanged); rumble goes to that seat's controller only; prompts follow that controller's family; swap, consumable and ping per seat; Start opens the in-run menu for the seat that pressed it (nothing pauses).
7. Between waves each seat readies with A (time left and Ready on its plate). The vote and Results take a per-seat A / X, so a whole run (lobby → waves → vote → Results → lobby → second run, and a resumed saved run) can be played by controllers only. 16.6's display and 16.8's flow still work.
8. A TV reload returns every seat to the same run (the seats' guest tokens are saved through a `*Store.ts` module, NR-1). "Who is this seat" is ONE function (17.5b swaps it).
9. The TV no longer shows a QR code inviting phones. The phone controller code and the server's forwarding stay (17.6 removes them); a phone joining a TV room by code still works.
10. A room without a TV sends the same bytes as before; any protocol bump is logged (NR-3); an ADR records how several seats share the TV's computer.
11. A report (`docs/controllers/delay-17-3.md`): stubbed press → picture on the TV page with 1 and 4 seats, beside 17.1's 22 ms and the phone's 87 ms; frame time with 4 seats at 150 zombies.

## Builder's choices (B-codes; the designer was not asked, the recommendation is taken)

| Code | Choice taken | Why |
| --- | --- | --- |
| B1 | **ADR-09: one room connection per seat.** The TV page keeps its screen connection and opens one more connection per seat, joining as a phone controller joins today. The server is not changed and the protocol is not bumped | A seat is then a normal member: host, vote, rewards, save, hold, takeover and late join work as they are and stay tested. One multiplexed connection would need a new wire format and a second copy of every per-member rule |
| B2 | The TV applies a seat's input to its own prediction of that survivor in the same frame it is sent (`TvSurvivor.playLocal`); the server's forwarded copy of that seat's input is ignored on the TV | AC 4. A phone's seat (until 17.6) still uses the forwarded path |
| B3 | Identity: each of the TV's 4 chairs + the keyboard chair has its own guest token, kept in `localStorage` through `net/tvSeatStore.ts`; `seatIdentity(chair)` (ONE function, `net/tvSeatIdentity.ts`) gives the token, a session ticket for that token (the account endpoint called without the device cookie) and the name | A guest on chair 2 keeps its guest account between runs and reloads, exactly like a phone guest; a saved run can be resumed by the same chairs. 17.5b replaces the function's body |
| B4 | Names: "Player 1" … "Player 4" by chair | No keyboard on the sofa; 17.5 brings real names |
| B5 | Keyboard seat: Enter or a click on "Enter: join" joins. Its buttons: Enter = A, Backspace = B, X = X, Space or Esc = Start | KB A |
| B6 | A fifth press (or Enter with 4 seats): "The game is full" on the TV for 3 s | AC 1 |
| B7 | A lost controller **in a run** (wave, build, vote): after 0.5 s its seat's connection is closed without consent → the server's 8.1 drop (the body stands 3 s, then is safe for 120 s). **Back:** the same controller index reappearing returns at once (a rejoin by the seat's guest token); else ANY controller without a seat that presses A takes the lowest lost seat. After 120 s the seat is remembered by the server (8.1: back in a build phase) and the chair is free on the TV | AC 5: "the same controller (or any controller pressing A)": both. A swapped or re-paired pad often gets another index |
| B8 | A lost controller in the **lobby**: the plate says "Reconnect controller"; the seat is freed after 10 s. On **Results**: the seat stays (its row is on the table) | AC 5 |
| B9 | A press of A on a controller without a seat **during a run** with no lost seat opens a new seat: the server's late-join rule (8.2: joins in a build phase, waits during a wave) | Unchanged server rule |
| B10 | Build phase: A toggles Ready. No shop and no building from the TV until 17.4 (the keyboard seat too) | Scope |
| B11 | Vote: A = Extract, X = Stay (changeable, as today). Results: A on any seat skips the dawn, then A = Back to lobby | AC 7 |
| B12 | In-run menu per seat: Start opens a small menu on the TV for that seat: Back to game · Leave the game · (host, build phase) Save and quit. D-pad or left stick ▲ ▼, A confirms, B or Start closes. That seat's survivor stands still while it is open. Its own tiny focus, replaced by 17.2's focus system in 17.4 | AC 6; without it a TV run could not be saved or left by controllers |
| B13 | Ping: hold LT / L2, push the right stick ▲ ▶ ▼ ◀ = Help / Over here / Big one / Ready (17.1-B5). While LT is held the plate shows the four words; no chip wheel per seat until 17.4 | One HUD wheel exists; four are 17.4's layout |
| B14 | Rumble: 80 ms on that seat's controller when its survivor is hurt, behind the Vibration setting | AC 6 |
| B15 | Host choices on the TV by mouse: Difficulty and the saved games list (through the host seat's connection). District and city code are not offered on the TV until 17.4 (Downtown / last pick) | "don't block it"; resume must work (AC 7) |
| B16 | The QR code and "scan with your phone" go; the 4-letter code stays, small ("Game ABCD") | AC 9: a phone can still join by code until 17.6, and support / tests read it |
| B17 | Plates: a local seat's plate shows its prompt in its family: build "✕ Ready" / "A Ready", vote "A Extract · X Stay", lost "Reconnect controller 1:43" | AC 2, 6 |
| B18 | The keyboard seat aims with the mouse through the camera of the view its survivor is in | Split screen |
| B19 | After a TV reload a seat rejoins as soon as its controller is visible to the browser (browsers hide controllers until a button is pressed); the keyboard seat at once | AC 8 with B7's rule "a seat is connected while its controller is" |
| B20 | **The TV page reads its seats' controllers whether its window is focused or not** (17.1's review L6 rule, "an unfocused page reads controllers as untouched", is NOT applied to seats) | The TV computer's window can lose focus to a notification or another window with nobody at its keyboard; four survivors standing still until someone walks to the computer is worse than a controller acting on a window that is not in front. The solo page keeps L6 |
| B21 | A seat's guest identity stays this story's own call (`seatIdentity`: the chair's stored token + the account session endpoint without the cookie), NOT 17.5a's `tvLinkStore.seatSession()` | `seatSession` is another endpoint with another token kind and its own errors (`tv_gone`), and the 17.5a review's rule "a new guest each run" changes what reload and resume do; that is 17.5b's design. It swaps the body of the one function |

## ADR-09 (written into `game-architecture.md` next to ADR-08)

TV seats: one room connection per seat, opened by the TV page. See B1–B3. Consequences: the TV computer decodes the room state once per connection (measured in the report); the server still forwards a seat's input to the screen connection (ignored there; removed with the forwarding in 17.6); the seat's connection gets no zombie stream (it is a controller of a TV room).

## Tasks / Subtasks

- [x] T1 Balance `controls.tvSeats` (`lostGraceS` 0.5, `lobbyFreeS` 10, `fullNoteS` 3) with schema defaults; re-pin the golden digest
- [x] T2 `net/tvSeatStore.ts` (chair tokens, localStorage; this tab's seat list, sessionStorage) + `net/tvSeatIdentity.ts` (`seatIdentity`) + tests (AC 3, 8)
- [x] T3 `net/connection.ts`: `joinSeat(roomId, identity)` (a plain join with the seat's token and ticket)
- [x] T4 `input/padInput.ts`: 17.1's `buildPad` rule as a function with its own small state, used by `InputRouter.buildPad` and by each seat (AC 4, 6)
- [x] T5 `net/tvSurvivor.ts › playLocal` + `NetSimHost.seatDriver(slot)` (local seats: play at once, forwarded copy ignored, alpha from the seat's stepper) + tests (AC 4)
- [x] T6 `net/tvSeats.ts`: the seats (join, ready, leave, start, host, lost / back, reload, full), Phaser-free and SDK-free (connections injected) + tests (AC 1, 2, 5, 8)
- [x] T7 `net/tvSeatRun.ts`: a seat in a run (input per step, swap / consumable, ping, ready, vote, results, menu, rumble) + tests (AC 6, 7)
- [x] T8 UI: `TvScreen` (join prompts, plates' prompts, host choices, full note, no QR), `TvSeatMenu`, Results hint; TV plates' texts (`tvHudModel`) (AC 1, 2, 7, 9)
- [x] T9 `GameScene` / `main.ts` wiring: one hook per frame on the TV page; the keyboard seat's router (AC 4, 6)
- [x] T10 Real-server tests `RunRoom.tvSeats.test.ts` (+ exploits) and a client-side real-server test of `TvSeats` (AC 1–8)
- [x] T11 Browser check `tools/checks/tvSeatsDomLayout.test.ts` (4 fake pads) (AC 1, 4, 6)
- [x] T12 `tools/perf/tvSeatDelay.ts` + `docs/controllers/delay-17-3.md` (AC 11)
- [x] T13 ADR-09, protocol log note (no bump), gate:fast, PR, CI

## Dev Notes

### Today's code (read before changing)

- **Server `RunRoom.ts`**: a TV room (`tvRoom`, `screen: ScreenSeat`) is made by a create with `role: "screen"`; `maxClients = MAX_PLAYERS + SCREEN_PLACES`. A normal join in it is a controller (`run.joined { controller: true }`), gets no horde stream, and its inputs are queued with the SCREEN's view tick (`onInput`) and forwarded (`forwardInput`). Lobby: same guest token → `already_joined`; a fifth → `run_full`. Run: same token → `takeOver` (ends a hold); a drop (`onDrop`) → `startHold("drop")`: body stands `returnMinHoldTicks` (3 s), then held (`heldUntilTick`), 120 s; then `finalLeave` → remembered seat (back in a build phase, `restoreRemembered`). A consented leave in the lobby frees the slot; host moves by `moveHostIfGone`. **Nothing here changes.**
- **`net/connection.ts`**: `options()` builds the join options with the DEVICE's guest token; `createTv` / `rejoinTv` for the screen. Add `joinSeat` beside them.
- **`net/account.ts › accountSession`**: `POST /api/account/session { deviceToken }`, `credentials: "same-origin"`; the server takes the cookie first. A seat calls it with `credentials: "omit"` so the body token decides, and never writes the device's stores (`accountStore`, `guestTokens`).
- **`net/lobbyStore.ts`**: a singleton for ONE room connection (the TV's screen). Seats do NOT go through it; they are plain `RunConnection`s owned by `TvSeats`. The TV page reads lobby rows from the screen connection's state as today.
- **`sim/NetSimHost.ts`** (TV = `session.screen`): `tvSurvivors[slot]` (`TvSurvivor`: queue + play-out for forwarded inputs, patches by `ackSeq`, shot pairing), `receiveForwarded`, `playForwarded`, `stepInputs` (TV: `reportDrawn` + `s.frame`), `applyPlayer` (`played.alpha`). `localAttack(who, isMouse, seq)` draws a shot at once.
- **`sim/InputStepper.ts`**: seq, latches, pacing, `run(dt, viewTick, ackTick)`, `onStep(sent)`. One per seat, on the seat's own room.
- **`input/gamepads.ts`**: `GamepadReader.states[i]`, `take(i, PAD.x)`. `InputRouter.buildPad` holds the per-pad aim-lock / ping state for ONE pad.
- **`scenes/GameScene.ts`**: `watchingTv`; `update` skips `pollPads` on the TV; `updateTvModel` / `collectSeat` fill the plates (`tvHudModel.fillSeat`, `seatText`); `splitCams` (`render/split/splitCameras.ts`).
- **`ui/TvScreen.tsx`**, `net/tvPage.ts` (`openTvRoom`, `tvOnlineUi`), `main.ts › openTv / enterRoom`.
- **`audio/haptics.ts › rumble(ms, pad)`** already takes a controller.

### Design

- `TvSeats` (singleton `tvSeats`, `net/tvSeats.ts`) owns ≤ 4 `Seat { chair, source: pad index | "kb", room, slot, playerId, stepper, lost… }`. It is driven by `frame(nowMs, dtS)` from a `requestAnimationFrame` loop in the lobby and from `GameScene.update` in a run (one caller at a time), reads `GamepadReader` once per frame, and publishes a plain snapshot for the UI.
- A seat connection answers `net.pinged`, listens to `run.joined` (also after `lobby.resume` moved its slot), and swallows every other message.
- In a run `NetSimHost.seatDriver(slot)` returns `{ play(input), alphaFrom(stepper) }`; forwarded inputs for that slot are dropped.
- No per-frame allocation in the run path (inputs and messages reused). Sim timers untouched. No new texture. No `localStorage` outside the two store modules (NR-1). `serverUrl()` for the account call (NR-2); the Gamepad API is already guarded.
- Ports for browser checks: own Vite port + `bootTestServer()`; stop by PID only.

### Testing

- Unit: `tvSeatStore`, `tvSeatIdentity`, `padInput`, `tvSurvivor.playLocal`, `tvSeats` (fake rooms), `tvSeatRun`, `tvHudModel`.
- Real server (`apps/server/src/rooms/RunRoom.tvSeats.test.ts`, kit `test/screenKit.ts`): 1–4 seats, a fifth refused, host, ready, start, a wave with kills, vote, Results, back to lobby, second run, resume a saved run; a seat lost and back in lobby, wave, build, vote; TV reload mid-wave; exploits (a seat connection can only move its own survivor; a seat connection claiming `role: "screen"`). Every test asserts that something happened.
- Client on a real server (`tools/tv/tvSeats.test.ts`, `slow`): the real `TvSeats` + SDK against `bootTestServer`.
- Browser (`tools/checks/tvSeatsDomLayout.test.ts`): 4 fake pads join, start, play a wave with kills; each survivor follows only its own pad.
- Not verifiable here: real controllers (indices after a reload, Bluetooth with four at once, rumble), a real TV, a graphics card, Safari / Firefox.

### References

- `epics.md` › Epic 17, Epic 16; `sprint-change-proposal-2026-12-29-controllers.md`; ADR-08
- `16-2-the-tvs-seat.md`, `16-3`, `16-4`, `16-6`, `16-8`, `17-1-a-controller-in-a-fight.md`
- `AGENTS.md` §2, §5, §6, §7

## Dev Agent Record

### Agent Model Used

Claude (Claude Code cloud session)

### Debug Log References

- `npm run gate:fast` (2026-12-29, load ~1.5 on 4 cores): typecheck 0, lint 0, `test:fast` 792 files / 8099 tests passed (9 files / 62 tests skipped as on the base), `release:check` (build + cheat scan) passed. The first cheat scan failed on my own CSS class `tv__game` (it contains the scanned dev-global name); renamed to `tv__codeline`.
- Slow tests touched: `tools/tv` (`tvSeats.test.ts` 12, `tvPrediction.test.ts`), `tools/checks/tvSeatsDomLayout.test.ts` (5), `tools/checks/gamepadDomLayout.test.ts`, `RunRoom.tvRunSim / tvResume / screen / screenAway / tvSeats`: 9 files, 130 tests passed (before the keyboard browser test was added; the browser file then 5 / 5).
- **After merging master (17.1 and 17.5a merged, 2026-12-29):** one conflict, `input/InputRouter.ts`: 17.1's review fixes changed the controller rule that this story moved to `padInput.ts`. Resolved by taking master's `InputRouter.ts`, re-applying the delegation, and porting the fixes into `PadInput` (H1 `pingArmed`, M1 `chipsOpen`; `router.pingChipsOpen` is now a getter / setter onto it). A seat sets `chipsOpen` while no seat menu is open (its plate shows the ping words). `gate:fast` again: typecheck 0, lint 0, 796 files / 8188 tests passed, `release:check` passed. Slow: `tools/tv`, the two browser checks, `RunRoom.tvSeats`, `RunRoom.tvRunSim`: 6 files / 53 tests passed.
- **CI red on 6bfaf5c, shard 1:** `tools/checks/tvSeatsDomLayout.test.ts` — the TV's scene with four survivors did not come up within the test's 25 s wait on the CI machine (software drawing at 1280 × 720), and the following steps timed out behind it. The other jobs and shards passed. Not a game fault: the same file passes locally, also with six busy loops competing for the CPU. Fix (test only): the page is 800 × 450, each step is its own test (11 instead of 5; the scene start has a test to itself), the build phase is held open by the test, and the keyboard check closes the four-seat page first.
- **Second merge of master (17.1 follow-up, PR #118):** one conflict, the golden digest. Master's is 4280750095; with `controls.tvSeats` on top it is **1379698881** (re-pinned; the cause is the `tvSeats` block of the balance schema, whose defaults are part of the balance with or without the JSON block).
- **CI on 209f277 still red on shard 1 (the seats' browser check only):** on the CI machine the TV's scene never became usable within the waits (the page crawled); not reproduced locally, also not with the browser's CPU slowed 6×. `bac44d1` launches Chromium as the other browser checks do (no forced SwiftShader flags), uses `?fx=low`, and logs the scene's start.
- `npx tsx tools/perf/tvSeatDelay.ts 60 150`: see `docs/controllers/delay-17-3.md`.
- `GOLDEN_DIGEST`: the real pin on master was 4280750095 → **1379698881** with `controls.tvSeats` (review L6; an earlier line here named an intermediate value from before 17.1's follow-up) → **2588844286** with `tvSeats.resultsBackS` (review M3) → **1869452903** on the tree merged with Story 17.2 (master had 1362768179).

### Completion Notes List

**What was built (ADR-09, no server change, no protocol bump).** The TV page keeps its screen connection and opens one more ordinary room connection per seat (`net/tvSeats.ts`). The TV's computer reads each seat's controller every frame, makes one input per 50 ms step per seat, sends it on that seat's connection and plays it on that seat's predicted survivor at once (`net/tvSeatRun.ts`, `TvSurvivor.playLocal`). Measured 21–23 ms stick → picture with 1 and 4 seats (`docs/controllers/delay-17-3.md`; 17.1: 22 ms, phone: 87 ms); the seats' own work is 0.1 ms per picture with 4 seats and 150 zombies.

**Names that differ from the task lines.** T2's store is `net/tvChairStore.ts` (`main.ts` already has a `tvSeatStore`, the screen's own). T5's driver is `NetSimHost.setSeatLocal / seatSends / playSeat / seatQueued / seatAlpha / inputViewTick` (no `seatDriver` object). T8's menu component is `ui/TvSeatMenus.tsx`.

**Deviations from the B-codes (recorded, the designer was not asked).**
- **B7, last sentence:** a lost seat is never dropped by the TV after 120 s. It stays "lost" on the TV and is retried every 2 s while its controller is there (and at once when any controller presses A). The server's own rule still applies after its 120 s (the seat is remembered until the next build phase; a rejoin then is a late join by the same guest). Simpler and kinder than freeing the chair.
- **B17:** the lost plate says "Reconnect controller" without the clock and without the name: with the clock the words overflowed the plate at 1280 × 720 (seen in the stills). The colour bar still says whose seat it is.
- **B13:** the keyboard seat has no ping (no key was free without touching 17.2's keys). Controllers ping with LT + right stick.
- **B15:** the saved games list on the TV asks for the HOST SEAT's saved runs with that seat's own guest token (`loadSavedRuns` got an optional `credentials` / token source). It was not run against a real account server in a browser here (the resume itself is tested on a real server with accounts: `tools/tv/tvSeats.test.ts`).
- **AC 7 "time left on its plate":** the time left stays on the TV's shared wave plate (top, "WAVE 1 | IN 17 S"); each seat's plate shows its own Ready prompt, then "Ready".

**Tests (all pass locally; numbers in the Debug Log).**
- Real server, the game's own TV host, the real `TvSeats`, fake controllers (`tools/tv/tvSeats.test.ts`, 12 tests): 4 seats in colour order, a fifth refused, host, ready, B leaves, host change, Start; the keyboard seat; each survivor follows only its own controller with no snap; shots drawn at once and killing; rumble per seat; swap and ping per seat; a whole game by controllers only (ready, wave, vote with A / X, Results, back to lobby, second run); a controller lost in a wave and back; ANY controller taking a lost seat in a build phase; lobby free-after-wait; late join during a run; TV reload mid-wave returning 3 seats; the per-seat menu and Leave; Save and quit from the host seat's menu and resume in a new TV room (accounts, PGlite).
- Server (`RunRoom.tvSeats.test.ts`, 8 tests): 1–4 seat connections beside the screen, fifth refused (`run_full`), a seat can't sit twice; exploits: a seat connection asking for the screen role (`screen_taken`), a seat connection sending the screen's report (not heard), an input can't name another seat, a message naming another seat is dropped; a seat lost in build / wave / vote held and back with the same token; every connection of the page dropped at once in a wave and back; a room without a TV unchanged (no `controller` flag, nothing forwarded).
- Units: `tvSeats.test.ts` (11, fake rooms), `tvChairStore`, `tvSeatIdentity`, `padInput`, `tvSurvivor` (2 new), `splitMap` (1 new), `tvHudModel` (1 new), `tvScreenWords`.
- Real browser (`tools/checks/tvSeatsDomLayout.test.ts`, 11 tests, Chromium, `navigator.getGamepads` stubbed with 4 pads, a real server): the lobby without QR, 4 seats, full note; ready / Start; each survivor follows only its own pad and is drawn where the server has it; plates' prompts per family; a wave with kills per seat; rumble to the hurt seat only; the seat menu; a pad unplugged ("Reconnect controller") and back; the keyboard seat (Enter, Space, keys walk, mouse aims through its view and fires, Esc menu).
- Stills: `docs/controllers/stills-17-3/` (`npx tsx tools/tv/tvSeatsStills.ts`).

**Not verified.**
- Real Xbox / PlayStation controllers, four at once over Bluetooth, real rumble; Safari and Firefox; a real TV.
- A controller's in-run menu "Save and quit" in a browser (covered on a real server, not in Chromium); the TV's saved games list against a real account server in a browser.
- The Results screen with seats in a browser (the dawn skip and "A: back to lobby" hint are unit- and real-server-tested, not looked at in Chromium).
- A phone and controller seats mixed in one TV room in a browser (the server path is the same as before; `tools/tv/tvPrediction.test.ts` still passes for phones).
- Four seats' menus open at once (they stack in the middle of the screen; layout for that is 17.4's).

### Notes for the merge

**Edits to files other builders own or touch**
- `input/InputRouter.ts` (17.2 builder: keep out, so minimal): 17.1's `buildPad` body and its four private fields moved verbatim to the new `input/padInput.ts` (`PadInput`), `InputRouter` now holds one `PadInput` and delegates (`buildPad` → `padIn.sticks`, `pollPads` → `padIn.reset()` where it reset the two fields). `PadPing` is re-exported from `InputRouter.ts`, `router.padPing` is the same object as before, `router.pingChipsOpen` (17.1 review M1) is a getter / setter onto `PadInput.chipsOpen`. No behaviour change (`InputRouter.pad.test.ts` as on master and green). **Stale presses (17.1 review L2):** a seat drops every untaken press each lobby frame, on Results, and when the run's scene starts and ends (`TvSeats.clear`). **Not ported to the seats (B20):** 17.1 review L6 (controllers read as untouched while the page is not focused): the TV page reads its seats' controllers focused or not. **No edit to `input/gamepads.ts`.**
- `scenes/GameScene.ts`: +2 imports (+`SEAT` in the `tvHudModel` import); one line after `hudModel.tv = …` (`tvSeats.attachRun`); 2 lines in the SHUTDOWN handler (`detachRun`); 3 lines at the end of `collectSeat`; a new private method `makeTvRunView`; an `else if` on the `player.damaged` rumble line. Nothing in the build controls.
- `scenes/TvHud.ts`: the plate's status line (prompt, lost-here) + `shownPrompt`. `scenes/tvHudModel.ts`: `TvSeat.local` / `prompt`, `seatText(…, local)`.
- `main.ts` (PR #114 / 17.5a also touches it): 5 imports; `tvSeats.configure(…)` before `openTvRoom` in `openTv`; `tvSeats.close()` first in the TV branch of `onLost`; `tvSeats.watch(…)` before the `uiStore.set` in `enterRoom`; one `if (tvPage) { … }` block after `startSoundUntouched` (the per-frame hook on Phaser's `PRE_STEP` and the keyboard keys). Expect only import-list conflicts.
- `ui/App.tsx`: `<TvSeatMenus />` after `<InRunMenu />`. `ui/ResultsScreen.tsx`: on a TV the foot is `<TvResultsHint />` and a seat's A skips the dawn. `ui/TvScreen.tsx` rewritten (no QR). `ui/overlay.css`: TV lobby rules changed, seat menu rules added. No edit to `ui/uiState.ts`, `AccountScreen.tsx`, the focus system or the Build panel.
- `net/savedRuns.ts`: `loadSavedRuns` deps take `tokens: { get }` and an optional `credentials`. `net/connection.ts`: `joinSeat`. `sim/NetSimHost.ts`, `net/tvSurvivor.ts`: local seats.
- `tools/checks/gamepadDomLayout.test.ts`: `GAMEPAD_STUB` moved to `tools/checks/gamepadStub.ts` (shared with this story's browser check and scripts).
- Balance: `controls.tvSeats` added → `GOLDEN_DIGEST` re-pinned (`carCorner.test.ts`). **Another story that adds balance must re-pin after merging this.**
- Server: no code change. `RunRoom.ts` untouched (PR #114's two lines can't conflict).

**For 17.4 (menus, shop, building on the TV)**
- Every seat's buttons are read in ONE place per phase: `TvSeats.lobbyFrame`, `TvSeats.resultsFrame`, `TvSeatRun.seatFrame` (build: A = Ready; vote: A / X; Start = the seat's menu). A seat's presses come from `seats.take(seat, SEAT_BTN.x)` (controller or keyboard alike). Put the per-seat shop / build / wheel there, on `seat.room` (that seat's connection: `SHOP_BUY`, `BUILDING_PLACE` … go out as that player).
- The per-seat in-run menu is a throwaway (`TvSeatRun.menuFrame`, `ui/TvSeatMenus.tsx`, its own ▲▼ focus): replace it with 17.2's focus system. All open menus stack mid-screen; they want a place by their plate or view.
- Host choices on the TV go through `tvSeats.pickDifficulty` / `resumeSaved` (the host seat's connection). District and city code are not offered on the TV yet.
- The keyboard seat's input is built by the scene's own `InputRouter` (`GameScene.makeTvRunView`), the mouse read through `SplitMap.unproject`. It has no ping.
- While LT is held the plate shows the four ping words (`TvSeatRun` `PING_PROMPT`); no chip wheel per seat.

**For 17.5b (signed-in seats)**
- "Who is this seat" is `net/tvSeatIdentity.ts › seatIdentity(chair)` → `{ guestToken, ticket?, name }`; `TvSeats` only ever calls `deps.identity(chair)`. Swap that one function (and `seatName` in `tvChairStore.ts` for the name). Chairs 0–3 are controllers by the order they sat down, 4 is the keyboard. Tokens live in `localStorage` (`topdown.tv.chairTokens`) through `tvChairStore` (NR-1). The account call is made with `credentials: "omit"`, so the browser's own account cookie is never a seat's identity (NR-2).
- The server tells seats apart by guest token (lobby: same token twice = `already_joined`; run: same token = takeover). Two seats signed in to the SAME account would be the same seat to the server (`sameSeat` = same account OR same token): 17.5b must refuse that on the TV.

**For 17.6 (remove the phone controller)**
- Nothing here depends on the phone path. The TV drops the server's forwarded copy of its own seats' inputs (`TvSurvivor.push` returns when `local`); once every seat is local the forwarding and the play-out queue can go. `main.ts › openTv` still loads `./net/qr` and puts `link / qr / qrSize` in the TV room object (unused by `TvScreen` now): remove with the QR.
- A seat's connection is a controller of a TV room, so it gets no zombie stream and `run.joined { controller: true }`; if 17.6 renames that role, `TvSeats.attach` only reads `slot` from `run.joined`.

### File List

New:
- `apps/client/src/input/padInput.ts`, `padInput.test.ts`
- `apps/client/src/net/tvChairStore.ts`, `tvChairStore.test.ts`
- `apps/client/src/net/tvSeatIdentity.ts`, `tvSeatIdentity.test.ts`
- `apps/client/src/net/tvSeats.ts`, `tvSeats.test.ts`
- `apps/client/src/net/tvSeatRun.ts`
- `apps/client/src/ui/TvSeatMenus.tsx`, `tvScreenWords.test.ts`
- `apps/server/src/rooms/RunRoom.tvSeats.test.ts`
- `tools/tv/tvSeatsRig.ts`, `tools/tv/tvSeats.test.ts`, `tools/tv/tvSeatsStills.ts`
- `tools/checks/tvSeatsDomLayout.test.ts`, `tools/checks/gamepadStub.ts`
- `tools/perf/tvSeatDelay.ts`
- `docs/controllers/delay-17-3.md`, `docs/controllers/stills-17-3/*.png` (4)

Changed:
- `apps/client/src/input/InputRouter.ts`
- `apps/client/src/main.ts`
- `apps/client/src/net/connection.ts`, `savedRuns.ts`, `tvSurvivor.ts`, `tvSurvivor.test.ts`
- `apps/client/src/sim/NetSimHost.ts`
- `apps/client/src/render/split/splitMap.ts`, `splitMap.test.ts`
- `apps/client/src/scenes/GameScene.ts`, `TvHud.ts`, `tvHudModel.ts`, `tvHudModel.test.ts`
- `apps/client/src/ui/App.tsx`, `ResultsScreen.tsx`, `TvScreen.tsx`, `overlay.css`
- `packages/shared/src/config/balanceSchema.ts`, `balance/controls.json`, `packages/shared/src/zombies/carCorner.test.ts` (digest)
- `tools/checks/gamepadDomLayout.test.ts`
- `_bmad-output/planning-artifacts/game-architecture.md` (ADR-09), `docs/native/protocol-log.md` (no-bump note)

## Senior Developer Review (AI)

**2026-12-29, review of PR #117 at 60e23cef (fresh session, reported by the main session): changes requested** — 1 high, 3 medium, lows. The whole flow passed in the reviewer's real browser (lobby → run → vote → Results → second run → save and quit → resume, a phone mixed in, reloads).

| # | Finding | Fix (2026-12-30) | Test |
| --- | --- | --- | --- |
| H1 | A TV page that stands still ≥ 3 s in a wave (hidden tab, a hitch) left every seat frozen for good: the server's quiet hold (8.1) held each silent seat, the World froze, and `seatSends` refused to send while `heldUntilTick > 0` or `frozen` | (a) `NetSimHost.seatSends`: a HELD seat sends (`heldUntilTick > 0 \|\| frozen !== true`): its first input ends the hold. (b) `tvSeatRun.ts`: a seat's input carries view tick −1, as a phone controller's: the server judges "made while the line was down" by the tick the seat acked, and stamps the screen's reported view on every input of a TV room anyway (`RunController.queueInput`, `slot.viewTick = screenView`). `NetSimHost.inputViewTick` removed (unused) | `tools/tv/tvSeats.test.ts` › "review H1" (real server: frames stopped until every seat is held and the World frozen, then back: holds end, seats walk, 0 snaps, a shot kills; fails with the old rule: "waited 8000 ms for: the holds end"). Shot judging: `RunRoom.tvSeats.test.ts` › "review H1 (b)" (a seat's input with −1, and one claiming its own view, are both queued with the SCREEN's reported tick), the rig's kill tests and the browser check's four kills still pass |
| M1 | Host's seat menu on "Save and quit" when the wave starts: the list shrinks, the focus landed on "Leave the game" | When the focus is past the list's end it goes to line 0, "Back to game" | `tools/tv/tvSeats.test.ts` › "review M1" |
| M2 | Start pressed with the left stick held down opened the menu already one line down; "Leave the game" left at once | On open the menu remembers the stick's current direction (a held stick moves nothing). "Leave the game" asks once: a second list "Stay in the game" (focused) / "Leave the game" (`Seat.confirm`) | `tools/tv/tvSeats.test.ts` › "Start opens that seat's own menu …" (both) |
| M3 | One player tapping A sent the room off Results 0.8 s after the table showed | The guard is `controls.tvSeats.resultsBackS` = 3 s after the table shows (any seat may still do it) | unit `net/tvSeats.test.ts` › "Results: …", rig "A readies between waves …" |
| L2 | `main.ts` `onLost` (TV) called `tvSeats.close()`: if `openTv` reopened the same room the chairs were dealt again | The call is removed; a different room still drops the seats (`watch` → `open`) | reading (`tvSeats.open` drops seats only when the room id differs; unit "another room starts empty") |
| L4 | `attach` cleared pending presses only for the keyboard | `this.clear(seat)` for a controller too | unit `net/tvSeats.test.ts` › "review L4" |
| L5 | Protocol log: say that `balance.version` changed | Added to the "No bump" note | docs |
| L6 | Debug Log: the real digest pin | Corrected (4280750095 → 1379698881, now 2588844286 with M3's number) | docs |
| L1 | B7: ANY seatless controller pressing A takes the lowest lost seat | Stays as built; the main session asks the designer (see "Open items for the designer") | — |
| L3 | A TV reload on Results closes the room and the Results are gone | No change; logged in deferred-work by the main session | — |

**2026-12-30, narrow re-review round 1 of e051da2:** H1, M1, M2, M3, L4 hold (H1 checked by the reviewer in real Chromium with 4 s to 60 s stalls). Two things left, fixed the same day:

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| M-a | Created by the L2 fix: a duplicated `/tv` tab in the lobby locked everyone out. The first tab, told "taken over", kept its seat connections (its controllers still acted on the room); the second tab's presses got `already_joined` | `main.ts`: `tvSeats.close()` is back in the `taken_over` branch ONLY; the reopen path (`else openTv(…)`) still keeps the seats (L2) | `tools/tv/tvSeats.test.ts` › "re-review M-a" (real server: a second TV page takes the screen, the first tab closes its seats as `main.ts` does, the server has no member left, the second tab's controllers sit and ready); `tools/checks/reconnectWiring.test.ts` › "Story 17.3 re-review M-a" (the branch's shape in `main.ts`, exactly one `tvSeats.close()`) |
| L-a | `.vitest/json/output.json` (a local test report) was committed in e051da2 | Removed from the branch and deleted locally (my own run with a JSON reporter wrote it and `git add -A` picked it up; no `.gitignore` change) | — |

### Open items for the designer

- **B7 (review L1):** when a controller is lost in a run, ANY controller without a seat that presses A takes the lowest lost seat (a re-paired controller often comes back under another number). The other choice: only the same controller may return, and a new one waits for the next build phase as a new player. Built: any controller.

## Change Log

- 2026-12-29: story file created from the code.
- 2026-12-29: built (ADR-09: one room connection per seat; no server change, no protocol bump); tests, browser check, delay report; status → review.
- 2026-12-29: merged master (17.1, 17.5a); 17.1's review fixes ported into `padInput.ts`; re-gated.
- 2026-12-29: after the parent's note on 17.1 / 17.5a: B20 (focus), B21 (identity stays), stale presses dropped on every screen change.
- 2026-12-30: review fixes H1, M1–M3, L2, L4–L6 (see "Senior Developer Review (AI)"); master (PR #119) merged; digest 2588844286.
- 2026-12-30: re-review round 1: M-a (a taken-over TV tab closes its seats), L-a (stray test report removed).
- 2026-12-30: master merged with Story 17.2 (PR #116). Conflicts, all keep-both: `main.ts` imports, `controls.json` (`pad.menu` / `pad.build` next to `tvSeats`), the digest (re-pinned 1869452903). Checked on the merged tree: 17.2's menu driver does not start on `/tv` (`if (!tvPage) padMenu().start()`), the Game scene does not poll controllers for its router there (`padIndex` stays −1, so `takePadBuild` reads nothing: a seat's A/B is read once, by its seat), and the browser check asserts no focus ring and no hint strip on `/tv` in the lobby and in a run; 17.2's own browser checks (`padMenusDomLayout`, `padBuildDomLayout`) still pass, so solo play keeps it.

## Main session close-out (2026-12-30)

- Full review at 60e23cef: 1 high (a stalled TV page froze every seat for good), 3 medium, lows. Fix e051da2.
- Narrow re-review round 1 (e051da2): fixes hold (stalls of 4 s to 60 s in real Chromium); 1 new medium from the L2 fix (a duplicated TV tab), 1 low. Fix b6d888f.
- Main-session check of b6d888f: read the diff (`tvSeats.close()` back in the `taken_over` branch only, test added); accepted without a second re-review (one-line restore of reviewed behaviour).
- Merged master with Story 17.2 (ab949c4, keep-both conflicts, digest 1869452903); CI green; merged (PR #117).
- Open for the designer: B7 (any seatless controller pressing A takes a lost seat). Logged: L3 (TV reload on Results) in deferred-work.md.
- Not verified: real controllers, a truly hidden tab, Safari / Firefox, a real TV.
