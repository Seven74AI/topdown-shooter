---
baseline_commit: 306260c2
---

# Story 15.3: Looter

Status: in-progress

**Gate: 15.2 Sleeper is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review).

## Story

As a team, I want a thief to chase, so that we choose between our position and our money.

## Acceptance criteria

1. One per wave, 20 HP. It never attacks a player or a building.
2. **Sneaks:** 2 m/s toward the fight, stops 3.5 m from the nearest standing player.
3. **Steals:** when a zombie dies within 5 m of it, everything that kill would have paid (killer and helpers) goes into its bag, up to $60. What goes over $60 is paid as usual. The notes fly from the kill to the bag, with the amount in pale text.
4. **Runs** at 3.5 m/s when the bag holds $60, or 8 s after its first theft, or when only the last 5 zombies are left (even with an empty bag). It heads for the way out farthest from the players.
5. **Gone** 12 s after it started to run, with the money: it fades out in the last 0.5 s. A pale ring round it empties over the 12 s.
6. **Killed:** every player gets back exactly what was taken from them, and the kill pays $30 as any other kill (helpers get half).
7. The wave can always end: a Looter never keeps it open for more than 12 s once the last 5 are left.

A survivor runs 4.5 m/s, so it can be caught.

## Rules in detail

- **Money** (`economy/economy.ts`): one gate in `payKill`, the only place kills are paid (weapons, turrets, burning, molotov). It splits the payments between bag and wallets in the order they are paid today. The bag keeps an amount **per player seat**. Wave bonus, revives, the Bounty and events can't be stolen.
- Stolen money isn't in `earned`; returned money is added with a new `MoneyReason` `returned` (append only). Test: over a run, wallets + bag + lost = what the kills would have paid.
- A held seat gets its share back; a player removed from the run loses theirs. A Looter killed by nobody (car fire) still gives the shares back, and pays no $30.
- `levelKillPay` (Hard, Nightmare) doesn't shrink the $30: there is one Looter at every level, as with Brutes.
- The Looter's own kill can't go into a bag. Kills in the same tick as its death: its death counts first, they pay normally.
- **Way out:** the spawn point farthest from all standing players, chosen when it starts to run and again when it gets there early. Path: one flow field of its own, seeded there, built once per choice in the shared budget (the car alarm's lure field is the pattern, `flowField.ts › requestLureFields`; don't reuse that field, both can be on). Until it is built: straight away from the nearest player.
- Closed in by barricades with no way out it stands in the farthest corner, and is gone at 12 s all the same.
- Leaving uses `removeZombie`, not `killZombie`: no pay, no kill count, no blood; emits `looter.escaped` with the amount.

| Where | Looter |
| --- | --- |
| Last-5 rush | not marked as rushing; it runs away (AC 4) |
| Scream, car alarm, stampede | ignored while it runs; a scream doesn't hurry it (`hearsScream` false) |
| Bear trap, spikes, mines | work: a trap holds it while the 12 s go on |
| Smart turret | priority as a Spitter while it runs |
| Aim assist, bots | normal target; the bots' nearest shooter prefers a running Looter within range, nobody chases |
| Red arrows and red chevrons | never: it doesn't hurt you |

## Wire

States `FLEEING`, `STEALING` (0.5 s, picture only). The horde's heading byte is needed for its way, so the 12 s ring runs from the first tick the client sees it fleeing; for late joiners the nested `cast` record carries `looterLeft` (seconds, u8) and `looterBag` (dollars, u8). Events `looter.stole` (place of the kill, amount), `looter.escaped`, `looter.returned` (amount per player from `money.earned`).

## Art and sound

LO-A, LO-B, LO-C: `sneak`, `steal`, `flee`, `death`; the bag slack or full, plus the notes trail, ring and amounts of the page's three actions. Notes are a shade darker than pick-up white; they can't be picked up. Sounds LO1-B at each theft (at most one per 0.4 s), LO2-B while it runs, LO3-A or B when it dies with money.

## Extra tests

- Shares: 4 players, kills with helpers, turret kills, molotov kills, a $25 Brute into a bag with $50 in it.
- A player who leaves for good, one held, one who comes back before the Looter dies.
- No random city, Downtown or the Ruins where it is stuck running on the spot (200 cities, seeded).
- Money per wave with 1, 2 and 4 bots, before and after.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok").

## Dev Agent Record

(empty)
