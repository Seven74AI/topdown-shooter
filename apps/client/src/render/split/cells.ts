/**
 * Story 16.4: cuts the screen into 1–4 convex cells, one per view, whose lines stand across the real directions between
 * the views' survivors and whose areas are given (a power diagram with chosen areas). Phaser-free. Screen coordinates:
 * metres from the screen's centre. No allocation after construction.
 */

/** Edge labels: ≥ 0 = a cut shared with that cell, below 0 = a side of the screen. */
export const SIDE = -1;
export const MAX_CELLS = 4;
const MAX_V = 16;

/** An edge this short (m) has no direction worth asking for. */
const SPECK = 1e-6;

/** A convex polygon, clockwise on screen (y down); edge k runs from vertex k to the next. */
export class Poly {
  n = 0;
  readonly x = new Float64Array(MAX_V);
  readonly y = new Float64Array(MAX_V);
  readonly e = new Int8Array(MAX_V);
  // measured by `measure`
  area = 0;
  cx = 0;
  cy = 0;
  minX = 0;
  minY = 0;
  maxX = 0;
  maxY = 0;

  rect(x0: number, y0: number, x1: number, y1: number): this {
    this.n = 4;
    this.x[0] = this.x[3] = x0;
    this.x[1] = this.x[2] = x1;
    this.y[0] = this.y[1] = y0;
    this.y[2] = this.y[3] = y1;
    this.e.fill(SIDE, 0, 4);
    return this;
  }

  copy(p: Poly): this {
    this.n = p.n;
    this.x.set(p.x);
    this.y.set(p.y);
    this.e.set(p.e);
    return this;
  }

  /** Keeps the part where nx·x + ny·y ≥ o; the new edge gets `label`. */
  clip(nx: number, ny: number, o: number, label: number): this {
    const n = this.n;
    if (n === 0) return this;
    let out = 0;
    let dPrev = nx * (this.x[n - 1] as number) + ny * (this.y[n - 1] as number) - o;
    for (let i = 0; i < n; i++) {
      const j = i === 0 ? n - 1 : i - 1;
      const xi = this.x[i] as number;
      const yi = this.y[i] as number;
      const d = nx * xi + ny * yi - o;
      if (d >= 0 !== dPrev >= 0) {
        const t = dPrev / (dPrev - d);
        const xj = this.x[j] as number;
        const yj = this.y[j] as number;
        tx[out] = xj + (xi - xj) * t;
        ty[out] = yj + (yi - yj) * t;
        // entering: the rest of edge j; leaving: the cut starts here
        te[out++] = d >= 0 ? (this.e[j] as number) : label;
      }
      if (d >= 0) {
        tx[out] = xi;
        ty[out] = yi;
        te[out++] = this.e[i] as number;
      }
      dPrev = d;
    }
    if (out > MAX_V) out = MAX_V;
    this.n = out < 3 ? 0 : out;
    for (let i = 0; i < this.n; i++) {
      this.x[i] = tx[i] as number;
      this.y[i] = ty[i] as number;
      this.e[i] = te[i] as number;
    }
    return this;
  }

  /** The point lies in it (a hair outside counts). */
  holds(x: number, y: number): boolean {
    for (let k = 0; k < this.n; k++) {
      const j = k + 1 === this.n ? 0 : k + 1;
      const ex = (this.x[j] as number) - (this.x[k] as number);
      const ey = (this.y[j] as number) - (this.y[k] as number);
      const len = Math.hypot(ex, ey);
      if (len > SPECK && ex * (y - (this.y[k] as number)) - ey * (x - (this.x[k] as number)) < -1e-3 * len) return false;
    }
    return this.n > 2;
  }

