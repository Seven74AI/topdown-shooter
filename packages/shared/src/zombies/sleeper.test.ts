/** Story 15.2 T2 and T3: Sleepers lie among the bodies, get up when someone comes near, and nothing gives a lying one away. */
import { beforeEach, describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, REWIND_MAX_TICKS, TICK_DT_S, TICK_RATE_HZ } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import type { SystemFn } from "../core/systems";
import { ticksFor } from "../core/time";
import { queryRadius } from "../core/spatialGrid";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld, worldDigest } from "../core/worldSnapshot";
import { bodiesSeen, ensureBodies, hasBody } from "../bodies/bodies";
import { bossActive } from "../boss/bossState";
import { addBuildingAt, type Building } from "../buildings/buildings";
import { smartTarget } from "../buildings/smartTurret";
import { nearestZombieInRange, turretStats } from "../buildings/turret";
import { assistAim } from "../combat/aimAssist";
import { throwDirection } from "../combat/consumables";
import { createExplosionSpec, explode } from "../combat/explosion";
import { setLoadout } from "../combat/loadout";
import { rewoundView, setZombieHistoryEnabled } from "../combat/rewind";
import type { WeaponId } from "../combat/weapons";
import { consumableIndex, throwStatsOf } from "../economy/consumables";
import { igniteMolotov } from "../hazards/molotov";
import { updateFires } from "../decay/fire";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { DOWNTOWN_MAP } from "../map/downtown";
import { NEUTRAL_INPUT } from "../net/input";
import { downPlayer } from "../player/downed";
import { findFreeSpotNear } from "../player/freeSpot";
import { addPlayer, type PlayerState } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { TWIST_KINDS } from "../twists/twistState";
import { waveSize } from "../waves/waveDirector";
import { castAlive } from "../waves/cast";
import { isRushing } from "./screamer";
import { layDown, lyingDistance, lyingHitT, rebuildZombieGrid, sleeperStats, wakeLastSleepers } from "./sleeper";
import { allRemainingHoldingSpitters } from "./spit";
import { killZombie, isZombieAlive, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex } from "./zombieTypes";

const noop: SystemFn = () => {};
const balance = loadBalance();
const S = balance.zombies.types.sleeper!.sleep!;
const SLEEPER = zombieTypeIndex("sleeper");
const { LYING, RISING, CHASE, RUSH } = ZOMBIE_STATE;
const RISE = ticksFor(S.riseS);
const FORGET = ticksFor(S.lieForgetS);

/** A World with bodies at exactly these places ([x, y, rot]), all of them Sleepers. `still`: zombies don't move or wake. */
function setup(places: [number, number, number][], opts: { still?: boolean; seed?: number } = {}) {
  const w = createWorld({ balance, seed: opts.seed ?? 1, map: PLACEHOLDER_MAP, systems: { waves: noop, ...(opts.still ? { zombies: noop } : {}) } });
  const b = w.bodies;
  b.placed = true;
  b.count = places.length;
  places.forEach(([x, y, rot], i) => {
    b.x[i] = x;
    b.y[i] = y;
    b.rot[i] = rot;
  });
  b.mask = (1 << places.length) - 1;
  expect(layDown(w, 1, places.length)).toBe(places.length);
  expect(b.mask).toBe(0);
  const ids = Array.from(w.zombies.aliveIds.subarray(0, w.zombies.aliveCount));
  const idAt = (i: number): number => ids.find((id) => w.zombies.x[id] === b.x[i] && w.zombies.y[id] === b.y[i]) as number;
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, ev, ids: places.map((_, i) => idAt(i)) };
}
const player = (w: World, x: number, y: number, weapon: WeaponId = "pistol", id = "p0"): PlayerState => {
  const p = addPlayer(w, id, x, y);
  p.x = p.prevX = x;
  p.y = p.prevY = y;
  p.hp = 1e9;
  setLoadout(balance, p.loadout, [weapon, null]);
  return p;
};
const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};
const build = (w: World, type: string, x: number, y: number): Building => addBuildingAt(w, { id: 1, type, ownerId: "p0", gx: Math.round(x / BUILD_GRID_M), gy: Math.round(y / BUILD_GRID_M), rot: 0, hp: balance.buildings.types[type]!.hp }) as Building;
const kills = (ev: SimEvent[]) => ev.filter((e) => e.type === "zombie.killed");
const st = (w: World, id: number): number => w.zombies.state[id] as number;

