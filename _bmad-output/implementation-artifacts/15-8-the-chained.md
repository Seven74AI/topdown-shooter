---
baseline_commit: 70977696648cfb0723ff3f0ccdafb8a029d62a74
---

# Story 15.8: The Chained

Status: in-progress

**Gate: 15.7 Grabber is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review). Two pull requests: **A** the rope pair, **B** the owner and the dog.

## Story

As a team, I want two zombies to kill together, so that we have to count down out loud.

## Acceptance criteria

1. Two bodies, 40 HP each, 1.8 m/s, tied by 4 m of line. One pair alive. They hit for 10 like a Walker.
2. **Spread:** they pass on both sides of the nearest player until the line is tight (3.6 m or more apart).
3. **Sweep:** a tight line that moves over a standing player knocks them 1 m the way the line moves, with no damage, at most once every 1.5 s per player.
4. The line does nothing when it hangs loose or when a wall or car lies between the two. Barricades don't stop it.
5. **Berserk:** when one dies, the other rears up for 0.7 s, then runs at 4 m/s and hits for 15, dragging the line. Killed within those 0.7 s: no berserk.
6. Each pair is at random two people on a rope or an owner with a dog on a leash (from part B on).
7. The wave can always end.

## Rules in detail

- **Two zombies in the pool**, spawned together at one spawn point or not at all (two free slots, both within the caps). They count as 2 in the wave, in the cap of 6 and in "Zombies N". Types: `chained` (people and the owner), `chained_dog`.
- The link: `partner` per slot with its generation. It ends with a death; a slot used again never inherits it.
- **Line = straight from body to body.** Hit = the player's circle touches it while it is tight and the touching point moved at least 0.02 m this tick across the line. Direction: that movement. Check the area swept since the last tick, not only the new line (a 4 m/s swing would jump over a player). Then `knockPlayerDir` (same fields on the wire as a Brute's knock, so the phone slides it as today). Never into fire, never through walls: that code sees to it.
- **Walking:** each aims at a point 2 m left or right of the player across the pair's way, then on past them; 3 s later they turn and come back. Contact: normal hits.
- **Never more than 4 m apart:** the one in front waits; a push that would stretch it further is cut. Held in a bear trap, one anchors the other.
- **Round corners:** when a wall or car cuts the line, both follow the normal field and the one farther from the player walks to its partner until the line is free. After 3 s cut they walk in single file. No random city may leave a pair stuck (200 cities).
- Berserk: straight to the nearest player by the normal field at 4 m/s; the line is a picture only.
- Doors, objectives, buildings: the line never pushes or blocks anything but players. Zombies aren't touched.

| Where | Chained |
| --- | --- |
| Last-5 rush | rush means: no more spreading, both walk straight at the players, the line still sweeps |
| Scream | `hearsScream` false (two bodies at different speeds tear the pair apart) |
| Car alarm, stampede | both or none |
| Smart turret | nearest rule; the berserk one first |
| Bots | shoot the one with more HP; report how often both die within 0.7 s |

## Wire

One pair at a time, so the nested `cast` record holds `pairA`, `pairB` (slot + 1, u16; 0 none) and `pairKind`. The phone draws the line between the two bodies as it shows them (interpolated), so line and hands agree. A view reaches 4 m past the screen, so a body off screen is still known; if it isn't, draw no line. State `BERSERK_WINDUP`, `BERSERK`.

## Art and sound

RP-A, RP-B, RP-C and DG-A, DG-B, DG-C: bodies from the bake, the line drawn live from `rope-kit.ts` (one mesh per pair, no texture per frame): loose on the road, lifting with its shadow when tight, bending at the hit, dragging behind the berserk one. The tight line must be readable at game size: check at 568 × 320 and in a blackout; the page says a tight and a low rope look close.

- **Dog (part B):** its body is long; the 0.35 m circle leaves nose and tail out. Bullets test 15.2's capsule, 0.9 m long. From above a howl is small: it also hops back 0.3 m before it runs (needs a still and a yes) and CH4-A tells it.
- CH1-F when the line goes tight near a player, CH2-D at the hit, CH3-B a person goes berserk, CH4-A the dog, CH5-A the dog growls while walking.

## Extra tests

- A line swept at every speed and angle over a standing and a walking player: never missed, never twice within 1.5 s, always the right way.
- Knocked toward a wall, a car, a fire, the map's edge.
- `?lag=150&loss=1`: the slide starts within the same limits as a Brute's knock.
- Second kill at 0.69 s and 0.71 s; both on one tick; one killed while the other is in a bear trap.
- A pair that can't get both bodies (one slot free) waits in the queue and the wave ends.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok"). Still to show as a still first: the dog's hop back (part B).

## Dev Agent Record

(empty)
