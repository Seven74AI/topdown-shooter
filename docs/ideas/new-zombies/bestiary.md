# New zombies: the bestiary list

Party mode with the designer, 2026-12-24. Ideas only: no game code, no story, no look picked yet. How these zombies enter the game (waves, how
many kinds per run) is a separate, later discussion (designer: "Here I just want to increase the bestiary. Next we will think about how we
incorporate those new zombies in the game").

## In the list

Designer: "All 4" (Z1–Z4), then "6 7 8" (Z6–Z8). Screamer and Riot zombie were approved earlier (Epic 14, stories 14.3 and 14.4). All numbers are
first proposals; the wave numbers wait for the later discussion.

| Code | Zombie | What it does | First numbers |
| --- | --- | --- | --- |
| Z1 | Grabber | Latches on: you can't walk or shoot it; a teammate frees you | 30 HP, holds 5 s (2 s solo), 5 damage/s, 0.8 s warning, wave 5+, max 2 alive |
| Z2 | Sleeper | Lies among the bodies, twitches, gets up when you are close | 10 HP, wakes within 2.5 m, wave 3+, 4–6 per wave |
| Z3 | Lineman | Switches off turrets and floodlights around him | 60 HP, 4 m, they return 2 s after he dies, wave 7+, max 2 alive |
| Z4 | Looter | Steals cash and runs away with it; never attacks | 20 HP, steals up to $60, escapes after 12 s, killing it returns the money + $30, wave 4+, one per wave |
| Z6 | Stalker | Only moves while nobody faces it | 80 HP, frozen while a player within 12 m faces it, else 5 m/s, hits for 30, wave 5+, max 1 alive |
| Z7 | The Chained | Two bodies tied together; the tie knocks you; when one dies the other goes berserk | 2 × 40 HP, 4 m tie, 1 m knock, survivor runs at 4 m/s, wave 5+, one pair alive |
| Z8 | Firefighter | Immune to fire, puts out flames near him | 70 HP, 3 m, wave 6+, max 2 alive |
| 14.3 | Screamer | Screams, nearby zombies run | see Epic 14 |
| 14.4 | Riot zombie | Shield stops bullets from the front | see Epic 14 |

## Declined or parked

- **Z5 The Turned** (a dead player rises as a zombie): declined ("No turned zombie").
- **WP, wanted poster** (each run draws 4 specials): not now ("No, do not think about that right now").
- Medic who raises the dead: cut by the room, too close to the Screamer's "kill it first".

## Body ideas (accepted by the designer 2026-12-24, "Ok"; the looks are NOT picked)

One driving idea per zombie, as the `dead-city-model` skill asks. Looks already taken: Brutes are a riot cop, a hi-vis worker and a prisoner in
orange with a chain (among others); Behemoths include a site worker and a riot cop.

| Zombie | Driving idea | What you read at game size |
| --- | --- | --- |
| Grabber | Pinned under a car, it pulled itself free: both arms stretched out of their sockets | Arms twice too long, reaching |
| Sleeper | It died face down in the rain and the street began to cover it | A flat, wet body; one hand twitches |
| Lineman | Electrocuted at work, the live cable burned into him | Coils of black cable, blue-white sparks |
| Looter | Died with the bag in his arms and never let go | A bulging bag bigger than he is, notes falling out |
| Stalker | A hospital patient who stands still when watched | Pale gown, long wet black hair over the face |
| The Chained (designer: "Both") | A: two evacuees roped together so they wouldn't lose each other. B: a man and his dog on a leash | Two bodies, one line |
| Firefighter | Died inside the fire: the coat survived, he didn't | Dark coat with reflective bands, helmet, leaking air tank |
| Screamer | The scream tore its own throat open | Thin, head thrown back, mouth too wide |
| Riot zombie | Died holding the line, the shield arm locked in place | A full-width shield in front, a normal-size body behind |

## Looks

Proposal page: https://claude.ai/artifact/GYoUAqXAkQK6nLwWX6hcr3 (source and build: `docs/art/new-zombies/README.md`). Three looks per zombie, codes
ST, GR, LM, SL, LO, RP (rope), DG (dog), FF, SC, RZ, each `-A/-B/-C`. 

**Picked** (designer 2026-12-24, their codes): ST-A, ST-B, GR-B, GR-C, SL-B, SL-C, LO-A, LO-B, LO-C, RP-A, RP-B, RP-C, DG-A, DG-B, DG-C, FF-A, FF-B, FF-C, SC-A, SC-B, RZ-A, RZ-B, RZ-C.

- Several looks of one zombie appear at random, like the Brutes (as the page said).
- Not picked: ST-C, GR-A, SL-A, SC-C.
- **Lineman: LM-A, LM-B, LM-C rejected** (designer 2026-12-24: "not good enough. Try alternatives. The best one was the first in terms of cables.
  But not that good to be selected"). "Problem is we don't really understand what they are."
  Round 2 (LM-D electrician, LM-E cable arm, LM-F power pole, LM-G fuse box; rule: it must read as "electric" at once): **LM-D picked**
  ("LMD is good, make 2 more like this one"). Round 3: LM-H foreman and LM-I apprentice, same recipe as LM-D: **picked** ("Ok"). Final Lineman looks: **LM-D, LM-H, LM-I**
  (E, F, G not taken: commit d7dcb8c).
- **All looks are final** (designer 2026-12-24; asked if any other zombie is hard to understand: "No it's ok"). 26 looks, nine zombies.

## How they enter the game

N1–N8 accepted by the designer 2026-12-24 ("Ok and ok"; **four per run**, not all nine). Written as `epics.md` › Epic 15.

**Screamer and Riot zombie: the Epic 14 session's version is the one in the game** (designer 2026-12-24, "Ok"). They were drawn twice under the
same codes. In the game: Screamer SC-A mourner and SC-C steward, Riot zombie RZ-A riot police and RZ-C car door, all from `docs/art/14-3/`. From
the drawings here (`docs/art/new-zombies/`), the singer (SC-A), the referee (SC-B) and the protester (RZ-C) may come later as extra looks; the
officer (RZ-A) and the car door (RZ-B) are dropped. The Riot zombie turns **120° per second** (14.4), which replaces N7's 90°.

**Sleeper, 2026-12-24:** the game has no lying bodies, so 15.2 adds 12 still ones to every run, and Sleepers are always one of them (designer: "Every run, ok"). Numbers in `15-2-sleeper.md`.

**Plans, 2026-12-24:** all of Epic 15 has story files (`15-1` to `15-8`, common part in `epic-15-brief.md`). A lying Sleeper needs more than one bullet (designer: "Need more than one bullet to be killed while lying down, because player basically run while firing even if no zombie in sight"). All first values approved ("Ok"). Burning cars go out near the Firefighter like every other fire ("No, shouldn't burn to").

**Built, 2026-12-24 (Story 15.1):** the cast is in the game. Every run draws one zombie per family (Trick, Hunter, Fort breaker) and a surprise (`waves.json › cast`), each with its card before its first wave. The pool holds the two built types: Screamer (Trick) and Riot zombie (Fort breaker), so every run today has both: the Screamer from wave 4, the Riot zombie from wave 7, no Hunter and no surprise. Every story from 15.2 on adds its zombie to a family, with a share, a card text (`castCue.ts`) and three act pictures.

**Built, 2026-12-24 (Story 15.2):** the Sleeper is in the game as the second Trick zombie (also the surprise), looks SL-B and SL-C, sounds SL1-E and SL2-B, with 12 still bodies in every run. Every run has all three built types until 15.3 adds a fourth. Stills: `docs/art/15-2-sleeper/`.

**Built, 2026-12-24 (Story 15.3, not reviewed yet):** the Looter is in the game as the third Trick zombie, looks LO-A, LO-B and LO-C, sounds LO1-B, LO2-B and LO3-A and B in turn. A run now has three of the four built types. Stills: `docs/art/15-3-looter/`.

**Built, 2026-12-25 (Story 15.5, not reviewed yet):** the Firefighter is in the game as the second Fort breaker, looks FF-A, FF-B and FF-C, sounds FF1-B and FF2-B. A run has him or the Riot zombie (or both, by the surprise). A flame jet really stops at his cold air, for the Behemoth and teammates too, and a player can hold only one flame weapon. Stills: `docs/art/15-5-firefighter/`.

**Built, 2026-12-25 (Story 15.6, not reviewed yet):** the Lineman is in the game as the third Fort breaker, looks LM-D, LM-H and LM-I, sounds LM1-A, LM2-B and LM3-B. Auto-turrets, Smart turrets and floodlights within 4 m of him are off, and come back 2 s after he dies or leaves. Stills: `docs/art/15-6-lineman/`.
