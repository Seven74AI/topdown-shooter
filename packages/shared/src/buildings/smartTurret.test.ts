import { describe, expect, it } from "vitest";
import { BOSS_STATE } from "../boss/bossState";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import type { SystemFn } from "../core/systems";
import { createWorld, step, type World } from "../core/world";
import { STARTER_ONLY } from "../meta/pool";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { killZombie, spawnZombie } from "../zombies/zombiePool";
import { ZOMBIE_STATE, type ZombieTypeId } from "../zombies/zombieTypes";
import { addBuildingAt, placeBuilding, removeBuilding, type Building } from "./buildings";
import { repairBuilding, repairCost } from "./repair";
import { sellRefund } from "./sell";
import { BOSS_TARGET, NO_TARGET } from "./smartTurret";
import { buildingCentreX, buildingCentreY, turretStats } from "./turret";
import { upgradeBuilding, upgradeError } from "./upgrade";

/** Story 14.6: the Smart turret. Zombies stand still unless a test moves them, so a pick is only the turret's. */
const noop: SystemFn = () => {};
const balance = loadBalance();
const BASIC = balance.buildings.types.auto_turret!;
const SMART = balance.buildings.types.smart_turret!;
const S = SMART.turret!.smart!;
const LEFT = Math.PI; // a facing: toward the turret, for a zombie east of it

/** Where each zombie stands: a hit pushes it 5 cm, this puts it back. */
let home = new Map<number, [number, number]>();
const stay: SystemFn = (w) => {
  for (const [id, [x, y]] of home) {
    w.zombies.x[id] = w.zombies.prevX[id] = x;
    w.zombies.y[id] = w.zombies.prevY[id] = y;
  }
};

