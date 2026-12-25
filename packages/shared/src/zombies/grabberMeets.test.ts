import { describe, expect, it } from "vitest";
import { botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt, buildingStats, type Building } from "../buildings/buildings";
import { smartTarget } from "../buildings/smartTurret";
import { turretStats } from "../buildings/turret";
import { activeSlot, setLoadout } from "../combat/loadout";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { DEG_TO_RAD } from "../math/vec";
import { NEUTRAL_INPUT, type PlayerInput } from "../net/input";
import { GRAB, isGrabbed } from "../player/grab";
import { addPlayer, type PlayerState } from "../player/player";
import { killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, isFrozenState, type ZombieTypeId } from "./zombieTypes";

/** Story 15.7 with 15.4 to 15.6 on the same street: a hold beside a Stalker, a Firefighter and a Lineman. */

const balance = loadBalance();
const types = balance.zombies.types;
const HOLD = ticksFor(types.grabber!.grab!.holdS);
const AIM_DEG = 60;
const build = (w: World, type: string, x: number, y: number): Building =>
  addBuildingAt(w, { id: w.buildings.nextId, type, ownerId: "p1", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: buildingStats(balance, type)!.hp })!;
const put = (w: World, type: ZombieTypeId, x: number, y: number): number => {
  const id = spawnZombie(w, type, x, y);
  w.zombies.hp[id] = 1e6;
  return id;
};

interface Scene {
  w: World;
  p: PlayerState;
  id: number;
  seq: number;
}
const run = (s: Scene, n: number, input: Partial<PlayerInput> = {}): void => {
  for (let i = 0; i < n; i++) {
    setInput(s.w, "p0", { ...NEUTRAL_INPUT, seq: ++s.seq, ...input });
    step(s.w, TICK_DT_S);
  }
};
/** p0 at about (20, 16), looking east, a `guard` that came from the west at their back (a Grabber: it holds them); a friend far off. */
function open(guard: "grabber" | "walker"): Scene {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 20, 16);
  p.hp = p.maxHp = 1e6;
  addPlayer(w, "p1", 44, 28).hp = 1e6;
  const s = { w, p, id: put(w, guard, 19, 16), seq: 0 };
  for (let i = 0; i < 60 && !isGrabbed(p); i++) run(s, 1, { aimX: 1 });
  expect(isGrabbed(p), guard).toBe(guard === "grabber");
  return s;
}

describe("Story 15.7: a hold beside a Stalker (15.4)", () => {
  const S = types.stalker!.stalk!;
  /** Whether a Stalker 8 m away at `deg` from east stands frozen while p0 aims right at it. */
  const freezes = (guard: "grabber" | "walker", deg: number): boolean => {
    const s = open(guard);
    const [ax, ay] = [Math.cos(deg * DEG_TO_RAD), Math.sin(deg * DEG_TO_RAD)];
    const st = put(s.w, "stalker", s.p.x + 8 * ax, s.p.y + 8 * ay);
    run(s, 3, { aimX: ax, aimY: ay });
    return isFrozenState(s.w.zombies.state[st] as number);
  };

  it("a held player's look counts where the arms let them turn: in front and up to the cone past their 60 degrees it freezes, behind them it comes, however they aim; with a Walker there it always freezes", () => {
    const edge = AIM_DEG + S.watchHalfDeg;
    const degs = [0, 45, AIM_DEG, edge - 2, edge + 2, 130, -edge + 2, -edge - 2];
    expect(degs.map((d) => freezes("grabber", d))).toEqual(degs.map((d) => Math.abs(d) < edge));
    expect(degs.map((d) => freezes("walker", d))).toEqual(degs.map(() => true));
  });

  it("a Stalker watched before the arms close goes on once they turn the player away, and freezes again when they let go", () => {
    const s = open("grabber");
    const st = put(s.w, "stalker", s.p.x - 9, s.p.y - 1);
    const at = { aimX: -9, aimY: -1 };
    run(s, 10, at);
    const x = s.w.zombies.x[st] as number;
    expect([isGrabbed(s.p), isFrozenState(s.w.zombies.state[st] as number)]).toEqual([true, false]);
    killZombie(s.w, s.id, null, "pistol");
    run(s, 3, at);
    expect([isGrabbed(s.p), isFrozenState(s.w.zombies.state[st] as number)]).toEqual([false, true]);
    expect(x).toBeGreaterThan(s.p.x - 8.9); // it had come nearer
  });
});

