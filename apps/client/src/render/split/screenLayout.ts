/**
 * Story 16.4: which survivors share a view of the TV, where each view lies on the screen and what it shows. Phaser-free:
 * (positions, screen shape, last state) → views. No allocation after construction.
 *
 * - **Groups:** the grouping stays while it fits. When it doesn't: the fewest views first, then the smallest spread.
 *   Views join only when the group would fit with everyone `1 / joinAt` farther apart, for `joinHoldS`.
 * - **Cells** (`CellSolver`): the lines stand across the real directions between the groups; every view gets the same
 *   share of the screen. The straight layout only gives the solver other sites (halves, half + quarters, quarters).
 * - **Slides:** everything shown (line places, shares, what a view looks at) is its target + what is left of the way
 *   from the picture before, which shrinks to nothing. So a target may jump, the picture never does. A split starts as
 *   a line between the two inside the unchanged picture; a join ends when both sides show the same picture.
 */
import type { Balance } from "@topdown/shared";
import { CellSolver, MAX_CELLS, Poly, placeView, type Place } from "./cells";

export type SplitStyle = "diagonal" | "straight";
export type TvBalance = Balance["controls"]["tv"];
const SLOTS = 4;
/** Views of one group stand this share of their real distance apart for the lines to others (they act as one). */
const TWIN = 0.01;
/** How fast that line lets go (m per slide time). */
const TWIN_LET_GO_M = 4;
/** The straight layouts' sites (m); any size gives the same lines. */
const SITE_M = 10;
/** While a straight layout slides, its cells' sites stand this much farther apart (× screens), or its lines would turn only at the very end. */
const SITE_SLIDE = 80;
/** The least share a view shrinks to while it goes away or appears. */
const LEAST_SHARE = 0.004;
/** Halvings when shares give way (2⁻¹⁴ of the way: under 1 mm on the screen). */
const SHARE_STEPS = 14;
/** The margins tried when the full one can't be had: quarters of it, down to none. */
const LEVELS = 4;
/** `toward` from here on: a row of `rows`. */
const ROW = MAX_CELLS + 1;
/** The rows' shares go by this step. */
const ROW_STEP = 0.1;
/** A straight layout is square again after this many times the slide's own time. */
const STRAIGHT_REST = 11;
/** A join is over after this many times the slide's own time, whatever is left. */
const JOIN_MAX = 14;

/** One view as drawn. */
export interface LayoutView {
  /** Its survivors (bit = slot); 0 = a survivor who is gone: the view slides shut. */
  mask: number;
  /** Its shape (m from the screen's centre). */
  readonly poly: Poly;
  /** The world point at the screen's centre in this view. */
  x: number;
  y: number;
}

/** Every way to group n members, fewest groups first: per way, the group of each member. */
const WAYS: readonly (readonly Int8Array[])[] = Array.from({ length: SLOTS + 1 }, (_, n) => {
  const all: number[][] = [];
  const walk = (a: number[], groups: number): void => {
    if (a.length === n) {
      all.push(a);
      return;
    }
    for (let g = 0; g <= groups; g++) walk([...a, g], Math.max(groups, g + 1));
  };
  if (n > 0) walk([], 0);
  return all.sort((a, b) => Math.max(...a) - Math.max(...b)).map((a) => Int8Array.from(a));
});
const groupsOf = (way: Int8Array, n: number): number => {
  let g = 0;
  for (let i = 0; i < n; i++) g = Math.max(g, (way[i] as number) + 1);
  return g;
};

