/** Story 15.3 review: the guards no test noticed the loss of, and how the wave ends with a Looter in it. */
import { describe, expect, it } from "vitest";
import { addBuildingAt, type Building } from "../buildings/buildings";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { ticksFor } from "../core/time";
import { createWorld, step, type World } from "../core/world";
import type { DistrictMap } from "../map/districtMap";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { holdPlayer } from "../player/hold";
import { addPlayer, removePlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { flowCellAt, flowCellCenterX, flowCellCenterY } from "./flowField";
import { bagTotal, looterStats, startRun } from "./looter";
import { S, balance, killAt, looterAt, of, run } from "./looter.testkit";
import { roundTo, sneakRound } from "./wayOut";
import { killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE } from "./zombieTypes";

const still = { zombies: () => {} };
const wood = (w: World, x: number, y: number, rot: 0 | 1): Building =>
  addBuildingAt(w, { id: w.buildings.nextId, type: "wood_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: 200 }) as Building;
const goal = (w: World): [number, number] => [flowCellCenterX(w.pathing.nav, w.pathing.wayOut.cell), flowCellCenterY(w.pathing.nav, w.pathing.wayOut.cell)];

/** A real wave with everything of it spawned and killed: what is spawned now is what is left of it. */
function lastOnes(types: ("walker" | "looter")[], at: [number, number] = [40, 16]): { w: World; ids: number[] } {
  const w = createWorld({ balance, seed: 3 });
  addPlayer(w, "p0", 24, 16).hp = 1e9;
  startBuild(w);
  startWave(w);
  for (let i = 0; i < 4000 && w.waves.queued > 0; i++) {
    step(w, TICK_DT_S);
    for (let k = w.zombies.aliveCount - 1; k >= 0; k--) killZombie(w, w.zombies.aliveIds[k] as number, null, "cheat");
  }
  expect([w.run.phase, w.waves.queued]).toEqual(["wave", 0]);
  w.waves.rushing = false;
  return { w, ids: types.map((t, i) => spawnZombie(w, t, at[0] + (t === "looter" ? 0 : i * 0.8), at[1], true)) };
}

describe("review: it runs once", () => {
  it("its bag filling up while it runs, and the wave's last ones, don't give it 12 s more", () => {
    const r = looterAt(24, 16, [[20, 16]]);
    const runs = looterStats.runs;
    startRun(r.w, r.id);
    run(r.w, 40);
    for (let i = 0; i < 3; i++) killAt(r.w, "brute", r.w.zombies.x[r.id] as number, r.w.zombies.y[r.id] as number, "p0");
    run(r.w, 1);
    expect(bagTotal(r.w, r.id)).toBe(S.bagMax);
    expect(r.w.zombies.spitTicks[r.id]).toBe(ticksFor(S.goneS) - 41);
    startRun(r.w, r.id); // what the wave director does when the last ones rush
    run(r.w, 1);
    expect(r.w.zombies.spitTicks[r.id]).toBe(ticksFor(S.goneS) - 42);
    expect(looterStats.runs - runs).toBe(1);
    run(r.w, ticksFor(S.goneS) - 42);
    expect(of(r.ev, "looter.escaped")).toHaveLength(1);
  });
});

describe("review: whose kills it takes", () => {
  it("one held (a turret of theirs) is robbed like the others; one who left for good has no pay to take", () => {
    for (const how of ["here", "held", "left"] as const) {
      const r = looterAt(20, 16, [[10, 10], [10, 12]], still);
      if (how === "held") expect(holdPlayer(r.w, "p0")).toBe(true);
      if (how === "left") removePlayer(r.w, "p0");
      killAt(r.w, "brute", 21, 16, "p0", [], 7);
      run(r.w, 1);
      expect(bagTotal(r.w, r.id), how).toBe(how === "left" ? 0 : 12);
      expect(of(r.ev, "looter.stole"), how).toHaveLength(how === "left" ? 0 : 1);
    }
  });
});

describe("review: where it stops and where it goes", () => {
  it("its last step ends at 3.5 m, wherever it comes from", () => {
    for (const from of [30.01, 30.04, 30.09]) {
      const r = looterAt(from, 16, [[20, 16]]);
      let min = Infinity;
      for (let i = 0; i < 100; i++) {
        run(r.w, 1);
        min = Math.min(min, (r.w.zombies.x[r.id] as number) - 20);
      }
      expect(min, `from ${from}`).toBeGreaterThan(S.standOffM - 1e-3);
      expect(min, `from ${from}`).toBeCloseTo(S.standOffM, 3);
    }
  });

  it("nobody stands: it stays where it is (it doesn't go to someone who is down)", () => {
    const r = looterAt(30, 16, [[20, 16]]);
    r.players[0]!.status = "downed";
    run(r.w, 40);
    expect(r.w.zombies.x[r.id]).toBeCloseTo(30, 5);
  });

  it("a way out that opens at a later stage counts from that stage on", () => {
    const pts = PLACEHOLDER_MAP.spawnPoints;
    const far = pts.reduce((a, b) => (Math.hypot(b.x - 4, b.y - 4) > Math.hypot(a.x - 4, a.y - 4) ? b : a));
    const map = { ...PLACEHOLDER_MAP, spawnPoints: pts.map((p) => (p === far ? { ...p, minStage: 3 } : p)) } as DistrictMap;
    const to = (stage: number): number => {
      const r = looterAt(24, 16, [[4, 4]], {}, map);
      r.w.decay.stage = stage;
      startRun(r.w, r.id);
      return Math.hypot(goal(r.w)[0] - far.x, goal(r.w)[1] - far.y);
    };
    expect(to(2)).toBeGreaterThan(5);
    expect(to(3)).toBeLessThan(2);
  });

  it("a wall put up this very tick counts already, running and sneaking", () => {
    // running: shut in by the last piece of the ring just before it starts
    const r = looterAt(20, 16.5, [[24, 13]]);
    run(r.w, 5);
    for (const [x, y, rot] of [[18, 14, 0], [20, 14, 0], [18, 18.5, 0], [20, 18.5, 0], [18, 14.5, 1], [18, 16.5, 1], [21.5, 14.5, 1], [21.5, 16.5, 1]] as const) wood(r.w, x, y, rot);
    startRun(r.w, r.id);
    expect(r.w.pathing.wayOut.cornered).toBe(true);
    // sneaking: a wall right across, and the player behind it
    const q = looterAt(14, 26, [[29, 26]]);
    run(q.w, 5);
    for (let y = 0; y <= q.w.map.heightM - 2; y += 2) wood(q.w, 22, y, 1);
    expect(sneakRound(q.w, 14, 26, 29, 26, S, true)).toBe(true);
    expect(goal(q.w)[0]).toBeLessThan(22);
    expect([roundTo.x, roundTo.y]).toEqual([14, 26]); // its field isn't built yet: it waits
  });

  it("in a lane as wide as itself between two map walls it doesn't take the street behind a wall for its own", () => {
    const lane = (openEnd: boolean): number => {
      const solids = [
        { name: "left", minX: 20.1, minY: 8, maxX: 20.6, maxY: 24 },
        { name: "right", minX: 21.4, minY: 8, maxX: 21.9, maxY: 24 },
        ...(openEnd ? [] : [{ name: "top", minX: 20.1, minY: 7.5, maxX: 21.9, maxY: 8 }, { name: "bottom", minX: 20.1, minY: 24, maxX: 21.9, maxY: 24.5 }]),
      ];
      const y = openEnd ? 8.5 : 16;
      const r = looterAt(21.01, y, [[30, y]], {}, { ...PLACEHOLDER_MAP, name: "lane", solids } as DistrictMap);
      const nav = r.w.pathing.nav;
      run(r.w, 1);
      expect(nav.wallAt[flowCellAt(nav, 21.01, y)]).not.toBe(0); // its own cell is part wall
      startRun(r.w, r.id);
      return r.w.pathing.wayOut.cell;
    };
    expect(lane(false)).toBe(-1);
    expect(lane(true)).toBeGreaterThanOrEqual(0); // the control: at the lane's open end it knows the way
  });
});

describe("review: the wave's end", () => {
  it("a Looter counts as one of the last ones: with 5 others left nothing rushes, with 4 they rush and it runs", () => {
    for (const others of [5, 4]) {
      const { w, ids } = lastOnes([...Array.from({ length: others }, () => "walker" as const), "looter"]);
      step(w, TICK_DT_S);
      const z = w.zombies;
      const rush = others === 4;
      expect(w.waves.remaining).toBe(others + 1);
      expect(w.waves.rushing, `${others}`).toBe(rush);
      expect(z.state[ids[others] as number]).toBe(rush ? ZOMBIE_STATE.FLEEING : ZOMBIE_STATE.CHASE);
      expect(z.state[ids[0] as number]).toBe(rush ? ZOMBIE_STATE.RUSH : ZOMBIE_STATE.CHASE);
    }
  });

  it("shut in, the last one left: it stands in its corner until its 12 s are over, breaks nothing, and the wave ends", () => {
    const { w, ids } = lastOnes(["looter"], [36, 16.5]);
    const walls = ([[34, 14, 0], [36, 14, 0], [34, 18.5, 0], [36, 18.5, 0], [34, 14.5, 1], [34, 16.5, 1], [37.5, 14.5, 1], [37.5, 16.5, 1]] as const).map(([x, y, rot]) => wood(w, x, y, rot));
    const ev: string[] = [];
    w.events.subscribe((e) => void ev.push(e.type));
    let n = 0;
    let shut = 0;
    while (w.run.phase === "wave" && n < 1000) {
      step(w, TICK_DT_S);
      n++;
      if (w.pathing.wayOut.cornered) shut++;
      const [x, y] = [w.zombies.x[ids[0] as number] as number, w.zombies.y[ids[0] as number] as number];
      if (w.looter.left > 0) expect(x > 34.5 && x < 37.5 && y > 14.5 && y < 18.5).toBe(true);
    }
    expect(shut).toBeGreaterThan(200);
    expect(n).toBeGreaterThan(ticksFor(S.goneS) - 5);
    expect(n).toBeLessThanOrEqual(ticksFor(S.goneS) + 3);
    expect(w.run.phase).toBe("build");
    expect(ev.filter((t) => t === "looter.escaped")).toHaveLength(1);
    expect(walls.every((b) => b.hp === 200)).toBe(true);
  });
});
