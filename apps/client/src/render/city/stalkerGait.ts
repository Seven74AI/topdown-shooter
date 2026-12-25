/**
 * How the Stalker's legs run (designer 2026-12-25: 35 D, "plz redo from scratch the legs looks really off"; the picked take of
 * `docs/art/epic-15-choices-2/src/gait.ts`). A leg is a thigh, a shin and a foot in space (metres; x = its right, y = ahead,
 * z = up), seen from straight above. A foot that is down stays where it is on the ground: seen from the body it goes back at his
 * real speed. In the air the ankle follows a sprinter's path: heel up behind, through under the hips, knee ahead, foot reaching.
 */
/** Its speed (m/s: the balance's; a test holds the two together) and loops (two steps) a second. */
export const RUN_MPS = 5;
export const RUN_HZ = 2.6;
/** The windup its blow is drawn for (s: the balance's; a test holds the two together). */
export const BLOW_S = 0.6;
/** After the hit the hands stay closed this long (s), then let go until it runs again. */
export const HELD_S = 0.12;
export const LET_GO_S = 0.3;
const SPEED = RUN_MPS;
const THIGH = 0.42, SHIN = 0.4;
/** Ankle to the ball of the foot (m), and the ball's height. */
const FOOT = 0.13;
const BALL_H = 0.02;
export type V3 = [number, number, number];
/** One time a foot is down: from `t0` to `t1` s, its ball `y0` m ahead of the hips as it lands. */
interface Plant { t0: number; t1: number; y0: number }
interface Take {
  /** Loops (two steps) a second, how long a foot is down (loops), where it lands ahead of the hips (m), the hips' height. */
  hz: number; down: number; ahead: number; hipH: number;
  /** Beside the middle (m): a foot that is down, the heel kicked up behind; how far the knee turns out ahead and behind; toes out (rad). */
  track: number; kick: number; out: number; outBack: number; toes: number;
  /** How far behind the hips and how high the heel comes up; how high the ankle passes (m). */
  heelY: number; heelH: number; pass: number;
}
export interface LegPose { hip: V3; knee: V3; ankle: V3; /** foot: down from level, toes ahead (rad); over 90 degrees the sole is up */ pitch: number; /** how far ahead the thigh is, -1 to 1 */ fwd: number; toes: number; down: boolean }
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (t: number): number => Math.min(1, Math.max(0, t));
const ease = (t: number): number => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** A foot that is down: flat, then it rolls over its ball. */
function planted(p: Plant, t: number): { y: number; z: number; pitch: number } {
  const u = clamp((t - p.t0) / (p.t1 - p.t0));
  const pitch = 0.12 * (1 - clamp(u * 5)) + 1.15 * ease((u - 0.35) / 0.65);
  return { y: p.y0 - SPEED * (t - p.t0) - Math.cos(pitch) * FOOT, z: BALL_H + 0.05 + Math.sin(pitch) * FOOT, pitch };
}
/** A smooth curve through keys [at, value], leaving and arriving at speeds `v0`, `v1` (value a unit). */
function through(k: readonly (readonly [number, number])[], u: number, v0?: number, v1?: number): number {
  let i = 0; while (i < k.length - 2 && u > k[i + 1]![0]) i++;
  const a = k[i]!, b = k[i + 1]!, p = k[i - 1], n = k[i + 2];
  const h = b[0] - a[0], s = clamp((u - a[0]) / h), own = (b[1] - a[1]) / h;
  const m0 = p ? (b[1] - p[1]) / (b[0] - p[0]) : (v0 ?? own), m1 = n ? (n[1] - a[1]) / (n[0] - a[0]) : (v1 ?? own);
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * a[1] + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * b[1] + (s3 - s2) * h * m1;
}
/** The picked take D: more upright. */
const T: Take = { hz: RUN_HZ, down: 0.28, ahead: 0.27, hipH: 0.74, track: 0.08, kick: 0.1, out: 0.16, outBack: 0.05, toes: 0.08, heelY: 0.2, heelH: 0.5, pass: 0.34 };
/** Leg `m` (+1: its right) at `t` s, from the times its foot is down. `hipY`: the hips on the drawing. */
function legAt(m: number, plants: readonly Plant[], t: number, hipY: number): LegPose {
  let i = 0; while (i < plants.length - 1 && plants[i + 1]!.t0 <= t) i++;
  const p = plants[i]!, next = plants[i + 1], down = t <= p.t1 || !next;
  let y: number, z: number, x: number, pitch: number;
  if (down) { ({ y, z, pitch } = planted(p, t)); x = T.track; }
  else {
    const D = next.t0 - p.t1, u = (t - p.t1) / D, o = planted(p, p.t1), n = planted(next, next.t0);
    y = through([[0, o.y], [0.26, -T.heelY], [0.54, -0.08], [0.82, n.y - 0.03], [1, n.y]], u, -SPEED * D * 0.7, -SPEED * D * 0.35);
    z = through([[0, o.z], [0.26, T.heelH], [0.54, T.pass], [0.82, 0.22], [1, n.z]], u);
    pitch = through([[0, o.pitch], [0.27, 2.12], [0.54, 1.45], [0.82, 0.25], [1, n.pitch]], u);
    const air = Math.sin(Math.PI * clamp(u / 0.62)); x = mix(T.track, T.kick, air * air);
  }
  // hips turn a little with the leg that goes ahead
  const hip: V3 = [m * 0.075, hipY + 0.035 * clamp(y / 0.4 + 0.2) - 0.02 * clamp(-y / 0.5), T.hipH];
  const a: V3 = [m * x, hipY + y, z];
  // two bones: the knee lies on the circle round hip-ankle: ahead of a leg that hangs, below one whose heel is up behind, and out
  const d: V3 = [a[0] - hip[0], a[1] - hip[1], a[2] - hip[2]];
  let L = Math.hypot(...d); const full = THIGH + SHIN - 0.006;
  if (L > full) { hip[2] -= hip[2] - a[2] - Math.sqrt(Math.max(0.01, full * full - d[0] * d[0] - d[1] * d[1])); d[2] = a[2] - hip[2]; L = Math.hypot(...d); }
  const e: V3 = [d[0] / L, d[1] / L, d[2] / L], along = (THIGH * THIGH - SHIN * SHIN + L * L) / (2 * L), off = Math.sqrt(Math.max(0, THIGH * THIGH - along * along));
  const out = mix(T.outBack, T.out, ease((y + 0.45) / 0.7));
  const pole: V3 = [m * out, -e[2], e[1]], dot = pole[0] * e[0] + pole[1] * e[1] + pole[2] * e[2];
  const q: V3 = [pole[0] - dot * e[0], pole[1] - dot * e[1], pole[2] - dot * e[2]], Q = Math.hypot(...q);
  const knee = [0, 1, 2].map((k) => hip[k]! + e[k]! * along + (q[k]! / Q) * off) as V3;
  return { hip, knee, ankle: a, pitch, fwd: Math.max(-1, Math.min(1, (knee[1] - hip[1]) / 0.36)), toes: m * T.toes, down: down && t <= p.t1 };
}
/** Both legs (its left, its right), `loop` of the way through a loop: the right foot lands at 0, the left one at 0.5. */
export function runLegs(loop: number, hipY: number): readonly [LegPose, LegPose] {
  const at = (m: number, off: number): LegPose => {
    const u = (((loop - off) % 1) + 1) % 1;
    const step = (n: number): Plant => ({ t0: n / T.hz, t1: (n + T.down) / T.hz, y0: T.ahead });
    return legAt(m, [step(0), step(1)], u / T.hz, hipY);
  };
  return [at(-1, 0.5), at(1, 0)];
}
