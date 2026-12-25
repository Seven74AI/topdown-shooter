import { describe, expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance, withOverrides } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { ticksFor } from "../core/time";
import { createWorld, step, type World } from "../core/world";
import { worldDigest } from "../core/worldSnapshot";
import type { SimEvent } from "../core/simEvents";
import { addBuildingAt } from "../buildings/buildings";
import { applyZombieDamage } from "../combat/damage";
import { createExplosionSpec, explode } from "../combat/explosion";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { killZombie, spawnZombie } from "./zombiePool";
import { isRushing, screamElapsedTicks } from "./screamer";
import { ZOMBIE_STATE, isWindupState } from "./zombieTypes";

/** Story 14.3: Screamers. One mechanic per test: no wave director. */
const NO_WAVES = { waves: () => {} };
const balance = loadBalance();
const types = balance.zombies.types;
const screamer = types.screamer!;
const S = screamer.scream!;
const RUN = types.runner!.speedMps;
const WARN = ticksFor(S.windupS);
const BOOST = ticksFor(S.boostS);

function setup(opts: { px?: number; py?: number; map?: typeof PLACEHOLDER_MAP } = {}) {
  const w = createWorld({ balance, seed: 1, systems: NO_WAVES, ...(opts.map ? { map: opts.map } : {}) });
  const p = addPlayer(w, "p0", opts.px ?? 24, opts.py ?? 16);
  p.hp = 1e9;
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, ev };
}
const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};
const count = (ev: SimEvent[], type: SimEvent["type"]): number => ev.filter((e) => e.type === type).length;
/** Speed of zombie `id` over the next tick. */
function speedNow(w: World, id: number): number {
  const x = w.zombies.x[id] as number;
  const y = w.zombies.y[id] as number;
  step(w, TICK_DT_S);
  return Math.hypot((w.zombies.x[id] as number) - x, (w.zombies.y[id] as number) - y) / TICK_DT_S;
}

