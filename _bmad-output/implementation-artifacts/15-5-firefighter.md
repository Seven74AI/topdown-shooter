# Story 15.5: Firefighter

Status: ready-for-dev

**Gate: 15.3 Looter is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review). May be built beside 15.4.

## Story

As a player, I want a zombie fire doesn't solve, so that a fire-only team has to adapt.

## Acceptance criteria

1. 70 HP, 1.1 m/s, hits for 15 every 1.5 s, at most 2 alive.
2. No fire hurts it: flamethrower, gas torch, molotov, burning, car fires. Bullets, blades, traps and blasts do.
3. **Within 3 m of it fire goes out:**
   - a flamethrower or gas torch jet stops at the edge of the circle: nobody inside takes flame damage or catches fire;
   - burning zombies inside go out;
   - a molotov fire that reaches into the circle goes out for good in 0.5 s.
4. **Car fires keep burning.** They are part of the city's decay, light the street in a blackout and shape the zombies' ways. Inside the circle they hurt no zombie, but they still hurt players and buildings.
5. When it dies, fire works again at once.

AC 4 is a change from "burning ground goes out" in `epics.md`: proposed, see Open.

## Rules in detail

- One helper, `inColdAir(world, x, y)` in `zombies/firefighter.ts`: false at once when none lives (a counter kept at spawn and death, no scan per tick). Zombies only: a body is inside when its centre is.
- `combat/flame.ts › flameTick`: a zombie inside is skipped (no pulse, no ignite) and its clock doesn't run. The Behemoth and teammates in the cone: unchanged.
- The jet's drawn length: cut at the circle, computed by the phone from the zombies it draws; no wire. What counts is the rule above, with the rewound position for the shooter like every shot.
- `updateIgnites`: inside → `igniteTicks` = 0. The burning bit leaves the wire by itself.
- `decay/fire.ts › updateFires`: zombies inside take nothing from car fires or molotovs.
- Molotovs: when a live zone's shape is within 3 m of it (`sdMolotovZone` at its centre < 3), set the zone's remaining time to at most 0.5 s and emit `molotov.doused` with the zone id. Zones have no state on the wire: a phone that missed the event would go on drawing a dead fire, so joining and coming back must get the shortened time too. A new molotov thrown at it burns its 0.5 s: the player sees why.
- Flow field: its way still avoids car fires (the shared field). Accepted.

| Where | Firefighter |
| --- | --- |
| Last-5 rush, scream, car alarm | as a Walker; `hearsScream` true |
| Smart turret, aim assist | normal |
| Bots with a flame weapon | swap to their other weapon within 6 m of it; with no other weapon they keep away and a teammate shoots |

Fire-only players are never stuck: the starting pistol, blades and grenades work. Check that no loadout can be flame weapons only; if one can, tell the designer.

## Art and sound

FF-A, FF-B, FF-C: `walk`, `smother` (fire within 3 m: the phone sees it itself), `strike`, `death`. Cold mist low on the ground to 3 m, thin and grey, never pick-up white, under the bodies; its edge is where fire ends. `?fx=low` keeps the edge only. FF1-B every 3 to 5 s when near, FF2-B when something goes out (at most one per second).

## Extra tests

- Every fire source against it, and against a Walker at 2.9 m and 3.1 m.
- Two of them overlapping; one dies in the middle of a jet.
- Kill pay of a burning zombie that is put out and shot later.
- A fight with only flamethrowers and pistols, 2 bots: waves still end.

## Open for the designer

Car fires keep burning (AC 4). First values: speed, 15 per hit.

## Dev Agent Record

(empty)
