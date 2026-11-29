---
baseline_commit: a7725f3
---

# Story 7.13: Epic 7 leftovers (B18/B19, Wear it)

Status: in-progress

<!-- Created 2026-11-29 by gds-create-story from the real code (master a7725f3). -->

## Story

As a player,
I want the account screens to tell me what happens to my progress, and to wear a new item straight from Results,
so that I never lose progress by surprise and a new item feels like a reward.

Source: `_bmad-output/planning-artifacts/epics.md` › Story 7.13 (added 2026-11-26, designer "ok" to retro E7-A6); decisions `docs/epic-7-decisions.md` › Designer answers 2026-11-26 (7.6 B18, 7.6 B19, 7.11 D8). Out of scope: 7.3 F12 (kept as built), 7.4 B11 (dropped), 7.10 AC 12 (runs in 10.9's first game night).

## Acceptance Criteria

1. **B18 / B19 checked against the code.** "That name is taken" on Save my progress (10 name checks per minute per address) and the Log in line "This phone's guest progress will be added to that account." (only when this phone's guest has progress) are checked end to end; any part not wired into `AccountScreen.tsx` or the server route is built.
2. **B18 / B19 tests.** Save with a taken name shows the line, and the 11th name check in a minute from one address is refused. Log in with a guest that has progress shows the warning before the request is sent; a guest with no progress doesn't see it.
3. **Wear it.** A new item on the Results "Run rewards" lines (a 7.11 milestone item or my 7.12 loot item) has a **Wear it** button. Tapping it puts the item on in its slot through 7.10's save path (`POST /account/look`, where the server checks I own the part). My lobby card and my next run show it, and the button changes to "Wearing". Offline or a refused save shows "Couldn't save · try in the editor" and nothing else changes.
4. **Layout and who sees it.** The button is at least 44 × 44 px and fits the Results layout from 568 × 320 to 1920 × 1080, with and without insets (layout test). Practice solo and guests without a bank show no button.
5. **No side effects.** Nothing in gameplay, balance or the net protocol changes (one new client call to an existing route at most), and the 7.10, 7.11 and 7.12 tests stay green.

## Tasks / Subtasks

- [ ] T1 B18 check (AC 1, 2): server `accountAuth.ts:116,120` answers 409 `name_taken`. `nameCheckIpLimiter` (`rateLimit.ts:243`, `MAX_NAME_CHECKS_PER_IP_PER_MIN` = 10) is applied before the name lookup, and `accountAuth.test.ts` › "Story 7.6 review L6 (B18)" already covers the 11th check → 429. Client: `net/account.ts` maps the code through `ACCOUNT_ERRORS.name_taken` ("That name is taken"), and `AccountScreen` shows `r.text` as `.ac-error`. The missing piece was a test of the real form: added a browser test that types a name, taps Save with the server answering 409 `name_taken`, and reads the line.
- [ ] T2 B19 check (AC 1, 2): `showMergeWarning` (`accountModel.ts`) is wired into the Log in form (`AccountScreen.tsx`, `data-testid=ac-merge-warning`), and the model test covers the rule. Added the browser test: a guest with progress sees the warning on the form before any request (zero calls to `/account/login`), and a guest without progress doesn't.
- [ ] T3 Wear it model (AC 3, 4): `ui/wearItModel.ts` (pure). It decides which rows get a button (W1), whether an item is already worn (W2), the new look code (the base look with the one slot replaced, colours kept; W4), and the texts.
- [ ] T4 Wear it call + state (AC 3; NR-1, NR-2): `net/wearItStore.ts`. It calls the existing `saveLookCall` (URL from `serverUrl()`) and adopts the server's stored look the way 7.10's Done does (`deviceLook.markSynced` + the hub's progress). It keeps in memory which key is busy or failed. No new saved data: the look copy stays in `deviceLook`.
- [ ] T5 Results button (AC 3, 4): `ResultsScreen.tsx › RunRewardsCard` shows the button on each eligible row. CSS `.rw-item__wear` in `overlay.css`, ≥ 44 × 44.
- [ ] T6 Lobby card (AC 3): `lobbyStore.setLookOnLobby(code)` sends `lobby.set_look` as soon as the room is back in the lobby (Results is phase `results`, where the room ignores a look). Server `RunRoom`: a look asked in this lobby is re-checked once the post-run progress reload has the new parts (W6).
- [ ] T7 Tests: model + store unit tests, a server room test for W6, the wiring check, and the browser layout test from 568×320 to 1920×1080, with and without insets.
- [ ] T8 Verified in a real browser (Playwright + Chromium): see Dev Agent Record.

## Builder decisions (W-codes; small, inside the AC — for the reviewer and the designer to confirm)

- **W1 Who gets the button:** only my own rows that name a part: "New item: …" (7.11) and "Found in wave N: …" (7.12), and only when `screen.online` and `rewards.status === "saved"` (the part is in my bank). There is no button on a teammate's find, the Collector line, the "Couldn't save the bag's item" line, practice solo, or a run that wasn't saved ("guests without a bank").
- **W2 Already worn:** if my current look already has that part, the button shows "Wearing" (disabled) from the start. Two new items in the same slot: wearing one puts the other back to "Wear it".
- **W3 Base look:** this phone's look copy (`deviceLook.get()`: the pending editor look if there is one, else the last server look), else the hub's server look, else the default look.
- **W4 New look:** the base decoded against the whole catalogue (the server checks ownership), with only the item's slot replaced; colours unchanged.
- **W5 Success** means the server's stored look really contains the part. If it doesn't (the server swapped an unowned part for the default), the phone adopts what the server stored and the row shows "Couldn't save · try in the editor". A 429, offline, a timeout, or 4xx/5xx all show the same line, and nothing is kept as pending (unlike the editor's Done: AC 3 says "nothing else changes").
- **W6 Lobby card race:** at Back to lobby, the room reloads each member's progress after the run's banks settle (7.12 review M3), but with `relook = false`. A `lobby.set_look` sent right at the return was decoded against the parts loaded before the run, so a part earned this run could be swapped for the default and never re-checked. Now a member that asked for a look in this lobby has it re-checked when the reload lands (the same rule as the join-time load). This is a server behaviour fix only: no message, schema or protocol change, and it also covers 7.10's editor opened right after Back to lobby.

## Dev Notes

### Current state (read before changing)

- `apps/client/src/ui/ResultsScreen.tsx` › `RunRewardsCard`: group 2 renders `view.items` (`rewardsModel.metaRows`): `ItemRow { kind: "new" | "found" | "collector" | "team" | "lost", key: "slot:id" | null }`. It is the only place the button goes. Keep the group order (brief 26) and the existing testids (`rewards-items`, `.rw-item__line`); `resultsDomLayout.test.ts` reads them.
- `apps/client/src/net/account.ts` › `saveLookCall(code, over, base?)`: POST `${serverUrl()}/account/look`, 3 s timeout, never throws; `{ kind: "saved", look }` or `{ kind: "failed", status }` (0 = no answer).
- `apps/client/src/net/lookSave.ts` › `saveFromEditor`: the editor's Done. It keeps a failed save as PENDING. Wear it must NOT do that (AC 3), so it uses `saveLookCall` directly and copies only the `stored()` adoption.
- `apps/server/src/meta/look.ts` (route via `accountRoutes.ts`): decodes against `ownedFor(account)` (starter parts + `progress.cosmetics`), stores the canonical code, and answers it. Per-IP and per-account limits (7.10 AC 11).
- `apps/client/src/net/lobbyStore.ts` › `setLook` sends only in phase `lobby`; `RunRoom.onSetLook` ignores anything else.
- `RunRoom.toLobby` → `reloadProgress` → `loadMemberProgress(m, undefined, false)`: no relook (W6).
- Look code: `packages/shared/src/cosmetics/lookCode.ts` (`decodeLook`, `encodeLook`, `catalogueParts`, `partKey`).

### Guardrails

- NR-1: no direct `localStorage` call. The only saved data is the existing `deviceLook` copy. NR-2: URLs via `serverUrl()` (inside `saveLookCall`). NR-3: no protocol bump.
- No gameplay numbers, no balance JSON, no new route, no new message kind.
- Layout tests: copy the `resultsDomLayout.test.ts` pattern (Vite in-process, `page.evaluate` string, stores set directly, skipped without Playwright).
- Never `npm run dev`; the DOM tests use port 0.

### References

- `docs/epic-7-decisions.md` › Designer answers 2026-11-26; `_bmad-output/implementation-artifacts/7-11-milestone-items.md` (D8, T6); `7-12-surprise-loot-bag.md` (B21, B34, M3); `7-10-survivor-editor.md` (save path, D3, D4); `7-6-upgrade-to-an-account.md` (B18, B19, L6, L7).

## Dev Agent Record

### Completion Notes

(filled at hand-back)

### File List

(filled at hand-back)

## Senior Developer Review (AI)

(pending: fresh-agent review)
