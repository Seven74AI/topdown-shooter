/**
 * Story 17.4: one TV seat's shop and building between waves. The rules, texts and timings are the phone game's own parts
 * (`Placement`, `PendingPlacements`, `PendingMoves`, `UndoChip`, `RepairPanel`, `BuildSpend`, the shop's `shopStep`), wired
 * as the Game scene wires them for one player; here once per seat, against the TV's own World, with the seat's requests
 * going out on the seat's own connection (`SeatRequests`). What the seat carries is shown by the TV itself (`TvHands.show`).
 *
 * The buttons (Epic 17's map; 17.2's rules):
 * | state | A / ✕ | B / ○ | X / □ | Y / △ | ◀ ▶ | ▲ | ▼ |
 * | a building in my hands | place | put away | rotate | undo | previous / next tile | put away, then my shop | – |
 * | hands empty | Ready (guards) | – | pick up my nearest building | undo | take the previous / next tile | my shop | the building I stand by |
 * | the shop, a building's panel | (the panel's focus: `tvSeatRun.ts`) | close | Move (building) | – | (ring) | (ring) | the next building (building) |
 *
 * Phaser-free and DOM-free. This file makes no object per frame (review L2); a carried building runs the game's shared
 * `stepPlacement` every frame, which has its own cost (the phone and desktop game pay the same), and a shop answer that
 * is awaited steps the shop's state machine each frame until it comes.
 */
import { HAND_LOOK, buildingById, buildingStats, buildingTypeIds, footprint, ownedCount, type BlockReason, type Box, type Building, type MoveRequest, type PlaceError, type PlaceRequest, type World } from "@topdown/shared";
import type { MutablePlayerInput } from "../input/InputRouter";
import { placementHintText } from "../scenes/blockText";
import { buildBarItems, pickError, pickRefusalText, type BuildTile } from "../scenes/buildBar";
import { BuildSpend } from "../scenes/buildSpend";
import { cycleTile, nearBuilding } from "../scenes/padBuild";
import { NO_ANSWER_TEXT, runPendingFrame, type PendingFlowScene } from "../scenes/pendingFlow";
import { PendingMoves } from "../scenes/pendingMove";
import { PendingPlacements, newestBuildingId } from "../scenes/pendingPlacements";
import { Placement, placeRefusalText, stepPlacement, type PlacementFrame, type PlacementHud } from "../scenes/placement";
import { RepairPanel, moveRefusalText, repairRefusalText, sellRefusalText, upgradeRefusalText } from "../scenes/repairPanel";
import { ToastQueue } from "../scenes/toastQueue";
import { UndoChip } from "../scenes/undoChip";
import { closeShop, feedShop, localUnlocks, openShop, shopInput, type ShopStateStore } from "../ui/shopFlow";
import { CLOSED_SHOP, type ShopAction, type ShopState } from "../ui/shopStore";
import type { TvHands } from "./tvHands";
import type { SeatRequests } from "./tvSeatRequests";

/** A seat's eight build buttons this frame (one press each). */
export interface SeatButtons {
  a: boolean;
  b: boolean;
  x: boolean;
  y: boolean;
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}
export const newSeatButtons = (): SeatButtons => ({ a: false, b: false, x: false, y: false, up: false, down: false, left: false, right: false });

/** One frame's facts (one reused object per seat). */
export interface SeatBuildFrame {
  nowMs: number;
  /** A build phase, the seat's survivor standing, the seat's line up, no seat menu. */
  can: boolean;
  /** The survivor stands in the run (whatever covers the screen). */
  standing: boolean;
  /** The seat's line is up and the room runs: what is sent now is heard. */
  live: boolean;
}

export const ACT_IDS = ["repair", "upgrade", "sell", "move"] as const;
export type ActId = (typeof ACT_IDS)[number];

export interface ActButton {
  readonly id: ActId;
  /** "Repair" and "$20". */
  readonly label: string;
  readonly price: string;
  readonly off: boolean;
}
/** The panel of the building a seat stands by. */
export interface ActView {
  /** The building's id (each building's panel is its own focus layer). */
  readonly id: number;
  readonly title: string;
  readonly buttons: readonly ActButton[];
}

