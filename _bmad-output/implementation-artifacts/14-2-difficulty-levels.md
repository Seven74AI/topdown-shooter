# Story 14.2: Difficulty levels

Status: done (merged 2026-12-24, PR #86)

## Story

As the host, I want to pick Normal, Hard or Nightmare, so that a group that wins still has something to beat.

Decisions: designer 2026-12-23 ("Ok for all"): the numbers below, and harder levels are unlocked by winning.

## Acceptance criteria

From `epics.md` › Story 14.2:

1. Normal is today's game. Hard: +25 % zombies, 4 twists, Supplies × 1.5. Nightmare: +50 % zombies, a twist on every wave 3–8 (they may repeat), Supplies × 2. Zombie stats and the 150-alive cap do not change.
2. Hard is open once someone in the lobby has extracted, Nightmare once someone has extracted on Hard; the server checks.
3. The level shows in the lobby, in the run and on Results, and is kept by save and resume.

## How it is built

- Numbers: `waves.json › difficulty` (`sizeMult`, `extraTwists` on top of `twists.perRun`, `suppliesMult`). Rules: `packages/shared/src/meta/difficulty.ts`.
- The level is `world.run.difficulty`, set before the first build start (`RunController`), never changed in a run.
- `beginWave` multiplies the wave size (endless waves too). Fixed Brutes and the Behemoth stay the same.
- Twists: with more twists than kinds a kind comes back, never two waves in a row, Double event at most once (a run has too few different events for two). On Hard a kind repeats only when all four don't fit the drawn waves.
- Supplies: `runSupplies` multiplies the whole run (a loss too), then the rookie doubling. Results shows "Hard bonus" as its own line. Save banks (8.4) use the same multiplier.
- What opens a level: Hard = the "first extraction" milestone part, so players who already extracted have it at once. Nightmare = `level:nightmare` in `progress.districts`, granted by the bank for an extraction on Hard or Nightmare. No database migration; it merges with a guest's progress like districts do.
- Lobby: `lobby.difficulty { level }`; `RunState.difficulty` and `difficultyOpen` (bit mask of the members' levels). When the last member who has the level leaves, the pick goes down to the hardest open one, with a notice. A resumed run keeps the save's level.
- UI: a row of three buttons under the district cards; the lobby's district line shows the level over the city; the in-run menu's note and the Results kicker name it.
- `DEV_UNLOCKS=all` (dev only) opens every level.
- Protocol 8 (one bump with 14.1). Save version 5: an older run resumes on Normal.

## Kill money (designer pick KM-A, 2026-12-24)

A kill or assist pays 1 / `sizeMult`, so a full wave pays what it pays on Normal (`economy.ts › levelKillPay`). Wallets hold whole dollars: the zombie's slot number spreads the rounding (a $2 Walker on Hard pays 2, 2, 1, 2, 1). Brutes pay in full, their number doesn't grow. Wave bonus, revives and bounty are unchanged. Known and accepted: Stampede Runners and the Behemoth's Crawlers are paid as their type, so a full 30-Runner stampede pays about $72 on Hard and $60 on Nightmare instead of $90.

## Dev Agent Record

- Whole-run bots, 6 seeds, no god mode (bots never dodge: weak evidence). Average wave reached / money earned per player:

| Players | Normal | Hard | Nightmare |
| --- | --- | --- | --- |
| 1 | 6.0 / $978 | 3.8 / $486 | 4.5 / $744 |
| 2 | 10.0 / $2,708 | 8.0 / $2,287 | 10.0 / $3,617 |
| 4 | 10.0 / $2,451 | 9.0 / $2,519 | 10.0 / $3,227 |

With KM-A (same seeds; bots play on, so runs differ a little):

| Players | Normal | Hard | Nightmare |
| --- | --- | --- | --- |
| 1 | 6.0 / $978 | 3.8 / $411 | 4.5 / $584 |
| 2 | 10.0 / $2,708 | 7.2 / $1,651 | 9.0 / $2,361 |
| 4 | 10.0 / $2,415 | 8.0 / $1,774 | 10.0 / $2,527 |

Bots still get further on Nightmare than on Hard in these 6 seeds; not explained yet, to watch in the playtests.

- Seen in Chromium at 844 × 390 and 568 × 320: the lobby sheet and the in-run menu, with made-up lobby data. Not checked: a real phone, a whole online run in a browser.

## Senior Developer Review (AI)

Independent review of `b2aee633` (2026-12-23): no high, 1 medium, 1 low, 1 note. All taken.

- **Medium, fixed:** a resumed Nightmare lobby kept its level after the save's owner left, so players without the level could start a new run on it. The room now checks the level and the district again when a resumed lobby turns plain (also when a save fails to restore at Start). Room test added for the first path.
- **Low, fixed:** the "last wave fits" balance check now counts the hardest level's multiplier.
- **Note, done:** `run_results.difficulty` (migration `0012_run_difficulty`); `npm run stats` has a "Runs per difficulty" table.

The first full run on `b2aee633`: slow project green (895); gate:fast failed 11 tests that pinned the old run-state shape or "extraction unlocks only District 2". The tests were updated; no product bug.

Narrow re-review of `f045f4b2`: no high or medium, 2 lows, both fixed (checked by the main session, touched tests run): an expired save that can't be read keeps the run's stored level, and the endless size check counts the hardest level too. Full run on `f045f4b2`: gate:fast green (6,203 passed, 62 skipped), slow project green (895).

Review of the kill money, the bounty mark and the 7 m fog (`85e3d051`): no high. Measured over about 24,000 kills in 10-wave runs: at 4 players the team's kill money is 15,601 (Normal), 15,577 (Hard), 15,504 (Nightmare); no fractional or negative payment. 1 medium (a test still expected 10 m) and 3 lows, fixed or accepted above and checked by the main session. Full run on `85e3d051`: only that test failed in gate:fast; slow project result below.
