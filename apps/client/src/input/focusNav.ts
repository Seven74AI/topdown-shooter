/**
 * Story 17.2: the pure part of the ONE focus system that menus, the shop, the vote and the HUD's build controls share:
 * which control is "next" in a direction (spatial navigation over rectangles), the hold-to-repeat timing, and a
 * controller's direction of one frame (d-pad, or the left stick as a four-way switch). No DOM, no Phaser, nothing
 * allocated per call: `focusScope.ts` runs a focus on top of it, `ui/domFocus.ts` and `scenes/hudPadFocus.ts` are its
 * two adapters.
 */

/** A direction: 0 up, 1 right, 2 down, 3 left (the order of `stickQuadrant` and the ping chips); −1 = none. */
export type NavDir = 0 | 1 | 2 | 3;
export const NAV_NONE = -1;
export const NAV_UP = 0;
export const NAV_RIGHT = 1;
export const NAV_DOWN = 2;
export const NAV_LEFT = 3;

/** A control's box (any unit, y down). */
export interface NavRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How much a sideways offset costs against distance along the direction (a control straight ahead wins over a nearer one off to the side). */
const CROSS_WEIGHT = 3;
/** A small pull towards the control whose centre is most in line (breaks ties between controls that both overlap the lane). */
const CENTRE_WEIGHT = 0.05;

/**
 * The control to go to from `from` in direction `dir`: the index in `rects`, or −1 when nothing lies that way (the
 * focus stays; there is no wrap-around). `count` = how many of `rects` are used.
 *
 * A candidate must lie that way: its centre is past the current centre AND its far edge is past the current far edge
 * (so a control that only overlaps or contains the current one is not "further"). Its cost is the gap along the
 * direction, plus `CROSS_WEIGHT` × the sideways gap between the two boxes (0 when they share a lane), plus a little
 * for centres out of line. The lowest cost wins; a tie goes to the earlier control.
 */
export function nextFocus(rects: readonly Readonly<NavRect>[], count: number, from: number, dir: NavDir): number {
  const cur = rects[from];
  if (!cur) return -1;
  const horizontal = dir === NAV_RIGHT || dir === NAV_LEFT;
  const sign = dir === NAV_RIGHT || dir === NAV_DOWN ? 1 : -1;
  // along = the direction's axis, cross = the other
  const cA = horizontal ? cur.x : cur.y;
  const cAs = horizontal ? cur.w : cur.h;
  const cC = horizontal ? cur.y : cur.x;
  const cCs = horizontal ? cur.h : cur.w;
  const curCentre = cA + cAs / 2;
  const curFar = sign > 0 ? cA + cAs : cA;
  let best = -1;
  let bestCost = Number.POSITIVE_INFINITY;
  const n = Math.min(count, rects.length);
  for (let i = 0; i < n; i++) {
    if (i === from) continue;
    const r = rects[i] as Readonly<NavRect>;
    const a = horizontal ? r.x : r.y;
    const as = horizontal ? r.w : r.h;
    const c = horizontal ? r.y : r.x;
    const cs = horizontal ? r.h : r.w;
    const centre = a + as / 2;
    const far = sign > 0 ? a + as : a;
    if ((centre - curCentre) * sign <= 0 || (far - curFar) * sign <= 0) continue;
    const near = sign > 0 ? a : a + as;
    const gap = Math.max(0, (near - curFar) * sign);
    const crossGap = Math.max(0, c - (cC + cCs), cC - (c + cs));
    const off = Math.abs(c + cs / 2 - (cC + cCs / 2));
    const cost = gap + CROSS_WEIGHT * crossGap + CENTRE_WEIGHT * off;
    if (cost < bestCost) {
      bestCost = cost;
      best = i;
    }
  }
  return best;
}

