# Story 10.13: Assets feedback page

Status: done

Branch `story-10-13`. Built 2026-12-16 from the designer's request (epics.md › Story 10.13, option **F2** picked 2026-12-16: the page lives on hordes.sevend.io, uses the game's own accounts, stores answers in the game database, the designer reads them on an admin page). NOT the in-game Report a problem (10.6); its patterns (repo, migration, untrusted text, limits) are reused.

## Story

As one of the designer's friends,
I want to go through the game's assets one by one and say which to keep and which need rework,
so that the designer knows exactly what to redo.

## Acceptance Criteria

1. **Given** a friend with a game account (signed in; a guest is asked to sign in first) **When** they open `/feedback` on their phone or desktop **Then** they see every asset drawn by the game's own code (survivors, zombies, the Behemoth, weapons, buildings, street props, effects, UI) and every sound and music piece with a Play button, grouped by kind, and for each one they can tap **Keep** or **Rework** and add an optional short comment.
2. **Given** a friend who already answered **When** they come back later **Then** they see their earlier answers and can change them (one answer per friend per asset, saved with their name and the date).
3. **Given** the designer (an admin account) **When** they open the admin view **Then** they see per asset how many said Rework and all comments, worst first, filterable by friend and by group, without a terminal; comment text is treated as untrusted input.

