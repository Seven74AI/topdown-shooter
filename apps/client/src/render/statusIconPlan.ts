import { NO_RING, STATUS, STATUS_COUNT, STATUS_MAX_SHOWN, ZOMBIE_IMPORTANCE, ringFraction } from "./statusModel";

/**
 * Story 9.22 (AC 2, 4): what the status icons draw this frame, Phaser-free (the view only places sprites from it).
 *
 * - **Placement (AC 2):** screen-up (north, −y) of the body, the row's centre `ABOVE_M` over its edge + half a badge;
 *   a row centred on the body, `STACK_M` apart, at most 3, in priority order (`STATUS`), the row re-centring when one
 *   ends (a fading icon keeps its seat until it is gone); the Behemoth × `BOSS_ICON_SCALE`.
 * - **Pop and fade:** an icon pops in over `POP_MS` (scale 0.6 → 1), fades out over the last `OUT_MS` of its ring
 *   (timed statuses), or for `OUT_MS` after it ends (zone statuses, and a timed one cut short: revived, released).
 * - **Caps (AC 4):** survivors and the Behemoth always; zombies only when drawn (Q2 A) and among the cap's choice,
 *   made every `CAP_EVERY_FRAMES` frames (importance, then the nearest to the camera centre); a zombie leaving the
 *   choice (or no longer drawn) loses its icons at once.
 *
 * Fixed typed arrays; nothing is allocated per frame. Visual numbers are the ST-A card's (client config, not balance).
 */

/** The card's numbers (`docs/art/photoreal-5/src/telegraphs-r2-status.ts`). */
export const BADGE_M = 0.56;
export const STACK_M = 0.62;
export const ABOVE_M = 0.3;
export const POP_MS = 120;
export const OUT_MS = 150;
export const BOSS_ICON_SCALE = 1.5;
/** The card's Behemoth body top (m above its centre: the drawn body is wider than its 2 m hit circle). */
export const BOSS_TOP_M = 3.0;
/**
 * A downed survivor's row goes this much higher: the HUD's downed countdown ("13 s", kept: Q3 A) sits 0.75 m above the
 * body with 16 px text (≈ 0.45 m at the phone's zoom), where the row would be; the row clears it.
 */
export const DOWNED_LABEL_LIFT_M = 0.55;
/** Story 16.6: that row's top edge above the body's edge (m): the name stands over it. */
export const DOWNED_ROW_TOP_M = DOWNED_LABEL_LIFT_M + ABOVE_M + BADGE_M;
/** AC 4: the cap pass runs every this many frames (like 9.13's caps). */
export const CAP_EVERY_FRAMES = 8;
/** 20 Hz ticks (ring time ↔ ms). */
const TICK_MS = 50;

/** Survivor records the plan keeps state for (the model's `players` length). */
export const PLAN_PLAYERS = 8;
/** Body keys: survivors 0…7, the boss 8, zombie slot s → 9 + s. */
export const BOSS_KEY = PLAN_PLAYERS;
export const zombieKey = (slot: number): number => PLAN_PLAYERS + 1 + slot;

/** One body's input to the plan (the view fills it; reused). */
export interface PlanBody {
  key: number;
  mask: number;
  /** Ticks left / ring length per status (from the model's record or the zombie arrays). */
  left: ArrayLike<number>;
  total: ArrayLike<number>;
  /** Index of status 0 in `left` / `total` (a zombie's `slot × STATUS_COUNT`; 0 for a record). */
  base: number;
  /** DOWNED's revive ring 0…1 (0 none). */
  revive: number;
  x: number;
  y: number;
  radiusM: number;
  scale: number;
  /** Extra metres up (a downed survivor: `DOWNED_LABEL_LIFT_M`), else 0. */
  lift: number;
  /** Review L6: the body's own alpha (a zombie at the fog edge fades), 1 otherwise. */
  alphaK: number;
}

