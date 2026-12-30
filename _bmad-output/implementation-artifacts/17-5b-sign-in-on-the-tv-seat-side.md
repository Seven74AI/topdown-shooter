---
baseline_commit: c7a108b
---

# Story 17.5b: Sign in on the TV with your phone: the TV seat's side

Status: done

Read first: `AGENTS.md` (§2, §5, §6, §7), `epics.md` › Epic 17 (picks AC A, RM A, GU A; Story 17.5), `17-5a-sign-in-ticket-and-the-phones-side.md` (API, B-codes, "Notes for 17.5b"), `17-3-controller-seats-on-the-tv.md` (seats, B3, B19, B21, "Notes for the merge › 17.5b"), ADR-09.

17.5a built the server, the phone's screens and `net/tvLinkStore.ts`. This story is the TV: the seat's card in the lobby, who a seat is, and the guest's claim line on Results. Story 17.4 is built at the same time (each seat's shop, building, vote, seat menu, Results buttons): **do not change `tvSeatRun.ts`'s run-phase code, `ui/TvSeatMenus.tsx` or the Results buttons.**

## Story

As a player, I want to be myself on a friend's TV, so that I keep my unlocks and earn my rewards.

## Acceptance criteria

1. **The seat's card.** A on a controller (Enter on the keyboard) in the TV lobby opens that seat's card: a QR code of `tvLinkUrl(ticketId)` (NR-2), the 6-digit code with the short address `/tv-link`, the time left, and "B: play as guest". The QR is scannable from a sofa on a 1080p TV with 4 cards open and readable at 1280 × 720 (B16).
2. **Sign in.** A signed-in phone that scans it answers 17.5a's question; Yes makes the seat join the room as that account (`seatSession(token)`): its name, look and unlocks. The code works once, for 2 minutes; it is renewed when it runs out (B5). The TV never sees a password.
3. **Remembered names.** With "Remember me on this TV" the profile is saved through `tvLinkStore` (NR-1). Next time the card opens on a short list: the remembered names, "Scan to sign in", "Guest" (B3). A remembered seat can only play. "Forget me" per name, with a confirm that opens on its safe line (B6). A token the server refuses (`tv_gone`) drops the profile with a short note (B13).
4. **Guest.** B plays as a guest with the starter kit. A guest seat has a fresh guest identity for every run (B9). On Results a guest seat with a saved reward shows one claim line: QR, code, address, time left; "Saved to <name>" once an account took it (B14).
5. **One account, one seat.** The same account cannot hold two seats in one room: refused on the TV with a short note (B7), and the server's own refusal (`already_joined`) is shown too. Tested against a real server.
6. **Reload and resume.** After a TV reload mid-run a signed-in seat comes back as the same account and a guest as the same guest. A saved game resumes with the same accounts and the same guests. The host seat's saved-games list is the host seat's own (B17).
7. **Controller rules.** Everything by controller per seat. A press never acts on a card state that appeared under it (B4). Mashing A never signs anybody in (B2, B3).
8. **Security.** The seat token is never in a URL the TV shows and never logged. Polling stops when the card or Results closes or the page leaves (`AbortController`). A remembered profile cannot spend or change anything (one refusal tested from the TV side).
9. No protocol bump. One small server addition (B17). Numbers in the balance file (`controls.tvSeats`), golden digest re-pinned.

## Builder's choices (B-codes; the designer was not asked, the recommendation is taken)