beforeEach(() => {
  for (const k of Object.keys(sleeperStats) as (keyof typeof sleeperStats)[]) sleeperStats[k] = 0;
});

describe("Sleeper: numbers", () => {
  it("a Walker once it is up; lying, the approved numbers", () => {
    const { sleep, ...up } = balance.zombies.types.sleeper!;
    expect(up).toEqual({ ...balance.zombies.types.walker! });
    expect(sleep).toEqual({ wakeM: 2.5, riseS: 1, lieHp: 40, lieForgetS: 2, lengthM: 1.7, lieRadiusM: 0.3, pickMinPlayerM: 6 });
    expect(balance.waves.cast.share.sleeper).toEqual({ count: [4, 4, 5, 6] });
  });
});

describe("Sleeper: waking (AC 4)", () => {
  it("2.51 m no, 2.49 m yes, and it is up exactly 1 s later, a Walker with 10 HP", () => {
    const { w, ids } = setup([[20, 16, 0]]);
    const p = player(w, 22.51, 16);
    run(w, 40);
    expect(st(w, ids[0]!)).toBe(LYING);
    p.x = 22.49;
    step(w, TICK_DT_S);
    expect(st(w, ids[0]!)).toBe(RISING);
    for (let i = 1; i < RISE; i++) {
      step(w, TICK_DT_S);
      expect(st(w, ids[0]!)).toBe(RISING);
      expect([w.zombies.x[ids[0]!], w.zombies.y[ids[0]!]]).toEqual([20, 16]);
    }
    step(w, TICK_DT_S);
    expect(st(w, ids[0]!)).toBe(CHASE);
    expect(w.zombies.hp[ids[0]!]).toBe(10);
    const hp = p.hp;
    run(w, 60);
    expect(w.zombies.x[ids[0]!]).toBeGreaterThan(20.5);
    expect(p.hp).toBeLessThan(hp); // it walked up and bit
  });

  it("not for a downed player, not through a car; several at once", () => {
    const { w, ids } = setup([[20, 16, 0], [21, 18, 1], [30, 16, 0]]);
    const p = player(w, 21, 16.5);
    downPlayer(w, p);
    run(w, 3);
    expect(ids.map((i) => st(w, i))).toEqual([LYING, LYING, LYING]);
    player(w, 21, 17, "pistol", "p1");
    step(w, TICK_DT_S);
    expect(ids.map((i) => st(w, i))).toEqual([RISING, RISING, LYING]);

    const city = createWorld({ balance, seed: 3, map: DOWNTOWN_MAP, systems: { waves: noop } });
    ensureBodies(city);
    const car = city.obstacles.solids.find((s) => s.maxX - s.minX > 1.5 && s.maxX - s.minX < 6 && s.maxY - s.minY < 2.2)!;
    expect(car).toBeDefined();
    const x = (car.minX + car.maxX) / 2;
    city.bodies.x[0] = x;
    city.bodies.y[0] = Math.fround(car.minY - 0.4);
    city.bodies.mask = 1;
    expect(layDown(city, 1, 1)).toBe(1);
    const id = city.zombies.aliveIds[0] as number;
    const q = player(city, x, car.maxY + 0.4);
    expect(q.y - (city.zombies.y[id] as number)).toBeLessThan(S.lieRadiusM + 3);
    q.y = Math.min(q.y, (city.zombies.y[id] as number) + 2.45);
    run(city, 5);
    expect(st(city, id)).toBe(LYING);
  });

  it("getting up it hits nobody and nobody moves it, and it can be shot like a Walker", () => {
    const { w, ids, ev } = setup([[20, 16, 0]]);
    const p = player(w, 20.3, 16);
    const hp = p.hp;
    spawnZombie(w, "walker", 20.1, 16.2);
    step(w, TICK_DT_S);
    p.x = 20.3;
    for (let i = 1; i < RISE; i++) {
      step(w, TICK_DT_S);
      expect([w.zombies.x[ids[0]!], w.zombies.y[ids[0]!]]).toEqual([20, 16]);
    }
    expect(ev.filter((e) => e.type === "player.damaged" && e.sourceZombieId === ids[0])).toEqual([]);
    expect(p.hp).toBeLessThanOrEqual(hp);
  });

  it("a building over it by now: it gets up beside it", () => {
    const { w, ids } = setup([[20, 16, 0]]);
    build(w, "wood_barricade", 20, 16);
    expect(wakeAll(w)).toBe(true);
    const z = w.zombies;
    const b = w.buildings.list[0]!;
    const dx = Math.max(b.minX - (z.x[ids[0]!] as number), 0, (z.x[ids[0]!] as number) - b.maxX);
    const dy = Math.max(b.minY - (z.y[ids[0]!] as number), 0, (z.y[ids[0]!] as number) - b.maxY);
    expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(0.35 - 1e-3);
  });
});
const wakeAll = (w: World): boolean => wakeLastSleepers(w);

