import { MAX_PLAYERS } from "@topdown/shared";
import type { LayoutView } from "./screenLayout";
import type { SplitMap } from "./splitMap";

/** A picture of a loaded texture. */
export interface MarkPicture {
  key: string;
  frame: string;
  tint: number;
  /** Its size, when it isn't the mark's: × the mark's. */
  scale: number;
}
/** Something the players should find: its place in the world and its small round picture at the edge of a view. */
export interface EdgeMark {
  x: number;
  y: number;
  alpha: number;
  readonly disc: MarkPicture;
  /** A sign on the disc (`frame` "": none). */
  readonly glyph: MarkPicture;
  readonly tip: MarkPicture;
  /** The time left round the disc (0–1; below 0: none). */
  arc: number;
  arcRgb: number;
}

const picture = (): MarkPicture => ({ key: "", frame: "", tint: 0xffffff, scale: 1 });
/** An event, its flag, the loot bag, the objective, its crate, a ping per survivor. */
export const MARK_MAX = 5 + MAX_PLAYERS;

/**
 * Story 16.5 (AC 6): what a TV points at this frame. The game's views (events, loot, objective, pings) say it here instead of
 * drawing their own arrow at the edge of the one camera; `EdgeMarkView` then draws each in every view that doesn't show its
 * place. Phaser-free, nothing allocated per frame.
 */
export class EdgeMarks {
  /** Canvas px per metre, for the sizes of what stands in the world. */
  ppm = 1;
  n = 0;
  readonly list: EdgeMark[] = Array.from({ length: MARK_MAX }, () => ({ x: 0, y: 0, alpha: 1, disc: picture(), glyph: picture(), tip: picture(), arc: -1, arcRgb: 0xffffff }));

  add(x: number, y: number, discKey: string, discFrame: string, tipKey: string, tipFrame: string, tint = 0xffffff): EdgeMark {
    const m = this.list[Math.min(this.n++, MARK_MAX - 1)] as EdgeMark;
    this.n = Math.min(this.n, MARK_MAX);
    m.x = x;
    m.y = y;
    m.alpha = 1;
    m.disc.key = discKey;
    m.disc.frame = discFrame;
    m.disc.scale = 1;
    m.disc.tint = m.tip.tint = tint;
    m.glyph.frame = "";
    m.tip.key = tipKey;
    m.tip.frame = tipFrame;
    m.arc = -1;
    return m;
  }
}

/** Tried on both sides of the way to the target until a free place is found (radians). */
const TURN = Math.PI / 90;
const TURNS = 90;
/** At most 36 marks (or 20 and 12 arrows to survivors), 8 for the boss, and the HUD's plates and buttons. */
const BOXES = 64;

/**
 * Where marks stand at the edges of the TV's views: on the way from the view's middle to the target, all of it inside the view (so
 * never over a dividing line), and beside, not on, what already stands there: the HUD's plates and buttons, the arrows to the
 * survivors, the other marks. A view with no room left goes without.
 */
export class EdgePlacer {
  private readonly box = new Float64Array(BOXES * 4);
  private n = 0;
  /** The screen's own boxes come first and stay for every view. */
  private hud = 0;
  gapPx = 0;

  /** A new frame. */
  begin(gapPx: number): void {
    this.gapPx = gapPx;
    this.n = this.hud = 0;
  }

  /** A plate or a button of the HUD (canvas px); before any view. */
  block(x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    this.keep(x + w / 2, y + h / 2, w / 2, h / 2);
    this.hud = this.n;
  }

  /** What stands at (x, y) in any view (they never overlap, so one list does). */
  keep(x: number, y: number, halfW: number, halfH: number): void {
    if (this.n >= BOXES) return;
    const at = this.n++ * 4;
    this.box[at] = x;
    this.box[at + 1] = y;
    this.box[at + 2] = halfW;
    this.box[at + 3] = halfH;
  }

  /**
   * A mark `halfW` × `halfH` px round its middle, `reach` px from the view's edges, in view `i` for world point (x, y); `tail`: px
   * kept free too, next to it on the target's side. false: that view shows the place, or has no room.
   */
  place(map: SplitMap, i: number, x: number, y: number, reach: number, halfW: number, halfH: number, out: { x: number; y: number; angle: number }, tail = 0): boolean {
    const v = map.layout.views[i] as LayoutView;
    if (v.poly.n < 3 || v.poly.holds(x - v.x, y - v.y) || !map.fits(i, reach, halfW, halfH)) return false;
    const to = Math.atan2(y - v.y - v.poly.cy, x - v.x - v.poly.cx);
    for (let k = 0; k <= 2 * TURNS; k++) {
      const a = to + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * TURN;
      if (!map.edge(i, Math.cos(a), Math.sin(a), reach, halfW, halfH, out)) return false;
      if (!this.free(out.x, out.y, halfW, halfH)) continue;
      out.angle = Math.atan2(y - v.y - (out.y - map.screenH / 2) / map.ppm, x - v.x - (out.x - map.screenW / 2) / map.ppm);
      if (tail > 0) {
        const c = Math.cos(out.angle);
        const s = Math.sin(out.angle);
        const d = Math.min(halfW / Math.max(1e-6, Math.abs(c)), halfH / Math.max(1e-6, Math.abs(s))) + tail / 2;
        if (!this.free(out.x + c * d, out.y + s * d, tail / 2, tail / 2)) continue;
        this.keep(out.x + c * d, out.y + s * d, tail / 2, tail / 2);
      }
      this.keep(out.x, out.y, halfW, halfH);
      return true;
    }
    return false;
  }

  private free(x: number, y: number, halfW: number, halfH: number): boolean {
    const b = this.box;
    for (let i = 0; i < this.n; i++) {
      const at = i * 4;
      if (Math.abs(x - (b[at] as number)) < halfW + (b[at + 2] as number) + this.gapPx && Math.abs(y - (b[at + 1] as number)) < halfH + (b[at + 3] as number) + this.gapPx) return false;
    }
    return true;
  }
}

/**
 * How strongly view `i` shows a mark for world point (x, y): views that still look at (almost) the same place, right after a split
 * or before a join, are one picture and need one mark, so the others come and go as they part (0 to 1 over `fullM`).
 */
export function markShare(map: SplitMap, i: number, x: number, y: number, fullM: number): number {
  const v = map.layout.views[i] as LayoutView;
  let k = 1;
  for (let j = 0; j < map.layout.count; j++) {
    if (j === i) continue;
    const w = map.layout.views[j] as LayoutView;
    if (j < i || w.poly.holds(x - w.x, y - w.y)) k = Math.min(k, Math.hypot(w.x - v.x, w.y - v.y) / fullM);
  }
  return k;
}
