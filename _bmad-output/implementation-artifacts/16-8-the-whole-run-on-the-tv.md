---
baseline_commit: f4ef804f
---

# Story 16.8: The whole run on the TV

Status: done

Read first: `epics.md` › Epic 16, stories `16-2` to `16-7` in this folder, `docs/art/tv-mode/index.html`, Epic 8's save and resume stories (8.3 to 8.6). The designer tests only at the end (16.9), so everything here is checked by us.

## Story

As a player, I want the end of a run to work on the TV too, so that we can play from the lobby to Results, and go on another evening.

## Acceptance criteria

1. **Finding it:** the start screen says how to play on a TV: "Play on a TV: open <address>/tv on the computer at the TV", with a button that opens it there and one that copies the address. It fits the smallest phone (568 × 320) and doesn't push Create or Join away. The address comes from the client's own helper beside `shareLink()` (NR-2).
2. **Down, out, dropped:** revive, waiting for the next wave and the 2-minute seat work as in a phone game, with 1, 2, 3 and 4 survivors left. An out or disconnected survivor gets no view of their own; when they come back they get one again. The last living survivor has the whole screen.
3. **Vote:** the choice is on the phone; the TV shows the votes and the result. A phone that drops during the vote, everyone out before it, and a tie follow today's rules.
4. **Extraction:** the film plays in one full view on the TV; the phones show nothing that asks for input. Everyone lands on Results.
5. **Results:** the wave, the players and their numbers on the TV, my own rewards on my phone. **Back to lobby** (host rules as today) keeps the room: same code, same TV, same phones, and a second run starts from there. The lobby on the TV shows who is in and the QR code again.
6. **Saving:** Save and quit from a phone, everyone leaving in a calm phase, the TV gone for good and a server restart all keep the run as today. The phones say so, and the TV opens a new room with a line that says so.
7. **Resuming on the TV:** in a TV room's lobby the host's phone lists its saved games (the same list as the start screen: title, age, an old city can't be resumed). A tap loads that run into this room: the TV and every phone show "Resuming · district · wave N". Saved players get their own survivor back, also when they joined before the tap. Today's rules for newcomers, bans, "busy" and "gone" hold.
8. The host can take the choice back in the lobby (the save is free again for anyone who owns it). It is also free when the room closes, when the host leaves for good before Start, and after a crash (today's boot rule).
9. A run saved in a TV room can be resumed in a phone game, and the other way round. Nobody gets anything twice and no save is lost or loaded in two rooms at once, whatever the order of taps, drops and answers.
10. A phone that opens `/j/<code>` of a TV room doesn't download the start page's city, street and effect pictures (`deferred-work.md`, 16.3).
11. Normal phone games are unchanged: lobby, resume from the start screen, Results, saves.

## Design notes

- Most of 2 to 6 should work already from 16.2 to 16.7. **First play the whole run with a real server, `/tv` and scripted phones, list what doesn't work, then fix that.** Don't rebuild what works.
- Today a save is claimed only when a room is made: `RunRoom.claimResume` from `onCreate`, by the account of the phone that creates it. On the TV the room exists first and the TV has no account (`checkAuth` refuses `resume` with `role: "screen"`; keep that). Suggested: a new message from the host's phone in the lobby, `lobby.resume { savedRunId }` (empty: take it back), that claims with that member's account. Share the claim, the migration and the refusals with `onCreate`; one path, not two.
- After the claim the members already in the lobby may sit in the wrong slots: a saved seat takes its own slot, a newcomer only one no saved seat holds (Story 8.6, `onJoin`). Decide what happens to a newcomer in a full resumed room and write it down: nobody is thrown out without a word, so prefer refusing the resume with a text.
- Asynchronous claim: Start, leaving, a host change, a second tap and the room closing can all happen while the database answers. Look at how `onLobbyCity` handles the same thing.
- **Protocol 20** if a message or a state field is added (`docs/native/protocol-log.md`, NR-3).
- `ui/StartScreen.tsx` has the saved list; share its row with the lobby.
- **Story 16.6 (the TV's display and sound) comes later** and owns: the TV's HUD plates, `TvScreen`'s look, the "RUN REWARDS / Saving…" card on the TV's Results, the scale jump when the film starts, "you are the host now", the sound. Here: plain and working, in the existing menu style. Name anything you find for it in the notes.
- `RepairPanel` is being fixed in another session at the same time (branch `fix-upgrade-double-tap`): don't touch it.

## Tests

- Real server with a TV and 1 to 4 controllers, one whole run each: to a wipe, to an extraction, Save and quit, then resumed; Back to lobby and a second run. Assert that waves really ran and that rewards were banked once.
- Resume: every row of AC 7 to 9, with the claim's answer held back while each of the other things happens; two rooms wanting one save; a save from a phone game on the TV and back; a banned player; a full lobby.
- Browser: `/tv` and two real controller pages through the vote, the film, Results, Back to lobby and a resume. Look at each screenshot, 568 × 320 with a notch included, longest names and districts.
- Normal rooms: today's resume, lobby and Results tests unchanged. Start screen pictures before and after.

## Out of scope

The TV's look and sound (16.6), the evening on a real TV (16.9).

## Tasks / Subtasks

- [x] T1 Play it through and list what is broken (AC 2 to 6)
- [x] T2 Fix those
- [x] T3 Resume in a TV room's lobby (AC 7, 8, 9)
- [x] T4 The start screen's way to the TV; no pictures for a controller (AC 1, 10; the pictures part is taken out again, review M1: AC 10 is waived)
- [x] T5 Tests and browser runs (all)

## Dev Agent Record

### T1: the whole run played before any change (real server, `/tv`, two real controller pages; and four scripted phones)

Worked already: the lobby (QR, code, players); a wave; down and "Being revived"; out ("Back after this wave"); 4 → 3 → 2 → 1 views as survivors go, the last living one with the whole screen; everyone back with a view in the build phase; a real page's drop ("reconnecting 1:56", "Bo is back"); the vote on the phones with votes and result on the TV (Stay goes on endless, a tie extracts); the film in one full view; Results on the TV and each phone's own rewards, not doubled; Back to lobby with the same code and the QR again; a second and a third run; Save and quit ("Run saved. Here is a new game." with a new code).

Broken:

1. Everyone leaves in a calm phase: the TV said "Everyone left", not that the run is saved (the room closed without waiting for the save).
2. The server stops in a run: the TV only said "Can't reach the server"; "your run is saved" was gone after the first retry, for good after "Try again" or the reload for a new version.
3. During the film the phones still showed Ping.
4. Missing: a resume on the TV (AC 7 to 9), the way to `/tv` (AC 1); controllers downloaded the city's pictures (AC 10; they still do, see Decisions).

Found later, by our own pages: the lobby pages didn't follow `resumeWave`, so a save taken back stayed "Resuming"; a seat change made a phone say "You are now the host"; the "Resuming" line was cut on a 568 × 320 phone with a notch. All fixed.

### Decisions

- **One path for a claim:** `RunRoom.openSave` (claim, migration, old city, trial restore, refusals) serves `onCreate` and the lobby. `run/lobbyResume.ts` runs the lobby's claims and releases one after the other: the latest tap wins, a claim nobody waits for any more is given back, and a late release can't free a run that this lobby claimed again. After the answer it checks again: same host, still in the lobby, not starting, not closing.
- **`lobby.resume` works in TV rooms only.** The server answers a refused Resume (`lobby.resume_refused`); a "Cancel resume" that comes too late, while Start runs, gets no answer: the run starts.
- **Nobody is thrown out for a resume:** if a newcomer would have no place, or somebody here was removed from that run, it is refused with their name ("There's no place for Eve in this saved game") and the save is free again.
- Players take their saved places at the tap (colour and place can change, Ready and host stay; a moved phone gets `run.joined` again). A newcomer keeps their place if no saved seat has it.
- Taking it back restores the district, city code and difficulty the host had picked and lifts the saved run's own bans; places stay as they are.
- **The save is freed when the host who opened it leaves before Start**, also with its other owners there (AC 8). In a phone game it stays as it was: when the last of its own seats leaves. New there too: also when the host removes that last one (it stayed claimed until the room closed).
- Start waits for a save being opened. If the resume goes while Start reads the players' progress, no run starts.
- A release that fails is tried three times; a claim whose answer was lost is released too. After a crash today's boot rule frees it.
- A room closing itself takes no more joins, so nobody lands in it while the last save is written.
- **On the host's phone the saved games take Share's place** (only in a TV room and only with a save): the TV has the QR code, and Copy still copies the link. While one is open the button is "Cancel resume". The sheet offers no Delete (an old city shows its text and can't be resumed; Delete stays on the start screen).
- The film on a phone shows only the health plate, the weapon, "You're flying out" and ☰. Phone games keep pings in the film (12.2 AC 3).
- **Start screen:** the TV line comes last, so Create and Join stay first. On screens up to 340 px high the title is 22 px and the gaps 3 px, so that everything still fits with one saved game (the 9.7g rule).
- **AC 10 is not met, waived by the main session (2026-12-26): a controller still downloads the 10 pictures**, as before this story. The first version held them back on a join link until `run.joined` (review M1): a run decides at its start which pictures it uses, so a phone game opened by a link could lose them for that run, or for the page's life. Taken out whole, as the review offered; back in `deferred-work.md` with what it needs.
- **Who a Remove means (review M2):** `PlayerState.who` is a number a person gets at the join and keeps when a saved game moves the seats. `host.remove` can carry it; if somebody else sits there by now the server does nothing. No Remove while a saved game is being opened. Protocol 20 has it.
- **"▾ More" on the start screen** stands a little right of the middle, between the labels of Progress and Settings: with the TV line under them it can show over that row (review L7).

### What was run

- `RunRoom.tvResume.test.ts` (20): AC 7 to 9 and each race with the claim's or the release's answer held back. `RunRoom.tvRunSim.test.ts` (6, slow project): whole runs with 1 to 4 phones to the extraction, Back to lobby, a wipe, rewards once each; tie, stay, one alive before the vote.
- `tools/tv/tvWholeRun.ts` (parts `extract,wipe,save,resume,normal,stop`), `tvSurvivors.ts`, `tvMenus.ts`: real pages in Chromium, every picture looked at, 568 × 320 with 44 / 21 insets included.
- After the review: `RunRoom.tvResume.test.ts` (28), `RunRoom.tvRunSim.test.ts` (7), `lobbyResume.test.ts`, `tools/bots/controllersWholeRun.test.ts` (two phones shoot wave 1 down with their own bullets, vote, fly out, rewards once), `tools/checks/savedGamesDomLayout.test.ts` (6, real browser).
- `tools/tv/tvLinks.ts` (parts `links`, `film`, `refusals`), pictures looked at: all 10 picture sheets are in for a page loaded again in a run by its link, a late join by link, a dead link then Practice solo, and a phone that leaves a TV room then plays solo; a phone's line dropping in the film ("Bo · reconnecting" on the TV and the other phone, back before the end, Results on all three); both name refusals at 568 × 320 with a 16-letter name of the widest letter, on one line.

### Not verified

- Real phones and a real TV (16.9). Safari. The page's reload for a new version (only its note has a unit test).

### Notes for the merge

- **Protocol 20** (row in `docs/native/protocol-log.md`; it restarts the 14-day gate). No migration.
- `PLAYERS_GONE_SAVED_MESSAGE` is what a TV gets when everyone leaves in a calm phase; the 16.2 test expects it now.
- `RepairPanel` untouched.

### Notes for Story 16.6

- The TV's vote shows dead grey EXTRACT / STAY buttons and very small text; the TV shows ☰ in a run and "Report a problem" on Results; the "RUN REWARDS / Saving…" card stays there for good.
- The TV's Results are phone sized; names overlap the revive ring when two survivors stand close.
- `TvScreen` has a plain "Resuming · district · wave N" line over the players; the line about the last game hides meanwhile.
- A phone lobby at 568 × 320 with a notch cuts the district button to "N… / D…" (from before; only the "Resuming" line is fixed here).

### File List

- `_bmad-output/implementation-artifacts/16-8-the-whole-run-on-the-tv.md`
- `_bmad-output/implementation-artifacts/deferred-work.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/client/src/controller/ControllerGame.test.ts`
- `apps/client/src/controller/ControllerGame.ts`
- `apps/client/src/main.ts`
- `apps/client/src/net/connection.ts`
- `apps/client/src/net/fakeRoom.ts`
- `apps/client/src/net/lobbyStore.test.ts`
- `apps/client/src/net/lobbyStore.ts`
- `apps/client/src/net/tvPage.test.ts`
- `apps/client/src/net/tvPage.ts`
- `apps/client/src/net/tvReloadStore.ts`
- `apps/client/src/ui/LobbyScreen.tsx`
- `apps/client/src/ui/SavedRunRow.tsx` (new)
- `apps/client/src/ui/StartScreen.tsx`
- `apps/client/src/ui/TvSaves.tsx` (new)
- `apps/client/src/ui/TvScreen.tsx`
- `apps/client/src/ui/hostToast.test.ts`
- `apps/client/src/ui/hostToast.ts`
- `apps/client/src/ui/lobbyWiring.test.ts`
- `apps/client/src/ui/InRunMenu.tsx`
- `apps/client/src/ui/menuItems.ts`
- `apps/client/src/ui/overlay.css`
- `apps/client/src/ui/scrollCue.ts`
- `apps/client/src/ui/share.test.ts`
- `apps/client/src/ui/share.ts`
- `apps/client/src/ui/tvSaves.test.ts` (new)
- `apps/server/src/db/testQueries.ts`
- `apps/server/src/net/messageGuard.ts`
- `apps/server/src/rooms/RunRoom.screenAway.test.ts`
- `apps/server/src/rooms/RunRoom.ts`
- `apps/server/src/rooms/RunRoom.tvResume.test.ts` (new)
- `apps/server/src/rooms/RunRoom.tvRunSim.test.ts` (new)
- `apps/server/src/rooms/schema/RunState.ts`
- `apps/server/src/rooms/screenSeat.ts`
- `apps/server/src/run/lobby.ts`
- `apps/server/src/run/lobbyResume.test.ts` (new)
- `apps/server/src/run/lobbyResume.ts` (new)
- `docs/native/protocol-log.md`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/stateView.ts`
- `tools/bots/controllerPhone.ts`
- `tools/bots/controllersWholeRun.test.ts` (new)
- `tools/checks/controllerDomLayout.test.ts`
- `tools/checks/lateJoinHostWiring.test.ts`
- `tools/checks/menusP1DomLayout.test.ts`
- `tools/checks/playersMenuDomLayout.test.ts`
- `tools/checks/reconnectWiring.test.ts`
- `tools/checks/savedGamesDomLayout.test.ts` (new)
- `tools/ci/timings.json`
- `tools/tv/pagesRig.ts`
- `tools/tv/tvLinks.ts` (new)
- `tools/tv/tvMenus.ts` (new)
- `tools/tv/tvSurvivors.ts` (new)
- `tools/tv/tvWholeRun.ts` (new)

## Senior Developer Review (AI)

2026-12-26, fresh agent on 8b1d53f. Outcome: **changes requested** (0 high, 4 medium, 9 low). All 13 held up against the code; all fixed. Each behaviour fix has a test that was run on the old code and failed there.

- [x] **M1** Phone games opened by a join link lose the effect and city pictures (four ways). Fix: the picture gate is out, the start screen loads as on master; AC 10 back to deferred work. Test: a join link asks for the same pictures as the start page, before any join; a to d looked at in Chromium. (f9b12c7)
- [x] **M2** The host could remove and ban the wrong player around a Resume. Fix: `who` (see Decisions), the question closes when that person sits elsewhere, no Remove while a claim is open. (4407ecc)
- [x] **M3** "You are now the host" missing when the player who opened the save leaves. Fix: only a save that opens starts the watch again, not one that goes. (7f47475)
- [x] **M4** A guest's open district sheet got stuck when the host resumed. Fix: it closes. (7f47475)
- [x] **L1** A finished run was listed again after Back to lobby. Fix: forgotten when its run starts. (5745b4d)
- [x] **L2** With everyone gone the World ran on while the last save was written. Fix: no steps while closing. (657e70e)
- [x] **L3** After the phone's 10 s without an answer the server still waited, and the save could open by itself. Fix: the phone takes the tap back. (5745b4d)
- [x] **L4** Taking save B back lifted bans that came from save A, played before. Fix: a ban knows its run. (657e70e)
- [x] **L5** A host who joined while the account server was down was told "no longer available". Fix: "Couldn't open the saved game" (`save_unavailable`). (657e70e)
- [x] **L6** "Cancel resume" while Start was loading opened the sheet with an error, also over the district sheet. Fix: no answer to a late cancel; the saved games' sheet closes the district sheet. (657e70e, 7f47475)
- [x] **L7** The TV line could be under the fold without "▾ More". Fix: the cue follows the TV line, and moved off the "Progress" label. (eab8c7a)
- [x] **L8** A throw while a run is taken left the save claimed. Fix: undone, given back, said. (657e70e)
- [x] **L9** Tests and text: a fought wave in a whole run, a drop in the vote, the save freed when the host removes its last player, the difficulty back, the toast; T1 item 3, the "every refused tap" line, the File List and the comment in `onStart` corrected. (dcf213a, 657e70e and this file)

### Re-review, round 1 (2026-12-26, on 74da2e8): **approved**, two lows and three nits

- [x] **R1** (low, from Story 8.3) The in-run menu's Remove sent no `who`: a late joiner leaves, another joins into the place, and the wrong one was removed and banned. Fix: the menu remembers `who` at the tap and sends it; none for a player who left the run. Tests: the real menu in a browser (failed on the old code) and the race at the room.
- [x] **R2** (low) "▾ More" was missing with most of the TV line cut off. Fix: the line's middle counts, not its top. Compared at 7 sizes, 0 to 3 saves, with and without the insets: it now also shows at 600 × 340, 640 × 360 and 800 × 360 with 2 saves and the insets, and at 568 × 320 with 2 and 844 × 390 with 3 saves without them; nowhere else. The chip follows no other row.
- [x] **N1, N2** in `deferred-work.md`. **N3** (some commits in between don't build alone): noted.

## Change Log

- 2026-12-26: built (T1 to T5), protocol 20.
- 2026-12-26: addressed code review findings, 13 items resolved. AC 10 taken out (not met), `who` added to protocol 20.
- 2026-12-26: re-review round 1 approved; R1 and R2 fixed, AC 10 waived.

Final commit `c4c0612b` (R1, R2, records): read by the main session, nothing else changed; CI `gate` green. Merged as `7960af6b` (PR #109).