  /** Area, centre of mass and bounding box. */
  measure(): this {
    let a = 0;
    let mx = 0;
    let my = 0;
    this.minX = this.minY = Infinity;
    this.maxX = this.maxY = -Infinity;
    for (let i = 0; i < this.n; i++) {
      const k = i + 1 === this.n ? 0 : i + 1;
      const x0 = this.x[i] as number;
      const y0 = this.y[i] as number;
      const c = x0 * (this.y[k] as number) - (this.x[k] as number) * y0;
      a += c;
      mx += (x0 + (this.x[k] as number)) * c;
      my += (y0 + (this.y[k] as number)) * c;
      if (x0 < this.minX) this.minX = x0;
      if (x0 > this.maxX) this.maxX = x0;
      if (y0 < this.minY) this.minY = y0;
      if (y0 > this.maxY) this.maxY = y0;
    }
    this.area = a / 2;
    if (this.n === 0 || Math.abs(a) < 1e-9) {
      this.cx = this.n > 0 ? (this.minX + this.maxX) / 2 : 0;
      this.cy = this.n > 0 ? (this.minY + this.maxY) / 2 : 0;
    } else {
      this.cx = mx / (3 * a);
      this.cy = my / (3 * a);
    }
    return this;
  }
}
const tx = new Float64Array(MAX_V * 2);
const ty = new Float64Array(MAX_V * 2);
const te = new Int8Array(MAX_V * 2);

const NEWTON_MAX = 40;
/** Areas are met to this share of the screen. */
const AREA_TOL = 1e-7;

/**
 * Cell i = the points where `b[i] − 2 p·s[i]` is the smallest. `solve` finds the b that give the wanted areas: they exist
 * for any distinct sites, are unique, and move smoothly with the sites and the areas (so the lines do too).
 */
export class CellSolver {
  readonly polys: readonly Poly[] = Array.from({ length: MAX_CELLS }, () => new Poly());
  private readonly b = new Float64Array(MAX_CELLS);
  private readonly try_ = new Float64Array(MAX_CELLS);
  private readonly m = new Float64Array(MAX_CELLS * (MAX_CELLS + 1));
  private readonly sx = new Float64Array(MAX_CELLS);
  private readonly sy = new Float64Array(MAX_CELLS);

  /** The share of the plain "nearest site" cells (sites = places on the screen) into `share`. */
  nearestShares(n: number, sx: Float64Array, sy: Float64Array, w: number, h: number, share: Float64Array): void {
    for (let i = 0; i < n; i++) {
      this.sx[i] = sx[i] as number;
      this.sy[i] = sy[i] as number;
      this.b[i] = (sx[i] as number) ** 2 + (sy[i] as number) ** 2;
    }
    this.cut(this.b, n, share, w, h);
    for (let i = 0; i < n; i++) share[i] = (this.polys[i] as Poly).area / (w * h);
  }

  /** `share` sums to 1. Fills `polys[0..n)` (measured). False when it could not (equal sites): the cells still tile the screen. */
  solve(n: number, sx: Float64Array, sy: Float64Array, share: Float64Array, w: number, h: number): boolean {
    if (n <= 1) {
      if (n === 1) (this.polys[0] as Poly).rect(-w / 2, -h / 2, w / 2, h / 2).measure();
      return true;
    }
    // Sites round their mean; two on the very same spot get a hair between them.
    let mx = 0;
    let my = 0;
    for (let i = 0; i < n; i++) {
      mx += (sx[i] as number) / n;
      my += (sy[i] as number) / n;
    }
    let reach = 1e-9;
    for (let i = 0; i < n; i++) {
      this.sx[i] = (sx[i] as number) - mx;
      this.sy[i] = (sy[i] as number) - my;
      for (let j = 0; j < i; j++) {
        if (Math.abs((this.sx[i] as number) - (this.sx[j] as number)) + Math.abs((this.sy[i] as number) - (this.sy[j] as number)) < 1e-6) this.sx[i] = (this.sx[i] as number) + 1e-3 * (i + 1);
      }
      reach = Math.max(reach, Math.abs(this.sx[i] as number) / (w / 2), Math.abs(this.sy[i] as number) / (h / 2));
    }
    // Start: the plain "nearest site" cells with every site inside the screen, so none is empty.
    const k = 0.9 / reach;
    for (let i = 0; i < n; i++) this.b[i] = k * ((this.sx[i] as number) ** 2 + (this.sy[i] as number) ** 2);
    const total = w * h;
    let err = this.cut(this.b, n, share, w, h);
    let least = Infinity;
    for (let i = 0; i < n; i++) least = Math.min(least, (this.polys[i] as Poly).area, (share[i] as number) * total);
    least /= 2;
    for (let it = 0; it < NEWTON_MAX && err > AREA_TOL * total; it++) {
      if (!this.newton(n, share, total)) return false;
      const last = err;
      let t = 1;
      for (;;) {
        for (let i = 0; i < n; i++) this.try_[i] = (this.b[i] as number) + t * (this.m[i * (n + 1) + n] as number);
        err = this.cut(this.try_, n, share, w, h);
        let min = Infinity;
        for (let i = 0; i < n; i++) min = Math.min(min, (this.polys[i] as Poly).area);
        if (min >= least && err <= (1 - t / 2) * last) break;
        t /= 2;
        if (t < 1e-6) {
          this.cut(this.b, n, share, w, h);
          return false;
        }
      }
      this.b.set(this.try_);
    }
    return err <= AREA_TOL * total;
  }

