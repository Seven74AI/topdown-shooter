import { clamp01 } from "./animSample";

/**
 * Story 15.8: the line between the two Chained as it is drawn: the picked page's (`docs/art/new-zombies/src/z/rope-kit.ts › cordPoints,
 * drag`), without allocation. Pure. One record of points (metres) with their height over the street: height moves a point's shadow
 * away from it, and that is how "tight, in the air" reads from above.
 */
export const LINE_LINKS = 60;
const N = LINE_LINKS;

export interface LinePoints {
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Height over the street (m). */
  readonly h: Float32Array;
}
export const newLinePoints = (): LinePoints => ({ x: new Float32Array(N + 1), y: new Float32Array(N + 1), h: new Float32Array(N + 1) });

/** The page's numbers (m). `HOLD_H`: a hand's height. */
const FEEL = Object.freeze({
  /** The share of spare line below which it starts to lift. */
  liftSlack: 0.06,
  mostSlack: 0.9,
  /** A tight line hangs through this much (m); half lifted, more. */
  sagM: 0.1,
  sagLooseM: 0.35,
});

// The curve's shape at each point: the same for every line, so it is worked out once.
const ALONG = new Float64Array(N + 1);
const BELLY = new Float64Array(N + 1);
const LOPSIDE = new Float64Array(N + 1);
for (let i = 0; i <= N; i++) {
  const u = i / N;
  const e = Math.sin(Math.PI * u);
  BELLY[i] = e;
  ALONG[i] = 0.6 * ((1 - Math.cos(Math.PI * u)) / 2 - u);
  LOPSIDE[i] = e * e * (0.13 * Math.sin(u * Math.PI * 2 + 0.5) - 0.1);
}

/** Length of the curve whose belly is `a` deep, over the distance `d`. */
function lengthOf(a: number, d: number): number {
  const q = Math.min(a, 0.9);
  let s = 0;
  let px = 0;
  let py = 0;
  for (let i = 1; i <= N; i++) {
    const x = d * (i / N) + d * (ALONG[i] as number) + q * (LOPSIDE[i] as number);
    const y = a * (BELLY[i] as number);
    s += Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
    px = x;
    py = y;
  }
  return s;
}

/**
 * The line from a hand (x0, y0, height h0) to the other (x1, y1, h1) into `out`. `spareM`: how much longer it is than the way
 * between them; the spare part lies on the street in one belly to the side `belly` (−1 to 1: left or right of the way there;
 * the bodies walk ahead of it). With none it is straight, in the air.
 */
export function hangLine(out: LinePoints, x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, spareM: number, belly: number): void {
  const d = Math.max(1e-3, Math.hypot(x1 - x0, y1 - y0));
  const slack = Math.min(FEEL.mostSlack, Math.max(0, spareM) / (d + Math.max(0, spareM)));
  const L = d / (1 - slack);
  const ax = (x1 - x0) / d;
  const ay = (y1 - y0) / d;
  let lo = 0;
  let hi = L;
  if (slack > 0)
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      if (lengthOf(m, d) < L) lo = m;
      else hi = m;
    }
  // it hangs: how far (m along the line) from a hand to where it touches the street
  const land = Math.min(L / 2, 0.3 + 1.6 * Math.exp(-slack * 14));
  const tight = clamp01(1 - slack / FEEL.liftSlack);
  const sag = (FEEL.sagM + FEEL.sagLooseM * (1 - tight)) * 4;
  const q = Math.min(lo, 0.9);
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    // (`tight`: the page's curve bunches a tight line's points toward its ends; straight, they lie even)
    const l = d * u + (d * (ALONG[i] as number) + q * (LOPSIDE[i] as number)) * (1 - tight);
    const o = lo * (BELLY[i] as number) * belly;
    out.x[i] = x0 + ax * l - ay * o;
    out.y[i] = y0 + ay * l + ax * o;
    const f0 = Math.max(0, 1 - (u * L) / land);
    const f1 = Math.max(0, 1 - ((1 - u) * L) / land);
    const lies = Math.max(h0 * f0 * f0, h1 * f1 * f1);
    const hangs = h0 + (h1 - h0) * u - sag * u * (1 - u);
    out.h[i] = Math.max(0, lies + (hangs - lies) * tight);
  }
}

