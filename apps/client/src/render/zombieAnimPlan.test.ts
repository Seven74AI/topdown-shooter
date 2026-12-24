import { describe, expect, it } from "vitest";
import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";
import { ANIM_FRAMES } from "./city/zombieAnimFrames";
import { isNewZombie } from "./city/newZombieFrames";
import { DEATH_S, STRIKE, STRIKE_FRAME, ZC, deathAt, deathEndS, newSample, strikeAt, strikeEndS, type AnimSample } from "./zombieAnimPlan";

/**
 * Story 9.4 (AC 2, 3; the page's `planAt`, picked takes): every zombie strikes and dies on its own timeline — death
 * ≤ 0.8 s to its last picture, then the ZC-A fade 0.8 → 1.2 s; the Spitter's glow goes out first; the pictures
 * named exist in the type's frame list; the crossfade shows each picture alone at either end.
 */
const STEP = 0.001;
const sample = (fn: (s: AnimSample) => boolean): AnimSample | null => {
  const s = newSample();
  return fn(s) ? { ...s } : null;
};
const DYING: readonly ZombieTypeId[] = ["walker", "runner", "crawler", "spitter", "brute"];

describe("Story 9.4: the death timelines (DE-W-A, DE-R-A, DE-C-A, DE-P-A, DE-B-A, DE-X, ZC-A)", () => {
  it("each type reaches its last picture within its death time (≤ 0.8 s) and holds it to the fade", () => {
    for (const type of DYING) {
      expect(DEATH_S[type]).toBeLessThanOrEqual(0.8);
      const last = sample((s) => deathAt(type, DEATH_S[type], s)) as AnimSample;
      expect(last.b, `${type}: one picture at ${DEATH_S[type]} s`).toBe(-2);
      expect(last.a, `${type}: a death picture, not the standing one`).toBeGreaterThanOrEqual(0);
      for (let t = DEATH_S[type]; t < ZC.fadeToS; t += 0.01) {
        const s = sample((x) => deathAt(type, t, x)) as AnimSample;
        expect(s.a, `${type} at ${t.toFixed(2)} s`).toBe(last.a);
      }
    }
  });

  it("starts from the zombie's own picture and every picture named exists in its frame list", () => {
    for (const type of DYING) {
      const s0 = sample((s) => deathAt(type, 0, s)) as AnimSample;
      expect(s0.a).toBe(-1);
      expect(s0.alpha).toBe(1);
      for (let t = 0; t < deathEndS(type); t += STEP) {
        const s = sample((x) => deathAt(type, t, x)) as AnimSample;
        for (const k of [s.a, s.b]) if (k >= 0) expect(ANIM_FRAMES[type][k], `${type} picture ${k}`).toBeDefined();
        expect(s.w).toBeGreaterThanOrEqual(0);
        expect(s.w).toBeLessThanOrEqual(1);
      }
    }
  });

  it("ZC-A: full alpha to 0.8 s, gone at 1.2 s (the pool stays); darkened 0.15 by 0.8 s", () => {
    for (const type of DYING) {
      expect((sample((s) => deathAt(type, 0.79, s)) as AnimSample).alpha).toBeCloseTo(1, 3);
      expect((sample((s) => deathAt(type, 1.0, s)) as AnimSample).alpha).toBeCloseTo(0.5, 3);
      expect(sample((s) => deathAt(type, 1.2, s))).toBeNull();
      expect((sample((s) => deathAt(type, 0.8, s)) as AnimSample).dark).toBeCloseTo(0.15, 5);
      expect((sample((s) => deathAt(type, 0.2, s)) as AnimSample).dark).toBe(0);
    }
  });

  it("the Spitter's glow is out within 0.15 s, before it starts to fold", () => {
    expect((sample((s) => deathAt("spitter", 0, s)) as AnimSample).glow).toBe(1);
    expect((sample((s) => deathAt("spitter", 0.15, s)) as AnimSample).glow).toBe(0);
    // the fold's picture shows only after the glow is out (the crossfade's middle half starts at 0.05 s, glow by then < 0.3)
    for (let t = 0; t < 0.15; t += STEP) {
      const s = sample((x) => deathAt("spitter", t, x)) as AnimSample;
      if (s.w > 0.5) expect(s.glow, `t ${t.toFixed(3)}`).toBeLessThan(0.3);
    }
  });

  it("a crumple is pushed back onto its pool; a pitch travels forward (the Runner skids); the Crawler stays put", () => {
    expect((sample((s) => deathAt("walker", 0.5, s)) as AnimSample).back).toBeCloseTo(0.22, 3);
    expect((sample((s) => deathAt("walker", 0.5, s)) as AnimSample).fwd).toBe(0);
    expect((sample((s) => deathAt("runner", 0.7, s)) as AnimSample).fwd).toBeCloseTo(0.35, 3);
    expect((sample((s) => deathAt("runner", 0.7, s)) as AnimSample).back).toBe(0);
    const c = sample((s) => deathAt("crawler", 0.7, s)) as AnimSample;
    expect([c.fwd, c.back]).toEqual([0, 0]);
  });

  it("the Bloater (DE-X) holds its last swell picture 0.06 s, then is gone", () => {
    expect(deathEndS("bloater")).toBe(0.06);
    expect((sample((s) => deathAt("bloater", 0.03, s)) as AnimSample).a).toBe(-1);
    expect(sample((s) => deathAt("bloater", 0.06, s))).toBeNull();
  });

  it("a crossfade never jumps: each picture is alone at the ends of a step (stateful 1 ms sweep)", () => {
    for (const type of DYING) {
      let prev: AnimSample | null = null;
      for (let t = 0; t < DEATH_S[type]; t += STEP) {
        const s = sample((x) => deathAt(type, t, x)) as AnimSample;
        if (prev && prev.a !== s.a) {
          // the new bottom picture was the old top one at (almost) full weight, or the step had no top yet
          expect(s.a === prev.b || prev.b === -2, `${type} at ${t.toFixed(3)} s: ${prev.a}/${prev.b} → ${s.a}`).toBe(true);
          if (s.a === prev.b) expect(prev.w).toBeGreaterThan(0.95);
        }
        prev = s;
      }
    }
  });
});

