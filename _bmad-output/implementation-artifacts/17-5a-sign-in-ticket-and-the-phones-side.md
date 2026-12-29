---
baseline_commit: 77d39f3
---

# Story 17.5a: Sign-in ticket and the phone's side

Status: done

Read first: `AGENTS.md` (§2, §5, §6, §7), `epics.md` › Epic 17 (picks AC A, RM A, GU A; Story 17.5), `sprint-change-proposal-2026-12-29-controllers.md`, stories `7-1`, `7-2`, `7-6` and `10-1` in this folder.

Story 17.5 is split. **17.5a (this file)** is everything that does not need the TV's seats: the server, the phone's screens and a client module. **17.5b** (later) is the TV's seat UI and calls what is built here. Story 17.1 (controller input) is being built at the same time: **do not touch `apps/client/src/input/**` or `apps/client/src/scenes/**`**.

## Story

As a player, I want to be myself on a friend's TV by scanning a code with my phone, so that I keep my unlocks and earn my rewards there, and the TV can never spend or change anything on my account.

## Acceptance criteria

1. **Link ticket.** A TV page with no account can ask the server for a ticket: it gets a ticket id (for the QR link), a 6-digit code (the fallback) and a seat token only it knows. A ticket lives 2 minutes and is approved at most once. Ids are 128 random bits. Creating and polling are rate-limited per address.
2. **Polling.** The TV polls with the ticket id and its seat token: waiting, approved (with the account's name, look, unlocks and a join ticket), refused, or gone. Someone who only knows the ticket id (a photo of the QR code) gets nothing.
3. **Approve on the phone.** `/tv-link/<id>` (built by a helper beside `shareLink()`, NR-2) opens the question on a phone signed in to an account: "Play as <name> on this TV?", a "Remember me on this TV" switch that is OFF, Yes and No. A guest or signed-out phone is offered Log in or Save my progress first and comes back to the question. The account is the cookie's, never an id in the request.
4. **6-digit fallback.** The Account screen has "Enter a TV code". A right code leads to the same question. Wrong codes are limited (B5).
5. **Play-only token.** After Yes the seat token joins a room as that account: name, look, unlocks, and the run's rewards are banked to the account, exactly as from the account's own phone. It can only play: unlock, training, look, settings, upgrade, password recovery, log out, account deletion, saved-run list and delete, the feedback page and the admin mark all refuse it, with one test per endpoint. It never renames the account.
6. **Lifetimes.** Not remembered: the token dies 12 hours after the approval. Remembered: until removed, or after 90 days unused. At most 8 TVs per account (B4).
7. **TVs that remember me.** The Account screen lists my TVs (label and date) with Remove. Removing kills the token at once: no new join ticket, no new seat. A seat already in a run finishes that run (B6). The TV has its own "forget me" call.
8. **Guest claim (GU A).** The TV can make a claim ticket for a guest seat that banked a run. The phone link (or the 6-digit code) puts that guest seat's rewards on the account that scans it: once, within 2 minutes per ticket, and never when that account already has rewards from a run the guest played (B8).
9. **Client module.** `apps/client/src/net/tvLinkStore.ts` (NR-1) gives 17.5b: `createTicket`, `waitForTicket`, `seatSession`, remembered profiles (`saveProfile`, `listProfiles`, `forgetProfile`), `createClaim`, `waitForClaim`, `tvLinkUrl`. Unit-tested. No TV UI.
10. **No protocol change.** `NET_PROTOCOL_VERSION` stays. One migration (`tv_tokens`), generated, never renamed.
11. Normal phone games, logins, resets, deletes and banks are unchanged.

## Decisions (B-codes; the recommendation is taken, the designer or the main session can change any)

- **B1 Tickets live in the server's memory, not in the database.** They last 2 minutes and the game server is one process (rooms and `devicesInRooms` already rely on that). A restart drops live tickets: the TV shows a new code. At most 2,000 live tickets; beyond that creating answers 429.
- **B2 The seat token is made when the ticket is made** and given only to the TV. The ticket keeps its SHA-256. Approval writes that hash to `tv_tokens`. The phone never sees the token and the server never keeps it in clear.
- **B3 Play-only tokens have their own table, `tv_tokens`.** Every existing endpoint finds its account through `device_tokens` only (`accounts.findByTokenHash`), so a play-only token is "no account" for all of them, today's and tomorrow's, without a check to remember in each one. Only two places accept it: the room's ticket re-check and the new seat-session call. A play-only token can never become a device (`createGuest` refuses its hash).
- **B4 Lifetimes.** Not remembered: 12 hours (one evening; the epic's "dies with the session"). Remembered: no end date, but dropped after 90 days without use (use = a seat session, counted at most once a day). 8 TVs per account at most; a ninth approval drops the one unused the longest.
- **B5 Code guessing.** A code is typed on a phone signed in to an account. Wrong codes: 5 per account per 10 minutes and 10 per address per 10 minutes. With 100 tickets alive at once, 10 guesses hit one with probability 0.1 %. A guessed **sign-in** code gains nothing: the guesser can only sign **their own** account in on a stranger's TV seat for one evening, where it can only play. A guessed **claim** code does gain something (review L1): that guest seat's rewards go to the guesser and the friend at the TV is told they were already taken. Same odds and the same limit apply; it is accepted because the gain is one guest run's Supplies at 0.1 % per 10 guesses.
- **B6 Remove while playing: the seat finishes its run.** Its rewards are banked to the account as usual; the token gets no new join ticket and no seat in any new room. Dropping a friend's survivor mid-wave would punish the team for a tap on a phone.
- **B7 The label** is what the TV sends when it makes the ticket (≤ 24 characters, e.g. a name from the TV's settings), else the server reads the browser from the User-Agent ("Chrome on Windows"). It comes from the TV, so it is shown as text only.
- **B8 The guest claim is 7.6's guest merge.** A TV guest seat is a guest account, as a phone's guest is; its bank is 7.2's (one `run_rewards` row per run and account). The claim merges that guest into the account that scans (`mergeGuest`, the code a login uses): Supplies, lifetime Supplies, items, districts and stats add up by `MERGE_RULES`, the guest is retired (`merged_into`), and a late bank or top-up of that seat pays the account (7.6, 8.4–8.6 already handle it). Once: a merged guest can't be merged again. Refused when the account has a `run_rewards` row for any run the guest has one for (they played in it), so nobody is paid twice for one run. Consequence for 17.5b: a claimed guest seat needs a new guest identity (ask `seatSession()` again), and a guest seat should keep one identity until claimed.
- **B9 A claim ticket lasts 2 minutes**; the TV may make another while the guest is unclaimed. It is not tied to the room's phase: 17.5b stops showing it when Results closes.
- **B10 One link and one code space.** `/tv-link/<id>` serves both the sign-in and the claim; the server says which it is. "Enter a TV code" takes both kinds.
- **B11 A play-only seat never renames the account** (`setDisplayName` runs only for a device of the account).
- **B12 The seat-session call also makes and resumes guests** without a cookie, because one TV holds several identities and `/account/session` names one account per browser. Story 17.3 can use it for its guest seats. New guests count against the existing 20 per hour per address.
- **B13 A 12-hour sign-in is listed too** ("until 23:40"), so a Yes tapped by mistake can be removed.
- **B14 Other account actions.** A password reset removes every TV (it already logs out every phone). Logging the phone out does not. Delete my progress is refused with "Leave the game first" while a TV seat of the account is in a room, as for a phone.
- **B15 Approving and claiming are allowed while the phone is in a room** (the phone's own identity does not change).
- **B16 Entry point:** the account line of a signed-in phone gets a "TVs" link (start screen and hub), which opens the list with "Enter a TV code".

## API (server, all `POST`, JSON, `cache-control: no-store`, Origin checked like the other account routes)

TV side, no cookie read or written:

| Path | Body | 200 |
| --- | --- | --- |
| `/account/tv/ticket` | `{ label? }` | `{ ticketId, code, seatToken, expiresInMs }` |
| `/account/tv/poll` | `{ ticketId, seatToken }` | `{ status: "waiting" }` · `{ status: "approved", remembered, session }` · `{ status: "refused" }` · `{ status: "claimed", name }` · `{ status: "gone" }` |
| `/account/tv/session` | `{ token? }` | `session` = `{ kind: "account" \| "guest", token, ticket, account: { displayName, username }, remembered, expiresAt, progress }`; 401 `tv_gone` for a dead or unknown token |
| `/account/tv/forget` | `{ token }` | `{ ok: true }` |
| `/account/tv/claim` | `{ token, runId }` | `{ ticketId, code, expiresInMs }`; 409 `claim_nothing` (no reward of that run, not a guest, already claimed) |

Phone side, the `__Host-tdg` cookie names the account, which must have a username:

| Path | Body | 200 |
| --- | --- | --- |
| `/account/tv/find` | `{ ticketId }` or `{ code }` | `{ kind: "link" \| "claim", ticketId, label, expiresInMs, supplies? }` |
| `/account/tv/approve` | `{ ticketId, remember }` | `{ ok: true }` |
| `/account/tv/refuse` | `{ ticketId }` | `{ ok: true }` |
| `/account/tv/accept` | `{ ticketId }` | `{ ok: true, supplies, progress }` |
| `/account/tv/list` | `{}` | `{ tvs: [{ id, label, createdAt, remembered, expiresAt }] }` |
| `/account/tv/remove` | `{ id }` | `{ ok: true }` |

Errors answer `{ message }`: 400 `invalid_body`, 401 `no_account` / `need_account` (a guest phone), 403 `forbidden`, 404 `tv_ticket_gone`, 409 `already_played` / `claim_nothing`, 429 `rate_limited`, 503 `save_unavailable`.

Limits per address per minute: ticket 20, poll 300, session + forget + claim 60 together (one limiter), phone calls 30. Per account: approve / accept / remove 10 a minute; wrong codes as B5.

## Tasks / Subtasks

- [x] 1 Shared contract (AC 1–8): `packages/shared/src/net/tvLink.ts`: paths, zod schemas, lifetimes, error texts; exported from the index.
- [x] 2 Database (AC 5–7, 10): `tv_tokens` in `schema.ts`, `npm run db:generate`, `db/tvTokensRepo.ts` (approve, find, touch, list, remove, forget, guest claim), `accountsRepo` (`findSeatByTokenHash`, `deviceHashes` with TV hashes, `createGuest` refusing a TV hash, delete's new-TV check, `setDisplayName` for devices only), `deviceTokensRepo.logIn` reset removes TVs, exported `mergeGuest`.
- [x] 3 Tickets (AC 1, 2, 4): `auth/tvTickets.ts`, in memory, with a clock for tests.
- [x] 4 Routes (AC 1–8): `auth/tvLinkRoutes.ts`, limiters in `net/rateLimit.ts` + `net/limits.ts`, wired in `app.ts`.
- [x] 5 Room (AC 5, 7): `ticketStillCurrent` uses `findSeatByTokenHash`; `saveDisplayName` passes the token hash.
- [x] 6 Client module (AC 9): `net/tvLinkStore.ts` + tests; `tvLinkUrl` beside `shareLink()`; `parseTvLinkPath` in `net/route.ts`.
- [x] 7 Phone screens (AC 3, 4, 7, 8): `ui/TvLinkScreen.tsx` (question, claim, sign-in first), the "tvs" account view (list, Remove, Enter a TV code), `ui/tvLinkModel.ts` texts and state, `uiState.ts`, `App.tsx`, `main.ts` (open the link), CSS in the existing menu style.
- [x] 8 Tests: PGlite route tests incl. every exploit below; real-PostgreSQL races; a room test (a play-only seat joins as the account; a second seat of the same account is refused; a removed token joins unsaved); client unit tests; one Playwright check of the approve screen at 390 × 844.
- [x] 9 Docs: `docs/deploy.md` (the new table, tickets in memory), this file's record.

## Tests to write (exploits)

Reused ticket (approve twice; approve after refuse) · expired ticket (approve, poll, find) · poll with the ticket id and a wrong seat token · a flood of guessed codes (limit per account and per address; a right code after the limit is still refused) · a play-only token as the cookie on **every** existing account endpoint, with the database unchanged · a play-only token approving another ticket · a guest phone or no cookie approving · approving never takes an account id from the body · a removed TV's token: no session, no account in a room · expired 12-hour token · the ninth TV · a claim twice · a claim by an account that played in the run · a claim of someone else's guest without its token · a claim ticket for a full account's device token · a password reset removes TVs · delete refused while a TV seat is in a room · two approvals of one ticket at once and two claims at once on real PostgreSQL.

## Dev Notes

### What exists (read before writing)

- `auth/guestSession.ts`: `/account/session` resolves cookie then body token through `accounts.findByTokenHash`, else makes a guest. Sets the cookie. One identity per browser: unusable for several TV seats (B12).
- `auth/ticket.ts`: the join ticket is an HMAC of `accountId.tokenPart.expires` (10 min), bound to the guest token it was issued for. `RunRoom.checkAuth` reads it without a database; `ticketStillCurrent` (RunRoom.ts ~365) then checks that the token's row still names that account, in `onJoin`, `claimResume` and the lobby resume. A null answer seats the player unsaved, never refuses.
- `db/deviceTokensRepo.ts`: `logIn` (merge of a guest inside one `boundedTransaction`, lock order device rows → account → guest) and `logOut`. `mergeGuest(tx, accountId, guestId)` expects the account row already locked.
- `db/accountsRepo.ts`: the LOCK ORDER comment at the top is law. New paths: approve = device row `FOR UPDATE` (1) then account `FOR KEY SHARE` (2); claim = guest device row (1), account (2), then `mergeGuest` (3).
- `db/progressRepo.ts › addSupplies`: PK (run_id, account_id) is "already banked"; a merged guest's seat pays its payee and finds the run's row on either account. That is why a merge is the right claim.
- `auth/accountDelete.ts` + `accountsRepo.deleteAccount`: the route marks and room-checks every hash from `deviceHashes`; the transaction refuses a device that appeared meanwhile.
- `net/rateLimit.ts`: `SlidingWindowLimiter(limit, windowMs, now, keyOf)`; `ipKey` groups IPv6 /64.
- Colyseus routes: `createEndpoint(path, { method: "POST" }, async (ctx) => …)`; `ctx.error(status, { message })`; never zod in `onMessage` (not used here).
- Client: `net/account.ts › action()` is the pattern for a cookie call; stores are small modules with injected storage; `ui/AccountScreen.tsx` + `ui/accountModel.ts` hold the account forms and texts; `ui/uiState.ts` is the screen union; `main.ts` reads the path once at start.
- Caddy serves `index.html` for unknown paths, so `/tv-link/<id>` needs no deploy change; the Vite dev server does too.

### Guardrails

- Never log a token, a seat token, a code or a hash. Log account ids and counts.
- The clear seat token exists only in the create answer and on the TV.
- Compare secrets with `timingSafeEqual` on hashes.
- Money transactions (`approve`, claim) in `boundedTransaction`, never `withDbTimeout`.
- NR-1: remembered profiles only through `tvLinkStore.ts`. NR-2: links from `tvLinkUrl()`, calls from `serverUrl()`; the phone calls rely on the cookie as every account call does today (Story 13.x replaces them together); the TV calls use no cookie at all. NR-3: no bump.
- Red is allowed in menus. No new art: `.menu .ph .ac` classes.
- Exact version pins; no new dependency.

### Project Structure Notes

New: `packages/shared/src/net/tvLink.ts`, `apps/server/src/auth/tvTickets.ts`, `auth/tvLinkRoutes.ts`, `db/tvTokensRepo.ts`, `apps/server/drizzle/0013_*.sql`, `apps/client/src/net/tvLinkStore.ts`, `ui/TvLinkScreen.tsx`, `ui/tvLinkModel.ts`, tests beside each. Changed: `db/schema.ts`, `db/accountsRepo.ts`, `db/deviceTokensRepo.ts`, `rooms/RunRoom.ts` (two lines), `app.ts`, `net/limits.ts`, `net/rateLimit.ts`, `net/route.ts`, `ui/share.ts`, `ui/uiState.ts`, `ui/accountModel.ts`, `ui/AccountScreen.tsx`, `ui/App.tsx`, `ui/overlay.css`, `main.ts`.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 17.5]
- [Source: _bmad-output/planning-artifacts/sprint-change-proposal-2026-12-29-controllers.md] (C5, risks)
- [Source: apps/server/src/db/accountsRepo.ts] (lock order)
- [Source: _bmad-output/implementation-artifacts/7-6-upgrade-to-an-account.md], [7-2-earn-and-bank-supplies.md], [10-1 …]

## Dev Agent Record

### Agent Model Used

Claude (cloud builder session, branch `story-17-5a`).

### Debug Log References

- `npx vitest run apps/server/src/auth/tvLinkRoutes.test.ts` → 33 tests (PGlite + a real test server and real rooms).
- `TEST_DATABASE_URL=… npx vitest run --no-file-parallelism apps/server/src/db/realPostgres apps/server/src/db/realPg.test.ts` on a local PostgreSQL 16 → all real-PG files pass, incl. the 6 new races (`realPostgresTvLink.test.ts`).
- Browser: `docs/art/17-5a/browser-check.cjs` (Playwright + the preinstalled Chromium, own ports 5417 / 27175, a local PostgreSQL) → 29 / 29, phone upright 390 × 844 and sideways 844 × 390. Stills in `docs/art/17-5a/`.

### Completion Notes List

- **Built as specified, B1–B16 taken.** Three things were decided while building (same rule: recommendation taken, change freely):
  - **B17 The phone's TV screens are shown upright too.** A phone that scans a QR code is held upright, often with rotation locked, and its owner may play with a controller and never turn it. The question, the code entry, "My TVs" and the Log in / Save my progress forms opened from them skip "Rotate your phone" (`inTvFlow`, class `tv-link-flow`). Every other screen still asks to rotate. Found by the browser check (the question was hidden behind the rotate notice).
  - **B18 `/tv-link` without a usable ticket opens the code entry** (a cut or mistyped link is not a dead end).
  - **B19 A seat token is approved once at the database too** (`approve` answers `taken` when the hash is already a TV row; the route says "no longer on the TV"). The ticket already guaranteed it; the real-PostgreSQL race test asked for the same from the table.
- **The link opens after the game's loading screen**: the boot scene sets the start screen when the city is drawn, so `main.ts` opens the TV screen on that first start screen (no change in `scenes/**`).
- **Play-only is structural (B3):** nothing in the existing endpoints was changed to refuse the token. They read `device_tokens`; a TV token is not there. The test walks every endpoint with the token as the cookie (and in the body where a route reads one) and compares the account's rows before and after.
- **Existing tests touched, and why:** `guestSession.test.ts` (fakes got the new `findSeatByTokenHash`), `accountAuth.test.ts` (its spy follows the room's call to `findSeatByTokenHash`), `db.test.ts` (table list + `tv_tokens`), `meta/merge.ts` (`ACCOUNT_TABLE_MERGES` gets `tvTokens`: nothing to merge, guests have no TVs).
- **Code guessing, in plain numbers (B5):** 5 wrong codes per account and 10 per address in 10 minutes; then even the right code is refused for the rest of the window. A code lives 2 minutes among 1,000,000. With 100 codes on screens at once, the 10 guesses an address gets hit one with 0.1 % chance. A guessed sign-in code only puts the guesser's own account on a stranger's TV for one evening; a guessed claim code takes that guest seat's rewards (review L1). The QR link is not guessable (128 random bits) and is not counted.
- **NR-2 note:** the phone calls name the account by the `__Host-tdg` cookie, as unlock, training, look, delete and logout do today. Story 13.x has to carry all of them together for the iOS shell; the TV calls carry no cookie at all (tokens in the body), so they are native-ready.
- **Not verified:** no real phone or TV (Chromium phone emulation only); no QR code was scanned (17.5b draws it; the link was opened by URL); the claim screen ("Take +N Supplies?") was not driven in the browser (it needs a finished TV run; its API is covered by route and real-PG tests); iOS Safari's one-time-code keyboard for the code field; several game-server processes (tickets are in one process's memory, B1); the Docker stack (CI only). One browser run out of five stopped early in the upright pass on a test server that had already created several accounts from one address; a fresh server passed 29 / 29 twice. I could not see that run's failing line (only its total), so it is unexplained rather than proven to be the hourly account limit.

### File List

New
- `packages/shared/src/net/tvLink.ts`
- `apps/server/drizzle/0013_tv_tokens.sql`, `apps/server/drizzle/meta/0013_snapshot.json`
- `apps/server/src/db/tvTokensRepo.ts`, `apps/server/src/db/realPostgresTvLink.test.ts`
- `apps/server/src/auth/tvTickets.ts`, `tvTickets.test.ts`, `tvLinkRoutes.ts`, `tvLinkRoutes.test.ts`
- `apps/client/src/net/tvLinkStore.ts`, `tvLinkStore.test.ts`
- `apps/client/src/ui/TvLinkScreen.tsx`, `tvLinkModel.ts`, `tvLinkModel.test.ts`
- `docs/art/17-5a/*` (6 stills + the browser check script)

Changed
- `packages/shared/src/index.ts` (export)
- `apps/server/drizzle/meta/_journal.json`
- `apps/server/src/db/schema.ts` (`tvTokens`), `accountsRepo.ts` (`findSeatByTokenHash`, `setDisplayName` device-only, `deviceHashes` + TVs, `createGuest` refuses a TV hash, delete's new-TV check), `deviceTokensRepo.ts` (`mergeGuest` exported; a reset removes TVs), `testQueries.ts` (test helpers), `db.test.ts`
- `apps/server/src/meta/merge.ts` (`ACCOUNT_TABLE_MERGES.tvTokens`)
- `apps/server/src/rooms/RunRoom.ts` (two lines: `ticketStillCurrent` → `findSeatByTokenHash`; `saveDisplayName` passes the token hash)
- `apps/server/src/net/limits.ts`, `rateLimit.ts` (`FailureLimiter`, the TV limiters), `apps/server/src/app.ts` (routes), `apps/server/src/test/bootTestServer.ts` (limiter reset)
- `apps/server/src/auth/guestSession.test.ts`, `accountAuth.test.ts`
- `apps/client/src/net/route.ts` (+ test: `parseTvLinkPath`), `apps/client/src/ui/share.ts` (`tvLinkUrl`)
- `apps/client/src/ui/uiState.ts` (views "tv" / "tvs", `openTvLink`), `accountModel.ts`, `AccountScreen.tsx` ("TVs" link, the two views, upright class), `overlay.css`, `apps/client/src/main.ts` (opens the link)
- `docs/deploy.md`, `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Notes for 17.5b (from the review)

- **A new `seatSession()` guest for each run; never reuse a guest seat's token after Results** (main session's decision, review M1). The claim is for THIS run: a fresh guest per run means the seat never carries an older run, so "Take +N Supplies?" is that run's reward. If a guest ever does carry more, the question still states exactly what will be added (the guest's whole balance).
- **A claim is allowed while the guest seat is still in the room** (it happens on Results; review L4, decided). "One account, two seats in a room" after a claim is 17.5b's join check: the claimed guest token is dead (`tv_gone`), and the claimer's own account must not get a second seat.
- **Show the `/tv-link` address beside the 6-digit code** (review L6): a phone held upright never sees the "TVs" link (the start screen asks to rotate), so the code alone is a dead end there; `/tv-link` opens the code entry upright.

## Senior Developer Review (AI)

Independent review on PR #114 (2026-12-29): changes needed, 1 medium, no high. Fix commit: see the Change Log.

- [x] **M1 (medium) The claim question could understate what is added.** `claimable` showed the run's Supplies while `mergeGuest` moves the guest's whole balance (probe: older 5,000 + this run 180 → asked "+180", got "+5180"). Fix: `claimable` returns the guest's whole balance, the same number `claimGuest` reports, so question == result. Test: `tvLinkRoutes.test.ts` "review M1". 17.5b note added (fresh guest per run).
- [x] **L1 The B5 note was wrong for claim codes.** A guessed claim code does gain a stranger's guest run. B5, the completion note and the comment in `net/limits.ts` corrected. No code change.
- [x] **L2 `prune` could drop a ticket being answered** (begin at 119.9 s, another call at 120.1 s, settle → the TV polled "gone" while the `tv_tokens` row existed). Fix: `prune` skips `busy`. Test in `tvTickets.test.ts`.
- [x] **L3 `FailureLimiter` kept idle keys.** Fix: a sweep in `fail()`, at most once per window. Test in `rateLimit.test.ts`.
- [x] **L4 A claim while the guest seat is in a room**: decided, no change (see the notes for 17.5b).
- [x] **L5 `approve` accepted a seat hash that is already a device token.** Fix: answers `taken`. Test: `tvLinkRoutes.test.ts` "review L5".
- [x] **L6 The "TVs" link is hidden in portrait**: no change here; note for 17.5b added.
- [x] **L7 The API table said forget 20 and claim 20 a minute**; the code shares the 60 / minute session limiter. Table corrected.
- [x] **Re-review L-a / L-b (lows) The claim's result amount.** It was the guest's balance read before the guest was locked, and it left out what the merge refunds (account owns assault_rifle, guest bought it too with 300 left → said +300, real +500). Fix: the result is the scanning account's `after − before` Supplies, both read inside the claim's transaction with the account locked. The question amount is unchanged (the guest's balance), so with a refund the result can be higher than the question, never lower. Test: `tvLinkRoutes.test.ts` "re-review L-a/L-b". Checked by the main session, no further re-review.
- [ ] **L8** goes to `deferred-work.md` (owner: main session); nothing changed here.

## Change Log

- 2026-12-29: Story 17.5a built: sign-in tickets, play-only TV tokens, "My TVs", the guest claim, the client store and the phone's screens (B1–B19).
- 2026-12-29: Review fixes (M1, L1, L2, L3, L5, L7; notes for 17.5b from L4, L6).
- 2026-12-29: Re-review fix (L-a / L-b): the claim reports the account's real gain.

## Main session close-out

PR #114 merged as ffaa35c9 on 2026-12-29 after the full review, one narrow re-review (clean) and the main session's check of 4a721c0 (diff read: the result is after − before of the scanning account, a display number only).
