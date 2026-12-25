---
baseline_commit: 10247e5
---

# Story 15.7: Grabber

Status: in-progress

**Gate: 15.6 Lineman is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review).

## Story

As a team, I want a zombie that holds one of us, so that friends save each other.

## Acceptance criteria

1. 30 HP, 1.3 m/s, at most 2 alive. Only grabs players; hits barricades for 10.
2. **Warning:** a standing player within 1.15 m → it stops and opens its arms for 0.8 s.
3. **Snatch:** at the end, the nearest standing player within 1.15 m and in its front half is held. Nobody there: it missed, and stands helpless for 1 s.
4. **Held:** you can't walk or swap to get away; you lose 5 health a second. You face away from it and can still aim and shoot up to 60° either side of straight ahead, so never at it.
5. It lets go after 5 s, or after 2 s when no other player is standing. Then it is helpless for 1 s, and nobody can grab you again for 3 s.
6. Killing it frees you at once. Friends' bullets pass through you, as always.
7. On a slow line the held player doesn't jump.

In 0.8 s a survivor walks 3.6 m: whoever sees the arms gets out.

## Rules in detail

- Player state, three whole numbers: `holdTicks` (left), `holdDir` (heading away from it, one byte), `holdSafeTicks` (the 3 s). Same pattern as the Brute's knock (`player/knockback.ts`): on the wire, counted on applied inputs only, run by `movePlayers` on both sides.
- `movePlayers`: held → no step, no push-out change; the aim is clamped to the 120° fan and `facing` follows it. Only + − × ÷ and square root: clamp with vectors, no angles.
- **No jump (AC 7).** The phone is ahead of the server by its open inputs; a hold that starts "now" pulls the player back by up to 0.7 m at 150 ms. So the hold starts at a **coming input number**: the server sends `holdFromSeq` = last applied + the inputs that player has open (at most 6 ticks), and the phone stops on exactly that input. In between the Grabber's arms are closing (0.2 s, its picture). It then steps to 0.64 m behind the player, wherever they stopped. If the player is more than 2 m away by then: a miss.
- Damage: 1 every 0.2 s through `damagePlayerBy`, tag `zombie`. Going down ends the hold.
- Two Grabbers never hold the same player. A Brute's knock, a slow and a push don't move a held player; the hold doesn't end.
- Leaving, being held as a seat, the end of the wave, the extraction and the vote end the hold and clear all three numbers. Coming back: free.
- Held players can still bring a friend back up, use their quick item, and reload.
- Its own knock-back from bullets is 0 while it holds.

| Where | Grabber |
| --- | --- |
| Last-5 rush | rushes; the warning and the hold are left alone |
| Scream, car alarm | hurries when walking; never breaks a hold or a warning |
| Bear trap | the hold and the grab work from the trap; it can't step |
| Smart turret | first in line while it holds someone |
| Aim assist | for teammates: the holder comes first within the assist cone |
| Bots | nearest free bot shoots the holder first; a warned bot walks out |

## Art and sound

GR-B, GR-C: `walk`, `reach`, `snatch`, `hold` (under the player), `holdover` (over the player), `slip`, `death`. The two hold pictures are drawn at the player's **smoothed** place, not at the zombie's, or the arms slide off on a slow line. A clock ring runs round the held player, as on the page. Teammates off screen see the held player's marker in the team list as they do for a downed one: needs a still and a yes. GR1-B with the warning, GR2-A at the grab, GR3-B while it holds.

## Extra tests

- `?lag=150&loss=1`, 200 grabs of a running player at random moments: no correction over 5 cm when the hold starts or ends.
- A predicted run and the server's run end on the same millimetre with a hold in the middle.
- Aim swept across the clamp's edges; shots never hit the holder.
- Two players, the friend goes down during a hold: from 5 s it drops to 2 s in total, never below what is already served.
- Killed on the snatch tick, on the last hold tick, by the held player's own grenade.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok"). Still to show as a still first: the held mark in the team list.

## Dev Agent Record

(empty)
