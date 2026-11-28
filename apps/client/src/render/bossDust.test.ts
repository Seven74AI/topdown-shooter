import { describe, expect, it } from "vitest";
import { BOSS_DUST, BURST_EDGE_K, BURST_VISIBLE_U, BossDust } from "./bossDust";

/** Story 9.21 (BD-R, BD-G's geometry): the slam's fist bursts throw only the half away from the body, inside 4.2 m. */
describe("Story 9.21: the Behemoth's dust (BD-R)", () => {
  const R = 2;
  const fists = (rot: number): [number, number][] =>
    [-1, 1].map((sd) => {
      const lx = BOSS_DUST.fistAhead * R;
      const ly = sd * BOSS_DUST.fistSide * R;
      return [Math.cos(rot) * lx - Math.sin(rot) * ly, Math.sin(rot) * lx + Math.cos(rot) * ly];
    });

  it("every puff goes within ± 90° of outward, and no visible puff (at 0.7 of its life, edge 1.3 r) passes 4.2 m from the boss", () => {
    let n = 0;
    for (let seed = 0; seed < 60; seed++) {
      const d = new BossDust(48);
      d.emitted = seed * 37; // different hashes per sample
      for (const rot of [0, 1.1, 2.6, -2]) {
        d.clear();
        for (const [fx, fy] of fists(rot)) d.burstOut(BOSS_DUST.slamFists, 10 + fx, 20 + fy, 10, 20, 4.2);
        for (let i = 0; i < d.n; i++) {
          if ((d.life[i] as number) <= 0) continue;
          n++;
          const x = (d.x[i] as number) - 10;
          const y = (d.y[i] as number) - 20;
          const out = Math.atan2(y, x);
          const v = Math.atan2(d.vy[i] as number, d.vx[i] as number);
          let da = Math.abs(v - out) % (Math.PI * 2);
          if (da > Math.PI) da = Math.PI * 2 - da;
          expect(da).toBeLessThanOrEqual(Math.PI / 2 + 1e-6);
          const u = BURST_VISIBLE_U;
          const t = (d.life[i] as number) * u;
          const edge = (d.r[i] as number) * (1 + BOSS_DUST.grow * u) * BURST_EDGE_K;
          const sp = Math.hypot(d.vx[i] as number, d.vy[i] as number);
          if (sp > 0.2) expect(Math.hypot(x + (d.vx[i] as number) * t, y + (d.vy[i] as number) * t) + edge).toBeLessThanOrEqual(4.2 + 1e-6);
          expect(d.grit[i]).toBe(0);
        }
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it("9.15's counts, sizes and lives are kept (2 × 9 puffs, radius × 0.6–1.2, life × 0.7–1.2)", () => {
    const d = new BossDust(48);
    d.burstOut(BOSS_DUST.slamFists, 2.24, 1, 0, 0, 4.2);
    let live = 0;
    for (let i = 0; i < d.n; i++) {
      if ((d.life[i] as number) <= 0) continue;
      live++;
      expect(d.r[i]).toBeGreaterThanOrEqual(BOSS_DUST.slamFists.r * 0.6 - 1e-6);
      expect(d.r[i]).toBeLessThanOrEqual(BOSS_DUST.slamFists.r * 1.2 + 1e-6);
      expect(d.life[i]).toBeGreaterThanOrEqual(BOSS_DUST.slamFists.lifeS * 0.7 - 1e-6);
      expect(d.life[i]).toBeLessThanOrEqual(BOSS_DUST.slamFists.lifeS * 1.2 + 1e-6);
    }
    expect(live).toBe(BOSS_DUST.slamFists.n);
  });

  it("grit is flagged (drawn above the body), ground dust is not; a cleared pool forgets it", () => {
    const d = new BossDust(4);
    d.emit(0, 0, 0, 0, 0.1, 0.5, 0, true);
    d.emit(0, 0, 1, 0, 0.1, 0.5, 0);
    expect(Array.from(d.grit.slice(0, 2))).toEqual([1, 0]);
    d.clear();
    expect(Array.from(d.grit)).toEqual([0, 0, 0, 0]);
  });
});

import { BD, billowSize, skirtLook } from "./bossWarnLook";

/** Review L1 (Story 9.21): the 4.2 m cap holds for the puffs as drawn (stretched, never turned) and for the skirt. */
describe("Story 9.21 review L1: no visible dust past 4.2 m at any facing", () => {
  const R = 2;
  const facings = [0, Math.PI / 4, (3 * Math.PI) / 4, -Math.PI / 4, 1.1, 2.6];
  it("each billow's drawn half-extent (billowSize) at 0.7 of its life stays inside 4.2 m, 45° included", () => {
    const o = { w: 0, h: 0 };
    let n = 0;
    for (let seed = 0; seed < 40; seed++)
      for (const rot of facings) {
        const d = new BossDust(48);
        d.emitted = seed * 53;
        for (const sd of [-1, 1]) {
          const lx = BOSS_DUST.fistAhead * R;
          const ly = sd * BOSS_DUST.fistSide * R;
          d.burstOut(BOSS_DUST.slamFists, Math.cos(rot) * lx - Math.sin(rot) * ly, Math.sin(rot) * lx + Math.cos(rot) * ly, 0, 0, 4.2);
        }
        for (let i = 0; i < d.n; i++) {
          if ((d.life[i] as number) <= 0) continue;
          const vx = d.vx[i] as number;
          const vy = d.vy[i] as number;
          if (Math.hypot(vx, vy) <= 0.2 + 1e-9) continue; // at the speed floor: sits at the fist
          n++;
          const t = (d.life[i] as number) * BURST_VISIBLE_U;
          billowSize(2 * (d.r[i] as number) * (1 + BOSS_DUST.grow * BURST_VISIBLE_U), vx, vy, o);
          const x = (d.x[i] as number) + vx * t;
          const y = (d.y[i] as number) + vy * t;
          expect(Math.hypot(Math.abs(x) + o.w / 2, Math.abs(y) + o.h / 2)).toBeLessThanOrEqual(4.2 + 1e-6);
        }
      }
    expect(n).toBeGreaterThan(500);
  });

  it("the skirt from under each fist stays inside 4.2 m through its 0.4 s, at every facing", () => {
    const out = { x: 0, y: 0, w: 0, h: 0, alpha: 0 };
    for (const rot of facings)
      for (const sd of [-1, 1])
        for (let t = 0; t <= BD.skirtS; t += 0.02) {
          const lx = BOSS_DUST.fistAhead * R;
          const ly = sd * BOSS_DUST.fistSide * R;
          skirtLook(t, Math.cos(rot) * lx - Math.sin(rot) * ly, Math.sin(rot) * lx + Math.cos(rot) * ly, 0, 0, rot, sd, 4.2, out);
          expect(Math.hypot(Math.abs(out.x) + out.w / 2, Math.abs(out.y) + out.h / 2)).toBeLessThanOrEqual(4.2 + 1e-6);
          expect(out.w).toBeGreaterThan(0);
        }
  });
});
