/** Story 15.3: which way a running Looter takes, with walls round it and people in its way. */
import { describe, expect, it } from "vitest";
import { addBuildingAt, removeBuilding, type Building } from "../buildings/buildings";
import { BUILD_GRID_M, TICK_RATE_HZ } from "../config/constants";
import { worldDigest } from "../core/worldSnapshot";
import type { World } from "../core/world";
import { startRun } from "./looter";
import { balance, looterAt, run, type Rig } from "./looter.testkit";
import { flowCellCenterX, flowCellCenterY } from "./flowField";
import { wayOutStats } from "./wayOut";
import { killZombie, spawnZombie } from "./zombiePool";

const goal = (w: World): [number, number] => [flowCellCenterX(w.pathing.nav, w.pathing.wayOut.cell), flowCellCenterY(w.pathing.nav, w.pathing.wayOut.cell)];
/** A closed ring of wood round (20, 16.5): 3 × 4 m inside. */
const ring = (w: World): Building[] =>
  ([[18, 14, 0], [20, 14, 0], [18, 18.5, 0], [20, 18.5, 0], [18, 14.5, 1], [18, 16.5, 1], [21.5, 14.5, 1], [21.5, 16.5, 1]] as const).map(
    ([x, y, rot]) => addBuildingAt(w, { id: w.buildings.nextId, type: "wood_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: 200 }) as Building,
  );
const at = (r: Rig): [number, number] => [r.w.zombies.x[r.id] as number, r.w.zombies.y[r.id] as number];
const moved = (a: [number, number], b: [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("Story 15.3: its way out", () => {
  it("the spawn point farthest from every standing player; one who is down counts for nothing", () => {
    const far = (players: [number, number][], down = -1): [number, number] => {
      const r = looterAt(24, 16, players);
      if (down >= 0) r.players[down]!.status = "downed";
      startRun(r.w, r.id);
      return goal(r.w);
    };
    expect(far([[4, 4]])[0]).toBeGreaterThan(40);
    expect(far([[44, 28]])[0]).toBeLessThan(10);
    const both = far([[4, 16], [44, 16]]);
    expect(both[0]).toBeGreaterThan(10);
    expect(both[0]).toBeLessThan(38);
    expect(far([[4, 16], [44, 16]], 1)[0]).toBeGreaterThan(40);
  });

  it("closed in: it stands in the corner farthest from the player, breaks nothing, and leaves by the gap as soon as there is one", () => {
    const r = looterAt(20, 16.5, [[24, 13]]);
    const walls = ring(r.w);
    run(r.w, 5);
    startRun(r.w, r.id);
    run(r.w, 40);
    expect(r.w.pathing.wayOut.cornered).toBe(true);
    const corner = at(r);
    expect(corner[0]).toBeLessThan(20);
    expect(corner[1]).toBeGreaterThan(16.5);
    run(r.w, 40);
    expect(moved(corner, at(r))).toBeLessThan(0.05); // it stands, it doesn't run on the spot
    expect(walls.every((b) => b.hp === 200)).toBe(true);
    removeBuilding(r.w, (walls[7] as Building).id);
    run(r.w, 60);
    expect(r.w.pathing.wayOut.cornered).toBe(false);
    run(r.w, 120);
    expect(moved(corner, at(r))).toBeGreaterThan(10);
  });

  it("a wall put in its way while it runs: it goes round it", () => {
    const r = looterAt(24, 16, [[20, 16]]);
    startRun(r.w, r.id);
    run(r.w, 20);
    const [x, y] = at(r);
    const [gx, gy] = goal(r.w);
    const d = Math.hypot(gx - x, gy - y);
    const [wx, wy] = [x + ((gx - x) / d) * 3, y + ((gy - y) / d) * 3];
    for (const o of [-2, 0]) addBuildingAt(r.w, { id: r.w.buildings.nextId, type: "wood_barricade", ownerId: "p0", gx: Math.round((wx + o) / BUILD_GRID_M), gy: Math.round(wy / BUILD_GRID_M), rot: 0, hp: 200 });
    let slowest = Infinity;
    for (let i = 0; i < 6; i++) {
      const p = at(r);
      run(r.w, TICK_RATE_HZ);
      slowest = Math.min(slowest, moved(p, at(r)));
    }
    expect(slowest).toBeGreaterThan(1);
    expect(r.w.buildings.list.every((b) => b.hp === 200)).toBe(true);
  });

  it("someone stands in its way: it rounds them at full speed and never crosses them", () => {
    for (const side of [-0.4, -0.05, 0, 0.05, 0.4]) {
      const r = looterAt(24, 16, [[20, 16], [30, 16]]);
      startRun(r.w, r.id);
      run(r.w, 25);
      const [x, y] = at(r);
      const [px, py] = [r.w.zombies.prevX[r.id] as number, r.w.zombies.prevY[r.id] as number];
      const d = Math.hypot(x - px, y - py);
      const p = r.players[1]!;
      p.x = p.prevX = x + ((x - px) / d) * 2 - ((y - py) / d) * side;
      p.y = p.prevY = y + ((y - py) / d) * 2 + ((x - px) / d) * side;
      const gap = balance.zombies.types.looter!.radiusM + balance.player.radiusM;
      let slow = 0;
      for (let i = 0; i < 40; i++) {
        const q = at(r);
        run(r.w, 1);
        if (moved(q, at(r)) * TICK_RATE_HZ < 2) slow++;
        expect(moved(at(r), [p.x, p.y])).toBeGreaterThan(gap - 0.01);
      }
      expect(slow, `side ${side}`).toBeLessThanOrEqual(2);
    }
  });

  it("the same run twice gives the same digests, tick by tick", () => {
    const digests = (): number[] => {
      const r = looterAt(24, 16, [[20, 16]]);
      ring(r.w);
      startRun(r.w, r.id);
      return Array.from({ length: 60 }, () => (run(r.w, 4), worldDigest(r.w)));
    };
    const a = digests();
    expect(digests()).toEqual(a);
    expect(new Set(a).size).toBe(60);
  });
});

describe("Story 15.3: sneaking round what the horde would break (it stood at such a wall for good)", () => {
  const wall = (w: World, x: number, y: number, rot: number): Building =>
    addBuildingAt(w, { id: w.buildings.nextId, type: "wood_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: rot as 0 | 1, hp: 200 }) as Building;
  /** A wall right across the map at x = 22, open for 2 m at the far end only: a detour the horde doesn't take. */
  const across = (w: World): Building[] => Array.from({ length: Math.floor(w.map.heightM / 2) - 1 }, (_, i) => wall(w, 22, 2 + 2 * i, 1));

  it("it walks round by the open end and stops 3.5 m from the player; the Walker breaks its way through", () => {
    const r = looterAt(14, 26, [[29, 26]]);
    const walls = across(r.w);
    run(r.w, 35 * TICK_RATE_HZ);
    expect(moved(at(r), [29, 26])).toBeCloseTo(3.5, 1);
    expect(at(r)[0]).toBeGreaterThan(22.5); // on their side
    expect(walls.every((b) => b.hp === 200)).toBe(true);
    expect(r.w.pathing.wayOut.cell).toBe(-1); // its line is clear: the field is given back

    const c = looterAt(44, 4, [[29, 26]]);
    killZombie(c.w, c.id, null, "cheat");
    spawnZombie(c.w, "walker", 14, 26, true);
    const hit = across(c.w);
    run(c.w, 35 * TICK_RATE_HZ);
    expect(hit.some((b) => b.hp < 200)).toBe(true);
  });

  it("a player walled in all round: it goes to the nearest spot outside and stands still there", () => {
    const r = looterAt(10, 16, [[20, 16.5]]);
    const walls = ring(r.w);
    run(r.w, 15 * TICK_RATE_HZ);
    const a = at(r);
    expect(moved(a, [20, 16.5])).toBeLessThan(4.5);
    let most = 0;
    for (let k = 0; k < 100; k++) {
      run(r.w, 1);
      most = Math.max(most, moved(a, at(r)));
    }
    expect(most).toBeLessThan(0.05);
    expect(walls.every((b) => b.hp === 200)).toBe(true);
  });

  it("review L5: while the player and the walls stay it looks once; when either changes it looks again, and comes through a gap", () => {
    const r = looterAt(14, 26, [[29, 26]]);
    const walls = [wall(r.w, 22, 0, 1), ...across(r.w)]; // no way round at all
    const n0 = wayOutStats.sneaks;
    const searches = (seconds: number): number => (run(r.w, seconds * TICK_RATE_HZ), wayOutStats.sneaks - n0);
    expect(searches(15)).toBe(1);
    expect(r.w.pathing.wayOut.sneakTick).toBeGreaterThan(r.w.tick - 3); // still at it: it looks every half second
    expect(at(r)[0]).toBeGreaterThan(20.5); // at the wall, across from them
    const p = r.players[0]!;
    p.y = p.prevY = 26.2; // the same cell
    expect(searches(1)).toBe(1);
    p.y = p.prevY = 24.5;
    expect(searches(1)).toBe(2);
    wall(r.w, 40, 4, 0);
    expect(searches(1)).toBe(3);
    removeBuilding(r.w, walls[6]!.id);
    expect(searches(20)).toBeGreaterThan(3);
    expect(at(r)[0]).toBeGreaterThan(22.5);
    expect(moved(at(r), [p.x, p.y])).toBeCloseTo(3.5, 1);
  });

  it("starting to run on its way round, it leaves the players at once: the field it had is forgotten", () => {
    const r = looterAt(14, 26, [[29, 26]]);
    across(r.w);
    for (let k = 0; k < 400 && r.w.pathing.wayOut.sneakTick < 0; k++) run(r.w, 1);
    run(r.w, 20);
    expect(r.w.pathing.wayOut.sneakTick).toBeGreaterThan(0);
    const d0 = moved(at(r), [29, 26]);
    startRun(r.w, r.id);
    expect(r.w.pathing.wayOut.sneakTick).toBe(-1);
    expect(Math.hypot(goal(r.w)[0] - 29, goal(r.w)[1] - 26)).toBeGreaterThan(15);
    run(r.w, 60);
    expect(moved(at(r), [29, 26])).toBeGreaterThan(d0 + 3);
  });
});
