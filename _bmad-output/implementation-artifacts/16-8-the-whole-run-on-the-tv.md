---
baseline_commit: f4ef804f
---

# Story 16.8: The whole run on the TV

Status: ready-for-dev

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

- [ ] T1 Play it through and list what is broken (AC 2 to 6)
- [ ] T2 Fix those
- [ ] T3 Resume in a TV room's lobby (AC 7, 8, 9)
- [ ] T4 The start screen's way to the TV; no pictures for a controller (AC 1, 10)
- [ ] T5 Tests and browser runs (all)

## Dev Agent Record
