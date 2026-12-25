import { describe, expect, it } from "vitest";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt, buildingStats, type Building } from "../buildings/buildings";
import { smartTarget } from "../buildings/smartTurret";
import { turretStats } from "../buildings/turret";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { createWorld, setInput, step, type World } from "../core/world";
import { applyDecayStage } from "../decay/applyDecayStage";
import { lightsOf, setForcedBlackout } from "../decay/lightState";
import { DOWNTOWN_MAP } from "../map/downtown";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { balance, run, stalkerAt } from "./stalker.testkit";
import { killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, isFrozenState, zombieTypeIndex } from "./zombieTypes";

/** Story 15.6 with 15.4 and 15.5 on the same street: a Stalker, a Firefighter and a Lineman at the same machines. */

const build = (w: World, type: string, x: number, y: number): Building =>
  addBuildingAt(w, { id: w.buildings.nextId, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: buildingStats(balance, type)!.hp })!;
const cx = (b: Building): number => (b.minX + b.maxX) / 2;
const cy = (b: Building): number => (b.minY + b.maxY) / 2;
const put = (w: World, type: "lineman" | "walker" | "firefighter" | "stalker", x: number, y: number): number => {
  const id = spawnZombie(w, type, x, y);
  w.zombies.hp[id] = 1e6;
  return id;
};

describe("Story 15.6: a Lineman with a Stalker", () => {
  it("a Stalker frozen beside a turret leaves it on; with a Lineman there it is off, and the Stalker stays frozen", () => {
    for (const guard of ["lineman", "walker"] as const) {
      const r = stalkerAt(21, 16, [[14, 16, 0]]);
      const b = build(r.w, "auto_turret", 20, 18);
      run(r.w, 3);
      expect([isFrozenState(r.w.zombies.state[r.id] as number), b.off]).toEqual([true, null]);
      const id = put(r.w, guard, cx(b) + 2, cy(b) + 1);
      run(r.w, 1);
      expect([isFrozenState(r.w.zombies.state[r.id] as number), !!b.off, b.off?.by ?? -1], guard).toEqual(guard === "lineman" ? [true, true, id] : [true, false, -1]);
    }
  });

  it("a Smart turret takes a Lineman before a nearer frozen Stalker; of a Lineman and a running Stalker the nearer one", () => {
    const at = (state: number, stalkerD: number, linemanD: number): string => {
      const w = createWorld({ balance, seed: 1, systems: { waves: () => {}, zombies: () => {} } });
      w.run.phase = "wave";
      addPlayer(w, "p0", 5, 5);
      const b = build(w, "smart_turret", 24, 16);
      const s = put(w, "stalker", cx(b) + stalkerD, cy(b));
      const l = put(w, "lineman", cx(b) - linemanD, cy(b));
      run(w, 1);
      w.zombies.state[s] = state;
      const t = turretStats(balance, "smart_turret")!;
      const got = smartTarget(w, b, t, t.smart!, cx(b), cy(b), TICK_DT_S);
      return got === s ? "stalker" : got === l ? "lineman" : `${got}`;
    };
    expect(at(ZOMBIE_STATE.FROZEN, 5, 9)).toBe("lineman");
    expect(at(ZOMBIE_STATE.CHASE, 5, 9)).toBe("stalker");
    expect(at(ZOMBIE_STATE.CHASE, 9, 5)).toBe("lineman");
  });

  it("the last two of a wave, a Stalker and a Lineman, by a bot's own turret: the bot kills both and the wave ends", () => {
    const w = createWorld({ balance, seed: 3 });
    const p = addPlayer(w, "p0", 24, 16);
    p.hp = p.maxHp = 1e6;
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 4000 && w.waves.queued > 0; i++) {
      step(w, TICK_DT_S);
      for (let k = w.zombies.aliveCount - 1; k >= 0; k--) killZombie(w, w.zombies.aliveIds[k] as number, null, "cheat");
    }
    const b = build(w, "auto_turret", 26, 15);
    spawnZombie(w, "stalker", 34, 16, true);
    spawnZombie(w, "lineman", 29.5, 17, true);
    const view = createBotView();
    const cfg = botConfigOf(balance);
    let off = false;
    let froze = false;
    let n = 0;
    for (; n < 3000 && w.run.phase === "wave"; n++) {
      botViewFromWorld(w, "p0", view);
      const input = { ...NEUTRAL_INPUT };
      botInput(view, cfg, n + 1, input);
      setInput(w, "p0", { ...input, seq: n + 1 });
      step(w, TICK_DT_S);
      off ||= !!b.off;
      for (let i = 0; i < w.zombies.aliveCount; i++) froze ||= isFrozenState(w.zombies.state[w.zombies.aliveIds[i] as number] as number);
    }
    expect([off, froze, w.run.phase, b.off, w.zombies.aliveCount]).toEqual([true, true, "build", null, 0]);
  });
});

describe("Story 15.6: a Lineman with a Firefighter, in a blackout", () => {
  it("he puts the burning car out and leaves the floodlight; the Lineman takes the floodlight and leaves the car; each light goes in its own tick, both in one tick too", () => {
    const v = DOWNTOWN_MAP.decayVariants.findIndex((x) => x.name === "fire_street_car_west");
    const lights = (types: readonly ("lineman" | "firefighter" | "walker")[]): [string[], string[]] => {
      const w = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
      addPlayer(w, "p0", 24, 16).hp = 1e6;
      startBuild(w);
      applyDecayStage(w, 3, 1 << v);
      w.decay.fireEndWave.fill(9);
      w.run.phase = "wave";
      const f = w.decay.fires[0]!;
      const b = build(w, "floodlight", Math.floor(f.x) + 4, Math.floor(f.y) + 2);
      setForcedBlackout(w, 10);
      const kinds = (): string[] => lightsOf(w).map((l) => l.kind);
      run(w, 1);
      expect(kinds()).toEqual(["fire", "floodlight"]);
      const ff = types.indexOf("firefighter") >= 0;
      if (ff) put(w, "firefighter", f.x + f.radiusM + 1, f.y);
      const die = Math.round(balance.zombies.types.firefighter!.cold!.dieS / TICK_DT_S);
      run(w, die - 1);
      const before = kinds();
      for (const t of types) if (t !== "firefighter") put(w, t, cx(b) + 1, cy(b));
      run(w, 1); // in this tick the car goes out, and the floodlight
      expect(b.off !== null).toBe(types.includes("lineman"));
      return [before, kinds()];
    };
    const all = ["fire", "floodlight"];
    expect(lights(["walker"])).toEqual([all, all]);
    expect(lights(["firefighter"])).toEqual([all, ["floodlight"]]);
    expect(lights(["lineman"])).toEqual([all, ["fire"]]);
    expect(lights(["firefighter", "lineman"])).toEqual([all, []]);
  });

  it("each has its own list and range: they stand in one another's reach and nothing is mixed up", () => {
    const w = createWorld({ balance, seed: 1, systems: { waves: () => {}, zombies: () => {} } });
    w.run.phase = "wave";
    addPlayer(w, "p0", 5, 5);
    const ff = put(w, "firefighter", 20, 16);
    const lm = put(w, "lineman", 21, 16);
    const z = w.zombies;
    expect([zombieTypeIndex("firefighter"), zombieTypeIndex("lineman")]).toEqual([11, 12]);
    expect([Array.from(z.coldIds.subarray(0, z.coldCount)), Array.from(z.drainIds.subarray(0, z.drainCount))]).toEqual([[ff], [lm]]);
    killZombie(w, ff, null, "cheat");
    expect([z.coldCount, z.drainCount]).toEqual([0, 1]);
  });
});
