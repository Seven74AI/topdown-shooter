import { describe, expect, it } from "vitest";
import { ZOMBIE_TYPES, loadBalance } from "@topdown/shared";
import { ABOVE_M, BADGE_M, BOSS_ICON_SCALE, DOWNED_LABEL_LIFT_M, OUT_MS, POP_MS, STACK_M, StatusIconPlan, pickZombieIcons, zombieKey, type PlanBody } from "./statusIconPlan";
import { NO_RING, STATUS, STATUS_COUNT } from "./statusModel";

/** Story 9.22 (AC 2, 4): the icon plan (placement, order, pop and fade) and the zombie cap. */
const balance = loadBalance();

function body(mask: number, left: number[] = [], total: number[] = []): PlanBody {
  const l = new Int32Array(STATUS_COUNT).fill(NO_RING);
  const t = new Int32Array(STATUS_COUNT);
  left.forEach((v, i) => (l[i] = v));
  total.forEach((v, i) => (t[i] = v));
  return { key: 0, mask, left: l, total: t, base: 0, revive: 0, x: 10, y: 20, radiusM: 0.4, scale: 1, lift: 0, alphaK: 1 };
}
const bit = (...s: number[]) => s.reduce((m, x) => m | (1 << x), 0);

describe("status icon plan: placement and order (Story 9.22 AC 2)", () => {
  it("a row north of the body, 0.3 m over its edge, centred, 0.62 m apart, max 3 in priority order", () => {
    const p = new StatusIconPlan(16, 30);
    p.begin();
    p.body(body(bit(STATUS.HEALING, STATUS.SLOWED, STATUS.BURNING, STATUS.PROTECTED)), 1000, 0);
    expect(p.count).toBe(3);
    expect([...p.status.slice(0, 3)]).toEqual([STATUS.BURNING, STATUS.SLOWED, STATUS.PROTECTED]);
    const y = 20 - (0.4 + ABOVE_M + BADGE_M / 2);
    for (let i = 0; i < 3; i++) expect(p.y[i]).toBeCloseTo(y, 5);
    expect([p.x[0], p.x[1], p.x[2]].map((v) => +(v as number).toFixed(3))).toEqual([10 - STACK_M, 10, 10 + STACK_M].map((v) => +v.toFixed(3)));
  });

  it("the Behemoth × 1.5 (above, wider); a downed survivor's row clears the HUD countdown", () => {
    const p = new StatusIconPlan(16, 30);
    p.begin();
    const b = { ...body(bit(STATUS.STUNNED), [0, 0, 0, 0, 30], [0, 0, 0, 0, 40]), radiusM: 3, scale: BOSS_ICON_SCALE, key: 8 };
    p.body(b, 1000, 0);
    expect(p.scale[0]).toBe(1.5);
    expect(p.y[0]).toBeCloseTo(20 - (3 + ABOVE_M * 1.5 + (BADGE_M * 1.5) / 2), 5);
    p.begin();
    p.body({ ...body(bit(STATUS.DOWNED), [300], [400]), lift: DOWNED_LABEL_LIFT_M, key: 1 }, 1000, 0);
    expect(p.y[0]).toBeCloseTo(20 - (0.4 + DOWNED_LABEL_LIFT_M + ABOVE_M + BADGE_M / 2), 5);
  });

  it("pops in over 0.12 s; a zone status fades 0.15 s after it ends, keeping its seat; then the row re-centres", () => {
    const p = new StatusIconPlan(16, 30);
    const b = body(bit(STATUS.ACID, STATUS.SLOWED), [0, 0, NO_RING, NO_RING]);
    p.begin();
    p.body(b, 1000, 0);
    expect(p.pop[0]).toBe(0);
    p.begin();
    p.body(b, 1000 + POP_MS / 2, 0);
    expect(p.pop[0]).toBeCloseTo(0.5, 5);
    p.begin();
    p.body(b, 1000 + POP_MS, 0);
    expect(p.pop[0]).toBe(1);
    b.mask = bit(STATUS.SLOWED); // left the acid
    p.begin();
    p.body(b, 2000, 0);
    expect(p.count, "acid fading, still in its seat").toBe(2);
    expect(p.status[0]).toBe(STATUS.ACID);
    expect(p.alpha[0]).toBe(1);
    p.begin();
    p.body(b, 2000 + OUT_MS / 2, 0);
    expect(p.alpha[0]).toBeCloseTo(0.5, 5);
    p.begin();
    p.body(b, 2000 + OUT_MS, 0);
    expect(p.count).toBe(1);
    expect(p.x[0], "re-centred").toBeCloseTo(10, 5);
  });

  it("a timed status fades over its last 0.15 s and does not fade again when it runs out; the ring drains", () => {
    const p = new StatusIconPlan(16, 30);
    const b = body(bit(STATUS.TRAPPED), [0, 0, 0, 0, 0, 60], [0, 0, 0, 0, 0, 60]);
    p.begin();
    p.body(b, 1000, 0);
    expect(p.ring[0]).toBe(1);
    (b.left as Int32Array)[STATUS.TRAPPED] = 30;
    p.begin();
    p.body(b, 1500, 0);
    expect(p.ring[0]).toBe(0.5);
    expect(p.alpha[0]).toBe(1);
    (b.left as Int32Array)[STATUS.TRAPPED] = 2; // 100 ms left
    p.begin();
    p.body(b, 2000, 0);
    expect(p.alpha[0]).toBeCloseTo(100 / OUT_MS, 5);
    b.mask = 0;
    p.begin();
    p.body(b, 2100, 0);
    expect(p.count, "ran out: already faded, gone").toBe(0);
  });

  it("`forget` drops a body's icons at once (no fade): out of the cap", () => {
    const p = new StatusIconPlan(16, 30);
    const b = { ...body(bit(STATUS.BURNING), [40], [60]), key: zombieKey(3) };
    p.begin();
    p.body(b, 1000, 0);
    p.forget(zombieKey(3));
    b.mask = 0;
    p.begin();
    p.body(b, 1010, 0);
    expect(p.count).toBe(0);
  });
});

