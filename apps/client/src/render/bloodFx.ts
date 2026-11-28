/**
 * Story 9.16 (AC 4, 5, B5): the blood's bookkeeping and geometry, pure (no Phaser, no allocation after construction),
 * kept apart from the view so Story 9.5 (gore: a bigger decal cap, dismemberment on `zombie.killed`) can reuse it.
 *
 * Kill direction without a wire change (correct-course CC-B1, builder decision B1): `zombie.hit` carries the hit's
 * direction; a damage kill is emitted right after its hit in the same tick (`combat/damage.ts`), and the server's
 * interest filter keeps a killing hit global (`eventInterest.ts`: only NON-killing blast / turret hits are local), so
 * the client always gets the kill's hit. `KillDirs` keeps the last hit direction per zombie slot, stamped with the
 * frame it arrived in: a kill in the same frame uses it. A Chainsaw kill sends no `zombie.hit` (quiet) and its
 * `melee.swung` comes after the kills of that tick: `SawSwings` holds the frame's swings and a pending kill takes the
 * swing that reaches it. Anything else (traps, fire, Bloater swell, decay, cheats) takes a seeded turn.
 */

/** Per zombie slot: the last hit's unit direction and the frame it came in (−1 = none). */
export class KillDirs {
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  readonly frame: Int32Array;

  constructor(capacity: number) {
    this.dx = new Float32Array(capacity);
    this.dy = new Float32Array(capacity);
    this.frame = new Int32Array(capacity).fill(-1);
  }

  /** A hit on slot `id` going (dx, dy), in frame `frame`. Ignores a bad id or a zero direction. */
  hit(id: number, dx: number, dy: number, frame: number): void {
    if (id < 0 || id >= this.frame.length) return;
    const l = Math.hypot(dx, dy);
    if (!(l > 1e-6)) return;
    this.dx[id] = dx / l;
    this.dy[id] = dy / l;
    this.frame[id] = frame;
  }

  /** The kill direction of slot `id` in frame `frame` into `out` (true), or false when no hit came this frame. */
  dirOf(id: number, frame: number, out: { x: number; y: number }): boolean {
    if (id < 0 || id >= this.frame.length || this.frame[id] !== frame) return false;
    out.x = this.dx[id] as number;
    out.y = this.dy[id] as number;
    return true;
  }

  /** A new zombie in slot `id` (or the kill used it): forget the old hit. */
  reset(id: number): void {
    if (id >= 0 && id < this.frame.length) this.frame[id] = -1;
  }

  clear(): void {
    this.frame.fill(-1);
  }
}

/** The Chainsaw swings of the current frame (a few at most: 4 players × 1 tick of swings). */
export class SawSwings {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  readonly reach: Float32Array;
  readonly cosHalf: Float32Array;
  n = 0;

  constructor(readonly cap = 16) {
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.dx = new Float32Array(cap);
    this.dy = new Float32Array(cap);
    this.reach = new Float32Array(cap);
    this.cosHalf = new Float32Array(cap);
  }

  add(x: number, y: number, dx: number, dy: number, rangeM: number, arcDeg: number, slackM: number): void {
    if (this.n >= this.cap) return;
    const k = this.n++;
    const l = Math.hypot(dx, dy) || 1;
    this.x[k] = x;
    this.y[k] = y;
    this.dx[k] = dx / l;
    this.dy[k] = dy / l;
    this.reach[k] = rangeM + slackM;
    // the zombie's centre may sit a radius outside the sector's edge: a little wider than the sim's arc
    this.cosHalf[k] = Math.cos(Math.min(Math.PI, ((arcDeg / 2) * Math.PI) / 180 + 0.35));
  }

  /** The direction of the swing that reaches (x, y) into `out` (true), else false. */
  match(x: number, y: number, out: { x: number; y: number }): boolean {
    for (let k = 0; k < this.n; k++) {
      const vx = x - (this.x[k] as number);
      const vy = y - (this.y[k] as number);
      const d = Math.hypot(vx, vy);
      if (d > (this.reach[k] as number)) continue;
      if (d > 1e-6 && (vx * (this.dx[k] as number) + vy * (this.dy[k] as number)) / d < (this.cosHalf[k] as number)) continue;
      out.x = this.dx[k] as number;
      out.y = this.dy[k] as number;
      return true;
    }
    return false;
  }

  clear(): void {
    this.n = 0;
  }
}

/** Kills waiting for the end of the frame (no hit with them): resolved by a saw swing or a seeded turn. */
export class PendingKills {
  readonly id: Int32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly r: Float32Array;
  readonly saw: Uint8Array;
  n = 0;

  constructor(readonly cap = 64) {
    this.id = new Int32Array(cap);
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.r = new Float32Array(cap);
    this.saw = new Uint8Array(cap);
  }

  /** False when full (the caller draws it at once with a seeded turn). */
  add(id: number, x: number, y: number, radiusM: number, saw: boolean): boolean {
    if (this.n >= this.cap) return false;
    const k = this.n++;
    this.id[k] = id;
    this.x[k] = x;
    this.y[k] = y;
    this.r[k] = radiusM;
    this.saw[k] = saw ? 1 : 0;
    return true;
  }

  clear(): void {
    this.n = 0;
  }
}

/**
 * The seeded turn of a kill with no direction (BL-A: every pool turned its own way): a unit vector from the slot and
 * a running count (deterministic, no `Math.random`).
 */
export function seededTurn(id: number, count: number, out: { x: number; y: number }): { x: number; y: number } {
  let h = (Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(count + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  const a = (h / 4294967296) * Math.PI * 2;
  out.x = Math.cos(a);
  out.y = Math.sin(a);
  return out;
}

/** BL-G's pool numbers (AC 5): a Walker (radius 0.35 m) makes the 1.2 m picture's pool. */
export const POOL = Object.freeze({
  /** The pool picture's size (m) for a Walker (BL-G `SIZE`). */
  sizeM: 1.2,
  /** The radius the picture is made for (× radius / 0.35). */
  refRadiusM: 0.35,
  /** Along the shot × 1.15, across × 0.88: 1.3× longer along the shot. */
  along: 1.15,
  across: 0.88,
  /** The pool's centre sits this far past the body's centre, downrange. */
  pastM: 0.12,
  /** Spreads from 0.3 → 1 over 300 ms. */
  grow0: 0.3,
  growMs: 300,
});

/** The pool of a kill: centre, size along / across the shot (m), for a zombie of `radiusM` dying along (dx, dy). */
export function poolGeometry(x: number, y: number, dx: number, dy: number, radiusM: number, out: { x: number; y: number; along: number; across: number }): typeof out {
  const k = radiusM / POOL.refRadiusM;
  out.x = x + dx * POOL.pastM;
  out.y = y + dy * POOL.pastM;
  out.along = POOL.sizeM * POOL.along * k;
  out.across = POOL.sizeM * POOL.across * k;
  return out;
}
