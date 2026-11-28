import { describe, expect, it } from "vitest";
import fireMeta from "./fx/atlas/fire.json";
import { DrawRecorder, NO_SINK } from "./fx/fxSink";
import { BlastParticles, P_DEBRIS, P_DUST, P_EMBER, P_FLAME, P_SMOKE } from "./grenadeFx";
import { damageTickPulse } from "./city/fireRing";
import {
  CAR_EMBERS,
  CAR_SMOKE,
  EDGE,
  EX1,
  EX2_RING_GREY,
  FI_GLOW_ALPHA,
  FI_GLOW_FLICKER,
  FI_LINE_ALPHA,
  FI_LINE_PULSE,
  FIRE_FRAMES,
  FR,
  carFlameCount,
  ex1FrontR,
  fiLineAlpha,
  grShadow,
  layoutCarFire,
  layoutEx1,
  layoutThrown,
  layoutWisps,
  streamStepA,
  type CarFireSpot,
  type GrShadow,
} from "./fireLook";

const rec = () => ({ scorchGlow: new DrawRecorder(), pool: new DrawRecorder(), smoke: new DrawRecorder(), chunkShadow: new DrawRecorder(), chunk: new DrawRecorder(), flame: new DrawRecorder(), front: new DrawRecorder(), flash: new DrawRecorder() });
const clearAll = (o: Record<string, DrawRecorder>): void => {
  for (const r of Object.values(o)) r.clear();
};
const count = (o: Record<string, DrawRecorder>): number => Object.values(o).reduce((n, r) => n + r.items.length, 0);

describe("Story 9.17: the fire atlas frames", () => {
  it("every frame the game draws is in fire.json", () => {
    const frames = (fireMeta as { frames: Record<string, unknown> }).frames;
    for (const n of FIRE_FRAMES) expect(frames[n], n).toBeDefined();
    expect(new Set(FIRE_FRAMES).size).toBe(FIRE_FRAMES.length);
  });
});