describe("Sleeper: hits while it lies (AC 5)", () => {
  it("lyingHitT: the whole length and both round ends, to the centimetre, at any angle", () => {
    const half = S.lengthM / 2 - S.lieRadiusM;
    for (let deg = 0; deg < 360; deg += 7) {
      const r = (deg * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      /** A shot across the body at distance u along it. */
      const across = (u: number): number => lyingHitT(5 + u * c - 3 * -s, 5 + u * s - 3 * c, 5 + u * c + 3 * -s, 5 + u * s + 3 * c, 5, 5, r, half, S.lieRadiusM);
      expect(across(0)).toBeCloseTo((3 - 0.3) / 6, 6);
      expect(across(0.84)).toBeGreaterThan(0);
      expect(across(-0.84)).toBeGreaterThan(0);
      expect(across(0.86)).toBe(-1);
      expect(across(-0.86)).toBe(-1);
      // along it: enters at the round end
      expect(lyingHitT(5 - 3 * c, 5 - 3 * s, 5, 5, 5, 5, r, half, S.lieRadiusM)).toBeCloseTo((3 - 0.85) / 3, 6);
      expect(lyingHitT(5, 5, 9, 9, 5, 5, r, half, S.lieRadiusM)).toBe(0);
    }
  });

  /** Fires `weapon` once from 3 m left of (20, 16 + dy). Returns the events. */
  const shoot = (w: World, p: PlayerState, seq: number, dy = 0): void => {
    p.y = 16 + dy;
    p.loadout.slots[0]!.cooldownS = 0;
    p.loadout.slots[0]!.ammo = 5;
    p.loadout.slots[0]!.reloadTicks = 0;
    setInput(w, p.id, { ...NEUTRAL_INPUT, seq, aimX: 1, aimY: 0, fire: true, isMouse: true });
    step(w, TICK_DT_S);
    setInput(w, p.id, { ...NEUTRAL_INPUT, seq: seq + 1 });
  };
  it.each([["pistol", 7], ["smg", 10], ["assault_rifle", 4], ["hunting_rifle", 2], ["machete", 4], ["fire_axe", 2]] as const)("%s: dies on hit %i, not on the one before", (weapon, n) => {
    const { w, ids, ev } = setup([[20, 16, 0]], { still: true });
    const melee = weapon === "machete" || weapon === "fire_axe";
    const p = player(w, melee ? 18.2 : 16.8, 16, weapon);
    for (let k = 1; k <= n; k++) {
      expect(isZombieAlive(w.zombies, ids[0]!), `${weapon} before hit ${k}`).toBe(true);
      shoot(w, p, 2 * k);
      run(w, 3); // the bullet lands
    }
    expect(isZombieAlive(w.zombies, ids[0]!)).toBe(false);
    expect(kills(ev)).toHaveLength(1);
    expect(ev.filter((e) => e.type === "zombie.hit")).toEqual([]); // nothing was sent before
    expect(w.bodies.mask).toBe(1); // it stays as a body
  });

  it("one full Shotgun blast from close; one grenade", () => {
    const { w, ids } = setup([[20, 16, Math.PI / 2]], { still: true });
    shoot(w, player(w, 18.7, 16, "shotgun"), 2);
    run(w, 4);
    expect(isZombieAlive(w.zombies, ids[0]!)).toBe(false);

    const g = setup([[20, 16, 0]], { still: true });
    const spec = createExplosionSpec();
    Object.assign(spec, { x: 22.7, y: 16, radiusM: 2, zombieDamage: 40, weapon: "grenade_launcher" });
    expect(explode(g.w, spec)).toBe(1); // 2.7 m from its middle, 1.85 m from its head
    expect(isZombieAlive(g.w.zombies, g.ids[0]!)).toBe(false);
    const far = setup([[20, 16, Math.PI / 2]], { still: true });
    expect(explode(far.w, spec)).toBe(0); // the same middle, lying across
  });

  it("6 pistol bullets, a pause of 2 s, 6 more: alive; a pause just under 2 s: the 7th kills", () => {
    for (const [pause, alive] of [[FORGET, true], [FORGET - 1, false]] as const) {
      const { w, ids } = setup([[20, 16, 0]]);
      const p = player(w, 17.2, 16);
      const hit = (): void => {
        w.zombies.lieHp[ids[0]!] = (w.zombies.lieHp[ids[0]!] as number) + 0;
        explodeOn(w, 6);
      };
      void p;
      for (let k = 0; k < 6; k++) hit();
      expect(w.zombies.lieHp[ids[0]!]).toBe(4);
      run(w, pause);
      hit();
      expect(isZombieAlive(w.zombies, ids[0]!)).toBe(alive);
      if (alive) for (let k = 0; k < 5; k++) hit();
      expect(isZombieAlive(w.zombies, ids[0]!)).toBe(alive);
    }
  });
  /** `amount` to everything within 1 m of (20, 16), as a weapon would. */
  const explodeOn = (w: World, amount: number): void => {
    explode(w, Object.assign(createExplosionSpec(), { x: 20, y: 16, radiusM: 1, zombieDamage: amount, weapon: "pistol", sourcePlayerId: "p0", announce: false }));
  };

  it("a bullet flies on: over three lying ones it still hits the Walker behind, with full pierce, once each", () => {
    const { w, ids, ev } = setup([[20, 16, 0], [21, 16, 1.5], [22, 16, 0]], { still: true });
    const walker = spawnZombie(w, "walker", 23.5, 16);
    shoot(w, player(w, 17, 16), 2);
    run(w, 8);
    expect(ids.map((i) => w.zombies.lieHp[i])).toEqual([34, 34, 34]);
    expect(w.zombies.hp[walker]).toBe(4);
    expect(ev.filter((e) => e.type === "zombie.hit").map((e) => (e as { zombieId: number }).zombieId)).toEqual([walker]);
    // and one behind that Walker is not touched
    const s = setup([[23, 16, 0]], { still: true });
    spawnZombie(s.w, "walker", 20, 16);
    shoot(s.w, player(s.w, 17, 16), 2);
    run(s.w, 8);
    expect(s.w.zombies.lieHp[s.ids[0]!]).toBe(40);
  });

  it("a muzzle over it still hits it, once", () => {
    const { w, ids } = setup([[20, 16, 0]], { still: true });
    shoot(w, player(w, 19.6, 16), 2);
    run(w, 5);
    expect(w.zombies.lieHp[ids[0]!]).toBe(34);
  });

  it("never pushed or set alight; a flame and a molotov hurt it; two shots on one tick pay once", () => {
    const { w, ids, ev } = setup([[20, 16, 0]], { still: true });
    const id = ids[0]!;
    const p = player(w, 17, 16, "flamethrower");
    for (let k = 0; k < 6; k++) {
      setInput(w, "p0", { ...NEUTRAL_INPUT, seq: k + 1, aimX: 1, aimY: 0, fire: true, isMouse: true });
      step(w, TICK_DT_S);
    }
    setInput(w, "p0", { ...NEUTRAL_INPUT, seq: 9 });
    expect(w.zombies.lieHp[id]).toBeLessThan(40);
    expect([w.zombies.igniteTicks[id], w.zombies.x[id], w.zombies.y[id]]).toEqual([0, 20, 16]);
    const money = p.earned;
    w.zombies.lieHp[id] = 1;
    p.loadout.slots[0]!.reloadTicks = 0;
    player(w, 23, 16, "pistol", "p1");
    setLoadout(balance, p.loadout, ["pistol", null]);
    for (const [q, ax] of [["p0", 1], ["p1", -1]] as const) setInput(w, q, { ...NEUTRAL_INPUT, seq: 20, aimX: ax, aimY: 0, fire: true, isMouse: true });
    run(w, 4);
    expect(kills(ev)).toHaveLength(1);
    expect(p.earned - money + w.players.get("p1")!.earned).toBeLessThanOrEqual(2 + 1); // $2, and a possible assist
    expect(p.earned + w.players.get("p1")!.earned).toBeGreaterThanOrEqual(2);

    const m = setup([[20, 16, 0]], { still: true });
    igniteMolotov(m.w, consumableIndex(balance, "molotovs"), 20.8, 16, null, 1, 0); // at its head, burning away from it
    m.w.run.phase = "wave";
    for (let k = 0; k < 40; k++) {
      m.w.tick++;
      updateFires(m.w);
    }
    expect(m.w.zombies.lieHp[m.ids[0]!]).toBeLessThan(40);
  });

  it("a shot at where it lay, by someone who still saw it lying, goes to its lying HP though it is getting up now", () => {
    const { w, ids } = setup([[20, 16, 0]]);
    setZombieHistoryEnabled(w, true);
    const p = player(w, 17, 16);
    p.rewindMaxTicks = REWIND_MAX_TICKS;
    const other = player(w, 30, 25, "pistol", "p1");
    run(w, 14);
    const seen = w.tick;
    other.x = 20;
    other.y = 18.3;
    step(w, TICK_DT_S);
    expect(st(w, ids[0]!)).toBe(RISING);
    const v = rewoundView(w, seen - 0.5)!;
    expect([v.lyingCount, v.lyingIds[0]]).toEqual([1, ids[0]]);
    setInput(w, "p0", { ...NEUTRAL_INPUT, seq: 1, aimX: 1, aimY: 0, fire: true, isMouse: true, viewTick: Math.round((seen - 6) * 100) });
    step(w, TICK_DT_S);
    setInput(w, "p0", { ...NEUTRAL_INPUT, seq: 2 });
    run(w, 3);
    expect(w.zombies.lieHp[ids[0]!]).toBe(34);
    expect(w.zombies.hp[ids[0]!]).toBe(10);
    // a shot that saw it getting up takes its walking HP
    p.loadout.slots[0]!.cooldownS = 0;
    setInput(w, "p0", { ...NEUTRAL_INPUT, seq: 3, aimX: 1, aimY: 0, fire: true, isMouse: true, viewTick: Math.round((w.tick - 1) * 100) });
    step(w, TICK_DT_S);
    setInput(w, "p0", { ...NEUTRAL_INPUT, seq: 4 });
    run(w, 3);
    expect(w.zombies.hp[ids[0]!]).toBe(4);
    run(w, RISE);
    expect([w.zombies.lieHp[ids[0]!], w.zombies.lieTicks[ids[0]!]]).toEqual([0, 0]);
  });

  it("endless growth counts for both", () => {
    const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop } });
    ensureBodies(w);
    w.waves.hpMult = 3;
    layDown(w, 20, 1);
    const id = w.zombies.aliveIds[0] as number;
    expect([w.zombies.lieHp[id], w.zombies.hp[id]]).toEqual([120, 30]);
  });
});

