---
baseline_commit: ebf33d55
---

# Story 16.2: The TV's seat

Status: done

Read first: `epics.md` › Epic 16, `sprint-change-proposal-2026-12-25-tv-mode.md`, `docs/art/tv-mode/spike/report.md`, ADR-08. The designer tests only at the end (16.9): never leave a step waiting for them.

## Story

As a player, I want to open the game on the TV and see a code to scan, so that my friends can join without typing.

## Acceptance criteria

1. **TV page.** `/tv` opens a TV room and shows a QR code of the room's join link, the 4-letter code, and who has joined (name, colour, Ready). The link comes from `shareLink()` (NR-2). Plain layout in the existing menu style; the designed look is 16.6.
2. **Screen seat.** The TV has no survivor, no slot, no name in the player list. It is never host, never votes, never readies, is not counted by Start, the vote, waves scaling, rewards, saves or run stats. Four phones can still join. The first phone in is host.
3. **One TV per room,** set when the room is created. A normal room refuses a screen; a second screen in a TV room is refused, except the same device coming back, which takes the seat over.
4. **The TV sees everything:** state, every event whatever the place, and every living zombie, not one player's view.
5. **Phones in a TV room are controllers:** the server tells them so when they join and sends them no horde frames. Everything else works as for a player today.
6. **Input forwarding.** Each accepted controller input reaches the TV at once, not at the next tick, with the slot and the input as the server queued it. Only validated, not rate-dropped, not stale inputs are forwarded.
7. **Shots use the TV's picture.** The TV reports the tick it draws; a controller's input has no view tick of its own and takes the TV's newest one, under today's rewind cap. No TV report: the rule for an input without a view tick.
8. **The TV goes away.** In a run, the fight freezes while the TV is gone, for up to 2 minutes, with the same 3-2-1 when it is back. After 2 minutes the run ends by the rules for a run nobody is connected to (kept in a build phase or vote, lost mid-wave). In the lobby the room waits 2 minutes, then closes. A reload of `/tv` returns to the same room.
9. **Phones all gone, TV still there:** today's rules for "nobody connected" apply; the TV alone never keeps a run alive past them.
10. **No change without a TV:** a normal room sends the same bytes, limits and refusals as before, except the protocol number.
11. Protocol bump logged in `docs/native/protocol-log.md` (NR-3): take the next free number when merging.

## Design notes (from the code at ebf33d55)

- **Keep the TV out of `RunRoom.members`.** About 80 places loop over it as "the players" (host, ready, vote, rewards, saves, holds), and every message handler already ignores a client that is not a member. Give the room its own `screen` field instead. Check each `this.clients` loop (`sendHorde`, the events flush, ping, shutdown) and each `members.size === 0` test (AC 8, 9).
- `joinOptionsSchema` is strict: add an optional role (`screen`). `name` and `guestToken` stay required; the TV sends a fixed name, and its token hash is what recognises it on a reload. Don't save a display name or an account for it.
- `maxClients` is set in three places (create, start, back to lobby): one more in a TV room, all three. With the extra place a fifth phone reaches `join()`: refuse it with `run_full`; the "unreachable" branch there is no longer unreachable.
- `viewTargetFor` returns nothing for the TV: add an "everything" path in the horde encoder. 150 zombies × 9 bytes × 20/s is about 27 KB/s before deltas; measure it.
- The TV must ack ticks (slow-line skip, Story 8.13) and report its drawn tick: one small binary message, validated like the input, with its own guard bucket.
- Forwarding: one small binary message per input, sent from `onInput`. Story 8.11 sends one write per tick on purpose; this is the exception, to the TV only.
- Freeze: reuse the 8.1 freeze (`onTick` stops stepping), don't add a second one.
- The QR code: no runtime service. A small exact-pinned dependency or own code; test that a decoder reads it back.
- Caddy already serves `index.html` for `/tv`; route it next to `parseJoinPath` in `net/route.ts`.
- Until 16.3 and 16.4, a phone in a TV room shows today's game screen without zombies and the TV shows today's single camera on the lowest living slot. **Nothing in the menus links to `/tv` before 16.8.**

## Tests

- Room tests for every AC, with real clients. The start, vote, host, rewards and save tests run once with a TV in the room and give the same results as without.
- A TV and 4 phones; a fifth phone; a second TV; a TV in a normal room; an old client.
- TV drop and return in lobby, build, wave, vote and Results; TV gone 2 minutes; phones gone while the TV stays.
- Exploits: a screen sending inputs, Start, votes, cheats; a phone claiming to be the screen; flooded or forged drawn ticks (future, NaN, going back).
- Forwarding: arrives before the next patch; the order holds; a flooding phone can't flood the TV.
- AC 10: byte comparison of a normal room's horde and event frames before and after.
- One real browser check of `/tv`: the QR decodes to the join link and a joined phone shows up.

