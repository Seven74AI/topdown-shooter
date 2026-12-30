# CI and the local gate

Designer 2026-11-25 (CI speed-up, items 1–6). The workflow is `.github/workflows/ci.yml`.

## Triggers

Push runs on `master` only; every pull request runs; changes only under `docs/**`, `_bmad/**`, `_bmad-output/**`,
`.claude/**` or `**/*.md` skip CI; a new push to a PR cancels its older run (master runs are never cancelled).

## Jobs (all in parallel)

| Job | What | Typical time |
|-----|------|--------------|
| `static` | `npm ci`, typecheck, lint | ~2 min |
| `release` | `npm run release:check`: client build + `REQUIRE_DIST=1` cheat scan (Story 1.11). A cheat-string leak fails here in about a minute. | ~1–2 min |
| `test (shard i/4)` | 4-shard matrix, `fail-fast: false`. Each shard runs `npx vitest run $(node tools/ci/shard.mjs i 4)` and uploads its JSON report as the `test-report-i` artifact. No browser test runs here. | ~5–6 min |
| `browser (shard i/2)` | The browser DOM checks only (`*DomLayout.test.ts`, and any test file that loads `playwright`), 2-shard matrix, **2 vitest workers** (`VITEST_MAX_WORKERS=2`). Installs Chromium, runs `npx vitest run $(node tools/ci/shard.mjs browser i 2)`, then `check-browser-ran.mjs` (every browser test passed, none skipped), and uploads `test-report-browser-i`. | see the PR |
| `postgres` | Epic 7 retro E7-A1: a `postgres:16` service; runs `realPostgres*.test.ts` + `realPg.test.ts` with `TEST_DATABASE_URL` set, one file at a time (they share the database), then `tools/ci/check-all-passed.mjs` fails the job unless at least 41 tests ran and every one passed (`ci.yml`: the floor is its argument; raise it when you add real-PostgreSQL tests, so a dropped file can't pass silently). The test shards still skip these files (no URL there). | ~2 min |
| `docker` | buildx images with the GitHub Actions layer cache (`type=gha`, one scope per target, `load: true`), Caddyfile check, compose smoke test with throwaway secrets | ~3–6 min |
| `gate` | `needs` all six, `if: always()`; fails unless every one of them is `success` | seconds |

**`gate` is the single check to require** in branch protection. A PR that only touches the paths-ignore paths gets no CI run and so no `gate`
check; that is fine while docs / BMAD-only changes go straight to master (`AGENTS.md` §2), but such a PR would wait forever
on a required `gate`.

### Shards (`tools/ci/shard.mjs`)

`node tools/ci/shard.mjs <i> <n>` prints shard i's files (1-based), one per line:

- the file list is vitest's own (`vitest list --filesOnly --json`), so a shard only names files `npm test` runs;
- files are balanced by LPT (longest first onto the least-loaded shard) using `tools/ci/timings.json` ({file: seconds}).
  vitest's report times only the tests (import, collect and `beforeAll` are left out, so many files read 0 s), so
  `shard.mjs` adds `COST`: 0.5 s per file, 5 s per browser test (Vite + Chromium);
- files missing from `timings.json` go round-robin; entries for deleted files are ignored;
- a browser test (`*DomLayout.test.ts`, or any test file that loads `playwright`) is in **no test shard**:
  `node tools/ci/shard.mjs browser <i> <n>` prints browser shard i, balanced the same way (see below);
- vitest matches CLI filters by substring, so a file whose path contains another file's path stays on that file's shard.

`tools/ci/shard.test.ts` proves, against `vitest list`, that the 4 test shards and the 2 browser shards are disjoint,
cover every file, that each shard's command line selects exactly its own files, that no browser test is in a test
shard, and that `ci.yml` runs exactly these shards and `gate` needs them.

### Browser checks have their own jobs (2026-12-30)

A browser check draws the game in Chromium **in software**; its waits are real time (`waitForFunction` 20–28 s, the
game's own clocks). Until 2026-12-30 all of them ran on test shard 1 with 4 vitest workers next to ~215 other files:
four pages drew at once on one small runner, a page fell to about **one frame a second**, 13 tests sat between 20 and
25 s and master went red three times in a day (shard 1 only). So:

- the `browser` jobs run only browser tests, **2 at a time** (`VITEST_MAX_WORKERS=2`: one page per worker), on 2
  runners. The job prints the runner's core count next to its file list;
- the limits are the test shards' (30 s per test and outside the tests, warning from 20 s; the same slowest-15
  summary per job). Nothing is skipped or loosened;
- **adding a browser check**: nothing to do. A new `*DomLayout.test.ts` goes to a browser shard by itself (round-robin
  until `timings.json` knows it). Keep the page load and the run start as short cases of their own, not `beforeAll`
  work (`gamepadDomLayout`, `padBuildDomLayout`), and aim at ≤ ~8 s per case alone;
- add a third browser shard (the matrix and the `2` in `ci.yml`, `BROWSER_N` in `shard.test.ts`) when a browser
  job's test step passes ~6 min or its tests creep over 20 s again. Do not raise the workers.

A wait that depends on real time can still be wrong at a low frame rate without being "slow". The 2026-12-30
`padBuildDomLayout` failure was one: the game's undo chip lasts 10 real seconds, the test pressed Y more than 10 s
after its Place (17 frames at one frame a second), so Y undid nothing and no wait could ever have passed; the
building left standing then failed the next case. Repro without load: `PAD_TEST_SLOW=900 npx vitest run
tools/checks/padBuildDomLayout.test.ts` (every frame waits 900 ms). When a browser check fails on a wait, run it with
slow frames before calling it capacity (E8-A1).

### No test over 30 s (Epic 8 retro E8-A8)

Every test shard, every browser shard (and the `postgres` job) runs `node tools/ci/slowest.mjs <its report>` after the tests: it writes the
**slowest 15 tests** to the job summary and **fails the job if one test took over 30 s** (a warning annotation from
20 s, so a test is split before it reaches the limit). Split such a test per case, the way the fuzzes and sims were
split in the E8-A8 PR: an `it.each` per seed / layout / run, the shared counters in the `describe`, then one totals test
that first checks every case ran (`expect(casesRun).toBe(n)`) and then makes the old cross-case assertions. Real-time
bot tests are split into their steps on one room (`tools/bots/cut.test.ts`, `lateJoin.test.ts`). A single long
run (one fuzz layout, a trial loop) becomes a generator that yields at fixed points, and each part resumes it
(`flame.fuzz`, `wideBody.fuzz`, `bearTrap.fuzz`, Brute reachability): the same code and checks, the last part asserts.
Aim at ≤ ~8 s per test when run alone: a loaded CI shard ran single tests up to 6× slower than that.

Time outside the tests counts too (PR #28 review): vitest's JSON report times only the tests (a file's
`endTime − startTime` leaves out `beforeAll` / `afterAll` / `beforeEach` hooks and the module's top-level code), so
the shards also run `tools/ci/fileTimesReporter.mjs` (`FILE_TIMES_OUT=reports/file-times-i.json`, uploaded with the
`test-report-i` artifact). `slowest.mjs` reads those files as well and fails the job when a file's hooks plus its
import / suite-callback time (`duration − Σ tests + collect`) is over 30 s (warning from 20 s): move that setup into
the steps it serves, or split the file. `tools/ci/slowest.test.ts` proves both rules on fixture reports (a 31 s
`beforeAll` fails).

Why a check over the CI report, not a lower per-test timeout: `testTimeout` (30 s) is a default that the slow tests
raise on purpose, because a timeout also fires on the builders' loaded shared boxes (load 8–16), where it would flake.
The report check runs only on the CI runners (one machine type), reads the time vitest measured, and names every
offender at once. The splits aim at ≤ ~8 s per test alone (≤ ~15 s on a CI shard). Locally:
`node tools/ci/slowest.mjs reports/` over downloaded `test-report-*` artifacts, or over a local `--reporter=json` file.

### Refreshing the shard timings

Refresh when shards drift apart by more than a minute or two (new slow tests, big test changes):

1. Open a green CI run of the PR / master, download the six `test-report-1` … `test-report-4`, `test-report-browser-1`
   and `test-report-browser-2` artifacts into one folder, e.g. `reports/` (GitHub UI, or
   `gh run download <run-id> -p 'test-report-*' -D reports`).
2. `node tools/ci/update-timings.mjs reports/` (a folder contributes its `test-report-*.json` files) — rewrites `tools/ci/timings.json` (files missing from the reports, or whose tests all
   skipped, keep their old time; deleted files are dropped).
3. Commit `tools/ci/timings.json`.

Locally (any box; the split only needs relative times):
`npx vitest run --reporter=json --outputFile=reports/local.json && node tools/ci/update-timings.mjs reports/local.json`.

## Local loop (`package.json` scripts)

vitest has two projects (`vitest.config.ts`): **`slow`** = fuzzes (`*.fuzz`), whole-run sims (`*Sim`), `tools/bots`,
`tools/netsim`, `tools/netaudit`, the browser DOM checks (`*DomLayout`), `tickCost*`, `events/spots`, `replay`;
**`unit`** = everything else. `npm test` runs both (every file).

| Script | What |
|--------|------|
| `npm run test:fast` | `unit` only, `--maxWorkers=${VITEST_MAX_WORKERS:-4}` |
| `npm run test:slow` | `slow` only |
| `npm run test:changed` | tests touched by changes since `origin/master` (`--changed origin/master`) |
| `npm run release:check` | client build + `REQUIRE_DIST=1` cheat scan |
| `npm run gate:fast` | typecheck + lint + test:fast in parallel, then release:check |
| `npm run gate` | typecheck, lint, release:check, then the full `npm test` |

Builders use `test:fast` / `gate:fast` while working and at hand-back; the full suite runs in the PR's CI (designer 2026-11-25), so `npm run gate` locally is optional. Vitest defaults to 4 workers (`vitest.config.ts`). When several
sessions share one box, set `VITEST_MAX_WORKERS=2` (or 3): `test:fast` reads it (default 4), and `vitest.config.ts`
applies it to every other run when it is set (vitest's own default otherwise).

Measured 2026-11-25 on an idle 4-core cloud box: `npm run gate:fast` 202 s; full `npm test` 654 s.

Playwright is a root devDependency, so `npm ci` installs it. In the cloud sessions the browser is preinstalled in
`/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH`); never run `playwright install` locally. Without a browser the DOM
checks skip locally (never fail).
