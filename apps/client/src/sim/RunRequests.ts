import { C2S, PING_KINDS, type EvacChoice, type MoveRequest, type PingKind, type PlaceError, type PlaceRequest, type RepairError, type SellError, type ShopOfferView, type World } from "@topdown/shared";
import type { MoveRefusal, NetSession, UpgradeRefusal } from "../net/session";
import { MOVE_REFUSALS_MAX, type ShopAnswer } from "./SimHost";

/** Story 5.18: refusals waiting for their next patch (≥ the placements one client has in flight: 6). */
const REFUSAL_RING = 8;

/**
 * What a player asks the server for in a run (Ready, vote, ping, placing, repairing, shopping), and its answers until
 * someone takes them. Shared by the phone game (`NetSimHost`) and the TV mode controller (`ControllerHost`, Story 16.7).
 */
/** What the requests need of a connection (the phone game's `NetSession` has it all; Story 17.4: a TV seat's own connection too). */
export type RequestSession = Pick<NetSession, "onBuildingRefused" | "onShopAnswer" | "onRepairRefused" | "onUpgradeRefused" | "onSellRefused" | "onMoveRefused" | "latestOffer"> & {
  readonly room: { send(type: string, message?: unknown): void; readonly state?: { readonly tick: number } | undefined };
};

export abstract class RunRequests<S extends RequestSession = NetSession> {
  /** The mirror World: a placement's refusal is handed on once it shows everything the server accepted before it. */
  abstract readonly world: World;
  protected disposed = false;
  protected readonly offs: (() => void)[] = [];
  /** Story 8.1: the link is up. */
  protected readonly linkUp: () => boolean;
  /**
   * Story 3.4: `building.refused` answers, until the scene takes them. Story 5.18 (AC 8): a ring in
   * arrival order, each with the room state's tick when it came; one is handed on only once the
   * mirror World shows a newer patch, so every building the server accepted before it is drawn
   * (the scene matches its pending boxes in that order: refusals carry no request id).
   */
  private readonly refusals: (PlaceError | null)[] = new Array<PlaceError | null>(REFUSAL_RING).fill(null);
  private readonly refusalTicks = new Float64Array(REFUSAL_RING);
  private refusalHead = 0;
  private refusalCount = 0;
  /** Story 5.18 (review L1): refusals the full ring had to drop. */
  placeRefusalsDropped = 0;
  /** Story 3.7: the latest `building.repair_refused`, until the scene takes it. */
  private repairRefusal: RepairError | null = null;
  /** Story 5.9: upgrade refusals until the scene takes them (oldest first; a few at most). */
  private readonly upgradeRefusals: UpgradeRefusal[] = [];
  /** Story 5.20: the last sell refusal, until the scene takes it. */
  private sellRefusal: SellError | null = null;
  /** Story 5.22: move refusals until the scene takes them (oldest first; a few at most). */
  private readonly moveRefusals: MoveRefusal[] = [];

  constructor(
    readonly session: S,
    linkUp: (() => boolean) | undefined,
  ) {
    this.linkUp = linkUp ?? (() => true);
    this.offs.push(
      session.onBuildingRefused((reason) => this.queueRefusal(reason)),
    );
    this.offs.push(session.onShopAnswer((a) => this.shopAnswers.push(a)));
    this.offs.push(
      session.onRepairRefused((reason) => {
        this.repairRefusal = reason;
      }),
    );
    this.offs.push(
      session.onUpgradeRefused((r) => {
        if (this.upgradeRefusals.length < MOVE_REFUSALS_MAX) this.upgradeRefusals.push(r);
      }),
    );
    this.offs.push(
      session.onSellRefused((reason) => {
        this.sellRefusal = reason;
      }),
    );
    this.offs.push(
      session.onMoveRefused((r) => {
        if (this.moveRefusals.length < MOVE_REFUSALS_MAX) this.moveRefusals.push(r);
      }),
    );
  }

  /** Story 3.1: `build.set_ready` (the server ignores it outside a build); the flag comes back in the state. */
  setBuildReady(ready: boolean): void {
    if (!this.disposed) this.session.room.send(C2S.BUILD_SET_READY, { ready });
  }

  /** Story 6.11: `evac.vote` (the server ignores it outside the vote); my `vote` comes back in the state. */
  castVote(choice: EvacChoice): void {
    if (!this.disposed) this.session.room.send(C2S.EVAC_VOTE, { choice });
  }