export interface SeatBuildConfig {
  barQuietMs: number;
  pendingTimeoutMs: number;
  chainSendGapMs: number;
  undoWindowMs: number;
  reachM: number;
  readyQuietMs: number;
  shopWaitMs: number;
}

/** "Upgrade $50" → "Upgrade", "$50". */
function twoLines(label: string): [string, string] {
  const at = label.search(/ [+$]/);
  return at < 0 ? [label, ""] : [label.slice(0, at), label.slice(at + 1)];
}

export class SeatBuild {
  private readonly placement = new Placement();
  private readonly pending = new PendingPlacements();
  private readonly moves = new PendingMoves();
  private readonly undo = new UndoChip();
  private readonly spend = new BuildSpend();
  private readonly panel = new RepairPanel();
  private readonly toasts = new ToastQueue();
  private readonly hud: PlacementHud = {
    placementActive: false,
    placementValid: false,
    placementLocked: false,
    placementHint: "",
    rotatePressed: false,
    confirmPressed: false,
    cancelPressed: false,
    placementPinned: false,
    placementMoving: false,
    placementResting: false,
    dragDxPx: 0,
    dragDyPx: 0,
    dragged: false,
    chipPressed: false,
  };
  private readonly dropped = { seen: 0 };
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly f: SeatBuildFrame = { nowMs: 0, can: false, standing: false, live: false };
  private input: MutablePlayerInput | null = null;
  private readonly cfg: SeatBuildConfig;
  private readonly typeIds: readonly string[];

  /** The seat's own shop (the pure state machine's state; a new object only when something changed). */
  private shopState: ShopState = CLOSED_SHOP;
  /** Counts the changes of what the seat's panels show (the shop's state, the building panel's buttons). */
  rev = 0;
  private readonly store: ShopStateStore = {
    get: () => this.shopState,
    set: (s) => {
      if (s === this.shopState) return;
      this.shopState = s;
      this.rev++;
    },
  };

  /** The carried building's line ("Wood barricade · $40"). */
  private label = "";
  /** ▲ with full hands or a building selected: my shop, once the hand is empty (until then, ms). */
  private shopAtMs = 0;
  /** The last build press, emptied hand or closed panel: A is not Ready for `readyQuietMs` after it. */
  private busyMs = Number.NEGATIVE_INFINITY;
  /** No Place before that: a double press must not buy two. */
  private placeFromMs = Number.NEGATIVE_INFINITY;
  private wasCarrying = false;
  private shown = false;
  /** The building asked something (repair, sell): its buttons wait for the answer. */
  private readonly busy = { id: 0, untilMs: 0, hp: 0 };
  /** What the building's panel showed at the last look (a change bumps `rev`). */
  private readonly actKey = { id: 0, label: "", up: "", sell: "", move: "", bits: 0 };
  /** A wants Ready this frame (hands empty, no panel, the guards passed): the caller sends it. */
  ready = false;
  /** The seat's line: a refusal or notice, else why the carried building can't stand there, else "". */
  note = "";

  constructor(
    private readonly req: SeatRequests,
    private readonly hands: TvHands | null,
    private readonly slot: number,
    private readonly nameOf: (playerId: string) => string,
  ) {
    const b = req.world.balance;
    this.cfg = {
      barQuietMs: b.controls.build.barQuietMs,
      pendingTimeoutMs: b.controls.build.pendingTimeoutMs,
      chainSendGapMs: b.controls.build.chainSendGapMs,
      undoWindowMs: b.controls.build.undoWindowMs,
      reachM: b.controls.pad.build.reachM,
      readyQuietMs: b.controls.pad.build.readyQuietMs,
      shopWaitMs: b.controls.pad.build.shopWaitMs,
    };
    this.typeIds = buildingTypeIds(b);
    this.pending.configure(this.cfg.pendingTimeoutMs, this.cfg.chainSendGapMs, b.buildings.maxPerPlayer);
    req.onBuildEvent = (e) => this.spend.handle(e, req.localPlayerId, b);
  }

