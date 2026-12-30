---
baseline_commit: c7a108b
---

# Story 17.4: Shop, building, vote and Results on the TV

Status: ready-for-dev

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

- [ ] T1 `sim/RunRequests.ts`: generic over the narrow session it needs; `net/tvSeatRequests.ts`: a seat's requests and answers on its own connection (AC 1, 3)
- [ ] T2 `ui/shopFlow.ts`: every function takes the store (default: the page's one) (AC 1)
- [ ] T3 `net/tvSeatBuild.ts`: one seat's shop, carried building, pending placements, undo, the building's panel (the phone game's own parts, wired as `ControllerBuild` wires them) (AC 1, 3)
- [ ] T4 `net/tvSeatRun.ts`: the seat's state machine in a build phase (shop / building panel / menu / hands), guards, the focus per seat; `net/tvSeats.ts`: buttons (Y, ◀ ▶), panel views in the snapshot, lobby host choices (AC 3, 4, 6)
- [ ] T5 `net/tvHands.ts › show`; GameScene: nothing new but the keyboard seat's keys (AC 3)
- [ ] T6 `ui/TvSeatPanels.tsx` (replaces `TvSeatMenus.tsx`), CSS, Results seat cards, lobby host hints and saved-games list (AC 1, 4, 5)
- [ ] T7 Units; real-server rig tests in `tools/tv/tvSeatShop.test.ts`; browser check `tools/checks/tvSeatPanelsDomLayout.test.ts`; stills under `docs/controllers/stills-17-4/` (AC 5, 6)
- [ ] T8 gate:fast, merge master, PR, CI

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

### Completion Notes List

### Notes for the merge

### File List
