---
baseline_commit: c7a108b
---

# Story 17.4: Shop, building, vote and Results on the TV

Status: done

## Story

As a player on the TV,
I want my own shop and my own choices,
so that nobody waits for me.

## Acceptance Criteria

1. In a run on the TV with controller seats, when a build phase starts **each seat's shop opens in its own part of the screen, all at once**, driven by that seat's own controller (or the keyboard seat's keys). Each seat sees only its own cards, money, upgrades and consumables and spends only its own wallet.
2. The build phase stays 30 s on the TV (see B13 for the "TV-only number").
3. Each seat builds with 17.2's carry rules: the building is carried in front of its survivor, in its colour; A / ✕ places, B / ○ puts away, X / □ rotates or (hands empty) picks up my nearest building, Y / △ undoes, d-pad ◀ ▶ previous / next build tile, d-pad ▲ my shop, d-pad ▼ the building I stand by (repair, upgrade, sell, move), A with empty hands = Ready with 17.2's guards (the 1200 ms Ready wait, the open guard).
4. The vote, the in-run menu and Results take each seat's own controller. Host choices in the lobby (difficulty, saved games) are the first seat's (the host seat's), by controller.
5. Everything is readable from the sofa with 4 seats: no text under 28 / 1080 of the screen's height (Epic 16's rule, `TV.MIN_PX`), checked with 1, 2, 3 and 4 seats at 1280 × 720 and 1920 × 1080; no seat's panel covers another's or a plate.
6. Per seat, the wrong-action rules of the 17.2 and 17.3 reviews hold: a press never acts on a panel that appears under it; a held stick moves nothing when a panel opens; Ready, the vote and Leave never fire from mashing; a list that shrinks moves the ring to its safe line; Results cannot be left in the first 3 s.
7. The keyboard-and-mouse seat can do everything a controller seat can (B12).
8. No server change, no protocol bump. Nothing allocated per frame in a run; the new numbers are in `controls.json`.

## Builder's choices (B-codes; the designer was not asked, the simplest option that fits the picks is taken)

| Code | Choice taken | Why |
| --- | --- | --- |
| B1 | **A seat's "own part of the screen" is a column above its plate**, in its colour: the screen's width is cut into four columns in plate order (slots 0, 1 from the left, 2, 3 from the right), each `(screen − margins) / 4` wide (458 / 1080 units on a 16:9 screen), from under the wave plate down to the plates. It does not follow the slanted views | Between waves the survivors usually stand together and share ONE view, and a slanted view cannot hold a list. The plate already says "this is mine" |
| B2 | **The TV shop is one list**, top to bottom: my money and Reroll, my 6 cards (name, price or Sold / Owned / Too dear), Upgrades, Consumables; one line under the list tells the ringed row's detail (the card's stat line, "Replaces …"). A on a card selects it ("Buy $N"), A again buys, as today. "Replace which weapon?" is a 3-line list (Cancel is where B goes). **A new look the designer has not picked** | The 3 × 2 card grid with art cannot be read at a quarter of the screen's width |
| B3 | The shop opens by itself once per build phase for every seat whose survivor stands (not for a seat that is Ready or has a building in its hands). A panel that opens by itself takes no A / B for `pad.menu.openGuardMs` (400 ms; a press in that time starts the wait again) and a direction already held moves the ring only after it was let go | 17.2 review M3, L8 |
| B4 | B closes the shop (the survivor walks again); ▲ opens it again. Start / Options is the seat's menu, from any state; it closes the shop or the building's panel | One meaning per button |
| B5 | **No Build panel on the TV:** ◀ ▶ with empty hands puts the previous / next build tile I can take (limit and money as the build bar judges) straight in my hands; with a building in my hands they swap it. Nothing I can take: the seat's line says why | The carried building already shows what it is ("Ana · Wood barricade" over it, the price in the seat's line); one panel less per seat |
| B6 | ▼ selects the building I stand by (17.2's `pad.build.reachM`, anybody's): a small panel in my column (Repair, Upgrade, Sell / Take back, Move, with prices), ring, A presses, B closes, ▼ again = the next building in reach, X = Move. A selected building has my colour's outline on the street | 17.2-B9; without it nobody can repair on a TV once the phones go (17.6) |
| B7 | A with empty hands and no panel = Ready (A again takes it back), never within `pad.build.readyQuietMs` (1200 ms) of a build press, an emptied hand or a closed panel, nor within the open guard after the phase began | 17.2-B8 and its review |
| B8 | A seat's carried building is drawn by the TV itself (`TvHands.show`), not through the server's `building.hand`: it moves with the stick on the same picture, and Place means the cell on screen | The phone path's round trip is the lag this epic removes |
| B9 | The vote keeps 17.3's buttons (A / ✕ Extract, X / □ Stay, on the plate) and gets the open guard: no vote in the first 400 ms, a press in that time starts the wait again | Mashing A at the end of wave 10 must not vote |
| B10 | Results: a row of seat cards at the foot (colour, name, one spare line), the hint "A: back to lobby" on the first seat's card; any seat's A goes back for the whole room after 3 s (17.3's rule). **The spare line (`.tv-results-seat__extra`, `data-testid="tv-results-extra"`, one per seat, keyed by chair) is 17.5b's claim code** | AC 4; the parent's brief |
| B11 | Host choices, by the host seat's controller in the lobby: ◀ ▶ = the previous / next difficulty it may pick; Y / △ opens the saved games as a list with the ring (A resumes, B closes); while a saved game is picked Y is "Start a new game instead". District and city code are not offered on the TV | "if simple": the districts sheet is a full screen made for one player |
| B12 | The keyboard seat: arrows = d-pad, Enter = A, Backspace = B, X = X, Z = Y, Space or Esc = Start, 1–4 = the four pings. The mouse can click the keyboard seat's panels only | AC 7 (KB A) |
| B13 | **No TV-only build number is added.** The build phase is the room's `waves.buildPhaseS` (30 s), which the server's rules set; a TV-only number would be a shared-rules and server change (the brief: none expected). The picked page says "if shopping with a stick proves too slow we raise it for the TV after playing": 17.8 (game night) adds it then | Deviation from the epic's wording, listed in the hand-back |
| B14 | The seat's in-run menu keeps 17.3's lines (Back to game · Leave the game · host in a build phase: Save and quit; Leave asks once, safe line first), now in the seat's column through 17.2's focus | The parent's brief |
| B15 | The ping stays 17.3's (hold LT, right stick, the four words on the plate): no chip wheel per seat | "if simple": a wheel per seat is a new HUD look |
| B16 | Each seat has one line above its plate (the seat's line): my money and what my buttons do now in a build phase, the carried building's price or why it can't stand there, and refusals ("Not enough money") | The plates have no room for it and show no money |

## Tasks / Subtasks

- [x] T1 `sim/RunRequests.ts`: generic over the narrow session it needs; `net/tvSeatRequests.ts`: a seat's requests and answers on its own connection (AC 1, 3)
- [x] T2 `ui/shopFlow.ts`: every function takes the store (default: the page's one) (AC 1)
- [x] T3 `net/tvSeatBuild.ts`: one seat's shop, carried building, pending placements, undo, the building's panel (the phone game's own parts, wired as `ControllerBuild` wires them) (AC 1, 3)
- [x] T4 `net/tvSeatRun.ts`: the seat's state machine in a build phase (shop / building panel / menu / hands), guards, the focus per seat; `net/tvSeats.ts`: buttons (Y, ◀ ▶), panel views in the snapshot, lobby host choices (AC 3, 4, 6)
- [x] T5 `net/tvHands.ts › show`; GameScene: nothing new but the keyboard seat's keys (AC 3)
- [x] T6 `ui/TvSeatPanels.tsx` (replaces `TvSeatMenus.tsx`), CSS, Results seat cards, lobby host hints and saved-games list (AC 1, 4, 5)
- [x] T7 Units; real-server rig tests in `tools/tv/tvSeatShop.test.ts`; browser check `tools/checks/tvSeatPanelsDomLayout.test.ts`; stills under `docs/controllers/stills-17-4/` (AC 5, 6)
- [x] T8 gate:fast, merge master, PR, CI

## Dev Notes

### Today's code

- `net/tvSeats.ts` (`TvSeats`): seats in every phase; `take(seat, SEAT_BTN.x)` = one press of a seat's button (controller or keyboard); `lobbyFrame`, `resultsFrame`; `attach()` registers the seat connection's message handlers (`"*"` swallows the rest). `net/tvSeatRun.ts` (`TvSeatRun.seatFrame`): a seat in a run; `menuFrame` is the throwaway menu.
- A seat's connection is an ordinary player connection: `shop.offered`, the shop answers and every `building.*_refused` go to the asker's connection, i.e. the seat's. The TV's own `NetSimHost` (the screen seat) mirrors every player and building: `host.world` is what a seat's placement is checked against; `world.players.get("p<slot>")` has wallet, loadout, gear, consumable, unlocks (`mirrorPlayer`).
- `controller/ControllerBuild.ts` (the phone path, removed by 17.6) wires `Placement`, `PendingPlacements`, `PendingMoves`, `UndoChip`, `BuildSpend`, `RepairPanel`, `ToastQueue` and the shop's pure `shopStep` without Phaser: the model for `tvSeatBuild.ts`. Do not import from `controller/`.
- `render/TvHandsView.ts` draws what `TvHands.live(slot)` says for every slot (ghost in the slot's colour, name label, the outline round a building).
- 17.2's focus: `FocusScope` + `DomFocusHost(root, { domFocus: false })`; the layer is the last `role="dialog"` in the root; the ring is `[data-pad-ring]`; `data-pad-default`, `data-pad-back`.
- Balance: `controls.pad.menu.openGuardMs` 400, `pad.build.reachM` 3, `pad.build.readyQuietMs` 1200, `build.barQuietMs` 300, `tvSeats.resultsBackS` 3 exist. New numbers go to `controls.tvSeats` (re-pin `carCorner.test.ts`'s golden digest).

### Design

- **Per seat, per run:** `SeatRequests` (made in `TvSeats.attach`, so no offer is missed) + `SeatBuild` (made with the seat's run state). The seat's frame order: buttons → panel state machine → `SeatBuild.frame` (placement step with this frame's input, pending, undo) → the input goes out.
- **Panels are DOM** (`#ui`, Preact): `<TvSeatPanels>` renders one column per local seat; each open panel is a `role="dialog"` inside the seat's column element, registered by chair so the seat's `DomFocusHost` finds it without a query. A click handler calls `tvSeats.act(chair, …)`; an action for a panel that is no longer the seat's is ignored (the DOM can be one frame behind).
- **Nothing per frame:** panel views are new objects only on a change (the shop's state object changes only when its content does); the seat's line is built on a change of its parts.
- NR-1: nothing saved. NR-2: no new URL, cookie or browser-only API. NR-3: no protocol change.

### Testing

- Units: `tvSeatBuild` routing and guards with fakes; `tvSeats.test.ts` additions (lobby host choices, Results).
- Real server (`tools/tv/`): 4 seats shop and build at once, each spends only its own wallet; Ready by A with the guards; mashing A through the build start and the vote start; the menu; host choices by the host seat only.
- Browser (`tools/checks/`): layout for 1–4 seats at both sizes (text sizes, no overlap, inside the screen), stills. Page loads in short cases, not `beforeAll`.

### References

- `epics.md` › Epic 17 (button map, 17.4), Epic 16 (16.6 readability, 16.7); `17-2-…md`, `17-3-…md` (B-codes, review findings, Notes for the merge); ADR-08, ADR-09; `AGENTS.md` §2, §5, §6, §7.

## Dev Agent Record

### Agent Model Used

Claude (Claude Code cloud session)

### Debug Log References

- Per-frame memory, 4 seats, node (the real-server rig, `TvSeats.frame` × 20 000 after a forced GC, load average 0.7): the frame without this story's build code 773 bytes; hands empty 878–892 (+≈30 per seat); every shop open 1 340 (+≈140 per seat: the shop's step result object each frame, the same one the single-player shop makes); controller polling alone 65. Time: 10–11 µs a frame for four seats, 179 µs with four carried buildings (the placement check, per seat). No snapshot is published while nothing changes (0 publishes in 20 000 frames in each state).
- Slowest touched tests (3 workers): 12.5 s (17.3's TV reload case), then 10.9 s; the 17.3 whole-run case went to 20 s with this story's waits and was split in two (7.2 s and 5 s).

### Completion Notes List

- **Deviation from Dev Notes › Design ("Panels are DOM … `DomFocusHost`"):** the seat's panel is a plain model (`net/tvSeatPanel.ts`: `SeatPanelView`, rows with string keys) and the focus runs on it through `SeatPanelHost implements FocusHost<string>` with 17.2's `FocusScope`. The DOM only draws it (`ui/TvSeatPanels.tsx`, the ring is `data-pad-ring` on the model's ringed row). Reason: the real-server rig (node, no DOM) can then drive and assert every panel; a click (keyboard seat) calls `tvSeats.act(chair, key)`, which ignores a key that is not a row of the seat's current panel.
- T1–T2: `RunRequests<S extends RequestSession>`; `SeatRequests` binds a seat's room connection (made in `TvSeats.attach`, closed in `unplug`); `shopFlow` functions take a `ShopStateStore`.
- T3: `SeatBuild`: per seat the shop state, the carried building, pending placements, undo, the building's panel; `frame(facts, buttons, input)` once per frame.
- T4: `TvSeatRun.seatFrame` takes all nine buttons every frame (none is kept for a later screen); Start toggles the menu; phase edges; the shop opens once per build phase per chair (`shopBuild`, so a seat that comes back does not get it again); open guard (a dropped A / B restarts it); a held direction is swallowed when a layer opens; the vote guard; Ready only after `pad.build.readyQuietMs`; **a list that shrinks under the ring puts the ring on the panel's `safe` row** (shop: Close; "Replace which weapon?": Cancel; menu: its first line) instead of the next card. `TvSeats`: buttons Y ◀ ▶; `lobbyFrame` host choices (◀ ▶ next open difficulty, Y saved games with their own ring starting on Close); `setSaves`, `act`, `keyPing`.
- T5: `TvHands.show / refuse`. The keyboard seat's keys are in `main.ts` (not GameScene): arrows, Z, 1–4.
- T6: `TvSeatPanels` + `TvResultsSeats`; CSS under `.tv-seat-cols …`, `.tv-results-seat*`; `SavedRunRow` takes `ring`; the lobby's level row shows "◀ ▶" for the host seat; the "Click once for sound" note moves to the top left while seat 1's column shows (it sat on seat 1's line).
- T7: units `net/tvSeatPanel.test.ts` (5), `net/tvSeats.test.ts` (+4), `ui/tvScreenWords.test.ts`; real server `tools/tv/tvSeatShop.test.ts` (6: four shops at once and own wallets, mashing A, the safe line, build by controller, a building's panel, Ready's quiet, the shop closing at the wave, host choices), `tools/tv/tvSeats.test.ts` adapted (vote guard, Results' 3 s, saved game resumed by Y ▼ A); browser `tools/checks/tvSeatPanelsDomLayout.test.ts` (13: 1–4 seats × 1280×720 and 1920×1080, shop / building panel / menu / lines, Results cards, mouse only on the keyboard seat's rows; panels put on the page's own store, no run), `tools/checks/tvSeatsDomLayout.test.ts` adapted (+2: a real run, four shops open, a seat buys, the keyboard seat's arrows and mouse). Stills: `npx tsx tools/tv/tvSeatPanelsStills.ts` → `docs/controllers/stills-17-4/`.
- No balance number was added or changed (`controls.json` untouched: `pad.menu.openGuardMs`, `pad.build.readyQuietMs`, `pad.build.reachM`, `build.barQuietMs`, `tvSeats.resultsBackS` are reused), so the carCorner digest is as it was. No server change, no protocol bump. NR-1: nothing saved. NR-2: no URL, cookie or browser-only API added.
- **Known limits:** (1) a seat's column can cover the street where survivors stand, another seat's carried building included (still `build-mixed.png`: Player 3 and its building are behind its own panel); B closes the panel. (2) The keyboard seat's arrows also walk (walk with WASD). (3) Per frame, an open shop makes one small object per seat (see Debug Log). (4) B13: the build phase is the room's 30 s, no TV-only number. (5) No district / city choice by controller, no chip wheel per seat (B11, B15).
- **Not verified:** real controllers and a real TV at 3 m; Safari and Firefox; the keyboard seat building and pinging in a real browser (its shop, menu, Ready, arrows and mouse are); the selected building's colour mark on the street by eye (it goes through 16.x's hand mark, `TvHands.show` with the building's id; in the still it is under the panel).

### Notes for the merge

- **17.5b (accounts on seats):** the claim code goes on each seat's spare line on Results: `ui/TvSeatPanels.tsx › TvResultsSeats`, the `<span class="tv-results-seat__extra" data-testid="tv-results-extra" data-chair={chair}>` (empty today, its height is reserved: the browser check asserts ≥ 28 units). `ResultsScreen.tsx` only mounts `<TvResultsSeats />` in its foot. This story did not touch `net/tvSeatIdentity.ts`, `net/tvChairStore.ts`, `net/tvLinkStore.ts` or the lobby seat card's sign-in area. In `ui/TvScreen.tsx` it changed only `seatWords` (returns `y` too), `TvSavedGames` (takes `seats`, `y`; calls `tvSeats.setSaves`; a Close row) and the levels row ("◀ ▶" span): expect a small, keep-both conflict there if 17.5b edits the same component. In the lobby the host seat's Y opens the saved games and ◀ ▶ change the difficulty: 17.5b must not give the host seat's Y, ◀ or ▶ another meaning in the lobby.
- **17.6 (phones leave):** `controller/*` and the server are untouched. `ui/TvSeatMenus.tsx` is gone (`TvSeatPanels.tsx` replaces it); `TvSeatView.menu / menuItems` are replaced by `panel, ring, line, hint, money`; test ids `tv-seat-menu` → `tv-seat-panel` (`data-kind="menu" | "shop" | "act"`, `data-layer`, `data-slot`), rows `data-key`. `RunRequests` is generic (`RunRequests<NetSession>` is the default, callers unchanged). `shopFlow` functions take an optional store (default: the page's).
- After the review: the seat's Leave question is `[Leave the game, Stay in the game]` (ring on Stay); `ActView` has `id` and a building panel's layer is `act:<id>`; `KeyboardMouse.arrowsWalk` (false on the TV page's Game scene only); `SeatRequests.endRun()` runs on the room's edge into the lobby.
- `TvSeats` snapshot has two new fields (`savesOpen`, `savesRing`); `SEAT_BTN` has `left`, `right`, `y`.
- `tools/tv/tvSeatsRig.ts` has new helpers (`seat`, `closeShops`, `pick`); a rig test that starts a run must close the shops (or pass `shops = true` to `play`) and wait `readyQuietMs` before Ready by A.
- New looks the designer has not picked (stills in `docs/controllers/stills-17-4/`): the shop as one list, the seat's line, the building's panel, the Results seat cards, the saved-games Close row and ring, the "◀ ▶" hint by the levels, the sound note at the top left during a run.

### File List

- `_bmad-output/implementation-artifacts/17-4-shop-building-vote-and-results-on-the-tv.md` (new)
- `apps/client/src/main.ts` (modified)
- `apps/client/src/net/tvHands.ts` (modified)
- `apps/client/src/net/tvSeatBuild.ts` (new)
- `apps/client/src/net/tvSeatPanel.ts` (new), `tvSeatPanel.test.ts` (new)
- `apps/client/src/net/tvSeatRequests.ts` (new)
- `apps/client/src/net/tvSeatRun.ts` (modified)
- `apps/client/src/net/tvSeats.ts` (modified), `tvSeats.test.ts` (modified)
- `apps/client/src/sim/RunRequests.ts` (modified)
- `apps/client/src/ui/App.tsx`, `ResultsScreen.tsx`, `SavedRunRow.tsx`, `TvScreen.tsx`, `shopFlow.ts`, `overlay.css`, `tvScreenWords.test.ts` (modified)
- `apps/client/src/ui/TvSeatMenus.tsx` (deleted), `apps/client/src/ui/TvSeatPanels.tsx` (new)
- `tools/tv/tvSeatShop.test.ts` (new), `tools/tv/tvSeatPanelsStills.ts` (new), `tools/tv/tvSeats.test.ts`, `tools/tv/tvSeatsRig.ts` (modified)
- `tools/checks/tvSeatPanelsDomLayout.test.ts` (new), `tools/checks/tvSeatsDomLayout.test.ts` (modified)
- `docs/controllers/stills-17-4/*.png` (12 stills, new), `docs/controllers/tv-shop-picks.html` (new, the designer's pick page)
- Review fixes also touched: `apps/client/src/input/KeyboardMouse.ts`, `apps/client/src/input/keyMap.test.ts`, `apps/client/src/scenes/GameScene.ts` (one line: the keyboard seat's arrows)

## Senior Developer Review (AI)

Review of PR #121 at 0ed8ab8 by a fresh session (2026-12-30): **changes requested**, 1 high, 6 medium, 9 low. Held under attack: mashing through phase changes, same-cell races, lost controllers, wallets, the wire. Fixes are on `story-17-4` after a merge of master be1d091 (PR #122: the `*DomLayout` checks moved to a `browser` CI job).

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| H1 | Second run in the same TV room: every seat's shop had no cards ("Loading") until run 2 passed run 1's last build number (the seat kept the old offer; `offerIsNewer` dropped the new ones) | `SeatRequests.endRun()` (forgets the offer, drains untaken answers and refusals), called for every seat on the room's edge into the lobby (`TvSeats.frame`, `lastPhase`). Not in `detachRun`: a scene restart inside a run must keep the offer. Of what `NetSession.reset()` clears, a seat holds only the offer and the answer queues (ghosts, hands, pings, early batches and the horde stream are the screen connection's) | `tools/tv/tvSeats.test.ts` › "A on Results … a second run": run 1 now reaches its second build phase; run 2's shops must have `card:0`. Fails without the fix (checked) |
| M1 | The building's panel opened with the ring on Sell | `actPanel`: `first` = Repair when it can be pressed, else Close | unit `tvSeatPanel.test.ts`; rig "▼ by a building …" and "the building's panel by controller …" assert the ring |
| M2 | "▼ again = the next building" did not exist | d-pad ▼ is passed to the build code while a building's panel is up; each building is its own focus layer (`act:<id>`), so the new panel opens on its own first row; the only building in reach keeps its panel. (The stick still moves the ring; with another building in reach the d-pad's ▼ goes to that building) | rig "the building's panel by controller …" |
| M3 | Closing the seat's menu during the vote let a mashed A vote | any panel that closes during the vote starts the vote's wait again | rig "A readies … and A / X vote" |
| M4 | Keyboard seat: two clicks on "Leave the game" left the run | the question is `[Leave the game, Stay in the game]` with the ring (and the old Leave line's place) on Stay; Leave is taken only on the question's layer; the question takes no press or click for `openGuardMs` (a press restarts it); the mouse goes through `TvSeatRun.click`, which keeps every open guard | rig "review M4: the keyboard seat's mouse …"; "Start opens that seat's own menu" |
| M5, M6 | Four shops cover 65 % of the screen; columns 2 and 3 are not over their plates; new looks not picked | **No game change** (the designer's call). Pick page `docs/controllers/tv-shop-picks.html` (codes LIST COL LINE PANEL RES SAVES HINT RING keep / change, COVER A / B / C, SEAT A / B, Copy answer). **(a) "align each column over its plate" cannot be done at the built width:** plates are 324 apart, columns 458 wide, so two neighbours cannot both sit over their plates. Alignment is option COVER B (plate-wide columns, 318: about 45 % covered, the middle 30 % of the width clear), recommended on the page; its CSS is the `COVER_B` block in `tools/tv/tvSeatPanelsStills.ts`, ready to move into `overlay.css` if picked | stills `cover-a/b/c.png` (b and c are mocks made by the stills script) |
| L1 | X / Y / d-pad pressed in the frame the phase changed still acted | all nine presses of that frame are dropped | rig "review L1 …" (pressed in the exact frame through `onFrame`) |
| L2 | Per-frame objects | `feedShop` skips the offer step when the offer and build are the state's. Measured after (4 seats, 20 000 frames, load 0.3): shops open 1 077 bytes/frame vs 884 hands empty vs 766 with the build code off (run-to-run noise ≈ ±100). Four carried buildings: 848 bytes (no more than empty hands here) and 178 µs/frame, 8 µs with `SeatBuild.frame` off: the time is the shared `stepPlacement` (old code, the phone and desktop game run it too), left as it is. Header comments corrected. Still per frame: the shop's step while an answer is awaited | measured, no test |
| L3 | Keyboard seat: arrows also walked; Y was `KeyZ` by position | `KeyboardMouse.arrowsWalk = false` for the TV's keyboard seat (set in `makeTvRunView`); Y is the layout's letter Z through `letterAction` (as the desktop game's undo) | unit `keyMap.test.ts` (arrows); the letter rule is `letterAction`'s own tests |
| L4 | Ping keys 1–4 were read before the focused-field check | moved under it | none (three lines in `main.ts`) |
| L5 | Saved games: a game whose Resume is off could be opened; list stayed open once a game was picked; a second B of the mash that closed the list left the seat | `setSaves` gets "" for an old city and A on it sends nothing; the list closes when `resumeWave > 0`; the host's B does not leave for `openGuardMs` after the list closed | unit `tvSeats.test.ts` › "review L5 …" |
| L6 | Mashing A on Upgrade / Reroll bought once per answer | a price that changes under the ring (reroll, upgrade, consumable rows) starts the open guard | rig "the building's panel by controller …" covers the building's Upgrade (one tier under 12 presses); the shop rows share the code path, not separately tested |
| L7 | A dropped Repair / Sell ended silently; votes re-sent | "No answer" on the seat's line when the wait runs out; a vote that is already mine is not sent again | none (needs a dropped message) |
| L8 | `autoShop` stayed armed after ▲; `LEVEL_MSG` inline; unused `viewConfirm` | disarmed when the shop is open; built from the shared `DIFFICULTIES`; removed | covered by existing tests |
| L9 | Test title; missing controller tests | title fixed (the shrinking-list rule is checked in the first shop test, after a card is bought); new: Repair, Upgrade, ▼ next building, X = Move, Results after an extraction voted by controllers | `tvSeatShop.test.ts`, `tvSeats.test.ts` |

Found while fixing: the auto-opened shop's guard also swallowed A on a menu the seat opened itself with Start within 400 ms; Start now ends that guard (the save-and-quit rig test caught it once L1 made its Start arrive one frame later).

Not changed: B13 (the room's 30 s).

CI on a3dae7b: `browser (shard 2/2)` red once in `tvSeatsDomLayout.test.ts` (seat 3's ring on `card:1` after ▼ then ▲; the four cases after it failed as a consequence). The same file was green on a7a7c9f. Cause by reading: that shard drew about 5 frames a second, the test holds each press 3 frames, and a press held past `repeatFirstMs` (400 ms) repeats: ▼ twice, ▲ once. **Not reproduced**: with `PAD_TEST_SLOW` (added to this check) at 170, 200 and 250 ms a frame the case passes (a 450 ms run did not include it). Test fix: ▼ must move seat 3's ring only, then ▲ until it is back (the list does not wrap). No game change. Also seen with `PAD_TEST_SLOW=250` and 450: three 17.3 cases of that file (walk distance, first kills, rumble) do not hold at that frame rate; not touched here.

### Narrow re-review, round 1 (6b044f6..15ca04a, 2026-12-30)

H1, M1, M3, M4, the Start guard, the lobby fixes and L2 hold. 1 new medium, 4 lows; fixed on 1c1899c:

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| RM1 | (made by M2's fix) Two hurt buildings in reach: ▼ ▼ ▼ came back on the first with the ring on Sell; A sold | a building's panel always opens on its own first row (`FocusScope.restart()` on every change to an `act:*` layer: no memory of the place); the d-pad's ▼ that goes to another building is not given to the ring (`SeatBuild.otherInReach()`). One building in reach: ▼ moves the ring down the list as in any list | rig `tvSeatShop.test.ts` › "re-review RM1 …" (▼ ×3: ring on Repair each time; 3 s of ▼ / A: the ring never on Sell, two buildings left). Fails without the fix (checked) |
| RL1 | L6's guard did nothing for shop rows at flat prices | the guard also starts when the shop's answer comes (`pending` back to none) and when the ringed row's label changes | rig "re-review RL1 …": 3 s of A on an upgrade row = one level, shop open; 2 s of A on Reroll = one reroll. Fails without the fix (checked: 23 rerolls). Side effect, meant: after a buy, Close (by A or by the mouse) is taken only after `openGuardMs`; three tests wait for it now |
| RL2 | A frame without a state between Results and the lobby skipped `endRun` | a frame without a state is not a phase; `endRun` on the lobby, and on Results left for anything | unit `tvSeats.test.ts` › "re-review RL2 …" |
| RL3 | Keyboard seat's Y: nothing on AZERTY (its Z key is the walk-up key) | **B17**: the reviewer's fix (read the letter z first) would make AZERTY's walk-up key also undo a building, so: X and Y are the keys MARKED X and Y on every layout (`seatKeyOf` in `tvSeats.ts`); Z is Y too where Z does not walk (QWERTY, QWERTZ). The prompt word is "Y" | unit `tvSeats.test.ts` › "re-review RL3 …" (QWERTY, AZERTY, QWERTZ) |
| RL4 | Pick page wording | "mock-up, not built yet" under COVER B and C; PANEL: "the ring starts on Repair when the building is damaged, else on Close" | none |

### Narrow re-review, round 2 (42e2d0c, 2026-12-30)

No high, no medium; two lows, fixed in one commit (the re-review cap is reached: the main session checks the diff).

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| R2-L1 | ▼ became the ring's "down" when the other building left reach: ▼ then A sold | A on a building's Sell is dropped for `openGuardMs` after the ring came onto it (a press restarts the wait), and an A in the same frame as a ring move is dropped by a building's panel. Only for A with the ring ON Sell: passing over Sell holds nothing. The keyboard seat's mouse click on Sell is not held (a click is aimed) | rig `tvSeatShop.test.ts` › "re-review round 2 …" (▼ ▼ then A ×4: not sold; after the wait a calm A sells); "▼ by a building …" waits for it too. Fails on the code before at its B step (checked); its Sell step was not run against the old code |
| R2-L2 | After a buy B did not close the shop (the answer's wait dropped B and each B restarted it) | the answer / price wait is its own, A-only (`holdAUntilMs`): B and a click on Close go through and do not restart it. The open guard of a panel that opened by itself is unchanged (A and B) | same rig test (A after the buy: held; B: the shop closes at once); the browser check's click on Close after a buy no longer waits |

### Merge of master 03c0e5a (Story 17.5b, sign-in cards) into this branch (2026-12-30)

Six files conflicted; all keep-both:

- `net/tvSeats.ts`: imports; `Seat` and `TvSeatView` have both stories' fields (17.3's `menu` / `menuItems` stay removed: the seat's menu is its panel); `drop()` = `unplug` + `quiet` + `endSignIn`; `lobbyFrame` = 17.5b's guard for a seat that just sat down, then the host's saved games (17.4), then B / A / Start (Start held while a seat is busy or joining, 17.5b), then the host's ◀ ▶ / Y (17.4). Both stories had added a field named `lastPhase`: this story's is now `runPhase` (it ignores a frame without a state); 17.5b's keeps its name and its rule.
- `ui/TvScreen.tsx`: `TvSavedGames` takes 17.5b's `who` (asked with `tvSeats.tokenOf(chair)`) and 17.4's `seats` / `y`.
- `ui/ResultsScreen.tsx`: `<TvClaims />` above `<TvResultsSeats />`.
- `ui/overlay.css`: 17.5b's card and claim rules, then this story's columns. `main.ts`, `tools/tv/tvSeatsRig.ts`: imports.

Changed for the merged tree:

- **Results with claim codes did not fit at 1280 × 720** with four players (the title and the hint were cut): `TvResultsSeats` does not draw its name-only seat cards while a claim cell shows (the cells already name each guest in its colour); the cards show `s.name` (an account's name) otherwise. New browser case per size in `tvSeatPanelsDomLayout.test.ts` (four claim cells: title, scores, cells and hint on the screen). The Results card's frame is 6.6 px over the top edge at 720p in that case, as on master (same styles).
- `tools/tv/tvSignIn.test.ts` (17.5b's): its `play` closes the shops that open by themselves and waits the Ready quiet; a 60 ms wait before Start in its two save-and-quit cases (a press in the phase-change frame is dropped, review L1).
- `tools/tv/tvSeatPanelsStills.ts`: A, 0.5 s, B (guest), 0.5 s to sit; new stills `lobby-host-card.png`, `results-4-seats-1080.png`, `results-claims-720/1080.png`.

Looked at in Chromium at 1280 × 720 (and 1920 × 1080 for shops and Results): the lobby with a sign-in card and the host's ◀ ▶ hint, four shops, Results with and without claim codes.

## Change Log

- 2026-12-30: Story 17.4 built: each seat's shop, building, building panel, menu and line in its own column on the TV; vote guard; Results seat cards with a spare line; host choices by the first seat's controller; keyboard seat keys. Status: review.
- 2026-12-30: Review fixes (H1, M1–M4, L1–L9), master merged, pick page `docs/controllers/tv-shop-picks.html` and cover stills added.
- 2026-12-30: Master 1754871 (Story 17.7) merged; TV tests re-run on the merged tree.
- 2026-12-30: Re-review round 1 fixes (RM1, RL1–RL4).
- 2026-12-30: Master 03c0e5a (Story 17.5b) merged; Results seat cards give way to the claim cells.
- 2026-12-30: Re-review round 2 fixes (R2-L1, R2-L2).

## Main session close-out (2026-12-30)

- Full review at 0ed8ab8: 1 high (empty shops in a second run), 6 medium, lows. Fixes a3dae7b, a7a7c9f, 15ca04a.
- Narrow re-review round 1: 1 medium (three down presses then A sold a building), 4 lows. Fix 42e2d0c.
- Narrow re-review round 2: no high, no medium; two one-line lows (R2-L1, R2-L2). Fix 5be7b76.
- Main-session check of 5be7b76 (re-review cap): read the `tvSeatRun.ts` diff (A on Sell held for openGuardMs after the ring comes onto it; the answer wait is its own A-only field, B and Close go through); its test is in `tools/tv/tvSeatShop.test.ts`; CI green on the head (gate + 10 jobs).
- Merge of master with 17.5b (e20fc62): keep-both conflicts; `lastPhase` existed in both stories, 17.4's was renamed `runPhase`; Results with four claim codes did not fit at 1280x720, so the name-only seat cards are not drawn while a claim cell shows. Not re-reviewed by a fresh agent: covered by both stories' real-server and browser tests on the merged tree.
- Open for the designer: the pick page `docs/controllers/tv-shop-picks.html` (new looks keep / change, the covered screen COVER A/B/C, SEAT A/B). As built: four open shops cover 65 % of the screen.
- Not verified: real controllers, a real TV at 3 m, the keyboard seat building and pinging in a real browser, Safari / Firefox.