  /** The seat stops playing here: nothing of it stays on the street. */
  dispose(): void {
    this.req.onBuildEvent = null;
    this.pending.reset();
    this.placement.cancel();
    this.panel.close();
    this.shopState = CLOSED_SHOP;
    if (this.shown) this.hands?.clearSlot(this.slot);
    this.shown = false;
  }

  private get world(): World {
    return this.req.world;
  }
  private get me(): string {
    return this.req.localPlayerId;
  }

  get shop(): ShopState {
    return this.shopState;
  }
  get shopOpen(): boolean {
    return this.shopState.open;
  }
  /** A building is selected (its panel is up). */
  get selected(): boolean {
    return this.panel.open;
  }
  get carrying(): boolean {
    return this.placement.active;
  }
  /** The carried building's name and price ("" with empty hands). */
  get carryLabel(): string {
    return this.placement.active ? this.label : "";
  }
  /** The carried building could stand where it is. */
  get carryOk(): boolean {
    return this.hud.placementValid || this.hud.placementResting === true;
  }
  /** Tests: the carried cell. */
  get cell(): Readonly<{ type: string; gx: number; gy: number; rot: number }> {
    return this.placement;
  }
  /** My money as shown (what waits to be placed is off already). */
  get wallet(): number {
    return Math.max(0, (this.world.players.get(this.me)?.wallet ?? 0) - this.pending.money);
  }
  private owned(): number {
    return ownedCount(this.world, this.me) + this.pending.count;
  }

  /** Something was pressed or closed: A is not Ready for a while. */
  touch(nowMs: number): void {
    this.busyMs = nowMs;
  }

  /** My shop opens (▲, or by itself at the start of a build phase). False: not now. */
  openShop(): boolean {
    if (!this.f.can || this.placement.active || this.shopState.open) return false;
    this.panel.close();
    openShop(this.req, this.store);
    feedShop(this.req, this.wallet, this.f.nowMs, this.store); // my offer, money and weapons at once: the list is whole when the ring first lands
    return this.shopState.open;
  }

  closeShop(): void {
    if (!this.shopState.open) return;
    closeShop(this.req, this.store);
    this.touch(this.f.nowMs);
  }

  /** A press in my shop (the panel's own buttons). */
  shopAction(a: ShopAction): void {
    if (!this.shopState.open) return;
    shopInput(this.req, a, this.store);
    if (!this.shopState.open) this.touch(this.f.nowMs);
  }

  /** The building's panel closes (B, Start, the seat's menu). */
  closeAct(): void {
    if (!this.panel.open) return;
    this.panel.close();
    this.touch(this.f.nowMs);
  }

  /** A button of the building's panel. */
  act(id: ActId): void {
    const { panel, req, world } = this;
    const b = buildingById(world, panel.id);
    if (!this.f.can || !panel.open || !b || this.busy.id !== 0) return;
    this.touch(this.f.nowMs);
    if (id === "repair") {
      if (panel.error !== null) this.toast(repairRefusalText(panel.error));
      else {
        req.repairBuilding(panel.id);
        this.wait(b);
      }
    } else if (id === "upgrade") {
      if (panel.upgradeErrorNow !== null) this.toast(upgradeRefusalText(panel.upgradeErrorNow));
      else {
        const up = panel.pressUpgrade(world);
        if (up !== 0) req.upgradeBuilding(up);
      }
    } else if (id === "sell") {
      if (panel.sellErrorNow !== null) this.toast(sellRefusalText(panel.sellErrorNow));
      else if (panel.sellShown) {
        req.sellBuilding(panel.id);
        this.wait(b);
      }
    } else {
      if (panel.moveErrorNow !== null) this.toast(moveRefusalText(panel.moveErrorNow));
      else {
        const mv = panel.pressMove();
        if (mv !== 0) this.pickUp(mv);
      }
    }
  }

  private wait(b: Readonly<Building>): void {
    this.busy.id = b.id;
    this.busy.hp = b.hp;
    this.busy.untilMs = this.f.nowMs + this.cfg.pendingTimeoutMs;
  }