  /** Story 3.4: `building.place`; the building comes back in the state, a refusal as `building.refused`. */
  placeBuilding(req: PlaceRequest): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_PLACE, { type: req.type, gx: req.gx, gy: req.gy, rot: req.rot });
  }

  /** Story 5.18: the oldest refusal once the mirror World holds a patch newer than the one it came after (AC 8), else null. */
  takePlaceRefusal(): PlaceError | null {
    if (this.refusalCount === 0 || !(this.world.tick > (this.refusalTicks[this.refusalHead] as number))) return null;
    const r = this.refusals[this.refusalHead] ?? null;
    this.refusals[this.refusalHead] = null;
    this.refusalHead = (this.refusalHead + 1) % REFUSAL_RING;
    this.refusalCount--;
    return r;
  }

  private queueRefusal(reason: PlaceError): void {
    if (this.disposed) return;
    if (this.refusalCount === REFUSAL_RING) {
      // full (≤ 4 sends/s make this a broken link): the oldest goes; its box times out instead
      this.refusalHead = (this.refusalHead + 1) % REFUSAL_RING;
      this.refusalCount--;
      this.placeRefusalsDropped++;
    }
    const i = (this.refusalHead + this.refusalCount) % REFUSAL_RING;
    this.refusals[i] = reason;
    this.refusalTicks[i] = this.session.room.state?.tick ?? 0;
    this.refusalCount++;
  }

  /** Story 3.7: `building.repair`; HP and wallet come back in the state, a refusal as `building.repair_refused`. */
  repairBuilding(id: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_REPAIR, { id });
  }

  /** Story 5.9: `building.upgrade`; the new type, HP and wallet come back in the state, a refusal as `building.upgrade_refused`. */
  upgradeBuilding(id: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_UPGRADE, { id });
  }

  takeUpgradeRefusal(): UpgradeRefusal | null {
    return this.upgradeRefusals.shift() ?? null;
  }

  /** Story 5.20: `building.sell`; the removal and refund come back in the state, a refusal as `building.sell_refused`. */
  sellBuilding(id: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_SELL, { id });
  }

  takeSellRefusal(): SellError | null {
    const r = this.sellRefusal;
    this.sellRefusal = null;
    return r;
  }

  /** Story 5.22: `building.move`; the new spot comes back in the state, a refusal as `building.move_refused`. */
  moveBuilding(req: MoveRequest, seq: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_MOVE, { id: req.id, gx: req.gx, gy: req.gy, rot: req.rot, seq });
  }

  takeMoveRefusal(): MoveRefusal | null {
    return this.moveRefusals.shift() ?? null;
  }

  /** Story 8.7: the one `ping.send` payload, reused. */
  private readonly pingMsg: { kind: PingKind } = { kind: "help" };

  /** Story 8.7 (AC 4): `ping.send { kind }` — only the kind (P1); nothing while disposed or while the link is down. */
  sendPing(kind: number): void {
    const k = PING_KINDS[kind];
    if (this.disposed || k === undefined || !this.linkUp()) return;
    this.pingMsg.kind = k;
    this.session.room.send(C2S.PING_SEND, this.pingMsg);
  }

  takeRepairRefusal(): RepairError | null {
    const r = this.repairRefusal;
    this.repairRefusal = null;
    return r;
  }

  /** Story 3.3: answers of `shop.buy`, oldest first (a tap sends one at a time: at most a few). */
  private readonly shopAnswers: ShopAnswer[] = [];

  /**
   * Story 5.13: `shop.buy` for card `card` of my latest offer (its build and rev); the server
   * decides, answers this client and sends the new offer; the state brings wallet and loadout.
   */
  buyCard(card: number, item: string, slot: 0 | 1 | null): void {
    const o = this.session.latestOffer();
    if (this.disposed || !o) return;
    this.session.room.send(C2S.SHOP_BUY, slot === null ? { build: o.build, rev: o.rev, card, item } : { build: o.build, rev: o.rev, card, item, slot });
  }

  /** Story 5.13: `shop.reroll` of my latest offer; the new offer (or a refusal) comes back. */
  reroll(): void {
    const o = this.session.latestOffer();
    if (this.disposed || !o) return;
    this.session.room.send(C2S.SHOP_REROLL, { build: o.build, rev: o.rev });
  }

  /** Story 5.13: the latest `shop.offered` (kept by the session's inbox from the join). */
  shopOffer(): ShopOfferView | null {
    return this.session.latestOffer();
  }

  /** Story 5.1: `shop.upgrade`; the server decides and answers this client; the state brings the level and wallet. */
  upgradeWeapon(weapon: string): void {
    if (this.disposed) return;
    this.session.room.send(C2S.SHOP_UPGRADE, { weapon });
  }

  /** Story 5.11: `shop.buy_item`; the server decides and answers this client; the state brings gear, max HP and wallet. */
  buyItem(item: string): void {
    if (this.disposed) return;
    this.session.room.send(C2S.SHOP_BUY_ITEM, { item });
  }

  takeShopAnswer(): ShopAnswer | null {
    return this.shopAnswers.shift() ?? null;
  }
}
