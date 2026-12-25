/** Story 15.5: fire gives way to a Firefighter. Every rule has a Walker in its place as the control. */
import { BOSS_STATE } from "../boss/bossState";
import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { JET_FLAME_SHARE, REWIND_MAX_TICKS, TICK_DT_S } from "../config/constants";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt } from "../buildings/buildings";
import { smartTarget } from "../buildings/smartTurret";
import { turretStats } from "../buildings/turret";
import { assistAim } from "../combat/aimAssist";
import { applyZombieDamage } from "../combat/damage";
import { createExplosionSpec, explode } from "../combat/explosion";
import { consumableIndex } from "../economy/consumables";
import { setLoadout } from "../combat/loadout";
import { setZombieHistoryEnabled } from "../combat/rewind";
import type { WeaponId } from "../combat/weapons";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld } from "../core/worldSnapshot";
import { applyDecayStage, putOutFires } from "../decay/applyDecayStage";
import type { FireRecord } from "../decay/decayState";
import { changeDecayStage } from "../decay/decaySystem";
import { igniteMolotov, liveMolotovs } from "../hazards/molotov";
import { DOWNTOWN_MAP } from "../map/downtown";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { captureRunSave } from "../save/runSave";
import { restoreRunSave } from "../save/restore";
import { playToBuild } from "../save/saveFixtures";
import { updateScreamers } from "./screamer";
import { ageDyingFires, douseFires, firesOutSoon, inColdAir } from "./firefighter";
import { layDown } from "./sleeper";
import { killZombie, removeZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, isFrozenState, type ZombieTypeId } from "./zombieTypes";

const balance = loadBalance();
const F = balance.zombies.types.firefighter!;
const COLD = F.cold!;
const DIE = ticksFor(COLD.dieS);
const BIG = 1e6;
const TICKS_S = ticksFor(1);
const MOLOTOV = consumableIndex(balance, "molotovs");
const GUARDS = ["firefighter", "walker"] as const;
type Guard = (typeof GUARDS)[number];

/** Nothing walks; p0 at (10, 16). */
function open(weapon: WeaponId = "flamethrower", second: WeaponId | null = "pistol") {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {}, zombies: () => {} } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 10, 16);
  p.hp = BIG;
  setLoadout(balance, p.loadout, [weapon, second]);
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, ev };
}
const put = (w: World, type: ZombieTypeId, x: number, y: number): number => {
  const id = spawnZombie(w, type, x, y);
  w.zombies.hp[id] = BIG;
  return id;
};
const lost = (w: World, id: number): number => BIG - (w.zombies.hp[id] as number);
let seq = 0;
function shoot(w: World, p: PlayerState, n: number, x = 20, y = 16, viewBack = 0): void {
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(x - p.x, y - p.y);
    setInput(w, p.id, { ...NEUTRAL_INPUT, seq: ++seq, aimX: (x - p.x) / d, aimY: (y - p.y) / d, fire: true, isMouse: true, ...(viewBack > 0 ? { viewTick: (w.tick - viewBack) * 100 } : {}) });
    step(w, TICK_DT_S);
  }
}
const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};
const of = <T extends SimEvent["type"]>(ev: SimEvent[], type: T) => ev.filter((e) => e.type === type) as Extract<SimEvent, { type: T }>[];

/** Downtown, stage 3, a wave running: only the car at (6.25, 14) burns. */
function carFire(systems: Record<string, () => void> = { waves: () => {}, zombies: () => {} }) {
  const w = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems });
  addPlayer(w, "p0", 24, 16).hp = BIG;
  startBuild(w);
  const v = DOWNTOWN_MAP.decayVariants.findIndex((x) => x.name === "fire_street_car_west");
  applyDecayStage(w, 3, 1 << v);
  w.decay.fireEndWave.fill(9);
  w.run.phase = "wave";
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  expect(w.decay.fires).toHaveLength(1);
  return { w, ev, fire: w.decay.fires[0] as FireRecord };
}

