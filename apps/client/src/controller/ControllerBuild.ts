import {
  buildingById,
  buildingStats,
  distanceToBox,
  footprint,
  HAND_LOOK,
  ownedCount,
  type BlockReason,
  type Box,
  type Building,
  type BuildingRotation,
  type MoveRequest,
  type PlaceError,
  type PlaceRequest,
  type RunStateView,
} from "@topdown/shared";
import { vibrate } from "../audio/haptics";
import type { MutablePlayerInput } from "../input/InputRouter";
import { HandSender } from "../net/tvHands";
import { REFUSED_HAPTIC } from "../render/placeFeel";
import { placementHintText } from "../scenes/blockText";
import { TILE_CAP, TILE_SHORT, buildBarItems, pickError, pickRefusalText, tileState } from "../scenes/buildBar";
import { BuildSpend } from "../scenes/buildSpend";
import { NO_ANSWER_TEXT, runPendingFrame, type PendingFlowScene } from "../scenes/pendingFlow";
import { PendingMoves } from "../scenes/pendingMove";
import { PendingPlacements, newestBuildingId } from "../scenes/pendingPlacements";
import { Placement, placeRefusalText, stepPlacement, type PlacementFrame, type PlacementHud } from "../scenes/placement";
import { RepairPanel, moveRefusalText, repairRefusalText, sellRefusalText, upgradeRefusalText } from "../scenes/repairPanel";
import { ToastQueue } from "../scenes/toastQueue";
import { UndoChip } from "../scenes/undoChip";
import { pendingPlacements } from "../ui/pendingPlacements";
import { closeShop, feedShop, localUnlocks, openShop, shopInput } from "../ui/shopFlow";
import { shopStore, type ShopAction } from "../ui/shopStore";
import type { ControllerHost } from "./ControllerHost";

/** The buttons between waves: hands empty, by a building, and carrying one. */
export const EMPTY_BUTTONS = ["shop", "undo", "build"] as const;
export const NEAR_BUTTONS = ["repair", "upgrade", "sell", "move"] as const;
export const CARRY_BUTTONS = ["cancel", "rotate", "place"] as const;
export type BuildButton = (typeof EMPTY_BUTTONS)[number] | (typeof NEAR_BUTTONS)[number] | (typeof CARRY_BUTTONS)[number];

export interface NearButton {
  readonly id: (typeof NEAR_BUTTONS)[number];
  /** "Repair" and "$20", as the phone game's action bar says them. */
  readonly label: string;
  readonly price: string;
  readonly off: boolean;
}

export interface BuildTileView {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  /** Greyed out: I can't pay, or I am at the limit. */
  readonly short: boolean;
  readonly full: boolean;
}

/** What the controller's screen shows of all this. */
export interface BuildView {
  /** The building in my hands. */
  readonly carry: { readonly label: string; readonly reason: string; readonly ok: boolean } | null;
  readonly near: { readonly name: string; readonly buttons: readonly NearButton[] } | null;
  readonly undo: boolean;
  readonly owned: number;
  readonly limit: number;
  readonly list: { readonly tiles: readonly BuildTileView[]; readonly wallet: number; readonly message: string } | null;
  /** A refusal or a notice, in the wave line's place ("" = none). */
  readonly note: string;
}

/** One frame's facts from `ControllerGame` (one reused object). */
export interface BuildFrame {
  nowMs: number;
  dtS: number;
  /** A build phase, my survivor standing, the line up, the room not waiting, no menu. */
  can: boolean;
  /** My survivor stands in the run (whatever covers the screen). */
  standing: boolean;
  /** The line is up and the room runs: what I send now is heard. */
  live: boolean;
}

/** "Upgrade $50" → "Upgrade", "$50". */
function twoLines(label: string): [string, string] {
  const at = label.search(/ [+$]/);
  return at < 0 ? [label, ""] : [label.slice(0, at), label.slice(at + 1)];
}