  /** The cells for `b`; returns the largest area error (m²). */
  private cut(b: Float64Array, n: number, share: Float64Array, w: number, h: number): number {
    let err = 0;
    for (let i = 0; i < n; i++) {
      const p = (this.polys[i] as Poly).rect(-w / 2, -h / 2, w / 2, h / 2);
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        // b_i − 2p·s_i ≤ b_j − 2p·s_j  ⇔  p·2(s_i − s_j) ≥ b_i − b_j
        const nx = 2 * ((this.sx[i] as number) - (this.sx[j] as number));
        const ny = 2 * ((this.sy[i] as number) - (this.sy[j] as number));
        const len = Math.hypot(nx, ny) || 1;
        p.clip(nx / len, ny / len, ((b[i] as number) - (b[j] as number)) / len, j);
      }
      p.measure();
      err = Math.max(err, Math.abs(p.area - (share[i] as number) * w * h));
    }
    return err;
  }

  /** One Newton step into the last column of `m` (b of cell 0 stays: only differences count). */
  private newton(n: number, share: Float64Array, total: number): boolean {
    const m = this.m;
    const c = n + 1;
    m.fill(0);
    for (let i = 0; i < n; i++) {
      const p = this.polys[i] as Poly;
      for (let k = 0; k < p.n; k++) {
        const j = p.e[k] as number;
        if (j < 0) continue;
        const k1 = k + 1 === p.n ? 0 : k + 1;
        const len = Math.hypot((p.x[k1] as number) - (p.x[k] as number), (p.y[k1] as number) - (p.y[k] as number));
        const d = 2 * Math.hypot((this.sx[i] as number) - (this.sx[j] as number), (this.sy[i] as number) - (this.sy[j] as number));
        m[i * c + j] = (m[i * c + j] as number) + len / d;
        m[i * c + i] = (m[i * c + i] as number) - len / d;
      }
      m[i * c + n] = (share[i] as number) * total - p.area;
    }
    m.fill(0, 0, c);
    m[0] = 1;
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) if (Math.abs(m[r * c + col] as number) > Math.abs(m[piv * c + col] as number)) piv = r;
      const pv = m[piv * c + col] as number;
      if (Math.abs(pv) < 1e-12) return false;
      for (let q = 0; q < c; q++) {
        const v = m[piv * c + q] as number;
        m[piv * c + q] = m[col * c + q] as number;
        m[col * c + q] = v / pv;
      }
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = m[r * c + col] as number;
        if (f === 0) continue;
        for (let q = col; q < c; q++) m[r * c + q] = (m[r * c + q] as number) - f * (m[col * c + q] as number);
      }
    }
    return true;
  }
}

/** Where a view may stand: the place of its screen centre in the world (m). `out` of `placeView`. */
export interface Place {
  x: number;
  y: number;
}
const room = new Poly();
/** A line this square to the map (cosine) lies along it: 0.5 mm off over a whole screen. */
const SQUARE = 1 - 1e-10;