export class StatusIconPlan {
  /** Icons this frame (`count` valid): centre (m), status, scale, pop 0…1, alpha 0…1, ring 0…1 (−1 none), revive 0…1. */
  count = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly status: Uint8Array;
  readonly scale: Float32Array;
  readonly pop: Float32Array;
  readonly alpha: Float32Array;
  readonly ring: Float32Array;
  readonly revive: Float32Array;
  /** Seconds since the icon started (its loop's own clock starts with it). */
  readonly ageS: Float32Array;
  /** The body key of each icon (zombies: > `BOSS_KEY`). */
  readonly key: Int32Array;

  // Per body key × status: when it started (ms, 0 = off), when it ended (ms, 0 = not fading), its last ring and
  // whether it was in its last OUT_MS when it ended (then no second fade).
  private readonly onSince: Float64Array;
  private readonly offAt: Float64Array;
  private readonly lastRing: Float32Array;
  private readonly endedFaded: Uint8Array;
  private readonly lastRevive: Float32Array;
  /** Review L3: the loop's age when the status ended (a fading icon's loop carries on). */
  private readonly lastAgeS: Float32Array;
  private readonly row = new Uint8Array(STATUS_MAX_SHOWN);

  constructor(
    readonly keys: number,
    readonly maxIcons: number,
  ) {
    this.x = new Float32Array(maxIcons);
    this.y = new Float32Array(maxIcons);
    this.status = new Uint8Array(maxIcons);
    this.scale = new Float32Array(maxIcons);
    this.pop = new Float32Array(maxIcons);
    this.alpha = new Float32Array(maxIcons);
    this.ring = new Float32Array(maxIcons);
    this.revive = new Float32Array(maxIcons);
    this.ageS = new Float32Array(maxIcons);
    this.key = new Int32Array(maxIcons);
    this.onSince = new Float64Array(keys * STATUS_COUNT);
    this.offAt = new Float64Array(keys * STATUS_COUNT);
    this.lastRing = new Float32Array(keys * STATUS_COUNT);
    this.endedFaded = new Uint8Array(keys * STATUS_COUNT);
    this.lastRevive = new Float32Array(keys);
    this.lastAgeS = new Float32Array(keys * STATUS_COUNT);
  }

  begin(): void {
    this.count = 0;
  }

  /** Review L2: some status of body `key` is still fading out at `nowMs`. */
  fading(key: number, nowMs: number): boolean {
    const b = key * STATUS_COUNT;
    for (let s = 0; s < STATUS_COUNT; s++) {
      const off = this.offAt[b + s] as number;
      if (off !== 0 && nowMs - off < OUT_MS) return true;
    }
    return false;
  }

  /** Forget a body's icons at once (no fade): a zombie out of the cap or hidden, a new zombie in the slot. */
  forget(key: number): void {
    const b = key * STATUS_COUNT;
    for (let s = 0; s < STATUS_COUNT; s++) {
      this.onSince[b + s] = 0;
      this.offAt[b + s] = 0;
    }
  }

