# Story 10.13: Assets feedback page

Status: review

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
- **B9 UI screens (menus) are not on the page:** they're HTML, not code-drawn textures, so the gallery can't draw them. The UI section has the HUD's code-drawn pieces (plates, buttons, weapon icons, pings, build icons, event markers, Behemoth HUD, level plates). **Designer pick needed:** (a) leave menus out (recommended: they're reviewed in the game itself), (b) add one item per menu screen without a picture ("open the game to see it"), (c) screenshots per screen (image files would ship).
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
