import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import type { SystemFn } from "../core/systems";
import { createWorld, step } from "../core/world";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { spawnZombie } from "../zombies/zombiePool";
import { ZOMBIE_STATE, ZOMBIE_TYPES } from "../zombies/zombieTypes";
import { addBuildingAt } from "./buildings";

/**
 * Story 14.6: "the basic Auto-turret keeps shooting the nearest zombie, shield or not". The hash was recorded on the
 * commit before the Smart turret (f7665ce): every shot (tick, turret, muzzle, direction), hit and blocked bullet of two
 * Auto-turrets among every kind of zombie, warning Screamers, turning shields and the Behemoth. The test moves the
 * zombies itself, so only the turret, bullet and shield rules are in it.
 */
const noop: SystemFn = () => {};

const walk: SystemFn = (w, dtS) => {
  const z = w.zombies;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    z.prevX[id] = z.x[id] as number;
    z.prevY[id] = z.y[id] as number;
    const a = id * 1.7 + w.tick / (20 + id);
    z.x[id] = (z.x[id] as number) + Math.cos(a) * 1.5 * dtS;
    z.y[id] = (z.y[id] as number) + Math.sin(a) * 1.5 * dtS;
    z.facing[id] = Math.atan2(Math.sin(a), Math.cos(a));
    z.state[id] = (w.tick + id * 13) % 90 < 30 ? ZOMBIE_STATE.WINDUP : ZOMBIE_STATE.CHASE;
  }
};

describe("the basic Auto-turret is unchanged (Story 14.6)", () => {
  it("fires the same shots, hits and blocked bullets as before the Smart turret", () => {
    const balance = loadBalance();
    const w = createWorld({ balance, seed: 5, systems: { waves: noop, zombies: walk, boss: noop } });
    addPlayer(w, "p0", 18, 16);
    let h = 0x811c9dc5;
    const n = { shots: 0, hits: 0, blocked: 0 };
    const mix = (...v: number[]): void => {
      for (const x of v) h = Math.imul(h ^ Math.round(x * 1000), 0x01000193) >>> 0;
    };
    w.events.subscribe((e) => {
      if (e.type === "turret.fired") {
        n.shots++;
        mix(1, w.tick, e.buildingId, e.x, e.y, e.dirX, e.dirY);
        expect(Object.keys(e).sort()).toEqual(["buildingId", "dirX", "dirY", "type", "x", "y"]);
      } else if (e.type === "zombie.hit") {
        n.hits++;
        mix(2, w.tick, e.zombieId, e.damage);
      } else if (e.type === "zombie.shot_blocked") {
        n.blocked++;
        mix(3, w.tick, e.zombieId);
      }
    });
    startBuild(w);
    addBuildingAt(w, { id: 1, type: "auto_turret", ownerId: "p0", gx: 20 / BUILD_GRID_M, gy: 16 / BUILD_GRID_M, rot: 0, hp: 300 });
    addBuildingAt(w, { id: 2, type: "auto_turret", ownerId: "p0", gx: 27 / BUILD_GRID_M, gy: 14 / BUILD_GRID_M, rot: 0, hp: 300 });
    startWave(w);
    // the eight types of the day it was pinned (checked: with only these the numbers stand after Story 15.2 added a ninth)
    for (let i = 0; i < 48; i++) {
      const type = ZOMBIE_TYPES[i % 8] as (typeof ZOMBIE_TYPES)[number];
      const id = spawnZombie(w, type, 14 + (i % 12) * 1.7, 9 + Math.floor(i / 12) * 4.1);
      w.zombies.hp[id] = 60 + i;
    }
    for (let t = 0; t < 1200; t++) {
      if (t === 700) Object.assign(w.boss, { state: 2, x: 24, y: 18, hp: 1e6 });
      step(w, TICK_DT_S);
    }
    expect(n.hits).toBeGreaterThan(200);
    expect(n.blocked).toBeGreaterThan(5);
    // re-pinned (Story 14.4): the Riot zombie's 0.42 m body turns one blocked bullet into a hit (checked: at 0.35 m the old numbers come back)
    expect({ ...n, bossDamage: 1e6 - w.boss.hp, h }).toEqual({ shots: 600, hits: 541, blocked: 39, bossDamage: 60, h: 1336706388 });
  });
});
