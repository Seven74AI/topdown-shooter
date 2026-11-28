import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, createWorld, loadBalance, spawnZombie } from "@topdown/shared";
import { PartSpec, PartsCore, type PartSample } from "./fxParts";
import { KillDirs, PendingKills, POOL, SawSwings, poolGeometry, seededTurn } from "./bloodFx";
import { BF, HT, breaksInHalves, litCorners, materialOf, muzzleShapeFor, printSide, splinterAngle, sweepSideM, tailLengthM, tailNowM } from "./gunFx";
import { anchorOrigin } from "./fxParts";
import type { FxFrame } from "./fx/fxKitCore";

/**
 * Story 9.16: the photoreal gunfire's pure parts (motion, blood bookkeeping, geometry) and the baked atlas's frames.
 * The views on a fake scene are in `gunfireViews.test.ts`; the baked atlas in `tools/checks/gunfireAtlas.test.ts`.
 */
const out = (): PartSample => ({ x: 0, y: 0, w: 0, h: 0, rot: 0, alpha: 0, frame: 0 });

describe("Story 9.16: fxParts (a part's motion, size, fade, frames)", () => {
  it("moves to its end offset (eased), throws an arc, grows, fades and steps its frames", () => {
    const c = new PartsCore(4);
    const s = new PartSpec();
    s.x = 1;
    s.y = 2;
    s.dx = 2;
    s.dy = 0;
    s.moveMs = 100;
    s.arcM = 0.5;
    s.w0 = 0.2;
    s.w1 = 0.6;
    s.h0 = 0.1;
    s.h1 = 0.3;
    s.growMs = 100;
    s.lifeMs = 300;
    s.alpha = 0.8;
    s.inMs = 20;
    s.outFrom = 100;
    s.outTo = 300;
    s.stepMs = 50;
    const i = c.spawn(s, 1000);
    const o = out();
    c.sample(i, 1000, o);
    expect([o.x, o.y, o.alpha, o.frame]).toEqual([1, 2, 0, 0]);
    expect(o.w).toBeCloseTo(0.2, 6);
    c.sample(i, 1050, o);
    expect(o.x).toBeCloseTo(1 + 2 * 0.75, 6); // easeOut(0.5) = 0.75
    expect(o.y).toBeCloseTo(2 - 0.5, 6); // the top of the throw
    expect(o.alpha).toBeCloseTo(0.8, 6);
    expect(o.frame).toBe(1);
    c.sample(i, 1100, o);
    expect([o.x, o.y, o.w, o.h]).toEqual([3, 2, expect.closeTo(0.6, 6), expect.closeTo(0.3, 6)]);
    c.sample(i, 1200, o);
    expect(o.alpha).toBeCloseTo(0.4, 6); // half the fade
    expect(c.done(i, 1299)).toBe(false);
    expect(c.done(i, 1300)).toBe(true);
  });

  it("a delay hides it; a second fade dries a gloss to its floor; extend keeps it alive", () => {
    const c = new PartsCore(2);
    const s = new PartSpec();
    s.delayMs = 40;
    s.lifeMs = 5000;
    s.outTo = 0;
    s.out2From = 800;
    s.out2To = 5000;
    const i = c.spawn(s, 0);
    const o = out();
    expect(c.sample(i, 39, o).alpha).toBe(0);
    expect(c.sample(i, 41, o).alpha).toBe(1);
    expect(c.sample(i, 2900, o).alpha).toBeCloseTo(0.5, 6);
    c.extend(i, 4000, 3000);
    expect(c.done(i, 6999)).toBe(false);
    expect(c.done(i, 7000)).toBe(true);
  });

  it("an orbit rides the arc (ML-A's glint at 0.9 R) and the pool reuses the oldest part when full", () => {
    const c = new PartsCore(2);
    const s = new PartSpec();
    s.orbitR = 2;
    s.orbitA0 = 0;
    s.orbitDA = Math.PI / 2;
    s.moveMs = 100;
    s.ease = false;
    const a = c.spawn(s, 0);
    const o = out();
    c.sample(a, 100, o);
    expect(o.x).toBeCloseTo(0, 6);
    expect(o.y).toBeCloseTo(2, 6);
    c.sample(a, 50, o);
    expect(Math.hypot(o.x, o.y)).toBeCloseTo(2, 6);
    const b = c.spawn(s, 10);
    const again = c.spawn(s, 20);
    expect(again).toBe(a); // the oldest
    expect(c.live).toBe(2);
    expect(b).not.toBe(a);
  });
});

