/** Story 15.6: a Lineman switches turrets and floodlights off. Every rule has a Walker in its place as the control. */
import { describe, expect, it } from "vitest";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt, buildingStats, damageBuilding, relocateBuilding, type Building } from "../buildings/buildings";
import { repairBuilding } from "../buildings/repair";
import { sellBuilding } from "../buildings/sell";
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
import { lightRadiusOf, lightsOf, refreshBlackout, setForcedBlackout, wavePct } from "../decay/lightState";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT } from "../net/input";
import { activeSlot } from "../combat/loadout";
import { addPlayer } from "../player/player";
import { castVote, endRun, endWave, setBuildReady, startBuild, startWave } from "../run/runStateMachine";
import { DOWNTOWN_MAP } from "../map/downtown";
import { bulletLineClear } from "../combat/cover";
import { startNext } from "../events/testEvents";
import { EVENT_PHASE } from "../events/eventState";
import { restoreRunSave, resumeSavedRun } from "../save/restore";
import { playToBuild } from "../save/saveFixtures";
import { captureRunSave, saveDigest, type RunSave } from "../save/runSave";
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

  // Designer 2026-12-25, choice 24 B: "They still wait the 2 seconds, same as in the middle of a wave".
  it("24 B: he is the wave's last zombie: the build phase starts in that tick and every machine is back exactly 2 s after his death, none goes off in it", () => {
    const { w, ev } = open();
    const b = build(w, "auto_turret");
    const f = build(w, "floodlight", 22, 16);
    const id = by(w, b, "lineman", 1);
    run(w, 3);
    ev.length = 0;
    killZombie(w, id, "p0", "pistol");
    startBuild(w);
    for (let n = 1; n < OFF; n++) {
      run(w);
      expect([b.off?.ticks, f.off?.ticks, w.buildings.someOff, lightsOf(w).length], `tick ${n}`).toEqual([OFF - n, OFF - n, true, 0]);
    }
    expect(of(ev, "machine.on")).toEqual([]);
    run(w);
    expect([w.run.phase, b.off, f.off, w.buildings.someOff, lightsOf(w).length, of(ev, "machine.on").map((e) => e.buildingId)]).toEqual(["build", null, null, false, 1, [b.id, f.id]]);
    by(w, b, "lineman", 1); // (only a cheat puts one there) he feeds in a wave only
    run(w, 3);
    expect([b.off, f.off]).toEqual([null, null]);
  });

  /** A real run (its waves too) at the end of wave `wave`: its last zombie, a Lineman beside turret `b`, has just died; the wave ends by itself in the next tick (wave 10: has ended). */
  const lastOne = (wave: number) => {
    const { world: w, seats } = playToBuild({ players: 1, waves: wave - 1, buildings: 2 });
    const p = [...w.players.values()][0]!;
    p.hp = p.maxHp = BIG;
    const b = addBuildingAt(w, { id: w.buildings.nextId, type: "auto_turret", ownerId: p.id, gx: 40, gy: 30, rot: 0, hp: 100 })!;
    startWave(w);
    w.waves.queued = 0;
    for (let k = w.zombies.aliveCount - 1; k >= 0; k--) removeZombie(w, w.zombies.aliveIds[k] as number);
    const id = spawnZombie(w, "lineman", cx(b) + 1, cy(b), true);
    w.zombies.hp[id] = BIG;
    run(w);
    expect([w.run.phase, w.zombies.aliveCount, b.off?.ticks]).toEqual(["wave", 1, OFF]);
    killZombie(w, id, p.id, "pistol");
    if (wave === 10) endWave(w); // (the Behemoth would hold it)
    const ev: SimEvent[] = [];
    w.events.subscribe((e) => ev.push({ ...e }));
    return { w, p, b, ev, seats };
  };

  it("24 B: every way on from his death keeps the 2 s: build phase, build phase skipped, vote then Stay, vote then Extract; results have all on at once", () => {
    for (const way of ["build", "skipped", "stay", "extract", "results"] as const) {
      const { w, p, b, ev } = lastOne(way === "stay" || way === "extract" ? 10 : 3);
      const phases = new Set<string>();
      if (way === "results") {
        endRun(w);
        w.events.flush();
        expect([w.run.phase, b.off, w.buildings.someOff, of(ev, "machine.on").length]).toEqual(["results", null, false, 1]);
        continue;
      }
      run(w);
      phases.add(w.run.phase);
      if (way === "skipped") setBuildReady(w, p.id, true);
      if (way === "stay" || way === "extract") castVote(w, p.id, way); // everybody has voted: it closes after 1 s
      let n = 1;
      while (b.off && n < 400) {
        run(w);
        n++;
        phases.add(w.run.phase);
      }
      expect([n, w.buildings.someOff, of(ev, "machine.on").length], way).toEqual([OFF, false, 1]);
      expect([...phases], way).toEqual({ build: ["build"], skipped: ["build", "wave"], stay: ["vote", "build"], extract: ["vote", "extract"] }[way]);
    }
  });

  it("24 B: a save in the build phase or in the vote keeps the clock, and the restored run ends it after the rest of the 2 s", () => {
    for (const [wave, phase] of [[3, "build"], [10, "vote"]] as const) {
      const { w, b, seats } = lastOne(wave);
      run(w, 15);
      expect([w.run.phase, b.off?.ticks]).toEqual([phase, OFF - 15]);
      const save = JSON.parse(JSON.stringify(captureRunSave(w, seats, { runId: "11111111-1111-4111-8111-111111111111", district: "downtown", bannedSeats: [] }))) as RunSave;
      const r = restoreRunSave(save, { balance, map: DOWNTOWN_MAP }).world;
      resumeSavedRun(r);
      const c = r.buildings.list.find((o) => o.id === b.id)!;
      expect([r.run.phase, c.off?.ticks, r.buildings.someOff]).toEqual([phase, OFF - 15, true]);
      expect(ticksOff(r, c), phase).toBe(OFF - 15);
      expect(r.buildings.someOff).toBe(false);
    }
  });

  it("24 B: moved in the build phase while it is off, it comes back at its time where it stands now; sold, it never comes back", () => {
    for (const how of ["moved", "sold"] as const) {
      const { w, p, b, ev } = lastOne(3);
      run(w, 5);
      expect(w.run.phase).toBe("build");
      if (how === "moved") expect(relocateBuilding(w, b, b.gx + 4, b.gy, 0)).toBe(true);
      else expect(sellBuilding(w, p.id, b.id).ok).toBe(true);
      run(w, OFF - 6);
      expect([w.buildings.someOff, of(ev, "machine.on").length], how).toEqual([how === "moved", 0]);
      run(w);
      expect([w.buildings.someOff, of(ev, "machine.on").map((e) => e.buildingId)], how).toEqual([false, how === "moved" ? [b.id] : []]);
    }
  });

  it("a turret doesn't fire in the very tick a Lineman comes in reach, and fires again in the tick it is back", () => {
    for (const guard of GUARDS) {
      const { w, ev } = open();
      const b = build(w, "auto_turret");
      by(w, b, "walker", 5);
      run(w, 40);
      const loaded = (): number => {
        b.fireCooldownS = 0;
        ev.length = 0;
        run(w);
        return of(ev, "turret.fired").length;
      };
      expect(loaded()).toBe(1);
      const id = by(w, b, guard, -3.9);
      expect(loaded(), guard).toBe(guard === "lineman" ? 0 : 1);
      if (guard === "walker") continue;
      killZombie(w, id, "p0", "pistol");
      run(w, OFF - 1);
      expect(b.off?.ticks).toBe(1);
      expect([loaded(), b.off]).toEqual([1, null]);
    }
  });

  it("the second Lineman takes over with his own slot and generation: it comes back from where he is now", () => {
    const { w, ev } = open();
    const b = build(w, "auto_turret");
    const a = by(w, b, "lineman", 2);
    const c = by(w, b, "lineman", -3);
    w.zombies.generation[c] = (w.zombies.generation[a] as number) + 1; // his slot was used before
    run(w, 2);
    expect(b.off?.by).toBe(a);
    killZombie(w, a, "p0", "pistol");
    run(w);
    expect(b.off).toMatchObject({ by: c, gen: w.zombies.generation[c] });
    move(w, c, cx(b) - 9, cy(b));
    run(w, OFF + 1);
    expect(of(ev, "machine.on").map((e) => e.x)).toEqual([cx(b) - 9]);
  });

  it("through walls: a building of the map between them changes nothing (AC 2)", () => {
    for (const guard of GUARDS) {
      const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: noop, zombies: noop } });
      addPlayer(w, "p0", 5, 5).hp = BIG;
      w.run.phase = "wave";
      // a box a bullet can't cross, thin enough for both to stand clear of it within 3.9 m
      const box = w.obstacles.shotBlockers.find((o) => o.maxX - o.minX < 2.4 && o.minX > 4 && o.maxX < DOWNTOWN_MAP.widthM - 4)!;
      const y = (box.minY + box.maxY) / 2;
      const b = addBuildingAt(w, { id: 1, type: "auto_turret", ownerId: "p0", gx: Math.floor((box.minX - 1.1) / BUILD_GRID_M), gy: Math.round((y - 0.5) / BUILD_GRID_M), rot: 0, hp: 100 })!;
      const id = put(w, guard, cx(b) + 3.9, cy(b));
      expect(w.zombies.x[id]).toBeGreaterThan(box.maxX);
      expect(bulletLineClear(w, cx(b), cy(b), w.zombies.x[id] as number, cy(b))).toBe(false);
      run(w);
      expect(!!b.off, guard).toBe(guard === "lineman");
    }
  });

  it("a car alarm draws him as it draws a Walker, and what he passes goes off", () => {
    const walk = (guard: Guard) => {
      const w = createWorld({ balance, seed: 11, map: DOWNTOWN_MAP, systems: { waves: noop } });
      addPlayer(w, "p0", 24, 16).hp = BIG;
      startBuild(w);
      startWave(w);
      startNext(w, "car_alarm");
      for (let i = 0; i < 600 && w.special.active.phase !== EVENT_PHASE.ALARM; i++) run(w); // it starts by itself
      expect(w.special.active.phase).toBe(EVENT_PHASE.ALARM);
      const car = w.special.carAlarm;
      const [x, y] = [(car.minX + car.maxX) / 2, (car.minY + car.maxY) / 2];
      const id = put(w, guard, x, y + (y < 16 ? 7 : -7));
      const b = addBuildingAt(w, { id: 1, type: "floodlight", ownerId: "p0", gx: Math.round((x + 2) / BUILD_GRID_M), gy: Math.round((y + (y < 16 ? 2 : -3)) / BUILD_GRID_M), rot: 0, hp: 100 })!;
      let lured = 0;
      let off = 0;
      const d0 = Math.hypot((w.zombies.x[id] as number) - x, (w.zombies.y[id] as number) - y);
      for (let i = 0; i < 80; i++) {
        run(w);
        if ((w.zombies.lureTicks[id] as number) > 0) lured++;
        if (b.off) off++;
      }
      return { lured, off, nearer: d0 - Math.hypot((w.zombies.x[id] as number) - x, (w.zombies.y[id] as number) - y) };
    };
    const [l, k] = [walk("lineman"), walk("walker")];
    expect(l.lured).toBeGreaterThan(40);
    expect(l.lured).toBe(k.lured);
    expect(l.nearer).toBeGreaterThan(2);
    expect([l.off > 20, k.off]).toEqual([true, 0]);
  });

  it("a power failure, also in the Generator's lit wave: he takes the floodlight's light and nothing else of the night", () => {
    for (const generator of [false, true])
      for (const guard of GUARDS) {
        const { w } = open();
        const b = build(w, "floodlight");
        w.waves.number = balance.objectives.generator.lightsWave;
        w.objective.lights = generator;
        w.lights.powerFailure = true;
        refreshBlackout(w);
        const pct = w.lights.blackoutPct;
        // the wave's own darkness, or (the Generator keeps the streetlights on) the failure's
        expect(pct).toBe(generator ? balance.decay.blackout.powerFailureLightPct : wavePct(w, w.waves.number) || balance.decay.blackout.powerFailureLightPct);
        const id = by(w, b, guard, 3);
        run(w);
        expect([lightsOf(w).length, w.lights.blackoutPct], `${guard} ${generator}`).toEqual([guard === "lineman" ? 0 : 1, pct]);
        killZombie(w, id, "p0", "pistol");
        run(w, OFF);
        expect([lightsOf(w).map((o) => lightRadiusOf(w, o)), w.lights.blackoutPct]).toEqual([[6], pct]);
      }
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
      const want = (): number => smartTarget(w, b, t, t.smart!, cx(b), cy(b), TICK_DT_S);
      for (const [d, first] of [[9, true], [9.99, true], [10.01, false]] as const) {
        move(w, id, cx(b) - d, cy(b));
        run(w);
        expect(want(), `${guard} ${d}`).toBe(guard === "lineman" && first ? id : near);
      }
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
    let both = false;
    let seq = 0;
    for (let i = 0; i < 2400 && w.run.phase === "wave"; i++) {
      const z = w.zombies;
      const near = ids.find((id) => (z.alivePos[id] as number) >= 0);
      if (near === undefined) break;
      rushed ||= w.waves.rushing;
      off ||= !!b.off;
      both ||= w.waves.rushing && !!b.off;
      const d = Math.hypot((z.x[near] as number) - p.x, (z.y[near] as number) - p.y) || 1;
      setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, aimX: ((z.x[near] as number) - p.x) / d, aimY: ((z.y[near] as number) - p.y) / d, fire: off, isMouse: true });
      step(w, TICK_DT_S);
    }
    expect([w.run.phase, b.off?.ticks]).toEqual(["build", OFF]); // choice 24 B
    expect(ticksOff(w, b)).toBe(OFF);
    expect([rushed, off, both, w.run.phase, p.wallet >= 24]).toEqual([true, true, true, "build", true]);
  });
});
