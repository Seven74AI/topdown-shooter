<!-- gds-create-story: written from the real code on master 5a975b7 + Story 17.4 (PR #121), 2026-12-30 -->
<!-- Epic 17 (controllers). Brief: sprint-change-proposal-2026-12-29-controllers.md. Decisions: the B-codes below (builder's, simplest taken). -->

# Story 17.6: Remove the phone controllers

Status: done

## Story

As a designer,
I want the laggy mode gone,
so that nobody lands on it.

Designer 2026-12-29: "I think we can remove the tv with mobile connected. Because there are way too much lag." Epic 17 replaced the phones with PlayStation / Xbox controllers read by the TV page (17.3: each seat is an ordinary room connection opened by the TV page). This story removes what only phones as controllers used.

## Acceptance Criteria

1. **A phone at a TV room's door** (its link `/j/<code>`, or its code typed on the start screen) is told the TV is played with controllers: a plain screen in the existing style, with a way back to the start screen. No dead end. The words: **"This game is on a TV. It is played with PlayStation or Xbox controllers: pick one up at the TV and press ✕ or A to join."** Button: **"Back to start"**.
2. **The server refuses it with a reason code** (`ServerError(526, "tv_controllers")`) that the client turns into that screen. An old client (protocol 20) is refused by the version check (`update_required`) before anything else.
3. **A normal room sends the same bytes as before.**
4. **The protocol bump is logged** (NR-3): `NET_PROTOCOL_VERSION` 20 → 21, a row in `docs/native/protocol-log.md`.
5. **Removed:** the phone controller screen, its shop and building, the input forwarding, the building-hand relay. **Kept:** TV mode itself (split views, display, sound, saved games, the screen seat), the QR / link sign-in on phones (`/tv-link`, 17.5a), a controller paired to a phone in a normal room (17.7).
6. **Four seats play a whole run after the removal**, with kills where the TV shows them and 0 snaps (the seats rig, `tools/tv`).
7. **Old saved TV games with phone members still open.**
8. **The TV game night plan and the GDD's mode lines are rewritten for controllers.**

## Builder's choices (B-codes; the designer was not asked, the simplest is taken)

| Code | Choice | Why |
| --- | --- | --- |
| **B1** | **How the server knows a seat from a phone:** a seat's join carries `seat` = the TV's own guest token (the TV page has it; a phone does not). The server compares its hash with the screen seat's. Anyone else in a TV room gets `tv_controllers`, in every phase, before every other answer (`run_full`, `removed`, `seat_kept`, a takeover by guest token). A normal room ignores `seat`. | One optional join field, no new message, no change for normal rooms. The token is not a secret from the room's own players (as in Epic 2), which is fine: it keeps phones out by mistake, it is not a lock. |
| **B2** | **The phone's screen** is the existing notice dialog (black, the words, one button: the one "Server restarting" uses), with "Back to start". The join link is taken out of the address, so a reload shows the plain start screen. | The existing style, no new component, no dead end. |
| **B3** | **The server forwards no input to the screen any more** (binary message 4 is retired; the number is never used again). The TV page plays each seat's input the moment it sends it (17.3), so it never read the copy. Proven by the 4-seat whole run (AC 6). | The brief asks to remove it entirely. |
| **B4** | **The TV's view tick stays.** The TV still reports the tick it draws (binary message 3), and the server still rewinds every seat's shots to it (`queueInput(…, screen.viewAt(tick), …)`). | "The TV's use of a controller's view tick" in the epic text is what is gone: a phone's own view tick was never right for the TV's picture. A seat sends −1 and the server fills in the TV's. Removing it would make shots miss what the TV shows. |
| **B5** | **Also removed from the wire:** `controller` in `run.joined`, `building.hand` / `building.hand_shown` (+ `HAND_REFUSED_ID`, `HAND_MIN_INTERVAL_MS`, the `hand` rate bucket), `tvRttMs` in `net.pinged`. | Only a phone controller read or sent them; a seat's hand is drawn by the TV page itself since 17.4. |
| **B6** | **Old saved TV games:** they open as before (`lobby.resume` from the TV's lobby, no data change). A phone member's survivor is **taken by a seat signed in as that account** (17.5); a survivor nobody claims is **left out of this evening's run with its place kept** in the save (Story 8.6's rule, unchanged), so that person can still claim it at a later evening. A guest member of an old save (a phone's guest token) can't be claimed by a seat: it stays out. A phone holding a saved seat is still refused. | No migration, no new rule: 8.6 already says what happens to a saved survivor nobody plays. Tested. |
| **B7** | **`tools/ci/timings.json`:** the entries of the 12 deleted test files are removed. New test files get their time at the next refresh (`shard.mjs` gives an unknown file a default cost). | A list that names files that don't exist misleads the next refresh. `tools/ci/shard.test.ts` passes. |
| **B8** | **The small game code stays on the TV's lobby.** Nobody can join with it any more, but the tools and browser checks read it (`tv-code`), and Story 17.5b is changing `TvScreen.tsx` right now. | **Open for the designer / main session:** hiding it is one line once 17.5b is on master. |
| **B9** | **A survivor no seat drives now** (its controller is lost, or a scripted player in a picture tool) **is drawn from the server's states, like a teammate on a phone**, not from a predictor without inputs (`NetSimHost.playedAt` needs `local`). | Without phones a `TvSurvivor` gets inputs only from its own seat. A lost seat's survivor is held by the server and stands still either way. |
| **B10** | **Dead balance numbers removed** (`controls.tv`: `playOutS`, `playOutRate`, `playOutMaxS`, `playOutMarginInputs`, `playOutMarginFullS`, `handShowMs`, `handTvLagMaxMs`; `controls.build`: `nearReachM`, `nearKeepM`): the play-out wait, the hand's delay guess and the phone controller's reach to a building existed only for a phone as a controller (a seat's reach is `controls.pad.build`). The carCorner golden digest is re-pinned (balance version only; checked). | No dead numbers in balance JSON. |
| **B11** | **Phone-era tools in `tools/tv`:** 11 deleted (list below), 6 picture tools kept and adapted so their scripted players join as the TV's seats. The three cases of the deleted rig test that still mean something for a seat (a knock, a Grabber's hold, a downed survivor) are ported to the seats rig. | A tool that can no longer join its room is dead code; the picture tools still show the TV. |
| **B12** | **Words on the TV that named phones:** the plate of a lost seat that is not this page's now says "Seat lost m:ss" (was "Phone lost"; "Controller lost" was too long for a plate with a 16-letter name); the pause line says "No controller is connected. The game waits."; the vote says "Vote with your controller". | No phone is left to name. |

## Inventory (E8-A3: every line is checked against the diff)

### Removed

**Wire (shared, `packages/shared/src/net`)**
- `C2S.BUILDING_HAND`, `S2C.BUILDING_HAND_SHOWN`, `buildingHandSchema`, types `BuildingHand`, `BuildingHandShown`, `HAND_REFUSED_ID`, `HAND_MIN_INTERVAL_MS` (`messages.ts`).
- `BYTES.INPUT_FORWARDED` (4), `FORWARDED_INPUT_BYTES`, `encodeForwardedInput`, `decodeForwardedInput` (`messages.ts`, `screen.ts`, `index.ts`).
- `RunJoined.controller`, `NetPinged.tvRttMs` (`messages.ts`).

**Server (`apps/server/src`)**
- `RunRoom.ts`: `forwardInput` and its buffers, `onHand` / the `building.hand` handler, `tvRttMs` in the ping answer, `controller: true` in `run.joined`.
- `net/messageGuard.ts`, `net/limits.ts`: the `hand` bucket, `MAX_HAND_MESSAGES_PER_S`.
- Test file `rooms/RunRoom.hand.test.ts`.

**Client (`apps/client/src`)**
- The whole `controller/` folder (13 files): `ControllerBuild.ts`, `ControllerGame.ts`, `ControllerHost.ts`, `ControllerWorld.ts`, `controllerLayout.ts`, `controllerRun.ts`, `controllerView.ts`, `wakeLock.ts` and their 5 tests.
- `ui/ControllerScreen.tsx`; `ui/TvSaves.tsx` + `ui/tvSaves.test.ts` (the saved games of a TV room on its host's phone; the TV's own lobby has its own list since 17.4).
- `main.ts`: the controller branch (`controllerRun`, `controllerUi`), the TV room card's QR code and link (`./net/qr` import in `openTv`).
- `ui/LobbyScreen.tsx`: the TV host's "Saved games" / "Cancel resume" button and sheet. `ui/ShopScreen.tsx`, `ui/shopStore.ts`: the controller's hints. `ui/App.tsx`, `scenes/BootScene.ts`: the controller screen. `ui/connectionModel.ts`, `ui/ConnectionOverlay.tsx`: the `controller` flag and its pause line.
- `ui/overlay.css`: about 370 lines of `.ctl*` and controller `.build__*` rules, `.lobby__saves`, `.tv-saves__note`.
- `net/session.ts`: the `building.hand_shown` listener, `tvRttMs`. `net/lobbyStore.ts`: the no-op listener for message 4.
- `sim/NetSimHost.ts`: the listener for message 4, `receiveForwarded`, the forwarded buffer.
- `net/tvSurvivor.ts`: the play-out queue (`push`, `queued`, `starved`, the wait, the catch-up, "quiet" late inputs). `net/tvHands.ts`: `receive` (the wire) and `HandSender`.

**Balance** (`controls.json › tv` and `› build`, `balanceSchema.ts`): the 9 numbers of B10.

**Tools**
- `tools/bots`: `controllerPhone.ts`, `controllersBuild.test.ts`, `controllersInRun.test.ts`, `controllersWholeRun.test.ts`.
- `tools/checks/controllerDomLayout.test.ts`.
- `tools/tv`: `tvRig.ts`, `tvPrediction.test.ts`, `tvDelay.ts`, `tvHandDelay.ts`, `pagesRig.ts`, `tvPages.ts`, `tvBuildPages.ts`, `tvBuildViews.ts`, `tvWholeRun.ts`, `tvLinks.ts`, `tvLeftovers.ts`.
- `tools/checks/savedGamesDomLayout.test.ts`: the cases of the phone's "Saved games" sheet in a TV room (review M4's sheet half, L1, L3); M1, M2, M3 and M4's district-sheet half stay.
- `tools/ci/timings.json`: 12 entries of deleted test files.

**netEvents kinds:** none removed. No event kind was phone-controller-only (the hand was a message, not an event).

### Kept (TV seats still use it)

- The screen seat (`role: "screen"`, `screen.joined`, `screen_taken`), the horde going to the TV only, the TV's report (binary 3) and the view tick it gives every seat's shots (B4), the freeze while the TV is away, `lobby.resume` / `lobby.resume_refused`, `PlayerState.who`.
- `TvSurvivor` (`playLocal`, patches, shot pairing, `idle`), `TvHands` (`show`, `refuse`, `live`), `HAND_LOOK`, `controls.tv.flameOutS` and `handGlideS`, everything in `net/tvSeats*.ts` and the seats' shop / building panels (17.4).
- `/tv-link` and the sign-in ticket (17.5a), `input/*` and the phone's own controller support (17.1, 17.2, 17.7).
- `tools/tv`: `tvSeatsRig.ts`, `tvSeats.test.ts`, `tvSeatShop.test.ts`, the stills tools, `tvMenus.ts`, `phonePixels.ts` (phone games in normal rooms), and the picture tools `tvStage.ts`, `tvBrowser.ts`, `tvEffects.ts`, `tvDisplay.ts`, `tvSound.ts`, `tvSurvivors.ts` (adapted: scripted seats).

## Tasks / Subtasks

- [x] Shared: protocol 21, `seat` join option, `tv_controllers` refusal, remove the hand messages, message 4, `controller`, `tvRttMs` (AC 2, 4, 5)
- [x] Server: the door (B1), no forwarding, no hand relay; tests of the door in every phase, protocol 20, a normal room, old saves (AC 2, 3, 7)
- [x] Client: remove the controller screen and its wiring; the notice for `tv_controllers` (AC 1, 5)
- [x] Client: `TvSurvivor` without the play-out queue, `TvHands` without the wire, balance numbers, digest (AC 5)
- [x] Tools: delete the phone rigs, adapt the picture tools, the seats rig sends `seat` (AC 5, 6)
- [x] New tests: the phone in a real browser at phone size; 4 seats play a whole run; knock / hold / downed on the seats rig (AC 1, 6)
- [x] Docs: protocol log, game night plan + answer page, GDD lines, decision log, ADR-08 / ADR-09 notes (AC 4, 8)

## Dev Notes

### Design

- **The door** (`RunRoom.onJoin`, right after the screen's own branch): `if (this.screen !== null && auth.seatOfHash !== this.screen.guestTokenHash) throw refuse("tv_controllers")`. `checkAuth` hashes `options.seat` into `RunAuth.seatOfHash`. The version check runs earlier (in `checkAuth`), so protocol 20 gets `update_required`.
- **A TV room without its TV** (the TV's line is cut, its seat waits): `this.screen` stays set while the screen seat is kept, so the door stays shut. A TV room whose screen seat is gone for good ends as before.
- **Client:** `joinErrors.ts` maps `tv_controllers` → `JOIN_ERROR_TEXT.tvControllers`; `main.ts › enterLobby` shows it through `serverNotice` and clears the join link; `connection.ts › recoveryFailure` treats it as "gone" (a stored seat of a TV room on a phone is forgotten). `connection.ts › joinSeat` sends `seat` (the page's own guest token) with each seat's join.
- **`TvSurvivor`** now only: `setLocal`, `playLocal` (an input is played when sent), `patch` (applied at once), `serverShot` + pairing, `frame` (the predictor's glide and the idle clock), `dropInputs` (the predictor's open inputs).

### Testing

- Server, real rooms (`bootTestServer`): `RunRoom.tvPhones.test.ts` (7 cases), and the TV suites moved to seats (`RunRoom.screen`, `screenAway`, `tvResume`, `tvRunSim`, `tvSeats`).
- Real browser at phone size: `tools/checks/tvPhoneRefusedDomLayout.test.ts` (5 cases: the link, the typed code, during a run, the way out each time, a seat still gets in).
- `tools/tv/tvSeatsRun.test.ts`: one run through three linked cases (lobby → wave with kills → build → last wave → vote → helicopter → Results), then a knock, a Grabber's hold, a downed survivor.
- A normal room's bytes: the existing checks, unchanged and green (`RunRoom.tvSeats.test.ts › a room without a TV`, the bandwidth and snapshot tests of `apps/server/src/run` and `packages/shared/src/net`). `RunRoom.tvPhones.test.ts` adds: a normal room ignores `seat`, and `building.hand` is an unknown message there.

### References

- `_bmad-output/planning-artifacts/epics.md` › Story 17.6; `sprint-change-proposal-2026-12-29-controllers.md`
- `game-architecture.md` › ADR-08, ADR-09; `docs/native/protocol-log.md`; `docs/playtests/tv-game-night.md`

## Dev Agent Record

### Completion Notes List

- **AC 1, 2:** done. The words and the button are in AC 1. Seen in Chromium at 667 × 375 (a picture was looked at: black screen, the two lines of text, "Back to start"; the settings gear of the start screen shows above it, as on the other notices).
- **AC 3:** done. No message of a normal room changed (`controller` and `tvRttMs` were only ever sent in a TV room).
- **AC 4:** done, row 21.
- **AC 5:** done, see the inventory.
- **AC 6:** done. In `tvSeatsRun.test.ts` each of the four seats aims at its zombie **where the TV draws it** and kills it (each seat's own kill count +1; the TV's picture of a zombie was never 1 m from the server's), every seat's shots are drawn, `predictor.stats.snaps` is 0 for all four up to the helicopter, and the TV's connection never got message 4.
- **AC 7:** done (B6), `RunRoom.tvPhones.test.ts` (three cases on old saves).
- **AC 8:** done. The plan (`docs/playtests/tv-game-night.md`) lists what to bring, how to pair by Bluetooth or cable, `/tv`, A / ✕ to sit, scan to sign in or B / ○ for guest; its answer page (`docs/playtests/tv-game-night/index.html`) keeps the tap buttons per line and "Copy answer" (32 lines; opened in Chromium, tapped, the copied text read).
- **Checks run (2026-12-30, 4-core cloud container, load 2 to 4):** `npm run gate:fast` green on the merged tree (803 files, 8248 tests; build + cheat scan). Slow, touched: all of `tools/tv` (6 test files), the six TV server suites, `tools/ci` (shard check), and the browser checks `tvSeatsDomLayout`, `tvSeatPanelsDomLayout`, `tvSignInDomLayout`, `savedGamesDomLayout`, `tvPhoneRefusedDomLayout`, `reconnectWiring`: all green. `tools/tv/tvSeatsRun.test.ts` ran 4 times in a row green after its last change. `tools/tv/tvBrowser.ts` (an adapted picture tool) was run once: four scripted seats, 1 to 4 views, no page error.
- **A red test on the way, with its cause (E8-A1):** the first version of the whole-run test failed "seat 0's own kill" 2 runs of 3. Cause found, not a flake: each seat aimed at the TV's NEAREST zombie, and the four survivors stand close, so a seat sometimes shot a neighbour's zombie. Fixed in the test (each seat aims at its own zombie, at the place the TV draws it).
- **Not verified:** real controllers, a real TV, a real phone (Safari); the other adapted picture tools (`tvEffects`, `tvDisplay`, `tvSound`, `tvSurvivors`) were typechecked but not run; a scripted seat's flame cone is not drawn in those tools (the TV draws a cone only for a seat it plays itself). No postgres test was run locally: no database code changed (CI's `postgres` job covers it).

### Notes for the merge

- **On top of master with 17.5b (PR #123) and 17.4 (PR #121, merged at `5be7b76`):** PR #124's diff is 17.6 alone. Conflicts resolved on the way: `main.ts` (imports), `connection.ts › joinSeat` (`seat` + 17.5b's `look`), `tools/tv/tvSeatsRig.ts` (the same), the golden digest.
- **One 17.5b test changed:** `tools/tv/tvSignIn.test.ts › the same account already sits in the room` joined that account's own phone into the TV room. A phone is refused now, so the first holder is another seat of that TV (the join carries `seat`). The rule under test (one account, one seat) is unchanged.
- **Protocol 21:** `docs/native/protocol-log.md` has the row. Clients and server must deploy together (as for every bump).
- **`balance.version` changes** (9 numbers removed from `controls.tv` and `controls.build`): `GOLDEN_DIGEST` in `packages/shared/src/zombies/carCorner.test.ts` is re-pinned. Another story that re-pins it (17.5b does) conflicts on that line: after the merge, run the test and pin what it prints.
- **`joinSeat` in `net/connection.ts`** now sends `seat`. Any story that changes a seat's join options must keep it, or its seats are refused with `tv_controllers`.
- **Tools that script players into a TV room** must join with `seat` (`screenKit.ts › seatOptions`, `tvStage.ts › tvSeatToken`).
- **Not for this story:** `sprint-status.yaml` is the main session's.

### File List

See the PR's file list (about 85 files; 33 deleted). New files: `apps/server/src/rooms/RunRoom.tvPhones.test.ts`, `tools/checks/tvPhoneRefusedDomLayout.test.ts`, `tools/tv/tvSeatsRun.test.ts`, this story file.

## Senior Developer Review (AI)

2026-12-30, fresh-agent review of PR #124 at `4169de4`: approve with fixes. No high, 1 medium, lows. The reviewer proved 4 seats under 150 ± 20 ms lag (12/12 kills on the TV's picture, 0 snaps, 0 drops), the stall recovery, the door in every phase and a hand-made client.

| # | Finding | What was done |
|---|---------|---------------|
| M1 | No lagged test left for a TV room (the phone rig's went with it) | **Fixed.** `startSeatsRig({ line: { rttMs, jitterMs } })` puts the TV page's line (its own connection and every seat's) through `lagLine.ts`. New case in `tools/tv/tvSeatsRun.test.ts`: the lobby and the first wave at 150 ± 20 ms; each seat kills its zombie where the TV draws it, 0 snaps, 0 inputs dropped as stale / late / out of order (about 7 s). The whole-run case 1 and this one share `firstWave`. The three 0 ms waits in `tvSeats.test.ts` were left as they are (that file runs at 0 ms only). |
| L2 | The door tested the live TV seat, which `closeSaved` drops a moment before the room closes | **Fixed.** The room keeps its TV's token hash for its life (`tvTokenHash`); the door is `this.tvRoom && auth.seatOfHash !== this.tvTokenHash`. A TV that is only away still takes its seats. Test: `RunRoom.tvPhones.test.ts › review L2` (red without the fix: "expected 'joined'"). |
| L3 | Dead client code in `lobbyStore.ts` | **Fixed.** `resumeRefused`, `resumeRefusedSeq`, the `lobby.resume_refused` listener and `resumeSaved` removed, and the stub in `savedGamesDomLayout.test.ts`. Kept: `resumeRefusedText` (the TV's seats use it for their own saved-games list, `main.ts` → `tvSeats`). |
| L4 | `queueInput` still returns the queued input; an alias; a blank line | **Partly.** The alias in `tvSurvivor.ts` and the blank line in `limits.ts`: fixed. `queueInput`'s return is **kept**: six cases of `RunRoom.screen.test.ts` read the view tick the room stamped through it (decision B4), and no other reader of a queued input exists; its comment now says only tests read it. |
| L5 | The seats rig's copy of the failure list lacked `tv_controllers` | **Fixed** by adding it. The game's list can't be imported there (`connection.ts` needs a browser: the tools typecheck fails); the comment says to keep both the same. |
| L6 | `joinSeat` read the device's token again at each join | **Fixed.** `connection.ts` keeps the token `createTv` / `rejoinTv` used, in memory (NR-1: no storage). Test: `connection.account.test.ts › review L6`. |
| L7 | "34 deleted" and the stale "#121 open" line | **Fixed** (33; #121 merged). |
| L1, L8 | Logged by the main session, no change | — |
| B8 | The small game code on the TV lobby | Stays; the main session asks the designer. |

**Re-review round 1 (of `756a5f5`):** clean; `queueInput`'s test-only return accepted. One test-only low, L-a: the lagged case passed even with the view stamp removed (each walker comes straight at its seat). **Fixed (test only):** the lagged case now wraps `queueInput` and expects every seat's input stamped with a known view tick behind the server's tick. Checked red with `onInput` passing `-1` ("seat 0: stamped: expected -1 to be greater than or equal to 0"), then the edit reverted. The rewind itself stays guarded by `RunRoom.screen.test.ts`.

## Change Log

- 2026-12-30: story written and built (builder session). Merged `story-17-4` (with master: 17.5b); PR #124.
- 2026-12-30: review fixes M1, L2, L3, L4 (part), L5, L6, L7.
- 2026-12-30: re-review L-a (test only).

## Main session close-out (2026-12-30)

- Full review at 4169de4: no high, 1 medium (no lagged test left for a TV room), 8 lows; proven on a real server: 4 seats at 150 +/- 20 ms, 12/12 kills on the TV's picture, 0 snaps, 0 drops; the door in every phase. Fix 756a5f5.
- Narrow re-review round 1: clean except one test-only low (L-a). Fix a639ba8 (test only).
- Main-session check of a639ba8: read the diff (the lagged case now asserts every seat input is stamped with a TV view tick behind the server's); CI green (gate + 10 jobs); merged as b4d3778b (PR #124).
- Logged in deferred-work.md: L1 (two phones joining at the same instant as a seat can lock the room for a moment), L8 (the gear over the notice), B8 (the small game code still on the TV lobby: the designer's call).
- Not verified: real controllers, a real TV, a real phone.