describe("Story 9.17: EX1-G launcher blast (AC 1)", () => {
  const R = 2.5;
  it("the front reaches exactly R at 0.12 s and is drawn 2R / 0.96 wide then", () => {
    expect(ex1FrontR(0.12, R)).toBeCloseTo(R, 9);
    expect(ex1FrontR(0.06, R)).toBeLessThan(R);
    const s = rec();
    layoutEx1(0.12, 0, 0, R, 3, false, s);
    expect(s.front.items).toHaveLength(1);
    expect((s.front.items[0]!.w * EDGE) / 2).toBeCloseTo(R, 9);
  });

  it("nothing bright passes R (flames 5 cm inside, front, pool and flash on or inside R), swept every 5 ms", () => {
    const s = rec();
    for (const seed of [0, 1, 7, 123]) {
      for (let t = 0; t <= EX1.lifeS; t += 0.005) {
        clearAll(s);
        layoutEx1(t, 10, -4, R, seed, false, s);
        for (const f of s.flame.items) expect(Math.hypot(f.x - 10, f.y + 4) + 0.45 * f.h).toBeLessThanOrEqual(R - 0.05 + 1e-9);
        for (const f of s.front.items) expect((f.w * EDGE) / 2).toBeLessThanOrEqual(R + 1e-9);
        for (const f of s.pool.items) expect(f.w / 2).toBeLessThanOrEqual(R + 1e-9);
        for (const f of s.flash.items) expect(f.w / 2).toBeLessThanOrEqual(R + 1e-9);
      }
    }
  });

  it("by 0.7 s no light is left (flames, front, pool, flash); the soot and the scorch embers stay a while", () => {
    const s = rec();
    layoutEx1(0.7, 0, 0, R, 5, false, s);
    expect(s.flame.items.length + s.front.items.length + s.pool.items.length + s.flash.items.length).toBe(0);
    expect(s.smoke.items.length).toBeGreaterThan(0);
    clearAll(s);
    layoutEx1(EX1.lifeS + 0.01, 0, 0, R, 5, false, s);
    expect(count(s)).toBe(0);
  });

  it("peak ≈ 51 sprites (30 ADD), ?fx=low 13 flames and 4 soot; flying sparks cut", () => {
    let peak = 0;
    let peakAdd = 0;
    let lowFlames = 0;
    let lowSmoke = 0;
    const s = rec();
    for (let t = 0; t <= EX1.lifeS; t += 0.01) {
      clearAll(s);
      layoutEx1(t, 0, 0, R, 9, false, s);
      peak = Math.max(peak, count(s) + 1); // + the scorch (the view's)
      peakAdd = Math.max(peakAdd, s.scorchGlow.items.length + s.pool.items.length + s.flame.items.length + s.front.items.length + s.flash.items.length);
      clearAll(s);
      layoutEx1(t, 0, 0, R, 9, true, s);
      lowFlames = Math.max(lowFlames, s.flame.items.length);
      lowSmoke = Math.max(lowSmoke, s.smoke.items.length);
    }
    expect(peak).toBeLessThanOrEqual(51);
    expect(peak).toBeGreaterThanOrEqual(40);
    expect(peakAdd).toBeLessThanOrEqual(30);
    expect(lowFlames).toBeLessThanOrEqual(13);
    expect(lowSmoke).toBeLessThanOrEqual(4);
  });

  it("the six chunks land on their own shadows inside R", () => {
    const s = rec();
    layoutEx1(1.0, 0, 0, R, 2, false, s);
    expect(s.chunk.items).toHaveLength(6);
    for (let k = 0; k < 6; k++) {
      const c = s.chunk.items[k]!;
      const sh = s.chunkShadow.items[k]!;
      expect(Math.hypot(sh.x - c.x, sh.y - c.y)).toBeLessThan(0.05);
      expect(Math.hypot(c.x, c.y)).toBeLessThan(R);
    }
  });

  it("is deterministic (same seed, same picture)", () => {
    const a = rec();
    const b = rec();
    layoutEx1(0.3, 1, 2, R, 11, false, a);
    layoutEx1(0.3, 1, 2, R, 11, false, b);
    expect(a.flame.items).toEqual(b.flame.items);
  });
});

describe("Story 9.17: EX2-A and the particles (AC 2, 3)", () => {
  it("B2: the shock ring is the page's settled dust tone at its brightest lit point (pale concrete grey)", () => {
    const tone = [108, 104, 98];
    const lit = 1.17 * 1.275;
    const tint = [0.93, 0.98, 1.06];
    const rgb = tone.map((c, i) => Math.round(c * lit * (tint[i] as number)));
    expect(EX2_RING_GREY).toBe(((rgb[0] as number) << 16) | ((rgb[1] as number) << 8) | (rgb[2] as number));
    expect(EX2_RING_GREY).not.toBe(0xf2eee6);
  });

  it("?fx=low halves every per-blast count (both looks)", () => {
    for (const look of ["fireball", "shockwave"] as const) {
      const full = new BlastParticles(200, 1);
      const low = new BlastParticles(200, 1, true);
      full.burst(look, 0, 0, 2.5, 4, 3);
      low.burst(look, 0, 0, 2.5, 4, 3);
      for (const k of [P_FLAME, P_SMOKE, P_EMBER, P_DEBRIS, P_DUST]) {
        const n = (p: BlastParticles): number => p.kind.reduce((s, v) => s + (v === k ? 1 : 0), 0);
        expect(n(low)).toBe(n(full) >> 1);
      }
      expect(low.live()).toBeLessThan(full.live());
    }
  });
});