describe("zombie icon cap (Story 9.22 AC 4)", () => {
  const T = (t: string) => ZOMBIE_TYPES.indexOf(t as (typeof ZOMBIE_TYPES)[number]);
  function crowd(n: number, hidden: Set<number> = new Set()) {
    const ids = new Int32Array(n);
    const type = new Uint8Array(n);
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const mask = new Uint8Array(n);
    const order = ["walker", "crawler", "runner", "brute", "bloater", "spitter", "walker", "runner"];
    for (let i = 0; i < n; i++) {
      ids[i] = i;
      type[i] = T(order[i % order.length] as string);
      xs[i] = 50 + ((i * 37) % 40) - 20;
      ys[i] = 50 + ((i * 53) % 30) - 15;
      mask[i] = 1 << STATUS.BURNING;
    }
    return { ids, type, xs, ys, mask, drawn: (id: number) => !hidden.has(id) };
  }

  it("40 burning zombies of mixed types → exactly 24: Brutes / Bloaters / Spitters first, then Runners, then the nearest Walkers / Crawlers", () => {
    const c = crowd(40);
    const chosen = new Uint8Array(40);
    const n = pickZombieIcons(c.ids, 40, c.type, c.xs, c.ys, c.mask, c.drawn, 50, 50, balance.controls.fx.maxZombieStatusIcons, chosen, new Int32Array(24), new Float64Array(24));
    expect(balance.controls.fx.maxZombieStatusIcons).toBe(24);
    expect(n).toBe(24);
    expect(chosen.reduce((a, b) => a + b, 0)).toBe(24);
    const imp = (i: number) => (["brute", "bloater", "spitter"].includes(ZOMBIE_TYPES[c.type[i] as number] as string) ? 2 : ZOMBIE_TYPES[c.type[i] as number] === "runner" ? 1 : 0);
    for (let i = 0; i < 40; i++) if (imp(i) === 2) expect(chosen[i], `big ${i}`).toBe(1); // all 15 big ones in
    let runners = 0;
    for (let i = 0; i < 40; i++) {
      if (imp(i) === 1) runners += chosen[i] as number;
      if (imp(i) === 0) expect(chosen[i], `walker / crawler ${i}`).toBe(0);
    }
    expect(runners, "the 9 seats left go to Runners (the nearest 9 of 10)").toBe(9);
  });

  it("the walkers that get a seat are the nearest; 12 with ?fx=low; hidden zombies none; no status, no seat", () => {
    const c = crowd(16); // 6 big, 4 runners, 6 walkers/crawlers
    const chosen = new Uint8Array(16);
    const n = pickZombieIcons(c.ids, 16, c.type, c.xs, c.ys, c.mask, c.drawn, 50, 50, 12, chosen, new Int32Array(12), new Float64Array(12));
    expect(n).toBe(12);
    const small: number[] = [];
    for (let i = 0; i < 16; i++) if (["walker", "crawler"].includes(ZOMBIE_TYPES[c.type[i] as number] as string)) small.push(i);
    const d = (i: number) => Math.hypot((c.xs[i] as number) - 50, (c.ys[i] as number) - 50);
    small.sort((a, b) => d(a) - d(b));
    expect(small.slice(0, 2).every((i) => chosen[i] === 1)).toBe(true);
    expect(small.slice(2).every((i) => chosen[i] === 0)).toBe(true);
    // hidden (fog / not drawn) and status-less zombies never get a seat
    const h = crowd(16, new Set([3, 4]));
    h.mask[5] = 0;
    pickZombieIcons(h.ids, 16, h.type, h.xs, h.ys, h.mask, h.drawn, 50, 50, 24, chosen, new Int32Array(24), new Float64Array(24));
    expect([chosen[3], chosen[4], chosen[5]]).toEqual([0, 0, 0]);
    expect(chosen.reduce((a, b) => a + b, 0)).toBe(13);
  });

  it("review L1: a stale seat on a dead (or reused) slot is cleared by the next pick", () => {
    const c = crowd(8);
    const chosen = new Uint8Array(16);
    chosen[12] = 1; // slot 12: picked once, died, not in the alive list now
    pickZombieIcons(c.ids, 8, c.type, c.xs, c.ys, c.mask, c.drawn, 50, 50, 24, chosen, new Int32Array(24), new Float64Array(24));
    expect(chosen[12]).toBe(0);
  });
});

describe("status icon plan: fade keeps the loop (review L3)", () => {
  it("a fading icon's loop clock carries on (no jump back to its first frame)", () => {
    const p = new StatusIconPlan(16, 30);
    const b = body(bit(STATUS.HEALING));
    p.begin();
    p.body(b, 1000, 0);
    p.begin();
    p.body(b, 1500, 0);
    expect(p.ageS[0]).toBeCloseTo(0.5, 5);
    b.mask = 0; // left the station's reach
    p.begin();
    p.body(b, 1550, 0);
    expect(p.count).toBe(1);
    expect(p.ageS[0]).toBeCloseTo(0.55, 5);
  });
});