/** Who was swept bends it: `m` metres along (dx, dy) at `at` (0 to 1 of the way), less and less to both ends. */
export function bendLine(p: LinePoints, at: number, dx: number, dy: number, m: number): void {
  // (caught right at a hand: beside it, or the line would leave the hand)
  const u = Math.min(0.9, Math.max(0.1, at));
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    // the hands hold on: nothing at either end
    const far = t < u ? (u - t) / u : (t - u) / (1 - u);
    const w = Math.min(1, Math.max(0, 1.1 - Math.sqrt(far * far + 0.01))) * Math.min(1, (1 - far) * 8);
    p.x[i] = (p.x[i] as number) + dx * m * w;
    p.y[i] = (p.y[i] as number) + dy * m * w;
  }
}

/** How far the line is held back `t` s after it caught somebody (m, against the way it moves): it gives, snaps free and trembles. */
export const BEND = Object.freeze({ holdS: 0.18, m: 0.2, hz: 24, decay: 5, endS: 1 });
export function bendAt(t: number): number {
  if (t < 0 || t >= BEND.endS) return 0;
  if (t < BEND.holdS) return BEND.m * (t / BEND.holdS);
  const s = t - BEND.holdS;
  return BEND.m * Math.cos(s * BEND.hz) * Math.exp(-s * BEND.decay);
}

/** The links of a line that drags on the street behind what holds its first end. */
export class DraggedLine {
  private readonly x = new Float64Array(N + 1);
  private readonly y = new Float64Array(N + 1);
  private link = 0;

  /** It tore off its far end: what is left of `p` (its first `keep` of the way, from end 0 or, `flip`, from the other). */
  tear(p: LinePoints, keep: number, flip: boolean): void {
    const at = (i: number): number => (flip ? N - i : i);
    let total = 0;
    for (let i = 1; i <= N; i++) total += Math.hypot((p.x[at(i)] as number) - (p.x[at(i - 1)] as number), (p.y[at(i)] as number) - (p.y[at(i - 1)] as number));
    this.link = (total * keep) / N;
    this.x[0] = p.x[at(0)] as number;
    this.y[0] = p.y[at(0)] as number;
    let n = 1;
    let acc = 0;
    for (let i = 1; i <= N && n <= N; i++) {
      const ax = p.x[at(i - 1)] as number;
      const ay = p.y[at(i - 1)] as number;
      const bx = p.x[at(i)] as number;
      const by = p.y[at(i)] as number;
      const l = Math.hypot(bx - ax, by - ay);
      while (n <= N && l > 0 && acc + l >= n * this.link - 1e-9) {
        const f = (n * this.link - acc) / l;
        this.x[n] = ax + (bx - ax) * f;
        this.y[n] = ay + (by - ay) * f;
        n++;
      }
      acc += l;
    }
    for (; n <= N; n++) {
      this.x[n] = this.x[n - 1] as number;
      this.y[n] = this.y[n - 1] as number;
    }
  }

  /** It lies straight out behind (x, y), `m` metres of it, toward (dx, dy) (who joins late never saw it tear). */
  lay(x: number, y: number, dx: number, dy: number, m: number): void {
    this.link = m / N;
    for (let i = 0; i <= N; i++) {
      this.x[i] = x + dx * this.link * i;
      this.y[i] = y + dy * this.link * i;
    }
  }

  /** Its first end is at (x, y) now, `h` over the street: the rest follows, into `out`. */
  follow(x: number, y: number, h: number, out: LinePoints): void {
    const X = this.x;
    const Y = this.y;
    X[0] = x;
    Y[0] = y;
    for (let i = 1; i <= N; i++) {
      const dx = (X[i] as number) - (X[i - 1] as number);
      const dy = (Y[i] as number) - (Y[i - 1] as number);
      const l = Math.sqrt(dx * dx + dy * dy);
      if (l <= this.link) continue;
      X[i] = (X[i - 1] as number) + (dx * this.link) / l;
      Y[i] = (Y[i - 1] as number) + (dy * this.link) / l;
    }
    // the links cut corners: smooth for the eye
    for (let i = 0; i <= N; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(N, i + 1);
      const q = Math.max(0, 1 - (i * this.link) / 0.45);
      out.x[i] = i === 0 ? x : ((X[a] as number) + 2 * (X[i] as number) + (X[b] as number)) / 4;
      out.y[i] = i === 0 ? y : ((Y[a] as number) + 2 * (Y[i] as number) + (Y[b] as number)) / 4;
      out.h[i] = h * q * q;
    }
  }
}
