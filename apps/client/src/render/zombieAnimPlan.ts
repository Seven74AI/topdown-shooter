/**
 * Story 9.4: the attack and death timelines of the zombies, as functions of time (the approved page's
 * `docs/art/9-4-9-5/src/plan.ts › planAt`, picked takes only). Pure: no Phaser, no allocation (each sample writes a
 * caller's scratch object).
 *
 * A picture is −1 (the zombie's own walking / standing picture at that moment) or an index into
 * `ANIM_FRAMES[type]`. Every step is the game's two-picture crossfade (B19): the first picture alone at either end,
 * blended in the middle half.
 */
import type { ZombieTypeId } from "@topdown/shared";
import { ANIM_FRAMES } from "./city/zombieAnimFrames";

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Smoothstep from a to b. */
export const ramp = (t: number, a: number, b: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const easeOut = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3);

/** The picture index of `key` in a type's list (−1 when the type has none). */
const ix = (type: ZombieTypeId, key: string): number => ANIM_FRAMES[type].findIndex((f) => f.key === key);
const IX = {
  strike: { walker: ix("walker", "strike"), runner: ix("runner", "strike"), crawler: ix("crawler", "strike"), spitter: ix("spitter", "strike"), brute: ix("brute", "strike"), bloater: -1 },
  sag: { walker: ix("walker", "sag"), spitter: ix("spitter", "sag") },
  heap: { walker: ix("walker", "heap"), spitter: ix("spitter", "heap") },
  buckle: ix("runner", "buckle"),
  kneel: ix("brute", "kneel"),
  fall: { runner: ix("runner", "fall"), brute: ix("brute", "fall") },
  down: { runner: ix("runner", "down"), brute: ix("brute", "down") },
  limp: ix("crawler", "limp"),
  flat: ix("crawler", "flat"),
  skin: ix("bloater", "skin"),
} as const;
export const SKIN_FRAME = IX.skin;
export const STRIKE_FRAME: Readonly<Record<ZombieTypeId, number>> = IX.strike;

/** One moment of a timeline: picture `a` (alpha 1) under picture `b` (alpha `w`). */
export interface AnimSample {
  a: number;
  b: number;
  w: number;
  /** Shift along the zombie's heading (m): a Runner's skid, a Crawler's haul. */
  fwd: number;
  /** Shift along the kill direction (m): a crumple pushed back onto its pool. */
  back: number;
  /** Multiply darkening (0 none … 1 black). */
  dark: number;
  /** The body's alpha (ZC-A fade). */
  alpha: number;
  /** The Spitter's glow layer on its standing picture (0–1). */
  glow: number;
}
export const newSample = (): AnimSample => ({ a: -1, b: -1, w: 0, fwd: 0, back: 0, dark: 0, alpha: 1, glow: 0 });

function xfade(s: AnimSample, a: number, b: number, k: number): void {
  const w = clamp01((k - 0.25) / 0.5);
  if (w >= 1) {
    s.a = b;
    s.b = -2;
    s.w = 0;
  } else {
    s.a = a;
    s.b = w > 0 ? b : -2;
    s.w = w;
  }
}

/* ------------------------------------------------------------------ attack (AT-W/R/C/P/B) */

/** Strike timings (s): in, held to, out by (the page's numbers). */
export const STRIKE: Readonly<Record<ZombieTypeId, { readonly inS: number; readonly holdS: number; readonly outS: number }>> = {
  walker: { inS: 0.06, holdS: 0.16, outS: 0.42 },
  runner: { inS: 0.05, holdS: 0.12, outS: 0.35 },
  crawler: { inS: 0.06, holdS: 0.2, outS: 0.45 },
  spitter: { inS: 0.06, holdS: 0.15, outS: 0.4 },
  brute: { inS: 0.05, holdS: 0.17, outS: 0.45 },
  bloater: { inS: 0, holdS: 0, outS: 0 },
};
/** The Crawler hauls itself this far forward on its grip (m), then eases back over `HAUL_BACK_S` after the strike. */
export const CRAWLER_HAUL_M = 0.06;
export const HAUL_BACK_S = 0.15;
/** A strike's whole length (s), the Crawler's haul-back included. */
export const strikeEndS = (type: ZombieTypeId): number => STRIKE[type].outS + (type === "crawler" ? HAUL_BACK_S : 0);

