---
baseline_commit: df459d2
---

# Story 15.5: Firefighter

Status: in-progress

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
4. **Burning cars go out too, for good** (designer 2026-12-24: "No, shouldn't burn to."): when a car fire's edge is within 3 m of it, the fire dies in 0.5 s and never comes back in that run. The street there is darker in a blackout, and the way through is free for everyone.
5. When it dies, fire works again at once.

So every fire in the game gives way to it, as `epics.md` says.

## Rules in detail

- One helper, `inColdAir(world, x, y)` in `zombies/firefighter.ts`: false at once when none lives (a counter kept at spawn and death, no scan per tick). Zombies only: a body is inside when its centre is.
- `combat/flame.ts › flameTick`: a zombie inside is skipped (no pulse, no ignite) and its clock doesn't run. The Behemoth and teammates in the cone: unchanged.
- The jet's drawn length: cut at the circle, computed by the phone from the zombies it draws; no wire. What counts is the rule above, with the rewound position for the shooter like every shot.
- `updateIgnites`: inside → `igniteTicks` = 0. The burning bit leaves the wire by itself.
- `decay/fire.ts › updateFires`: zombies inside take nothing from car fires or molotovs (the 0.5 s while they die).
- **Car fires:** use what is there. `world.decay.firesOut` is the mask of fires that are out: synced (`decayFiresOut`), saved, and read by the decay system at later stages. Set the fire's bit through `applyDecayStage(world, stage, variants, firesOut | bit)`, once per fire, never by editing `decay.fires`. Lights, zombie ways, damage, late joiners and resumed runs then follow by themselves; test each.
- **Two things that so far only happened between waves now happen in one:** `applyDecayStage` rebuilds the ways' fire costs, and the phone redraws the city picture (tens of ms, `CityView.ts`). Check that the call moves no cover, wall or building when only the mask changes, and that a phone doesn't stutter: if it does, take only the flames off at once and redraw the ground at the next build phase. Measure at 4× slowdown.
- A fire lit at a later decay stage is a new one and burns, until a Firefighter comes near.
- Molotovs: when a live zone's shape is within 3 m of it (`sdMolotovZone` at its centre < 3), set the zone's remaining time to at most 0.5 s and emit `molotov.doused` with the zone id. Zones have no state on the wire: a phone that missed the event would go on drawing a dead fire, so joining and coming back must get the shortened time too. A new molotov thrown at it burns its 0.5 s: the player sees why.
- Flow field: its way still avoids car fires (the shared field), so it puts out those it passes and doesn't go looking for them.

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
- Burning cars: out at 2.99 m from the edge and not at 3.01 m; still out after the next decay stage, a late join and a resume; the blackout light goes with it; no building or wall moves.
- Two of them overlapping; one dies in the middle of a jet.
- Kill pay of a burning zombie that is put out and shot later.
- A fight with only flamethrowers and pistols, 2 bots: waves still end.

## Open for the designer

Nothing. Approved 2026-12-24 ("Ok"): the first

## Tasks / Subtasks

- [ ] 1. The type: stats, schema, cast, alive list, `inColdAir`
- [ ] 2. Fire gives way: jets, burning zombies, molotovs, car fires; bots; each rule with a Walker control
- [ ] 3. Wire: `fire.doused`, `molotov.doused`, live molotov zones for who joins or comes back
- [ ] 4. The city: flames off at once, ground at the next build phase if it stutters
- [ ] 5. Art: looks, poses, cold mist, cut jets, card, feedback page
- [ ] 6. Sounds
- [ ] 7. Room tests, whole runs, bot runs, measurements, stills

## Dev Agent Record

(in progress)