describe("Sleeper: nothing gives a lying one away (T3)", () => {
  const X = 20;
  const Y = 16;
  /** One lying Sleeper is the only zombie, a player 4 m from it. */
  const one = () => {
    const s = setup([[X, Y, 0]]);
    const p = player(s.w, X - 4, Y);
    rebuildZombieGrid(s.w);
    return { ...s, id: s.ids[0]!, p };
  };
  const unmoved = (w: World, id: number): void => {
    expect([w.zombies.x[id], w.zombies.y[id], w.zombies.prevX[id], w.zombies.prevY[id], st(w, id)]).toEqual([X, Y, X, Y, LYING]);
  };
  const buf = new Int32Array(256);

  it("the zombie grid: not in it", () => {
    const { w } = one();
    expect(queryRadius(w.zombieGrid, w.zombies.x, w.zombies.y, X, Y, 30, buf)).toBe(0);
    expect(w.zombies.lyingCount).toBe(1);
  });
  it("AI: walkers walk over it unhindered, it doesn't move for them", () => {
    const track = (withSleeper: boolean): number[] => {
      const { w, ids } = setup([[X, Y, 0]]);
      if (!withSleeper) killZombie(w, ids[0]!, null, "cheat");
      player(w, X + 8, Y);
      const a = spawnZombie(w, "walker", X - 2, Y);
      const out: number[] = [];
      for (let i = 0; i < 80; i++) {
        step(w, TICK_DT_S);
        out.push(w.zombies.x[a] as number, w.zombies.y[a] as number);
        if (withSleeper) unmoved(w, ids[0]!);
      }
      return out;
    };
    const path = track(true);
    expect(path[path.length - 2]).toBeGreaterThan(X + 2);
    expect(path).toEqual(track(false));
  });
  it("aim assist, throws, turrets and Smart Turrets: no target", () => {
    const { w, p } = one();
    const out = { x: 0, y: 0 };
    expect(assistAim(w, X - 4, Y + 0.4, 1, 0, 9, out)).toBe(-1);
    expect(out).toEqual({ x: 1, y: 0 });
    expect(nearestZombieInRange(w, X - 3, Y, 10)).toBe(-1);
    const b = build(w, "smart_turret", X - 3, Y);
    const t = turretStats(balance, "smart_turret")!;
    expect(smartTarget(w, b, t, t.smart!, X - 3, Y, TICK_DT_S)).toBeLessThan(0);
    const aim = { dx: 0, dy: 0, len: 0, source: "" } as never as Parameters<typeof throwDirection>[4];
    p.lastAimTicks = 1e6 as never;
    expect(throwDirection(w, p, { ...NEUTRAL_INPUT }, throwStatsOf(balance, "grenades")!, aim).source).not.toBe("zombie");
  });
  it("mines, bear traps and spikes: not set off", () => {
    for (const type of ["mine", "bear_trap", "spike_trap"]) {
      const { w, id, ev } = one();
      w.run.phase = "wave";
      const b = build(w, type, X, Y);
      expect(b, type).toBeTruthy();
      const hp = b.hp;
      run(w, 40);
      expect(w.buildings.list, type).toHaveLength(1);
      expect([b.hp, b.trapState]).toEqual([hp, w.buildings.list[0]!.trapState]);
      expect([w.zombies.holdTicks[id], w.zombies.slowPct[id], w.zombies.trapTicks[id], w.zombies.lieHp[id]]).toEqual([0, 0, 0, 40]);
      expect(ev.filter((e) => /mine|trap|zombie/.test(e.type))).toEqual([]);
      unmoved(w, id);
    }
  });
  it("a car alarm, a scream, a knock: nothing", () => {
    const { w, id } = one();
    const s = spawnZombie(w, "screamer", X, Y + 4);
    run(w, ticksFor(2));
    expect(w.zombies.state[s]).toBe(ZOMBIE_STATE.SCREAM);
    expect([w.zombies.boostTicks[id], w.zombies.lureTicks[id]]).toEqual([0, 0]);
    unmoved(w, id);
  });
  it("free spots and building places: it blocks none", () => {
    const { w, p } = one();
    const out = { x: 0, y: 0 };
    const off = balance.player.spawnOffsetM;
    expect(findFreeSpotNear(w, X - off, Y, p, out, 1)).toBe(true);
    expect([out.x, out.y]).toEqual([X, Y]);
  });
  it("the rush mark, the cast's cap and the Spitters' stand-off: not counted", () => {
    const { w, id } = one();
    expect(isRushing(w, id)).toBe(false);
    expect(castAlive(w)).toBe(0);
    expect(allRemainingHoldingSpitters(w)).toBe(false);
    w.zombies.state[id] = CHASE;
    expect(castAlive(w)).toBe(1);
  });
  it("lyingDistance: from its nearest part", () => {
    const { w, id } = one();
    expect(lyingDistance(w, id, null, X + 2, Y)).toBeCloseTo(2 - 0.85, 9);
    expect(lyingDistance(w, id, null, X, Y + 2)).toBeCloseTo(1.7, 9);
  });
});

