---
baseline_commit: df459d28b2bf7a6eb461b6576675420b9401b6d7
---

# Story 15.4: Stalker

Status: in-progress

**Gate: 15.3 Looter is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review). May be built beside 15.5.

## Story

As a team, I want a zombie somebody has to keep watching, so that we cover each other.

## Acceptance criteria

1. 80 HP, one alive at a time.
2. **Watched** = a standing player within 12 m has it within 35° either side of where they aim, and a bullet could fly from them to it. Then it stands frozen: no step, no breath, no push. Bullets hurt it.
3. **Not watched** = it runs at 5 m/s along the usual way to the nearest player.
4. **Hits** for 30: arms open for 0.55 s, then the blow (designer's choice 15; 0.25 s at first: on a slow line 19 of 200 players who had turned in time were still hit, with 0.55 s none). It runs on while they open, up to touching the player. Any player watching it during that time stops the blow.
5. From running to frozen in one frame, no blending. Closer than 3 m it freezes with its hands up (`near`).
6. After the last look it stays frozen 0.25 s more: a thumb that slips for a moment isn't punished, and a slow line isn't either.
7. The wave can always end.

It is faster than a survivor (4.5 m/s): turning round is the answer, not running.

## Rules in detail

- **"A bullet could fly"** uses `bulletLineClear`, so barricades, walls and cars block the look. Otherwise two players behind a barricade could freeze it for ever without being able to shoot it, and the wave would never end.
- Aim = `p.facing` (aim stick, else the way they walk). Turrets, downed players and the survivor of the rescue event don't watch.
- The dark, fog and blackout change nothing: the 12 m stay, so a player isn't punished for what they can't see.
- One check per tick (one Stalker, 4 players): `updateStalkers` beside `updateScreamers`.
- Frozen: skipped in pass 1; in passes 3 and 4 it is a fixed body, others slide round it (as a trap-held zombie, `holdTicks`). Bullet pushes move it 0 m. It can plug a narrow gap: accepted, shoot it.
- The 0.55 s blow is a windup (as the Riot zombie's shove, but it keeps running); a look ends it, and the next one starts from zero. The blow reaches 1.2 m past touching and needs a clear line: none through a barricade, a wall or a car's corner.
- It breaks barricades like the others when the way is shut (30 damage, 1.5 s).

| Where | Stalker |
| --- | --- |
| Last-5 rush | rushes, and still freezes when watched |
| Scream | not hurried (`hearsScream` false) |
| Bear trap, spikes, fire, blasts | work, frozen or not |
| Smart turret | first in line while it runs, last while frozen |
| Bots | the nearest bot within 12 m turns to it and shoots until it is dead |
| Red chevrons | as every rushing zombie |

## A slow line

- The server decides, with the last aim it received. No prediction of the freeze on the phone: the body and the picture change on the same sample.
- What a player with 150 ms sees: they turn, and it stops about a quarter of a second later, up to 1.2 m closer. The 0.55 s windup covers the last step: a player who turned **before the arms opened on their own screen** is never hit. Test exactly that at `?lag=150&loss=1`, 200 tries at random moments; if it fails, lengthen the windup and say so.
- Interpolation must not slide a frozen body: the freeze position is exact, and the buffer holds it.

## Art and sound

ST-A, ST-B: `run`, `still`, `near`, `strike`, `death`. `still` and `near` are one picture each: no idle sway, no crossfade, no breathing scale from the common code. ST1-A at the freeze (at most every 0.6 s), ST2-A while it runs (placed left/right, heard from 12 m, because the screen shows only 6.75 m up and down), ST3-A now and then when frozen within 5 m.

## Extra tests

- Look at 34.9° and 35.1°, at 11.99 m and 12.01 m, through a barricade, past a car's corner; aim swept in 0.01° steps and swung back and forth across the edge.
- Two players, one looks away as the other looks: no gap of a tick.
- Watched for 60 s: it doesn't move by a millimetre in a full horde.
- Alone with Walkers on both sides: report how often a bot is hit (the page's own warning about single players).

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok").

## Tasks

- [x] 1. Rules: type, states, balance, `zombies/stalker.ts`, movement, turret, bots, cast; protocol 12; tests
- [x] 2. Online: sent to every phone, body and picture change on one sample, red mark while frozen; room and lag tests
- [ ] 3. Look: art, frames, poses, death, eyes, card, feedback list; stills against the picked page
- [x] 4. Sounds: ST1-A, ST2-A, ST3-A
- [ ] 5. Browser checks, measurements, stills 370 to 379, record

## Dev Agent Record

(being filled)