describe("Story 9.4: the strikes (AT-W, AT-R, AT-C, AT-P, AT-B)", () => {
  it("reaches the strike picture, holds it, recovers to the zombie's own picture by its out time", () => {
    for (const type of ZOMBIE_TYPES) {
      if (type === "bloater") {
        expect(sample((s) => strikeAt(type, 0, s))).toBeNull(); // AT-X: the swell, kept as it is
        continue;
      }
      if (isNewZombie(type)) {
        expect(sample((s) => strikeAt(type, 0, s))).toBeNull(); // Stories 14.3 / 14.4: `newZombiePlan` (the claw, the shove)
        continue;
      }
      const T = STRIKE[type];
      const f = STRIKE_FRAME[type];
      expect(ANIM_FRAMES[type][f]?.key).toBe("strike");
      expect((sample((s) => strikeAt(type, 0, s)) as AnimSample).a).toBe(-1);
      const held = sample((s) => strikeAt(type, (T.inS + T.holdS) / 2, s)) as AnimSample;
      expect([held.a, held.b]).toEqual([f, -2]);
      const back = sample((s) => strikeAt(type, T.outS - 0.001, s)) as AnimSample;
      expect([back.a, back.b]).toEqual([-1, -2]);
      expect(sample((s) => strikeAt(type, strikeEndS(type), s))).toBeNull();
      expect(T.outS).toBeLessThan(type === "spitter" ? 3 : type === "brute" ? 1.5 : 1); // inside the attack interval
    }
  });

  it("the Crawler hauls itself 0.06 m forward on its grip, then eases back (no snap at the end)", () => {
    let max = 0;
    let prev = 0;
    for (let t = 0; t < strikeEndS("crawler"); t += STEP) {
      const s = sample((x) => strikeAt("crawler", t, x)) as AnimSample;
      max = Math.max(max, s.fwd);
      expect(Math.abs(s.fwd - prev), `t ${t.toFixed(3)}`).toBeLessThan(0.002);
      prev = s.fwd;
    }
    expect(max).toBeGreaterThan(0.055);
    expect(prev).toBeLessThan(0.002);
  });
});
