/** Story 15.6: a Lineman switches turrets and floodlights off. Every rule has a Walker in its place as the control. */
import { describe, expect, it } from "vitest";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt, buildingStats, damageBuilding, type Building } from "../buildings/buildings";
import { repairBuilding } from "../buildings/repair";
import { smartTarget } from "../buildings/smartTurret";
import { turretStats } from "../buildings/turret";
import { applyZombieDamage } from "../combat/damage";
import { assistAim } from "../combat/aimAssist";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S, ZOMBIE_SLOT_HOLD_TICKS } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld } from "../core/worldSnapshot";
import { lightRadiusOf, lightsOf, setForcedBlackout } from "../decay/lightState";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT } from "../net/input";
import { activeSlot } from "../combat/loadout";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { saveDigest } from "../save/runSave";
import { updateScreamers } from "./screamer";
import { drainerNear, noteDrain } from "./lineman";
import { killZombie, removeZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, type ZombieTypeId } from "./zombieTypes";

const balance = loadBalance();
const L = balance.zombies.types.lineman!;
const OFF = ticksFor(L.drain!.offS);
const BIG = 1e6;
const GUARDS = ["lineman", "walker"] as const;
type Guard = (typeof GUARDS)[number];
const noop = (): void => {};

/** Nothing walks; p0 far away at (5, 5); a wave runs. Machines are 1 m wide: `build(…, 20, 16)` has its centre at (20.5, 16.5). */
function open() {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop, zombies: noop } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 5, 5);
  p.hp = BIG;
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, ev };
}
const build = (w: World, type: string, x = 20, y = 16): Building =>
  addBuildingAt(w, { id: w.buildings.nextId, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: buildingStats(balance, type)!.hp })!;
const cx = (b: Building): number => (b.minX + b.maxX) / 2;
const cy = (b: Building): number => (b.minY + b.maxY) / 2;
const put = (w: World, type: ZombieTypeId, x: number, y: number): number => {
  const id = spawnZombie(w, type, x, y);
  w.zombies.hp[id] = BIG;
  return id;
};
const by = (w: World, b: Building, type: ZombieTypeId, d: number): number => put(w, type, cx(b) + d, cy(b));
const move = (w: World, id: number, x: number, y: number): void => {
  w.zombies.x[id] = w.zombies.prevX[id] = x;
  w.zombies.y[id] = w.zombies.prevY[id] = y;
};
const run = (w: World, n = 1): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};
/** Ticks until machine `b` works again. */
const ticksOff = (w: World, b: Building): number => {
  for (let n = 1; n < 400; n++) {
    run(w);
    if (!b.off) return n;
  }
  return -1;
};
const of = <T extends SimEvent["type"]>(ev: SimEvent[], type: T) => ev.filter((e) => e.type === type) as Extract<SimEvent, { type: T }>[];

