/**
 * Story 17.4: what a TV seat asks the server for in a run (its shop, its buildings) and the answers, on the seat's OWN
 * connection: the server answers the asker, so each seat hears only about its own purchases and placements. The requests
 * themselves are the phone game's (`RunRequests`); this is the small "session" they need, over a seat's room.
 *
 * Made when the seat's connection opens (`TvSeats.attach`), so the offer the server sends at the join and at every build
 * start is never missed. The World is the TV's own (`bind`), set when the seat first plays in a run.
 */
import { NET_EVENT_KIND, S2C, decodeNetEvent, type Balance, type PlaceError, type RepairError, type SellError, type ShopOfferView, type SimEvent, type SimEventsFlushed, type World } from "@topdown/shared";
import { RunRequests, type RequestSession } from "../sim/RunRequests";
import type { ShopAnswer } from "../sim/SimHost";
import {
  offerIsNewer,
  parseBuildingRefused,
  parseMoveRefused,
  parseRepairRefused,
  parseSellRefused,
  parseShopBought,
  parseShopBoughtItem,
  parseShopOffered,
  parseShopRefused,
  parseShopRefusedItem,
  parseShopUpgradeRefused,
  parseShopUpgraded,
  parseUpgradeRefused,
  type MoveRefusal,
  type UpgradeRefusal,
} from "./session";

/** What the requests need of a seat's room (`SeatRoom` has it). */
export interface SeatRequestRoom {
  readonly state?: { readonly tick: number } | undefined;
  send(type: string, message?: unknown): void;
  onMessage(type: string | number, cb: (m: unknown) => void): unknown;
}

/** The events that say what a seat paid for a building (`BuildSpend`). */
const BUILD_EVENTS: ReadonlySet<number> = new Set([NET_EVENT_KIND.BUILD_STARTED, NET_EVENT_KIND.BUILDING_PLACED, NET_EVENT_KIND.BUILDING_UPGRADED, NET_EVENT_KIND.BUILDING_SOLD, NET_EVENT_KIND.BUILDING_DESTROYED]);

/** One sink per answer kind, as `RunInbox` has them. */
class SeatSession implements RequestSession {
  private offer: ShopOfferView | null = null;
  private placeSink: ((r: PlaceError) => void) | null = null;
  private shopSink: ((a: ShopAnswer) => void) | null = null;
  private repairSink: ((r: RepairError) => void) | null = null;
  private upgradeSink: ((r: UpgradeRefusal) => void) | null = null;
  private sellSink: ((r: SellError) => void) | null = null;
  private moveSink: ((r: MoveRefusal) => void) | null = null;
  /** Build events as they come (`SeatRequests.onBuildEvent`). */
  events: ((m: SimEventsFlushed) => void) | null = null;

  constructor(readonly room: SeatRequestRoom) {
    const shop = (a: ShopAnswer | null): void => {
      if (a) this.shopSink?.(a);
    };
    room.onMessage(S2C.SHOP_OFFERED, (m) => {
      const o = parseShopOffered(m);
      if (o && offerIsNewer(this.offer, o)) this.offer = o;
    });
    room.onMessage(S2C.SHOP_BOUGHT, (m) => shop(parseShopBought(m)));
    room.onMessage(S2C.SHOP_REFUSED, (m) => shop(parseShopRefused(m)));
    room.onMessage(S2C.SHOP_UPGRADED, (m) => shop(parseShopUpgraded(m)));
    room.onMessage(S2C.SHOP_UPGRADE_REFUSED, (m) => shop(parseShopUpgradeRefused(m)));
    room.onMessage(S2C.SHOP_BOUGHT_ITEM, (m) => shop(parseShopBoughtItem(m)));
    room.onMessage(S2C.SHOP_REFUSED_ITEM, (m) => shop(parseShopRefusedItem(m)));
    room.onMessage(S2C.BUILDING_REFUSED, (m) => {
      const r = parseBuildingRefused(m);
      if (r) this.placeSink?.(r);
    });
    room.onMessage(S2C.BUILDING_REPAIR_REFUSED, (m) => {
      const r = parseRepairRefused(m);
      if (r) this.repairSink?.(r);
    });
    room.onMessage(S2C.BUILDING_UPGRADE_REFUSED, (m) => {
      const r = parseUpgradeRefused(m);
      if (r) this.upgradeSink?.(r);
    });
    room.onMessage(S2C.BUILDING_SELL_REFUSED, (m) => {
      const r = parseSellRefused(m);
      if (r) this.sellSink?.(r);
    });
    room.onMessage(S2C.BUILDING_MOVE_REFUSED, (m) => {
      const r = parseMoveRefused(m);
      if (r) this.moveSink?.(r);
    });
    room.onMessage(S2C.SIM_EVENTS_FLUSHED, (m) => this.events?.(m as SimEventsFlushed));
  }