/** The straight layouts: per number of views, per layout, each cell's site (sx, sy), share and centre (cx, cy in screens). */
interface StraightCell {
  sx: number;
  sy: number;
  share: number;
  cx: number;
  cy: number;
}
const cell = (sx: number, sy: number, share: number, cx: number, cy: number): StraightCell => ({ sx, sy, share, cx, cy });
const T = 0.00002; // the two quarters beside a half: their sites almost touch, so the long line is straight
const STRAIGHT: readonly (readonly (readonly StraightCell[])[])[] = [
  [],
  [[cell(0, 0, 1, 0, 0)]],
  [
    [cell(-1, 0, 0.5, -0.25, 0), cell(1, 0, 0.5, 0.25, 0)],
    [cell(0, -1, 0.5, 0, -0.25), cell(0, 1, 0.5, 0, 0.25)],
  ],
  [
    [cell(-1, 0, 0.5, -0.25, 0), cell(1, -T, 0.25, 0.25, -0.25), cell(1, T, 0.25, 0.25, 0.25)],
    [cell(1, 0, 0.5, 0.25, 0), cell(-1, -T, 0.25, -0.25, -0.25), cell(-1, T, 0.25, -0.25, 0.25)],
    [cell(0, -1, 0.5, 0, -0.25), cell(-T, 1, 0.25, -0.25, 0.25), cell(T, 1, 0.25, 0.25, 0.25)],
    [cell(0, 1, 0.5, 0, 0.25), cell(-T, -1, 0.25, -0.25, -0.25), cell(T, -1, 0.25, 0.25, -0.25)],
  ],
  [[cell(-1, -1, 0.25, -0.25, -0.25), cell(1, -1, 0.25, 0.25, -0.25), cell(-1, 1, 0.25, -0.25, 0.25), cell(1, 1, 0.25, 0.25, 0.25)]],
];
const permutations = (n: number): number[][] => (n === 0 ? [[]] : permutations(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
const ORDERS: readonly (readonly number[][])[] = Array.from({ length: SLOTS + 1 }, (_, n) => permutations(n));

/** A grouping laid out at rest. */
class Plan {
  n = 0;
  readonly sx = new Float64Array(MAX_CELLS);
  readonly sy = new Float64Array(MAX_CELLS);
  readonly share = new Float64Array(MAX_CELLS);
  /** The middle of each group (of its box) and its site (the mean). */
  readonly gx = new Float64Array(MAX_CELLS);
  readonly gy = new Float64Array(MAX_CELLS);
  readonly mx = new Float64Array(MAX_CELLS);
  readonly my = new Float64Array(MAX_CELLS);
  readonly bw = new Float64Array(MAX_CELLS);
  readonly bh = new Float64Array(MAX_CELLS);
  readonly size = new Int8Array(MAX_CELLS);
  readonly solver = new CellSolver();
  /** Straight layouts: the middle of each group's cell (screens). */
  readonly ccx = new Float64Array(MAX_CELLS);
  readonly ccy = new Float64Array(MAX_CELLS);
  /** What each group's view looks at. */
  readonly x = new Float64Array(MAX_CELLS);
  readonly y = new Float64Array(MAX_CELLS);
}

class Atom implements LayoutView {
  live = false;
  mask = 0;
  readonly poly = new Poly();
  x = 0;
  y = 0;
  /** Its survivors' group in the target grouping (−1: a view going away). */
  group = -1;
  /** Its members' mean. */
  gx = 0;
  gy = 0;
  /** Shown: site, share. */
  sx = 0;
  sy = 0;
  share = 0;
  /** Target: site, share. */
  tsx = 0;
  tsy = 0;
  tShare = 0;
  /** What is left of the slide. */
  dsx = 0;
  dsy = 0;
  dShare = 0;
  dx = 0;
  dy = 0;
  /** Its number among the shown cells. */
  cell = 0;
  /** While views of its group join it: how long already (their line lets go of the survivors as the pictures become one). */
  twinS = 0;
  /** The margin it keeps now (it may start smaller, between two who part while close). */
  margin = 0;
}

export class ScreenLayout {
  /** The views to draw (`count` of them). */
  readonly views: LayoutView[] = [];
  count = 0;
  /** The screen's size in the world (m). */
  widthM = 0;
  heightM = 0;
  /** Changes of the grouping so far (tests: no flicker). */
  changes = 0;

  private readonly atoms: readonly Atom[] = Array.from({ length: MAX_CELLS }, () => new Atom());
  private readonly plan = new Plan();
  private readonly trial = new Plan();
  /** The target grouping: the group of each slot (−1: not here). */
  private readonly groupOf = new Int8Array(SLOTS).fill(-1);
  private readonly nextGroupOf = new Int8Array(SLOTS);
  private groups = 0;
  private joinS = 0;
  private slideS = 0;
  private dWidth = 0;
  private straight = false;
  private straightKey = -1;
  // this frame's members
  private n = 0;
  private readonly slot = new Int8Array(SLOTS);
  private readonly px = new Float64Array(SLOTS);
  private readonly py = new Float64Array(SLOTS);
  private readonly way = new Int8Array(SLOTS);
  private readonly bestWay = new Int8Array(SLOTS);
  private readonly ax = new Float64Array(SLOTS);
  private readonly ay = new Float64Array(SLOTS);
  private readonly cs = new Float64Array(MAX_CELLS);
  private readonly csy = new Float64Array(MAX_CELLS);
  private readonly cShare = new Float64Array(MAX_CELLS);
  private readonly shown = new CellSolver();
  private readonly piece = new Poly();
  private readonly want: Place = { x: 0, y: 0 };
  private readonly at: Place = { x: 0, y: 0 };
  private maxW = 0;
  private aspect = 1;
  private mapW = 0;
  private mapH = 0;

  /** Per number of views: shares to try, none under the least, in steps of `ROW_STEP`. */
  private readonly rows: readonly (readonly Float64Array[])[];

  constructor(private readonly tv: TvBalance) {
    this.rows = Array.from({ length: MAX_CELLS + 1 }, (_, n) => {
      const all: Float64Array[] = [];
      const walk = (a: number[], left: number): void => {
        if (a.length === n - 1) {
          all.push(Float64Array.from([...a, left + tv.leastShare]));
          return;
        }
        for (let k = 0; k * ROW_STEP <= left + 1e-9; k++) walk([...a, tv.leastShare + k * ROW_STEP], left - k * ROW_STEP);
      };
      if (n > 1) walk([], 1 - n * tv.leastShare);
      return all;
    });
    for (let i = 0; i < MAX_CELLS; i++) this.views.push(this.atoms[i] as Atom);
  }

  /** Forgets the picture: the next `update` shows its target at once. */
  reset(): void {
    for (const a of this.atoms) a.live = false;
    this.groups = 0;
    this.count = 0;
    this.groupOf.fill(-1);
    this.joinS = 0;
    this.sinceSplitS = Infinity;
    this.rescued = this.cramped = false;
    this.level = LEVELS;
    this.give = this.toward = 0;
    this.dWidth = 0;
    this.straightKey = -1;
  }

  /**
   * One frame. `x`, `y`, `here`: per slot (0–3), the drawn place of a survivor and whether they have a view (standing or
   * down). `aspect` = the screen's width / height. Nobody here: `count` 0.
   */
  update(dtS: number, x: ArrayLike<number>, y: ArrayLike<number>, here: ArrayLike<number>, aspect: number, mapW: number, mapH: number, style: SplitStyle): void {
    this.n = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (!here[s]) continue;
      this.slot[this.n] = s;
      this.px[this.n] = x[s] as number;
      this.py[this.n++] = y[s] as number;
    }
    if (this.n === 0) {
      this.reset();
      return;
    }
    this.aspect = aspect;
    this.mapW = mapW;
    this.mapH = mapH;
    this.maxW = Math.min(this.tv.viewMaxM, mapW, mapH * aspect);
    const fresh = this.groups === 0;
    const lastW = this.widthM;
    let event = this.straight !== (style === "straight");
    this.straight = style === "straight";
    if (event) this.straightKey = -1;
    if (this.regroup(dtS)) event = true;
    this.memberWay();
    const key = this.straightKey;
    if (event) this.give = 0;
    this.giveBack = dtS * this.tv.giveBackHz;
    this.sinceSplitS += dtS;
    this.lay(this.plan, this.way, true);
    if (this.level < 0 && this.rescue()) {
      event = true;
      this.give = 0;
      this.memberWay();
      this.lay(this.plan, this.way, true);
    }
    if (this.straight && key !== this.straightKey) event = true;
    this.placeAll(this.plan);
    if (this.jumped(this.plan)) event = true;
    if (this.fitAtoms()) event = true;
    if (event) this.slideS = 0;
    else if (fresh) this.slideS = Infinity;
    this.aim();
    // the slide: what is shown now, seen from the new target
    const w = this.targetWidth();
    if (fresh) {
      this.slideS = Infinity;
      this.dWidth = 0;
      for (const a of this.atoms) if (a.live) a.dsx = a.dsy = a.dShare = a.dx = a.dy = 0;
    } else if (event) {
      this.dWidth = lastW - w;
      for (const a of this.atoms) {
        if (!a.live) continue;
        a.dsx = a.sx - a.tsx;
        a.dsy = a.sy - a.tsy;
        a.dShare = a.share - a.tShare;
        a.dx = a.x - this.targetX(a);
        a.dy = a.y - this.targetY(a);
      }
    }
    const keep = Math.exp(-dtS * this.tv.slideRateHz);
    this.slideS += dtS;
    this.dWidth *= keep;
    this.widthM = Math.min(this.maxW, Math.max(w + this.dWidth, this.count <= 1 && this.groups === 1 ? this.needWidth(this.tv.edgeM) : 0));
    this.heightM = this.widthM / aspect;
    this.show(keep, fresh, dtS);
    this.finishJoins();
    if (!fresh && this.hides()) this.settle();
    this.close();
  }

  /** A slide is on (a split, a join, or a straight layout turning). */
  get sliding(): boolean {
    if (this.straight && this.slideS * this.tv.slideRateHz < STRAIGHT_REST) return true;
    for (const a of this.atoms) if (a.live && (a.group < 0 || Math.abs(a.dx) + Math.abs(a.dy) > this.tv.slideEndM || Math.abs(a.dShare) > 0.01)) return true;
    return this.count !== this.groups;
  }

  // ---- grouping ----

  /** Settles the target grouping for this frame's members; true when it changed. */
  private regroup(dtS: number): boolean {
    let changed = false;
    // who left, who came (on their own at first)
    const next = this.nextGroupOf.fill(-1);
    for (let i = 0; i < this.n; i++) {
      const s = this.slot[i] as number;
      next[s] = this.groupOf[s] as number;
      if ((next[s] as number) < 0) {
        next[s] = SLOTS + s; // a new group
        changed = true;
      }
    }
    for (let s = 0; s < SLOTS; s++) if ((next[s] as number) < 0 && (this.groupOf[s] as number) >= 0) changed = true;
    if (changed) {
      this.groups = this.renumber(next);
      this.rescued = false;
    }
    this.memberWay();
    const now = this.groups;
    const fresh = this.count === 0;
    // (shares a little further on may do as well: else the picture would flicker where giving way begins)
    const holds =
      this.fits(this.way, 1) ||
      (!fresh && now > 1 && ((this.give > 0 && this.fits(this.way, 1, this.give, this.toward)) || this.fits(this.way, 1, Math.min(1, this.give + this.tv.giveMore), this.give > 0 ? this.toward : 0)));
    const ways = WAYS[this.n] as readonly Int8Array[];
    let best = -1;
    let bestSpread = Infinity;
    let bestGroups = SLOTS + 1;
    // In a corner of the map there can be no room for two close ones apart (a fifth of the screen and the margin for each):
    // then they join
    // once they fit with a little to spare, but not soon after a split.
    const loose = this.cramped ? 1 / this.tv.crampedJoinAt : 1 / this.tv.joinAt;
    for (let k = 0; k < ways.length; k++) {
      const w = ways[k] as Int8Array;
      const g = groupsOf(w, this.n);
      if (g > bestGroups || (holds && g >= now)) break; // fewest first: they are sorted
      if (g === now && this.same(w)) continue;
      const spread = this.spreadOf(w, g);
      if (spread >= bestSpread) continue;
      if (!this.fits(w, fresh || (g > now && this.splits(w)) ? 1 : loose) && !(this.cramped && g < now && this.fitsGiving(w))) continue;
      best = k;
      bestSpread = spread;
      bestGroups = g;
    }
    if (best < 0) {
      this.joinS = 0;
      if (holds) return changed;
      best = ways.length - 1; // everyone alone: always possible
    } else if (holds && !fresh) {
      this.joinS += dtS;
      if (this.joinS < this.tv.joinHoldS || (this.cramped && this.sinceSplitS < this.tv.crampedHoldS)) return changed;
    } else if (this.rescued && this.level >= 0 && this.bestLevel(this.trial, ways[best] as Int8Array) <= this.level) {
      return changed; // it was taken because nothing else shows everyone: only for something better
    }
    this.joinS = 0;
    if (this.same(ways[best] as Int8Array)) return changed;
    if (bestGroups > now) this.sinceSplitS = 0;
    this.take(ways[best] as Int8Array);
    this.rescued = false;
    return true;
  }
  /** Since the last split (s). */
  private sinceSplitS = Infinity;

  private take(w: Int8Array): void {
    const next = this.nextGroupOf.fill(-1);
    for (let i = 0; i < this.n; i++) next[this.slot[i] as number] = w[i] as number;
    this.groups = this.renumber(next);
    this.changes++;
  }

  /** No shares show everyone of this grouping: the one that does with the most margin. False when there is none. */
  private rescue(): boolean {
    const ways = WAYS[this.n] as readonly Int8Array[];
    let best = -1;
    let level = -1;
    for (let k = 0; k < ways.length && level < LEVELS; k++) {
      const l = this.same(ways[k] as Int8Array) ? -1 : this.bestLevel(this.trial, ways[k] as Int8Array);
      if (l <= level) continue;
      level = l;
      best = k;
    }
    if (best < 0) return false;
    this.take(ways[best] as Int8Array);
    this.rescued = true;
    this.joinS = 0;
    this.sinceSplitS = 0;
    return true;
  }
  /** The grouping is `rescue`'s. */
  private rescued = false;

  /** The most margin (quarters of it; −1: someone is hidden) any shares give everyone of `w`. */
  private bestLevel(t: Plan, w: Int8Array): number {
    this.lay(t, w, false);
    let level = this.levelOf(t, w, -1);
    if (this.straight || t.n < 2) return level;
    const h = this.maxW / this.aspect;
    const last = ROW + (this.rows[t.n] as readonly Float64Array[]).length;
    for (let k = 0; k < last && level < LEVELS; k++) {
      if (k > t.n && k < ROW) continue;
      this.aimShares(t, k);
      this.lean(t, 1, h);
      level = Math.max(level, this.levelOf(t, w, level));
    }
    return level;
  }

  /** The margin (quarters) everyone has in the laid out `t` when it is more than `than`; else −1. */
  private levelOf(t: Plan, w: Int8Array, than: number): number {
    for (let l = LEVELS; l > than; l--) if (this.holdsAll(t, w, (this.tv.fitEdgeM * l) / LEVELS)) return l;
    return -1;
  }

  /** Group numbers 0, 1, … in slot order, into `groupOf`. */
  private renumber(from: Int8Array): number {
    let used = 0;
    for (let s = 0; s < SLOTS; s++) {
      if ((from[s] as number) < 0) {
        this.groupOf[s] = -1;
        continue;
      }
      let g = -1;
      for (let q = 0; q < s; q++) if (from[q] === from[s]) g = this.groupOf[q] as number;
      this.groupOf[s] = g < 0 ? used++ : g;
    }
    return used;
  }

  private memberWay(): void {
    for (let i = 0; i < this.n; i++) this.way[i] = this.groupOf[this.slot[i] as number] as number;
  }

  /** The same grouping as the target (group numbers follow the slot order in both). */
  private same(w: Int8Array): boolean {
    for (let i = 0; i < this.n; i++) if (w[i] !== this.way[i]) return false;
    return true;
  }

  /** `w` only splits groups of the target grouping. */
  private splits(w: Int8Array): boolean {
    for (let i = 0; i < this.n; i++) for (let j = 0; j < i; j++) if (w[i] === w[j] && this.way[i] !== this.way[j]) return false;
    return true;
  }

  private spreadOf(w: Int8Array, g: number): number {
    let sum = 0;
    for (let k = 0; k < g; k++) {
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (let i = 0; i < this.n; i++) {
        if (w[i] !== k) continue;
        x0 = Math.min(x0, this.px[i] as number);
        x1 = Math.max(x1, this.px[i] as number);
        y0 = Math.min(y0, this.py[i] as number);
        y1 = Math.max(y1, this.py[i] as number);
      }
      sum += Math.hypot(x1 - x0, y1 - y0);
    }
    return sum;
  }

  /** `fits` with any shares (a few tried): only when the picture at rest has no room for the margin. */
  private fitsGiving(w: Int8Array): boolean {
    const spread = 1 / this.tv.crampedJoinAt;
    for (let k = 1; k <= 4; k++) if (this.fits(w, spread, k / 4)) return true;
    const rows = (this.rows[groupsOf(w, this.n)] as readonly Float64Array[]).length;
    for (let k = 0; k < rows; k++) if (this.fits(w, spread, 1, ROW + k)) return true;
    return false;
  }

  /** Every group of two or more fits its view, with everyone `spread` × as far from the group's middle; `give` = how far the shares give way. */
  private fits(w: Int8Array, spread: number, give = 0, toward = 0): boolean {
    const t = this.trial;
    this.lay(t, w, false);
    if (give > 0) {
      if (this.straight || t.n < 2) return false;
      this.aimShares(t, toward);
      this.lean(t, give, this.maxW / this.aspect);
    }
    for (let g = 0; g < t.n; g++) {
      if ((t.size[g] as number) < 2) continue;
      const m = this.members(w, g);
      const p = t.solver.polys[g] as Poly;
      this.want.x = 0;
      this.want.y = 0;
      if (!placeView(p, m, this.ax, this.ay, t.gx[g] as number, t.gy[g] as number, spread, this.tv.fitEdgeM, this.mapW, this.mapH, this.straight, this.want, this.at)) return false;
    }
    return true;
  }

  /** The members of group g of `w` into ax, ay. */
  private members(w: Int8Array, g: number): number {
    let m = 0;
    for (let i = 0; i < this.n; i++) {
      if (w[i] !== g) continue;
      this.ax[m] = this.px[i] as number;
      this.ay[m++] = this.py[i] as number;
    }
    return m;
  }

  // ---- the picture at rest ----

  /** Groups' boxes, sites and cells for `w` at the widest scale. `keep`: this is the picture's own straight layout (it turns late). */
  private lay(t: Plan, w: Int8Array, keep: boolean): void {
    t.n = groupsOf(w, this.n);
    for (let g = 0; g < t.n; g++) {
      const m = this.members(w, g);
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < m; i++) {
        const x = this.ax[i] as number;
        const y = this.ay[i] as number;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        sx += x / m;
        sy += y / m;
      }
      t.size[g] = m;
      t.gx[g] = (x0 + x1) / 2;
      t.gy[g] = (y0 + y1) / 2;
      t.bw[g] = x1 - x0;
      t.bh[g] = y1 - y0;
      t.mx[g] = t.sx[g] = sx;
      t.my[g] = t.sy[g] = sy;
      t.share[g] = 1 / t.n;
    }
    if (this.straight) this.straighten(t, keep);
    const h = this.maxW / this.aspect;
    t.solver.solve(t.n, t.sx, t.sy, t.share, this.maxW, h);
    if (!keep) return;
    this.cramped = false;
    this.level = t.n < 2 ? this.levelOf(t, w, -1) : LEVELS;
    if (this.straight || t.n < 2) return;
    // Someone by the map's border can't always be shown inside an equal share (the view would have to leave the map): then
    // the shares give way towards the cells round their places on the map, which always can; never below the least share.
    // They go back only step by step through what works, so walking to and fro at such a limit changes nothing.
    if (this.give === 0) {
      if (this.holdsAll(t, w)) return;
      this.toward = 0;
    }
    this.aimShares(t, this.toward);
    const back = Math.max(0, this.give - this.giveBack);
    this.lean(t, back, h);
    if (this.holdsAll(t, w)) {
      this.give = back;
      return;
    }
    this.lean(t, this.give, h);
    if (this.holdsAll(t, w)) return;
    this.lean(t, 1, h);
    if (!this.holdsAll(t, w)) {
      // or one of them gets all there is to give, or any of the rows
      const last = ROW + (this.rows[t.n] as readonly Float64Array[]).length;
      let k = 1;
      for (; k < last; k++) {
        if (k > t.n && k < ROW) k = ROW;
        this.aimShares(t, k);
        this.lean(t, 1, h);
        if (this.holdsAll(t, w)) break;
      }
      if (k >= last) {
        // no shares give everyone the margin: the ones that give the most; the last ones stay unless others are clearly better
        this.cramped = true;
        this.aimShares(t, this.toward);
        this.lean(t, 1, h);
        const own = this.levelOf(t, w, -1);
        this.level = own;
        let best = this.toward;
        for (k = 0; k < last; k++) {
          if (k > t.n && k < ROW) k = ROW;
          this.aimShares(t, k);
          this.lean(t, 1, h);
          const l = this.levelOf(t, w, own < 0 ? this.level : Math.max(this.level, own + 1));
          if (l < 0) continue;
          this.level = l;
          best = k;
        }
        this.toward = best;
        this.give = 1;
        this.aimShares(t, best);
        this.lean(t, 1, h);
        return;
      }
      this.toward = k;
      this.give = 0;
    }
    let lo = this.give;
    let hi = 1;
    for (let i = 0; i < SHARE_STEPS; i++) {
      const mid = (lo + hi) / 2;
      this.lean(t, mid, h);
      if (this.holdsAll(t, w)) hi = mid;
      else lo = mid;
    }
    this.give = hi;
    this.lean(t, hi, h);
  }
  /** No shares give everyone the margin (the last picture at rest). */
  private cramped = false;
  /** … the margin they give (quarters of it; −1: someone is hidden). */
  private level = LEVELS;
  /** How far the shares give way now (0 = equal), and how much of it may go back this frame. */
  private give = 0;
  /** … towards what: 0 = the cells round their places on the map, k = the most for group k − 1, from `ROW` on = a row of `rows`. */
  private toward = 0;
  private giveBack = 0;

  /** The shares they give way towards, into `far`. */
  private aimShares(t: Plan, toward = 0): void {
    const h = this.maxW / this.aspect;
    const least = this.tv.leastShare;
    if (toward >= ROW) {
      const rows = this.rows[t.n] as readonly Float64Array[];
      this.far.set(rows[Math.min(toward - ROW, rows.length - 1)] as Float64Array);
      return;
    }
    if (toward > 0) {
      for (let g = 0; g < t.n; g++) this.far[g] = g === toward - 1 ? 1 - least * (t.n - 1) : least;
      return;
    }
    for (let g = 0; g < t.n; g++) {
      this.qx[g] = (((t.mx[g] as number) / this.mapW) * 2 - 1) * (this.maxW / 2);
      this.qy[g] = (((t.my[g] as number) / this.mapH) * 2 - 1) * (h / 2);
    }
    t.solver.nearestShares(t.n, this.qx, this.qy, this.maxW, h, this.far);
    let over = 0;
    for (let g = 0; g < t.n; g++) over += Math.max(0, (this.far[g] as number) - least);
    for (let g = 0; g < t.n; g++) this.far[g] = least + ((1 - least * t.n) * Math.max(0, (this.far[g] as number) - least)) / over;
  }

  /** Shares `k` of the way from equal to `far`. */
  private lean(t: Plan, k: number, h: number): void {
    for (let g = 0; g < t.n; g++) t.share[g] = (1 - k) / t.n + k * (this.far[g] as number);
    t.solver.solve(t.n, t.sx, t.sy, t.share, this.maxW, h);
  }

  /** Every group of the laid out `t` has a place with the margin (the full one). */
  private holdsAll(t: Plan, w: Int8Array, margin = this.tv.fitEdgeM): boolean {
    this.want.x = this.want.y = 0;
    for (let g = 0; g < t.n; g++) {
      const m = this.members(w, g);
      if (!placeView(t.solver.polys[g] as Poly, m, this.ax, this.ay, t.gx[g] as number, t.gy[g] as number, 1, margin, this.mapW, this.mapH, this.straight, this.want, this.at)) return false;
    }
    return true;
  }
  private readonly qx = new Float64Array(MAX_CELLS);
  private readonly qy = new Float64Array(MAX_CELLS);
  private readonly far = new Float64Array(MAX_CELLS);

  /** The straight layout whose cells lie best towards the groups; the picture's own changes only for a clearly better one. */
  private straighten(t: Plan, keep: boolean): void {
    const layouts = STRAIGHT[t.n] as readonly (readonly StraightCell[])[];
    const orders = ORDERS[t.n] as readonly number[][];
    let mx = 0;
    let my = 0;
    for (let g = 0; g < t.n; g++) {
      mx += (t.mx[g] as number) / t.n;
      my += (t.my[g] as number) / t.n;
    }
    let best = 0;
    let bestScore = -Infinity;
    let own = -Infinity;
    const ownKey = this.straightKey - t.n * 1000;
    for (let l = 0; l < layouts.length; l++) {
      const cells = layouts[l] as readonly StraightCell[];
      for (let o = 0; o < orders.length; o++) {
        let score = 0;
        for (let g = 0; g < t.n; g++) {
          const c = cells[(orders[o] as number[])[g] as number] as StraightCell;
          score += ((t.mx[g] as number) - mx) * c.cx + ((t.my[g] as number) - my) * c.cy * this.aspect;
        }
        const k = l * 100 + o;
        if (k === ownKey) own = score;
        if (score > bestScore + 1e-9) {
          bestScore = score;
          best = k;
        }
      }
    }
    if (own > 0 && bestScore < own * this.tv.straightTurnAt) best = ownKey;
    if (keep) this.straightKey = best + t.n * 1000;
    const cells = layouts[Math.floor(best / 100)] as readonly StraightCell[];
    const order = orders[best % 100] as number[];
    for (let g = 0; g < t.n; g++) {
      const c = cells[order[g] as number] as StraightCell;
      t.sx[g] = c.sx * SITE_M;
      t.sy[g] = c.sy * SITE_M;
      t.share[g] = c.share;
      t.ccx[g] = c.cx;
      t.ccy[g] = c.cy;
    }
  }

  /** What each group's view looks at: its middle in the middle of its cell, kept inside the map and the margin. */
  private placeAll(t: Plan): void {
    if (t.n === 1 && this.count <= 1) {
      // one view: on the group's middle; `show` keeps its real size inside the map
      t.x[0] = t.gx[0] as number;
      t.y[0] = t.gy[0] as number;
      return;
    }
    for (let g = 0; g < t.n; g++) {
      const p = t.solver.polys[g] as Poly;
      const m = this.members(this.way, g);
      this.want.x = (t.gx[g] as number) - p.cx;
      this.want.y = (t.gy[g] as number) - p.cy;
      this.place(p, m, t.gx[g] as number, t.gy[g] as number, this.tv.fitEdgeM);
      t.x[g] = this.at.x;
      t.y[g] = this.at.y;
    }
  }

  /** The target picture moved farther than anyone can walk in a frame: the shown one slides there. */
  private jumped(t: Plan): boolean {
    let far = false;
    for (let g = 0; g < t.n; g++) {
      if (Math.abs((t.x[g] as number) - (this.lastX[g] as number)) + Math.abs((t.y[g] as number) - (this.lastY[g] as number)) > this.tv.jumpM || Math.abs((t.share[g] as number) - (this.lastShare[g] as number)) > this.tv.jumpShare) far = true;
      this.lastX[g] = t.x[g] as number;
      this.lastY[g] = t.y[g] as number;
      this.lastShare[g] = t.share[g] as number;
    }
    return far;
  }
  private readonly lastX = new Float64Array(MAX_CELLS);
  private readonly lastY = new Float64Array(MAX_CELLS);
  private readonly lastShare = new Float64Array(MAX_CELLS);

  /** `placeView` for this frame's `ax`, `ay` into `at`, with the largest margin that works up to `margin`. */
  private place(p: Poly, m: number, gx: number, gy: number, margin: number, twins = 0, twinMargin = 0): void {
    for (let k = 4; k >= 0; k--) if (placeView(p, m, this.ax, this.ay, gx, gy, 1, (margin * k) / 4, this.mapW, this.mapH, this.straight, this.want, this.at, twins, twinMargin)) return;
    this.lost++;
    if (placeView(p, 0, this.ax, this.ay, gx, gy, 1, 0, this.mapW, this.mapH, true, this.want, this.at)) return;
    this.at.x = this.want.x;
    this.at.y = this.want.y;
  }

  /** The width one view needs for everyone with `edge` round them (split: the widest). */
  private needWidth(edge: number): number {
    let live = 0;
    for (const a of this.atoms) if (a.live) live++;
    if (live > 1 || this.groups > 1) return this.maxW;
    return Math.min(this.maxW, Math.max((this.plan.bw[0] as number) + 2 * edge, ((this.plan.bh[0] as number) + 2 * edge) * this.aspect));
  }

  private targetWidth(): number {
    return Math.min(this.maxW, Math.max(this.tv.viewMinM, this.needWidth(this.tv.fitEdgeM)));
  }

  // ---- views in motion ----

  /** Views for the target grouping: splits the ones whose members part, opens and shuts views for who comes and goes. True when any did. */
  private fitAtoms(): boolean {
    let changed = false;
    let all = 0;
    for (let i = 0; i < this.n; i++) all |= 1 << (this.slot[i] as number);
    let seen = 0;
    for (const a of this.atoms) {
      if (!a.live) continue;
      const left = a.mask & all;
      if (a.mask !== 0 && left === 0) {
        a.mask = 0;
        a.group = -1;
        changed = true;
      } else if (left !== a.mask) {
        a.mask = left;
        changed = true;
      }
      seen |= a.mask;
    }
    for (let i = 0; i < this.n; i++) {
      const s = this.slot[i] as number;
      if (seen & (1 << s)) continue;
      // new here: their view opens from nothing, on them (from the start of a run: it is just there)
      const a = this.free();
      const g = this.groupOf[s] as number;
      a.live = true;
      a.mask = 1 << s;
      a.sx = this.plan.sx[g] as number;
      a.sy = this.plan.sy[g] as number;
      a.share = LEAST_SHARE;
      a.x = this.plan.x[g] as number;
      a.y = this.plan.y[g] as number;
      a.margin = 0;
      seen |= a.mask;
      changed = true;
    }
    for (let k = 0; k < MAX_CELLS; k++) {
      const a = this.atoms[k] as Atom;
      if (!a.live || a.mask === 0) continue;
      const g = this.firstGroup(a.mask);
      if (this.count === 0) {
        // nothing shown yet: the group's view, whole
        const twin = this.atoms.find((b) => b !== a && b.live && b.mask !== 0 && b.group === g);
        if (twin) {
          twin.mask |= a.mask;
          a.live = false;
          continue;
        }
        a.margin = this.tv.edgeM;
      }
      a.group = g;
      let rest = 0;
      for (let s = 0; s < SLOTS; s++) if (a.mask & (1 << s) && this.groupOf[s] !== g) rest |= 1 << s;
      if (rest === 0) continue;
      this.split(a, rest);
      changed = true;
      k = -1; // the parts may part again
    }
    for (const a of this.atoms) if (a.live && a.mask !== 0) this.middle(a);
    return changed;
  }

  private firstGroup(mask: number): number {
    for (let s = 0; s < SLOTS; s++) if (mask & (1 << s)) return this.groupOf[s] as number;
    return -1;
  }

  /** A free view; one going away makes room when needed (4 survivors never need more than 4). */
  private free(): Atom {
    for (const a of this.atoms) if (!a.live) return a;
    for (const a of this.atoms) if (a.mask === 0) return a;
    return this.atoms[0] as Atom;
  }

  /** The members' mean. */
  private middle(a: Atom): void {
    let n = 0;
    a.gx = a.gy = 0;
    for (let i = 0; i < this.n; i++) {
      if (!(a.mask & (1 << (this.slot[i] as number)))) continue;
      a.gx += this.px[i] as number;
      a.gy += this.py[i] as number;
      n++;
    }
    a.gx /= n;
    a.gy /= n;
  }

  /** `rest` leaves view a: a line appears between the two parts, in the picture as it is. */
  private split(a: Atom, rest: number): void {
    this.middle(a);
    const { gx, gy, sx, sy, share } = a;
    const b = this.free();
    b.live = true;
    b.group = this.firstGroup(rest);
    b.mask = rest;
    a.mask &= ~rest;
    this.middle(a);
    this.middle(b);
    b.x = a.x;
    b.y = a.y;
    // both parts of its shape, cut half way between them
    const pa = this.cutBetween(this.piece.copy(a.poly), a, b, a.x, a.y);
    const whole = a.poly.measure().area;
    const part = whole > 0 ? Math.min(0.98, Math.max(0.02, pa.area / whole)) : 0.5;
    b.poly.copy(a.poly);
    a.poly.copy(this.piece);
    this.cutBetween(b.poly, b, a, a.x, a.y);
    b.share = share * (1 - part);
    a.share = share * part;
    a.sx = sx + TWIN * (a.gx - gx);
    a.sy = sy + TWIN * (a.gy - gy);
    b.sx = sx + TWIN * (b.gx - gx);
    b.sy = sy + TWIN * (b.gy - gy);
    a.margin = b.margin = Math.min(a.margin, this.clearance(a, b));
  }

  /** Cuts `p` between a and b as seen from (x, y), a's side kept: square to the line between their middles, half way between the nearest of each. */
  private cutBetween(p: Poly, a: Atom, b: Atom, x: number, y: number): Poly {
    const dx = a.gx - b.gx;
    const dy = a.gy - b.gy;
    const len = Math.hypot(dx, dy) || 1;
    this.gap(a, b, dx / len, dy / len);
    return p.clip(dx / len, dy / len, (this.gapLo + this.gapHi) / 2 - (dx * x + dy * y) / len, 0).measure();
  }

  private gapLo = 0;
  private gapHi = 0;
  /** Along (nx, ny): the last member of b and the first of a. */
  private gap(a: Atom, b: Atom, nx: number, ny: number): void {
    this.gapLo = -Infinity;
    this.gapHi = Infinity;
    for (let i = 0; i < this.n; i++) {
      const bit = 1 << (this.slot[i] as number);
      const d = nx * (this.px[i] as number) + ny * (this.py[i] as number);
      if (a.mask & bit) this.gapHi = Math.min(this.gapHi, d);
      else if (b.mask & bit) this.gapLo = Math.max(this.gapLo, d);
    }
  }

  /** How far the members of a and b stand from the line between them (at least 0). */
  private clearance(a: Atom, b: Atom): number {
    const dx = a.gx - b.gx;
    const dy = a.gy - b.gy;
    const len = Math.hypot(dx, dy) || 1;
    this.gap(a, b, dx / len, dy / len);
    return Math.max(0, (this.gapHi - this.gapLo) / 2);
  }

  /** Each view's target: its group's cell, or its part of it while several views of one group join. */
  private aim(): void {
    for (const a of this.atoms) {
      if (!a.live) continue;
      if (a.group < 0) {
        a.tsx = a.sx;
        a.tsy = a.sy;
        a.tShare = 0;
        continue;
      }
      const g = a.group;
      const p = this.piece.copy(this.plan.solver.polys[g] as Poly);
      let twins = 0;
      for (const b of this.atoms) {
        if (b === a || !b.live || b.group !== g) continue;
        twins++;
        this.cutBetween(p, a, b, this.plan.x[g] as number, this.plan.y[g] as number);
      }
      a.tsx = this.plan.sx[g] as number;
      a.tsy = this.plan.sy[g] as number;
      if (this.straight && this.plan.n > 2) {
        // on the way the sites stand apart (towards the cells' own middles) and go round each other instead of through
        const s = Math.exp(-this.slideS * this.tv.slideRateHz);
        const out = SITE_SLIDE * s * (1 - s);
        const cx = this.plan.ccx[g] as number;
        const cy = this.plan.ccy[g] as number;
        a.tsx += out * (cx - s * cy);
        a.tsy += out * (cy + s * cx);
      }
      a.tShare = this.plan.share[g] as number;
      if (twins === 0) continue;
      a.tsx += TWIN * (a.gx - (this.plan.mx[g] as number));
      a.tsy += TWIN * (a.gy - (this.plan.my[g] as number));
      a.tShare = Math.max(LEAST_SHARE, p.area / (this.maxW * (this.maxW / this.aspect)));
    }
  }

  private targetX(a: Atom): number {
    return a.group < 0 ? a.x : (this.plan.x[a.group] as number);
  }

  private targetY(a: Atom): number {
    return a.group < 0 ? a.y : (this.plan.y[a.group] as number);
  }

  /** What is shown: targets + what is left of the slide; every survivor held inside their view. */
  private show(keep: number, fresh: boolean, dtS: number): void {
    let n = 0;
    let sum = 0;
    const turn = this.straight ? keep * keep : keep; // the old sites go before the straight ones close up
    for (const a of this.atoms) {
      if (!a.live) continue;
      a.dsx *= turn;
      a.dsy *= turn;
      a.dShare *= keep;
      a.dx *= keep;
      a.dy *= keep;
      a.sx = a.tsx + a.dsx;
      a.sy = a.tsy + a.dsy;
      a.share = Math.max(LEAST_SHARE, a.tShare + a.dShare);
      this.cs[n] = a.sx;
      this.csy[n] = a.sy;
      this.cShare[n++] = a.share;
      sum += a.share;
    }
    for (let i = 0; i < n; i++) this.cShare[i] = (this.cShare[i] as number) / sum;
    this.shown.solve(n, this.cs, this.csy, this.cShare, this.widthM, this.heightM);
    // the cells are numbered as the live views are
    let k = 0;
    for (const a of this.atoms) if (a.live) a.cell = k++;
    k = 0;
    for (const a of this.atoms) {
      if (!a.live) continue;
      a.poly.copy(this.shown.polys[k++] as Poly).measure();
      if (a.group < 0) {
        // nobody is in it: it only stays inside the map
        this.want.x = a.x;
        this.want.y = a.y;
        this.place(a.poly, 0, a.x, a.y, 0);
        a.x = this.at.x;
        a.y = this.at.y;
        continue;
      }
      let goal = this.tv.edgeM;
      let twins = 0;
      for (const b of this.atoms) {
        if (b === a || !b.live || b.group !== a.group) continue;
        twins |= 1 << b.cell;
        goal = Math.min(goal, this.clearance(a, b) * 0.9);
      }
      a.twinS = twins === 0 ? 0 : a.twinS + dtS;
      a.margin = fresh || goal < a.margin ? goal : goal + (a.margin - goal) * keep;
      let m = 0;
      for (let i = 0; i < this.n; i++) {
        if (!(a.mask & (1 << (this.slot[i] as number)))) continue;
        this.ax[m] = this.px[i] as number;
        this.ay[m++] = this.py[i] as number;
      }
      this.want.x = this.targetX(a) + a.dx;
      this.want.y = this.targetY(a) + a.dy;
      this.place(a.poly, m, a.gx, a.gy, a.margin, twins, a.margin - a.twinS * this.tv.slideRateHz * TWIN_LET_GO_M);
      a.x = this.at.x;
      a.y = this.at.y;
      if (this.groups === 1 && this.count === 1) continue;
      a.dx = a.x - this.targetX(a);
      a.dy = a.y - this.targetY(a);
    }
  }

  /** Someone is in no view at all now (trading places by the map's border, a slide can have no room for them). */
  private hides(): boolean {
    for (let i = 0; i < this.n; i++) {
      let seen = false;
      for (const a of this.atoms) if (a.live && a.poly.holds((this.px[i] as number) - a.x, (this.py[i] as number) - a.y)) seen = true;
      if (!seen) return true;
    }
    return false;
  }

  /** The slide ends here: the picture at rest at once. Being seen goes before gliding. */
  private settle(): void {
    this.cuts++;
    for (const a of this.atoms) {
      if (!a.live) continue;
      if (a.group < 0) a.live = false;
      else
        for (const b of this.atoms) {
          if (b === a || !b.live || b.group !== a.group) continue;
          a.mask |= b.mask;
          b.live = false;
        }
      if (a.live) this.middle(a);
    }
    this.slideS = Infinity;
    this.dWidth = 0;
    this.widthM = this.targetWidth();
    this.heightM = this.widthM / this.aspect;
    this.placeAll(this.plan);
    this.aim();
    for (const a of this.atoms) if (a.live) a.dsx = a.dsy = a.dShare = a.dx = a.dy = 0;
    this.show(1, true, 0);
  }
  /** Slides cut short by `settle` so far (tests: rare). */
  cuts = 0;

  /** Views of one group that show the same picture become one; a view that slid shut goes. */
  private finishJoins(): void {
    const { slideEndM, slideRateHz } = this.tv;
    const late = this.slideS * slideRateHz > JOIN_MAX;
    for (const a of this.atoms) {
      if (!a.live) continue;
      if (a.group < 0) {
        if (a.share < 0.01) {
          a.live = false;
          this.merged = true;
        }
        continue;
      }
      for (const b of this.atoms) {
        if (b === a || !b.live || b.group !== a.group) continue;
        const near = Math.hypot(a.x - b.x, a.y - b.y) < slideEndM && Math.hypot(a.sx - b.sx, a.sy - b.sy) < 1;
        if (!near && !late) continue;
        a.mask |= b.mask;
        a.sx = (a.sx * a.share + b.sx * b.share) / (a.share + b.share);
        a.sy = (a.sy * a.share + b.sy * b.share) / (a.share + b.share);
        a.share += b.share;
        a.margin = this.tv.edgeM;
        b.live = false;
        this.middle(a);
        this.merged = true;
      }
    }
    if (!this.merged) return;
    // one shape again: the shown cells without the line
    this.merged = false;
    this.count = 0;
    for (const a of this.atoms) if (a.live) this.count++;
    this.dWidth = this.widthM - this.targetWidth();
    this.placeAll(this.plan);
    this.aim();
    for (const a of this.atoms) {
      if (!a.live) continue;
      a.dsx = a.sx - a.tsx;
      a.dsy = a.sy - a.tsy;
      a.dShare = a.share - a.tShare;
      a.dx = a.x - this.targetX(a);
      a.dy = a.y - this.targetY(a);
    }
    this.show(1, false, 0);
  }
  private merged = false;
  /** Frames in which a view could not hold its survivors (tests). */
  lost = 0;

  /** The live views first. */
  private close(): void {
    let n = 0;
    for (const a of this.atoms) if (a.live) this.views[n++] = a;
    this.count = n;
    for (const a of this.atoms) if (!a.live) this.views[n++] = a;
  }
}
