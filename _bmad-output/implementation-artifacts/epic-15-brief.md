# Epic 15 brief: common to stories 15.3 to 15.8

Written 2026-12-24 against `claude/inspiring-noether-nfiqm1` @ `f5cf4530` (Epic 14, not on master yet). Every story file of the epic points here. **First task of each story: re-read the files it names on master and correct the story where they moved.**

## Decided for all

- Build order 15.3 → 15.4 + 15.5 → 15.6 → 15.7 → 15.8, each on master before the next one that shares its code. 15.4 and 15.5 may be built side by side.
- Looks, sounds and card texts are the designer's picks: `docs/ideas/new-zombies/bestiary.md`, `docs/audio/new-zombies/recipes.py › PICKS`, `15-1-the-cast.md › Card texts`. Several looks of one type come up at random.
- The picked page (https://claude.ai/artifact/GYoUAqXAkQK6nLwWX6hcr3, code in `docs/art/new-zombies/src/z/`) is also the spec of the actions and of the small game effects drawn there. Anything else on screen needs a still and a yes first.
- Numbers in the story files are first values. Report bot runs, don't retune without asking.

## Each story does this (15.1 and 15.2 built the frame)

1. **Type:** append to `ZOMBIE_TYPES` (never reorder), stats in `zombies.json` + schema, `waves.json › cast` family and count, `ZOMBIE_STATE` values appended (32 fit the wire).
2. **Rules** in their own file under `packages/shared/src/zombies/`, modelled on `screamer.ts`: a state, one tick clock, no float seconds, no allocation per tick, no gameplay number in code, a stats counter for tests.
3. **Everywhere a new state matters:** `zombieAi.ts` passes 1 to 4, `waveDirector.ts` last-5 rush (which must not wipe the state), `carAlarm.ts` lure, `bearTrap.ts` hold, `screamer.ts` (`hearsScream`), `smartTurret.ts` priority, `botPolicy.ts`, `EyesView`, `statusModel`. Decide each one in the story's table; a missing row is a finding.
4. **Wire:** states and types go through 15.1's helpers. New events get a kind number and are sent only to who can see them. What a late joiner must know may not live in an event only. Protocol + 1 with a row in `docs/native/protocol-log.md` (NR-3).
5. **Art:** drawing code moves to `render/city/<name>Art.ts`, bake through `newZombieFrames.ts`, only for the run's cast (15.2's rule). Side-by-side check with the page.
6. **Sound:** files, volumes and rhythm from `recipes.py`, wired as Epic 14's.
7. **Dev switch** `?cast=<type>@<wave>` / `DEV_CAST`.
8. **Tests always there:** each number at its edge (one tick, one centimetre); death, wave end, downed, leaving and rejoining in the middle of the state; late joiner; a wave with only this zombie left ends; 10 waves with 4 bots in which it did its thing (count above zero); a run of 8 seeds at 1, 2 and 4 bots before and after; two real clients in a room; stills at 844 × 390 and 568 × 320. No test over 30 s.
9. **Review:** full three-layer `gds-code-review` in a fresh session.

## Counts per wave

| Type | Arrival wave | Later waves | Alive together | Pays |
| --- | --- | --- | --- | --- |
| Looter | 1 | 1 | 1 | $30 |
| Stalker | 1 | 2 | 1 | $20 |
| Firefighter | 2 % | 3 % | 2 | $12 |
| Lineman | 2 % | 3 % | 2 | $12 |
| Grabber | 2 % | 3 % | 2 | $10 |
| Chained | 1 pair | 2 pairs | 1 pair (2 of the 6) | $10 each |

At 4 players 3 % is 8 to 10 in waves 7 to 9; alone it is 2 to 4.

## Design questions during the build (designer 2026-12-24)

"Take your reco everytime, when epic is done make me review your choice. So you can continue until epic is done without me." Builders and reviewers send open design questions to the main session (`@parent`) with options and a recommendation; the main session decides and logs it in `docs/ideas/new-zombies/epic-15-choices.md`. Anything new on screen comes with a still. The designer reviews the whole list when 15.8 is merged.
