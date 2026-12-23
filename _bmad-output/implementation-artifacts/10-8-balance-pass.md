# Story 10.8: Balance pass

Status: review

## Acceptance criteria and evidence

Full numbers: `docs/balance/epic-10-balance-pass.md`.

| AC | State |
|---|---|
| Re-check 15 × N, `loot.runChance` 0.2 and the cap of 6 on **bot runs** | Done: all three stay |
| The same against **real runs and playtest notes** | **Not met.** No access to the production stats and no playtest yet; owed by 10.9 (changelog › Owed lines) |
| Runs include 12.1 and 12.4 | Done (both on master) |
| Earnings 2,500–3,000 at 2, 3 and 4 players | Met as the team mean: 2,835 / 2,662 / 2,546 |
| Difficulty curve matches the GDD table | Partly: wave 6 is easier than wave 5 for bots; three variants did not fix it; to judge in 10.9 |
| Changes only in balance JSON, with reasons in the changelog | No change; the reason line is added |

## File list

- `tools/sims/balancePass.ts`: boss and event pay counted, Extract vote, cap / crowding / downs-per-run lines
- `docs/balance/epic-10-balance-pass.md` (new), `docs/balance/changelog.md`, `deferred-work.md`

## Senior Developer Review (AI)

2026-12-23, fresh agent (with 11.6). One low: the difficulty wording in `docs/balance/epic-10-balance-pass.md` §4 was too
strong (3 players: wave 7 is easier than waves 4 and 5; 4 players: wave 9 is a little easier than wave 8). Reworded; no
number changed. Still open: the check against real runs, owed by 10.9.
