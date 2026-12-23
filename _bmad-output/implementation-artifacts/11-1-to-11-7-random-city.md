# Stories 11.1 to 11.7: Random city

Status: review

One story file for the whole epic: the seven stories share one generator and were built on one branch
(`claude/inspiring-noether-nfiqm1`). Acceptance criteria: `epics.md` › Epic 11. Nothing is merged; no PR yet.

## How it works

- `packages/shared/src/map/gen/`: `streetPlan.ts` (streets and lots on whole half metres), `cityBuilder.ts` (buildings, cover,
  spawns, events, decay groups), `gasStation.ts` (the landmark recipe), `generateCity.ts` (one seed = one `DistrictMap`),
  `checkCity.ts` (checks A–G and anchors), `pickCity.ts` (at most 20 tries), `cityCode.ts` (4 seed characters + generator version).
- The server builds and checks; phones only build. The map's version is a hash of its content, so a mismatch is caught at join.
- `districts.json` holds the per-district rules (path budget, inside spawns, nearest edge, fly-out horde).
- Art (11.6): `takeLook.ts` tells the approved painter (`downtownTake.ts`) what one map looks like; `cityDressing.ts` makes a
  city's heights, roofs, signs, lamps and lights from its version. Downtown keeps its numbers.

## Measurements (2026-12-23, 4-core container, headless Chromium with software drawing; no real phone)

| What | Result | Target |
|---|---|---|
| Final maps passing every check, 1,000 seeds | 1,000 of 1,000 | 100 % |
| Tries thrown out over those seeds | no room 156, D 46, anchors 9, E 8, G 3 | reported |
| Server: build one city / check it | 2.2 ms / 221 ms per try | aim ≤ 500 ms with retries |
| Phone: build a city at 4× CPU | median 6 ms, max 12 ms | aim ≤ 150 ms |
| Tick, 150 zombies (load 5.0) | city 1.4–2.0 ms avg, Downtown 0.6–1.1 ms | measured |
| Placement check at 4× CPU (load 1.6) | 0.93–0.96 ms | < 3 ms |
| Build start with 100 walls at 4× CPU | median **30.6–31.7 ms**, max 34–38 ms | median < 30, max < 50 |
| Wave 9 stress at 4× CPU (load 1.7–2.1) | city 6.1 / 6.6 FPS, Downtown 6.2 / 6.6 | next to Downtown |
| Textures, solo dev build, wave 9 | city 141.5 MB, Downtown 132.7 MB | next to Downtown |
| City canvases (tile, base, overlay, back buffer) | city about 77 MB (4 tiles, 32 px/m), Downtown about 41 MB (42 px/m) | NFR2 (< 300 MB); not proven on a phone |
| Full bot runs, seeds 1–8 | all extracted, 10.2–11.2 min, 0 money lost to decay | reach the ending |

## Acceptance criteria that are not fully met

- **11.5 density:** waves 1 and 2 are outside ± 20 % of Downtown even with the "nearest third of the edge" rule the AC asks
  for: first contact 19.2 s / 7.9 s against 4.2 s / 3.2 s, zombies within 15 m 7.0 / 10.6 against 10.0 / 16.4. The city's edge
  is 35 m from the middle, so Walkers need longer to arrive. To judge in play.
- **11.5 build start with 100 walls:** the median is 1–2 ms over the 30 ms target; the max is under its limit.
- **11.1 Safari / Firefox:** the "same 50 cities" smoke step passed on Chromium here; the other browsers run in CI.
- **11.6:** the designer's pick of the look is open (page: claude.ai/artifact/YV2AT6dQGfRGNDq6pCgzbv, codes RF-A/B, LP-A/B). Built as RF-A, LP-A.
- No real phone was used for anything.

## Notes for the merge

- `NET_PROTOCOL_VERSION` goes up (row 7 in `docs/native/protocol-log.md`), and `balance.version` changes (`districts.json`).
- `carCorner.test.ts` golden digest re-pinned (only because the balance shape changed: with the old shape it gives the old value).
- Downtown's pictures: `npx tsx tools/art/cityPixels.ts hash` gives the same 15 hashes before and after 11.6.

## Senior Developer Review (AI)

2026-12-23, two fresh agents on ebb4601: one on the rules, server and sims (11.1–11.5, 11.7), one on the art and the client
(11.6, 11.7) and Story 10.8. Downtown's 15 pictures were re-checked against master by the second one: identical.

| Finding | Fix |
|---|---|
| **High** Changing district while Start was picking the city gave a run on one map saved under another name: never resumable, and it could unlock District 2 | The district is locked once Start has begun; a resumed run takes its city from the save first; test |
| **High** A refused city code was said behind the district sheet, never visible | Said on the Random city card itself, with "Checking the code…" before it; browser test at 4 sizes |
| **Medium** Typing a code and tapping Start, retyping or clearing during the check lost the request | The latest request wins and Start waits for its check; tests |
| **Medium** Pumps squashed in cities whose station faces east or west | The picture is turned |
| **Medium** About half of the police lines had no blinking lamps | The lamp pool is sized from the map; test |
| Low: a host could keep the server busy with code checks | One city job at a time per process, one check a second per room, the same code is not checked twice |
| Low: "Restart with seed" on a resumed run forgot its city | It keeps the resumed city |
| Low: stampede lanes not checked | `checkAnchors` asks for a 1.5 m gap along the whole lane |
| Low: a city's stage change baked in about 6 times as many steps | A tile skips cracks and buildings that are not near it, takes no step for far oil, and only the drawn tile is flushed |
| Low: the back buffer missing from the memory row; two reads after a `yield`; "petrol pump" for pumps c and d; second window on one front; 10.8's "7–9 squeeze" | Fixed |
| Low: a join without `cityVersion` is accepted | Kept: protocol 7 always sends it, so only a modified client gets through |
| Low: a friend joining while the city is picked cancels Start | Kept: older behaviour, and the lobby shows the new player as not ready |

### Narrow re-review, round 1 (2026-12-23, fresh agent on 5b71698)

No high or medium. 120 run seeds give the same city as before the lane check and all 150 codes that passed still pass; the
tiles match the uncut ones exactly; the lamp pool is never exceeded. Fixed: a Start on Downtown (or by a new host) refused
for a code that no longer matters; a refused restart kept its seed; an error inside a check was never answered; the
"Checking" note could go before the answer; a double tap checked the code twice. The gate also refused `.then(` in the room
file (7.1 AC 9), so the queue is now `rooms/citySlices.ts`. These are lows, checked by the main session.

### Gate after the fixes (2026-12-23)

`gate:fast` exit 0: 6,166 passed, 62 skipped; build and cheat scan clean. The slow project (sims, fuzz, DOM checks): 895 passed.
Not run: the CI-only jobs (PostgreSQL, docker), Safari/Firefox, real phones.
