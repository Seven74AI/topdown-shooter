/** Story 15.3: one test per rule that treats a Looter differently, each with a Walker (or a Looter that doesn't run) it does count for. The car alarm's is in `events/carAlarm.test.ts`. */
import { describe, expect, it } from "vitest";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { ticksFor } from "../core/time";
import { createWorld, step } from "../core/world";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt, type Building } from "../buildings/buildings";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer } from "../player/player";
import { skipWave, startBuild, startWave } from "../run/runStateMachine";
import { startRun } from "./looter";
import { S, balance, killAt, looterAt, of, run } from "./looter.testkit";
import { buildAt, playerAt, shootRight } from "./sleeper.testkit";
import { allRemainingHoldingSpitters } from "./spit";
import { isZombieAlive, killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex } from "./zombieTypes";

const LOOTER = zombieTypeIndex("looter");

describe("Story 15.3: what is different for a Looter", () => {
  it("a player behind closed walls: it stands outside and hits none of them; a Walker does", () => {
    const hurt = (type: "looter" | "walker"): number => {
      const r = looterAt(2, 2, [[20, 16.5]]);
      killZombie(r.w, r.id, null, "cheat");
      const walls = ([[18, 14, 0], [20, 14, 0], [18, 18.5, 0], [20, 18.5, 0], [18, 14.5, 1], [18, 16.5, 1], [21.5, 14.5, 1], [21.5, 16.5, 1]] as const).map(
        ([x, y, rot]) => addBuildingAt(r.w, { id: r.w.buildings.nextId, type: "wood_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: 200 }) as Building,
      );
      run(r.w, 40); // the paths see the walls
      const id = spawnZombie(r.w, type, 23, 16.5, true);
      let near = Infinity;
      for (let i = 0; i < 200; i++) {
        if (type === "looter") r.w.zombies.x[id] = Math.min(r.w.zombies.x[id] as number, 22.36); // held at the wall
        run(r.w, 1);
        near = Math.min(near, (r.w.zombies.x[id] as number) - 22);
      }
      expect(near).toBeLessThan(0.4);
      return 200 * walls.length - walls.reduce((n, b) => n + b.hp, 0);
    };
    expect(hurt("walker")).toBeGreaterThan(0);
    expect(hurt("looter")).toBe(0);
  });

  it("a scream doesn't speed it up; a Walker it does", () => {
    const r = looterAt(26, 16, [[10, 16]]);
    const walker = spawnZombie(r.w, "walker", 26, 17);
    const screamer = spawnZombie(r.w, "screamer", 17, 16);
    for (let i = 0; i < 200 && of(r.ev, "screamer.screamed").length === 0; i++) run(r.w, 1);
    expect(of(r.ev, "screamer.screamed")).toHaveLength(1);
    expect(isZombieAlive(r.w.zombies, screamer)).toBe(true);
    expect([r.w.zombies.boostTicks[r.id], (r.w.zombies.boostTicks[walker] as number) > 0]).toEqual([0, true]);
  });

  it("the last ones left: the Walker rushes, the Looter runs, and the wave ends within 12 s of the Walker's death", () => {
    const w = createWorld({ balance, seed: 3 });
    addPlayer(w, "p0", 24, 16).hp = 1e9;
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 4000 && w.waves.queued > 0; i++) {
      step(w, TICK_DT_S);
      for (let k = w.zombies.aliveCount - 1; k >= 0; k--) killZombie(w, w.zombies.aliveIds[k] as number, null, "cheat");
    }
    expect(w.run.phase).toBe("wave");
    w.zombies.waveZombie[0] = 0;
    const walker = spawnZombie(w, "walker", 40, 16, true);
    const looter = spawnZombie(w, "looter", 38, 16, true);
    w.waves.rushing = false;
    step(w, TICK_DT_S);
    expect([w.zombies.state[walker], w.zombies.state[looter]]).toEqual([ZOMBIE_STATE.RUSH, ZOMBIE_STATE.FLEEING]);
    killZombie(w, walker, null, "cheat");
    let n = 0;
    while (w.run.phase === "wave" && n < 1000) {
      step(w, TICK_DT_S);
      n++;
    }
    expect(n).toBeGreaterThan(ticksFor(S.goneS) - 5);
    expect(n).toBeLessThanOrEqual(ticksFor(S.goneS) + 2);
    expect(w.run.phase).toBe("build");
    expect([w.looter.left, w.looter.bag]).toEqual([0, 0]);
  });

  it("a wave skipped while it runs leaves nothing behind", () => {
    const w = createWorld({ balance, seed: 3 });
    addPlayer(w, "p0", 24, 16).hp = 1e9;
    startBuild(w);
    startWave(w);
    startRun(w, spawnZombie(w, "looter", 30, 16, true));
    for (let i = 0; i < 30; i++) step(w, TICK_DT_S);
    expect([w.looter.left > 0, w.pathing.wayOut.cell >= 0]).toEqual([true, true]);
    skipWave(w);
    for (let i = 0; i < 3; i++) step(w, TICK_DT_S);
    expect(w.run.phase).toBe("build");
    expect([w.looter.left, w.looter.bag, w.pathing.wayOut.cell]).toEqual([0, 0, -1]);
  });

  it("Spitters that hold their place end the wait though a Looter is there; a Walker would come first", () => {
    const r = looterAt(24, 16, [[20, 16]], { zombies: () => {} });
    for (let k = 0; k < 3; k++) spawnZombie(r.w, "spitter", 16, 15 + k, true);
    expect(allRemainingHoldingSpitters(r.w)).toBe(true);
    spawnZombie(r.w, "walker", 30, 20, true);
    expect(allRemainingHoldingSpitters(r.w)).toBe(false);
  });

  it("the Smart turret: running it goes before a nearer Walker, like a Spitter; sneaking it doesn't", () => {
    const target = (runs: boolean): number => {
      const r = looterAt(26, 16.5, [[2, 2]], { zombies: () => {} });
      const b = buildAt(r.w, "smart_turret", 20, 16);
      b.ownerId = "p0";
      const walker = spawnZombie(r.w, "walker", 23.5, 18);
      r.w.zombies.hp[walker] = r.w.zombies.hp[r.id] = 1e6;
      if (runs) r.w.zombies.state[r.id] = ZOMBIE_STATE.FLEEING;
      run(r.w, 10);
      return r.w.zombies.type[b.targetZombie] as number;
    };
    expect(target(true)).toBe(LOOTER);
    expect(target(false)).toBe(zombieTypeIndex("walker"));
  });

  it("bots: the one nearest to it shoots it first when it runs, the other one doesn't; nobody leaves for it", () => {
    const shots = (runs: boolean): number[] => {
      const r = looterAt(27, 16, [[20, 16], [20, 19]], { zombies: () => {} });
      spawnZombie(r.w, "walker", 23, 18);
      if (runs) r.w.zombies.state[r.id] = ZOMBIE_STATE.FLEEING;
      run(r.w, 1);
      return r.players.map((p) => {
        const v = createBotView();
        botViewFromWorld(r.w, p.id, v);
        return v.shot.x;
      });
    };
    expect(shots(true)).toEqual([27, 23]);
    expect(shots(false)).toEqual([23, 23]);
    // far away and running: the bot moves as if it were a Walker standing there
    const moves = (type: "looter" | "walker"): number[] => {
      const r = looterAt(45, 30, [[20, 16]], { zombies: () => {} });
      if (type === "walker") {
        killZombie(r.w, r.id, null, "cheat");
        spawnZombie(r.w, "walker", 45, 30, true);
      } else r.w.zombies.state[r.id] = ZOMBIE_STATE.FLEEING;
      const v = createBotView();
      botViewFromWorld(r.w, "p0", v);
      const i = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, i);
      return [i.moveX, i.moveY];
    };
    expect(moves("looter")).toEqual(moves("walker"));
  });
});