  latestOffer(): ShopOfferView | null {
    return this.offer;
  }
  /** The run ended: the next run's offers start at build 0 again (`NetSession.reset` does the same on a phone). */
  forgetOffer(): void {
    this.offer = null;
  }
  onBuildingRefused(sink: (r: PlaceError) => void): () => void {
    this.placeSink = sink;
    return () => undefined;
  }
  onShopAnswer(sink: (a: ShopAnswer) => void): () => void {
    this.shopSink = sink;
    return () => undefined;
  }
  onRepairRefused(sink: (r: RepairError) => void): () => void {
    this.repairSink = sink;
    return () => undefined;
  }
  onUpgradeRefused(sink: (r: UpgradeRefusal) => void): () => void {
    this.upgradeSink = sink;
    return () => undefined;
  }
  onSellRefused(sink: (r: SellError) => void): () => void {
    this.sellSink = sink;
    return () => undefined;
  }
  onMoveRefused(sink: (r: MoveRefusal) => void): () => void {
    this.moveSink = sink;
    return () => undefined;
  }
}

export class SeatRequests extends RunRequests<SeatSession> {
  private bound: World | null = null;
  /** The seat's player id in the room (`p<slot>`), "" before `run.joined`. */
  localPlayerId = "";
  /** A build event of the room (every seat hears them all; `BuildSpend` keeps its own). */
  onBuildEvent: ((e: SimEvent) => void) | null = null;
  private readonly ctx: { balance: Balance | null; tick: number } = { balance: null, tick: 0 };

  constructor(room: SeatRequestRoom) {
    super(new SeatSession(room), undefined);
    this.session.events = (m) => {
      const balance = this.bound?.balance;
      if (!balance || !this.onBuildEvent || !m || !Array.isArray(m.events)) return;
      for (const t of m.events) {
        if (!BUILD_EVENTS.has(t[0] as number)) continue;
        this.ctx.balance = balance;
        this.ctx.tick = m.tick;
        const e = decodeNetEvent(t, this.ctx as { balance: Balance; tick: number });
        if (e) this.onBuildEvent(e);
      }
    };
  }

  /** The TV's World (every player and building as the screen seat mirrors them). */
  get world(): World {
    return this.bound as World;
  }

  bind(world: World, playerId: string): void {
    this.bound = world;
    this.localPlayerId = playerId;
  }

  /**
   * Review H1: the room is back in the lobby. The shop's offer of the run that ended goes (the next run counts its
   * build phases from 0: an offer kept here would refuse every new one as "older"), and so do answers nobody took.
   */
  endRun(): void {
    this.session.forgetOffer();
    while (this.takeShopAnswer() !== null);
    while (this.takePlaceRefusal() !== null);
    while (this.takeUpgradeRefusal() !== null);
    while (this.takeMoveRefusal() !== null);
    this.takeRepairRefusal();
    this.takeSellRefusal();
  }

  /** The seat's connection is over: nothing more is sent on it. */
  close(): void {
    this.disposed = true;
    this.onBuildEvent = null;
  }
}
