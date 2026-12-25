---
baseline_commit: b5d8d6b
---

# Story 15.6: Lineman

Status: in-progress

**Gate: 15.4 and 15.5 are on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review).

## Story

As a team, I want a zombie that switches our fort off, so that someone has to go out.

## Acceptance criteria

1. 60 HP, 1.4 m/s, hits for 15 every 1.5 s, at most 2 alive.
2. **Auto-turrets, Smart turrets and floodlights within 4 m of it switch off**, also through walls. A turret off doesn't aim or shoot; a floodlight off gives no light.
3. A flash runs from the machine to the Lineman when it goes off (it says who did it) and back when it comes on.
4. Machines come back **2 s** after the last Lineman in reach dies or leaves.
5. Med stations, traps and mines keep working.
6. Every player sees the same machines off, late joiners too.

An auto-turret reaches 8 m and does 15 damage a second. The Lineman crosses from 8 m to 4 m in 2.9 s and takes about 43 of its 60 HP: one auto-turret alone loses, two win, and in a crowd both are busy with others. A Smart turret (10 m, 35 a second) stops it alone.

## Rules in detail

- Distance: centre of the machine to centre of the Lineman, 4.00 m.
- New `zombies/lineman.ts › updateLinemen`, run before the turrets in the same tick. Per machine one tick counter `offTicks`: set to 2 s while a Lineman is in reach, counted down otherwise; off while above 0. So flicker at the edge of the circle can't happen: leaving always costs the full 2 s.
- With no Lineman alive and no counter running it does nothing (one flag, no scan).
- `turret.ts › updateTurret`: off = the same path as outside a wave (cooldown idles, `clearTarget`). Shots already in the air fly on.
- `lightState.ts`: leave a dark floodlight out of the list. **Its rebuild key is `buildings.version`; don't raise that version** (the flow field would be rebuilt at every flicker): add a `powerVersion` beside it.
- A machine that is off can still be hit, repaired between waves, sold and moved. A new build phase switches everything on.
- The power failure event, the side objective's generator and a blackout don't mix with it: the Lineman only adds "off".

| Where | Lineman |
| --- | --- |
| Way | as a Walker, toward players: it doesn't look for machines |
| Last-5 rush, scream, car alarm | as a Walker; `hearsScream` true |
| Smart turret | first in line from 10 m to 4 m, with the Screamer |
| Aim assist | normal |
| Bots | nearest bot within 12 m shoots it first |

## Wire

One bool `off` per building in the schema, written on change only; from it the phone's `lightState` and turret pictures follow, also for machines far off screen. Event `machine.off` / `machine.on` with building and zombie for the flash. Check the budget with 24 turrets round one Lineman.

## Art and sound

LM-D, LM-H, LM-I: `walk`, `drain` (a machine in reach; the phone knows it from the distance), `strike`, `death`: the bare ends go dark one by one and the last goes out at exactly 2 s, when the machines return. **The death picture and `offS` must stay equal: a test compares them.** Turret: stutters 0.35 s, barrel sinks, lamp black. Floodlight: flickers, dark, comes back with a flicker. Quiet blue ring at 4 m while it feeds, as on the page. LM1-A hum by distance, LM2-B once per group of machines (not 6 times at once), LM3-B at its hit.

Check in play: orange gloves against player two's orange, LM-H's yellow hat against event amber.

## Extra tests

- 3.99 m and 4.01 m; two Linemen, one dies; it dies and another arrives within the 2 s; it is pushed in and out every tick.
- A Smart turret drops its target and takes a fresh one after.
- Floodlight in a blackout: the light is gone in the rules' list and on the phone in the same moment.
- Teams that live on turrets: bot runs with 6 turrets, before and after.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok").

## Dev Agent Record

(empty)