  /** The building panel's content (made on a change of `rev` only). */
  actView(): ActView | null {
    const p = this.panel;
    if (!p.open) return null;
    const waits = this.busy.id !== 0;
    const buttons: ActButton[] = [];
    const add = (id: ActId, text: string, off: boolean): void => {
      const [label, price] = twoLines(text);
      buttons.push({ id, label, price, off: off || waits });
    };
    add("repair", p.label, p.error !== null);
    if (p.upgradeShown) add("upgrade", p.upgradeLabel, p.upgradeErrorNow !== null || p.upgradePending);
    if (p.sellShown) add("sell", p.sellLabelText, p.sellErrorNow !== null);
    if (p.moveShown) add("move", p.moveLabel, p.moveErrorNow !== null || p.movePending);
    const b = buildingById(this.world, p.id);
    return { id: p.id, title: b ? (buildingStats(this.world.balance, b.type)?.name ?? "") : "", buttons };
  }

  private readonly refusalText = (e: PlaceError): string => placeRefusalText(e, this.world.balance);
  private readonly refused = (): void => this.hands?.refuse(this.slot);
  private readonly toast = (text: string): void => this.toasts.pushUnique(text);
  /** A line about this seat ("Not enough money"). */
  say(text: string): void {
    this.toasts.pushUnique(text);
  }

  /**
   * One frame, before the seat's input goes out. `btn`: this frame's presses, all false while a panel or the seat's
   * menu has them. `input`: the frame's input (a carried building follows the left stick; aim and fire are held).
   */
  frame(f: Readonly<SeatBuildFrame>, btn: Readonly<SeatButtons>, input: MutablePlayerInput): void {
    const now = f.nowMs;
    this.f.nowMs = now;
    this.f.can = f.can;
    this.f.standing = f.standing;
    this.f.live = f.live;
    this.input = input;
    this.ready = false;
    const p = this.placement;
    const m = this.hud;
    if (!f.can) {
      if (this.shopState.open) closeShop(this.req, this.store);
      this.shopAtMs = 0;
      this.busyMs = now;
    }
    const overlay = this.shopState.open;
    m.cancelPressed = m.rotatePressed = m.confirmPressed = false;
    let undo = false;
    if (f.can && !overlay) {
      if (btn.a || btn.b || btn.x || btn.y || btn.up || btn.down || btn.left || btn.right) {
        // any build press (also an A that did nothing) keeps Ready away: mashing A after a chain never readies
        if (btn.a && !p.active && !this.panel.open && now - this.busyMs >= this.cfg.readyQuietMs) this.ready = true;
        this.busyMs = now; // (a Ready too: taking it back needs the wait again)
      }
      if (p.active) {
        this.busyMs = now;
        if (btn.a && now >= this.placeFromMs) m.confirmPressed = true;
        if (btn.x) m.rotatePressed = true;
        if (btn.y) undo = true;
        if (btn.b) m.cancelPressed = true;
        else if (btn.up) {
          m.cancelPressed = true;
          this.shopAtMs = now + this.cfg.shopWaitMs;
        } else if (btn.left !== btn.right) this.cycle(btn.right ? 1 : -1);
      } else if (this.panel.open) {
        this.busyMs = now;
        if (btn.y) undo = true;
        if (btn.b) this.panel.close();
        else if (btn.up) {
          this.panel.close();
          this.shopAtMs = now + this.cfg.shopWaitMs;
        } else if (btn.x) this.act("move");
        else if (btn.down) this.select();
      } else {
        if (btn.y) undo = true;
        if (btn.left !== btn.right) this.cycle(btn.right ? 1 : -1);
        else if (btn.x) this.pickUpNearest();
        else if (btn.down) this.select();
        else if (btn.up) this.openShop();
      }
      if (this.shopAtMs > 0 && !p.active && !this.panel.open && !m.cancelPressed) {
        // ▲ of a moment ago: the hand is empty now
        if (now < this.shopAtMs) this.openShop();
        this.shopAtMs = 0;
      }
    }
    feedShop(this.req, this.wallet, now, this.store);

    this.undoPressed = undo;
    runPendingFrame(this.pending, this.req, now, this.scene, this.sendPlace, this.dropped);
    const req = this.req;
    const repair = req.takeRepairRefusal();
    if (repair) this.toast(repairRefusalText(repair));
    for (let r = req.takeUpgradeRefusal(); r !== null; r = req.takeUpgradeRefusal()) {
      this.panel.upgradeRefused(r.id);
      this.toast(upgradeRefusalText(r.reason));
    }
    const sell = req.takeSellRefusal();
    if (sell) this.toast(sellRefusalText(sell));
    if (repair || sell) this.busy.id = 0;
    if (this.moves.update(this.world, now, this.cfg.pendingTimeoutMs) > 0) this.toast(NO_ANSWER_TEXT);
    for (let r = req.takeMoveRefusal(); r !== null; r = req.takeMoveRefusal()) {
      if (!this.moves.refuse(r.id, r.seq, now)) continue;
      this.toast(moveRefusalText(r.reason));
      this.refused();
    }
    this.spend.watchUsed(this.world, this.me);
    this.stepUndo();
    const toast = this.toasts.current(now);
    const hint = p.active && m.placementHint !== this.label ? m.placementHint : "";
    const note = toast !== "" ? toast : hint;
    if (note !== this.note) this.note = note;
    this.watchAct();
  }
  private undoPressed = false;