/** The control whose box is nearest to `to` (centre to centre), or −1 when there is none: where the focus lands when its control is gone. */
export function nearestFocus(rects: readonly Readonly<NavRect>[], count: number, to: Readonly<NavRect>): number {
  let best = -1;
  let bestD = Number.POSITIVE_INFINITY;
  const tx = to.x + to.w / 2;
  const ty = to.y + to.h / 2;
  const n = Math.min(count, rects.length);
  for (let i = 0; i < n; i++) {
    const r = rects[i] as Readonly<NavRect>;
    const dx = r.x + r.w / 2 - tx;
    const dy = r.y + r.h / 2 - ty;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** `balance.controls.pad.menu`. */
export interface NavConfig {
  readonly repeatFirstMs: number;
  readonly repeatMs: number;
  readonly stickThreshold: number;
  readonly stickRelease: number;
}

/**
 * Hold-to-repeat: a direction that is held moves the focus at once, again after `repeatFirstMs`, then every
 * `repeatMs`. A new direction starts over; letting go stops. Wall-clock ms (menus are not the simulation).
 */
export class NavRepeat {
  private dir = NAV_NONE;
  private nextMs = 0;

  /** `dir` = the direction held this frame (−1 none). Returns the direction to move now, or −1. */
  step(dir: number, nowMs: number, cfg: NavConfig): number {
    if (dir === NAV_NONE) {
      this.dir = NAV_NONE;
      return NAV_NONE;
    }
    if (dir !== this.dir) {
      this.dir = dir;
      this.nextMs = nowMs + cfg.repeatFirstMs;
      return dir;
    }
    if (nowMs < this.nextMs) return NAV_NONE;
    // one step per frame at most; after a long frame the rhythm starts again from now (no burst)
    const next = this.nextMs + cfg.repeatMs;
    this.nextMs = next > nowMs ? next : nowMs + cfg.repeatMs;
    return dir;
  }

  reset(): void {
    this.dir = NAV_NONE;
  }
}

/** What `padNavDir` reads of a controller (`PadState` has them). */
export interface NavPad {
  /** Buttons held (bit i = standard button i). */
  readonly held: number;
  /** Left stick with the move dead zone applied (0–1, +y down). */
  readonly moveX: number;
  readonly moveY: number;
  readonly moveMag: number;
}

const BIT_UP = 1 << 12;
const BIT_DOWN = 1 << 13;
const BIT_LEFT = 1 << 14;
const BIT_RIGHT = 1 << 15;

/**
 * The direction a controller holds this frame: the d-pad first (one direction; two at once = the one kept from the last
 * frame, else none), else the left stick as a four-way switch: it counts from `stickThreshold` of its tilt and keeps
 * its direction (`prev`) until it falls under `stickRelease` or clearly points another way (hysteresis: a stick held on
 * a diagonal does not flicker between two directions).
 */
export function padNavDir(p: NavPad, prev: number, cfg: NavConfig): number {
  const up = (p.held & BIT_UP) !== 0;
  const down = (p.held & BIT_DOWN) !== 0;
  const left = (p.held & BIT_LEFT) !== 0;
  const right = (p.held & BIT_RIGHT) !== 0;
  const n = (up ? 1 : 0) + (down ? 1 : 0) + (left ? 1 : 0) + (right ? 1 : 0);
  if (n === 1) return up ? NAV_UP : right ? NAV_RIGHT : down ? NAV_DOWN : NAV_LEFT;
  if (n > 1) {
    const kept = (prev === NAV_UP && up) || (prev === NAV_RIGHT && right) || (prev === NAV_DOWN && down) || (prev === NAV_LEFT && left);
    return kept ? prev : NAV_NONE;
  }
  const mag = p.moveMag;
  if (mag < (prev === NAV_NONE ? cfg.stickThreshold : cfg.stickRelease)) return NAV_NONE;
  const ax = Math.abs(p.moveX);
  const ay = Math.abs(p.moveY);
  const horizontal = ax > ay;
  const dir = horizontal ? (p.moveX > 0 ? NAV_RIGHT : NAV_LEFT) : p.moveY > 0 ? NAV_DOWN : NAV_UP;
  if (prev === NAV_NONE || dir === prev) return dir;
  // pointing more than 90° away from the kept direction: that direction is over (a held repeat stops), whatever the tilt
  const along = prev === NAV_RIGHT ? p.moveX : prev === NAV_LEFT ? -p.moveX : prev === NAV_DOWN ? p.moveY : -p.moveY;
  if (along < 0) return mag < cfg.stickThreshold ? NAV_NONE : dir;
  // another direction only once the stick is past the threshold and clearly on the other axis / side
  if (mag < cfg.stickThreshold) return prev;
  const prevHorizontal = prev === NAV_RIGHT || prev === NAV_LEFT;
  if (prevHorizontal !== horizontal && Math.max(ax, ay) < 1.5 * Math.min(ax, ay)) return prev;
  return dir;
}
