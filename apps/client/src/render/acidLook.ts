/**
 * Story 9.19 (AC 1–5, AC-N blended): the acid's look on its clock, pure (no Phaser), so the reads are tested apart
 * from the drawing. Numbers are the proposal card's (`docs/art/photoreal-5/src/matter-ac-n.ts › acN.draw`), with the
 * game's numbers from `zombies.json › spitter.spit` passed in (R 1 m, 3 s). Visual numbers only: no sim value here.
 *
 * Clock of a puddle (age = s since `acid.splashed`; `endAge` = when the hazard ended: `puddleS`, or earlier when the
 * server's pool replaced it):
 * - 0–0.11 s: the acid runs out into the cracks to exactly R (the glob's speed, 1 m at 9 m/s; Q3). The atlas has no
 *   run-out frames (−415 KB, T1): the zone grows from the impact by scale (B5);
 * - 0.11 s–endAge: the cracks glow steadily (no fade while it hurts); froth beads each on their own 0.4 s cycle (Q2,
 *   B2: phase = hash(puddle id, bead)); vapour strands lean downwind;
 * - after endAge: the cracks go out in 0.08 s, the froth collapses (0.12 s), the skid is gone in 0.25 s, the vapour
 *   dies in 0.4 s, the charred scar fades over 0.6 s (the look's tail: `ACID_LOOK_TAIL_S`).
 */

/** The family whose atlas holds the AC-N, BX-G and GA-M frames. */
export const MATTER_FX_FAMILY = "matter";
/** The look outlives the hazard by the scar's fade (s). */
export const ACID_LOOK_TAIL_S = 0.6;
/** Cracks out, froth collapse, skid gone, vapour dies (s after the end). */
export const ACID_OUT_S = 0.08;
export const ACID_FROTH_END_S = 0.12;
export const ACID_SKID_END_S = 0.25;
export const ACID_VAPOUR_END_S = 0.4;
/** The skid's flare (s) and its spread on landing (s). */
export const ACID_FLARE_S = 0.15;
export const ACID_SPREAD_S = 0.08;
/** Froth starts at 0.15 s; vapour strands from 0.3 s, each 1.3 s; the hit's burst lasts 0.6 s. */
export const ACID_FROTH_START_S = 0.15;
export const ACID_STRAND_START_S = 0.3;
export const ACID_STRAND_LIFE_S = 1.3;
export const ACID_BURST_S = 0.6;
/** The froth's cycle (s): the damage tick's length (`spitter.spit.puddlePulseS`), each bead on its own phase. */
export const ACID_FROTH_CYCLE_S = 0.4;
/** Where the glob first touched, along its flight from the zone centre (m; `matter-ac-n-tex.ts › IMPACT`). */
export const ACID_IMPACT_M = -0.12;
/** Baked skid headings (Q4, B1). */
export const ACID_SKID_HEADINGS = 8;

/** Sizes on the street (m), from the atlas page's canvases. */
export const ACID_SIZE = Object.freeze({
  glob: 0.5,
  bloom: 0.62,
  skid: 0.92,
  skidGlowW: 0.8,
  skidGlowH: 0.46,
  froth: 0.2,
  vapourW: 0.9,
  vapourH: 0.34,
});

/**
 * The froth beads: the strongest crack crossings of each zone variant (m from the centre, inside 0.82 R), from the
 * atlas page's own crack net (`matter-ac-n-tex.ts › craze(5 | 12).spots`; `tools/checks/acidFrothSpots.test.ts` keeps
 * them equal). The first 6 are used (3 with `?fx=low`).
 */