/**
 * Story 16.7: the shop and building on a controller. The rules, texts and timings are the phone game's own parts
 * (`Placement`, `PendingPlacements`, `UndoChip`, `RepairPanel`, the shop's store), wired as `GameScene` wires them; what is
 * new is that the picture is on the TV: it gets the cell of what I carry (`HandSender`), and **Place means the cell the TV
 * showed**, not the one my thumb has reached since.
 */
export class ControllerBuild {
  private readonly placement = new Placement();
  private readonly pending = new PendingPlacements();
  private readonly moves = new PendingMoves();
  private readonly undo = new UndoChip();
  private readonly spend = new BuildSpend();
  private readonly panel = new RepairPanel();
  private readonly toasts = new ToastQueue();
  private readonly sender = new HandSender();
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
  private readonly presses = new Set<BuildButton>();
  private readonly dropped = { seen: 0 };
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private listOpen = false;
  private listMessage = "";
  private label = "";
  private note = "";
  /** Presses do nothing until then: what lay under the thumb has just changed. */
  private quietUntilMs = Number.NEGATIVE_INFINITY;
  /** The same for every button of the screen: a page over it has just closed. */
  private uncoveredAtMs = Number.NEGATIVE_INFINITY;
  /** The same for the buttons of the building I stand by, which building they were for, and its type. */
  private nearFromMs = Number.NEGATIVE_INFINITY;
  private nearId = 0;
  private nearType = "";
  /** The building I stand by was asked something (repair, sell): its buttons wait for the answer. */
  private readonly busy = { id: 0, untilMs: 0, hp: 0 };
  private readonly f: BuildFrame = { nowMs: 0, dtS: 0, can: false, standing: false, live: false };
  private input: MutablePlayerInput | null = null;
  private wasCarrying = false;
  /** A Place waits until the TV shows the turned building. */
  private placeWaits = false;
  /** No Place before that: a double tap must not buy two. */
  private placeFromMs = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly host: ControllerHost,
    /** Lets go of the aim (a pick), or of everything (a page over the sticks). */
    private readonly letGo: (all: boolean) => void,
  ) {
    const b = host.world.balance;
    this.pending.configure(b.controls.build.pendingTimeoutMs, b.controls.build.chainSendGapMs, b.buildings.maxPerPlayer);
    host.onBuildEvent = (e) => this.spend.handle(e, host.localPlayerId, b);
  }

  dispose(): void {
    this.host.onBuildEvent = null;
    this.pending.reset();
    pendingPlacements.set(0);
    closeShop(null);
  }

  /** The shop or the build list is over the sticks: my survivor stands still. */
  get overlay(): boolean {
    return this.listOpen || shopStore.get().open;
  }

  get carrying(): boolean {
    return this.placement.active;
  }

  /** The hand as the TV was last told (tests, the delay's measurement). */
  get sentHand(): Readonly<{ type: string; gx: number; gy: number; rot: number; look: number; id: number }> {
    return this.sender.out;
  }

  /** My survivor as my phone moves it (tests). */
  get cell(): Readonly<{ gx: number; gy: number; rot: number }> {
    return this.placement;
  }

  /** The page went away or something covers it: no tap waits behind it. */
  release(): void {
    this.presses.clear();
    this.placeWaits = false;
  }

  press(id: BuildButton): void {
    if (this.f.nowMs >= this.quietUntilMs) this.presses.add(id);
  }

  /** Results are up: no frame runs under them. */
  closePages(): void {
    closeShop(this.host);
    this.closeList();
  }

  shopAction(a: ShopAction): void {
    shopInput(this.host, a);
    if (!shopStore.get().open) this.uncovered();
  }

  closeList(): void {
    if (this.listOpen) this.uncovered();
    this.listOpen = false;
    this.listMessage = "";
  }

  /** A tile of the build list: the cap, then the money, as today's build bar; else it is in my hands. */
  pick(type: string): void {
    if (!this.listOpen || !this.f.can) return;
    const world = this.host.world;
    const stats = buildingStats(world.balance, type);
    if (!stats) return;
    const cap = world.balance.buildings.maxPerPlayer;
    const wallet = this.wallet();
    const e = pickError(this.owned(), cap, wallet, stats.price);
    if (e) {
      this.listMessage = pickRefusalText(e, stats.price, wallet, cap);
      return;
    }
    this.closeList();
    const me = world.players.get(this.host.localPlayerId);
    if (!me || !this.placement.start(world.balance, type, me.x, me.y, me.facingX, me.facingY, world.waves.number)) return;
    this.hold(`${stats.name} · $${stats.price}`);
  }

  private pickUp(id: number): void {
    const world = this.host.world;
    const b = buildingById(world, id);
    const me = world.players.get(this.host.localPlayerId);
    const stats = b ? buildingStats(world.balance, b.type) : undefined;
    if (!b || !me || !stats || this.moves.waiting(id)) return;
    if (this.placement.startMove(world.balance, b, me.x, me.y, me.facingX, me.facingY, world.waves.number)) this.hold(`Move ${stats.name} · free`);
  }

  private hold(label: string): void {
    this.label = label;
    this.panel.close();
    this.letGo(false);
    this.host.clearEdges();
    this.quiet();
  }

  /** A page over the buttons has closed: a second tap on its Close must not press what was under it, ☰ included. */
  uncovered(): void {
    this.quiet();
    this.uncoveredAtMs = this.f.nowMs;
  }

  /** `uncovered` was a moment ago: no button of the screen takes a tap. */
  get settling(): boolean {
    return this.f.nowMs < this.uncoveredAtMs + this.host.world.balance.controls.build.barQuietMs;
  }

  /** What lay under the thumb has changed: these buttons take no tap for a moment. */
  quiet(): void {
    this.quietUntilMs = this.f.nowMs + this.host.world.balance.controls.build.barQuietMs;
    this.presses.clear();
  }

  private take(id: BuildButton): boolean {
    return this.presses.delete(id);
  }

  private wallet(): number {
    return Math.max(0, (this.host.world.players.get(this.host.localPlayerId)?.wallet ?? 0) - this.pending.money);
  }

  private owned(): number {
    return ownedCount(this.host.world, this.host.localPlayerId) + this.pending.count;
  }

  private readonly nameOf = (id: string): string => this.host.nameOf(id);
  private readonly refusalText = (e: PlaceError): string => placeRefusalText(e, this.host.world.balance);
  private readonly refused = (): void => {
    vibrate(REFUSED_HAPTIC);
    this.sender.refuse(); // Story 16.6: the buzz is heard on the TV
  };
  /** Story 16.6: a line about the room (who left, who is the host now), in the wave line's place like the others. */
  say(text: string): void {
    this.toasts.push(text);
  }

  private readonly toast = (text: string): void => this.toasts.pushUnique(text);

  /** Before the input is made: the overlays (a page over the sticks closes by itself when I may no longer build). */
  before(f: Readonly<BuildFrame>): void {
    Object.assign(this.f, f);
    if (!f.can) {
      if (this.overlay) this.uncovered();
      closeShop(this.host);
      this.closeList();
      this.presses.clear();
    }
    if (this.placement.active) {
      this.presses.delete("shop");
      this.presses.delete("build");
    }
    const shop = this.take("shop");
    const list = this.take("build");
    if (shop) {
      this.letGo(true);
      openShop(this.host);
    } else if (list) {
      this.letGo(true);
      this.listOpen = true;
    }
    feedShop(this.host, this.wallet(), f.nowMs);
  }

  /** The rest of the frame, in `GameScene`'s order (`runPendingFrame`); the host's own step is inside. */
  step(input: MutablePlayerInput): void {
    const { host } = this;
    const { nowMs } = this.f;
    this.input = input;
    runPendingFrame(this.pending, host, nowMs, this.scene, this.sendPlace, this.dropped);
    pendingPlacements.set(this.pending.count);
    const repair = host.takeRepairRefusal();
    if (repair) this.toast(repairRefusalText(repair));
    for (let r = host.takeUpgradeRefusal(); r !== null; r = host.takeUpgradeRefusal()) {
      this.panel.upgradeRefused(r.id);
      this.toast(upgradeRefusalText(r.reason));
    }
    const sell = host.takeSellRefusal();
    if (sell) this.toast(sellRefusalText(sell));
    if (repair || sell) this.busy.id = 0;
    if (this.moves.update(host.world, nowMs, host.world.balance.controls.build.pendingTimeoutMs) > 0) this.toast(NO_ANSWER_TEXT);
    for (let r = host.takeMoveRefusal(); r !== null; r = host.takeMoveRefusal()) {
      if (!this.moves.refuse(r.id, r.seq, nowMs)) continue;
      this.toast(moveRefusalText(r.reason));
      this.refused();
    }
    this.spend.watchUsed(host.world, host.localPlayerId);
    this.stepUndo();
    const phase = this.host.state?.phase;
    this.note = this.toasts.current(nowMs, phase === "vote"); // the vote's panel hides the line: a message waits for it
  }

  private readonly sendPlace = (req: PlaceRequest): void => this.host.placeBuilding(req);
  private readonly sendSell = (id: number): void => this.host.sellBuilding(id);
  private readonly spentOn = (id: number): number => this.spend.spentOn(id);
  private readonly moving = (id: number): boolean => this.moves.waiting(id);

  private readonly scene: PendingFlowScene = {
    beforeHost: () => {
      this.stepHand();
      this.stepNear();
      this.host.setLocalInput(this.input as MutablePlayerInput);
    },
    stepHost: () => this.host.update(this.f.dtS),
    toast: this.toast,
    refusalText: this.refusalText,
    refused: this.refused,
  };

  private readonly frame: PlacementFrame = {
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
    const { host, f } = this;
    const input = this.input as MutablePlayerInput;
    const world = host.world;
    const me = world.players.get(host.localPlayerId);
    m.cancelPressed = this.take("cancel");
    m.rotatePressed = this.take("rotate");
    if (this.take("place") && f.nowMs >= this.placeFromMs && (!p.onWire() || this.tvCell() !== null)) this.placeWaits = true;
    if (!p.active || !f.can || m.cancelPressed) this.placeWaits = false;
    m.confirmPressed = this.placeWaits && !m.rotatePressed && this.meanTheTvsCell();
    if (m.confirmPressed) this.placeWaits = false;
    // There is no drag here: the move stick takes a pinned building (a chain's next one, one being moved) along again.
    m.chipPressed = !m.confirmPressed && p.pinned && (input.moveX !== 0 || input.moveY !== 0);
    const pf = this.frame;
    pf.can = f.can && !this.overlay;
    pf.wave = world.waves.number;
    pf.x = me?.x ?? 0;
    pf.y = me?.y ?? 0;
    pf.ownerId = host.localPlayerId;
    pf.label = this.label;
    pf.nowMs = f.nowMs;
    const { places } = p;
    stepPlacement(p, m, input, world, pf);
    if (p.places !== places) this.placeFromMs = f.nowMs + world.balance.controls.build.barQuietMs;
    if (this.wasCarrying && !p.active) this.quiet();
    this.wasCarrying = p.active;
    const held = p.active && p.onWire();
    const look = m.placementResting ? HAND_LOOK.resting : m.placementValid ? HAND_LOOK.ok : HAND_LOOK.blocked;
    const id = p.active ? p.moveId : this.panel.id;
    if (this.sender.step(f.nowMs, world.run.phase === "build", held ? p.type : "", p.gx, p.gy, p.rot, held ? look : 0, f.can ? id : 0, p.picks * 1000 + p.places)) host.sendHand(this.sender.out);
  }

  /**
   * AC 5: the player looks at the TV, whose picture of my hand is one line behind. Place takes the cell it showed at the
   * tap; the server judges that one. False: the TV doesn't show my last Rotate yet.
   */
  private meanTheTvsCell(): boolean {
    const p = this.placement;
    if (!p.onWire()) return true; // off the map: nothing was sent, and the Place is refused
    const c = this.tvCell();
    if (!c || (p.locked && c.rot !== p.rot)) return false; // `locked`: only Rotate turns it
    p.gx = c.gx;
    p.gy = c.gy;
    p.rot = c.rot as BuildingRotation;
    return true;
  }

  /** The cell on the TV now; null while it shows nothing of this pick (or of a chain's next one) yet. */
  private tvCell(): ReturnType<HandSender["shownAt"]> {
    return this.sender.shownAt(this.f.nowMs, this.host.handLagMs + this.host.world.balance.controls.tv.handShowMs);
  }

  private queuePlace(req: PlaceRequest): void {
    const world = this.host.world;
    const stats = buildingStats(world.balance, req.type);
    if (!stats) return;
    footprint(stats, req.gx, req.gy, req.rot, this.box);
    if (!this.pending.add(req, stats.price, this.box, newestBuildingId(world), world.run.phase, world.waves.number)) this.host.placeBuilding(req);
    else this.undo.placed(this.pending.lastOrder, this.f.nowMs, world.waves.number);
  }

  private queueMove(req: MoveRequest): void {
    const world = this.host.world;
    const b = buildingById(world, req.id);
    const stats = b ? buildingStats(world.balance, b.type) : undefined;
    if (!stats) return;
    footprint(stats, req.gx, req.gy, req.rot, this.box);
    const seq = this.moves.add(req.id, req.gx, req.gy, req.rot, this.box, world.run.phase, world.waves.number);
    if (seq !== 0) this.host.moveBuilding(req, seq);
  }

  private readonly hintKey = { e: "", cause: "", index: 0, id: 0, name: "", wallet: 0, type: "", text: "" };
  private hintText(e: PlaceError, r: Readonly<BlockReason> | null): string {
    const world = this.host.world;
    const k = this.hintKey;
    const wallet = this.wallet();
    const cause = r?.cause ?? "";
    const name = cause === "teammate" && r ? this.nameOf(r.playerId) : "";
    const index = r?.index ?? 0;
    const id = r?.id ?? 0;
    const type = this.placement.type;
    if (k.e !== e || k.cause !== cause || k.index !== index || k.id !== id || k.name !== name || k.wallet !== wallet || k.type !== type) {
      const price = buildingStats(world.balance, type)?.price ?? 0;
      Object.assign(k, { e, cause, index, id, name, wallet, type, text: placementHintText(world, e, r, { price, wallet, nameOf: this.nameOf, refusal: this.refusalText }) });
    }
    return k.text;
  }

  /** The building I stand by, and its buttons. */
  private stepNear(): void {
    const { host, panel } = this;
    const world = host.world;
    const can = this.f.can && !this.placement.active && !this.overlay;
    const b = can ? this.nearest() : null;
    const id = b?.id ?? 0;
    if (id !== panel.id) {
      panel.close();
      if (b) panel.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    }
    if (b && (id !== this.nearId || b.type !== this.nearType)) {
      // the thumb was on its way to another one's button, or to this one's last tier (a second tap must not buy the next)
      this.nearFromMs = this.f.nowMs + world.balance.controls.build.barQuietMs;
      this.nearId = id;
      this.nearType = b.type;
    }
    const busy = this.busy;
    if (busy.id !== 0 && (busy.id !== id || busy.hp !== b?.hp || this.f.nowMs >= busy.untilMs)) busy.id = 0;
    panel.update(world, host.localPlayerId, can, this.nameOf, this.spentOn, this.moving);
    const repair = this.take("repair");
    const upgrade = this.take("upgrade");
    const sell = this.take("sell");
    const move = this.take("move");
    if (!panel.open || busy.id !== 0 || this.f.nowMs < this.nearFromMs) return;
    if (repair) {
      if (panel.error !== null) this.toast(repairRefusalText(panel.error));
      else {
        host.repairBuilding(panel.id);
        this.wait(b);
      }
    } else if (upgrade) {
      if (panel.upgradeErrorNow !== null) this.toast(upgradeRefusalText(panel.upgradeErrorNow));
      else {
        const up = panel.pressUpgrade(world);
        if (up !== 0) host.upgradeBuilding(up);
      }
    } else if (sell) {
      if (panel.sellErrorNow !== null) this.toast(sellRefusalText(panel.sellErrorNow));
      else if (panel.sellShown) {
        host.sellBuilding(panel.id);
        this.wait(b);
      }
    } else if (move) {
      if (panel.moveErrorNow !== null) this.toast(moveRefusalText(panel.moveErrorNow));
      else {
        const mv = panel.pressMove();
        if (mv !== 0) this.pickUp(mv);
      }
    }
  }

  private wait(b: Readonly<Building> | null): void {
    this.busy.id = b?.id ?? 0;
    this.busy.hp = b?.hp ?? 0;
    this.busy.untilMs = this.f.nowMs + this.host.world.balance.controls.build.pendingTimeoutMs;
  }

  private nearest(): Building | null {
    const world = this.host.world;
    const me = world.players.get(this.host.localPlayerId);
    if (!me) return null;
    const c = world.balance.controls.build;
    let best: Building | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const b of world.buildings.list) {
      const kept = b.id === this.panel.id ? c.nearKeepM : 0;
      const d = distanceToBox(me.x, me.y, b.minX, b.minY, b.maxX, b.maxY) - me.radiusM - kept;
      if (d > c.nearReachM || d >= bestD) continue;
      best = b;
      bestD = d;
    }
    return best;
  }

  private stepUndo(): void {
    const { host, undo } = this;
    const world = host.world;
    const c = world.balance.controls.build;
    const { nowMs, can, standing, live } = this.f;
    if (!live) return; // one that waits for its building isn't sent into nothing
    const pressed = this.take("undo");
    for (let i = pressed ? 0 : 1; i < 2; i++) {
      undo.update(world, host.localPlayerId, this.pending, nowMs, c.undoWindowMs, c.pendingTimeoutMs, standing, can && !this.overlay, this.sendSell);
      const id = i === 0 ? undo.press(nowMs) : 0;
      if (id !== 0) host.sellBuilding(id);
    }
  }

  /** `state`: a build phase I am in; null when there is nothing of this to show. */
  view(state: RunStateView): BuildView | null {
    const world = this.host.world;
    if (state.phase !== "build") return this.note === "" ? null : { carry: null, near: null, undo: false, owned: 0, limit: 0, list: null, note: this.note };
    const cap = world.balance.buildings.maxPerPlayer;
    const owned = this.owned();
    const wallet = this.wallet();
    const p = this.panel;
    const m = this.hud;
    let near: BuildView["near"] = null;
    if (p.open && !this.placement.active) {
      const waits = this.busy.id !== 0;
      const buttons: NearButton[] = [];
      const add = (id: NearButton["id"], text: string, off: boolean): void => {
        const [label, price] = twoLines(text);
        buttons.push({ id, label, price, off: off || waits });
      };
      add("repair", p.label, p.error !== null);
      if (p.upgradeShown) add("upgrade", p.upgradeLabel, p.upgradeErrorNow !== null || p.upgradePending);
      if (p.sellShown) add("sell", p.sellLabelText, p.sellErrorNow !== null);
      if (p.moveShown) add("move", p.moveLabel, p.moveErrorNow !== null || p.movePending);
      const b = buildingById(world, p.id);
      near = { name: b ? (buildingStats(world.balance, b.type)?.name ?? "") : "", buttons };
    }
    return {
      carry: this.placement.active ? { label: this.label, ok: m.placementValid || m.placementResting === true, reason: m.placementHint === this.label ? "" : m.placementHint } : null,
      near,
      undo: this.undo.visible,
      owned,
      limit: cap,
      list: this.listOpen
        ? {
            tiles: buildBarItems(world.balance, localUnlocks(this.host)).map((t) => {
              const bits = tileState(owned, cap, wallet, t.price);
              return { id: t.id, name: t.name, price: t.price, short: (bits & TILE_SHORT) !== 0, full: (bits & TILE_CAP) !== 0 };
            }),
            wallet,
            message: this.listMessage,
          }
        : null,
      note: this.note,
    };
  }
}