/** The strike of a `type` zombie `t` s after its bite / swing / spit; false once it is over. */
export function strikeAt(type: ZombieTypeId, t: number, s: AnimSample): boolean {
  const T = STRIKE[type];
  const f = STRIKE_FRAME[type];
  if (f < 0 || t < 0 || t >= strikeEndS(type)) return false;
  s.fwd = type === "crawler" ? CRAWLER_HAUL_M * (ramp(t, T.holdS, T.outS) - ramp(t, T.outS, T.outS + HAUL_BACK_S)) : 0;
  s.back = 0;
  s.dark = 0;
  s.alpha = 1;
  s.glow = 1;
  if (t < T.inS) xfade(s, -1, f, t / T.inS);
  else if (t < T.holdS) xfade(s, f, f, 1);
  else if (t < T.outS) xfade(s, f, -1, (t - T.holdS) / (T.outS - T.holdS));
  else xfade(s, -1, -1, 1);
  return true;
}

/* ------------------------------------------------------------------ death (DE-*-A, ZC-A) */

/** ZC-A: the body fades 0.8 → 1.2 s after the kill, leaving the pool. */
export const ZC = Object.freeze({ fadeFromS: 0.8, fadeToS: 1.2 });
/** Time to the ground per type (s, ≤ 0.8; the Bloater's last swell frame is held 0.06 s). */
export const DEATH_S: Readonly<Record<ZombieTypeId, number>> = { walker: 0.7, runner: 0.6, crawler: 0.45, spitter: 0.7, brute: 0.8, bloater: 0.06 };
/** A crumple is pushed back along the kill direction onto its pool (m, over 0.25 s). */
export const CRUMPLE_BACK_M = 0.22;
/** The Runner's skid along its run (m, 0.3 → 0.6 s). */
export const RUNNER_SKID_M = 0.35;
/** The Brute's chest hits the ground at this time (s): the fall dust (FX 5) starts there. */
export const BRUTE_DUST_S = 0.62;
/** The Bloater's empty skin appears this long after the kill (s), thrown this far downrange (m). */
export const SKIN_AT_S = 0.1;
export const SKIN_IN_S = 0.06;
export const SKIN_THROW_M = 0.15;
/** How long a death plays (s): until the ZC-A fade is done (the Bloater: its held swell frame). */
export const deathEndS = (type: ZombieTypeId): number => (type === "bloater" ? DEATH_S.bloater : ZC.fadeToS);

/** The death of a `type` zombie `t` s after its kill; false once it is over. */
export function deathAt(type: ZombieTypeId, t: number, s: AnimSample): boolean {
  if (t < 0 || t >= deathEndS(type)) return false;
  s.fwd = 0;
  s.back = 0;
  s.glow = 0;
  s.dark = 0.15 * ramp(t, 0.3, 0.8);
  s.alpha = 1 - ramp(t, ZC.fadeFromS, ZC.fadeToS);
  switch (type) {
    case "walker":
    case "spitter": {
      // crumple / fold: the legs give, folded on its knees (the Spitter curls over its gland); pushed back onto its pool
      s.back = CRUMPLE_BACK_M * easeOut(t / 0.25);
      if (t < 0.2) xfade(s, -1, IX.sag[type], t / 0.2);
      else xfade(s, IX.sag[type], IX.heap[type], (t - 0.2) / 0.15);
      // the Spitter's glow dies first (0.15 s), before anything moves: a dying Spitter never reads as one about to spit
      if (type === "spitter") s.glow = 1 - ramp(t, 0, 0.15);
      return true;
    }
    case "crawler":
      // flatten: the grip lets go, the arms splay; it stays long and low
      if (t < 0.2) xfade(s, -1, IX.limp, t / 0.2);
      else xfade(s, IX.limp, IX.flat, (t - 0.2) / 0.2);
      return true;
    case "runner":
    case "brute": {
      // pitch: knees, tipping forward along its heading, face down (the Brute: knees first, then like a tree)
      const brute = type === "brute";
      const kE = brute ? 0.3 : 0.18;
      const tE = brute ? 0.65 : 0.45;
      const first = brute ? IX.kneel : IX.buckle;
      if (!brute && t > 0.3) s.fwd = RUNNER_SKID_M * easeOut((t - 0.3) / 0.3);
      if (t < kE) xfade(s, -1, first, t / kE);
      else if (t < tE) xfade(s, first, IX.fall[type], (t - kE) / (tE - kE));
      else xfade(s, IX.fall[type], IX.down[type], (t - tE) / 0.12);
      return true;
    }
    case "bloater":
      // DE-X: the last swell frame holds (the view shows the look's `swell3`), then BX-G's flash; the skin is a piece
      s.a = -1;
      s.b = -2;
      s.w = 0;
      s.dark = 0;
      s.alpha = 1;
      return true;
  }
}