Numbers (main session's proposal, kept unless a B-code below says otherwise): one answer per (account, asset), upsert keeping created/updated dates; verdict keep | rework; comment optional, ≤ 280 chars, trimmed, plain text shown with textContent only; new migration after 0010; ≤ 60 writes / min / account; bodies > 2 KB refused; grouped sections, "37 / 212 answered" progress, "Not answered yet" filter, 375 px and desktop, P1 field plates; admin view at `/feedback?admin`, Rework/Keep counts, comments with name and date, most Rework first, friend and group filters, CSV nice-to-have; NR-1 / NR-2.

## Design (from the real code)

**Route chosen: a third page built on the asset gallery's code, in its own Vite build pass.** `apps/client/src/gallery/collect.ts` already makes every texture the way the game makes it and cuts it into frames; the page draws them live in the browser, so no image file ships. Sounds and music are played by the game's own audio code (`playSfx`, `playWeaponReload`, the loops, `MusicEngine`, the ambience clip mix) on the game's buses.

- **Catalog** (`apps/client/src/feedback/catalog.ts`): the live gallery has **1,969 frames** in 137 textures (walk loops, sheen / vein / glow layers, death poses…). A friend judges a model, not a frame, so ordered rules fold them into **231 art items** (Walker A, Walker A: deaths and gore, Behemoth: slam, Wood barricade, Gunfire: muzzle flashes, HUD: weapon icons…) in 9 art sections. Every frame lands in exactly one item; a texture no rule knows becomes its own item under "Other art" (none today). Item ids `<section>/<slug>` are the database keys. Each card shows up to 4 plain frames (the relit ones, not the flat sources or layers) and the frame count.
- **Sounds / music** (`sounds.ts`): 95 sound items (every `SFX_NAMES` cue, the 8 reloads, 6 loops: chainsaw, flamethrower, gas torch, car alarm A/B, Behemoth breathing) + 12 music items (4 tracks: build, wave with all layers, Behemoth, extraction; 6 ambience stages; 2 rain beds). First tap unlocks the context inside the gesture (`unlockAudio`, iOS rule) and loads the recordings once. **338 items in all.**
- **Page** (`main.ts`, `feedback.css`): header plate (name, help line, "n / 338 answered", bar, "Not answered yet"), section chips with per-section counts, cards (pictures or Play, Keep / Rework, comment box, status line). A tap saves at once; a comment saves 1.2 s after typing stops or on blur (only once a verdict is picked). P1 field plates copied as CSS tokens (the page doesn't load the game's stylesheet); Rework is red (menus may use red, AGENTS §1). Guests see "Sign in to give feedback" with a link to the game.
- **Admin view** (`?admin`, `admin.ts`): totals per asset, most Rework first (then fewest Keep, then title), every comment with friend name, verdict and date, friend and group filters, CSV download (formula-looking cells defused). A non-admin gets "Admin only" (and the server's 403).
- **Server**: table `asset_feedback` (PK account_id + asset_id, verdict check, comment, created_at, updated_at; FK ON DELETE CASCADE), migration **0011_asset_feedback**. `feedbackRepo.answer` is ONE bounded transaction (count → cap → insert … on conflict update verdict, comment, updated_at; created_at kept). Routes `POST /account/feedback/mine | answer | all` (browser: `/api/...`).

## B-codes (technical, made here)

- **B1 Second build pass.** As a third Rollup input, the page's shared audio/gallery modules re-split the game's chunks (a new 75 KB `music` chunk in the game's first load). Built alone (`vite.feedback.config.ts`, `npm run build` = two passes into the same `dist/`), the game's files are **byte-identical to master** (same hashes, checked).
- **B2 `@topdown/shared/feedback` subpath.** The protocol's zod schemas are module-level calls Rollup can't drop; re-exported from the shared index they added 654 bytes to the game's shared chunk. They're imported by subpath instead (package `exports`).
- **B3 Identity = `/saved-runs` pattern (NR-2).** Cookie first, else the body's `localStorage` device token; Origin checked on all three routes. A 401 makes the page ask for a session once, then retry.
- **B4 Who may answer:** an account with a username (signed in). A guest: 403 `sign_in_required` → the page's sign-in panel. Name shown to the admin: the display name (username alongside).
- **B5 Limits:** 60 answers / min per account (in memory, `FEEDBACK_WRITES_PER_MIN`), 120 calls / min per IP on all three routes, body ≤ 2 KB (400 by size, 413 by Content-Length; the 2 KB HTTP guard already applies), ≤ 2,000 answers per account (a new asset over it: 429 `too_many_answers`; the count is not locked, so a race may pass a few over, which only bounds growth). The admin read is capped at 20,000 rows.
- **B6 Comments:** a comment over 280 is cut (trimmed, NUL / lone surrogates removed, never splitting a pair), not refused, up to 560 as sent; over that the body is refused. Never logged.
- **B7 Asset ids are not checked against the catalog** (the server doesn't know it; drawn in the browser): only their shape (`^[a-z0-9][a-z0-9_.-]*(/[a-z0-9_.-]+)+$`, ≤ 96). An id renamed later starts with no answers; the admin view shows an unknown id by its id.
- **B8 Preview frames only.** The page encodes only the cards' frames as PNGs (≈ 650 of 1,969: `collectPicked`); the gallery itself is unchanged. No "all frames" viewer on the card (the gallery page has them).
- **B9 = c: menu screens as screenshots** (designer 2026-12-16, via the main session: "B9 = c, screenshots of the menu screens on the feedback page"; this replaces the open (a)/(b)/(c) pick). A "Menus" group (`menus/<id>`) with one item per screen and its screenshot, Keep/Rework + comment like the others. **21 screens** (`apps/client/src/feedback/menus.ts` › `MENU_SCREENS`): start, lobby (host), Progress unlocks / training, survivor editor, account save / log in / forgot / recovery code / log out, settings, delete my progress, Report a problem, in-run menu / leave confirm / in-run settings, shop, evacuation vote, Results extracted / wiped, rotate your phone. Left out (say if wanted): the online-only in-run Players list and Save-and-quit confirm, the lobby as a guest, the start screen with saved games, the district sheet, and the overlays/notices (connection, server notice, install hint, graphics notice).
  - **Regenerate:** `npm run feedback:menus` (all) or `npm run feedback:menus -- lobby shop` (some) → `tools/feedback/shootMenus.mjs`: the client's Vite dev server on a free port, no game server (every `/api` answered in the page), each screen set through the game's own stores (like the DOM checks), the in-run screens over a real Practice solo run; Chromium **800 × 360 landscape at ×2** (the game is landscape-only; 800 × 360 is a layout-check size), the rotate overlay at 360 × 800; re-encoded as **WebP q 0.72** into `apps/client/src/feedback/menus/<id>.webp`. A listed screen with no recipe in the script fails the run.
  - **Size:** 21 files, **≈ 0.49 MB** in all (7–45 KB each).
  - **Only in the feedback build:** imported by `menus.ts` (`import.meta.glob`, hashed `?url`), used only by the feedback page; the game's first-load files are still byte-identical to master (sizes and hashes checked again after B9).
  - **Check:** `tools/checks/feedbackMenus.test.ts` (unit) fails when a listed screen has no `.webp`, a `.webp` is not listed, an id is not a valid answer key, or the total passes 1.5 MB; the browser check asserts every menu card's image is served as `image/webp`. Not a pixel diff.
  - **Stable ids:** the answer key is the screen id, not the file's hash, so answers survive a regenerated image.
  - Screenshot of the group at 375 px: `docs/art/10-13/friend-375-menus.png`.
- **B10 Sound volume follows the device's game settings** (the game's buses): a friend who muted Music in the game hears no music here.
- **B11 `/feedback` in Caddy:** `handle /feedback { rewrite * /feedback.html }` (otherwise the game's index.html fallback would load). `/feedback.html` works too.

## Tasks / Subtasks

- [x] Shared protocol `packages/shared/src/net/feedback.ts` (+ test) (AC 1–3)
- [x] Migration 0011 + `assetFeedback` schema; `feedbackRepo.ts`; merge rule note (AC 2)
- [x] `auth/feedbackRoute.ts` + limiters + app wiring (AC 1–3)
- [x] Catalog rules + gallery `collectPicked` (AC 1)
- [x] Sounds / music items (AC 1)
- [x] Friend page + admin view + CSS + `feedback.html` + second build pass (AC 1–3)
- [x] Caddy `/feedback`, CI smoke lines
- [x] Tests: route (PGlite, 12), real PostgreSQL (4), shared (3), client unit (11), browser check `tools/checks/feedbackDomLayout.test.ts` (4)
- [x] Slow `tools/checks` project: 368 passed (2 workers)
- [x] Real-browser run with a real server + PostgreSQL 16, screenshots `docs/art/10-13/`

## Test plan / what ran

- `apps/server/src/auth/feedbackRoute.test.ts` (unit, PGlite over HTTP): upsert keeps created_at and moves updated_at; body device token without the cookie, cookie wins; comment trim/cut/clean, 2× refused; 400 bad bodies, 413; 401 / 403 guest; 60/min per account; 120/min per IP; cap; foreign Origin 403 on all three; cascade on delete; 503; admin read + 403 for friend and guest, 401 without device.
- `apps/server/src/db/realPostgresFeedback.test.ts` (CI `postgres` job; run locally on PostgreSQL 16): 20 racing answers to one asset → one row, no error; 30 racing new assets with cap 10 → ≥ 10 saved, no error, then refused; cleaned comment stored / raw refused / verdict check; cascade.
- `tools/checks/feedbackDomLayout.test.ts` (slow, real Chromium, routes stubbed with `page.route`): the live catalog covers every frame once, nothing in "Other", every card has a picture or Play, no broken image, no horizontal scroll at 375 px; an answer POSTs verdict + comment + device token; earlier answer shown; filter; guest sign-in; friend `?admin`; admin sorting, `<script>` comment shown as text and not run, friend filter.

## Dev Notes

### What exists today (read before changing)

- `gallery/collect.ts`: `collectAssets()` unchanged in behaviour (it now calls `collectSome(() => null)`); `collectPicked(pick)` added. The bake wiring checks now look for `textureAssets(this, pick)`.
- Account routes identify by cookie (`accountRoutes.ts`); `/saved-runs` also reads the body token (8.6-B2) — copied here.
- `problem_reports` (10.6) nulls `account_id` on delete; `asset_feedback` cascades instead (a friend's answers go with their account, like their progress).

### Code rules (AGENTS §5, §7)

- No texture created (pictures are PNG data URLs of the gallery's frames; no `addGeneratedTexture` needed). NR-1: no direct storage (the device token comes from `guestTokens`). NR-2: `serverUrl()`, body-token fallback, the game link is `import.meta.env.BASE_URL`. NR-3: no protocol bump.

### Notes for the merge

- **Migration `0011_asset_feedback`** (journal `when` 1797447502084). If master gets another 0011 first, regenerate on top of master (never rename).
- **New routes:** `POST /account/feedback/mine`, `/account/feedback/answer`, `/account/feedback/all` (browser `/api/...`). New page: `/feedback` (and `/feedback.html`).
- **Caddyfile changed** (`handle /feedback`). It is baked into the web image, so the **normal deploy** carries it; Hermes needs nothing else. The migration runs with the normal deploy's migrate step.
- `apps/client` `build` script is now two passes; `packages/shared/package.json` gains an `exports` subpath; `apps/server/src/meta/merge.ts` lists `assetFeedback`; `db.test.ts` table list + 2 router-regex wiring checks updated.
- To make the designer an admin (already done if 10.11's `npm run admin -- add <name>` was run): nothing new.

### References

- epics.md › Story 10.13; AGENTS.md §5, §7; 10-6 story (reportsRepo, untrusted text); 10-11 (admin mark); 9.7g P1 (`overlay.css`).

## Dev Agent Record

### Agent Model Used

Claude (builder session, 2026-12-16)

### Debug Log References

- Live gallery dump: 1,969 frames, 137 textures, ~10 s to draw in Chromium (dev mode, 4-core box, load < 1).
- Build check: game first-load files identical to master (sizes and hashes) after B1 + B2.

### Completion Notes List

- Real browser (Playwright + Chromium, real server + PostgreSQL 16, own ports 25913/25914): guest sign-in panel; friend at 375 px: 338 items, 649 images, 0 broken, 0 cards without picture, answers saved and back after reload, filter, Play started a sound and the wave music (button went to Stop, no page error: audio OUTPUT not heard, headless); admin desktop and 375 px: sorting, counts, `<script>` shown as text, friend filter, CSV download.
- Not verified: a real phone (iOS Safari draw time and memory with ~650 PNG thumbnails; silent switch), sound by ear, Caddy route (validated only in CI: no Docker here).

### File List

- New: `apps/client/feedback.html`, `apps/client/vite.feedback.config.ts`, `apps/client/src/feedback/{main,catalog,sounds,api,admin}.ts`, `feedback.css`, `{catalog,api,admin}.test.ts`; `packages/shared/src/net/feedback.ts` (+ test); `apps/server/drizzle/0011_asset_feedback.sql`, `meta/0011_snapshot.json`; `apps/server/src/db/feedbackRepo.ts`, `realPostgresFeedback.test.ts`; `apps/server/src/auth/feedbackRoute.ts` (+ test); `tools/checks/feedbackDomLayout.test.ts`; `docs/art/10-13/*.png`.
- Changed: `apps/client/{package.json,tsconfig.node.json,vite.config.ts}`, `apps/client/src/gallery/collect.ts`, `apps/server/drizzle/meta/_journal.json`, `apps/server/src/{app.ts,db/schema.ts,db/db.test.ts,meta/merge.ts,net/limits.ts,net/rateLimit.ts}`, `packages/shared/{package.json,src/index.ts}`, `deploy/Caddyfile`, `.github/workflows/ci.yml`, `eslint.config.js`, `tools/checks/{accountUpgradeWiring,survivorEditorWiring,bossBakeWiring,charactersBakeWiring}.test.ts`.

### Change Log

- 2026-12-16: built (create-story recorded from the real code, then dev-story).

## Senior Developer Review (AI)

**Reviewer:** fresh agent, full three-layer `gds-code-review` (Blind Hunter, Edge Case Hunter, Acceptance Auditor), 2026-12-16, on `review-10-13` = `story-10-13` @ 3df56b5 merged with origin/master @ 66cbed7 (already up to date).
**Outcome: Changes requested.** 2 medium, 1 designer decision, 9 low, 2 nits. Security core holds: no way found to answer as / read another account, no admin bypass, no XSS, CSV defused.

### What ran (reviewer)
- **B1/B2 bundle identity, probed:** built master (clean worktree, own `@topdown` links) and the branch (both passes); sha256 of every `dist/` file. `index.html`, `main-BVEDlcBB.js`, `src-*`, `consumableIcons-*`, `urlOptions-*`, `vendor-phaser-CVN2MgQy.js` and every other game file are **identical**. Differences: `gallery-*.js` / `gallery.html` (expected: `collect.ts`), new `feedback-*.js|css`, `feedback.html`, and a **second Phaser** `vendor-phaser-B1FvWeyx.js` (L5).
- `REQUIRE_DIST=1 noCheatsInRelease` on the two-pass dist: 5/5. Touched tests (client feedback, shared feedback, `feedbackRoute`, `feedbackDomLayout`, `db.test`, the 4 wiring checks, `noUnregisteredTextures`): 12 files, 63/63 pass (2 workers).
- Not run here: `realPostgresFeedback` (no PostgreSQL server in this container: CI `postgres` job), docker smoke (CI `docker` job), a real phone.

### Findings

**M1 (medium) Writes of one card can land out of order; a pending comment timer overwrites a newer tap.** `apps/client/src/feedback/main.ts:245-277`. (a) `save()` never clears `timer`, and the timer replays the verdict captured when it was set: verdict Rework, type a comment, tap Keep within 1.2 s without the textarea blurring (iOS Safari: tapping a button doesn't move focus) → the timer fires `save("rework")` with a newer seq: server AND card end on Rework, the friend's Keep is silently lost. (b) Blur then click (desktop) or two fast taps put two POSTs in flight on separate pool connections; nothing orders them on the server, so the older can commit last while the card says "Saved" on the newer (`seq` only hides the stale reply). The `feedbackRepo.ts:4` doc ("a late write can't overwrite the newer tap") covers only failed writes. **Fix:** `clearTimeout(timer)` at the top of `save()`; the timer reads the current verdict when it fires; one request in flight per card (queue only the latest state, send it when the previous returns). Test: a fake `sendAnswer` resolving out of order + fake timers.

**M2 (medium) The art arriving rebuilds every card and drops what the friend is doing.** `main.ts:144-166` (`render()` → `list.replaceChildren()` on `fb-art`, also on the "Not answered yet" toggle). Sounds show at once, art takes seconds on a phone: a friend typing a comment on a sound card (before a verdict, so not yet saved) loses the text and focus; a pending 1.2 s timer and a "Saving…"/"Couldn't save" status belong to a detached card. **Fix:** build each card once, keep them in a `Map<id, HTMLElement>`, and on re-render re-append the existing nodes (and fill art wells in place), so drafts, timers and status survive.

**D1 (designer decision) Menu screens (B9) are left out; the epic's AC 1 lists "UI screens".** epics.md:3927 vs story AC 1 ("UI") and B9 "Designer pick needed: (a)/(b)/(c)"; the code ships (a) with the pick still open. Not a code defect: the main session asks the designer for the B9 code before `done` ((b) = a few catalog entries).

**L1 (low) A failed save stays counted as answered.** `main.ts:248`: `answers.set` + `paint()` + `changed()` before the POST, never rolled back on 429/503/timeout: progress counts it, "Not answered yet" hides it, `commentChanged` compares against the optimistic copy so it never retries; after reload the answer is gone. **Fix:** keep the last confirmed answer and restore it (or mark the card "not saved") on failure.

**L2 (low) The 2,000 cap is soft under concurrency.** `apps/server/src/db/feedbackRepo.ts:47-58`: count-then-insert at READ COMMITTED, no lock; parallel new-asset answers at 1,999 all pass (bounded by the 60/min limiter; the real-PG test documents "a race may pass a few over"). Extra rows past 2,000 also fall out of `mine()`'s `.limit(2000)`. Accept as documented, or `pg_advisory_xact_lock(hashtext(accountId))` / `SELECT … FOR NO KEY UPDATE` on the account row first (check the lock order against 10.1's delete).

**L3 (low) The admin view silently truncates at 20,000 rows.** `feedbackRepo.ts:70-81` `.orderBy(desc(updatedAt)).limit(20_000)`, no `truncated` flag in `FeedbackAllResponse`; summary in `main.ts` adminView reads as complete. Any signed-in account can fill 2,000 rows with regex-valid made-up ids (B7 accepts unknown ids), so ~10 such accounts push real friends' older answers out of the totals and CSV. **Fix:** return `truncated: rows.length === limit` and show it; optionally aggregate per asset server-side.

**L4 (low) Two Play taps while audio is loading.** `main.ts:191-215`: `playingBtn` is set only after `readyAudio()` resolves; a second tap (same or other card) during "Loading…" starts a second sound; the first's stop handle is overwritten (unstoppable) and its button keeps "■ Stop". A rejected `readyAudio()` leaves "Loading…" with an unhandled rejection. **Fix:** a per-tap token, ignore stale `.then`, `.catch` resets the button.

**L5 (low) The feedback pass ships a second Phaser; its comment says the opposite.** `apps/client/vite.feedback.config.ts:9` ("Files both passes make with the same content (Phaser) get the same hashed name") is false: `vendor-phaser-B1FvWeyx.js` (feedback) ≠ `vendor-phaser-CVN2MgQy.js` (game), +1.37 MB in the image and `/feedback` can't reuse the game's cached Phaser. Game unaffected (verified). **Fix:** correct the comment (accepting the copy is fine).

**L6 (low) B4 "username alongside" is not in the admin UI.** `main.ts:335` shows `name · verdict · date`; the friend dropdown shows `name (n)`. Two friends with the same display name can't be told apart (only the CSV has usernames). **Fix:** show `name (@username)` in the dropdown and comment lines.

**L7 (low, not verified on a device) iOS focus zoom.** `feedback.css:263` (textarea) and `:297` (select) are 15px; iOS Safari zooms on focus below 16px. **Fix:** 16px.

**L8 (low) Real catalog ids are checked against the id schema only on fixture frames.** `catalog.test.ts:61-67` uses 5 hand-made frames; `feedbackDomLayout.test.ts` doesn't assert every real item id passes `feedbackAssetIdSchema` (≤ 96, lower case). A future texture key with an upper-case letter or a long group (`layer_${m[1]}` in `catalog.ts:140` is not passed through `slugOf`) would give an item whose every tap is 400. **Fix:** in the browser check, assert every built item id passes the schema; run `m[1]` through `slugOf`.

**L9 (low) Every anonymous visit mints a guest account.** `api.ts:62`: a 401 on the page-load `/mine` calls `/account/session` (new guest row) only to then answer 403 `sign_in_required`. Same cost as opening the game, bounded by the session route's limit. **Fix (optional):** on the load `/mine`, a 401 shows the sign-in message without minting.

**N1 (nit)** `catalog.ts:48` "(the rest open with 'All frames')" contradicts B8 (no all-frames viewer).
**N2 (nit)** The feedback routes refuse a request with no `Origin` when `PUBLIC_ORIGIN` is set (`feedbackRoute.ts:127`), stricter than `/saved-runs` (`savedRunsRoute.ts:49`) which the doc says it copies. Fine for browsers; fix the doc wording.

### Checked and fine (dismissed)
- **Identity (B3):** cookie first, else the body token, always resolved through `device_tokens → accounts` (`findByTokenHash`); no account id from the client. `/mine` returns only `who.account.id`'s rows. Answering as someone else needs their device token (same bearer model as `/saved-runs`).
- **Admin gate:** `readAll` → `isAdminAccount` (username AND `isAdmin === true`) before any read; every non-401 failure → 403 `forbidden`; no other path returns other accounts' rows.
- **Untrusted text:** no `innerHTML` / `insertAdjacentHTML` / `document.write` in `src/feedback`, `feedback.html` or `collect.ts`; all text via `el()` → `textContent`. CSV `q()` prefixes `'` for leading `= + - @ \t \r` and doubles quotes; comments are trimmed server-side, so a leading space/newline before `=` can't pass. Comments are never logged (only a boolean).
- **Limits (B5/B6/B7):** IP 120/min before parse/DB; 60 answers/min/account; 413 on Content-Length > 2 KB, 400 on parsed > 2 KB; `cleanFeedbackComment` never splits a surrogate pair (may split a ZWJ grapheme: cosmetic); id regex + ≤ 96. IP taken the same way as `savedRunsRoute` / `reportRoute` (Blind Hunter's header-spoof concern is not new to this route).
- **Migration 0011:** FK `ON DELETE cascade`; 10.1's `deleteAccount` is a hard delete (`accountsRepo.ts:177-178`) so answers go with the account and its guests. Merge: `mergeGuest` only merges sources without a username, so a guest never has answers; "none to merge" is correct. The real-PG test asserts real row counts (cascade, upsert, race, cleaning).
- **Build:** the feedback pass copies the game's `manualChunks`/fixed admin-tools name but overwrote no game file (sha256 check above); cheat scan passes on the combined dist.
- **Caddy / smoke:** `handle /feedback` rewrites to `/feedback.html`, `no-cache`, before the catch-all; `/feedback.html` via the catch-all. CI greps the title on both paths and expects 401 from `/api/account/feedback/mine`.
- **NR-1/2/3:** no direct storage (`guestTokens.get()`); `serverUrl()`, body token, `BASE_URL` game link, no `location.origin`; no protocol bump. **§5:** no new textures, no gameplay numbers inline.

### E8-A3 claims
All 34 task-line / B-code / merge-note claims checked by the Acceptance Auditor with diff citations: verified except "231 art items / 1,969 frames / 338 total" (needs a live browser; the DOM check asserts only lower bounds), B4 (partly: L6), "copied from /saved-runs" (stricter: N2), and the deploy carrying Caddyfile/migration (out of scope, plausible).

### Review fixes (builder, 2026-12-16)
- [x] **M1** `6f707b3`: `saver.ts` (`CardSaver`): one request in flight per card, the latest wanted answer sent when the reply comes, a tap cancels the comment timer, the timer sends the verdict current when it fires. Test `saver.test.ts` (fake timers + replies resolved out of order: the reviewer's case a, three fast taps, the timer's verdict).
- [x] **L1** `6f707b3`: a failed save (failed / 429 / signed out) rolls the card back to the server-confirmed answer (count, filter and "Not answered yet" follow; the typed comment stays for a retry). Test in `saver.test.ts`.
- [x] **M2** `32d6268`: cards built once (`Map<id, card>`), sections inserted in page order as their items arrive; the filter hides / shows (`[hidden]`), never rebuilds. Browser check: a draft (no verdict) and its node survive the filter on/off and a second `fb-art`, and nothing is sent.
- [x] **L4** `4271846`: one sound at a time (a token per tap; a tap stops what plays or loads; a stale load never starts; a rejected load resets the button). Browser check: two taps in a row leave exactly one Stop, still one after 1.5 s, and a tap on it stops it.
- [x] **L3** `198ae42`: `feedbackRepo.all` orders by answers per asset (`count(*) over (partition by asset_id)`) then id then newest, reads limit + 1, returns `truncated`; `FeedbackAllResponse.truncated` (required); the admin summary says when it is cut. Test `feedbackRepo.test.ts` (6 junk ids newer than the real answers: the real ones stay in a 5-row read; truncated true/false at the edges).
- [x] **L6** `198ae42`: `name @username` in the friend list and on every comment line (browser check asserts both).
- [x] **L9** `8325ccf`: the page-load `/mine` shows Sign in on a 401 without calling `/account/session` (answers and the admin read still do). Test in `api.test.ts`.
- [x] **L7** `0279512`: 16 px textarea and selects.
- [x] **L5** `e856dfb`: comment corrected (the page ships its own Phaser copy, accepted).
- [x] **L8, N1** `3f7ab0f`: the browser check asserts every real item id passes `feedbackAssetIdSchema`; `layer_` slug through `slugOf`; preview comment wording.
- [x] **N2** `311502c`: route doc wording (stricter Origin check than `/saved-runs`, like `/account/report`).
- L2: accepted as documented (soft cap), no change.
- [x] **D1 / B9 = c** (designer 2026-12-16): the Menus group of screenshots, see B9 above.

### Re-review round 1 (narrow, fresh agent, 2026-12-16)

**Scope:** fix commits only: 6f707b3, 32d6268, 4271846, 198ae42, 8325ccf, 0279512, e856dfb, 3f7ab0f, 311502c, a964fac, on `rereview-10-13` = `story-10-13` @ 01c3bbc (already contains origin/master @ 66cbed7). **Outcome: no medium or high; 2 low, 2 nits.** M1, M2, L1, L3, L4, L6, L9 fixes hold.

**What ran**
- Touched tests (3 workers): `apps/client/src/feedback/*` (incl. `saver.test.ts`, `api.test.ts`), `feedbackRepo.test.ts`, `feedbackRoute.test.ts`, `packages/shared/src/net/*`, `feedbackMenus.test.ts`, `feedbackDomLayout.test.ts` (real Chromium, all 5 cases ran, none skipped): 21 files, 128/128 pass.
- **Saver exploit probe** (scratch test, not committed): 3,000 seeded random sequences of taps / typing / blur / timer advances / ok-or-failed replies. Invariants held on every seed: never more than one request in flight; after draining, `confirmed` equals the server's last stored answer; `saved` ⇒ `want == confirmed`; with no failure, the server ends on the last tapped verdict and the last typed comment. Targeted probes for a failed reply while a comment timer is pending: no stale send.
- **B9 bundle identity** (E8-A3, probe): `npm run build` on origin/master and on this branch, sha256 of every `dist/` file. Every game file (`index.html`, `main-*`, `vendor-phaser-CVN2MgQy.js`, every chunk) is **byte-identical**; the differences are `gallery-*`/`gallery.html` (collect.ts, as before), the feedback files, the second Phaser (L5, accepted) and 21 `*.webp`. The only file that references a `.webp` is `feedback-*.js`.
- `npx eslint tools/feedback/shootMenus.mjs tools/checks/feedbackMenus.test.ts apps/client/src/feedback`: clean (`tools/**/*.mjs` is linted; the script is not in the Vite inputs).
- **Screenshots, personal data:** all 21 looked at. Only made-up names (Mo, Lea, Sam), a made-up recovery code (`K7QX-…`), code `KX4P`, seed 4242/777; no real usernames, emails or tokens. The script stubs every `/api` call.
- Not run: the full gate, real PostgreSQL, the shoot script itself (needs a game run; output checked instead).

**Findings**

**R1-L1 (low) After a failed save, a blur saves the comment under the rolled-back verdict.** `apps/client/src/feedback/saver.ts:54` (`typed`). Card on Keep (confirmed); friend taps Rework with "arms wrong" in the box (iOS: the box keeps focus); the save fails → L1 rolls `want` back to Keep and shows "Couldn't save: tap again"; the friend taps elsewhere → blur → `typed(…, true)` sends `{ keep, "arms wrong" }`, the server stores Keep + the Rework reason, and the status says "Saved". Probed (scratch test: server ends on `{keep, "arms wrong"}`, state `saved`). Visible (Keep is lit) but easy to miss. **Fix:** in `typed()`, while the state is `failed` / `limited` / `signed_out`, don't send (keep the "tap again" status) until a tap; test: fail, then blur → nothing sent.

**R1-L2 (low) With "Not answered yet" ticked, the art arriving hides a card the friend just answered and is typing on.** `apps/client/src/feedback/main.ts:176-183` (`render()` calls `applyFilter()` for every card). Filter ticked, tap Keep on a sound/menu card (it stays, by design), start a comment → `fb-art` → `render()` → `applyFilter()` hides the card mid-typing (focus lost; the saver still saves, so no data loss). This is the M2 case through the filter. **Fix:** `render()` hides only the cards it just built (`c.hidden = todoOnly && answers.has(id)` on new cards + the section check); the full `applyFilter()` stays on the toggle.

**R1-N1 (nit) L3 doc overstates.** `apps/server/src/db/feedbackRepo.ts:39` "made-up ids one account sends can't push the real answers out": true for one account, but ~10 registered accounts answering the SAME 2,000 made-up ids get a per-asset count above a handful of friends and fill the 20,000 rows (same cost as the original L3). The new `truncated` notice makes it visible, which is the real fix. Reword the comment ("one account's made-up ids can't…; several colluding accounts can, and `truncated` shows it").

**R1-N2 (nit)** `apps/client/src/feedback/menus.ts:9` names `menus.test.ts`; the check is `tools/checks/feedbackMenus.test.ts`.

**E8-A3 claims checked:** "one in flight, latest last" (fuzz), "tap cancels the comment timer" (`saver.ts` `tap` → `cancelTimer`; probe), "rolls back" (`post` → `want = confirmed`), "cards built once; filter hide/show" (`main.ts` `cards` Map, `box` change → `applyFilter` only), "a stale load never starts / failed load resets" (`playing?.token !== token` in `.then` and `.catch`), "truncated" (`limit + 1` read, schema field required, summary text), "username beside the name" (both strings), "load read doesn't mint a guest" (`fetchMine` → `makeSession=false`), "16 px" (css), "imported only by the feedback page; game files byte-identical" (build sha256 above), "no real personal data" (images looked at). All verified.

### Re-review round 1 fixes (builder, 2026-12-16)
- [x] **R1-L1**: `CardSaver.typed` does nothing while the card is failed / limited / signed out: only a tap sends again. Test in `saver.test.ts` (failed, 429, signed out: blur and timer send nothing; the tap sends the latest comment).
- [x] **R1-L2**: `render()` filters only the cards it just built; the toggle still filters all. Browser check: filter on, answer a visible card, art arrives again: the card stays.
- [x] **R1-N1, R1-N2**: comment wording (`feedbackRepo.all`, `menus.ts`).

### Re-review round 2 (narrow, last round, fresh agent, 2026-12-16)

**Scope:** 189e0c9 (R1-L1), 71754bf (R1-L2), 5253242 (R1-N1/N2 wording), on `rereview-10-13` merged with `story-10-13` @ e32b42e. **Outcome: clean.**

- **R1-L1 holds.** The round-1 probe (Rework fails, then blur) now sends nothing; the server stays on Keep and the state stays `failed`. The 3,000-seed fuzz from round 1, run again on the fix, still holds every invariant: at most one request in flight; `confirmed` equals the server's last answer; `saved` ⇒ `want == confirmed`; with no failure, the server ends on the last tap and the last comment. No stuck state: the next tap sends `{ verdict, current comment }` (`saver.test.ts` new case: failed, limited and signed out). When nothing was ever confirmed, a comment typed after a failure shows "Tap Keep or Rework", which is also correct.
- **R1-L2 holds.** `render()` passes only the new cards to `applyFilter`. The section-hidden check still runs over every grid, and the toggle still filters every card. The browser check's new step (filter on → off, tap Keep on walker_c, `fb-art` → still visible) would fail on the old `applyFilter()`.
- **Wording:** both comments now match the code and the file path.
- **Ran:** `saver.test.ts`, the scratch probe and fuzz (not committed), and `feedbackDomLayout.test.ts` (real Chromium, all 5 cases ran): 14/14 pass. eslint is clean on the touched files.
- **Noted, no action (pre-existing, harmless):** after a failed save, a comment timer still pending since before the reply can re-send the already confirmed answer, and the status then reads "Saved" for what the card shows.

### Close-out (main session, 2026-12-16)

- Review: full 3-layer (M1, M2, L1–L9, N1, N2 fixed; L2 accepted), re-review round 1 (R1-L1, R1-L2, R1-N1, R1-N2 fixed), round 2 clean.
- B9 = c (designer 2026-12-16, "c"): Menus group with 21 screenshots. The designer accepted the screen list ("ok merge it").
- CI: docker job hit Docker Hub 429 (anonymous pulls) four times on e32b42e; green on the 5th run. Merged PR #80 as 88aa2e2.