  private readonly sendPlace = (req: PlaceRequest): void => this.req.placeBuilding(req);
  private readonly sendSell = (id: number): void => this.req.sellBuilding(id);
  private readonly spentOn = (id: number): number => this.spend.spentOn(id);
  private readonly moving = (id: number): boolean => this.moves.waiting(id);
  private readonly ownerName = (id: string): string => this.nameOf(id);

  private readonly scene: PendingFlowScene = {
    beforeHost: () => {
      this.stepHand();
      this.stepNear();
    },
    stepHost: () => undefined, // the TV's host steps in the Game scene's update, after every seat's frame
    toast: this.toast,
    refusalText: this.refusalText,
    refused: this.refused,
  };

  private readonly pf: PlacementFrame = {
    can: false,
    wave: 0,
    x: 0,
    y: 0,
    ownerId: "",
    label: "",
    refusal: this.refusalText,
    send: (req) => this.queuePlace(req),
    sendMove: (req) => this.queueMove(req),
    toast: this.toast,
    nowMs: 0,
    hintText: (e, reason) => this.hintText(e, reason),
    pending: this.pending,
    refused: this.refused,
  };

  private stepHand(): void {
    const p = this.placement;
    const m = this.hud;
    const f = this.f;
    const input = this.input as MutablePlayerInput;
    const world = this.world;
    const me = world.players.get(this.me);
    // there is no drag here: the stick takes a pinned building (a chain's next one, one being moved) along again
    m.chipPressed = !m.confirmPressed && p.pinned && (input.moveX !== 0 || input.moveY !== 0);
    const pf = this.pf;
    pf.can = f.can && !this.shopState.open;
    pf.wave = world.waves.number;
    pf.x = me?.x ?? 0;
    pf.y = me?.y ?? 0;
    pf.ownerId = this.me;
    pf.label = this.label;
    pf.nowMs = f.nowMs;
    const places = p.places;
    stepPlacement(p, m, input, world, pf);
    if (p.places !== places) this.placeFromMs = f.nowMs + this.cfg.barQuietMs;
    if (this.wasCarrying && !p.active) this.busyMs = f.nowMs;
    this.wasCarrying = p.active;
    // the TV's own picture of what I hold, and of the building I stand by
    const hands = this.hands;
    if (!hands) return;
    const held = p.active && p.onWire();
    const id = p.active ? p.moveId : this.panel.id;
    if (world.run.phase === "build" && (held || id !== 0)) {
      const look = m.placementResting ? HAND_LOOK.resting : m.placementValid ? HAND_LOOK.ok : HAND_LOOK.blocked;
      hands.show(this.slot, held ? this.typeIds.indexOf(p.type) : -1, p.gx, p.gy, p.rot, held ? look : 0, id);
      this.shown = true;
    } else if (this.shown) {
      hands.clearSlot(this.slot);
      this.shown = false;
    }
  }