| Code | Choice taken | Why |
| --- | --- | --- |
| B1 | **A seat first has a card, then joins.** A opens the seat (it counts as one of the 4) with state "card" and no room connection; it joins the room once it is somebody (account or guest). Its colour is the room's next free one at that moment | One join with the final identity: no leave-and-rejoin on sign-in, no server change |
| B2 | **No remembered names: the card opens on the QR.** B = play as guest. A does nothing | The epic's line "shows a QR code and offers B to play as a guest"; a masher of A gets nowhere |
| B3 | **With remembered names: the card opens on a list**: the names (most recent first, at most 8), "Scan to sign in", "Guest". **The focus opens on "Guest"**. ▲ ▼ (d-pad or left stick) moves, A picks, B closes the seat. From the list's "Scan to sign in", B goes back to the list | A masher of A becomes a guest, as before this story; a name needs a deliberate ▲ |
| B4 | **Guard:** every pending press is dropped when the card changes, and presses are ignored for `cardGuardS` 0.4 s after a change (also after the seat opens and after a join) | 17.2 / 17.3 review lessons |
| B5 | **Renewing:** a code that runs out is replaced by a new one at once, `linkRenewals` 4 times (10 minutes in all); then the card says "Code ran out" and A asks for a new one | A card left open must not ask the server for ever |
| B6 | **Forget me:** X on a remembered name asks "Forget <name> on this TV?" with "Keep" (focused) and "Forget"; B = keep | Confirm on the safe line |
| B7 | **Same account twice:** a remembered name that already has a seat at this TV is dimmed ("playing") and can't be picked; a scan answered by an account that already has a seat here is refused with "<name> already has a seat", the new token is forgotten on the server and the card shows a new code. From another device (a phone, a second TV): the server's `already_joined` → "<name> is already in this game" and the card reopens. In a run the server's rule is unchanged (the newest connection of an account takes its seat) | 17.3's note; the server treats one account as one seat |
| B8 | **A seat opened during a run joins as a guest at once**, no card (the lobby is not on screen; 8.2's late join) | Scope; 17.4 owns the run's screens |
| B9 | **The guest rule: a chair's guest is the same from the moment it sits until the run it played reaches Results.** When the room goes back to the lobby, every guest seat that got a saved reward on those Results (or was claimed) is given a new guest: it leaves and joins again, one seat after the other in the order they sat, each waiting for its slot to be free (same colour; when every seat is a guest the host role ends on the first seat again). Before Results (reload, lost controller, Save and quit and resume another day) the chair keeps its guest: its token stays in `tvChairStore`. If the server can't make a new guest (20 new guests per hour per address, or offline) the seat keeps its guest (its next claim says the whole balance, 17.5a M1); a CLAIMED seat that can't get one plays on unsaved. **As amended by the review (M1, M2, M3, L1): ONLY this lobby swap gives a chair a new guest** (a seat coming back to its run, a reload, a controller found again, a new sit of the chair all keep the guest, even a paid one). **Three guests are NOT swapped and so keep their guest across runs:** one that still has a saved game; the host's seat while anybody else stays in the room (a phone, a signed-in seat, a guest that is kept), so it keeps the host role; and any seat when the server has no new guest. Such a guest's next claim hands over everything it has not claimed before. A host whose reward was CLAIMED swaps all the same (its guest no longer exists) and may lose the host role | The 17.5a decision "a fresh guest per run" without breaking 17.3's reload and resume |
| B10 | **A signed-in seat's token** lives with this tab's seat list (`sessionStorage` through `tvChairStore`, NR-1), so a reload returns the same account; a remembered one is also in `tvLinkStore`'s profiles. A sign-in that was NOT remembered is forgotten on the server when its seat ends, however it ends (review L2: B in the lobby, "Leave the game", its controller gone, a refused join, the room closed or replaced). Not covered: the tab closed or the TV switched off: that token stays valid for at most 12 hours (`TV_SESSION_TTL_MS`), play-only, and is in no storage that outlives the tab. No `pagehide` call: that event also fires on a reload, which must bring the same account back (AC 6) | "Dies with the session" |
| B11 | Names: an account seat shows the account's name; a guest is "Player N" (17.3 B4) | |
| B12 | The account's look goes in the join (`session.progress.look`) | "my name, look and unlocks" |
| B13 | `tv_gone` when a name is picked: the profile is dropped, "<name> was removed from this TV", back to the list. `tv_gone` or no answer when a seat RETURNS to a run: it joins with its token alone (the server's takeover by token: it finishes its run, 17.5a B6) | |
| B14 | **Claim line:** made by itself when a guest seat's `run.rewards` says saved with more than 0; renewed `claimRenewals` 4 times, then "Code ran out"; stops when Results closes. No button | 17.4 owns the Results buttons |
| B15 | The TV sends no label: the phone's list shows the browser ("Chrome on Windows", 17.5a B7) | No keyboard on the sofa |
| B16 | **QR size: 6 px per module at 1080p, 4 px at 720p** (`floor(6 × screen height / 1080)`, never under 3): 37 modules + the 4-module quiet zone = 45 → 270 px at 1080p, a quarter of the screen's height at any size. On a 55-inch TV a module is 3.8 mm; a 12-megapixel phone at 3 m sees it about 4.5 pixels wide (a reader needs 2 to 3). Whole pixels per module, so no module is blurred. Error correction M as `qrPath` has it. The claim line's QR is 4 px per module at 1080p (two thirds of that distance; the 6-digit code is the fallback) | AC 1 |
| B17 | **Server addition: `POST /account/tv/saved-runs { token }`** answers a seat token's saved games (a play-only token's account, or a guest seat). The general `/saved-runs` keeps refusing a play-only token (17.5a AC 5 and its test are untouched). Shares the seat-session limiter. Read-only | Without it a signed-in host could not see, so not resume, its saved TV game: the resume itself already works for a play-only seat (`ticketStillCurrent`) |
| B18 | Layout: the cards take the place of the "Press ✕ or A" plate (which shrinks to one line under them), two per row; the players' rows stay on the right | Plain, in the lobby's style; the designer has not picked this look |

## Tasks / Subtasks

- [x] T1 Balance `controls.tvSeats`: `cardGuardS` 0.4, `linkRenewals` 4, `claimRenewals` 4 (schema defaults); re-pin the golden digest (AC 9)
- [x] T2 Server B17: shared path + schema, the route, wiring, tests (PGlite route test: account token, guest token, dead token, a device token of a full account refused)
- [x] T3 `net/tvLinkStore.ts`: `seatSavedRuns(token)`; `net/tvChairStore.ts`: who sits on each chair (`SavedTvSeat.who`), the guest token's "spent" mark; `net/tvSeatIdentity.ts`: the new `seatIdentity` (account / guest through `seatSession`, the B9 and B13 rules) + tests
- [x] T4 `net/tvSeatCard.ts`: the card's state machine (scan / list / confirm / working / note), ticket life (create, wait, renew, abort), Phaser-free, deps injected + tests
- [x] T5 `net/tvSeats.ts`: state "card", the card's frame, join with the chosen identity, B7 checks, B8, B9's swap after Results, `tokenOf(chair)`, run id and rewards per seat, snapshot fields (name, kind, card) + tests
- [x] T6 `net/tvSeatClaims.ts`: claim tickets per guest seat on Results + tests
- [x] T7 UI: `ui/TvSeatCard.tsx` (card, QR), `TvScreen.tsx` (cards, saved games by the host seat's token), `ui/TvClaims.tsx` on Results, CSS
- [x] T8 `connection.ts › joinSeat` look; `main.ts` wiring
- [x] T9 Real-server tests (`tools/tv/tvSignIn.test.ts`, the seats rig with accounts): ticket → approve → the seat is the account (name, unlocks); expiry and renew; remembered next time; forget; `tv_gone`; two seats one account; guest claim once; reload mid-run; resume a saved game; a play-only refusal
- [x] T10 Browser check `tools/checks/tvSignInDomLayout.test.ts` (1–4 cards at 1280 × 720 and 1920 × 1080, layout, QR decoded with `jsqr`); stills `docs/controllers/stills-17-5b/`
- [x] T11 gate:fast, slow tests touched, PR, CI; "Notes for the merge"

## Dev Notes

### Today's code

- `net/tvSeats.ts`: `sit(pad)` makes a `Seat` and joins at once through `deps.identity(chair)` → `deps.join`. States "joining" / "in" / "lost". `frame()` reads each seat's buttons per phase (`lobbyFrame`, `resultsFrame`, the run's `seatFrame`). `save()` writes this tab's seats (`chair`, `pad`) for a reload; `open()` brings them back as "lost". A seat's room swallows every message but `run.joined`, `net.pinged`, `lobby.resume.refused`, `run.save.failed`.
- `net/tvSeatIdentity.ts`: the chair's guest token + `/account/session` without the cookie. `net/tvChairStore.ts`: chair tokens (`localStorage`), this tab's seats (`sessionStorage`).
- `net/tvLinkStore.ts` (17.5a): `createTicket`, `waitForTicket(ticket, { signal })`, `seatSession(token?)`, `saveProfile`, `listProfiles`, `forgetProfile`, `dropProfile`, `createClaim`, `waitForClaim`. Never throws.
- Server: `/account/tv/session` without a token makes a guest (20 per hour per address, shared with phones); with a guest seat's or a play-only token gives a join ticket; 401 `tv_gone`. Lobby: `sameSeat` → `already_joined`; run: takeover. A consented leave in the lobby frees the slot; the host moves to the longest-connected member (`nextConnectedHost`).
- Each seat's connection gets `run.started { runId }` and its own `run.rewards { runId, status, total }`.
- `ui/TvScreen.tsx`: the lobby (join plate left, 4 rows right). `ui/ResultsScreen.tsx`: on a TV the foot is `<TvResultsHint />`.
- `net/qr.ts › qrPath(text)`: one SVG path in module units, quiet zone included.

### Guardrails

- The seat token and every token stay inside `tvSeatCard` / `tvSeatIdentity` / the stores: not in the snapshot, not in the DOM, not logged. The QR holds `tvLinkUrl(ticketId)` only.
- NR-1: storage only through `tvChairStore` and `tvLinkStore`. NR-2: `tvLinkUrl()` and `serverUrl()`.
- No allocation per frame in a run: the card and the claims only exist in the lobby and on Results; the snapshot is rebuilt on change only.
- Colyseus rules of §5 for the new route (`createEndpoint`, `ctx.error`).
- Own ports for browser checks; stop by PID.

### Testing

Units beside each module; real server through `tools/tv/tvSeatsRig.ts` (PGlite accounts, the phone's calls made with a cookie as `tvLinkRoutes.test.ts` does); the browser check as `tvSeatsDomLayout.test.ts` launches Chromium. Page loads in short cases; nothing over ~15 s.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 17.5]
- [Source: _bmad-output/implementation-artifacts/17-5a-sign-in-ticket-and-the-phones-side.md]
- [Source: _bmad-output/implementation-artifacts/17-3-controller-seats-on-the-tv.md]

## Dev Agent Record

### Agent Model Used

Claude (gds-dev-story), cloud session, branch `story-17-5b`.

### Debug Log References

- The first real-server run of "the phone removed this TV" found a real fault: `seatIdentity` reused the chair's join ticket from an earlier join (9 minutes), so a name whose TV had just been removed on the phone still sat down (unsaved, under the account's name). Fixed: an account seat's session is always asked anew.
- The first browser run found the QR codes on part-pixels (the lobby is centred: x = 227.33). Fixed: `TvQr` moves itself onto the nearest whole pixel after every layout; the check asserts whole pixels.
- The server's `already_joined` refusal of a sign-in that was not remembered left its token alive (12 h). Fixed in `backToCard`.
- Test-only mistakes on the way (not product faults): a mocked clock with fractions of a ms (the ticket's `expiresInMs` is an integer), asking the phone's list every 10 ms (10 calls a minute per account), the claim's `accept` body.

### Completion Notes List

**What was built**

- The seat's card (`net/tvSeatCard.ts › SeatCard`, `ui/TvSeatCard.tsx`): QR code, 6-digit code, the short address, the time left, "B: play as guest"; with remembered names a list that opens on "Guest"; "Forget <name> on this TV?" opens on "Keep"; notes for every refusal. A seat with a card is not in the room (B1).
- Who a seat is (`net/tvSeatIdentity.ts`): an account through `seatSession(token)`, or the chair's guest by the B9 rule. The chair store keeps who sits where for this tab (B10) and the guest's "spent" mark.
- The claim on Results (`SeatClaim`, `ui/TvSeatCard.tsx › TvClaims`): one cell per paid guest seat, one code per Results, "Saved to <name>".
- The guest swap after Results (B9) in `tvSeats.ts › resultsOver / swapGuest`.
- Server B17: `POST /account/tv/saved-runs { token }` (`tvLinkRoutes.ts › seatSavedRuns`), read-only, on the seat-session limiter. No protocol bump.

**Where the built thing differs from the task lines**

- T6 / T7: the claim's logic is in `net/tvSeatCard.ts` (class `SeatClaim`) and its component in `ui/TvSeatCard.tsx` (`TvClaims`), not in files of their own (`tvSeatClaims.ts`, `TvClaims.tsx`).
- B13: after a dropped name the card goes back to the list, or to the code if no name is left.
- B14 / B18 on Results: the claims are one ROW of up to four cells (QR on top, name · +Supplies, time, code), with one line above ("Guests: scan to keep your Supplies, or type your code at <address>"), not one line per seat: four lines did not fit under the table at 1280 × 720.
- B16 on Results: 4 px a module at 1080p, 3 px at 720p (the floor of 2.67 would be 2: the minimum 3 applies).
- The card shows the time left in its bottom line (right), not under the code (height).

**Checks**

- Units: `tvSeatCard.test.ts` (14), `tvSeatsSignIn.test.ts` (11), `tvSeatIdentity.test.ts` (6), `tvChairStore.test.ts`, `ui/TvSeatCard.test.ts` (5), server `tvLinkRoutes.test.ts` (+1, B17).
- Real server (`tools/tv/tvSignIn.test.ts`, 14 cases with the reviews' five, PGlite accounts, the game's own `TvSeats` + `seatIdentity` + `tvLinkStore`): sign-in with name and unlocks and a play-only refusal from the TV side; expiry, renew and "ran out"; the asking stops (B, controller gone, page leaving); remembered next time, the same account refused on a second seat, Forget me; `tv_gone`; the server's `already_joined`; guest claim once and the new guest after Results; reload in a wave; save and resume with the account and the same guest, the host's saved list by its seat token.
- Real browser (`tools/checks/tvSignInDomLayout.test.ts`, 7 cases): 1–4 cards at 1280 × 720 and 4 at 1920 × 1080: on screen, nothing covered or cut, text sizes, QR in whole pixels at 4 / 6 px a module, each QR read by jsQR from a screenshot.
- Stills: `docs/controllers/stills-17-5b/` (10), made by `tools/tv/tvSignInStills.ts`.
- 17.3's browser check, stills script and delay measurement press B after A now (the card).

**Not verified**

- A real phone's camera reading a real TV across a room (glare, focus, a 4K TV's scaling); real controllers; Safari and Firefox.
- The Results claims have no layout assertion in CI (a run in the browser costs over 15 s): looked at in the stills at 1280 × 720 and 1920 × 1080 with 4 players, and their QR codes were read by jsQR from those stills once, by hand.
- The production address (`hordes.sevend.io/tv-link`, 24 characters) is one character longer than the test's; the line has room for about 30.

**Open point for the main session (not a designer pick): the server's limit of 20 new guests per hour per address** is shared by phones and TV seats of one home. Four guest seats take 4 new guests per run after the first, so the fifth or sixth run within an hour gets none: the seats then keep their old guest (B9: play goes on, saved; the next claim hands over the whole balance). A separate, higher limit for `/account/tv/session` guests would remove it (server change, not done here).

### Notes for the merge

**For 17.4 (same files):**

- `net/tvSeats.ts`: `SeatState` gained `"card"`. A seat with a card has `room === null`, `slot === -1` and is in `seats` (it counts as one of the 4): anything that walks the seats for the room's players must skip `seat.card` / `state === "card"` (`TvScreen.tsx › seatAt` does). New `Seat` fields: `card, account, token, name, runId, paid, paidRun, claim, claimed, stickDir, guardUntilMs`. `TvSeatView` gained `name, signedIn, card, claim`. New public `tokenOf(chair)`.
- Edited places in `tvSeats.ts` (conflicts are likely there, all kept local): `frame()` (the phase-change block, the card branch at the top of the seat loop, `claimFrame` on Results), `sit()` (opens a card in the lobby when `deps.signIn` is set), `join()` (identity with `seat.account`, the `gone` / same-account / `already_joined` returns to the card), `attach(seat, room, who?)` (token, name, the guard, `RUN_STARTED` / `RUN_REWARDS` listeners), `remove()` (forgets a not-remembered token), `lobbyFrame` (reads nothing before `guardUntilMs`), `save()` / `open()` (`who`), `publish()`.
- `tvSeatRun.ts`, `ui/TvSeatMenus.tsx` and the Results buttons are untouched.
- `ResultsScreen.tsx`: the TV's foot is now `<TvClaims />` then `<TvResultsHint />` in a fragment. 17.4's Results buttons go where the hint is; keep `<TvClaims />` above them. With 4 players and guest codes the Results card just fits 1280 × 720: anything 17.4 adds to Results needs a look at that size.
- **After Results, paid guest seats leave and join again** (B9; one after the other; each takes one "saved games?" call, one new-guest call, the leave (up to 1.5 s), the wait for its slot to be free (up to 1.5 s) and the join: well under a second each on a healthy line, up to about 3 s plus the calls' own time on a bad one, so up to about 15 s for four seats in the worst case): their `slot` is −1 and their ready flag is off for that moment. A "play again" flow that wants everyone must wait for `seats.every(s => s.state === "in" && !s.busy)`. **The host CAN start without a swapping seat** (the server counts the members that are in the room: a seat between its leave and its join is not one): that seat then joins the run late, by 8.2's late-join rule. The host's seat itself is swapped only when every other member of the room is a seat swapping here (review M3), and then first, so the role ends on it again; otherwise it keeps its guest and the role.
- A press of A in the TV lobby opens a card now; B (or Backspace) = guest, read 0.4 s after the card appeared, and the seat's first lobby press is read 0.4 s after it sat. Every browser check or script that seats controllers must do A, wait 0.5 s, B, wait 0.5 s (`tvSeatsDomLayout.test.ts` shows it). `startSeatsRig` is unchanged unless `signIn` is passed (no cards): rig tests keep working.
- Balance: `controls.tvSeats` gained `cardGuardS`, `linkRenewals`, `claimRenewals`; `GOLDEN_DIGEST` is 303585870 here (after 17.7). Whoever merges second re-pins.
- Each seat's account for the in-run shop / unlocks: the server already gives a signed-in seat its unlocks at the start (`truth(slot).unlocks`, tested). A seat's token for a seat-scoped HTTP call is `tvSeats.tokenOf(chair)`; a play-only token is refused by every account endpoint except `/account/tv/session` and `/account/tv/saved-runs`.

**For 17.6:**

- The lobby's join plate has two layouts: the big "Press ✕ or A" plate (no card open) and `.tv__join--cards` (the cards, then one line "Press ✕ or A on your controller to join · Game ABCD"). The game code stays visible in both. A phone's QR code or code line added to the plate must fit both; 4 cards + the line use the plate's whole height at 1280 × 720.
- `/tv-link` is typed by hand from the TV: keep that address short and stable.

### Senior Developer Review (AI)

**2026-12-30, review of PR #123 at 711c773 (fresh agent, full review): changes requested. 0 high, 3 medium, 8 low.** Security side clean (route, tokens, tickets, QR links, masher). All faults in the guest rule B9.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| M1 | A returning guest seat could get a NEW guest mid-run and lose its survivor (any identity call for a "spent" chair made one; "spent" stayed set when the lobby swap got no guest) | `seatIdentity(chair, as, { renew })`: a paid chair gets a new guest only with `renew`, and only the lobby swap passes it (`TvSeatsDeps.identity(chair, as, renew)`); joins and rejoins never do | units `tvSeatIdentity.test.ts`, `tvSeatsSignIn.test.ts` "review M1"; real server `tvSignIn.test.ts` "review M1" (limit at the swap, next run, reload in wave 1: same accounts, same slots, 2 members). Seen red without the fix (4 members) |
| M2 | A guest's saved game became unreachable after a paid run (its chair's token was replaced) | The swap asks `seatSavedRuns(token)` once per seat: a guest with a saved game, or no answer, is not swapped (`TvLinkApi.seatSavedRuns`) | unit "review M2"; real server "review M2" (save, new room, another run to Results: same guests, the saved game still listed, still host) |
| M3 | A guest host lost the host role after every paid run when anyone else stayed | The host's seat is left out of the swap unless every other member of the room is a seat swapping here (reviewer's decision). A host whose reward was CLAIMED still swaps: its guest no longer exists (builder's choice, said in B9) | unit "review M3"; real server "review M3, L3, L2" |
| L1 | A TV reload on Results replaced the guests' tokens: rewards never claimable | Covered by M1's rule: the next sit of that chair is the old guest (only the swap renews). The code on screen is not shown again after the reload; the rewards stay with the chair's guest and go with its next claim | unit `tvSeatIdentity.test.ts` (spent, no renew: same guest) |
| L2 | A not-remembered token was forgotten only on B / "Leave the game" | `endSignIn(seat)` in `forget()` and `drop()`: every way a seat ends. Tab close: not covered, 12 h at most (see B10) | unit "review L2"; real server (controller gone in the lobby: the token is dead) |
| L3 | `paid / paidRun` were not reset for a seat that keeps its guest | Reset for every seat in `resultsOver` | unit and real server (next Results: no code, 2 claim calls in all) |
| L4 | X = Forget worked on a name marked "playing" | `&& !item.taken` | `tvSeatCard.test.ts` |
| L7 | The note "≤ 1.5 s each" was wrong; "the host can start without a swapping seat" was not said | Notes for the merge corrected | — |
| L5, L6, L8 | Logged by the main session, no change here | | |

Claims corrected in this file: B9 (a guest is NOT new every run in the three cases above), B10 (what forgets a token), the swap's time.

**2026-12-30, narrow re-review round 1 of 6f868c9: M1, M2, M3, L2, L3, L4 hold. 1 new medium, 2 lows, 1 note.** (Master with Story 17.7 merged first; golden digest re-pinned to 303585870.)

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| RM1 | The host could start the run in the middle of the swap: the run began without the swapping seat (a late joiner), and a seat still queued did `leave(true)` inside the run (its survivor went) | (a) `swapGuest` leaves only a room that is still in the lobby, checked before and after the new-guest call; if it gives up after that call the chair's stored guest is put back (and stays "spent"). (b) `lobbyFrame`: the host seat's Start is not sent while any seat is `busy` or "joining"; the note "Getting seats ready…" answers the press (the usual note time, no new number) | unit "re-review RM1"; real server "re-review RM1" (slow line: Start during the swap → still lobby + the note; then 3 members, 3 survivors, same slots) |
| RL1 | A code typed after the Results closed, on a guest that was kept (host, saved game, limit): the guest is the claimer's; a reload or a lost controller in the next run made a NEW guest (late joiner, survivor orphaned); without a reload the host stayed that guest | The swap's "saved games?" answer `tv_gone` marks the seat claimed (the host then swaps too). A seat coming BACK to a run (`identity(chair, as, "back")`, only in a run phase) whose guest is dead joins with its token alone: the server gives it its seat by the token | units (`tvSeatIdentity.test.ts`, "re-review RL1"); real server "re-review RL1, RL2" (code typed in the lobby, next run, reload in wave 1: 2 members, p0 back) |
| RL1, the ticket | "Stop the claim ticket on the server when Results closes" | **Not done: there is no call for it.** The TV has no route that ends a claim ticket (`/account/tv/refuse` is the phone's, with its cookie); no new route was added. The code stays good for the rest of its 2 minutes | — |
| RL2 | `close()` after "another tab is the TV now" ended sign-ins a duplicated tab also holds; `open()` for another room left the stored seats' tokens alive | `close(leave, keepSignIns)`, used by that one caller in `main.ts`; `open()` forgets the not-remembered tokens of the stored seats of another room | unit "re-review RL2"; real server (close with keepSignIns: the token still answers) |
| RL3 | No change | **Note: the "+N" beside a claim on the TV is the last run's reward only.** A claim hands over everything that chair's guest has not handed over before (a kept guest's earlier runs, or an earlier person's on the same chair) | — |

Still open after RL1 (not asked, said for the record): a kept host whose code is typed after Results plays its next run as the claimer's guest when no reload happens: that run's reward goes to the claimer, and the swap after it gives the chair a new guest.

### File List

New:
- `apps/client/src/net/tvSeatCard.ts`, `apps/client/src/net/tvSeatCard.test.ts`, `apps/client/src/net/tvLinkFake.ts` (tests only), `apps/client/src/net/tvSeatsSignIn.test.ts`
- `apps/client/src/ui/TvSeatCard.tsx`, `apps/client/src/ui/TvSeatCard.test.ts`
- `tools/tv/tvSignIn.test.ts`, `tools/tv/tvSignInStills.ts`, `tools/checks/tvSignInDomLayout.test.ts`
- `docs/controllers/stills-17-5b/*.png` (10)
- `_bmad-output/implementation-artifacts/17-5b-sign-in-on-the-tv-seat-side.md`

Changed:
- `apps/client/src/net/tvSeats.ts`, `tvSeatIdentity.ts`, `tvSeatIdentity.test.ts`, `tvChairStore.ts`, `tvLinkStore.ts`, `connection.ts`
- `apps/client/src/main.ts`, `apps/client/src/ui/TvScreen.tsx`, `apps/client/src/ui/ResultsScreen.tsx`, `apps/client/src/ui/overlay.css`
- `apps/server/src/auth/tvLinkRoutes.ts`, `tvLinkRoutes.test.ts`, `apps/server/src/app.ts`
- `packages/shared/src/net/tvLink.ts`, `packages/shared/src/config/balance/controls.json`, `packages/shared/src/config/balanceSchema.ts`, `packages/shared/src/zombies/carCorner.test.ts` (digest)
- `tools/tv/tvSeatsRig.ts`, `tools/tv/tvSeatsStills.ts`, `tools/checks/tvSeatsDomLayout.test.ts`, `tools/perf/tvSeatDelay.ts`

## Change Log

- 2026-12-30: story file created from the code.
- 2026-12-30: built; Status: review.
- 2026-12-30: review findings M1, M2, M3, L1, L2, L3, L4, L7 fixed (master be1d091 merged first).
- 2026-12-30: re-review round 1: RM1, RL1, RL2 fixed, RL3 noted (master with 17.7 merged first, digest 303585870).

## Main session close-out (2026-12-30)

- Full review at 711c773: 0 high, 3 medium (all in the guest rule B9), 8 low; the security side clean. Fix 6f868c9.
- Narrow re-review round 1: 1 medium (the host could start the run mid-swap), 3 lows. Fix 4e9a9a2.
- Narrow re-review round 2: clean. CI green on 4e9a9a2; merged as 03c0e5ad (PR #123).
- Logged in deferred-work.md: L5 (guest limit), L6 (Results ended by any seat loses unclaimed codes), L8 (two /tv tabs); a claim ticket cannot be ended by the TV (good for its 2 minutes).
- Reviewer's side notes for 17.4 / later: a TV reload moves the host role to the seat that reconnects first, and after a lobby reload two seats came back with their colours swapped (17.3 behaviour).
- Not verified: a real phone scanning a real TV, real controllers, Safari / Firefox. QR size (6 px a module at 1080p, 4 px at 720p; claim codes 4 / 3 px) needs the designer's real test.