describe("Screamer (Story 14.3)", () => {
  it("has the agreed numbers, and speeds up walkers, crawlers and spitters only", () => {
    expect(screamer).toMatchObject({ hp: 40, maxAlive: 2 });
    expect([S.windupS, S.radiusM, S.boostS]).toEqual([1.5, 15, 5]);
    expect(types.runner!.speedMps).toBe(4);
    expect(Object.keys(types).filter((t) => types[t]?.hearsScream).sort()).toEqual(["crawler", "firefighter", "grabber", "lineman", "sleeper", "spitter", "walker"]);
  });

  it("walks up, stops and warns within nearM, screams exactly windupS later, stands for the scream and its recovery, and screams again cooldownS after the first", () => {
    const { w, ev } = setup();
    const id = spawnZombie(w, "screamer", 24 - S.nearM - 1, 16);
    run(w, 5);
    expect(count(ev, "screamer.warned")).toBe(0);
    let warnedAt = -1;
    for (let i = 0; i < 60 && warnedAt < 0; i++) {
      step(w, TICK_DT_S);
      if (count(ev, "screamer.warned") > 0) warnedAt = w.tick;
    }
    expect(warnedAt).toBeGreaterThan(0);
    const x = w.zombies.x[id];
    for (let i = 1; i < WARN; i++) {
      step(w, TICK_DT_S);
      expect(isWindupState(w.zombies.state[id] as number)).toBe(true);
      expect(w.zombies.x[id]).toBe(x); // it stands still
      expect(count(ev, "screamer.screamed")).toBe(0);
    }
    step(w, TICK_DT_S);
    expect(count(ev, "screamer.screamed")).toBe(1);
    expect(isWindupState(w.zombies.state[id] as number)).toBe(false);
    const screamAt = w.tick;
    for (let i = 1; i < ticksFor(S.screamS) + ticksFor(S.recoverS); i++) {
      step(w, TICK_DT_S);
      expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.SCREAM);
      expect(w.zombies.x[id]).toBe(x);
    }
    step(w, TICK_DT_S);
    expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.CHASE);
    expect(w.zombies.x[id]).not.toBe(x); // it walks again on that tick
    while (count(ev, "screamer.screamed") < 2 && w.tick < screamAt + 1000) step(w, TICK_DT_S);
    expect(w.tick - screamAt).toBe(ticksFor(S.cooldownS));
    expect(count(ev, "screamer.warned")).toBe(2);
  });

  it("the walkers it reaches run at Runner speed for exactly boostS; the ones beyond radiusM don't", () => {
    const { w, ev } = setup({ px: 40 });
    const s = spawnZombie(w, "screamer", 40 - S.nearM + 0.5, 16);
    const inside = spawnZombie(w, "walker", 20, 16);
    const outside = spawnZombie(w, "walker", 16, 28);
    run(w, WARN);
    expect(speedNow(w, inside)).toBeCloseTo(RUN, 3); // the tick of the scream itself
    expect(ev.find((e) => e.type === "screamer.screamed")).toMatchObject({ zombieId: s, boosted: 1 });
    expect(w.zombies.boostTicks[outside]).toBe(0);
    killZombie(w, s, null, "smg"); // no second scream; the first one goes on after its death
    let fast = 1;
    for (let i = 0; i < BOOST + 10; i++) {
      const v = speedNow(w, inside);
      if (v > RUN - 0.1) fast++;
      else expect(v).toBeCloseTo(types.walker!.speedMps, 2);
      if (w.zombies.x[inside]! > 36) w.zombies.x[inside] = 20; // keep it on open ground
    }
    expect(fast).toBe(BOOST);
  });

  it("killing it cancels the scream, also on the very last warning tick (bullet or blast)", () => {
    for (const how of ["damage", "blast"] as const) {
      for (const ticks of [1, 10, WARN]) {
        const { w, ev } = setup();
        const id = spawnZombie(w, "screamer", 20, 16);
        const walker = spawnZombie(w, "walker", 14, 16);
        run(w, ticks); // the first tick starts the warning; the scream comes on tick WARN + 1
        expect(isWindupState(w.zombies.state[id] as number)).toBe(true);
        if (how === "damage") applyZombieDamage(w, id, 40, 1, 0, 0, "p0", "smg");
        else explode(w, { ...createExplosionSpec(), x: 20, y: 16, radiusM: 1, zombieDamage: 40, sourcePlayerId: "p0", weapon: "grenade_launcher" });
        run(w, WARN + 5);
        expect([how, ticks, count(ev, "screamer.warned"), count(ev, "zombie.killed"), count(ev, "screamer.screamed")]).toEqual([how, ticks, 1, 1, 0]);
        expect(w.zombies.boostTicks[walker]).toBe(0);
      }
    }
  });

  it("control: the same Screamer left alive one tick longer screams", () => {
    const { w, ev } = setup();
    spawnZombie(w, "screamer", 20, 16);
    run(w, WARN + 1);
    expect(count(ev, "screamer.screamed")).toBe(1);
  });

  it("a slot reused after a Screamer died mid-warning starts clean", () => {
    const { w, ev } = setup();
    const id = spawnZombie(w, "screamer", 20, 16);
    run(w, 10);
    killZombie(w, id, null, "smg");
    run(w, 2);
    let again = -1;
    for (let i = 0; i < w.zombies.capacity && again !== id; i++) again = spawnZombie(w, "walker", 5, 5);
    if (again === id) expect([w.zombies.spitTicks[id], w.zombies.boostTicks[id], isWindupState(w.zombies.state[id] as number)]).toEqual([0, 0, false]);
    run(w, WARN * 2);
    expect(count(ev, "screamer.screamed")).toBe(0);
  });

  it("two Screamers overlapping refresh the time, never the speed or the sum of both", () => {
    const { w, ev } = setup({ px: 40 });
    const a = spawnZombie(w, "screamer", 36, 14);
    const walker = spawnZombie(w, "walker", 25, 16);
    run(w, 20);
    const b = spawnZombie(w, "screamer", 36, 18);
    run(w, WARN + 1 - 20);
    expect(count(ev, "screamer.screamed")).toBe(1);
    expect(w.zombies.boostTicks[walker]).toBe(BOOST - 1);
    run(w, 19);
    expect(speedNow(w, walker)).toBeCloseTo(RUN, 3); // the second scream's tick
    expect(count(ev, "screamer.screamed")).toBe(2);
    expect(w.zombies.boostTicks[walker]).toBe(BOOST - 1);
    expect([a, b].every((s) => w.zombies.boostTicks[s] === 0)).toBe(true); // they don't speed each other up
  });

  it("a sped-up zombie in a trap's slow is slowed from Runner speed; one held by a bear trap stays put and its time runs", () => {
    const w = createWorld({ balance, seed: 1, systems: { ...NO_WAVES, buildings: () => {} } }); // the trap system would clear a slow set by hand
    addPlayer(w, "p0", 40, 16).hp = 1e9;
    const slowed = spawnZombie(w, "walker", 20, 10);
    const held = spawnZombie(w, "walker", 20, 20);
    w.zombies.boostTicks[slowed] = BOOST;
    w.zombies.boostTicks[held] = BOOST;
    w.zombies.slowPct[slowed] = 50;
    w.zombies.holdTicks[held] = 40;
    expect(speedNow(w, slowed)).toBeCloseTo(RUN / 2, 3);
    const x = w.zombies.x[held];
    run(w, 20);
    expect(w.zombies.x[held]).toBe(x);
    expect(w.zombies.boostTicks[held]).toBe(BOOST - 21);
  });

  it("Brutes, Bloaters, Riot zombies, Runners and stampede runners keep their own speed", () => {
    const { w, ev } = setup({ px: 40 });
    spawnZombie(w, "screamer", 36, 16);
    const others = (["brute", "bloater", "riot", "runner"] as const).map((t, i) => spawnZombie(w, t, 28, 8 + i * 4));
    const walker = spawnZombie(w, "walker", 28, 25);
    const stampede = spawnZombie(w, "walker", 26, 25);
    run(w, WARN);
    w.zombies.state[stampede] = ZOMBIE_STATE.STAMPEDE;
    step(w, TICK_DT_S);
    expect(count(ev, "screamer.screamed")).toBe(1);
    expect(w.zombies.boostTicks[walker]).toBe(BOOST - 1);
    expect(others.map((id) => w.zombies.boostTicks[id])).toEqual([0, 0, 0, 0]);
    expect(w.zombies.boostTicks[stampede]).toBe(0);
  });

  it("map cover hides a player from it, a barricade doesn't; downed players don't set it off", () => {
    const box = { minX: 21.5, minY: 14, maxX: 22.5, maxY: 18 };
    const walled = setup({ map: { ...PLACEHOLDER_MAP, name: "scream-car", cover: [{ name: "c", kind: "car", minStage: 1, ...box }] } });
    spawnZombie(walled.w, "screamer", 20, 16);
    run(walled.w, 3);
    expect(count(walled.ev, "screamer.warned")).toBe(0);
    const barricade = setup();
    expect(addBuildingAt(barricade.w, { id: 1, type: "wood_barricade", gx: 43, gy: 30, rot: 1, ownerId: "p0", hp: 200 })).not.toBeNull();
    spawnZombie(barricade.w, "screamer", 20, 16);
    run(barricade.w, 3);
    expect(count(barricade.ev, "screamer.warned")).toBe(1);
    const downed = setup();
    addPlayer(downed.w, "p1", 5, 28).hp = 1e9;
    downed.p.status = "downed";
    spawnZombie(downed.w, "screamer", 20, 16);
    run(downed.w, 3);
    expect(count(downed.ev, "screamer.warned")).toBe(0);
  });

  it("a rushing Screamer (last of the wave) warns and screams too", () => {
    const { w, ev } = setup();
    const id = spawnZombie(w, "screamer", 20, 16);
    w.zombies.state[id] = ZOMBIE_STATE.RUSH;
    step(w, TICK_DT_S);
    expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.RUSH_WINDUP);
    run(w, WARN);
    expect(count(ev, "screamer.screamed")).toBe(1);
    w.waves.rushing = true;
    w.zombies.waveZombie[id] = 1;
    run(w, ticksFor(S.screamS) + ticksFor(S.recoverS));
    expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.RUSH); // its rush goes on
  });

  it("doesn't claw while it warns or screams, and claws after", () => {
    const { w, ev } = setup({ px: 20.7 });
    spawnZombie(w, "screamer", 20, 16);
    run(w, WARN + ticksFor(S.screamS) + ticksFor(S.recoverS));
    expect(count(ev, "screamer.screamed")).toBe(1);
    expect(count(ev, "player.damaged")).toBe(0);
    run(w, 21);
    expect(ev.filter((e) => e.type === "player.damaged").map((e) => (e.type === "player.damaged" ? e.amount : 0))).toEqual([8, 8]);
  });

  it("held by a bear trap beside a barricade it hits the wall, but never while it warns or screams (review L1)", () => {
    const { w, ev } = setup({ px: 26 });
    const wall = addBuildingAt(w, { id: 1, type: "wood_barricade", ownerId: "p0", gx: 40, gy: 33, rot: 0, hp: 200 }); // its top face at y = 16.5
    const id = spawnZombie(w, "screamer", 21, 16.14);
    w.zombies.hp[id] = 1e6;
    let busy = 0;
    let free = 0;
    let last = wall?.hp ?? 0;
    for (let t = 0; t < 200; t++) {
      w.zombies.holdTicks[id] = 20; // a trap's jaws, for good
      step(w, TICK_DT_S);
      const hit = (wall?.hp ?? 0) < last;
      last = wall?.hp ?? 0;
      if (screamElapsedTicks(w, id) >= 0) {
        busy++;
        expect([t, hit]).toEqual([t, false]);
      } else if (hit) free++;
    }
    expect(count(ev, "screamer.screamed")).toBe(1);
    expect(busy).toBe(WARN + ticksFor(S.screamS) + ticksFor(S.recoverS));
    expect(free).toBeGreaterThan(3); // liveness: it does reach the wall
  });

  it("a rushing one stays one of the last ones on every tick of its scream; one that isn't rushing never counts (review L2)", () => {
    for (const rush of [true, false]) {
      const { w } = setup();
      const id = spawnZombie(w, "screamer", 20, 16, true);
      w.waves.rushing = rush;
      if (rush) w.zombies.state[id] = ZOMBIE_STATE.RUSH;
      let screaming = 0;
      for (let t = 0; t < 70; t++) {
        step(w, TICK_DT_S);
        if (w.zombies.state[id] === ZOMBIE_STATE.SCREAM) screaming++;
        expect([t, isRushing(w, id)]).toEqual([t, rush]);
      }
      expect(screaming).toBe(ticksFor(S.screamS) + ticksFor(S.recoverS));
    }
  });

  it("the wave's rush starting in the middle of a scream lets it finish; it rushes after (review L5)", () => {
    const w = createWorld({ balance, seed: 3 });
    w.debug.godMode = true;
    addPlayer(w, "p0", 24, 16);
    startBuild(w);
    startWave(w);
    w.waves.queued = 0;
    while (w.zombies.aliveCount > 0) killZombie(w, w.zombies.aliveIds[0] as number, null, "smg");
    for (let i = 0; i < 5; i++) spawnZombie(w, "walker", 4 + i, 28, true);
    const id = spawnZombie(w, "screamer", 20, 16, true);
    for (let t = 0; t < 60 && w.zombies.state[id] !== ZOMBIE_STATE.SCREAM; t++) step(w, TICK_DT_S);
    expect([w.zombies.state[id], w.waves.rushing]).toEqual([ZOMBIE_STATE.SCREAM, false]);
    killZombie(w, Array.from(w.zombies.aliveIds.subarray(0, 6)).find((z) => z !== id) as number, null, "smg");
    const clock = screamElapsedTicks(w, id);
    step(w, TICK_DT_S);
    expect(w.waves.rushing).toBe(true);
    expect([w.zombies.state[id], screamElapsedTicks(w, id), isRushing(w, id)]).toEqual([ZOMBIE_STATE.SCREAM, clock + 1, true]);
    run(w, ticksFor(S.screamS) + ticksFor(S.recoverS));
    expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.RUSH);
  });

  const files = bundledBalanceFiles();
  const raw = files.waves as { cast: object; fixed: Record<string, number>[] };
  const riotsOnly = { ...files, waves: { ...raw, cast: { ...raw.cast, families: [[], [], ["riot"]], share: { riot: { arrivePct: 100, pct: 100 } } }, fixed: raw.fixed.map((m, i) => (i === 7 ? {} : m)) } };
  it("with only types at their cap left in the queue nothing spawns, and nothing else takes their place (review L5)", () => {
    const b = loadBalance(riotsOnly);
    const w = createWorld({ balance: b, seed: 3 });
    w.debug.godMode = true;
    addPlayer(w, "p0", 24, 16);
    startBuild(w);
    w.waves.number = 7;
    startWave(w);
    const size = w.waves.size;
    for (let t = 0; t < 400; t++) {
      step(w, TICK_DT_S);
      const z = w.zombies;
      for (let i = 0; i < z.aliveCount; i++) expect(z.type[z.aliveIds[i] as number]).toBe(7);
      expect(z.aliveCount).toBeLessThanOrEqual(types.riot!.maxAlive);
    }
    expect([w.zombies.aliveCount, w.waves.queued]).toEqual([types.riot!.maxAlive, size - types.riot!.maxAlive]);
  });

  it("tells how far the warning and the scream are: 0 on the first tick, length − 1 on the last, −1 outside them", () => {
    const { w } = setup();
    const id = spawnZombie(w, "screamer", 20, 16);
    expect(screamElapsedTicks(w, id)).toBe(-1);
    const seen: number[] = [];
    for (let t = 0; t < 60; t++) {
      step(w, TICK_DT_S);
      seen.push(screamElapsedTicks(w, id));
    }
    const range = (n: number) => Array.from({ length: n }, (_, i) => i);
    const first = seen.indexOf(0);
    const cry = ticksFor(S.screamS) + ticksFor(S.recoverS);
    expect(seen.slice(first, first + WARN + cry + 1)).toEqual([...range(WARN), ...range(cry), -1]);
    const other = spawnZombie(w, "spitter", 22, 16);
    w.zombies.state[other] = ZOMBIE_STATE.WINDUP;
    expect(screamElapsedTicks(w, other)).toBe(-1);
  });

  it("the same seed gives the same run", () => {
    const one = (): number => {
      const { w, ev } = setup();
      spawnZombie(w, "screamer", 18, 16);
      for (let i = 0; i < 20; i++) spawnZombie(w, i % 2 ? "walker" : "riot", 6 + (i % 5), 8 + i * 0.7);
      run(w, 200);
      expect(count(ev, "screamer.screamed")).toBe(1);
      return worldDigest(w);
    };
    expect(one()).toBe(one());
  });

  it("never more than maxAlive Screamers and Riot zombies alive in a wave, all of the wave's share still come, and the wave has its size", () => {
    // a wave 8 for 4 with far more Screamers and Riot zombies than may be alive: the caps have to hold them back
    const b = loadBalance(withOverrides(bundledBalanceFiles(), [["waves", "cast.share.screamer.pct", 20], ["waves", "cast.share.riot.pct", 20]]));
    const w = createWorld({ balance: b, seed: 3 });
    w.debug.godMode = true;
    for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, 24 + i, 16);
    w.debug.cast = [{ type: "screamer", wave: 4 }, { type: "riot", wave: 7 }]; // no Sleepers (Story 15.2)
    startBuild(w);
    w.waves.number = 7;
    startWave(w);
    expect(w.waves.number).toBe(8);
    const spawned = { screamer: 0, riot: 0, all: 0 };
    w.events.subscribe((e) => {
      if (e.type === "zombie.killed") spawned.all++;
    });
    let most = [0, 0];
    const typeOf = (id: number) => Object.keys({ walker: 0, crawler: 0, runner: 0, spitter: 0, brute: 0, bloater: 0, screamer: 0, riot: 0 })[w.zombies.type[id] as number];
    const size = w.waves.typeTarget.reduce((n, x) => n + x, 0);
    for (let t = 0; t < 20_000 && w.run.phase === "wave"; t++) {
      step(w, TICK_DT_S);
      const z = w.zombies;
      const ids = Array.from(z.aliveIds.subarray(0, z.aliveCount));
      const now = [ids.filter((id) => typeOf(id) === "screamer").length, ids.filter((id) => typeOf(id) === "riot").length];
      most = most.map((m, i) => Math.max(m, now[i] as number));
      if (t % 10 === 0) for (const id of ids.slice(0, 6)) {
        const k = typeOf(id);
        if ((k === "screamer" || k === "riot") && t % 100 !== 0) continue; // they last longer: their caps fill up
        if (k === "screamer" || k === "riot") spawned[k]++;
        killZombie(w, id, null, "smg");
      }
    }
    expect(w.run.phase).toBe("build"); // it was cleared
    expect(most).toEqual([types.screamer!.maxAlive, types.riot!.maxAlive]);
    expect(spawned.screamer).toBeGreaterThan(5);
    expect(spawned.riot).toBeGreaterThan(5);
    expect(spawned.all).toBe(size);
  });
});