## Out of scope

Controller screen (16.3), split and prediction (16.4), look and sound (16.6), save and resume from a TV room (16.8).

## Tasks / Subtasks

- [x] Wire: `role: "screen"` in the join, `controller` in `run.joined`, `screen.joined`, `screen_taken`, the TV's binary report and the forwarded input; protocol 17 logged (AC 2, 3, 5, 6, 7, 11)
- [x] Room: the TV's own seat outside `members`, one per room, takeover by the same device (AC 2, 3)
- [x] The TV gets every zombie and event; phones in a TV room get no horde frames (AC 4, 5)
- [x] Forwarding from `onInput`, and the TV's drawn tick on a controller's shots (AC 6, 7)
- [x] The TV goes away, the TV is gone for good, the phones are gone (AC 8, 9)
- [x] `/tv`: QR code, code, players, reload into the same room; the TV watches the run (AC 1, 8)
- [x] Byte comparison of a normal room before and after (AC 10); browser check (AC 1)

## Dev Agent Record

### Decisions (small ones, taken by the builder)

- **Places:** a TV room has `maxClients` + 2, not + 1: the TV, and one spare so that a reloading TV gets in while its old socket still counts. A fifth phone gets `run_full`.
- **Refusals:** a screen in a normal room and a `resume` as a screen get `invalid_options`; a second TV gets `screen_taken`. The same device joining a TV room without the role is a player.
- **The TV's report** (10 bytes, once per 50 ms, at most 25 per second) also carries the ack and send time of Story 8.13. A tick in the future or going back is ignored. It is forgotten when a TV attaches and when a run starts. When a TV stops reporting, its tick is held at `STALE_INPUT_TICKS` behind, so a phone's inputs never count as late because of the TV.
- **TV gone for good:** build phase or vote: saved. Mid-wave: lost, the phones see Results, and the room closes later if the TV stays away. If the save fails the run ends as lost. During the extraction the room waits for Results first (the run is already won). Start pressed while the TV is away starts frozen.
- **Phones all gone outside the lobby:** the room closes at once after the usual save or loss, and the TV opens a new room with "Everyone left" over the code. In the lobby the room and its code stay.
- **`/tv` page:** its seat has its own sessionStorage key (`tvSeatStore`, NR-1), apart from a phone's. A failed opening is tried again every 10 s. If the same device opens the seat in another tab, the old tab says so and offers "Use this screen". Results on the TV have no "Back to lobby": a phone does it.
- **A phone in a frozen TV room** reads "Paused: waiting for the TV", then "Get ready" with the 3-2-1.
- **The TV's view of a run** is the mirror of a player who is out: `NetSimHost` keeps a stand-in that is never drawn or counted, and today's spectator camera follows the lowest standing slot. Story 16.4 replaces it.
- **Leave in the TV's ☰ menu** goes to the start screen; the room then waits its 2 minutes as for any TV that is gone.

### Dependencies

- `qrcode-generator` 2.0.4 (MIT, no dependencies; loaded only on `/tv`) and, for tests only, `jsqr` 1.4.0 as an independent decoder.

### Measured