/**
 * The place for a view with the shape `p` nearest to the wanted one such that the shape shows nothing outside the map
 * and every member (`mx`, `my`; `n` of them, spread `spread` × wider round their centre `gx`, `gy`) is `margin` inside it.
 * The map's own border is no margin: there the view can't go further. `straight`: cuts that are square to the map
 * count as sides. `twins` (bit = cell): cuts shared with those, and the shape's own box, keep `twinMargin` instead. False = impossible (`out` untouched).
 */
export function placeView(
  p: Poly,
  n: number,
  mx: Float64Array,
  my: Float64Array,
  gx: number,
  gy: number,
  spread: number,
  margin: number,
  mapW: number,
  mapH: number,
  straight: boolean,
  want: Place,
  out: Place,
  twins = 0,
  twinMargin = 0,
): boolean {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = gx + ((mx[i] as number) - gx) * spread;
    const y = gy + ((my[i] as number) - gy) * spread;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const side = twins === 0 ? margin : twinMargin;
  let loX = -p.minX;
  let hiX = mapW - p.maxX;
  let loY = -p.minY;
  let hiY = mapH - p.maxY;
  if (loX > hiX) loX = hiX = (loX + hiX) / 2; // a map smaller than the view: centred
  else {
    hiX = Math.min(hiX, Math.max(x0 - side, 0) - p.minX);
    loX = Math.max(loX, Math.min(x1 + side, mapW) - p.maxX);
  }
  if (loY > hiY) loY = hiY = (loY + hiY) / 2;
  else {
    hiY = Math.min(hiY, Math.max(y0 - side, 0) - p.minY);
    loY = Math.max(loY, Math.min(y1 + side, mapH) - p.maxY);
  }
  const EPS = 1e-9;
  if (loX > hiX + EPS || loY > hiY + EPS) return false;
  // a hair of room, so a view held between two borders is still a (thin) box
  room.rect(loX - 1e-7, loY - 1e-7, Math.max(hiX, loX) + 1e-7, Math.max(hiY, loY) + 1e-7);
  for (let k = 0; k < p.n; k++) {
    if ((p.e[k] as number) < 0) continue;
    const k1 = k + 1 === p.n ? 0 : k + 1;
    const ex = (p.x[k1] as number) - (p.x[k] as number);
    const ey = (p.y[k1] as number) - (p.y[k] as number);
    const len = Math.hypot(ex, ey);
    if (len < SPECK) continue;
    // clockwise with y down: the inside is to the right of the edge's direction
    const nx = -ey / len;
    const ny = ex / len;
    if (straight && (Math.abs(nx) > SQUARE || Math.abs(ny) > SQUARE)) continue;
    let least = Infinity;
    for (let i = 0; i < n; i++) least = Math.min(least, nx * (gx + ((mx[i] as number) - gx) * spread) + ny * (gy + ((my[i] as number) - gy) * spread));
    // nx·(s − c) ≥ o + margin for every member
    const o = nx * (p.x[k] as number) + ny * (p.y[k] as number);
    room.clip(-nx, -ny, -(least - o - (twins & (1 << (p.e[k] as number)) ? twinMargin : margin)), 0);
    if (room.n === 0) return false;
  }
  nearest(room, want.x, want.y, out);
  return true;
}

/** The point of the convex polygon `p` nearest to (x, y). */
function nearest(p: Poly, x: number, y: number, out: Place): void {
  let best = Infinity;
  let bx = x;
  let by = y;
  let inside = true;
  for (let k = 0; k < p.n; k++) {
    const k1 = k + 1 === p.n ? 0 : k + 1;
    const ax = p.x[k] as number;
    const ay = p.y[k] as number;
    const ex = (p.x[k1] as number) - ax;
    const ey = (p.y[k1] as number) - ay;
    const l2 = ex * ex + ey * ey;
    if (ex * (y - ay) - ey * (x - ax) < 0 && l2 > 1e-18) inside = false;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
    const qx = ax + ex * t;
    const qy = ay + ey * t;
    const d = (qx - x) ** 2 + (qy - y) ** 2;
    if (d < best) {
      best = d;
      bx = qx;
      by = qy;
    }
  }
  out.x = inside ? x : bx;
  out.y = inside ? y : by;
}
