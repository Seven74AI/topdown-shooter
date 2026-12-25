import { ZOMBIE_TYPES, isFrozenState, isWindupState, type Balance, type World } from "@topdown/shared";
import type { MateLoopHandle } from "../audio/mateLoops";
import { playSfxAt, startStalkerLoop } from "../audio/placeholderSfx";

const STALKER = ZOMBIE_TYPES.indexOf("stalker");
/** The crack of a freeze sounds at most this often (s; story). */
export const FREEZE_GAP_S = 0.6;
/** It breathes when it stands frozen this near (m; story), first after this long and then this often (s). */
export const STANDS_M = 5;
export const STANDS_FIRST_S = 1.5;
export const STANDS_EVERY_S = 5;
/** Its feet sound from the distance at which looking stops it (the balance's `watchM`), and until this much farther (m): no flutter at the edge. */
export const FEET_MORE_M = 1;
/** Slower than this (m/s, over the last `SPEED_S`) it isn't running: it stands at a wall or at you. */
const RUNS_MPS = 1;
const SPEED_S = 0.15;
/** A move longer than this in one frame is a jump (m). */
const JUMP_M = 1;
/** One frame counts this long at most (s): a tab that slept. */
const MAX_FRAME_S = 0.1;

interface DrawnZombies {
  drawn(id: number): boolean;
  readonly drawnXs: ArrayLike<number>;
  readonly drawnYs: ArrayLike<number>;
}

/**
 * Story 15.4 (designer 2026-12-24: ST1-A, ST2-A, ST3-A): what the Stalker sounds like. All of it is read from the zombie's
 * state as this phone shows it, so sound and picture change together, and no event is needed: the crack as it freezes, wet bare
 * feet while it runs (off the screen too: that is the warning to turn round), a breath now and then while it stands close.
 */
export class StalkerSounds {
  private readonly feetM: number;
  private id = -1;
  private gen = -1;
  private frozen = false;
  private x = 0;
  private y = 0;
  private speed = 0;
  private stoodS = 0;
  private breathS = STANDS_FIRST_S;
  private sinceFreeze = FREEZE_GAP_S;
  private loop: MateLoopHandle | null = null;

  constructor(balance: Balance) {
    this.feetM = balance.zombies.types.stalker?.stalk?.watchM ?? 0;
  }

  /** After the zombies are drawn; `meX`, `meY`: my survivor; `live`: the run goes on here (no pause, no hidden tab, my link up): it is heard. */
  update(world: Readonly<World>, zv: DrawnZombies, rawS: number, meX: number, meY: number, live: boolean): void {
    const dt = Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.sinceFreeze += dt;
    const z = world.zombies;
    let id = -1;
    for (let i = 0; i < z.aliveCount && id < 0; i++) if (z.type[z.aliveIds[i] as number] === STALKER) id = z.aliveIds[i] as number;
    if (id < 0 || !live) {
      this.id = -1; // whatever it does meanwhile is not told afterwards
      this.quiet();
      return;
    }
    // (a zombie off my screen has no drawn place)
    const seen = zv.drawn(id);
    const x = seen ? (zv.drawnXs[id] as number) : (z.x[id] as number);
    const y = seen ? (zv.drawnYs[id] as number) : (z.y[id] as number);
    const state = z.state[id] as number;
    const frozen = isFrozenState(state);
    if (this.id !== id || this.gen !== z.generation[id]) {
      this.id = id;
      this.gen = z.generation[id] as number;
      this.frozen = frozen;
      this.speed = 0;
      this.stoodS = 0;
      this.breathS = STANDS_FIRST_S;
    } else {
      const m = Math.hypot(x - this.x, y - this.y);
      if (dt > 0 && m < JUMP_M) this.speed += (m / dt - this.speed) * Math.min(1, dt / SPEED_S);
      if (frozen && !this.frozen && this.sinceFreeze >= FREEZE_GAP_S) {
        this.sinceFreeze = 0;
        playSfxAt("zombie_stalker_freeze", x, y);
      }
      if (frozen !== this.frozen) {
        this.stoodS = 0;
        this.breathS = STANDS_FIRST_S;
      }
      this.frozen = frozen;
    }
    this.x = x;
    this.y = y;
    const d = Math.hypot(x - meX, y - meY);
    if (frozen) {
      this.stoodS += dt;
      if (this.stoodS >= this.breathS && d <= STANDS_M) {
        this.breathS = this.stoodS + STANDS_EVERY_S;
        playSfxAt("zombie_stalker_stands", x, y);
      }
    }
    if (!frozen && !isWindupState(state) && this.speed > RUNS_MPS && d <= this.feetM + (this.loop ? FEET_MORE_M : 0)) {
      if (this.loop) this.loop.move(x, y);
      else this.loop = startStalkerLoop(x, y);
    } else this.quiet();
  }

  private quiet(): void {
    this.loop?.stop();
    this.loop = null;
  }
  /** The scene ends. */
  destroy(): void {
    this.quiet();
  }
}
