---
baseline_commit: c7a108b
---

# Story 17.5b: Sign in on the TV with your phone: the TV seat's side

Status: ready-for-dev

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
| B9 | **The guest rule: a chair's guest is the same from the moment it sits until the run it played reaches Results.** When the room goes back to the lobby, every guest seat that got a saved reward on those Results (or was claimed) is given a new guest: it leaves and joins again, one seat after the other in the order they sat, each waiting for its slot to be free (same colour; when every seat is a guest the host role ends on the first seat again). Before Results (reload, lost controller, Save and quit and resume another day) the chair keeps its guest: its token stays in `tvChairStore`. If the server can't make a new guest (20 new guests per hour per address, or offline) the seat keeps its guest (its next claim says the whole balance, 17.5a M1); a CLAIMED seat that can't get one plays on unsaved | The 17.5a decision "a fresh guest per run" without breaking 17.3's reload and resume |
| B10 | **A signed-in seat's token** lives with this tab's seat list (`sessionStorage` through `tvChairStore`, NR-1), so a reload returns the same account; a remembered one is also in `tvLinkStore`'s profiles. A sign-in that was NOT remembered is forgotten on the server when its seat is left (B in the lobby, "Leave the game") | "Dies with the session" |
| B11 | Names: an account seat shows the account's name; a guest is "Player N" (17.3 B4) | |
| B12 | The account's look goes in the join (`session.progress.look`) | "my name, look and unlocks" |
| B13 | `tv_gone` when a name is picked: the profile is dropped, "<name> was removed from this TV", back to the list. `tv_gone` or no answer when a seat RETURNS to a run: it joins with its token alone (the server's takeover by token: it finishes its run, 17.5a B6) | |
| B14 | **Claim line:** made by itself when a guest seat's `run.rewards` says saved with more than 0; renewed `claimRenewals` 4 times, then "Code ran out"; stops when Results closes. No button | 17.4 owns the Results buttons |
| B15 | The TV sends no label: the phone's list shows the browser ("Chrome on Windows", 17.5a B7) | No keyboard on the sofa |
| B16 | **QR size: 6 px per module at 1080p, 4 px at 720p** (`floor(6 × screen height / 1080)`, never under 3): 37 modules + the 4-module quiet zone = 45 → 270 px at 1080p, a quarter of the screen's height at any size. On a 55-inch TV a module is 3.8 mm; a 12-megapixel phone at 3 m sees it about 4.5 pixels wide (a reader needs 2 to 3). Whole pixels per module, so no module is blurred. Error correction M as `qrPath` has it. The claim line's QR is 4 px per module at 1080p (two thirds of that distance; the 6-digit code is the fallback) | AC 1 |
| B17 | **Server addition: `POST /account/tv/saved-runs { token }`** answers a seat token's saved games (a play-only token's account, or a guest seat). The general `/saved-runs` keeps refusing a play-only token (17.5a AC 5 and its test are untouched). Shares the seat-session limiter. Read-only | Without it a signed-in host could not see, so not resume, its saved TV game: the resume itself already works for a play-only seat (`ticketStillCurrent`) |
| B18 | Layout: the cards take the place of the "Press ✕ or A" plate (which shrinks to one line under them), two per row; the players' rows stay on the right | Plain, in the lobby's style; the designer has not picked this look |

## Tasks / Subtasks

- [ ] T1 Balance `controls.tvSeats`: `cardGuardS` 0.4, `linkRenewals` 4, `claimRenewals` 4 (schema defaults); re-pin the golden digest (AC 9)
- [ ] T2 Server B17: shared path + schema, the route, wiring, tests (PGlite route test: account token, guest token, dead token, a device token of a full account refused)
- [ ] T3 `net/tvLinkStore.ts`: `seatSavedRuns(token)`; `net/tvChairStore.ts`: who sits on each chair (`SavedTvSeat.who`), the guest token's "spent" mark; `net/tvSeatIdentity.ts`: the new `seatIdentity` (account / guest through `seatSession`, the B9 and B13 rules) + tests
- [ ] T4 `net/tvSeatCard.ts`: the card's state machine (scan / list / confirm / working / note), ticket life (create, wait, renew, abort), Phaser-free, deps injected + tests
- [ ] T5 `net/tvSeats.ts`: state "card", the card's frame, join with the chosen identity, B7 checks, B8, B9's swap after Results, `tokenOf(chair)`, run id and rewards per seat, snapshot fields (name, kind, card) + tests
- [ ] T6 `net/tvSeatClaims.ts`: claim tickets per guest seat on Results + tests
- [ ] T7 UI: `ui/TvSeatCard.tsx` (card, QR), `TvScreen.tsx` (cards, saved games by the host seat's token), `ui/TvClaims.tsx` on Results, CSS
- [ ] T8 `connection.ts › joinSeat` look; `main.ts` wiring
- [ ] T9 Real-server tests (`tools/tv/tvSignIn.test.ts`, the seats rig with accounts): ticket → approve → the seat is the account (name, unlocks); expiry and renew; remembered next time; forget; `tv_gone`; two seats one account; guest claim once; reload mid-run; resume a saved game; a play-only refusal
- [ ] T10 Browser check `tools/checks/tvSignInDomLayout.test.ts` (1–4 cards at 1280 × 720 and 1920 × 1080, layout, QR decoded with `jsqr`); stills `docs/controllers/stills-17-5b/`
- [ ] T11 gate:fast, slow tests touched, PR, CI; "Notes for the merge"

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

### Debug Log References

### Completion Notes List

### File List

## Change Log

- 2026-12-30: story file created from the code.