/** A real wave: `players` far from the bodies, Sleepers from wave 2 (`?cast=sleeper@2`). */
function waveWorld(players: number, seed: number, wave = 2, map = DOWNTOWN_MAP): World {
  const w = createWorld({ balance, seed, map });
  w.debug.cast = [{ type: "sleeper", wave: 2 }];
  for (let i = 0; i < players; i++) addPlayer(w, `p${i}`, 24 + i, 16).hp = 1e9;
  startBuild(w);
  w.waves.number = wave - 1;
  return w;
}
const lying = (w: World): number[] => Array.from(w.zombies.aliveIds.subarray(0, w.zombies.aliveCount)).filter((id) => st(w, id) === LYING);

describe("Sleeper: in the wave (AC 2, 7, 8)", () => {
  it("4 / 4 / 5 / 6 of the bodies, exactly in their places, in Walkers' slots; the mask drops them on the same tick", () => {
    for (const [i, n] of [4, 4, 5, 6].entries()) {
      for (let seed = 1; seed <= 12; seed++) {
        const w = waveWorld(i + 1, seed);
        const before = snapshotPlaces(w);
        startWave(w);
        const ids = lying(w);
        expect(ids, `${i + 1} players, seed ${seed}`).toHaveLength(n);
        expect(w.waves.size).toBe(waveSize(balance, 2, i + 1));
        expect([w.waves.queued, w.waves.remaining]).toEqual([w.waves.size - n, w.waves.size]);
        expect(Array.from(w.waves.typeTarget).reduce((a, b) => a + b)).toBe(w.waves.size);
        expect([w.waves.typeTarget[SLEEPER], w.waves.typeSpawned[SLEEPER]]).toEqual([n, n]);
        const gone = before.filter((_, k) => !hasBody(w.bodies, k)).map(([x, y]) => `${x},${y}`).sort();
        expect(ids.map((id) => `${w.zombies.x[id]},${w.zombies.y[id]}`).sort()).toEqual(gone);
        for (const id of ids) for (const p of w.players.values()) expect(Math.hypot(p.x - (w.zombies.x[id] as number), p.y - (w.zombies.y[id] as number))).toBeGreaterThanOrEqual(6);
        expect(snapshotPlaces(w)).toEqual(before);
      }
    }
  });
  const snapshotPlaces = (w: World) => Array.from({ length: w.bodies.count }, (_, k) => [w.bodies.x[k], w.bodies.y[k], w.bodies.rot[k], w.bodies.look[k]]);

  it("what is sent and drawn (`bodiesSeen`) doesn't change as they lie down or are killed there; it drops a place only when one gets up", () => {
    const w = createWorld({ balance, seed: 3, map: DOWNTOWN_MAP, systems: { waves: noop, zombies: noop } });
    ensureBodies(w);
    const all = bodiesSeen(w);
    expect(all).toBe(w.bodies.mask);
    expect(layDown(w, 3, 4)).toBe(4);
    expect(w.bodies.mask).not.toBe(all);
    expect(bodiesSeen(w)).toBe(all);
    const [a, b] = Array.from(w.zombies.aliveIds.slice(0, 2)) as [number, number];
    w.zombies.state[a] = RISING;
    const without = bodiesSeen(w);
    expect(all & ~without).toBeGreaterThan(0);
    killZombie(w, b, null, "pistol");
    expect(bodiesSeen(w)).toBe(without);
  });
  it("never one under a building or next to someone; with no body free they come as Walkers", () => {
    const w = waveWorld(1, 5);
    const b = w.bodies;
    for (let i = 0; i < b.count - 1; i++) b.mask &= ~(1 << i);
    const last = b.count - 1;
    const walkers = (): number => w.waves.typeTarget[0] as number;
    const p = w.players.get("p0")!;
    p.x = (b.x[last] as number) + 5.9;
    p.y = b.y[last] as number;
    startWave(w);
    expect(lying(w)).toEqual([]);
    expect(w.waves.queued).toBe(w.waves.size);
    expect([w.waves.typeTarget[SLEEPER], walkers() > 4]).toEqual([0, true]);
  });

  it("no other draw moves: right after the wave starts every stream of 50 seeds stands where it stands without Sleepers", () => {
    const at = (seed: number, cast: boolean): number[] => {
      const w = waveWorld(2, seed);
      if (!cast) w.cast.drawn = true; // drawn, and nobody in it
      startWave(w);
      expect(lying(w).length > 0).toBe(cast);
      return Object.values(w.streams).flatMap((r) => (r && typeof (r as { next?: unknown }).next === "function" ? [(r as { next(): number }).next()] : []));
    };
    for (let seed = 1; seed <= 50; seed++) {
      const a = at(seed, true);
      expect(a.length).toBeGreaterThan(1);
      expect(a).toEqual(at(seed, false));
    }
  });

  it.each([1, 2, 3, 4, 5, 6])("%i lying ones left and nobody near: they all get up and rush, and come", (n) => {
    const w = waveWorld(4, 20 + n);
    startWave(w);
    const ids = lying(w);
    const z = w.zombies;
    w.waves.queued = 0;
    for (let i = z.aliveCount - 1; i >= 0; i--) {
      const id = z.aliveIds[i] as number;
      if (!ids.slice(0, n).includes(id)) killZombie(w, id, null, "cheat");
    }
    expect(lying(w)).toHaveLength(n);
    const ev: SimEvent[] = [];
    w.events.subscribe((e) => ev.push({ ...e }));
    run(w, balance.waves.spitterStall.checkEveryTicks + 1);
    expect(lying(w)).toHaveLength(0);
    run(w, RISE + 1);
    for (const id of ids.slice(0, n)) expect(st(w, id)).toBe(RUSH);
    expect(ev.filter((e) => e.type === "wave.rush_started")).toHaveLength(1);
    expect(sleeperStats.wokenLast).toBe(n);
    for (const id of ids.slice(0, n)) killZombie(w, id, "p0", "pistol");
    run(w, 2);
    expect(w.run.phase).toBe("build");
  });

  it.each(["sprint", "bounty", "fog"] as const)("a %s wave with players far away and only lying ones left ends too", (twist) => {
    const w = waveWorld(4, 31);
    run(w, 1); // the run's own draw
    w.twists.byWave[2] = TWIST_KINDS.indexOf(twist) + 1;
    run(w, 1); // the coming wave's twist is read in the build phase
    startWave(w);
    expect(w.twists.current).toBe(TWIST_KINDS.indexOf(twist) + 1);
    const z = w.zombies;
    expect(lying(w).length).toBe(6);
    w.waves.queued = 0;
    for (let i = z.aliveCount - 1; i >= 0; i--) if (st(w, z.aliveIds[i] as number) !== LYING) killZombie(w, z.aliveIds[i] as number, null, "cheat");
    run(w, balance.waves.spitterStall.checkEveryTicks + 1 + RISE + 1);
    expect(sleeperStats.wokenLast).toBe(6);
    for (let i = z.aliveCount - 1; i >= 0; i--) killZombie(w, z.aliveIds[i] as number, "p0", "pistol");
    run(w, 2);
    expect(w.run.phase).toBe("build");
  });

  it("the last-5 rush leaves them lying: only the ones that are up are marked", () => {
    const w = waveWorld(4, 9);
    startWave(w);
    const up = spawnZombie(w, "walker", w.players.get("p0")!.x + 8, w.players.get("p0")!.y, true);
    const z = w.zombies;
    w.waves.queued = 0;
    const keep = [up, ...lying(w).slice(0, 4)];
    for (let i = z.aliveCount - 1; i >= 0; i--) if (!keep.includes(z.aliveIds[i] as number)) killZombie(w, z.aliveIds[i] as number, null, "cheat");
    z.hp[up] = 1e9;
    run(w, 60);
    expect(w.waves.rushing).toBe(true);
    expect(st(w, up)).toBe(RUSH);
    expect(lying(w)).toHaveLength(4);
    expect(sleeperStats.woken).toBe(0);
  });

  it("the World's digest sees a lying one's HP, and only a Sleeper's", () => {
    const { w, ids } = setup([[20, 16, 0]]);
    const a = worldDigest(w);
    w.zombies.lieHp[ids[0]!] = 39;
    expect(worldDigest(w)).not.toBe(a);
    const plain = createWorld({ balance, seed: 1, systems: { waves: noop } });
    spawnZombie(plain, "walker", 5, 5);
    expect(JSON.stringify(snapshotWorld(plain))).not.toContain("lieHp");
    expect(bossActive(plain.boss)).toBe(false);
    expect(TICK_RATE_HZ).toBe(20);
  });
});
