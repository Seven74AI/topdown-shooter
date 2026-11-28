import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { DustPool, PD_ALONG, TabPool, THUD_CHIP_REST_S, THUD_LIFE_S, THUD_SHADOW_S, ThudPool } from "./placeFxPools";
import { DROP_FROM_M, DUST_ALPHA, DUST_LIFE_S, DUST_PER_PUFF, TAB_LIFE_MS } from "./placeFeel";

const fx = loadBalance().controls.fx;

describe("Story 5.23: the dust pool (AC 2, 5; brief 12)", () => {
  it("a puff is 8 particles on the footprint's edge flying outward; gone after 0.4 s", () => {
    const d = new DustPool(fx.maxPlaceDust);
    expect(d.cap).toBe(64);
    d.puff(10, 10, 12, 10.5, 7);
    expect(d.live).toBe(DUST_PER_PUFF);
    for (let i = 0; i < DUST_PER_PUFF; i++) {
      const x = d.x[i] as number;
      const y = d.y[i] as number;
      const onEdge = Math.abs(x - 10) < 1e-4 || Math.abs(x - 12) < 1e-4 || Math.abs(y - 10) < 1e-4 || Math.abs(y - 10.5) < 1e-4;
      expect(onEdge).toBe(true);
      expect(d.alpha(i)).toBeCloseTo(DUST_ALPHA, 6);
    }
    const x0 = Array.from(d.x.slice(0, DUST_PER_PUFF));
    d.step(0.1);
    // outward: every particle moved away from the centre (11, 10.25)
    for (let i = 0; i < DUST_PER_PUFF; i++) {
      const before = Math.hypot((x0[i] as number) - 11, 0);
      expect(Math.hypot((d.x[i] as number) - 11, (d.y[i] as number) - 10.25)).toBeGreaterThan(Math.min(before, 0.25));
    }
    expect(d.step(DUST_LIFE_S)).toBe(0);
    expect(d.live).toBe(0);
  });

  it("capped: a 9th puff reuses the oldest (never more than the cap alive)", () => {
    const d = new DustPool(fx.maxPlaceDust);
    for (let k = 0; k < 9; k++) d.puff(k, 0, k + 1, 1, k);
    expect(d.live).toBe(64);
    expect(d.x[0]).toBeGreaterThanOrEqual(8); // slot 0 now belongs to the 9th puff (x in [8, 9])
    expect(d.step(0.01)).toBe(64);
  });
});

describe("Story 5.23: owner tabs and drops (AC 2, 4)", () => {
  it("a tab lasts 3 s from the placement (a stale one only for what is left); a stale one doesn't drop", () => {
    const t = new TabPool(fx.maxOwnerTabs);
    t.add(5, 1, 2, 0xff0000, 1000, 0, true);
    t.add(6, 3, 4, 0x00ff00, 1000, 2500, false); // 2.5 s old
    t.add(7, 3, 4, 0x00ff00, 1000, TAB_LIFE_MS, false); // too old: no tab
    expect(t.prune(1000)).toBe(2);
    expect(t.dropOf(5, 1000)).toBeCloseTo(DROP_FROM_M, 9);
    expect(t.dropOf(6, 1000)).toBe(0);
    expect(t.dropping(1000)).toBe(true);
    expect(t.dropping(1200)).toBe(false);
    expect(t.prune(1600)).toBe(1); // 6 gone after its last 0.5 s
    expect(t.prune(4000)).toBe(0);
    expect(t.indexOf(5)).toBe(-1);
  });

  it("capped: the 13th reuses the oldest; the same id refreshes in place; clear (a wave) hides all", () => {
    const t = new TabPool(fx.maxOwnerTabs);
    for (let i = 0; i < 13; i++) t.add(100 + i, 0, 0, 1, 0, 0, true);
    expect(t.indexOf(100)).toBe(-1);
    expect(t.indexOf(112)).toBe(0);
    t.add(112, 5, 5, 2, 50, 0, true);
    expect(t.prune(50)).toBe(12);
    expect(t.minX[0]).toBe(5);
    t.clear();
    expect(t.prune(60)).toBe(0);
  });

  it("a placement already older than 3 s (a woken tab) takes no slot: a full pool keeps every live tab", () => {
    const t = new TabPool(fx.maxOwnerTabs);
    for (let i = 0; i < t.cap; i++) t.add(200 + i, 0, 0, 1, 0, 0, true);
    t.add(999, 0, 0, 1, 0, TAB_LIFE_MS + 500, false);
    expect([t.indexOf(200), t.indexOf(999), t.prune(0)]).toEqual([0, -1, t.cap]);
  });
});

describe("Story 5.23 (review L3): a removed building drops its tab", () => {
  it("dropped once seen and gone; a tab whose building hasn't arrived yet (online) stays", () => {
    const t = new TabPool(fx.maxOwnerTabs);
    t.add(1, 0, 0, 1, 0, 0, true);
    t.add(2, 0, 0, 1, 0, 0, true);
    const world = new Set([1]);
    t.dropMissing((id) => world.has(id));
    expect([t.indexOf(1), t.indexOf(2) >= 0]).toEqual([0, true]); // 2 not seen yet: kept
    world.add(2);
    t.dropMissing((id) => world.has(id));
    world.delete(1); // sold / destroyed
    t.dropMissing((id) => world.has(id));
    expect([t.indexOf(1), t.indexOf(2) >= 0]).toEqual([-1, true]);
  });
});

