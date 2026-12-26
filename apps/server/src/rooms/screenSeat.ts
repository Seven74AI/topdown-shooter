import type { Deferred, Delayed } from "@colyseus/core";
import { VIEW_TICK_SCALE } from "@topdown/shared";
import { STALE_INPUT_TICKS } from "../net/limits";
import type { RunClient } from "./RunRoom";

/** Story 16.2: the TV in the logs, `horde_stats` and `net_stats` (where a phone has its player id). */
export const SCREEN_ID = "tv";
/** Told to the phones when the room closes because the TV never came back. */
export const SCREEN_GONE_MESSAGE = "The TV is gone, so the game closed";
/** Told to the TV when the last phone's seat is gone and the room closes as a room without players does. */
export const PLAYERS_GONE_MESSAGE = "Everyone left";
/** Story 16.8: … in a calm phase: the run is kept. */
export const PLAYERS_GONE_SAVED_MESSAGE = "Everyone left. The run is saved for 7 days.";

/**
 * Story 16.2 (ADR-08): a TV room's one screen seat, set when the room is created and only ever for that device. It is
 * not a `Member`: no slot, no player, no place in any count. `RunRoom` owns the rules; this holds the seat's state and
 * the tick the TV draws.
 */
export class ScreenSeat {
  /** The TV's connection now, or null while it is away (or not here yet). */
  client: RunClient | null = null;
  /** The session the seat belongs to (kept while the TV is away: the SDK reconnects with it). */
  sessionId = "";
  /** Colyseus's reconnection window of a dropped TV (rejected when the same device joins again instead). */
  reconnection: Deferred<RunClient> | null = null;
  /** Runs while the TV is away: the run ends, or the room closes, when it is up. */
  timer: Delayed | null = null;
  awayAtMs = 0;
  rttMs = 0;
  /** The newest tick the TV said it drew (hundredths), −1 for none since it (re)joined or the run started. */
  private viewTick = -1;

  constructor(readonly guestTokenHash: string) {}

  get away(): boolean {
    return this.client === null;
  }

  /** Forgets the drawn tick: a TV that comes back, or a run that starts (its ticks begin at 0 again). */
  resetView(): void {
    this.viewTick = -1;
  }

  /** A report: kept only when it moves forward and isn't from the future (the TV can't draw what isn't sent yet). */
  noteView(viewTick: number, nowTick: number): void {
    if (viewTick > this.viewTick && viewTick <= nowTick * VIEW_TICK_SCALE) this.viewTick = viewTick;
  }

  /**
   * The view tick for a controller's input that arrives at `nowTick`: the newest the TV reported, or −1 for none (the
   * input then counts as one without a view tick). Never older than the oldest a phone's own input may claim
   * (`STALE_INPUT_TICKS`); the shot's rewind has its own, tighter cap in the World.
   */
  viewAt(nowTick: number): number {
    return this.viewTick < 0 ? -1 : Math.max(this.viewTick, (nowTick - STALE_INPUT_TICKS) * VIEW_TICK_SCALE);
  }

  /** Stops the clock of an absence and its reconnection window (the TV is back, or the room closes). */
  endAway(why: string): void {
    this.timer?.clear();
    this.timer = null;
    const pending = this.reconnection;
    this.reconnection = null;
    pending?.reject(new Error(why));
  }
}