describe("Story 15.5: the Firefighter", () => {
  it("has the agreed numbers; the cast brings it as a Fort breaker", () => {
    expect(F).toMatchObject({ hp: 70, speedMps: 1.1, damage: 15, attackIntervalS: 1.5, reward: 12, maxAlive: 2, hearsScream: true, cold: { radiusM: 3, dieS: 0.5 } });
    expect(balance.waves.cast.families[2]).toContain("firefighter");
    expect(balance.waves.cast.share.firefighter).toEqual({ arrivePct: 2, pct: 3 });
  });

  it("cold air: under 3 m from its centre, only while it lives, killed or taken away", () => {
    const { w } = open();
    expect(inColdAir(w, 20, 16)).toBe(false);
    put(w, "walker", 20, 16);
    expect(inColdAir(w, 20, 16)).toBe(false);
    const a = put(w, "firefighter", 20, 16);
    const b = put(w, "firefighter", 25, 16);
    expect([inColdAir(w, 17.01, 16), inColdAir(w, 16.99, 16), inColdAir(w, 22.5, 16), inColdAir(w, 27.99, 16), inColdAir(w, 28.01, 16)]).toEqual([true, false, true, true, false]);
    killZombie(w, a, null, "cheat");
    expect([w.zombies.coldCount, inColdAir(w, 20, 16), inColdAir(w, 22.5, 16)]).toEqual([1, false, true]);
    removeZombie(w, b);
    expect([w.zombies.coldCount, inColdAir(w, 25, 16)]).toEqual([0, false]);
  });

  for (const weapon of ["flamethrower", "gas_torch"] as const)
    it(`${weapon}: nobody in the cold air is hurt or set on fire, itself neither; at 3.1 m from it they are`, () => {
      const hits = (guard: Guard) => {
        const { w, p } = open(weapon);
        const g = put(w, guard, 14.4, 16);
        const inside = put(w, "walker", 14.4 - 2.9, 16);
        const far = put(w, "walker", 14.4 - 3.1, 16);
        const beside = put(w, "walker", 12, 16.3);
        if (weapon === "gas_torch") w.zombies.x[g] = 12.6; // its flame is short: everyone in reach, and near the guard
        shoot(w, p, 20);
        return [g, inside, far, beside].map((id) => [lost(w, id) > 0, (w.zombies.igniteTicks[id] as number) > 0]);
      };
      const burns = [true, balance.weapons[weapon]!.kind === "flame" && hits("walker")[1]![1]];
      expect(hits("walker")).toEqual([burns, burns, burns, burns]);
      const cold = [false, false];
      expect(hits("firefighter")).toEqual(weapon === "flamethrower" ? [cold, cold, burns, cold] : [cold, cold, cold, cold]);
    });

  /** The first pulse of a jet from (10, 16): does it reach the target? Its own world each time would be slow: the clocks are wiped. */
  function reaches(circles: readonly (readonly [number, number])[], tx: number, ty: number, guard: Guard = "firefighter"): boolean {
    const { w, p } = open();
    for (const [x, y] of circles) put(w, guard, x, y);
    const v = put(w, "walker", tx, ty);
    shoot(w, p, 1, tx, ty);
    return lost(w, v) > 0;
  }
  it("the jet really stops there: nobody behind it either; beside it they burn (the edge to 0.01°)", () => {
    // it stands 2.5 m up from the way at 12.9; a target far enough out that its own place is not in the cold air
    const at = (deg: number): [number, number] => [10 + 5.9 * Math.cos((deg * Math.PI) / 180), 16 + 5.9 * Math.sin((deg * Math.PI) / 180)];
    const D = 3.6;
    const guard: [number, number] = [10 + D, 16];
    const edge = (Math.asin(COLD.radiusM / D) * 180) / Math.PI; // the tangent from the flamer to the circle
    for (const s of [1, -1]) {
      for (let k = -30; k <= 30; k++) if (k !== 0) expect(reaches([guard], ...at(s * (edge + k * 0.01))), `${s * k} hundredths of a degree`).toBe(k > 0);
      expect(reaches([guard], ...at(s * (edge - 0.3)), "walker")).toBe(true);
    }
    expect(reaches([[12, 18.5]], 15.9, 16)).toBe(false); // behind it, itself 4.6 m away
    expect(inColdAir(open().w, 15.9, 16)).toBe(false);
    expect(reaches([[12, 18.5]], 15.9, 16, "walker")).toBe(true);
  });
  it("two circles: the gap between them lets it through, one of them is enough to stop it", () => {
    const gap = [[12.5, 19.1], [12.5, 12.9]] as const;
    expect(reaches(gap, 15.9, 16)).toBe(true);
    expect(reaches([gap[0], [12.5, 13.1]], 15.9, 16)).toBe(false);
    expect(reaches([[12.5, 18.9], gap[1]], 15.9, 16)).toBe(false);
  });
  it("a flamer who stands in the cold air burns nobody, also away from it; one step out they do", () => {
    for (const weapon of ["flamethrower", "gas_torch"] as const)
      for (const [d, guard, burns] of [[2.99, "firefighter", false], [3.01, "firefighter", true], [2.99, "walker", true]] as const) {
        const { w, p } = open(weapon);
        put(w, guard, 10 - d, 16);
        const v = put(w, "walker", 11.5, 16);
        shoot(w, p, 1);
        expect(lost(w, v) > 0, `${weapon} ${guard} ${d}`).toBe(burns);
      }
  });
  it("killed in the middle of a jet: everyone behind it burns from the next pulse on, a teammate too", () => {
    const { w, p } = open();
    const g = put(w, "firefighter", 12, 18.5);
    const v = put(w, "walker", 15.9, 16);
    const q = addPlayer(w, "p1", 15.5, 16);
    q.hp = q.maxHp = 1000;
    shoot(w, p, 40);
    expect(lost(w, v)).toBe(0);
    expect(w.zombies.igniteTicks[v]).toBe(0);
    expect(q.hp).toBe(1000);
    killZombie(w, g, null, "cheat");
    shoot(w, p, 1 + ticksFor((balance.weapons.flamethrower as { pulseS: number }).pulseS));
    expect(lost(w, v)).toBeGreaterThan(0);
    shoot(w, p, 20);
    expect(q.hp).toBeLessThan(1000);
  });

  it("a lying Sleeper in the cold air takes nothing from a jet", () => {
    const hp = (guard: Guard, gx = 15, gy = 17.5): number => {
      const { w, p } = open();
      const b = w.bodies;
      b.placed = true;
      b.count = 1;
      b.x[0] = 13;
      b.y[0] = 16;
      b.rot[0] = 0;
      b.mask = 1;
      p.x = 30; // it lies down where nobody is near
      expect(layDown(w, 1, 1)).toBe(1);
      p.x = p.prevX = 10;
      const sleeper = w.zombies.aliveIds[0] as number;
      put(w, guard, gx, gy);
      shoot(w, p, 5);
      return w.zombies.lieHp[sleeper] as number;
    };
    expect(hp("walker")).toBeLessThan(40);
    expect(hp("firefighter")).toBe(40);
    expect(hp("walker", 11.3, 18.7)).toBeLessThan(40);
    expect(hp("firefighter", 11.3, 18.7)).toBe(40); // it lies behind the cold air, 3.2 m from its middle
  });

  it("the jet stops for a teammate and the Behemoth too: behind the cold air or in it nothing, beside it as ever; a Walker stops nothing", () => {
    const pain = (guard: Guard, gx: number, gy: number, who: "mate" | "boss"): number => {
      const { w, p } = open();
      const q = addPlayer(w, "p1", who === "mate" ? 15 : 40, 16);
      q.hp = q.maxHp = 1000;
      Object.assign(w.boss, { x: who === "boss" ? 17 : 40, y: 16, prevX: 17, prevY: 16, state: BOSS_STATE.WALK, hp: 1000, maxHp: 1000 });
      put(w, guard, gx, gy);
      shoot(w, p, 20);
      return who === "mate" ? 1000 - q.hp : 1000 - w.boss.hp;
    };
    for (const who of ["mate", "boss"] as const) {
      const whole = pain("walker", 12.5, 18.5, who);
      expect(whole, who).toBeGreaterThan(0);
      expect(pain("firefighter", 12.5, 18.5, who), `${who} behind`).toBe(0);
      expect(pain("firefighter", 14, 17, who), `${who} in it`).toBe(0);
      expect(pain("firefighter", 12.5, 20.5, who), `${who} beside`).toBe(whole);
    }
  });
  it("the Behemoth's edge: hurt exactly when a flame on its way to it is drawn on its body, over a sweep of places", () => {
    // the picture's own rule: a flame flies along a ray of the cone from the nozzle, and is drawn while the straight way to it from the flamer meets no cold air
    const drawn = (gx: number, gy: number): number => {
      let n = 0;
      for (let deg = -10 * JET_FLAME_SHARE; deg <= 10 * JET_FLAME_SHARE; deg += 0.05) {
        const dx = Math.cos((deg * Math.PI) / 180);
        const dy = Math.sin((deg * Math.PI) / 180);
        for (let d = 0; d <= 6; d += 0.02) {
          const x = 10 + 0.5 + dx * d;
          const y = 16 + dy * d;
          if (Math.hypot(x - 16.5, y - 16) >= balance.boss.radiusM) continue;
          let free = true;
          for (let k = 0; k <= 1 && free; k += 0.005) free = Math.hypot(10 + (x - 10) * k - gx, 16 + (y - 16) * k - gy) >= COLD.radiusM;
          if (free) n++;
          break;
        }
      }
      return n;
    };
    const seen = [0, 0, 0];
    for (let gx = 11; gx <= 21; gx += 0.5)
      for (let gy = 18; gy <= 20.4; gy += 0.1) {
        const { w, p } = open();
        Object.assign(w.boss, { x: 16.5, y: 16, prevX: 16.5, prevY: 16, state: BOSS_STATE.WALK, hp: 1000, maxHp: 1000 });
        put(w, "firefighter", gx, gy);
        shoot(w, p, 1);
        const n = drawn(gx, gy);
        if (n > 0 && n < 8) {
          seen[2]!++; // a sliver under 0.4°: too thin to tell
          continue;
        }
        expect(w.boss.hp < 1000, `${gx.toFixed(1)}, ${gy.toFixed(1)}: ${n}`).toBe(n > 0);
        seen[n > 0 ? 1 : 0]!++;
      }
    expect(Math.min(seen[0]!, seen[1]!)).toBeGreaterThan(50);
    expect(seen[2]).toBeLessThan(20);
  });

  it("a Firefighter whose cold air is not in the cone changes nothing for the Behemoth, however near: over a sweep of aims; one in it takes the jet's thin edge, never the torch's", () => {
    /** The aims (degrees off its middle) that hurt a Behemoth `d` m away in one pulse; the guard stands `g` off the aim, `gd` m out. */
    const hits = (weapon: WeaponId, d: number, guard: Guard, g: number, gd: number): string => {
      const out: string[] = [];
      for (let k = 0; k <= 60; k++) {
        const deg = k;
        const { w, p } = open(weapon);
        Object.assign(w.boss, { x: 10 + d, y: 16, prevX: 10 + d, prevY: 16, state: BOSS_STATE.WALK, hp: 1000, maxHp: 1000 });
        const at = ((deg + g) * Math.PI) / 180;
        put(w, guard, 10 + gd * Math.cos(at), 16 + gd * Math.sin(at));
        const a = (deg * Math.PI) / 180;
        shoot(w, p, 1, 10 + 10 * Math.cos(a), 16 + 10 * Math.sin(a));
        if (w.boss.hp < 1000) out.push(deg.toFixed(0));
      }
      return out.join(" ");
    };
    for (const [weapon, half, d] of [["flamethrower", 10, 6.5], ["gas_torch", 30, 3.5]] as const) {
      const ever = hits(weapon, d, "walker", 90, 9);
      expect(ever.split(" ").length, weapon).toBeGreaterThan(10);
      expect(hits(weapon, d, "firefighter", 90, 9), `${weapon}: far`).toBe(ever);
      const wide = (Math.asin(COLD.radiusM / 4) * 180) / Math.PI; // what its cold air covers, 4 m from the flamer
      expect(hits(weapon, d, "firefighter", half + wide + 1, 4), `${weapon}: just beside the cone`).toBe(ever);
      const inIt = hits(weapon, d, "firefighter", half + wide - 1.5, 4); // it takes 1.5 degrees of the cone's far side
      if (weapon === "flamethrower") {
        // straight ahead: the cone ends 6.5 m from the flamer's centre (0.4 body, 0.1 nozzle, 6 reach)
        expect(hits(weapon, d, "firefighter", 0, 6.4 + COLD.radiusM).split(" ").length).toBeLessThan(ever.split(" ").length);
        expect(hits(weapon, d, "firefighter", 0, 6.6 + COLD.radiusM)).toBe(ever);
      }
      if (weapon === "gas_torch") expect(inIt).toBe(ever);
      else expect(inIt.split(" ").length).toBeLessThan(ever.split(" ").length);
    }
  });

  it("a burning zombie goes out in it before the next pulse, stays lit at 3.1 m, and what burnt it still earns the assist", () => {
    for (const guard of GUARDS) {
      const { w, p, ev } = open();
      const q = addPlayer(w, "p1", 40, 28);
      const a = put(w, "walker", 13, 16);
      shoot(w, p, 10);
      expect(w.zombies.igniteTicks[a]).toBeGreaterThan(0);
      put(w, guard, 13, 19.1);
      run(w, 1);
      expect(w.zombies.igniteTicks[a]).toBeGreaterThan(0);
      put(w, guard, 13, 18.9);
      const before = lost(w, a);
      run(w, 30);
      expect(lost(w, a) > before, guard).toBe(guard === "walker");
      expect((w.zombies.igniteTicks[a] as number) > 0).toBe(guard === "walker");
      p.wallet = q.wallet = 0;
      w.zombies.hp[a] = 1;
      applyZombieDamage(w, a, 5, 0, 0, 0, "p1", "pistol");
      run(w, 1);
      expect([p.wallet, q.wallet, of(ev, "zombie.killed").length]).toEqual([Math.floor(2 * balance.economy.assistShare), 2, 1]);
    }
  });

  it("everything that is not fire hurts it as much as a Walker: bullets, blades, blasts, traps", () => {
    const hurt = (type: Guard, how: "pistol" | "fire_axe" | "blast" | "spikes"): number => {
      const { w, p } = open(how === "fire_axe" ? "fire_axe" : "pistol");
      const id = put(w, type, how === "fire_axe" ? 11.2 : 13, 16);
      if (how === "blast") explode(w, { ...createExplosionSpec(), x: 13, y: 16, radiusM: 2, zombieDamage: 50, sourcePlayerId: "p0", weapon: "grenade_launcher" });
      if (how === "spikes") addBuildingAt(w, { id: w.buildings.nextId, type: "spike_trap", ownerId: "p0", gx: 25, gy: 31, rot: 0, hp: 1000 });
      if (how === "blast" || how === "spikes") run(w, 40);
      else shoot(w, p, 40);
      return lost(w, id);
    };
    for (const how of ["pistol", "fire_axe", "blast", "spikes"] as const) {
      expect(hurt("walker", how), how).toBeGreaterThan(0);
      expect(hurt("firefighter", how), how).toBe(hurt("walker", how));
    }
  });

  it("killed in the middle of a jet: the next pulse hurts everyone again; two of them: only when both are dead", () => {
    const { w, p } = open();
    const a = put(w, "firefighter", 13, 17);
    const b = put(w, "firefighter", 13, 15);
    const v = put(w, "walker", 13, 16);
    shoot(w, p, 20);
    killZombie(w, a, null, "cheat");
    shoot(w, p, 20);
    expect(lost(w, v)).toBe(0);
    killZombie(w, b, null, "cheat");
    shoot(w, p, 1 + ticksFor((balance.weapons.flamethrower as { pulseS: number }).pulseS));
    expect(lost(w, v)).toBeGreaterThan(0);
  });

  describe("molotovs", () => {
    /** Lit at (20, 16) toward +x; its back edge is `r0` west of there. */
    const lit = (guard: Guard, gx: number, gy = 16) => {
      const o = open();
      igniteMolotov(o.w, MOLOTOV, 20, 16, "p0");
      run(o.w, 30); // grown
      const g = put(o.w, guard, gx, gy);
      return { ...o, g };
    };
    const left = (w: World): number => liveMolotovs(w)[0]?.leftTicks ?? 0;

    it("one that reaches into the cold air burns 0.5 s more, and hurts nobody in it meanwhile", () => {
      for (const guard of GUARDS) {
        const { w, ev, g } = lit(guard, 21);
        const beside = put(w, "walker", 20.5, 16);
        run(w, DIE - 1);
        expect(liveMolotovs(w)).toHaveLength(1);
        run(w, 1);
        expect(liveMolotovs(w).length).toBe(guard === "walker" ? 1 : 0);
        expect([lost(w, g) > 0, lost(w, beside) > 0], guard).toEqual(guard === "walker" ? [true, true] : [false, false]);
        expect(of(ev, "molotov.doused").map((e) => e.zoneId)).toEqual(guard === "walker" ? [] : [1]);
      }
    });

    it("the edge to 1 cm: 2.99 m from its fire it goes out, 3.01 m it doesn't; one that dies soon anyway keeps its end", () => {
      const probe = open();
      igniteMolotov(probe.w, MOLOTOV, 20, 16, "p0");
      const r0 = probe.w.molotovs.cone[0]!.r0;
      for (const [d, out] of [[2.99, true], [3.01, false]] as const) {
        const { w } = lit("firefighter", 20 - r0 - d);
        const before = left(w);
        run(w, 1);
        expect(left(w), `${d} m`).toBe(out ? DIE - 1 : before - 1);
      }
      const { w, ev } = lit("walker", 40);
      w.molotovs.areas.ticksLeft[0] = 4;
      put(w, "firefighter", 21, 16);
      run(w, 1);
      expect([left(w), of(ev, "molotov.doused").length]).toEqual([3, 0]);
    });

    it("a new one thrown at it burns 0.5 s; the Firefighter killed in between, the fire still dies", () => {
      const { w, ev } = open();
      const g = put(w, "firefighter", 21, 16);
      igniteMolotov(w, MOLOTOV, 20, 16, "p0");
      run(w, 2);
      killZombie(w, g, null, "cheat");
      expect(left(w)).toBe(DIE - 2);
      run(w, DIE - 2);
      expect([liveMolotovs(w).length, of(ev, "molotov.doused").length]).toEqual([0, 1]);
      igniteMolotov(w, MOLOTOV, 20, 16, "p0");
      run(w, DIE * 2);
      expect(liveMolotovs(w)).toHaveLength(1);
    });

    it("`liveMolotovs`: what a phone needs that joins now", () => {
      const { w } = lit("firefighter", 21);
      run(w, 3);
      expect(liveMolotovs(w)).toEqual([expect.objectContaining({ zoneId: 1, item: MOLOTOV, x: 20, y: 16, dirX: 1, dirY: 0, ageTicks: 33, leftTicks: DIE - 3 })]);
    });
  });

  describe("car fires", () => {
    it("2.99 m from its edge it goes out 0.5 s later, 3.01 m it doesn't, a Walker never", () => {
      for (const [guard, d, out] of [["firefighter", 2.99, true], ["firefighter", 3.01, false], ["walker", 0, false]] as const) {
        const { w, ev, fire } = carFire();
        put(w, guard, fire.x + fire.radiusM + d, fire.y);
        run(w, DIE - 1);
        expect(w.decay.fires).toHaveLength(1);
        run(w, 1);
        expect([w.decay.fires.length, w.decay.firesOut === 1 << fire.index], `${guard} ${d}`).toEqual(out ? [0, true] : [1, false]);
        expect(of(ev, "fire.doused").map((e) => e.index)).toEqual(out ? [fire.index] : []);
      }
    });

    it("nobody in the cold air burns while it goes out; a Walker beyond it does, and a player always", () => {
      for (const guard of GUARDS) {
        const { w, fire } = carFire();
        const g = put(w, guard, fire.x + 1.9, fire.y);
        const near = put(w, "walker", fire.x + 1.5, fire.y + 0.5);
        const p = w.players.get("p0")!;
        p.x = p.prevX = fire.x - 1.5;
        p.y = p.prevY = fire.y;
        const far = put(w, "walker", fire.x - 1.5, fire.y + 0.3);
        run(w, DIE + 1);
        expect([lost(w, g) > 0, lost(w, near) > 0], guard).toEqual(guard === "walker" ? [true, true] : [false, false]);
        expect([lost(w, far) > 0, p.hp < BIG], guard).toEqual([true, true]);
      }
    });

    it("only the fire goes: no wall, no obstacle, no field of a Brute or the Behemoth is touched; its nav cost and its light go", () => {
      const { w, fire } = carFire();
      run(w, 2);
      const before = JSON.stringify([w.obstacles.version, w.obstacles.solids, w.obstacles.cover, w.pathing.wide.wallAt.join()]);
      w.pathing.wideChase.sourceTick = w.pathing.bossChase.sourceTick = 1;
      const lights = w.lights.list.length;
      put(w, "firefighter", fire.x + 3, fire.y);
      run(w, DIE);
      expect(w.decay.fires).toEqual([]);
      expect(JSON.stringify([w.obstacles.version, w.obstacles.solids, w.obstacles.cover, w.pathing.wide.wallAt.join()])).toBe(before);
      expect([w.pathing.wideChase.sourceTick, w.pathing.bossChase.sourceTick]).toEqual([1, 1]);
      expect(w.lights.list.length).toBe(lights - 1);
      expect(putOutFires(w, w.decay.firesOut)).toBe(false);
    });

    it("it stays out: when the Firefighter dies first, at the next decay stage, and at a build start in the middle of going out", () => {
      const a = carFire();
      const g = put(a.w, "firefighter", a.fire.x + 3, a.fire.y);
      run(a.w, 2);
      killZombie(a.w, g, null, "cheat");
      run(a.w, DIE - 2);
      expect(a.w.decay.fires).toEqual([]);
      changeDecayStage(a.w, 4);
      expect([a.w.decay.stage, a.w.decay.fires.some((f) => f.index === a.fire.index)]).toEqual([4, false]);

      for (const guard of GUARDS) {
        const { w, fire } = carFire();
        w.waves.number = 7;
        put(w, guard, fire.x + 3, fire.y);
        run(w, 2);
        expect(firesOutSoon(w.decay)).toBe(guard === "walker" ? 0 : 1 << fire.index);
        changeDecayStage(w, 3);
        expect([w.decay.fires.some((f) => f.index === fire.index), w.decay.dyingTicks.some((t) => t > 0)], guard).toEqual([guard === "walker", false]);
      }
    });

    it("a run saved in the next build phase resumes without it, and its digest holds", () => {
      const { world: w, seats } = playToBuild({ players: 1, waves: 2, buildings: 0 });
      applyDecayStage(w, 3, 1 << DOWNTOWN_MAP.decayVariants.findIndex((x) => x.name === "fire_street_car_west"));
      w.decay.fireEndWave.fill(9);
      const fire = w.decay.fires[0] as FireRecord;
      const g = put(w, "firefighter", fire.x + 3, fire.y);
      douseFires(w);
      for (let i = 0; i < DIE; i++) ageDyingFires(w);
      removeZombie(w, g);
      const save = JSON.parse(JSON.stringify(captureRunSave(w, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
      const r = restoreRunSave(save, { balance: w.balance, map: DOWNTOWN_MAP });
      expect([r.digestChecked, r.world.decay.stage, r.world.decay.firesOut, r.world.decay.fires.length]).toEqual([true, 3, 1 << fire.index, 0]);
    });

    it("the world's digest holds a fire that is going out, tick by tick, and nothing once it is out", () => {
      const { w, fire } = carFire();
      const dying = () => (snapshotWorld(w) as { decay: { dyingTicks?: number[] } }).decay.dyingTicks;
      expect(dying()).toBeUndefined();
      put(w, "firefighter", fire.x + 3, fire.y);
      run(w, 2);
      expect(dying()?.[fire.index]).toBe(w.decay.dyingTicks[fire.index]);
      expect(dying()?.[fire.index]).toBeGreaterThan(0);
      run(w, DIE);
      expect(dying()).toBeUndefined();
    });

    it("two of them near one fire: one event, one end", () => {
      const { w, ev, fire } = carFire();
      put(w, "firefighter", fire.x + 3, fire.y);
      run(w, 5);
      put(w, "firefighter", fire.x - 3, fire.y);
      run(w, DIE - 5);
      expect([w.decay.fires.length, of(ev, "fire.doused").length]).toEqual([0, 1]);
    });
  });

  describe("with lag", () => {
    /** p0's jet as they saw it 4 ticks ago; then the Firefighter (`moves`: "away" or "near") has just changed its place. */
    const back = 4;
    function seen(moves: "away" | "near", viewBack: number, vx = 13, gx = 13) {
      const { w, p } = open();
      setZombieHistoryEnabled(w, true);
      p.rewindMaxTicks = REWIND_MAX_TICKS;
      const v = put(w, "walker", vx, 16);
      const g = put(w, "firefighter", moves === "away" ? gx : 40, 18);
      shoot(w, p, 10, 20, 16, viewBack);
      const before = lost(w, v);
      w.zombies.x[g] = w.zombies.prevX[g] = moves === "away" ? 40 : gx;
      const at: number[] = [];
      for (let i = 0; i < 20; i++) {
        shoot(w, p, 1, 20, 16, viewBack);
        if (lost(w, v) > before + at.length * 1e-9 && at.length === 0 && moves === "away") at.push(i);
      }
      return { w, v, first: at[0] ?? -1, before };
    }

    it("the jet stops where the flamer saw the cold air: it reaches a zombie later by the lag once the Firefighter is gone", () => {
      const now = seen("away", 0).first;
      expect(now).toBeGreaterThanOrEqual(0);
      expect(seen("away", back).first).toBeGreaterThanOrEqual(now + back - 1);
      const behind = seen("away", 0, 15.9, 11.5); // the same for one behind the cold air
      expect([behind.before, behind.first >= 0]).toEqual([0, true]);
      expect(seen("away", back, 15.9, 11.5).first).toBeGreaterThanOrEqual(behind.first + back - 1);
    });

    it("the same for a teammate, the Behemoth and a lying Sleeper behind it", () => {
      const first = (who: "mate" | "boss" | "sleeper", viewBack: number): number => {
        const { w, p } = open();
        setZombieHistoryEnabled(w, true);
        p.rewindMaxTicks = REWIND_MAX_TICKS;
        const q = addPlayer(w, "p1", who === "mate" ? 15 : 40, 16);
        q.hp = q.maxHp = 1000;
        if (who === "boss") Object.assign(w.boss, { x: 17, y: 16, prevX: 17, prevY: 16, state: BOSS_STATE.WALK, hp: 1000, maxHp: 1000 });
        if (who === "sleeper") {
          Object.assign(w.bodies, { placed: true, count: 1, mask: 1 });
          w.bodies.x[0] = 15.5;
          w.bodies.y[0] = 16;
          w.bodies.rot[0] = 0;
          p.x = 30;
          expect(layDown(w, 1, 1)).toBe(1);
          p.x = p.prevX = 10;
        }
        const lying = w.zombies.aliveIds[0] as number;
        const g = put(w, "firefighter", 12.5, 18);
        const hurt = (): boolean => (who === "mate" ? q.hp < 1000 : who === "boss" ? w.boss.hp < 1000 : (w.zombies.lieHp[lying] as number) < 40);
        shoot(w, p, 10, 20, 16, viewBack);
        expect(hurt(), who).toBe(false);
        w.zombies.x[g] = w.zombies.prevX[g] = 40;
        for (let i = 0; i < 20; i++) {
          shoot(w, p, 1, 20, 16, viewBack);
          if (hurt()) return i;
        }
        return -1;
      };
      for (const who of ["mate", "boss", "sleeper"] as const) {
        const now = first(who, 0);
        expect(now, who).toBeGreaterThanOrEqual(0);
        expect(first(who, back), who).toBeGreaterThanOrEqual(now + back - 1);
      }
    });

    it("a Firefighter killed by a teammate lets the fire through at once, also for one who still sees it", () => {
      const { w, p } = open();
      setZombieHistoryEnabled(w, true);
      p.rewindMaxTicks = REWIND_MAX_TICKS;
      const v = put(w, "walker", 13, 16);
      const g = put(w, "firefighter", 13, 18);
      shoot(w, p, 10, 20, 16, back);
      expect(lost(w, v)).toBe(0);
      killZombie(w, g, "p1", "pistol");
      shoot(w, p, 1 + ticksFor((balance.weapons.flamethrower as { pulseS: number }).pulseS), 20, 16, back);
      expect(lost(w, v)).toBeGreaterThan(0);
    });
  });

  describe("bots", () => {
    const view = (guard: Guard, weapon: WeaponId, second: WeaponId | null, d: number) => {
      const { w } = open(weapon, second);
      put(w, guard, 10 + d, 16);
      const v = createBotView();
      botViewFromWorld(w, "p0", v);
      const input = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, input);
      return [input.swap, input.moveX];
    };

    it("with a flame weapon in hand within 6 m of it: the other weapon; a Walker or 6.1 m changes nothing", () => {
      expect(view("firefighter", "flamethrower", "pistol", 5.9)).toEqual([true, 0]);
      expect(view("firefighter", "flamethrower", "pistol", 6.1)).toEqual([false, 0]);
      expect(view("walker", "flamethrower", "pistol", 5.9)).toEqual([false, 0]);
      expect(view("firefighter", "pistol", "flamethrower", 5.9)).toEqual([false, 0]);
    });

    it("it takes the flame weapon back once none is within 8 m, not before and not to and fro, and never one it did not put away", () => {
      const { w, p } = open("flamethrower", "pistol");
      const g = put(w, "firefighter", 15, 16);
      const v = createBotView();
      const swaps: string[] = [];
      const input = { ...NEUTRAL_INPUT };
      const go = (n: number): void => {
        for (let i = 0; i < n; i++) {
          botViewFromWorld(w, "p0", v);
          botInput(v, botConfigOf(balance), ++seq, input);
          if (input.swap) swaps.push((w.zombies.x[g] as number).toFixed(1));
          setInput(w, "p0", { ...NEUTRAL_INPUT, seq, swap: input.swap });
          step(w, TICK_DT_S);
        }
      };
      const at = (d: number): void => void (w.zombies.x[g] = w.zombies.prevX[g] = 10 + d);
      go(40);
      expect([swaps, p.loadout.active]).toEqual([["15.0"], 1]);
      for (const d of [6.1, 5.9, 7.9, 6.1, 7.9]) {
        at(d);
        go(20);
      }
      expect([swaps.length, p.loadout.active]).toEqual([1, 1]);
      at(8.1);
      go(40);
      expect([swaps, p.loadout.active]).toEqual([["15.0", "18.1"], 0]);
      at(5);
      go(40);
      killZombie(w, g, null, "cheat");
      go(40);
      expect([swaps.length, p.loadout.active]).toEqual([4, 0]);
      p.loadout.active = 1; // its pistol by its own choice
      go(40);
      expect([swaps.length, p.loadout.active]).toEqual([4, 1]);
    });

    it("once the weapon it put away is sold, a new flame weapon stays where the shop put it", () => {
      for (const sold of [false, true]) {
        const { w, p } = open("flamethrower", "pistol");
        const g = put(w, "firefighter", 15, 16);
        const v = createBotView();
        const look = (): boolean => (botViewFromWorld(w, "p0", v), v.coldSwap);
        expect(look()).toBe(true);
        p.loadout.active = 1;
        expect(look()).toBe(false);
        const [flame] = p.loadout.slots;
        if (sold) p.loadout.slots[0] = open("smg").p.loadout.slots[0];
        look();
        p.loadout.slots[0] = flame;
        killZombie(w, g, null, "cheat");
        expect(look(), `sold ${sold}`).toBe(!sold);
      }
    });

    it("no second press while a swap is on", () => {
      const { w, p } = open("flamethrower", "pistol");
      put(w, "firefighter", 15, 16);
      const v = createBotView();
      for (const [ticks, press] of [[0, true], [3, false]] as const) {
        p.loadout.swapTicks = ticks;
        botViewFromWorld(w, "p0", v);
        expect(v.coldSwap).toBe(press);
      }
    });

    it("with fire alone: it keeps away", () => {
      expect(view("firefighter", "flamethrower", "gas_torch", 5.9)).toEqual([false, -1]);
      expect(view("firefighter", "flamethrower", null, 5.9)).toEqual([false, -1]);
      expect(view("firefighter", "flamethrower", "gas_torch", 6.1)).toEqual([false, 0]);
      expect(view("walker", "flamethrower", "gas_torch", 5.9)).toEqual([false, 0]);
    });
  });

  describe("beside a Stalker (Story 15.4)", () => {
    /** The zombies' real rules; the guard is held where it stands, 2.5 m beside the Stalker in front of the flamer. */
    const meet = (guard: Guard, weapon: WeaponId) => {
      const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
      w.run.phase = "wave";
      const p = addPlayer(w, "p0", 10, 16);
      p.hp = BIG;
      setLoadout(balance, p.loadout, [weapon, "pistol"]);
      const s = put(w, "stalker", 14, 16);
      const g = put(w, guard, 14, 18.5);
      w.zombies.holdTicks[g] = 6000;
      return { w, p, s, g };
    };
    const still = (w: World, s: number): boolean => isFrozenState(w.zombies.state[s] as number) && w.zombies.x[s] === 14 && w.zombies.y[s] === 16;

    it("a frozen one in the cold air doesn't burn, beside a Walker it burns and stays frozen; a bullet hurts it in both", () => {
      for (const guard of GUARDS) {
        const { w, p, s } = meet(guard, "flamethrower");
        for (let i = 0; i < 60; i++) {
          shoot(w, p, 1, 14);
          expect(still(w, s), `${guard} ${i}`).toBe(true);
        }
        expect([lost(w, s) > 0, (w.zombies.igniteTicks[s] as number) > 0], guard).toEqual([guard === "walker", guard === "walker"]);
        const gun = meet(guard, "smg");
        shoot(gun.w, gun.p, 60, 14);
        expect(lost(gun.w, gun.s)).toBeGreaterThan(0);
        expect(still(gun.w, gun.s)).toBe(true);
      }
    });

    it("frozen in a molotov's fire it burns on where it stands, until a Firefighter's cold air puts it and the fire out", () => {
      for (const guard of GUARDS) {
        const { w, p, s, g } = meet("walker", "smg");
        removeZombie(w, g);
        p.facingX = 1;
        p.facingY = 0;
        const look = (n: number): void => {
          for (let i = 0; i < n; i++) {
            setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, aimX: 1, aimY: 0, isMouse: true });
            step(w, TICK_DT_S);
          }
        };
        igniteMolotov(w, MOLOTOV, 14, 16, "p0");
        look(20);
        expect(still(w, s)).toBe(true);
        expect(lost(w, s)).toBeGreaterThan(0);
        const h = put(w, guard, 14, 18.5);
        w.zombies.holdTicks[h] = 6000;
        look(DIE + 1);
        const before = lost(w, s);
        look(20);
        expect(still(w, s)).toBe(true);
        expect([lost(w, s) > before, liveMolotovs(w).length], guard).toEqual(guard === "walker" ? [true, 1] : [false, 0]);
      }
    });

    it("a bot with a Flamethrower facing both takes its gun, and kills both (its eyes on the Stalker don't stop the swap)", () => {
      const { w, p, s, g } = meet("firefighter", "flamethrower");
      w.zombies.holdTicks[g] = 0;
      w.zombies.hp[s] = balance.zombies.types.stalker!.hp;
      w.zombies.hp[g] = F.hp;
      const v = createBotView();
      const input = { ...NEUTRAL_INPUT };
      let gun = 0;
      let t = 0;
      for (; t < 60 * TICKS_S && w.zombies.aliveCount > 0; t++) {
        botViewFromWorld(w, "p0", v);
        botInput(v, botConfigOf(balance), ++seq, input);
        setInput(w, "p0", { ...input });
        step(w, TICK_DT_S);
        if (p.loadout.active === 1) gun++;
      }
      expect(gun).toBeGreaterThan(0);
      expect(w.zombies.aliveCount, `after ${t} ticks`).toBe(0);
    });
  });

  it("a scream makes it run as a Walker, a Smart turret and aim assist pick it as a Walker", () => {
    const as = (guard: Guard) => {
      const { w, p } = open();
      const id = put(w, guard, 18, 16);
      const s = spawnZombie(w, "screamer", 18, 19);
      w.zombies.state[s] = ZOMBIE_STATE.WINDUP;
      w.zombies.spitTicks[s] = 1;
      updateScreamers(w); // it screams now
      const b = addBuildingAt(w, { id: 1, type: "smart_turret", ownerId: "p0", gx: 28, gy: 32, rot: 0, hp: 100 })!;
      const t = turretStats(balance, "smart_turret")!;
      killZombie(w, s, null, "cheat");
      step(w, TICK_DT_S);
      const out = { x: 0, y: 0 };
      const aim = assistAim(w, p.x + 3, p.y + 0.5, 1, 0, 9, out);
      return { boost: w.zombies.boostTicks[id], turret: smartTarget(w, b, t, t.smart!, 14, 16, TICK_DT_S) === id, aim: aim === id, out };
    };
    expect(as("walker")).toMatchObject({ turret: true, aim: true });
    expect(as("walker").boost).toBeGreaterThan(0);
    expect(as("firefighter")).toEqual(as("walker"));
  });

  it("a wave with only Firefighters ends: the last ones rush, and die", () => {
    const w = createWorld({ balance, seed: 3 });
    const p = addPlayer(w, "p0", 24, 16);
    p.hp = p.maxHp = BIG;
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 4000 && w.waves.queued > 0; i++) {
      step(w, TICK_DT_S);
      for (let k = w.zombies.aliveCount - 1; k >= 0; k--) killZombie(w, w.zombies.aliveIds[k] as number, null, "cheat");
    }
    const ids = [spawnZombie(w, "firefighter", 34, 16, true), spawnZombie(w, "firefighter", 34, 18, true)];
    let rushed = false;
    for (let i = 0; i < 2400 && w.run.phase === "wave"; i++) {
      const z = w.zombies;
      const near = ids.find((id) => (z.alivePos[id] as number) >= 0);
      if (near === undefined) break;
      rushed ||= w.waves.rushing;
      const d = Math.hypot((z.x[near] as number) - p.x, (z.y[near] as number) - p.y) || 1;
      setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, aimX: ((z.x[near] as number) - p.x) / d, aimY: ((z.y[near] as number) - p.y) / d, fire: true, isMouse: true });
      step(w, TICK_DT_S);
    }
    run(w, 3);
    expect([rushed, w.run.phase, p.wallet >= 24]).toEqual([true, "build", true]);
  });
});