- **AC 10:** one scripted normal room (2 players, fixed seeds, 918 ticks to the end of wave 1, 2 kills) on commit 3879ca7 and on this story: 1,836 horde frames (36,120 bytes) and 249 events, same SHA-256 for both streams (`acbfd645d9a18171…`, `789f1d32cae9cd33…`). The script was temporary and is not in the repo; the total bytes sent also hold clock-dependent pings and are not compared.
- **AC 4:** 150 walkers for 10 s: 4.2 KB/s of horde frames to the TV, against 3.2 KB/s to one phone in a normal room (the note's upper bound was 27).
- **Browser** (Chromium, Vite dev server and a real game server): the QR code in a screenshot decodes to `/j/<code>` of that room; two phones that opened the decoded link show up with name, colour and Ready; a reload of `/tv` in the lobby and in a build phase returns to the same room; the TV shows the build phase and the wave with its zombies; a second tab takes the seat over; after everyone left, a new room.

### Not verified

- No real TV, TV browser or phone camera: the QR code was read from a screenshot by a decoder.
- The dev server's database didn't start in the browser check, so "Run saved" on the TV page was only tested on the server side (PGlite) and in `tvPage.test.ts`.
- A TV on a loaded machine can stall while the city is built, long enough for its socket to drop; the room then freezes and the 3-2-1 runs at the start of the run (seen once, with the full test suite running beside it). It recovers by itself in under a second plus the 3-2-1.

### Checks

- `npm run gate:fast` on c4005ba (the last code commit): green (typecheck, lint, 7,587 unit tests, build and cheat scan).
- Slow project, `tools/bots`, `tools/netsim`, `tools/netaudit` and `tools/checks` on the same commit: 553 tests green.

- After the review fixes, on 0bc198f3: `npm run gate:fast` green (7,608 unit tests), the same slow areas green (553 tests), and AC 10's byte comparison gives the same two SHA-256.
- The review fixes were not looked at in a browser: M1, M4, M5 and L6 are checked by tests only.

## Senior Developer Review (AI)

2026-12-25, independent review of bc6898d (a fresh session). Outcome: **changes needed**; 0 high, 5 medium, 9 low. Each finding was checked against the code first. A narrow re-review of M1, M2, M3, M5 and the behaviour-changing lows follows.

| Finding | What was done | Commit |
| --- | --- | --- |
| **M1** A TV cut within 5 s of joining, in the lobby or on Results, opened a new room and left the phones behind | Fixed: when the SDK gives up, a TV takes its seat back by its device in every phase (`lobbyStore.ts`). Phones are unchanged | fb273125 |
| **M2** What the phones bought, and their Ready, didn't show until the resume | Fixed: a TV room syncs its state while it is frozen; the World still waits | 358608ed |
| **M3** Swap and consumable presses made in the freeze fired at the resume | Fixed, in another way than suggested: `RunController.discardQueued` at the end of the 3-2-1. `resetInputs` would also set the acknowledged number back to 0 and accept any next number; this keeps both going and drops only the inputs | 358608ed |
| **M4** The TV's stand-in was a voter chip ("You") | Fixed in `collectVoter`. Guarded by a source check (`votePollWiring.test.ts`), not seen in a browser | 377e8a6a |
| **M5** The TV couldn't notice a silent line outside a run | Fixed on both sides: a TV room pings in every phase, and a TV's watchdog runs in every phase | 5697d6b6 (server), fb273125 (client) |
| **L1** Zombies at 10 Hz to the TV | **Not a defect; no code change.** The game makes its encoder with `HORDE_NEAR_M` = Infinity, so `tFar` compares Infinity > Infinity, which is false: the TV already gets 20 Hz. Measured again with the suggested change in place: the same 4.2 KB/s. A test now checks every zombie's place on every tick. It would matter only if the far rule were switched on | 993f7797 (test) |
| **L2** Tests that claimed more than they checked | The TV's vote is sent in a real vote; its Save and quit and its cheat go to a room with a database, from an admin's device. The reload runs in the vote too. Mid-wave: the Supplies, the rewards message and the TV's return to Results. The save row is checked to be there before it is checked to be gone. New: the TV dropping on Results | 5697d6b6, 993f7797 |
| **L3** A failed save could leave a room without a TV and without a clock, or end the run of a TV that had come back and gone again | Fixed in `endRunWithoutScreen` | 3760c14d |
| **L4** Phones leaving during that save, or during Save and quit, started a second save | Fixed: whoever leaves waits for the save being written (`savingNow`). For Save and quit this applies to normal rooms too, only in that race | 3760c14d |
| **L5** The 3-2-1 ran while the save was still being written | Fixed: it starts once the save has failed | 3760c14d |
| **L6** The TV page needed a hand for a new version | Fixed: one automatic reload, remembered in `tvReloadStore.ts` (NR-1); if that didn't help, the button. A page that opens a room may do it again later | 014f9ee5 |
| **L7** The TV's device didn't count as "in a room" | Fixed in the room's device reader, also while the TV is away | 5697d6b6 |
| **L8** The "reconnecting m:ss" clock stands still in a freeze | Not fixed, as asked: `deferred-work.md`, owner 16.3 | records |
| **L9** Records | File List completed, protocol 17 dated, the spike line of 16.1 in `epics.md` corrected | records |

0bc198f3 changes only the shape of the M2 and L4 code and the wiring checks of L6 and L7, after the gate's source checks failed on them.

The new behaviour tests of M1 to M5 and L3 to L7 were run against the code before the fixes, and failed there.

## Notes for the merge

- **Protocol 17** is the next free number after 16 (15.8 rope pair). If another story lands a bump first, renumber `NET_PROTOCOL_VERSION`, the log's row and "next free".
- **15.8 part B:** `hordeEncoder.ts` changes are small: two constants (`EVERYWHERE`, `WHOLE_WORLD`) and one line in `collect`.
- The Epic 16 planning documents come to master with this PR.
- For 16.3: `run.joined.controller` is `true` for a phone in a TV room (`lobbyStore.joinedInfo()`). For 16.4: the TV already receives `BYTES.INPUT_FORWARDED`; `lobbyStore` has a listener for it that does nothing.

## File List

New:

- `_bmad-output/implementation-artifacts/16-2-the-tvs-seat.md`
- `_bmad-output/planning-artifacts/sprint-change-proposal-2026-12-25-tv-mode.md` (the Epic 16 planning, not this story's build)
- `apps/client/src/net/qr.test.ts`
- `apps/client/src/net/qr.ts`
- `apps/client/src/net/tvPage.test.ts`
- `apps/client/src/net/tvPage.ts`
- `apps/client/src/net/tvReloadStore.ts`
- `apps/client/src/sim/NetSimHost.screen.test.ts`
- `apps/client/src/ui/TvScreen.tsx`
- `apps/server/src/rooms/RunRoom.screen.test.ts`
- `apps/server/src/rooms/RunRoom.screenAway.test.ts`
- `apps/server/src/rooms/screenSeat.ts`
- `apps/server/src/test/screenKit.ts`
- `docs/art/tv-mode/index.html` (the Epic 16 planning, not this story's build)
- `docs/art/tv-mode/spike/delay.ts` (the Epic 16 planning, not this story's build)
- `docs/art/tv-mode/spike/report.md` (the Epic 16 planning, not this story's build)
- `docs/art/tv-mode/spike/views.cjs` (the Epic 16 planning, not this story's build)
- `packages/shared/src/net/screen.test.ts`
- `packages/shared/src/net/screen.ts`

Changed:

- `_bmad-output/implementation-artifacts/deferred-work.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (the Epic 16 block and the 16.2 line)
- `_bmad-output/planning-artifacts/epics.md` (the Epic 16 planning, not this story's build)
- `_bmad-output/planning-artifacts/game-architecture.md` (the Epic 16 planning, not this story's build)
- `_bmad-output/planning-artifacts/gdds/gdd-topdown-shooter-2026-11-21/decision-log.md` (the Epic 16 planning, not this story's build)
- `_bmad-output/planning-artifacts/gdds/gdd-topdown-shooter-2026-11-21/gdd.md` (the Epic 16 planning, not this story's build)
- `apps/client/package.json`
- `apps/client/src/main.ts`
- `apps/client/src/net/connection.ts`
- `apps/client/src/net/joinErrors.ts`
- `apps/client/src/net/linkMonitor.ts`
- `apps/client/src/net/lobbyStore.reconnect.test.ts`
- `apps/client/src/net/lobbyStore.ts`
- `apps/client/src/net/route.test.ts`
- `apps/client/src/net/route.ts`
- `apps/client/src/net/seatStore.ts`
- `apps/client/src/net/session.ts`
- `apps/client/src/scenes/BootScene.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/sim/NetSimHost.ts`
- `apps/client/src/ui/App.tsx`
- `apps/client/src/ui/ConnectionOverlay.tsx`
- `apps/client/src/ui/ResultsScreen.tsx`
- `apps/client/src/ui/accountModel.ts`
- `apps/client/src/ui/connectionModel.test.ts`
- `apps/client/src/ui/connectionModel.ts`
- `apps/client/src/ui/overlay.css`
- `apps/client/src/ui/uiState.ts`
- `apps/server/src/net/hordeEncoder.test.ts`
- `apps/server/src/net/hordeEncoder.ts`
- `apps/server/src/net/limits.ts`
- `apps/server/src/net/messageGuard.ts`
- `apps/server/src/rooms/RunRoom.patch.test.ts`
- `apps/server/src/rooms/RunRoom.ts`
- `apps/server/src/run/RunController.ts`
- `docs/native/protocol-log.md`
- `package-lock.json`
- `package.json`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `tools/checks/reconnectWiring.test.ts`
- `tools/checks/votePollWiring.test.ts`

## Change Log

- 2026-12-25: built; ready for review.
- 2026-12-25: review findings addressed (12 fixed, L1 no defect, L8 deferred); ready for the re-review.

## Main session close-out (2026-12-25)

- Narrow re-review round 1 on 8a24a427: APPROVE, one new low (N1, looks only → 16.6, `deferred-work.md`). M3, M5, M1, M2 and L4 probed with real clients, M1, M4 and L6 in Chromium. L1 withdrawn by the reviewer: not a defect.
- Merged as 8ba4c7f (PR #103). For 16.4: inputs sent during a freeze are forwarded but never applied.
- Not verified: a real TV or phone (16.9), the full 2-minute wait.