export const ACID_FROTH_SPOTS: readonly (readonly [number, number])[][] = [
  [
    [-0.09, 0.271],
    [0.451, -0.507],
    [-0.035, -0.493],
    [-0.41, 0.479],
    [-0.59, 0.063],
    [-0.465, -0.535],
  ],
  [
    [0.438, -0.424],
    [-0.049, 0.049],
    [0.729, -0.243],
    [0.465, 0.271],
    [-0.312, 0.521],
    [-0.479, -0.312],
  ],
];
export const ACID_FROTH_BEADS = 6;
export const ACID_STRANDS = 3;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0 before a, 1 after b, smooth between. */
export const ramp = (x: number, a: number, b: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A stable 0–1 per (a, b, c) (B2: the froth phase of bead b of puddle a). */
export function acidHash(a: number, b: number, c = 0): number {
  let h = Math.imul((a | 0) + 1 + c * 7919, 2654435761) ^ Math.imul((b | 0) + 7, 1597334677);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
}

/** B1: the nearest of the 8 baked skid headings to a flight direction (rad). */
export function skidHeading(dir: number): number {
  const step = (Math.PI * 2) / ACID_SKID_HEADINGS;
  const k = Math.round(dir / step) % ACID_SKID_HEADINGS;
  return (k < 0 ? k + ACID_SKID_HEADINGS : k) | 0;
}

/** The zone's (wet sheet + acid in the cracks) alpha and scale at `age`; 0 alpha = hidden. */
export function zoneAt(age: number, endAge: number, runS: number, out: { a: number; s: number }): { a: number; s: number } {
  if (age < 0) {
    out.a = 0;
    out.s = 1;
    return out;
  }
  if (age >= endAge) {
    out.a = 1 - clamp01((age - endAge) / ACID_OUT_S);
    out.s = 1;
    return out;
  }
  // the run: grows from 0.35 R to exactly R in runS, from the impact; full alpha from 0.05 s
  const u = clamp01(age / runS);
  out.s = 0.35 + 0.65 * u;
  out.a = Math.min(1, age / 0.02 + 0.3) * (age < runS ? 0.85 + 0.15 * u : 1);
  return out;
}

/** The charred mark's alpha: chars along the cracks while the acid works, then fades over the tail. */
export function markAlpha(age: number, endAge: number): number {
  if (age < 0) return 0;
  if (age < endAge) return 0.2 + 0.8 * ramp(age, 0.05, 1.2);
  return 1 - clamp01((age - endAge) / ACID_LOOK_TAIL_S);
}

/** The skid at `age`: alphas of the fresh and soaked pictures, its spread (0.7 → 1), and its glow's alpha and size k. */
export interface SkidLook {
  fresh: number;
  soaked: number;
  spread: number;
  glow: number;
  glowK: number;
}
export function skidAt(age: number, endAge: number, out: SkidLook): SkidLook {
  const endA = age < 0 ? 0 : age < endAge ? 1 : 1 - clamp01((age - endAge) / ACID_SKID_END_S);
  const soak = ramp(age, 0.4, 2.8);
  out.spread = 0.7 + 0.3 * ramp(age, 0, ACID_SPREAD_S);
  out.fresh = endA * (1 - soak);
  out.soaked = soak > 0 ? endA * Math.min(1, soak * 1.6) : 0;
  const flare = 1 - ramp(age, 0.02, ACID_FLARE_S);
  out.glow = endA * (0.35 * (1 - 0.5 * soak) + 0.65 * flare);
  out.glowK = 1 + 0.5 * flare;
  return out;
}

/** One froth bead: its frame (0 rising, 1 full, 2 burst / collapsed), alpha and size factor. */
export interface FrothLook {
  frame: number;
  a: number;
  s: number;
}
/** Bead `k` of puddle `id` at `age` (alpha 0 = hidden). Each bead on its own 0.4 s cycle (Q2). */
export function frothAt(id: number, k: number, age: number, endAge: number, out: FrothLook): FrothLook {
  out.s = 0.85 + 0.35 * acidHash(id, k, 2);
  if (age < ACID_FROTH_START_S || age >= endAge + ACID_FROTH_END_S) {
    out.a = 0;
    out.frame = 0;
    return out;
  }
  if (age >= endAge) {
    out.frame = 2;
    out.a = 0.7 * (1 - (age - endAge) / ACID_FROTH_END_S);
    out.s *= 1.1;
    return out;
  }
  const ph = ((age - ACID_FROTH_START_S) / ACID_FROTH_CYCLE_S + frothPhase(id, k)) % 1;
  out.frame = ph < 0.4 ? 0 : ph < 0.82 ? 1 : 2;
  out.a = (out.frame === 2 ? 1 - (ph - 0.82) / 0.18 : 0.6 + 0.4 * Math.min(1, ph / 0.4)) * ramp(age, ACID_FROTH_START_S, 0.3);
  if (out.frame === 0) out.s *= 0.8 + 0.5 * ph;
  return out;
}
/** B2: bead k's phase offset (0–1) in puddle `id`. */
export function frothPhase(id: number, k: number): number {
  return acidHash(id, k, 1);
}

/** The vapour's master alpha (1 while live, dies over 0.4 s after the end). */
export function vapourAlpha(age: number, endAge: number): number {
  if (age < 0) return 0;
  return age < endAge ? 1 : 1 - clamp01((age - endAge) / ACID_VAPOUR_END_S);
}

/** The glob's light on the street at lob height fraction `near` (1 = on the ground): its size (m) and alpha. */
export function globLightAt(near: number, out: { s: number; a: number }): { s: number; a: number } {
  out.s = 0.42 + 0.75 * (1 - near);
  out.a = 0.25 + 0.55 * near * near;
  return out;
}