function setup(systems: Record<string, SystemFn> = { waves: noop, zombies: stay, boss: noop }) {
  home = new Map();
  const world = createWorld({ balance, seed: 1, systems });
  const p0 = addPlayer(world, "p0", 5, 5);
  const p1 = addPlayer(world, "p1", 6, 5);
  const shots: { tick: number; dirX: number; dirY: number; newTarget: boolean }[] = [];
  const events: SimEvent[] = [];
  world.events.subscribe((e) => {
    events.push(e);
    if (e.type === "turret.fired") shots.push({ tick: world.tick, dirX: e.dirX, dirY: e.dirY, newTarget: e.newTarget === true });
  });
  startBuild(world);
  startWave(world);
  const place = (x = 20, y = 16, type = "smart_turret"): Building =>
    addBuildingAt(world, { id: world.buildings.nextId, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: balance.buildings.types[type]!.hp })!;
  const b = place();
  const cx = buildingCentreX(b);
  const cy = buildingCentreY(b);
  /** A zombie `d` metres from the turret at `deg` (0 = east), standing still, that no turret kills. */
  const zombie = (type: ZombieTypeId, d: number, deg = 0): number => {
    const a = (deg * Math.PI) / 180;
    const id = spawnZombie(world, type, cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    world.zombies.hp[id] = 1e6;
    home.set(id, [world.zombies.x[id] as number, world.zombies.y[id] as number]);
    return id;
  };
  const run = (n: number): void => {
    for (let i = 0; i < n; i++) step(world, TICK_DT_S);
  };
  return { world, p0, p1, b, cx, cy, zombie, run, shots, events, place };
}
type Rig = ReturnType<typeof setup>;
/** Runs two shots' time (the grid lists a zombie from the tick after it appears) and returns the target. */
const pick = (r: Rig): number => {
  r.run(8);
  return r.b.targetZombie;
};
const warn = (w: World, id: number): void => void (w.zombies.state[id] = ZOMBIE_STATE.WINDUP);
/** Zombie `id` has just hit something. */
const justHit = (w: World, id: number): void => void (w.zombies.attackCooldownTicks[id] = 20);
const putAt = (p: { x: number; y: number }, w: World, id: number, gapM: number): void => {
  const r = balance.zombies.types[(["walker", "crawler", "runner", "spitter", "brute", "bloater", "screamer", "riot"] as const)[w.zombies.type[id] as number]!]!.radiusM;
  p.x = (w.zombies.x[id] as number) + r + balance.player.radiusM + gapM;
  p.y = w.zombies.y[id] as number;
};

describe("Smart turret: the upgrade (Story 14.6)", () => {
  function placed() {
    const world = createWorld({ balance, seed: 1, systems: { waves: noop } });
    const p0 = addPlayer(world, "p0", 5, 5, { unlocks: STARTER_ONLY });
    addPlayer(world, "p1", 6, 5);
    startBuild(world);
    p0.wallet = 1000;
    world.players.get("p1")!.wallet = 1000;
    const r = placeBuilding(world, "p0", { type: "auto_turret", gx: 60, gy: 30, rot: 0 });
    if (!r.ok) throw new Error(r.error);
    return { world, p0, b: r.value };
  }

  it("costs $350 more ($600 in total) from the first build phase, for a player with no unlocks; same place and id", () => {
    const { world, p0, b } = placed();
    const box = [b.id, b.gx, b.gy, b.minX, b.maxX, b.minY, b.maxY];
    const r = upgradeBuilding(world, "p0", b.id);
    expect(r.ok && r.value.cost).toBe(350);
    expect([b.type, p0.wallet, b.paid]).toEqual(["smart_turret", 1000 - 600, 600]);
    expect([b.id, b.gx, b.gy, b.minX, b.maxX, b.minY, b.maxY]).toEqual(box);
    expect(upgradeError(world, "p0", b.id)).toBe("not_upgradable");
  });

  it("follows the barricade's rules: only its owner, only between waves, full health; it can't be placed or bought directly", () => {
    const { world, p0, b } = placed();
    expect(upgradeError(world, "p1", b.id)).toBe("not_owner");
    p0.wallet = 349;
    expect(upgradeError(world, "p0", b.id)).toBe("money");
    p0.wallet = 2000;
    b.hp = 1;
    expect(upgradeBuilding(world, "p0", b.id).ok).toBe(true);
    expect([b.hp, b.maxHp]).toEqual([300, 300]);
    expect(placeBuilding(world, "p0", { type: "smart_turret", gx: 70, gy: 30, rot: 0 })).toEqual({ ok: false, error: "unknown_type" });
    startWave(world);
    expect(upgradeError(world, "p0", b.id)).toBe("not_build_phase");
  });

  it("sells for everything in the same build phase, then for half of $600; a repair costs half of $600, by anyone", () => {
    const { world, b } = placed();
    upgradeBuilding(world, "p0", b.id);
    expect(sellRefund(world, b)).toBe(600);
    startWave(world);
    startBuild(world);
    expect(sellRefund(world, b)).toBe(300);
    b.hp = 10;
    expect(repairCost(balance, b.type)).toBe(300);
    expect(repairBuilding(world, "p1", b.id).ok).toBe(true);
    expect(b.hp).toBe(300);
  });

  it("an upgrade in a later build phase: that step comes back whole, the turret at half", () => {
    const { world, b } = placed();
    startWave(world);
    startBuild(world);
    upgradeBuilding(world, "p0", b.id);
    expect(sellRefund(world, b)).toBe(350 + 125);
  });

  it("does 7 damage instead of 3 and sees 10 m instead of 8, with the basic turret's rate and health", () => {
    const t = SMART.turret!;
    expect([t.damage, BASIC.turret!.damage, t.rateHz, SMART.hp, t.rangeM, BASIC.turret!.rangeM]).toEqual([7, 3, 5, 300, 10, 8]);
    expect([t.rateHz, SMART.hp]).toEqual([BASIC.turret!.rateHz, BASIC.hp]);
    expect(turretStats(balance, "auto_turret")?.smart).toBeUndefined();
  });
});

describe("Smart turret: whom it shoots (Story 14.6)", () => {
  it("shoots and hits at 9.95 m, not at 10.05 m; every 4 ticks; also one running away at Runner speed", () => {
    const far = setup();
    far.zombie("walker", 10.05);
    far.run(20);
    expect(far.shots).toHaveLength(0);
    const near = setup();
    near.zombie("walker", 9.95);
    near.run(41);
    expect(near.shots.map((s) => s.tick - near.shots[0]!.tick)).toEqual([0, 4, 8, 12, 16, 20, 24, 28, 32, 36]);
    expect(near.events.filter((e) => e.type === "zombie.hit").length).toBeGreaterThanOrEqual(near.shots.length - 2);

    const speed = balance.zombies.types.runner!.speedMps;
    const flee: SystemFn = (w, dtS) => {
      const z = w.zombies;
      for (let i = 0; i < z.aliveCount; i++) {
        const id = z.aliveIds[i] as number;
        z.prevX[id] = z.x[id] as number;
        z.x[id] = (z.x[id] as number) + speed * dtS;
      }
    };
    const away = setup({ waves: noop, zombies: flee, boss: noop });
    away.zombie("runner", 8.5);
    away.run(40);
    expect(away.shots.length).toBeGreaterThanOrEqual(2);
    expect(away.events.filter((e) => e.type === "zombie.hit")).toHaveLength(away.shots.length);
  });

  it("the order: warning Screamer > Spitter > attacker > nearest, each over nearer ones below it", () => {
    const r = setup();
    const w = r.world;
    const walker = r.zombie("walker", 2, 0);
    expect(pick(r)).toBe(walker);
    const biter = r.zombie("walker", 5, 90);
    putAt(r.p0, w, biter, 0);
    justHit(w, biter);
    expect(pick(r)).toBe(biter);
    const spitter = r.zombie("spitter", 7, 180);
    expect(pick(r)).toBe(spitter);
    const screamer = r.zombie("screamer", 9.5, 270);
    expect(pick(r)).toBe(spitter); // not warning: an ordinary zombie
    warn(w, screamer);
    expect(pick(r)).toBe(screamer);
    w.zombies.state[screamer] = ZOMBIE_STATE.SCREAM; // too late: ordinary again
    expect(pick(r)).toBe(spitter);
    w.zombies.state[screamer] = ZOMBIE_STATE.RUSH_WINDUP; // the last zombies' rush warns too
    expect(pick(r)).toBe(screamer);
  });

  it("the basic turret beside it keeps shooting the nearest", () => {
    const r = setup();
    const basic = r.place(20, 18, "auto_turret");
    r.zombie("walker", 2, 0);
    const s = r.zombie("screamer", 5, 180);
    warn(r.world, s);
    r.run(8);
    expect(r.b.targetZombie).toBe(s);
    expect(r.b.aimX).toBeLessThan(0);
    expect(basic.aimX).toBeGreaterThan(0);
    expect([basic.targetZombie, basic.targetTick]).toEqual([NO_TARGET, -1]);
  });

  it("a Screamer that starts warning is shot at the very next shot, whatever the current target", () => {
    const r = setup();
    r.zombie("spitter", 1.5, 0);
    const s = r.zombie("screamer", 9.9, 180);
    r.run(6);
    warn(r.world, s);
    const t0 = r.world.tick;
    r.run(4);
    const after = r.shots.filter((x) => x.tick > t0);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ newTarget: true });
    expect(after[0]!.dirX).toBeCloseTo(-1, 5);
  });

  it("alone, it kills a full-health Screamer before it screams, at 4, 7 and 9.5 m, idle or at any point of its rhythm (real zombies, open ground)", () => {
    for (const d of [4, 7, 9.5]) {
      for (const phase of [-1, 0, 1, 2, 3]) {
        const r = setup({ waves: noop, boss: noop });
        r.world.debug.godMode = true;
        Object.assign(r.p0, { x: r.cx + 2, y: r.cy + 1.5 }); // near enough to warn about, out of the line of fire
        if (phase >= 0) {
          r.zombie("walker", 5, 180); // busy with this one
          for (let i = 0; i < 40 && r.shots.length < 2; i++) r.run(1);
          expect(r.shots.length).toBe(2);
          r.run(phase);
        } else r.run(20);
        const id = spawnZombie(r.world, "screamer", r.cx + d, r.cy);
        expect(r.world.zombies.hp[id]).toBe(40);
        r.run(60);
        const types = r.events.filter((e) => "zombieId" in e && e.zombieId === id).map((e) => e.type);
        expect(types, `${d} m, phase ${phase}`).toContain("screamer.warned");
        expect(types, `${d} m, phase ${phase}`).toContain("zombie.killed");
        expect(types, `${d} m, phase ${phase}`).not.toContain("screamer.screamed");
      }
    }
  });

  it("only what it can hit counts: a warning Screamer behind a barricade or out of range is passed over", () => {
    const r = setup();
    const walker = r.zombie("walker", 6, 0);
    const s = r.zombie("screamer", 6, 180);
    warn(r.world, s);
    const wall = addBuildingAt(r.world, { id: 50, type: "metal_barricade", ownerId: "p0", gx: (r.cx - 3) / BUILD_GRID_M, gy: (r.cy - 1) / BUILD_GRID_M, rot: 1, hp: 600 })!;
    expect(wall.maxX).toBeLessThan(r.cx);
    expect(pick(r)).toBe(walker);
    removeBuilding(r.world, wall.id);
    expect(pick(r)).toBe(s);
    home.set(s, [r.cx - 10.1, r.cy]);
    expect(pick(r)).toBe(walker);
  });

  describe("what attacks means", () => {
    /** A nearer walker, and a zombie 5 m away: is that one taken for an attacker? */
    const attacker = (type: ZombieTypeId, prepare: (r: Rig, id: number) => void): boolean => {
      const r = setup();
      r.zombie("walker", 2, 180);
      const id = r.zombie(type, 5, 0);
      r.world.zombies.facing[id] = 0; // a Riot zombie looking away
      prepare(r, id);
      return pick(r) === id;
    };

    it("it has just hit, and still touches a standing player (0.3 m of slack)", () => {
      expect(attacker("walker", (r, id) => (justHit(r.world, id), putAt(r.p0, r.world, id, 0)))).toBe(true);
      expect(attacker("walker", (r, id) => (justHit(r.world, id), putAt(r.p1, r.world, id, S.attackReachM - 0.01)))).toBe(true);
      expect(attacker("walker", (r, id) => (justHit(r.world, id), putAt(r.p0, r.world, id, S.attackReachM + 0.01)))).toBe(false);
      expect(attacker("walker", (r, id) => putAt(r.p0, r.world, id, 0.1))).toBe(false); // near, but it never hit
      expect(attacker("walker", (r, id) => justHit(r.world, id))).toBe(false); // it hit something else (a barricade, the survivor)
    });

    it("not a downed player", () => {
      expect(attacker("walker", (r, id) => (justHit(r.world, id), putAt(r.p0, r.world, id, 0), (r.p0.status = "downed")))).toBe(false);
    });

    it("a Brute or a Riot zombie pulling back to hit", () => {
      expect(attacker("brute", (r, id) => warn(r.world, id))).toBe(true);
      expect(attacker("riot", (r, id) => warn(r.world, id))).toBe(true);
      expect(attacker("brute", () => {})).toBe(false);
    });

    it("it hits this turret; one hitting another building is not an attacker", () => {
      const r = setup();
      const near = spawnZombie(r.world, "walker", r.cx, r.b.minY - 1.2);
      const biter = spawnZombie(r.world, "walker", r.b.maxX + 1.6, r.cy); // farther than `near`
      for (const id of [near, biter]) r.world.zombies.hp[id] = 1e6;
      justHit(r.world, biter);
      expect(pick(r)).toBe(near);
      const rad = balance.zombies.types.brute!.radiusM;
      const brute = spawnZombie(r.world, "brute", r.b.maxX + rad + 0.01, r.b.maxY + 0.5); // touches this turret's side
      r.world.zombies.hp[brute] = 1e6;
      home.set(near, [r.b.maxX + 0.36, r.cy]); // right at the turret too, and nearer, but it never hit
      justHit(r.world, brute);
      expect(pick(r)).toBe(brute);
    });
  });

  it("with the real zombies: a Walker biting a player is taken before a nearer one", () => {
    const r = setup({ waves: noop, boss: noop });
    r.p0.x = r.cx + 6;
    r.p0.y = r.cy;
    r.world.players.get("p1")!.status = "out";
    r.p0.hp = r.p0.maxHp = 1e6;
    const biter = r.zombie("walker", 6.75, 0);
    const near = r.zombie("walker", 1.5, 90);
    r.world.zombies.holdTicks[near] = 5000; // it stays where it is
    let bites = 0;
    r.world.events.subscribe((e) => {
      if (e.type === "player.damaged") bites++;
    });
    const picks = new Map<number, number>();
    for (let t = 0; t < 200; t++) {
      step(r.world, TICK_DT_S);
      if (t > 20) picks.set(r.b.targetZombie, (picks.get(r.b.targetZombie) ?? 0) + 1);
    }
    expect(bites).toBeGreaterThan(5);
    expect([...picks.keys()]).toEqual([biter]);
  });
});