describe("Story 15.7: a hold beside a Lineman (15.6)", () => {
  /** How long the hold lasts beside a friend's turret with `guard` next to it, and whether the turret was off. */
  const hold = (guard: "lineman" | "walker"): { ticks: number; off: boolean } => {
    const s = open("grabber");
    s.w.zombies.hp[s.id] = types.grabber!.hp;
    const b = build(s.w, "auto_turret", 16, 18);
    const g = put(s.w, guard, 13.3, 20.7);
    let ticks = 0;
    let off = false;
    for (; ticks < HOLD + 20 && isGrabbed(s.p); ticks++) {
      s.w.zombies.x[g] = 13.3; // it stays: near enough to the turret, farther from it than the Grabber
      s.w.zombies.y[g] = 20.7;
      run(s, 1);
      off ||= !!b.off;
    }
    return { ticks, off };
  };
  it("a turret would free the player long before the end; with a Lineman at it it is off and the hold runs its length", () => {
    const [lineman, walker] = [hold("lineman"), hold("walker")];
    expect([lineman.off, walker.off]).toEqual([true, false]);
    expect(lineman.ticks).toBeGreaterThan(HOLD - 10);
    expect(lineman.ticks).toBeLessThanOrEqual(HOLD + 2);
    expect(walker.ticks).toBeLessThan(HOLD / 2);
  });

  it("a Smart turret and a bot shoot the holder before a nearer Lineman and a nearer Stalker; a Walker in its place not", () => {
    for (const guard of ["grabber", "walker"] as const) {
      const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {}, zombies: () => {} } });
      w.run.phase = "wave";
      const p0 = addPlayer(w, "p0", 30.6, 16);
      addPlayer(w, "p1", 24, 16);
      const b = build(w, "smart_turret", 24, 17);
      const [cx, cy] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
      const id = put(w, guard, 30, 16);
      const lineman = put(w, "lineman", 24, 12);
      put(w, "stalker", 20, 14);
      step(w, TICK_DT_S);
      if (guard === "grabber") {
        w.zombies.state[id] = ZOMBIE_STATE.HOLD;
        Object.assign(p0, { grabPhase: GRAB.HELD, grabBy: id, grabDx: 127, grabDy: 0 });
      }
      const t = turretStats(balance, "smart_turret")!;
      expect(smartTarget(w, b, t, t.smart!, cx, cy, TICK_DT_S) === id, guard).toBe(guard === "grabber");
      const view = createBotView();
      botViewFromWorld(w, "p1", view);
      expect(view.shotZombie?.x, guard).toBe(w.zombies.x[guard === "grabber" ? id : lineman]);
    }
  });
});

describe("Story 15.7: a hold beside a Firefighter (15.5)", () => {
  it("his cold air changes nothing about a hold: as long, as dear", () => {
    const hold = (guard: "firefighter" | null): [number, number] => {
      const s = open("grabber");
      const hp = s.p.hp;
      const ff = guard ? put(s.w, guard, s.p.x + 2.5, s.p.y) : -1;
      let ticks = 0;
      for (; ticks < HOLD + 20 && isGrabbed(s.p); ticks++) {
        if (ff >= 0) s.w.zombies.x[ff] = s.p.x + 2.5; // out of his blow's reach, the player in his air
        run(s, 1);
      }
      return [ticks, hp - s.p.hp];
    };
    const alone = hold(null);
    expect(alone[0]).toBeGreaterThan(HOLD - 10);
    expect(hold("firefighter")).toEqual(alone);
  });

  it("a held bot with a flame weapon can't put it away for him; let go, it does", () => {
    const s = open("grabber");
    setLoadout(balance, s.p.loadout, ["flamethrower", "pistol"]);
    put(s.w, "firefighter", s.p.x + 4, s.p.y);
    const view = createBotView();
    const play = (n: number): void => {
      for (let i = 0; i < n; i++) {
        botViewFromWorld(s.w, "p0", view);
        run(s, 1, { swap: view.coldSwap });
      }
    };
    play(12);
    expect([isGrabbed(s.p), view.coldSwap, activeSlot(s.p.loadout).weapon]).toEqual([true, true, "flamethrower"]);
    killZombie(s.w, s.id, null, "pistol");
    play(12);
    expect([isGrabbed(s.p), view.coldStowed, activeSlot(s.p.loadout).weapon]).toEqual([false, true, "pistol"]);
  });
});