  private queuePlace(req: PlaceRequest): void {
    const world = this.world;
    const stats = buildingStats(world.balance, req.type);
    if (!stats) return;
    footprint(stats, req.gx, req.gy, req.rot, this.box);
    if (!this.pending.add(req, stats.price, this.box, newestBuildingId(world), world.run.phase, world.waves.number)) this.req.placeBuilding(req);
    else this.undo.placed(this.pending.lastOrder, this.f.nowMs, world.waves.number);
  }

  private queueMove(req: MoveRequest): void {
    const world = this.world;
    const b = buildingById(world, req.id);
    const stats = b ? buildingStats(world.balance, b.type) : undefined;
    if (!stats) return;
    footprint(stats, req.gx, req.gy, req.rot, this.box);
    const seq = this.moves.add(req.id, req.gx, req.gy, req.rot, this.box, world.run.phase, world.waves.number);
    if (seq !== 0) this.req.moveBuilding(req, seq);
  }

  private readonly hintKey = { e: "", cause: "", index: 0, id: 0, name: "", wallet: 0, type: "", text: "" };
  private hintText(e: PlaceError, r: Readonly<BlockReason> | null): string {
    const world = this.world;
    const k = this.hintKey;
    const wallet = this.wallet;
    const cause = r?.cause ?? "";
    const name = cause === "teammate" && r ? this.nameOf(r.playerId) : "";
    const index = r?.index ?? 0;
    const id = r?.id ?? 0;
    const type = this.placement.type;
    if (k.e !== e || k.cause !== cause || k.index !== index || k.id !== id || k.name !== name || k.wallet !== wallet || k.type !== type) {
      const price = buildingStats(world.balance, type)?.price ?? 0;
      k.e = e;
      k.cause = cause;
      k.index = index;
      k.id = id;
      k.name = name;
      k.wallet = wallet;
      k.type = type;
      k.text = placementHintText(world, e, r, { price, wallet, nameOf: this.ownerName, refusal: this.refusalText });
    }
    return k.text;
  }

  /** The selected building's panel: its texts, and the wait for an answer. */
  private stepNear(): void {
    const { panel, world, f } = this;
    const can = f.can && !this.placement.active && !this.shopState.open;
    const busy = this.busy;
    if (busy.id !== 0) {
      const b = buildingById(world, busy.id);
      if (busy.id === panel.id && b && b.hp === busy.hp && f.nowMs >= busy.untilMs) this.toast(NO_ANSWER_TEXT); // review L7: a Repair / Sell that got no answer says so
      if (busy.id !== panel.id || !b || b.hp !== busy.hp || f.nowMs >= busy.untilMs) busy.id = 0;
    }
    if (panel.open && !buildingById(world, panel.id)) panel.close(); // sold, destroyed
    panel.update(world, this.me, can, this.ownerName, this.spentOn, this.moving);
  }

  /** A change of what the building's panel shows bumps `rev` (nothing is built here). */
  private watchAct(): void {
    const p = this.panel;
    const k = this.actKey;
    const bits =
      (p.error !== null ? 1 : 0) | (p.upgradeShown ? 2 : 0) | (p.upgradeErrorNow !== null ? 4 : 0) | (p.upgradePending ? 8 : 0) | (p.sellShown ? 16 : 0) | (p.sellErrorNow !== null ? 32 : 0) | (p.moveShown ? 64 : 0) | (p.moveErrorNow !== null ? 128 : 0) | (p.movePending ? 256 : 0) | (this.busy.id !== 0 ? 512 : 0);
    if (k.id === p.id && k.bits === bits && k.label === p.label && k.up === p.upgradeLabel && k.sell === p.sellLabelText && k.move === p.moveLabel) return;
    k.id = p.id;
    k.bits = bits;
    k.label = p.label;
    k.up = p.upgradeLabel;
    k.sell = p.sellLabelText;
    k.move = p.moveLabel;
    this.rev++;
  }