describe("Smart turret: shields (Story 14.6)", () => {
  it("skips a Riot zombie whose shield faces it, for a farther zombie; takes it from the side or behind", () => {
    const r = setup();
    const riot = r.zombie("riot", 3, 0);
    const far = r.zombie("walker", 9, 90);
    r.world.zombies.facing[riot] = LEFT;
    expect(pick(r)).toBe(far);
    r.run(40);
    expect(r.events.some((e) => e.type === "zombie.shot_blocked")).toBe(false);
    for (const deg of [61, 90, 180]) {
      r.world.zombies.facing[riot] = LEFT + (deg * Math.PI) / 180;
      expect(pick(r), `${deg}°`).toBe(riot);
    }
    r.world.zombies.facing[riot] = LEFT + (59 * Math.PI) / 180;
    expect(pick(r)).toBe(far);
  });

  it("also when it is hitting a player with the shield toward the turret", () => {
    const r = setup();
    const riot = r.zombie("riot", 3, 0);
    const far = r.zombie("walker", 9, 90);
    r.world.zombies.facing[riot] = LEFT;
    warn(r.world, riot);
    expect(pick(r)).toBe(far);
  });

  it("shoots at the shield when there is nothing else, the nearest first; the Behemoth is something else", () => {
    const r = setup();
    const a = r.zombie("riot", 5, 0);
    const b = r.zombie("riot", 3, 180);
    r.world.zombies.facing[a] = LEFT;
    r.world.zombies.facing[b] = 0;
    expect(pick(r)).toBe(b);
    r.run(20);
    expect(r.events.filter((e) => e.type === "zombie.shot_blocked").length).toBeGreaterThan(2);
    Object.assign(r.world.boss, { state: BOSS_STATE.WALK, x: r.cx, y: r.cy + 8, hp: 1e6, maxHp: 1e6 });
    expect(pick(r)).toBe(BOSS_TARGET);
  });

  it("each turret judges the shield from its own place", () => {
    const r = setup();
    const east = r.place(28, 16);
    const riot = r.zombie("riot", 4, 0);
    r.world.zombies.facing[riot] = LEFT; // toward the first turret, its back to the second
    const walker = r.zombie("walker", 6, 90);
    r.run(8);
    expect(r.b.targetZombie).toBe(walker);
    expect(east.targetZombie).toBe(riot);
  });

  it("the check uses the direction the bullet really flies (the lead on a walking Riot zombie), 0.25° sweep: never one blocked bullet while a Walker is in range", () => {
    const strafe: SystemFn = (w, dtS) => {
      const z = w.zombies;
      z.prevX[0] = z.x[0] as number;
      z.prevY[0] = z.y[0] as number;
      z.x[0] = home.get(0)![0];
      z.x[1] = z.prevX[1] = home.get(1)![0];
      z.y[0] = (z.y[0] as number) + (Math.floor(w.tick / 60) % 2 === 0 ? 1 : -1) * 2 * dtS;
      z.facing[0] = LEFT + ((w.tick % 1440) * 0.25 * Math.PI) / 180;
    };
    const r = setup({ waves: noop, zombies: strafe, boss: noop });
    const riot = r.zombie("riot", 2, 0);
    expect(riot).toBe(0);
    r.zombie("walker", 9, 180);
    let atRiot = 0;
    r.world.events.subscribe((e) => {
      if (e.type === "zombie.hit" && e.zombieId === riot) atRiot++;
    });
    r.run(1440);
    expect(atRiot).toBeGreaterThan(100);
    // The shield turns 0.25° per tick and the bullet flies one tick at 2 m: at most the shot on each edge can meet it.
    expect(r.events.filter((e) => e.type === "zombie.shot_blocked").length).toBeLessThanOrEqual(2);
  });
});

