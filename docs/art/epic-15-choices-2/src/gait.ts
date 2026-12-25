/**
 * The Stalker's new legs (a PROPOSAL, the designer 2026-12-25: "redo from scratch the legs looks really off").
 *
 * Goal: "it is sprinting at you and reaching for you", readable at 568.
 * A leg is a thigh, a shin and a foot in space (metres; x = its right, y = ahead, z = up), seen from straight above. A foot that is
 * down stays where it is on the ground: seen from the body it goes back at his real speed. In the air the ankle follows a sprinter's
 * path: heel up behind, through under the hips, knee ahead, foot reaching. The knee follows from hip and ankle (both bones keep their
 * length) and turns out as it comes ahead, so that it is seen beside the body.
 */
export const SPEED = 5;
const THIGH = 0.42, SHIN = 0.4;
/** Ankle to the ball of the foot (m), and the ball's height. */
export const FOOT = 0.13;
const BALL_H = 0.02;
export type V3 = [number, number, number];
/** One time a foot is down: from `t0` to `t1` s, its ball `y0` m ahead of the hips as it lands. */
export interface Plant { t0: number; t1: number; y0: number }
export interface Take {
  code: string; name: string;
  /** Loops (two steps) a second, how long a foot is down (loops), where it lands ahead of the hips (m), the hips' height. */
  hz: number; down: number; ahead: number; hipH: number;
  /** Beside the middle (m): a foot that is down, the heel kicked up behind; how far the knee turns out ahead and behind; toes out (rad). */
  track: number; kick: number; out: number; outBack: number; toes: number;
  /** How far behind the hips and how high the heel comes up; how high the ankle passes (m). */
  heelY: number; heelH: number; pass: number;
  /** The last step lands this far ahead. */
  lunge?: number;
}
export interface LegPose { hip: V3; knee: V3; ankle: V3; /** foot: down from level, toes ahead (rad); over 90 degrees the sole is up */ pitch: number; /** how far ahead the thigh is, -1 to 1 */ fwd: number; toes: number; down: boolean }
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (t: number): number => Math.min(1, Math.max(0, t));
const ease = (t: number): number => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** A foot that is down: flat, then it rolls over its ball. */
function planted(T: Take, p: Plant, t: number): { y: number; z: number; pitch: number } {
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
/** Leg `m` (+1: its right) at `t` s, from the times its foot is down. `hipY`: the hips on the drawing. */
export function legAt(T: Take, m: number, plants: readonly Plant[], t: number, hipY: number): LegPose {
  let i = 0; while (i < plants.length - 1 && plants[i + 1]!.t0 <= t) i++;
  const p = plants[i]!, next = plants[i + 1], down = t <= p.t1 || !next;
  let y: number, z: number, x: number, pitch: number, air = 0;
  if (down) { ({ y, z, pitch } = planted(T, p, t)); x = T.track; }
  else {
    const D = next.t0 - p.t1, u = (t - p.t1) / D, o = planted(T, p, p.t1), n = planted(T, next, next.t0);
    const far = next.y0 > T.ahead ? 0.1 : 0; // a lunge: knee and foot come higher and stay longer
    y = through([[0, o.y], [0.26, -T.heelY], [0.54, -0.13], [0.82, n.y - 0.03 + far * 0.4], [1, n.y]], u, -SPEED * D * 0.7, -SPEED * D * 0.35);
    z = through([[0, o.z], [0.26, T.heelH], [0.54, T.pass], [0.82, 0.22 + far], [1, n.z]], u);
    pitch = through([[0, o.pitch], [0.27, 2.5], [0.54, 1.5], [0.82, 0.25], [1, n.pitch]], u);
    air = Math.sin(Math.PI * clamp(u / 0.62)); x = mix(T.track, T.kick, air * air);
  }
  // hips turn a little with the leg that goes ahead
  const hip: V3 = [m * 0.085, hipY + 0.035 * clamp(y / 0.4 + 0.2) - 0.02 * clamp(-y / 0.5), T.hipH];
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
/** The run's footfalls: its right foot lands at 0 (and every loop). */
export function runPlants(T: Take, m: number, from: number, to: number): Plant[] {
  const out: Plant[] = [], off = m > 0 ? 0 : 0.5;
  for (let n = Math.floor(from * T.hz - off) - 1; (n + off) / T.hz <= to + 1 / T.hz; n++) out.push({ t0: (n + off) / T.hz, t1: (n + off + T.down) / T.hz, y0: T.ahead });
  return out;
}
export const WINDUP = 0.6;
/** A lunge's last step takes this much longer (s): the run before it is that much further on. */
export const LUNGE_S = 0.1;
/** The footfalls up to the blow at 0: the right foot lands as the hands close. */
export function blowPlants(T: Take, m: number, from: number, to = 0.3): Plant[] {
  if (!T.lunge) return runPlants(T, m, from, to);
  const p = runPlants(T, m, from + LUNGE_S, LUNGE_S).map((q) => ({ t0: q.t0 - LUNGE_S, t1: q.t1 - LUNGE_S, y0: q.y0 }));
  if (m > 0) return [...p.filter((q) => q.t0 < -LUNGE_S - 0.05), { t0: 0, t1: 0.2, y0: T.lunge }];
  // the left foot pushes until 0.1 s before the blow
  const q = p.filter((k) => k.t0 < -LUNGE_S - 0.05); q[q.length - 1]!.t1 = -0.1; return [...q, { t0: 0.26, t1: 0.4, y0: T.ahead }];
}
export const TAKES: readonly Take[] = [
  { code: "A", name: "long low stride", hz: 2.6, down: 0.35, ahead: 0.42, hipH: 0.64, track: 0.17, kick: 0.19, out: 0.6, outBack: 0.12, toes: 0.12, heelY: 0.5, heelH: 0.4, pass: 0.27 },
  { code: "B", name: "short fast steps, knees wide", hz: 3.6, down: 0.4, ahead: 0.36, hipH: 0.6, track: 0.2, kick: 0.17, out: 0.95, outBack: 0.3, toes: 0.4, heelY: 0.4, heelH: 0.36, pass: 0.23 },
  { code: "C", name: "a lunge: one last big step", hz: 2.6, down: 0.35, ahead: 0.38, hipH: 0.66, track: 0.17, kick: 0.18, out: 0.55, outBack: 0.12, toes: 0.12, heelY: 0.46, heelH: 0.42, pass: 0.28, lunge: 0.6 },
];