describe("Story 15.3: what is the same as for a Walker", () => {
  it.each(["mine", "bear_trap", "spike_trap"])("a %s works on it, sneaking and running", (type) => {
    for (const runs of [false, true]) {
      const r = looterAt(24, 16, [[14, 16]], { zombies: () => {} });
      r.w.run.phase = "wave";
      const b = buildAt(r.w, type, 24, 16);
      r.w.zombies.x[r.id] = (b.minX + b.maxX) / 2;
      r.w.zombies.y[r.id] = (b.minY + b.maxY) / 2;
      if (runs) startRun(r.w, r.id);
      const hp = r.w.zombies.hp[r.id];
      run(r.w, 40);
      const z = r.w.zombies;
      expect(!isZombieAlive(z, r.id) || z.hp[r.id] !== hp || (z.holdTicks[r.id] as number) > 0 || (z.slowPct[r.id] as number) > 0, `${type} ${runs}`).toBe(true);
    }
  });

  it("held in a bear trap's jaws it stands, and its clock goes on", () => {
    const r = looterAt(24, 16, [[14, 16]]);
    startRun(r.w, r.id);
    run(r.w, 5);
    r.w.zombies.hp[r.id] = 1e6;
    r.w.zombies.holdTicks[r.id] = 30;
    const x = r.w.zombies.x[r.id] as number;
    run(r.w, 20);
    expect(Math.abs((r.w.zombies.x[r.id] as number) - x)).toBeLessThan(0.01);
    expect(r.w.zombies.spitTicks[r.id]).toBe(ticksFor(S.goneS) - 25);
  });

  it("a pistol kills it in the bullets its 20 HP say, sneaking and running, and pays", () => {
    for (const runs of [false, true]) {
      const r = looterAt(24, 16, [], { zombies: () => {} });
      const p = playerAt(r.w, 20, 16);
      p.wallet = 0;
      if (runs) startRun(r.w, r.id);
      let seq = 1;
      while (isZombieAlive(r.w.zombies, r.id) && seq < 40) {
        shootRight(r.w, p, (seq += 2));
        run(r.w, 4);
      }
      expect(isZombieAlive(r.w.zombies, r.id)).toBe(false);
      expect(p.wallet).toBe(30);
    }
  });

  it("two of them (a dev wave): the nearer one takes, each bag goes back on its own", () => {
    const r = looterAt(20, 16, [[10, 10]], { zombies: () => {} });
    const far = spawnZombie(r.w, "looter", 23, 16);
    killAt(r.w, "walker", 22, 16, "p0");
    run(r.w, 1);
    expect(of(r.ev, "looter.stole").map((e) => e.zombieId)).toEqual([far]);
    killZombie(r.w, r.id, null, "fire");
    run(r.w, 1);
    expect(r.players[0]!.wallet).toBe(0);
    killZombie(r.w, far, null, "fire");
    run(r.w, 1);
    expect(r.players[0]!.wallet).toBe(2);
  });
});
