import type { FlameCues } from "../render/flameCues";
import type { EvacChoice, MoveRequest, PlaceError, PlaceRequest, PlayerInput, RepairError, SellError, ShopError, ShopOfferView, SimEvent, WeaponUpgradeError, World } from "@topdown/shared";
import type { MoveRefusal, UpgradeRefusal } from "../net/session";
import type { TeammateGhosts } from "../net/teammateGhosts";
import type { PingModel } from "../render/pingModel";

/** Story 5.22: at most this many move refusals (and as many upgrade refusals, 5.9) wait for the scene (one move in flight per building; 6 buildings). */
export const MOVE_REFUSALS_MAX = 8;

/**
 * Story 3.3: how a purchase ended (solo at once, online the server's `shop.bought` / `shop.refused`).
 * Story 5.13: a card (`item` on card `card`; `slot` for a weapon, null for gear); `kind: "reroll"`
 * is a refused reroll (a successful one is the new offer). Story 5.1: `kind: "upgrade"` for a
 * weapon upgrade (`shop.upgraded` / `shop.upgrade_refused`).
 */
export type ShopAnswer =
  | { readonly kind?: "buy"; readonly ok: true; readonly item: string; readonly card: number; readonly slot: 0 | 1 | null }
  | { readonly kind?: "buy"; readonly ok: false; readonly item: string; readonly card: number; readonly error: ShopError }
  | { readonly kind: "reroll"; readonly ok: false; readonly error: ShopError }
  | { readonly kind: "upgrade"; readonly ok: true; readonly weapon: string; readonly slot: 0 | 1; readonly level: number }
  | { readonly kind: "upgrade"; readonly ok: false; readonly weapon: string; readonly error: WeaponUpgradeError }
  /** Story 5.11: `shop.bought_item` / `shop.refused_item` (gear; Story 5.12 consumables). */
  | { readonly kind: "item"; readonly ok: true; readonly item: string }
  | { readonly kind: "item"; readonly ok: false; readonly item: string; readonly error: ShopError };

/** Presentation data of a player (Story 2.9): kept out of the shared `PlayerState`. */
export interface PlayerInfo {
  /** Lobby slot 0–3 (ring and arrow colour, `SLOT_COLORS`). */
  readonly slot: number;
  /** Display name ("" solo). */
  readonly name: string;
  /** Story 7.9: the survivor look code (online: the server's canonical `state.look`; "" = the default look). */
  readonly look: string;
}

/**
 * How scenes talk to the simulation. Epic 1 uses LocalSimHost (the World runs in the browser);
 * Story 2.4 adds a networked host behind the same interface, so scenes don't change.
 *
 * Interpolation: entity pools keep `prevX/prevY` copied at the start of each tick; renderers draw
 * `lerp(prev, current, alpha)`. This interface only provides `alpha`.
 */
