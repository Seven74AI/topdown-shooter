import { DROP_PHASE, OBJECTIVE_STATE as S, TICK_RATE_HZ, objectiveHoldTicks, objectiveLook, objectiveStateTicks, type World } from "@topdown/shared";
import { OBJECTIVE_CODES, type ObjectiveCode } from "./objectivePlan";
import type { ObjectiveShown } from "./ObjectiveView";

/**
 * Story 14.5: `world.objective` (whole sim ticks) as the view takes it (seconds, smooth between ticks). The same record in solo
 * and online; times come from the host's server tick, so a late join or a woken tab draws the right moment.
 */

/**
 * The look of the prop that is still to come, for baking its pictures ahead (null: none, or not known yet). Solo knows its own
 * draw from the run's start; the server names it from the build phase before its wave (the mirror has a kind and nothing standing).
 */
export function comingLook(world: Readonly<World>): string | null {
  const o = world.objective;
  if (o.state !== S.NONE || o.drop.phase !== DROP_PHASE.NONE) return null;
  return (o.drawn ? o.wave > 0 : o.kind >= 0) ? (objectiveLook(world)?.id ?? null) : null;
}

const LONG_S = 1e4;
/** Progress runs on past the last known tick for at most this many ticks (then the news is late: it waits). */
const AHEAD_TICKS = 4;

export class ObjectiveReader {
  private readonly out = { id: -1, code: "GN-E" as ObjectiveCode, x: 0, y: 0, holdS: 0, ageS: 0, progress: 0, held: false, doneS: -1, leaveS: -1 };
  private seenProgress = -1;
  private seenTick = 0;
  private shown = 0;

  /** Null: nothing stands, or a look this build has no drawing for. */
  read(world: Readonly<World>, serverTick: number): ObjectiveShown | null {
    const o = world.objective;
    const look = o.state === S.NONE ? null : objectiveLook(world);
    const code = look?.id as ObjectiveCode;
    if (!look || !OBJECTIVE_CODES.includes(code)) {
      this.out.id = this.seenProgress = -1;
      return null;
    }
    const r = this.out;
    const id = o.kind * 16 + o.look;
    if (id !== r.id) {
      r.id = id;
      this.shown = 0;
      this.seenProgress = -1;
    }
    const now = Number.isFinite(serverTick) ? serverTick : world.tick;
    // the clock may run a little behind the news
    const since = Math.max(0, Number.isFinite(serverTick) ? serverTick - o.stateTick : objectiveStateTicks(world)) / TICK_RATE_HZ;
    const full = objectiveHoldTicks(world);
    r.code = code;
    r.x = o.x;
    r.y = o.y;
    r.holdS = full / TICK_RATE_HZ;
    r.held = o.state === S.HELD;
    r.ageS = o.state === S.WAITING ? since : LONG_S;
    const finishS = world.balance.objectives.finishS;
    r.doneS = o.state === S.FINISHING ? Math.min(since, finishS) : o.state === S.DONE ? finishS + since : o.state === S.LEAVING && o.progress >= full ? LONG_S : -1;
    r.leaveS = o.state === S.LEAVING ? since : -1;
    if (o.progress !== this.seenProgress) {
      this.seenProgress = o.progress;
      this.seenTick = now;
    }
    const ahead = r.held ? Math.min(AHEAD_TICKS, Math.max(0, now - this.seenTick)) : 0;
    // it never goes back, and it is full only when the rules say so
    this.shown = o.progress >= full ? full : Math.min(full - 0.5, Math.max(this.shown, o.progress + ahead));
    r.progress = full > 0 ? this.shown / full : 0;
    return r;
  }
}