describe("Story 9.16: the kill direction without a wire change (CC-B1, B1)", () => {
  it("a hit then its kill in the same frame → the hit's direction; another frame → none; reset forgets", () => {
    const k = new KillDirs(8);
    const v = { x: 0, y: 0 };
    k.hit(3, 0, -2, 7);
    expect(k.dirOf(3, 7, v)).toBe(true);
    expect([v.x, v.y]).toEqual([0, -1]);
    expect(k.dirOf(3, 8, v)).toBe(false); // a trap kill a frame later: no direction
    k.reset(3);
    expect(k.dirOf(3, 7, v)).toBe(false); // slot reused: a new zombie inherits nothing
    k.hit(99, 1, 0, 7); // a bad id is ignored
    k.hit(2, 0, 0, 7); // a zero direction too
    expect(k.dirOf(2, 7, v)).toBe(false);
  });

  it("a quiet Chainsaw kill takes the swing that reaches it; outside the sector or range it doesn't", () => {
    const sw = new SawSwings();
    sw.add(10, 10, 0, -1, 1.5, 60, 0.6);
    const v = { x: 0, y: 0 };
    expect(sw.match(10.2, 9, v)).toBe(true);
    expect([v.x, v.y]).toEqual([0, -1]);
    expect(sw.match(10, 12, v)).toBe(false); // behind the wielder
    expect(sw.match(10, 7, v)).toBe(false); // past range + slack (2.1 m)
    sw.clear();
    expect(sw.match(10.2, 9, v)).toBe(false);
  });

  it("other kills take a seeded turn: a unit vector, the same for the same slot and count", () => {
    const a = seededTurn(5, 2, { x: 0, y: 0 });
    const b = seededTurn(5, 2, { x: 0, y: 0 });
    const c = seededTurn(6, 2, { x: 0, y: 0 });
    expect(Math.hypot(a.x, a.y)).toBeCloseTo(1, 6);
    expect(b).toEqual(a);
    expect(c).not.toEqual(a);
    const p = new PendingKills(1);
    expect(p.add(1, 0, 0, 0.35, true)).toBe(true);
    expect(p.add(2, 0, 0, 0.35, false)).toBe(false); // full: drawn at once
  });

  it("BL-G pool: 1.3× longer along the shot, 0.12 m past the centre, sized × radius / 0.35", () => {
    const g = poolGeometry(10, 10, 1, 0, 0.35, { x: 0, y: 0, along: 0, across: 0 });
    expect(g.along / g.across).toBeCloseTo(1.15 / 0.88, 6);
    expect(g.along / g.across).toBeGreaterThan(1.29);
    expect(g.x).toBeCloseTo(10.12, 6);
    expect(g.y).toBe(10);
    const brute = poolGeometry(0, 0, 0, 1, 0.6, { x: 0, y: 0, along: 0, across: 0 });
    expect(brute.along).toBeCloseTo(POOL.sizeM * POOL.along * (0.6 / 0.35), 6);
    expect(brute.y).toBeCloseTo(0.12, 6); // downrange (0, 1)
  });
});