describe("Smart turret: staying on a target (Story 14.6)", () => {
  it("two equal zombies jostling: it stays on one; it changes only for one more than stickM nearer", () => {
    const jostle: SystemFn = (w) => {
      const z = w.zombies;
      for (const id of [0, 1]) {
        const d = 5 + (S.stickM * 0.45) * Math.sin(w.tick / 3 + id * Math.PI);
        z.prevX[id] = z.x[id] = 20.5 + (id === 0 ? d : -d);
      }
    };
    const r = setup({ waves: noop, zombies: jostle, boss: noop });
    r.zombie("walker", 5, 0);
    r.zombie("walker", 5, 180);
    r.run(400);
    expect(r.shots.length).toBeGreaterThan(90);
    expect(r.shots.filter((s) => s.newTarget)).toHaveLength(1);

    const s = setup();
    const first = s.zombie("walker", 6, 0);
    expect(pick(s)).toBe(first);
    const second = s.zombie("walker", 6 - S.stickM + 0.01, 90);
    expect(pick(s)).toBe(first);
    home.set(second, [s.cx, s.cy + 6 - S.stickM - 0.01]);
    expect(pick(s)).toBe(second);
  });

  it("a new zombie in the current target's slot gets no stickiness (review L3)", () => {
    const r = setup();
    const a = r.zombie("walker", 6, 0);
    expect(pick(r)).toBe(a);
    const b = r.zombie("walker", 5.8, 90);
    expect(pick(r)).toBe(a); // the control: the same zombie at 6 m counts as 5.5 m
    r.world.zombies.generation[a] = ((r.world.zombies.generation[a] as number) + 1) & 255;
    expect(pick(r)).toBe(b);
  });

  it("exact ties in both orders of the grid (it lists the west first): the lower slot, but the current target before a lower slot (review L4)", () => {
    for (const lowerAt of [0, 180]) {
      const r = setup();
      const low = r.zombie("walker", 4, lowerAt);
      const high = r.zombie("walker", 4, 180 - lowerAt);
      expect(low).toBeLessThan(high);
      expect(pick(r), `lower slot at ${lowerAt}°`).toBe(low);

      const s = setup();
      const far = s.zombie("walker", 9, lowerAt); // the lower slot, for later
      const current = s.zombie("walker", 6, 180 - lowerAt);
      expect(far).toBeLessThan(current);
      expect(pick(s)).toBe(current);
      const x = s.cx + (lowerAt === 0 ? 1 : -1) * (6 - S.stickM);
      home.set(far, [x, s.cy]); // exactly as near as the current target counts
      expect(pick(s), `current target, lower slot at ${lowerAt}°`).toBe(current);
    }
  });

  it("an exact tie goes to the lower slot, then stays", () => {
    const r = setup();
    const a = r.zombie("walker", 4, 0);
    const b = r.zombie("walker", 4, 180);
    expect(pick(r)).toBe(a);
    killZombie(r.world, a, null, "cheat");
    expect(pick(r)).toBe(b);
  });

  it("says when it chose: `newTarget` on the first shot only, and the tick on the building; a new zombie in the same slot is a new target", () => {
    const r = setup();
    expect(r.b.targetTick).toBe(-1);
    const a = r.zombie("walker", 4, 0);
    r.run(9);
    expect(r.shots.map((s) => s.newTarget)).toEqual([true, false, false].slice(0, r.shots.length));
    const first = r.b.targetTick;
    expect(first).toBe(r.shots[0]!.tick - 1); // events are handed out at the end of their tick
    r.world.zombies.generation[a] = ((r.world.zombies.generation[a] as number) + 1) & 255;
    r.run(4);
    expect(r.b.targetTick).toBeGreaterThan(first);
    killZombie(r.world, a, null, "cheat");
    r.run(4);
    expect(r.b.targetZombie).toBe(NO_TARGET);
  });

  it("forgets its target when the wave ends", () => {
    const r = setup();
    r.zombie("walker", 4, 0);
    expect(pick(r)).toBeGreaterThanOrEqual(0);
    startBuild(r.world);
    r.run(1);
    expect(r.b.targetZombie).toBe(NO_TARGET);
  });

  it("the Behemoth counts as the nearest zombie when it is nearer, after every other priority", () => {
    const r = setup();
    const walker = r.zombie("walker", 7, 0);
    Object.assign(r.world.boss, { state: BOSS_STATE.WALK, x: r.cx - 5, y: r.cy, hp: 1e6, maxHp: 1e6 });
    expect(pick(r)).toBe(BOSS_TARGET);
    r.world.boss.x = r.cx - 7.4; // within stickM of the walker: it stays
    expect(pick(r)).toBe(BOSS_TARGET);
    r.world.boss.x = r.cx - 7.6;
    expect(pick(r)).toBe(walker);
    r.world.boss.x = r.cx - 3;
    const spitter = r.zombie("spitter", 9, 90);
    expect(pick(r)).toBe(spitter);
  });

  it("sees in a blackout and in fog, like the basic turret", () => {
    const r = setup();
    r.world.lights.blackoutPct = 100;
    r.world.lights.forcedPct = 100;
    r.world.twists.current = 1;
    const s = r.zombie("screamer", 9.9, 0);
    warn(r.world, s);
    expect(pick(r)).toBe(s);
  });
});
