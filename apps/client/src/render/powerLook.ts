/**
 * Story 15.6: how a machine a Lineman switches off goes dark and comes back, as the picked page shows it
 * (`docs/art/new-zombies/src/z/lineman.ts › dying, waking`): one stutter for turrets and floodlights alike. The rule is
 * `Building.off`, solo and online; this only says how long ago it changed. No Phaser, nothing allocated per frame.
 */
import { isMachine, type Building, type World } from "@topdown/shared";
import { clamp01, ramp } from "./animSample";

const STEP_S = 0.07;
const DYING = [0.25, 0.8, 0.1, 0.55] as const;
const WAKING = [0.5, 0.1, 0.75, 0.3] as const;
export const POWER = Object.freeze({
  /** A turret's barrel sinks aside this far (rad), in this time, and comes back in this time (s). */
  sinkRad: 0.35,
  sinkS: 0.5,
  riseS: 0.3,
});
/** How much light is left `t` s after it went off; how much is there `t` s after it came back (0 to 1). */
export const dying = (t: number): number => (t < 0 ? 1 : (DYING[Math.floor(t / STEP_S)] ?? 0));
export const waking = (t: number): number => (t < 0 ? 0 : (WAKING[Math.floor(t / STEP_S)] ?? 1));

/** The icon over a machine that is off: it pops in when its last light is gone, and fades when it is back (s). */
export const OFF_ICON = Object.freeze({ afterS: DYING.length * STEP_S, popS: 0.12, outS: 0.15 });

const LONG_AGO = -1e9;
/** One frame counts at most this long (s): an app switch skips no stutter. */
const MAX_FRAME_S = 0.1;

interface Entry {
  off: boolean;
  /** The clock when it changed (`LONG_AGO`: before this screen saw it). */
  at: number;
  /** How much of its icon showed when it came back (0 to 1). */
  had: number;
  seen: number;
}

/** What every view reads of the machines' power (`LinemanView` keeps it, once per frame before they draw). */
export class PowerLook {
  private readonly all = new Map<number, Entry>();
  private clock = 0;
  private frame = 0;

  update(world: Readonly<World>, rawS: number): void {
    this.clock += Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.frame++;
    const list = world.buildings.list;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i] as Building;
      if (!isMachine(world.balance, b.type)) continue;
      n++;
      const off = b.off !== null;
      const e = this.all.get(b.id);
      if (!e) {
        // a machine this screen sees for the first time (a late join, a return) is as it is: no stutter
        this.all.set(b.id, { off, at: LONG_AGO, had: 0, seen: this.frame });
        continue;
      }
      e.seen = this.frame;
      if (e.off === off) continue;
      e.had = off ? 0 : this.pop(e);
      e.off = off;
      e.at = this.clock;
    }
    if (this.all.size > n) for (const [id, e] of this.all) if (e.seen !== this.frame) this.all.delete(id);
  }

  /** How much light machine `id` shows (0 to 1); 1 for anything else. */
  level(id: number): number {
    const e = this.all.get(id);
    if (!e) return 1;
    const t = this.clock - e.at;
    return e.off ? dying(t) : waking(t);
  }
  /** How far its barrel has sunk (0 to 1). */
  sunk(id: number): number {
    const e = this.all.get(id);
    if (!e) return 0;
    const t = this.clock - e.at;
    return e.off ? ramp(t, 0, POWER.sinkS) : 1 - clamp01(ramp(t, 0, POWER.riseS));
  }
  private pop(e: Entry): number {
    return clamp01((this.clock - e.at - OFF_ICON.afterS) / OFF_ICON.popS);
  }
  /** How far its "no power" icon has popped in (0 to 1): 1 while it stays off, and as it fades. */
  iconPop(id: number): number {
    const e = this.all.get(id);
    return e ? (e.off ? this.pop(e) : e.had) : 0;
  }
  /** How much of that icon shows (0 to 1). */
  iconAlpha(id: number): number {
    const e = this.all.get(id);
    if (!e) return 0;
    return e.off ? this.pop(e) : e.had * (1 - clamp01((this.clock - e.at) / OFF_ICON.outS));
  }
  isOff(id: number): boolean {
    return this.all.get(id)?.off === true;
  }
}