describe("Story 9.16: gunfire geometry (TR-G, BT-G, BF-G, MZ-A, HT-G, ML-A)", () => {
  it("TR-G tail = one frame's travel (speed / 60): guns 1 m, the turret 0.67 m; it never starts behind the muzzle", () => {
    expect(tailLengthM(60)).toBe(1);
    expect(tailLengthM(40)).toBeCloseTo(0.667, 3);
    expect(tailNowM(60, 0)).toBe(0);
    expect(tailNowM(60, 0.4)).toBeCloseTo(0.4, 6);
    expect(tailNowM(40, 3)).toBeCloseTo(0.667, 3);
  });

  it("BT-G prints alternate left / right on the step counter", () => {
    const sides = [1, 2, 3, 4, 5, 6].map(printSide);
    expect(sides).toEqual([-1, 1, -1, 1, -1, 1]);
  });

  it("BF-G splinters leave only through the long faces (±35° of the face normal, never along the length)", () => {
    for (let k = 0; k <= 100; k++) {
      const r = k / 100.0001;
      for (const face of [1, -1] as const) {
        const a = splinterAngle(face, r);
        const off = Math.abs(a - (face * Math.PI) / 2);
        expect(off).toBeLessThanOrEqual(BF.splinterHalf + 1e-9);
        expect(BF.splinterHalf).toBeLessThan((35.5 * Math.PI) / 180);
        expect(Math.sign(Math.sin(a))).toBe(face); // out of that face
        expect(Math.abs(Math.cos(a))).toBeLessThan(Math.cos((50 * Math.PI) / 180)); // never along the length
      }
    }
    expect(BF.wreckStayMs).toBe(4000);
    expect(materialOf("metal_barricade")).toBe("metal");
    expect(materialOf("wood_barricade")).toBe("wood");
    expect(materialOf("auto_turret")).toBe("metal");
    expect(breaksInHalves("auto_turret")).toBe(false);
    expect(breaksInHalves("metal_barricade")).toBe(false); // metal pieces only (the halves are wood)
    expect(breaksInHalves("wood_barricade")).toBe(true);
  });

  it("MZ-A: the SMG, hunting rifle and turret get their own gun's shape", () => {
    expect(muzzleShapeFor("smg")).toBe("pistol");
    expect(muzzleShapeFor("hunting_rifle")).toBe("rifle");
    expect(muzzleShapeFor("assault_rifle")).toBe("rifle");
    expect(muzzleShapeFor("shotgun")).toBe("shotgun");
  });

  it("HT-G lit flash: brighter on the corners facing the shooter, whatever the picture's turn", () => {
    const c = new Int32Array(4);
    const g = (v: number): number => v & 255;
    // picture unturned, shot going +x (from the left): the left corners (0 tl, 2 bl) are the entry side
    litCorners(0, 1, 0, c);
    expect(g(c[0] as number)).toBeGreaterThan(g(c[1] as number));
    expect(g(c[2] as number)).toBeGreaterThan(g(c[3] as number));
    expect(g(c[0] as number)).toBeLessThanOrEqual(HT.front);
    // picture turned 180°: the same shot now enters by its right corners
    litCorners(Math.PI, 1, 0, c);
    expect(g(c[1] as number)).toBeGreaterThan(g(c[0] as number));
    // the far side never goes below `back`
    for (const v of c) expect(g(v)).toBeGreaterThanOrEqual(HT.back);
  });

  it("anchorOrigin puts a cropped frame's anchor where the full picture's is", () => {
    const f: FxFrame = { x: 0, y: 0, w: 40, h: 20, ox: 10, oy: 5, sw: 64, sh: 32 };
    const o = anchorOrigin(f, 1, 0.5, { x: 0, y: 0 });
    expect(10 + o.x * 40).toBeCloseTo(64, 6);
    expect(5 + o.y * 20).toBeCloseTo(16, 6);
    expect(sweepSideM(1.8)).toBeCloseTo(148 / 40, 6);
  });
});

describe("Story 9.16: a real zombie type's radius sizes the pool", () => {
  it("balance radii: Walker 0.35, Bloater 0.5, Brute 0.6", () => {
    const b = loadBalance();
    const w = createWorld({ balance: b, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
    expect(spawnZombie(w, "walker", 10, 10)).toBeGreaterThanOrEqual(0);
    expect(b.zombies.types.walker?.radiusM).toBe(0.35);
    expect(b.zombies.types.bloater?.radiusM).toBe(0.5);
    expect(b.zombies.types.brute?.radiusM).toBe(0.6);
  });
});
