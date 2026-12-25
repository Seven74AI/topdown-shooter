# Sprint change proposal: TV mode, one screen and phones as controllers (2026-12-25)

**Trigger:** a new requirement from the designer (2026-12-25): "I'd like to make a mode where a tv is the screen and player use their phone to login and then as controller to move on the TV. Up to 4 players.", then "We can make a dynamic split screen".
**Mode:** batch. **Scope:** moderate (a new epic, one spike first). **Status: PICKED 2026-12-25** (SP B, PH A, BD A, MX A, DV A). WH was not picked; the designer wrote "I'll test when everything is done". The planning files are edited on branch `claude/intelligent-mayer-357373`; the start date is still to confirm.
**Picks page (playable):** `docs/art/tv-mode/index.html`.

## 1. Issue summary

Today every player needs the game on their own screen. The designer wants a sofa version: the TV shows the fight, and 1 to 4 phones log in and act as controllers. The GDD rules this out today: "online co-op, 2–4 players, each on their own device. No local split-screen" and "each player's camera follows them".

| # | Finding in the code | Where | Effect |
| --- | --- | --- | --- |
| T1 | The server already runs the fight; a phone sends an 18-byte input per tick | `packages/shared/src/net/input.ts`, ADR-01 | A controller phone needs no new fight rules |
| T2 | Every client in a room is a member with a player seat, and the room locks at 4 | `RunRoom.ts` (`onJoin`, `maxClients = MAX_PLAYERS`, reset in two more places) | The TV needs its own kind of seat: no survivor, not host, no vote, not counted as a player |
| T3 | A client gets the zombies in one 24 × 13.5 m view (+ 4 m) around its own player | `net/interest.ts`, `RunRoom.sendHorde` | The TV needs them for all its views. Simplest: send it every living zombie (150 cap) |
| T4 | Shots are judged against what the shooter's screen showed (`viewTick`) | `combat/rewind.ts`, Story 2.12 | A controller shows no fight: its shots must use the TV's view tick |
| T5 | Only your own survivor is drawn at once; others are drawn 100–250 ms late | `net/adaptiveDelay.ts`, architecture › Netcode | On the TV everyone is an "other": **delay is the main risk** |
| T6 | `GameScene` and `HudScene` (about 3,100 lines each) assume one camera and one local player; darkness and fog too | `scenes/`, `render/fog/screenFog.ts` | Split views are the largest piece of work |
| T7 | Reconnect (120 s), guest and account login, looks, unlocks, room codes and `/j/<code>` links exist | Epics 2, 7, 8 | Reused as they are |

## 2. Impact analysis

- **Epic 15:** no change; 15.8 finishes first.
- **New Epic 16, TV mode** (stories in §4). Each protocol change restarts Epic 13's 14-day gate.
- **Epic 10 (10.9, v1):** depends on pick WH. A = v1 comes later; B = no change.
- **Epic 13 (iOS):** follow NR-1 to NR-3. A controller screen can later live in the app.
- **GDD:** Mode, Camera and Platform lines change after approval.
- **Architecture:** a new ADR (screen seat, controller seats, split views).
- **Balance:** no fight numbers change. Views are smaller when split, so spawn fairness (6 m minimum distance) is checked in play.

## 3. Recommended approach

**Direct adjustment:** a new epic on the same server and the same rules, with a spike as a go / no-go. Nothing is rolled back.

Rejected: one camera with a limit on how far players may separate (replaced by the designer's dynamic split; it would have needed a new movement rule); running the fight on the TV itself (a second kind of server, and progress could no longer be trusted).

**Dynamic split, first values:** together, one view 24 to 36 m wide. When the group no longer fits, the TV splits into 2, 3 or 4 views at the 36 m scale: a half shows about 18 × 20 m, a quarter about 18 × 10 m. The dividing line is diagonal (SP B): it turns so that each view lies on the side where its players really are. Friends who fit in one view share it. Views join again only at 80 % of the splitting distance, so the picture doesn't flicker between the two.

**Go / no-go (16.1):** at most 150 ms from thumb to picture without the TV's own delay, and a steady 60 FPS with four views, 150 zombies and blackout on the computer plugged into the TV. Both are proposed targets; nothing has been measured yet. The designer tests only at the end, so 16.1 measures the delay by machine. The cloud container has no graphics card, so the frame rate there is only a comparison (4 views against 1); the real number waits for the designer's computer. Because of that, straight splits are kept as a fallback layout in 16.4.

## 4. Changes

### Picks

| Code | Question | Recommended | Other | Designer |
| --- | --- | --- | --- | --- |
| SP | Split style | A straight | B diagonal | **B** |
| PH | Phone in a wave | A sticks and my own stats | B sticks only | **A** |
| BD | Shop and building | A shop on the phone, place on the TV | B everything on the phone | **A** |
| MX | Who plays together | A everyone in the room | B TV plus friends online | **A** |
| DV | What must run the TV first | A a computer plugged into the TV | B the TV's own browser | **A** |
| WH | When | A test now, build after Epic 15 | B test now, build after v1 | not picked |

### Epic 16 stories (summary; full text in `epics.md`)

| Story | What |
| --- | --- |
| 16.1 | Spike, branch only: thumb-to-picture delay and frame rate with 1, 2 and 4 views on a real screen; a list of TV browsers that work. Report and go / no-go, decided without the designer (they test at the end) |
| 16.2 | The TV's seat: a TV page opens a room, shows a QR and a code, has no survivor, never becomes host, never votes, and comes back after a reload |
| 16.3 | Phones as controllers: join, name, look, Ready, sticks, swap, consumable, ping, own stats; the screen stays awake |
| 16.4 | Dynamic split: grouping, layouts, joining again, arrows to friends in other views |
| 16.5 | Darkness, fog, rain and effects right in every view, within the frame budget |
| 16.6 | TV display and sound: wave, health bars, boss bar, events; one sound mix for several views |
| 16.7 | Shop and building: cards on the phone, the building placed on the TV with the stick |
| 16.8 | The rest of a run: downed and revive, vote on the phone, extraction, Results, drops of a phone or of the TV |
| 16.9 | A game night on a real TV with 2 and 4 players, then tuning |

Order: 16.1 → 16.2 → (16.3 ∥ 16.4) → 16.5 → (16.6 ∥ 16.7) → 16.8 → 16.9.

### GDD

- OLD: "online co-op, 2–4 players, each on their own device. No local split-screen."
- NEW: "online co-op, 2–4 players, each on their own device; or **TV mode**: 1–4 phones as controllers for one shared screen with a dynamic split."
- Camera line, add: "In TV mode, players who are close share a view and the screen splits when they separate."

## 5. Handoff

- **Designer:** say when the build starts; test on a real TV at the end (16.9).
- **Main session:** `gds-create-story` for 16.1, then the story loop.
- **Success:** four people join by scanning, play a full 10-wave run on one TV, and nobody complains about delay.

## Checklist record

1.1 N/A (no triggering story) · 1.2–1.3 done · 2.1–2.5 done (start waits for WH) · 3.1–3.4 done · 4.1 direct adjustment viable · 4.2 rollback not needed · 4.3 v1 scope waits for WH · 5 done · 6 picks recorded, start waits for the designer.