  private stepUndo(): void {
    const { undo, world, f } = this;
    if (!f.live) return; // one that waits for its building isn't sent into nothing
    const shown = f.can && !this.shopState.open;
    for (let i = this.undoPressed ? 0 : 1; i < 2; i++) {
      undo.update(world, this.me, this.pending, f.nowMs, this.cfg.undoWindowMs, this.cfg.pendingTimeoutMs, f.standing, shown, this.sendSell);
      const id = i === 0 ? undo.press(f.nowMs) : 0;
      if (id !== 0) this.req.sellBuilding(id);
    }
  }

  private tiles(): readonly BuildTile[] {
    return buildBarItems(this.world.balance, localUnlocks(this.req));
  }
  private readonly canTake = (i: number): boolean => pickError(this.owned(), this.world.balance.buildings.maxPerPlayer, this.wallet, (this.tiles()[i] as BuildTile).price) === null;

  /** ◀ ▶: the previous / next tile I can take, in my hands (a building being moved is not a tile). */
  private cycle(dir: number): void {
    const p = this.placement;
    if (p.active && p.moveId !== 0) return;
    const items = this.tiles();
    const n = items.length;
    if (n === 0) return;
    let from = -1;
    if (p.active) for (let i = 0; i < n; i++) if ((items[i] as BuildTile).id === p.type) from = i;
    let to: number;
    if (from >= 0) to = cycleTile(n, from, dir, this.canTake);
    else {
      // empty hands: the first (▶) or the last (◀) I can take
      to = -1;
      for (let k = 0; k < n && to < 0; k++) {
        const i = dir > 0 ? k : n - 1 - k;
        if (this.canTake(i)) to = i;
      }
    }
    const item = to >= 0 ? items[to] : undefined;
    if (!item) {
      if (!p.active) {
        const first = items[0] as BuildTile;
        const cap = this.world.balance.buildings.maxPerPlayer;
        const e = pickError(this.owned(), cap, this.wallet, first.price);
        if (e) this.toast(pickRefusalText(e, first.price, this.wallet, cap));
      }
      return;
    }
    const world = this.world;
    const me = world.players.get(this.me);
    if (!me) return;
    if (p.active) p.cancel();
    this.hud.placementActive = false;
    this.hud.confirmPressed = this.hud.rotatePressed = this.hud.cancelPressed = false; // an A / X of the same frame was for the old one
    if (p.start(world.balance, item.id, me.x, me.y, me.facingX, me.facingY, world.waves.number)) this.hold(`${item.name} · $${item.price}`);
  }

  private pickUpNearest(): void {
    const world = this.world;
    const me = world.players.get(this.me);
    if (!me) return;
    const id = nearBuilding(world.buildings.list, me.x, me.y, this.cfg.reachM, this.me);
    if (id !== 0) this.pickUp(id);
  }

  private pickUp(id: number): void {
    const world = this.world;
    const b = buildingById(world, id);
    const me = world.players.get(this.me);
    const stats = b ? buildingStats(world.balance, b.type) : undefined;
    if (!b || !me || !stats || this.moves.waiting(id)) return;
    if (this.placement.startMove(world.balance, b, me.x, me.y, me.facingX, me.facingY, world.waves.number)) {
      this.placement.unpin(true); // carried at once (no pointer can drag a pinned one here)
      this.hold(`Move ${stats.name} · free`);
    }
  }

  private hold(label: string): void {
    this.label = label;
    this.panel.close();
    this.placeFromMs = this.f.nowMs + this.cfg.barQuietMs;
  }

  /** Whether ▼ by the open building's panel goes to another building (one more is in reach). */
  otherInReach(): boolean {
    const me = this.world.players.get(this.me);
    if (!me || this.panel.id === 0) return false;
    const id = nearBuilding(this.world.buildings.list, me.x, me.y, this.cfg.reachM, "", this.panel.id);
    return id !== 0 && id !== this.panel.id;
  }

  /** ▼: the building I stand by; again: the next one in reach. */
  private select(): void {
    const world = this.world;
    const me = world.players.get(this.me);
    if (!me) return;
    const id = nearBuilding(world.buildings.list, me.x, me.y, this.cfg.reachM, "", this.panel.id);
    if (id === this.panel.id) return; // (the only one in reach: its panel stays as it is)
    const b = id !== 0 ? buildingById(world, id) : undefined;
    if (b) this.panel.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
  }
}
