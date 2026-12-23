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
| City canvases (tile, base, overlay) | city 57.4 MB (4 tiles, 32 px/m), Downtown 31 MB (42 px/m) | NFR2 |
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

See below; filled in by the independent reviews of 2026-12-23.