export interface SimHost {
  /**
   * Story 8.1 re-review RR1-M1 (online only): the slots of teammates on hold (`heldUntilTick > 0` in the
   * room state). The mirror World has no body for them; the vote panel shows them as silent seats.
   */
  heldSeatSlots?(): readonly number[];
  /** Advance by a real frame time in seconds; steps the simulation 0..N times. */
  update(frameDtS: number): void;
  /** Fraction of the next step already elapsed, in [0, 1). */
  readonly alpha: number;
  /** The authoritative (local) or predicted (networked) world. Renderers only read it. */
  readonly world: Readonly<World>;
  /**
   * Story 6.5 (F3, DD4): the server tick now (fractional): online the clock's estimate
   * (`ServerClock.estimateTick`, NOT the delayed render tick), solo `world.tick − 1 + alpha`. Boss
   * telegraphs fill from it; NaN before the clock is ready.
   */
  readonly serverTick: number;
  /**
   * Story 14.6: the tick the world is drawn at (fractional; NaN online before the clock is ready): online the delayed
   * render tick, solo `serverTick`. A Smart turret chose its target `renderTick − Building.targetTick` ticks ago (below 0
   * counts as 0; `targetTick` −1: it never had one, or none since this phone joined).
   */
  readonly renderTick: number;
  /** Story 6.5: where to draw the boss this frame (online: at the render tick between two patches; solo: between the last two ticks). */
  bossDrawPos(out: { x: number; y: number }): void;
  /**
   * The local player's input for upcoming steps. Continuous fields (move, aim, fire) use the latest
   * value; edge flags (swap, consumable) set by any call reach exactly one step.
   */
  setLocalInput(input: PlayerInput): void;
  /**
   * Story 3.1: the local player's build-phase Ready (a toggle; ignored outside a build). Solo it
   * applies before the next step; online it is sent as `build.set_ready` and comes back in the state.
   */
  setBuildReady(ready: boolean): void;
  /**
   * Story 6.11: the local player's evacuation vote (changeable; ignored outside phase "vote"). Solo
   * it applies before the next step (the same `castVote` as the server); online it is sent as
   * `evac.vote` and comes back in the state. The choice is latched on the tap (brief 30).
   */
  castVote(choice: EvacChoice): void;
  /**
   * Story 3.4: ask to place a building (the server validates; solo runs the same check now). A
   * refusal comes back through `takePlaceRefusal` (solo at once, online a round trip later).
   */
  placeBuilding(req: PlaceRequest): void;
  /** The oldest placement refusal not taken yet, or null. */
  takePlaceRefusal(): PlaceError | null;
  /** Story 5.18 (review L1): placement refusals dropped before the scene took them (a full queue), since the host started. */
  readonly placeRefusalsDropped: number;
  /**
   * Story 3.7: ask to repair building `id` (anyone's) to full HP, paid from my wallet (the server
   * validates; solo runs the same rules now). A refusal comes back through `takeRepairRefusal`.
   */
  repairBuilding(id: number): void;
  /** The latest repair refusal not taken yet, or null. */
  takeRepairRefusal(): RepairError | null;
  /**
   * Story 5.9: ask to upgrade my building `id` one tier (wood → reinforced → metal), paid from my
   * wallet (the server validates; solo runs the same rules now). The building shows the new tier
   * only when the World says so (online: the state). A refusal comes back through `takeUpgradeRefusal`.
   */
  upgradeBuilding(id: number): void;
  /** The oldest upgrade refusal not taken yet (which building, why), or null. */
  takeUpgradeRefusal(): UpgradeRefusal | null;
  /**
   * Story 5.20: take back / sell my building `id` (the server validates: standing, build phase,
   * owner; solo runs the same rules now). The building goes and the refund arrives only when the
   * World says so (online: the state). A refusal comes back through `takeSellRefusal`.
   */
  sellBuilding(id: number): void;
  /** The latest sell refusal not taken yet, or null. */
  takeSellRefusal(): SellError | null;
  /**
   * Story 5.22: move my building `req.id` to (gx, gy, rot), free (the server validates: standing,
   * build phase, owner, the new spot with the building itself ignored; solo runs the same rules
   * now). The building is at its new spot only when the World says so (online: the state). A
   * refusal comes back through `takeMoveRefusal` with the same `seq` (review L3).
   */
  moveBuilding(req: MoveRequest, seq: number): void;
  /** The oldest move refusal not taken yet (which building, why), or null. */
  takeMoveRefusal(): MoveRefusal | null;
  /**
   * Story 5.24: tell my teammates what I hold (`type` "" = nothing), paced by the scene's
   * `GhostSender`. Online it is sent as `building.ghost`; solo it does nothing.
   */
  sendGhost(type: string, gx: number, gy: number, rot: number): void;
  /** Story 5.24: teammates' held buildings (cosmetic, outside the World: F7); null solo. */
  readonly teammateGhosts: TeammateGhosts | null;
  /**
   * Story 8.7: send a ping of `kind` (index into `PING_KINDS`): online `ping.send { kind }` (the server stamps where
   * and who); nothing while the link is down. Solo has no teammates: no pings (decision 8.7 B8).
   */
  sendPing(kind: number): void;
  /** Story 8.7 review L2: the room is frozen (8.1; online only — solo: false). */
  readonly roomFrozen: boolean;
  /** Story 8.7: everyone's pings on this device (online: the inbox's model, listened since the join); solo: null. */
  readonly pings: PingModel | null;
  /**
   * Story 5.13: buy card `card` (showing `item`) of my current offer (`slot`: which weapon a weapon
   * card replaces when both are full). Solo the shared `buyCard` runs at once; online it is sent as
   * `shop.buy` naming the offer's build and rev, and the server decides. The answer comes from
   * `takeShopAnswer`; wallet, loadout, gear and the offer change only in the World (online: state
   * and `shop.offered`).
   */
  buyCard(card: number, item: string, slot: 0 | 1 | null): void;
  /** Story 5.13: reroll my current offer (solo: `reroll` at once; online: `shop.reroll` with its build and rev). */
  reroll(): void;
  /**
   * Story 5.13: my current card offer: solo from `world.shop`, online the latest `shop.offered`
   * (null before the first, or outside a build phase solo). The returned object is the same while
   * the offer is unchanged (callers may compare by identity).
   */
  shopOffer(): ShopOfferView | null;
  /**
   * Story 5.1: upgrade one of my weapons by one level. Solo the shared `upgradeWeapon` runs at once;
   * online it is sent as `shop.upgrade` and the server decides. The answer comes from
   * `takeShopAnswer` (`kind: "upgrade"`); the level and wallet change only in the World (online: state).
   */
  upgradeWeapon(weapon: string): void;
  /**
   * Story 5.11: buy one shop item by id (Story 5.12 consumables; 5.13: gear is a card). Solo the shared `buyItem`
   * runs at once; online it is sent as `shop.buy_item` and the server decides. The answer comes from
   * `takeShopAnswer` (`kind: "item"`); gear, max HP and wallet change only in the World (online: state).
   */
  buyItem(item: string): void;
  /** The oldest purchase answer not taken yet, or null. */
  takeShopAnswer(): ShopAnswer | null;
  /** Drops a swap/consumable latched but not sent yet (the in-run menu opened in the same step; 2.11 review). */
  clearEdges(): void;
  /**
   * Events produced since the last call, in order; each event is returned exactly once.
   * The returned array is reused: it is valid only until the next `drainEvents()` call.
   */
  drainEvents(): readonly SimEvent[];
  /** Id of the player this device controls ("local" solo, "p0"–"p3" online). */
  readonly localPlayerId: string;
  /** True for the networked host: renderers may use it to pick data sources (e.g. Story 2.5 heading). */
  readonly online: boolean;
  /**
   * Story 5.4: who is flaming now (the cones). The scene feeds it every drained event; the networked
   * host also feeds my predicted flame and every state patch's fuel (the lost-event fallback).
   */
  readonly flames: FlameCues;
  /**
   * Slot and name of a player (Story 2.9). The returned object may be reused: read it before the
   * next call. Unknown ids get slot 0 (or the id's slot online) and "".
   */
  playerInfo(id: string): PlayerInfo;
  /** Ends the run on this host (the networked host also leaves the room). */
  dispose(): void;
}