describe("Story 9.17: GR-R flight (AC 4)", () => {
  const out: GrShadow = { hk: 0, grow: 1, crisp: 0, soft: 0, dx: 0, dy: 0 };
  it("on the ground: offset 0, crisp and dark (0.80); at the top: 38 % wider, soft and pale", () => {
    grShadow(0, 1.5, out);
    expect([out.dx, out.dy, out.crisp, out.soft, out.grow]).toEqual([0, 0, 0.8, 0, 1]);
    grShadow(1.5, 1.5, out);
    expect(out.crisp).toBe(0);
    expect(out.soft).toBeCloseTo(0.38 * 1.3, 9);
    expect(out.grow).toBeCloseTo(1.375, 9);
    expect(out.dx).toBeCloseTo(0.525, 9);
    expect(out.dy).toBeCloseTo(0.675, 9);
  });

  it("no step: the two blobs cross-fade continuously over the flight (u swept at 0.001)", () => {
    let prevC = -1;
    let prevS = -1;
    for (let u = 0; u <= 1 + 1e-9; u += 0.001) {
      grShadow(4 * 1.5 * u * (1 - u), 1.5, out);
      if (prevC >= 0) {
        expect(Math.abs(out.crisp - prevC)).toBeLessThan(0.005);
        expect(Math.abs(out.soft - prevS)).toBeLessThan(0.005);
      }
      prevC = out.crisp;
      prevS = out.soft;
    }
  });

  it("the shadow meets the item on landing; no additive sprite but the bottle's rag", () => {
    const s = { shadow: new DrawRecorder(), item: new DrawRecorder(), ragPool: new DrawRecorder(), rag: new DrawRecorder() };
    layoutThrown(0, 0, 3, 4, 0, 0.5, 1.5, false, 1, 0, s);
    expect(s.shadow.items[0]).toMatchObject({ x: 3, y: 4, f: FR.roundShCrisp });
    expect(s.item.items[0]).toMatchObject({ x: 3, y: 4, f: FR.round });
    expect(s.rag.items.length + s.ragPool.items.length).toBe(0);
    for (const v of [0, 1, 2]) {
      const b = { shadow: new DrawRecorder(), item: new DrawRecorder(), ragPool: new DrawRecorder(), rag: new DrawRecorder() };
      layoutThrown(2, v, 0, 0, 1, 0, 1.5, true, 0.3, 1, b);
      expect(b.item.items[0]!.f).toBe(FR.bottle0 + v);
      expect(b.rag.items).toHaveLength(1); // the rag: take A's orange flame (step 1), not a white mask
      expect(b.rag.items[0]!.f).toBeGreaterThanOrEqual(FR.flame0 + 4);
      expect(b.rag.items[0]!.f).toBeLessThan(FR.flame0 + 8);
      expect(b.ragPool.items[0]!.w).toBeCloseTo(0.9, 9);
    }
  });
});