describe("Story 15.6: the Lineman", () => {
  it("has the agreed numbers; the cast brings it as a Fort breaker", () => {
    expect(L).toMatchObject({ hp: 60, speedMps: 1.4, damage: 15, attackIntervalS: 1.5, reward: 12, maxAlive: 2, hearsScream: true, drain: { radiusM: 4, offS: 2 } });
    expect(balance.waves.cast.families[2]).toContain("lineman");
    expect(balance.waves.cast.share.lineman).toEqual({ arrivePct: 2, pct: 3 });
    expect(balance.bots.linemanM).toBe(12);
  });

  it.each(["auto_turret", "smart_turret", "floodlight"])("%s: off at 3.99 m, on at 4.01 m; a Walker switches nothing off", (type) => {
    for (const [guard, d, off] of [["lineman", 3.99, true], ["lineman", 4.01, false], ["walker", 3.99, false], ["walker", 1, false]] as const) {
      const { w, ev } = open();
      const b = build(w, type);
      const id = by(w, b, guard, d);
      run(w);
      expect([!!b.off, of(ev, "machine.off").length], `${guard} ${d}`).toEqual([off, off ? 1 : 0]);
      if (off) expect(of(ev, "machine.off")[0]).toMatchObject({ buildingId: b.id, zombieId: id, x: w.zombies.x[id] });
    }
  });

  it("med stations, traps, mines and barricades keep working", () => {
    for (const type of ["med_station", "spike_trap", "mine", "bear_trap", "wood_barricade"]) {
      const { w } = open();
      const b = build(w, type);
      by(w, b, "lineman", 2);
      run(w, 3);
      expect(b.off, type).toBeNull();
    }
  });

  it("a turret that is off neither aims nor shoots, its shots in the air fly on, and it takes a fresh target when it is back", () => {
    for (const guard of GUARDS)
      for (const type of ["auto_turret", "smart_turret"] as const) {
        const { w, ev } = open();
        const b = build(w, type);
        const bait = by(w, b, "walker", 5);
        run(w, 40);
        const aimedAt = type === "smart_turret" ? bait : -1; // only a Smart turret keeps a target
        expect([b.targetZombie, of(ev, "turret.fired").length > 0]).toEqual([aimedAt, true]);
        for (let i = 0; i < 40 && w.projectiles.aliveCount === 0; i++) run(w);
        const flying = w.projectiles.aliveCount;
        expect(flying).toBeGreaterThan(0);
        const id = put(w, guard, cx(b), cy(b) - 3.5);
        ev.length = 0;
        run(w);
        const aim = [b.aimX, b.aimY];
        if (guard === "lineman") expect(w.projectiles.aliveCount).toBe(flying);
        move(w, bait, cx(b), cy(b) + 5);
        run(w, 60);
        const quiet = of(ev, "turret.fired").length === 0;
        expect(quiet, `${guard} ${type}`).toBe(guard === "lineman");
        if (guard === "walker") continue;
        expect([b.aimX, b.aimY, b.targetZombie]).toEqual([...aim, -1]);
        killZombie(w, id, "p0", "pistol");
        run(w, OFF - 1);
        expect(of(ev, "turret.fired")).toEqual([]);
        run(w, 40);
        expect([b.targetZombie, of(ev, "turret.fired").length > 0]).toEqual([aimedAt, true]);
      }
  });

  it("back exactly 2 s after the last one in reach was killed, was taken away or left", () => {
    for (const how of ["killed", "removed", "left"] as const) {
      const { w, ev } = open();
      const b = build(w, "auto_turret");
      const id = by(w, b, "lineman", 3);
      run(w, 100);
      const at = w.zombies.x[id] as number;
      if (how === "killed") killZombie(w, id, "p0", "pistol");
      else if (how === "removed") removeZombie(w, id);
      else move(w, id, cx(b) + 9, cy(b));
      expect(ticksOff(w, b), how).toBe(OFF);
      expect(of(ev, "machine.off")).toHaveLength(1);
      expect(of(ev, "machine.on")).toEqual([{ type: "machine.on", buildingId: b.id, x: how === "left" ? cx(b) + 9 : at, y: cy(b) }]);
      expect(w.buildings.someOff).toBe(false);
    }
  });

  it("two Linemen: one dies and nothing changes; the second's death starts the 2 s", () => {
    const { w, ev } = open();
    const b = build(w, "auto_turret");
    const a = by(w, b, "lineman", 2);
    const c = by(w, b, "lineman", -3);
    run(w, 5);
    expect(b.off?.by).toBe(a); // the nearer feeds
    killZombie(w, a, "p0", "pistol");
    run(w, OFF * 2);
    expect(b.off).toMatchObject({ ticks: OFF, by: c });
    killZombie(w, c, "p0", "pistol");
    expect(ticksOff(w, b)).toBe(OFF);
    expect([of(ev, "machine.off").length, of(ev, "machine.on").length]).toEqual([1, 1]);
  });

  it("one dies and another arrives within 2 s: no blink; a slot used again is not the same Lineman", () => {
    const { w, ev } = open();
    const b = build(w, "auto_turret");
    const a = by(w, b, "lineman", 2);
    run(w, 5);
    killZombie(w, a, "p0", "pistol");
    run(w, OFF - 1);
    const c = by(w, b, "lineman", 3);
    run(w, 5);
    expect([b.off?.ticks, b.off?.by, of(ev, "machine.off").length, of(ev, "machine.on").length]).toEqual([OFF, c, 1, 0]);
    killZombie(w, c, "p0", "pistol");
    const at = b.off!.x;
    const far = put(w, "lineman", 40, 25); // it may take the same slot
    expect(ticksOff(w, b)).toBe(OFF);
    expect(of(ev, "machine.on")[0]!.x).toBe(at);
    expect(w.zombies.x[far]).toBe(40);
  });

  it("two at the same distance: the lower slot is the one that did it, whatever the order they came in", () => {
    for (const turned of [false, true]) {
      const { w, ev } = open();
      const b = build(w, "auto_turret");
      const [low, high] = [by(w, b, "lineman", 2), by(w, b, "lineman", -2)];
      expect(low).toBeLessThan(high);
      if (turned) w.zombies.drainIds.set([high, low]);
      run(w);
      expect(ev.filter((e) => e.type === "machine.off").map((e) => (e as { zombieId: number }).zombieId)).toEqual([low]);
    }
  });

  it("comes back with a flash from where its Lineman is now; from where he last was in reach once he is dead, also when another zombie has his slot", () => {
    const back = (then: "walks off" | "walks off and dies" | "dies" | "dies, slot used again"): [number, number] => {
      const { w, ev } = open();
      const b = build(w, "auto_turret");
      const id = by(w, b, "lineman", 1);
      run(w);
      move(w, id, cx(b) + 3, cy(b)); // still in reach: his last place
      run(w);
      if (then.startsWith("walks off")) move(w, id, cx(b) + 9, cy(b));
      if (then !== "walks off") killZombie(w, id, "p0", "pistol");
      run(w, ZOMBIE_SLOT_HOLD_TICKS);
      if (then === "dies, slot used again") expect(put(w, "walker", 40, 30)).toBe(id);
      run(w, OFF + 1);
      const on = ev.find((e) => e.type === "machine.on") as { x: number; y: number };
      return [on.x - cx(b), on.y - cy(b)];
    };
    expect(back("walks off")).toEqual([9, 0]);
    expect(back("dies")).toEqual([3, 0]);
    expect(back("walks off and dies")).toEqual([3, 0]);
    expect(back("dies, slot used again")).toEqual([3, 0]);
  });

  it("pushed in and out every tick: off all the time, one event", () => {
    const { w, ev } = open();
    const b = build(w, "auto_turret");
    const id = by(w, b, "lineman", 3.99);
    for (let i = 0; i < 200; i++) {
      run(w);
      expect(b.off, `tick ${i}`).not.toBeNull();
      move(w, id, cx(b) + (i % 2 ? 3.99 : 4.01), cy(b));
    }
    expect([of(ev, "machine.off").length, of(ev, "machine.on").length, w.buildings.powerVersion]).toEqual([1, 0, 1]);
  });

  it("a floodlight in a blackout: its light leaves the rules' list in the same tick and is back with it; the buildings' version stays", () => {
    for (const guard of GUARDS) {
      const { w } = open();
      const b = build(w, "floodlight");
      const other = build(w, "floodlight", 30, 16);
      setForcedBlackout(w, 10);
      run(w);
      const v = w.buildings.version;
      expect(lightsOf(w).map((l) => [l.buildingId, lightRadiusOf(w, l)])).toEqual([[b.id, 6], [other.id, 6]]);
      const id = by(w, b, guard, -3);
      run(w);
      expect(w.lights.list.map((l) => l.buildingId), guard).toEqual(guard === "lineman" ? [other.id] : [b.id, other.id]);
      killZombie(w, id, "p0", "pistol");
      run(w, OFF - 1);
      expect(w.lights.list).toHaveLength(guard === "lineman" ? 1 : 2);
      run(w);
      expect(w.lights.list.map((l) => l.buildingId)).toEqual([b.id, other.id]);
      expect(w.buildings.version).toBe(v);
    }
  });

  it("the new build phase has every machine on, in the tick it starts, and none goes off in it", () => {
    const { w, ev } = open();
    const b = build(w, "auto_turret");
    const f = build(w, "floodlight", 22, 16);
    by(w, b, "lineman", 1);
    run(w, 3);
    expect([!!b.off, !!f.off]).toEqual([true, true]);
    startBuild(w);
    expect([b.off, f.off, w.buildings.someOff]).toEqual([null, null, false]);
    run(w); // the events of a tick go out at its end
    expect([b.off, f.off, w.buildings.someOff, of(ev, "machine.on").map((e) => e.buildingId)]).toEqual([null, null, false, [b.id, f.id]]);
    by(w, b, "lineman", 1);
    run(w, 3);
    expect([b.off, f.off]).toEqual([null, null]);
  });

  it("without a Lineman no machine is touched; one that is gone while it is off never comes back", () => {
    const { w } = open();
    const b = build(w, "auto_turret");
    by(w, b, "walker", 1);
    run(w, 10);
    expect([b.off, w.buildings.powerVersion, w.buildings.someOff]).toEqual([null, 0, false]);
    const s = open();
    const c = build(s.w, "auto_turret");
    by(s.w, c, "lineman", 1);
    run(s.w, 2);
    s.w.buildings.list.length = 0; // gone while it is off
    run(s.w, OFF + 2);
    expect(of(s.ev, "machine.on")).toEqual([]);
  });

  it("a snapshot and a save read as before while every machine is on, and carry a copy of the clock while one is off", () => {
    const { w } = open();
    const b = build(w, "auto_turret");
    const listOf = (): Record<string, unknown>[] => (snapshotWorld(w) as { buildings: { list: Record<string, unknown>[] } }).buildings.list;
    expect("off" in listOf()[0]!).toBe(false);
    const before = saveDigest(w);
    by(w, b, "lineman", 1);
    run(w);
    expect(listOf()[0]!.off).toEqual({ ...b.off });
    expect(listOf()[0]!.off).not.toBe(b.off);
    expect(saveDigest(w)).not.toBe(before);
  });

  it("an off machine is hit and repaired as any other", () => {
    for (const guard of GUARDS) {
      const { w, p } = open();
      const b = build(w, "auto_turret");
      by(w, b, guard, 2);
      run(w);
      damageBuilding(w, b, 40);
      expect(b.hp).toBe(b.maxHp - 40);
      p.wallet = 1000;
      p.x = cx(b);
      p.y = b.maxY + 1;
      w.run.phase = "build"; // repairs are for the build phase
      const r = repairBuilding(w, "p0", b.id);
      expect([r.ok, b.hp]).toEqual([true, b.maxHp]);
    }
  });

  it("the pool's list follows the living Linemen", () => {
    const { w } = open();
    const a = put(w, "lineman", 20, 16);
    put(w, "walker", 20, 17);
    const c = put(w, "lineman", 26, 16);
    expect([w.zombies.drainCount, drainerNear(w, 22, 16), drainerNear(w, 25, 16), drainerNear(w, 40, 16)]).toEqual([2, a, c, -1]);
    killZombie(w, a, null, "cheat");
    expect([w.zombies.drainCount, drainerNear(w, 22, 16)]).toEqual([1, c]);
    removeZombie(w, c);
    expect(w.zombies.drainCount).toBe(0);
    noteDrain(w, a); // (by type only: spawnZombie's own call)
    expect(w.zombies.drainCount).toBe(1);
  });

  it("a Smart turret takes it first from 10 m on, before a nearer Walker; a Walker in its place not", () => {
    for (const guard of GUARDS) {
      const { w } = open();
      const b = build(w, "smart_turret");
      const t = turretStats(balance, "smart_turret")!;
      const near = by(w, b, "walker", 5);
      const id = by(w, b, guard, -9);
      run(w);
      expect(smartTarget(w, b, t, t.smart!, cx(b), cy(b), TICK_DT_S), guard).toBe(guard === "lineman" ? id : near);
    }
  });

  it("a scream makes it run as a Walker, and aim assist picks it as a Walker", () => {
    const as = (guard: Guard) => {
      const { w, p } = open();
      const id = put(w, guard, 14, 5);
      const s = spawnZombie(w, "screamer", 14, 8);
      w.zombies.state[s] = ZOMBIE_STATE.WINDUP;
      w.zombies.spitTicks[s] = 1;
      updateScreamers(w);
      const boost = w.zombies.boostTicks[id];
      killZombie(w, s, null, "cheat");
      run(w);
      const out = { x: 0, y: 0 };
      return { boost, aim: assistAim(w, p.x + 3, p.y + 0.5, 1, 0, 9, out) === id, out };
    };
    expect(as("walker").aim).toBe(true);
    expect(as("walker").boost).toBeGreaterThan(0);
    expect(as("lineman")).toEqual(as("walker"));
  });

  it("weapons hurt it as a Walker", () => {
    const { w } = open();
    const ids = GUARDS.map((g) => put(w, g, 20, 16));
    for (const id of ids) applyZombieDamage(w, id, 20, 1, 0, 0, "p0", "pistol");
    expect(ids.map((id) => BIG - (w.zombies.hp[id] as number))).toEqual([20, 20]);
  });

  describe("bots", () => {
    /** Aim of p0 at (10, 16): the guard `d` m east, a Walker 4 m north; a second bot at `mate`. */
    const aims = (guard: Guard, d: number, mate?: number, weapon?: "hunting_rifle"): "guard" | "other" => {
      const { w, p } = open();
      if (weapon) activeSlot(p.loadout).weapon = weapon;
      move2(p, 10, 16);
      if (mate !== undefined) addPlayer(w, "p1", mate, 16).hp = BIG;
      put(w, guard, 10 + d, 16);
      put(w, "walker", 10, 12);
      const v = createBotView();
      botViewFromWorld(w, "p0", v);
      const input = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, input);
      return Math.abs(input.aimX) > Math.abs(input.aimY) ? "guard" : "other";
    };
    const move2 = (p: { x: number; y: number }, x: number, y: number): void => {
      p.x = x;
      p.y = y;
    };

    it("the nearest one within 12 m shoots it before a nearer Walker; not beyond, not when another is nearer, not a Walker", () => {
      expect([aims("lineman", 9), aims("walker", 9)]).toEqual(["guard", "other"]);
      expect([aims("lineman", 9, 14), aims("lineman", 9, 6)]).toEqual(["other", "guard"]);
      expect([aims("lineman", 11.9, undefined, "hunting_rifle"), aims("lineman", 12.1, undefined, "hunting_rifle")]).toEqual(["guard", "other"]);
    });
  });

  it("a wave with only Linemen ends: the last ones rush, and die; its turrets are back", () => {
    const w = createWorld({ balance, seed: 3 });
    const p = addPlayer(w, "p0", 24, 16);
    p.hp = p.maxHp = BIG;
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 4000 && w.waves.queued > 0; i++) {
      step(w, TICK_DT_S);
      for (let k = w.zombies.aliveCount - 1; k >= 0; k--) killZombie(w, w.zombies.aliveIds[k] as number, null, "cheat");
    }
    const b = build(w, "auto_turret", 26, 15);
    const ids = [spawnZombie(w, "lineman", 34, 16, true), spawnZombie(w, "lineman", 34, 18, true)];
    let rushed = false;
    let off = false;
    let seq = 0;
    for (let i = 0; i < 2400 && w.run.phase === "wave"; i++) {
      const z = w.zombies;
      const near = ids.find((id) => (z.alivePos[id] as number) >= 0);
      if (near === undefined) break;
      rushed ||= w.waves.rushing;
      off ||= !!b.off;
      const d = Math.hypot((z.x[near] as number) - p.x, (z.y[near] as number) - p.y) || 1;
      setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, aimX: ((z.x[near] as number) - p.x) / d, aimY: ((z.y[near] as number) - p.y) / d, fire: off, isMouse: true });
      step(w, TICK_DT_S);
    }
    run(w, 3);
    expect([rushed, off, w.run.phase, b.off, p.wallet >= 24]).toEqual([true, true, "build", null, true]);
  });
});