describe("Story 5.23 (re-review nit): a reused slot forgets the old building's 'seen'", () => {
  it("full pool, every tab seen; a new tab over the wrapped slot whose building hasn't arrived yet survives dropMissing", () => {
    const t = new TabPool(fx.maxOwnerTabs);
    for (let i = 0; i < t.cap; i++) t.add(300 + i, 0, 0, 1, 0, 0, true);
    t.dropMissing(() => true); // all seen in the World
    t.add(999, 0, 0, 1, 10, 0, true); // takes slot 0 (the oldest); 999 isn't in the World yet (online)
    t.dropMissing((id) => id !== 999);
    expect(t.indexOf(999)).toBe(0);
  });
});

describe("Story 9.20: PD-G edge dust and the thud (AC 5)", () => {
  /** Particles of the last puff, grouped by the edge they left from. */
  const sides = (d: DustPool) => {
    const out: Record<string, { x: number; y: number }[]> = { n: [], s: [], w: [], e: [] };
    for (let i = 0; i < d.cap; i++) {
      if ((d.age[i] as number) >= DUST_LIFE_S) continue;
      const k = d.ny[i] === -1 ? "n" : d.ny[i] === 1 ? "s" : d.nx[i] === -1 ? "w" : "e";
      out[k]?.push({ x: d.x[i] as number, y: d.y[i] as number });
    }
    return out;
  };

  it("3 puffs per long side, 1 per short side, each ON its edge, moving out along the normal (none from corners or inside)", () => {
    const d = new DustPool(64, true);
    d.puff(10, 20, 12, 21, 3); // a 2 × 1 m barricade: x sides are long
    const s = sides(d);
    expect(s.n?.length).toBe(3);
    expect(s.s?.length).toBe(3);
    expect(s.w?.length).toBe(1);
    expect(s.e?.length).toBe(1);
    for (const p of s.n ?? []) expect(p.y).toBe(20);
    for (const p of s.s ?? []) expect(p.y).toBe(21);
    expect((s.n ?? []).map((p) => +(p.x - 11).toFixed(4)).sort((a, b) => a - b)).toEqual(PD_ALONG.map((f) => +(f * 2).toFixed(4)));
    expect(s.w?.[0]).toEqual({ x: 10, y: 20.5 });
    expect(s.e?.[0]).toEqual({ x: 12, y: 20.5 });
    // they move along their normal only, slowing to a stop by 0.4 s
    const before = sides(d);
    d.step(0.2);
    const after = sides(d);
    expect((after.n?.[0]?.y as number) < (before.n?.[0]?.y as number)).toBe(true);
    expect(after.n?.[0]?.x).toBe(before.n?.[0]?.x);
    expect((after.e?.[0]?.x as number) > 12).toBe(true);
    d.step(0.21);
    expect(d.live).toBe(0);
  });

  it("a tall footprint turns the pattern (its y sides are long); ?fx=low emits 4, one from each edge's middle", () => {
    const d = new DustPool(64, true);
    d.puff(0, 0, 1, 3, 1);
    const s = sides(d);
    expect([s.n?.length, s.s?.length, s.w?.length, s.e?.length]).toEqual([1, 1, 3, 3]);
    const low = new DustPool(32, true, true);
    low.puff(0, 0, 2, 1, 1);
    const l = sides(low);
    expect([l.n?.length, l.s?.length, l.w?.length, l.e?.length]).toEqual([1, 1, 1, 1]);
    expect(l.n?.[0]).toEqual({ x: 1, y: 0 });
  });

  it("the thud: the contact shadow relaxes in 0.25 s; 2 chips skip out from the long sides' middles and rest by 0.35 s", () => {
    const t = new ThudPool(8);
    t.add(10, 20, 12, 21);
    expect(t.shadowAlpha(0)).toBeCloseTo(0.28);
    const c = { x: 0, y: 0, alpha: 0 };
    expect(t.chip(0, 0, c)).toBe(true);
    expect(c.y).toBeCloseTo(20); // on the north edge
    expect(t.chip(0, 1, c)).toBe(true);
    expect(c.y).toBeCloseTo(21);
    t.step(THUD_SHADOW_S);
    expect(t.shadowAlpha(0)).toBe(0);
    t.step(THUD_CHIP_REST_S - THUD_SHADOW_S);
    t.chip(0, 0, c);
    const rest = { ...c };
    t.step(0.05);
    t.chip(0, 0, c);
    expect(c.x).toBeCloseTo(rest.x);
    expect(c.y).toBeCloseTo(rest.y); // resting
    expect(c.y).toBeLessThan(20 - 0.3); // out from the edge
    expect(c.alpha).toBeLessThan(1);
    t.step(THUD_LIFE_S);
    expect(t.chip(0, 0, c)).toBe(false);
    expect(t.step(0.01)).toBe(0);
  });
});
