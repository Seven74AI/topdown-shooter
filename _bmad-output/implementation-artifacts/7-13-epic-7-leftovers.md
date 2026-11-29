---
baseline_commit: a7725f3
---

# Story 7.13: Epic 7 leftovers (B18/B19, Wear it)

Status: done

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

- [x] T1 B18 check (AC 1, 2): server `accountAuth.ts:116,120` answers 409 `name_taken`. `nameCheckIpLimiter` (`rateLimit.ts:243`, `MAX_NAME_CHECKS_PER_IP_PER_MIN` = 10) is applied before the name lookup, and `accountAuth.test.ts` › "Story 7.6 review L6 (B18)" already covers the 11th check → 429. Client: `net/account.ts` maps the code through `ACCOUNT_ERRORS.name_taken` ("That name is taken"), and `AccountScreen` shows `r.text` as `.ac-error`. The missing piece was a test of the real form: added a browser test that types a name, taps Save with the server answering 409 `name_taken`, and reads the line.
- [x] T2 B19 check (AC 1, 2): `showMergeWarning` (`accountModel.ts`) is wired into the Log in form (`AccountScreen.tsx`, `data-testid=ac-merge-warning`), and the model test covers the rule. Added the browser test: a guest with progress sees the warning on the form before any request (zero calls to `/account/login`), and a guest without progress doesn't.
- [x] T3 Wear it model (AC 3, 4): `ui/wearItModel.ts` (pure). It decides which rows get a button (W1), whether an item is already worn (W2), the new look code (the base look with the one slot replaced, colours kept; W4), and the texts.
- [x] T4 Wear it call + state (AC 3; NR-1, NR-2): `net/wearItStore.ts`. It calls the existing `saveLookCall` (URL from `serverUrl()`) and adopts the server's stored look the way 7.10's Done does (`deviceLook.markSynced` + the hub's progress). It keeps in memory which key is busy or failed. No new saved data: the look copy stays in `deviceLook`.
- [x] T5 Results button (AC 3, 4): `ResultsScreen.tsx › RunRewardsCard` shows the button on each eligible row. CSS `.rw-item__wear` in `overlay.css`, ≥ 44 × 44.
- [x] T6 Lobby card (AC 3): `lobbyStore.setLookOnLobby(code)` sends `lobby.set_look` as soon as the room is back in the lobby (Results is phase `results`, where the room ignores a look). Server `RunRoom`: a look asked in this lobby is re-checked once the post-run progress reload has the new parts (W6).
- [x] T7 Tests: model + store unit tests, a server room test for W6, the wiring check, and the browser layout test from 568×320 to 1920×1080, with and without insets.
- [x] T8 Verified in a real browser (Playwright + Chromium): see Dev Agent Record.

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

- **B18 (AC 1, 2): already built, now tested end to end.** Server: `accountAuth.ts` answers 409 `name_taken`, and `nameCheckIpLimiter` (10 per minute per IP) runs before the name lookup; the 11th check → 429 is covered by `accountAuth.test.ts › Story 7.6 review L6 (B18)`, unchanged and green. Client: new `tools/checks/accountWarningsDomLayout.test.ts` drives the real Save form in Chromium with a stubbed fetch. A 409 `name_taken` → exactly one `/account/upgrade` call and "That name is taken" in the error line; a 429 → "Too many attempts, try again in a minute" (it never says the name is taken).
- **B19 (AC 1, 2): already built, now tested.** The same browser test: a guest with Supplies, or with an unlock only, sees "This phone's guest progress will be added to that account." above the fields, with zero `/account/login` calls; a guest with no progress, and a logged-in phone, don't. Nothing needed building for B18/B19.
- **Wear it (AC 3, 4):** `ui/wearItModel.ts` (rules) + `net/wearItStore.ts` (one call to the existing `saveLookCall` → `POST ${serverUrl()}/account/look`) + `WearButton` in `RunRewardsCard`. W1–W5 as listed above. Failure: any non-saved answer (offline, timeout, 401, 403, 408, 413, 429, 5xx) or a stored look without the part → "Couldn't save · try in the editor" on that row; the phone's look copy, the pending slot, the hub and the lobby are untouched (unit test over 8 statuses + a browser flow test).
- **Lobby card and next run (AC 3):** the next run in a new room joins with the server's look (`joinAccount`, 7.9). In the same room the look reaches my card at Back to lobby through `lobbyStore.setLookOnLobby` (held while the room is in `results`, sent once at the phase change to `lobby`, dropped on leave). **W6 server fix:** `RunRoom` re-checks a look asked in this lobby when the post-run progress reload lands. Without it the just-earned part was swapped for the default. Measured: the new room test fails with the fix reverted (`RunRoom.districts.test.ts › Story 7.13 (W6)`), and a second test checks that 7.12 M3's "no relook" still holds without a set_look.
- **Layout (AC 4):** `tools/checks/wearItDomLayout.test.ts` at 568×320, 640×360, 800×360, 844×390, 1280×720 and 1920×1080, with the 44/21 insets and without, in three states (Wear it, Wearing, failure line): 36 layout cases + 5 flow cases, all pass. Buttons ≥ 44 × 44, inside the card and the safe area, no tap overlap, text ≥ 11 px, nothing cut without an ellipsis. On a narrow card the row's line takes up to two lines (`.rw-item--wear`) so "New item: Firefighter helmet" isn't cut to "New it…" (seen in the first screenshots, fixed). The 7.2 Results test (16 cases) stays green.
- **AC 5:** no gameplay, balance, schema, message or protocol change (no `NET_PROTOCOL_VERSION` bump, so NR-3 doesn't apply). One client call to an existing route. NR-1: no new storage (only the existing `deviceLook` copy). NR-2: the URL comes from `serverUrl()`. The 7.10/7.11/7.12 tests are in the green `test:fast` run.
- **Seen in a real browser** (Playwright + Chromium, screenshots in the scratchpad): the button at 568×320 (insets) and 640×360, 1280×720 (failure line), Wearing in green.
- **Not verified:** a real game server end to end (the browser tests stub `fetch`; the server half is covered by the room and route tests); a real phone (touch, real safe-area `env()` insets: the insets are simulated with padding, like the 7.2 test); the look of "Wearing" / the failure line was not picked by the designer (it follows the existing Lumen button and the menu red of the lost-bag line).
- **Seen, not mine (pre-existing, 7.2):** at 568×320 in the worst case (7-digit totals), the "Rookie bonus × 2" badge overlaps the "TOTAL 1,234,567" number in the rewards card. Not touched here.

### File List

- `_bmad-output/implementation-artifacts/7-13-epic-7-leftovers.md` (new)
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/client/src/ui/wearItModel.ts` (new), `apps/client/src/ui/wearItModel.test.ts` (new)
- `apps/client/src/net/wearItStore.ts` (new), `apps/client/src/net/wearItStore.test.ts` (new)
- `apps/client/src/net/lobbyStore.ts`, `apps/client/src/net/lobbyStore.test.ts`
- `apps/client/src/ui/ResultsScreen.tsx`, `apps/client/src/ui/overlay.css`
- `apps/server/src/rooms/RunRoom.ts`, `apps/server/src/rooms/RunRoom.districts.test.ts`
- `tools/checks/accountWarningsDomLayout.test.ts` (new), `tools/checks/wearItDomLayout.test.ts` (new), `tools/checks/wearItWiring.test.ts` (new)

### Change Log

- 2026-11-29: Story built (B18/B19 tests, Wear it, W6 lobby re-check).

### Gate

- `npm run gate:fast` on the story tree (base master a7725f3): typecheck ✔, lint ✔, test:fast ✔ (588 files passed, 8 skipped; 5,622 tests passed, 58 skipped), release:check ✔ (build + cheat scan, 5 tests). VITEST_MAX_WORKERS=3, one test:changed run beside it.
- `npm run test:changed` (vs origin/master, 2 workers): 65 files, 583 tests, all pass (including the three new browser tests: account warnings 6, Wear it 41, Results 16).
- PR #57 CI (run 46210908596, head d21f420 merged with master): static ✔, release ✔, test shards 1–4 ✔ (shard 1 includes the browser DOM checks), postgres ✔, docker ✔, **gate ✔**.

## Senior Developer Review (AI)

**Reviewer:** fresh agent, full review of PR #57 in its own session (2026-11-29). **Verdict: APPROVE.** No high or medium findings.

| ID | Severity | Finding | Outcome |
| --- | --- | --- | --- |
| L1 | Low | A held "Wear it" look was lost if the seat recovered on Results: `attach` → `detach()` cleared `lookOnLobby`, and a Story 8.1 recovered seat in the SAME room goes through `main.ts` `enterRoom` → `attach`, so the room never got `lobby.set_look`. | **Fixed in bd1be87.** The held look is keyed by room id. It survives `detach` (a drop on Results detaches before the reattach), is kept by an `attach` of the same room, and is dropped by a consented Leave or an `attach` of a different room. The reviewer's suggested fix (keep it only across an `attach` while `this.room` is the same room) would not cover a drop on Results, where `detach` runs first. Test: `lobbyStore.test.ts › Story 7.13 review L1` (same room → sent once at lobby; another room → not sent). It fails on the previous `lobbyStore.ts` and passes with the fix. Wiring check updated. Behaviour-changing → narrow re-review. |
| L2 | Low | At 568 × 320 the two-line clamp can hide the end of an item name on a row with the button ("Found in wave 9…"). | **Deferred to Story 9.7** (Results page art) and the designer; not changed here. Logged in `deferred-work.md` › From Story 7.13. |
| Info | — | W5: a "saved" answer whose returned look lacks the part is adopted on the phone (and reads as a failure), and a pending editor look is saved together with the item, as W5 says. | As designed (W3/W5). |
| Info | — | W6 exploit probes P1–P5 all held. | — |
| Info | — | E8-A3: every "now does X" claim in the tasks and notes was checked against the diff. | — |

**Narrow re-review round 1 (of bd1be87):** one low, caused by the fix.

| ID | Severity | Finding | Outcome |
| --- | --- | --- | --- |
| RR1-L1 | Low | The held look survived every detach and was sent only on a CHANGE to lobby, so it could wait one or more runs and overwrite a newer look. Wear it A → drop → re-join ABCD already in the lobby (nothing sent) → pick B → run 2 → lobby → A sent (probe: `LOBBY_SET_LOOK` ["B","A"]). Same after taken_over / removed / saved / onGone and with a reused code. | **Fixed in 775d57c.** (a) `setLook` clears a held look (a newer explicit choice wins). (b) The send runs on any snapshot that shows the held room in the lobby, so a re-join that finds the room already there sends it once. (c) taken_over, removed, saved, a server shutdown (any lost reason other than `connection_lost`) and `onGone` drop it; a plain lost connection on Results keeps it. Tests (`lobbyStore.test.ts › Story 7.13 RR1-L1`, 6 cases): the scenario sends ["A","B"] (A once at the re-join, then B; nothing after run 2); a newer `setLook` drops A; 4021 / 4022 / 4023 / 4001 drop it for a later room with the same code. All 6 fail on bd1be87's `lobbyStore.ts`. `onGone` is covered by the wiring check (no fake link in the unit test). |

**Narrow re-review round 2 (the last, of 775d57c):** one low from the fix area, one older low.

| ID | Severity | Finding | Outcome |
| --- | --- | --- | --- |
| RR2-L1 | Low | A look saved in the Survivor editor from the START screen (`SurvivorEditor.tsx` Done with `inLobby` false: no `lobbyStore.setLook`) didn't clear the held look. Wear it A → connection_lost → the editor saves B → re-join the same code → A sent over the newer B. | **Fixed in c2489ed** (the reviewer's option b): at send time the held look is sent only if it equals this phone's current look (`deviceLook.get()`, written by both the editor and Wear it; `lobbyStore.lookNow`). This also makes a reused room code harmless. Test `lobbyStore.test.ts › Story 7.13 RR2-L1` (hold A, lost, B saved without setLook, re-join in the lobby → nothing sent) fails without the check; the RR1-L1 ["A","B"] case still passes. Past the re-review cap: checked by the main session. |
| RR2-L2 | Low (existed before) | `wearItStore.ts`: a late Wear it answer can overwrite a look the editor sent in the meantime (last answer wins). | **Not fixed** (main session). Logged in `deferred-work.md` › From Story 7.13 (owner: next to touch `wearItStore`; fix: a seq counter). |

**After the RR2-L1 fix:** `npm run gate:fast` ✔ (588 files / 5,630 tests passed, 8 / 58 skipped; release:check ✔); touched tests (`lobbyStore`, `lobbyStore.reconnect`, `wearItStore`, `wearItWiring`) 49 ✔.

**After the RR1-L1 fix:** `npm run gate:fast` ✔ (588 files / 5,629 tests passed, 8 / 58 skipped; release:check ✔); touched tests (`lobbyStore`, `lobbyStore.reconnect`, `wearItStore`, `wearItWiring`) 48 ✔.

**After the L1 fix:** `npm run gate:fast` ✔ (588 files / 5,623 tests passed, 8 / 58 skipped; release:check ✔); touched tests (`lobbyStore`, `lobbyStore.reconnect`, `wearItStore`, `wearItWiring`) 42 ✔.

### Main session close-out (2026-11-29)

- Past the re-review cap (2 rounds), the RR2-L1 fix c2489ed was checked by the main session: diff read (the held look is
  sent only while it equals `lookNow()` = `deviceLook.get()`); `lobbyStore.test.ts`, `wearItWiring.test.ts`,
  `wearItStore.test.ts` 40/40 on the PR tree; with the check removed, the new RR2-L1 test fails (1 of 23).
- PR #57 merged as 3295803 (head 69867ef, CI run 46214789927 green). L2 (item name clamped at 568 × 320) and RR2-L2 (late
  Wear it answer, last wins) are in deferred-work, owners 9.7 Results page and the next wearItStore change.