describe("Story 9.17: FI-R car fire (AC 5)", () => {
  const spot: CarFireSpot = { zx: 0, zy: 0, R: 2, cx: 0, cy: 0, angle: 0.35, len: 4.5, wid: 2, seed: 1 };
  const sinks = () => ({ mark: new DrawRecorder(), heat: new DrawRecorder(), light: new DrawRecorder(), flame: new DrawRecorder(), ember: new DrawRecorder(), smoke: new DrawRecorder() });

  it("no flame's bright part passes R (bumpers stick out 0.25 m), swept every 10 ms over 4 s, at four facings", () => {
    const s = sinks();
    for (const angle of [0, 0.35, Math.PI / 2, Math.PI]) {
      for (let t = 0; t < 4; t += 0.01) {
        for (const r of Object.values(s)) r.clear();
        layoutCarFire(t, { ...spot, angle }, 0, false, s);
        for (const f of s.flame.items) expect(Math.hypot(f.x, f.y) + 0.45 * (f.h / 1.25)).toBeLessThanOrEqual(2 - 0.05 + 1e-9);
      }
    }
  });

  it("the circle only from heat: glow and heat line drawn 2R / 0.96; designer pick B: half the page's alphas (line 0.11 at rest, 0.20 on the 0.5 s tick; glow 0.12 + 0.03 × flicker)", () => {
    const s = sinks();
    layoutCarFire(0, spot, damageTickPulse(0, 0.5), false, s);
    expect(s.heat.items).toHaveLength(2);
    for (const h of s.heat.items) expect((h.w * EDGE) / 2).toBeCloseTo(2, 9);
    const line = s.heat.items.find((h) => h.f === FR.heatLine)!;
    expect(line.alpha).toBeCloseTo(0.2, 9);
    expect(fiLineAlpha(0)).toBeCloseTo(0.11, 9);
    expect(fiLineAlpha(damageTickPulse(0.49, 0.5))).toBeLessThan(0.12);
    expect(fiLineAlpha(damageTickPulse(0.5, 0.5))).toBeCloseTo(0.2, 6);
    expect([FI_GLOW_ALPHA, FI_GLOW_FLICKER, FI_LINE_ALPHA, FI_LINE_PULSE]).toEqual([0.12, 0.03, 0.11, 0.09]);
    const glow = s.heat.items.find((h) => h.f === FR.heat)!;
    expect(glow.alpha).toBeGreaterThanOrEqual(0.12);
    expect(glow.alpha).toBeLessThanOrEqual(0.12 + 0.03 * 1.01);
  });

  it("flames by part (18 / 14 / 8 / 14, half with ?fx=low), 12 embers, 14 smoke; peak ≈ 78 sprites", () => {
    expect([0, 1, 2, 3].map((p) => carFlameCount(p, false))).toEqual([18, 14, 8, 14]);
    expect([0, 1, 2, 3].map((p) => carFlameCount(p, true))).toEqual([9, 7, 4, 7]);
    let peak = 0;
    let peakLow = 0;
    const s = sinks();
    for (let t = 0; t < 4; t += 0.05) {
      for (const r of Object.values(s)) r.clear();
      layoutCarFire(t, spot, 0, false, s);
      expect(s.ember.items.length).toBeLessThanOrEqual(CAR_EMBERS);
      expect(s.smoke.items.length).toBeLessThanOrEqual(CAR_SMOKE);
      peak = Math.max(peak, Object.values(s).reduce((n, r) => n + r.items.length, 0));
      for (const r of Object.values(s)) r.clear();
      layoutCarFire(t, spot, 0, true, s);
      peakLow = Math.max(peakLow, Object.values(s).reduce((n, r) => n + r.items.length, 0));
    }
    expect(peak).toBeLessThanOrEqual(86);
    expect(peakLow).toBeLessThan(peak * 0.6);
  });

  it("flames follow the car's rectangle, not a circle (scaled to the car, turned with it)", () => {
    const s = sinks();
    const long = { ...spot, angle: 0, len: 4.5, wid: 2 };
    let maxAlong = 0;
    let maxAcross = 0;
    for (let t = 0; t < 2; t += 0.05) {
      s.flame.clear();
      layoutCarFire(t, long, 0, false, s);
      for (const f of s.flame.items) {
        maxAlong = Math.max(maxAlong, Math.abs(f.x));
        maxAcross = Math.max(maxAcross, Math.abs(f.y));
      }
    }
    expect(maxAlong).toBeGreaterThan(1.2);
    expect(maxAcross).toBeLessThan(maxAlong + 0.5);
  });
});

describe("Story 9.17: FS-A streams (AC 6)", () => {
  it("today's 16 ramp steps map to take A's 6 (white core → red-brown tips)", () => {
    expect(streamStepA(0)).toBe(0);
    expect(streamStepA(15)).toBe(5);
    for (let s = 1; s < 16; s++) expect(streamStepA(s)).toBeGreaterThanOrEqual(streamStepA(s - 1));
  });

  it("≤ 6 soot wisps per flamer, drifting off for 0.8 s after release, then none", () => {
    const r = new DrawRecorder();
    let most = 0;
    for (let t = 0; t <= 3; t += 0.01) {
      r.clear();
      layoutWisps(t, 0, 1.6, 4.8, 0, 1, 0, 6, 2, r);
      most = Math.max(most, r.items.length);
      if (t > 1.6 + 0.8) expect(r.items).toHaveLength(0);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(6);
    layoutWisps(0.1, 0, 1.6, 0, 0, 1, 0, 6, 2, NO_SINK);
  });
});