  /** A body's icons this frame. `subTick` (0…1) smooths the rings between ticks. `nowMs` > 0. */
  body(p: PlanBody, nowMs: number, subTick: number): void {
    const kb = p.key * STATUS_COUNT;
    // 1. Track starts and ends; the fading set.
    let shownMask = 0;
    for (let s = 0; s < STATUS_COUNT; s++) {
      const k = kb + s;
      const on = (p.mask & (1 << s)) !== 0;
      if (on) {
        if (this.onSince[k] === 0) this.onSince[k] = nowMs;
        this.offAt[k] = 0;
        const left = p.left[p.base + s] as number;
        const total = p.total[p.base + s] as number;
        const ring = left === NO_RING ? -1 : ringFraction(left - subTick, total);
        this.lastRing[k] = ring;
        this.endedFaded[k] = left !== NO_RING && (left - subTick) * TICK_MS <= OUT_MS ? 1 : 0;
        shownMask |= 1 << s;
      } else if (this.onSince[k] !== 0) {
        // Just ended: fade for OUT_MS unless it already faded in its last OUT_MS (a timer that ran out).
        this.lastAgeS[k] = (nowMs - (this.onSince[k] as number)) / 1000;
        this.onSince[k] = 0;
        this.offAt[k] = this.endedFaded[k] === 1 ? 0 : nowMs;
      }
      if (!on && this.offAt[k] !== 0) {
        if (nowMs - (this.offAt[k] as number) < OUT_MS) shownMask |= 1 << s;
        else this.offAt[k] = 0;
      }
    }
    if (p.revive > 0) this.lastRevive[p.key] = p.revive;
    if (shownMask === 0) return;
    // 2. The row (priority order, max 3), centred, north of the body.
    let n = 0;
    for (let s = 0; s < STATUS_COUNT && n < STATUS_MAX_SHOWN; s++) if ((shownMask & (1 << s)) !== 0) this.row[n++] = s;
    const sc = p.scale;
    const y = p.y - (p.radiusM + p.lift + ABOVE_M * sc + (BADGE_M * sc) / 2);
    for (let i = 0; i < n; i++) {
      if (this.count >= this.maxIcons) return;
      const s = this.row[i] as number;
      const k = kb + s;
      const j = this.count++;
      const on = (p.mask & (1 << s)) !== 0;
      const since = on ? (this.onSince[k] as number) : 0;
      this.x[j] = p.x + (i - (n - 1) / 2) * STACK_M * sc;
      this.y[j] = y;
      this.status[j] = s;
      this.key[j] = p.key;
      this.scale[j] = sc;
      this.pop[j] = on ? Math.min(1, (nowMs - since) / POP_MS) : 1;
      this.ageS[j] = on ? (nowMs - since) / 1000 : (this.lastAgeS[k] as number) + (nowMs - (this.offAt[k] as number)) / 1000;
      let a: number;
      if (!on) a = 1 - (nowMs - (this.offAt[k] as number)) / OUT_MS;
      else {
        const left = p.left[p.base + s] as number;
        a = left === NO_RING ? 1 : Math.min(1, ((left - subTick) * TICK_MS) / OUT_MS); // the timer's last OUT_MS
        a *= Math.min(1, (this.pop[j] as number) * 2);
      }
      this.alpha[j] = Math.max(0, Math.min(1, a)) * p.alphaK;
      this.ring[j] = this.lastRing[k] as number;
      this.revive[j] = s === STATUS.DOWNED ? (on ? p.revive : 0) : 0;
    }
  }
}

/**
 * AC 4: the zombies whose icons show — at most `cap`, by importance (Brute / Bloater / Spitter > Runner > Walker /
 * Crawler), then the nearest to (cx, cy). Only alive slots with a status that are drawn count. Writes the chosen flag
 * per slot into `chosen` (1 / 0) and returns how many. `keys` is scratch (≥ cap). No allocation.
 */
export function pickZombieIcons(
  aliveIds: Int32Array,
  aliveCount: number,
  type: Uint8Array,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  zMask: Uint8Array,
  drawn: (id: number) => boolean,
  cx: number,
  cy: number,
  cap: number,
  chosen: Uint8Array,
  bestId: Int32Array,
  bestKey: Float64Array,
  fading?: (id: number) => boolean,
): number {
  let n = 0;
  chosen.fill(0); // review L1: no stale seat on a dead or reused slot
  for (let k = 0; k < aliveCount; k++) {
    const id = aliveIds[k] as number;
    if (cap <= 0 || (zMask[id] === 0 && !(fading?.(id) ?? false)) || !drawn(id)) continue; // review L2: a fading one keeps its seat
    const dx = (xs[id] as number) - cx;
    const dy = (ys[id] as number) - cy;
    // Higher is better: importance first (×1e9 beats any squared distance on a map), then nearer.
    const key = (ZOMBIE_IMPORTANCE[type[id] as number] ?? 0) * 1e9 - (dx * dx + dy * dy);
    if (n === cap && key <= (bestKey[n - 1] as number)) continue;
    // Insert into the sorted top list (descending), dropping the last when full.
    let i = n < cap ? n++ : n - 1;
    while (i > 0 && (bestKey[i - 1] as number) < key) {
      bestKey[i] = bestKey[i - 1] as number;
      bestId[i] = bestId[i - 1] as number;
      i--;
    }
    bestKey[i] = key;
    bestId[i] = id;
  }
  for (let i = 0; i < n; i++) chosen[bestId[i] as number] = 1;
  return n;
}
