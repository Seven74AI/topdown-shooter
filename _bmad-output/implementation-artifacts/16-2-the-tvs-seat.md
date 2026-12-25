---
baseline_commit: ebf33d55
---

# Story 16.2: The TV's seat

Status: ready-for-dev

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
