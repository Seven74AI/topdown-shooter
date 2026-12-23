# Story 10.8 balance pass: bot-run check (2026-12-23)

**Result: no balance number changes.** 15 × N, `loot.runChance` 0.2 and the 6-building cap all hold on bot runs. `balance.version` is unchanged.

**Not checked: real runs.** The run stats are in the production database, which this environment can't reach, and there are no playtest notes yet. Run `npm run stats` on the VPS after the first game night (10.9) and compare with the tables below.

Tool: `tools/sims/balancePass.ts`. This story made it count the Behemoth's 150 and the survivor's event pay (it dropped both before), vote Extract, and log buildings against the cap, crowding and downs per wave. Bots shop with the tool's card list and never dodge. Runs include 12.1 (no forts) and 12.4 (no decay refund).

## 1. Wave bonus 15 × N: keep

God-mode bots, seeds 1–8, all 10 waves. Money earned per player, start money (200) not counted:

| Players | Mean | Lowest – highest player | Mean + start money |
|---|---|---|---|
| 1 (not tuned, Q12) | 3,087 (7 of 8 runs, see §5) | 3,006 – 3,176 | 3,287 |
| 2 | **2,835** | 2,209 – 3,530 | 3,035 |
| 3 | **2,662** | 2,100 – 3,398 | 2,862 |
| 4 | **2,546** | 2,086 – 3,373 | 2,746 |

- The team mean is inside 2,500–3,000 at 2, 3 and 4 players. The GDD's older sum counts the start money and leaves out the boss pay; counted with both, 2 players land 35 (1 %) over.
- **The band holds for the average, not for each player:** the bot with fewest kills gets about 2,100.
- Decay refunds are 0 since 12.4 and do not appear in these totals.

## 2. Loot bag chance 0.2: keep

100,000 seeds through `makeLootPlan`: 19.9 % of runs have a bag, spread evenly over waves 3–10. The bag holds a cosmetic part only, so it does not move money or difficulty.

## 3. Cap of 6 buildings per player: keep

- Normal shopping list: bots hold 3 buildings and never reach the cap (the list only asks for 3).
- "SMG, then only turrets", mortal, 8 seeds: the cap is first reached at build 8 (2 players 86 %, 4 players 31 %) and binds at build 9.
- The same list with a cap of 8: extracted 0/8 and 0/8, against 1/8 (2 players) and 0/8 (4 players) with 6. More buildings did not help, so the cap costs nothing measurable.

## 4. Difficulty curve against the GDD

Mortal bots, 24 seeds per team size. Downs per run, counting only runs that reached the wave:

| Wave | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Extracted |
|---|---|---|---|---|---|---|---|---|---|---|---|
| GDD feel | relaxed | relaxed | first pressure | first pressure | spike | chaos | squeeze | squeeze | tension peak | climax | |
| 2 players | 0 | 0 | 0 | 0.2 | 0.7 | **0.3** | 1.7 | 2.1 | 3.3 | 3.5 | 0/24 |
| 3 players | 0 | 0 | 0.1 | 0.8 | 0.8 | **0.1** | 0.6 | 3.0 | 3.8 | 6.1 | 3/24 |
| 4 players | 0 | 0 | 0.2 | 1.4 | 0.4 | **0.1** | 1.5 | 3.9 | 3.4 | 10.6 | 3/24 |

- **Matches:** waves 1–2 are relaxed, pressure starts at 3–4, 8–9 squeeze and 10 is the climax.
- **Does not match:** wave 6 ("chaos") is easier than wave 5 at every team size, and with 4 players wave 5 is easier than wave 4. With 3 players wave 7 is easier than waves 4 and 5, and with 4 players wave 9 (the "tension peak") is a little easier than wave 8.
- Three wave-6 variants (24 seeds each) did not fix it:

| Wave 6 variant | Downs in wave 6 (2 / 3 / 4 players) |
|---|---|
| Today | 0.3 / 0.1 / 0.1 |
| 2 Brutes | 0.3 / 0.3 / 0.4 |
| Runners 20 → 30 %, Walkers 40 → 30 % | 0.4 / 0.1 / 0.0 |
| Spitters 10 → 15 %, Bloaters 15 → 10 % | 0.5 / 0.3 / 0.5 |

- No change: the gains are small, and bots that never dodge are not difficulty evidence (standing rule, `docs/epic-6-brief.md` line 15). **To watch in 10.9: does wave 6 feel like a breather?** If so, 2 Brutes or the Spitter variant are the ones to try.

## 5. Found on the way

Solo, seed 8, god mode: the Behemoth stood 27 m away for the rest of the run. At stage 5 the player's spot can't be reached by a 4 m body, so it used its "nearest reachable spot" fallback, stopped at a spot that is not the closest one, and flipped its facing back and forth. A player who walks breaks this. Logged in `deferred-work.md`.

## Reproduce

```
npx tsx tools/sims/balancePass.ts --players 1,2,3,4 --seeds 1-8 --god      # §1
npx tsx tools/sims/balancePass.ts --players 2,3,4 --seeds 1-24             # §4
npx tsx tools/sims/balancePass.ts --players 2,4 --seeds 1-8 --list smg,auto_turret,auto_turret,auto_turret,auto_turret,auto_turret,auto_turret,auto_turret,auto_turret --set buildings.maxPerPlayer=8   # §3
npx tsx tools/sims/balancePass.ts --players 2,3,4 --seeds 1-24 --set waves.fixed.5.brute=2   # §4
```
