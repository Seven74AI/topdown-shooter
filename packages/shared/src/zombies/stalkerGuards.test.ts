/** Story 15.4: one test per rule that treats a Stalker (or a frozen one) differently, each with a Walker, or a Stalker that runs, that it does count for. The car alarm's is in `events/carAlarm.test.ts`. */
import { describe, expect, it } from "vitest";
import { TICK_DT_S } from "../config/constants";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { createExplosionSpec, explode } from "../combat/explosion";
import { setLoadout } from "../combat/loadout";
import type { WeaponId } from "../combat/weapons";
import { bundledBalanceFiles, loadBalance, withOverrides } from "../config/balance";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step } from "../core/world";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import type { MapBox } from "../map/districtMap";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { S, T, balance, face, frozen, input, place, playerAt, run, spot, stalkerAt } from "./stalker.testkit";
import { buildAt, shootRight } from "./sleeper.testkit";
import { isRushing } from "./screamer";
import { isZombieAlive, killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";

const LINGER = ticksFor(S.lingerS);

describe("Story 15.4: nothing moves a frozen one", () => {
  const WEAPONS: WeaponId[] = ["pistol", "shotgun", "fire_axe", "machete"];
  it.each(WEAPONS)("%s: it takes the damage and stays where it is; the same Stalker unwatched, and a Walker, are pushed", (weapon) => {
    const hit = (type: ZombieTypeId, state: number): [boolean, number] => {
      const r = stalkerAt(21.2, 16, [[20, 16, 0]], { type, systems: { zombies: () => {} } });
      setLoadout(balance, r.players[0]!.loadout, [weapon, null]);
      r.w.zombies.state[r.id] = state;
      r.w.zombies.hp[r.id] = 1000;
      const x = spot(r.w, r.id)[0];
      shootRight(r.w, r.players[0]!, 1);
      run(r.w, 12);
      return [(r.w.zombies.hp[r.id] as number) < 1000, spot(r.w, r.id)[0] - x];
    };
    for (const state of [ZOMBIE_STATE.FROZEN, ZOMBIE_STATE.FROZEN_NEAR]) expect(hit("stalker", state)).toEqual([true, 0]);
    for (const type of ["stalker", "walker"] as const) {
      const [hurt, push] = hit(type, ZOMBIE_STATE.CHASE);
      expect(hurt).toBe(true);
      expect(push).toBeGreaterThan(0.01);
    }
  });

  it("a blast hurts it and doesn't push it; a Walker is pushed", () => {
    const blast = (type: ZombieTypeId, state: number): [boolean, number] => {
      const r = stalkerAt(22, 16, [[10, 16, 0]], { type, systems: { zombies: () => {} } });
      r.w.zombies.state[r.id] = state;
      r.w.zombies.hp[r.id] = 1000;
      run(r.w, 1); // the grid knows it
      const spec = createExplosionSpec();
      Object.assign(spec, { x: 21, y: 16, radiusM: 4, zombieDamage: 50, pushM: 2, sourcePlayerId: "p0", weapon: "grenade" });
      explode(r.w, spec);
      return [(r.w.zombies.hp[r.id] as number) < 1000, spot(r.w, r.id)[0] - 22];
    };
    expect(blast("stalker", ZOMBIE_STATE.FROZEN)).toEqual([true, 0]);
    expect(blast("walker", ZOMBIE_STATE.CHASE)[1]).toBeGreaterThan(0.1);
  });

  it("a player who walks into it doesn't push it; a Walker they do", () => {
    const pushedBy = (type: ZombieTypeId): number => {
      const r = stalkerAt(22, 16, [[20, 16, 0]], { type });
      r.w.zombies.attackCooldownTicks[r.id] = 1000;
      run(r.w, 1);
      const x = spot(r.w, r.id)[0];
      for (let i = 0; i < 20; i++) {
        r.players[0]!.x = 20 + i * 0.1;
        run(r.w, 1);
      }
      return Math.abs(spot(r.w, r.id)[0] - x);
    };
    expect(pushedBy("stalker")).toBe(0);
    expect(pushedBy("walker")).toBeGreaterThan(0.3);
  });

  it("a body on top of it moves off, whichever of the two came first; two Walkers share the way", () => {
    const moved = (type: ZombieTypeId, first: boolean): number => {
      const r = stalkerAt(24, 16, first ? [[20, 16, 0]] : [[20, 16, 180]], { type: first ? type : "walker" });
      const id = first ? r.id : spawnZombie(r.w, type, 24.3, 16);
      if (first) spawnZombie(r.w, "walker", 24.3, 16);
      face(r.players[0]!, 0);
      const x = spot(r.w, id)[0];
      run(r.w, 1);
      return Math.abs(spot(r.w, id)[0] - x);
    };
    expect([moved("stalker", true), moved("stalker", false)]).toEqual([0, 0]);
    expect(Math.min(moved("walker", true), moved("walker", false))).toBeGreaterThan(0.1);
  });

  it("others slide round it: Walkers behind it reach the player, and none ends inside it", () => {
    const r = stalkerAt(24, 16, [[20, 16, 0]]);
    const walkers = [0, 1, 2].map((k) => spawnZombie(r.w, "walker", 26 + k, 15.9 + k * 0.1));
    let overlap = 0;
    let there = 0;
    for (let i = 0; i < 200; i++) {
      run(r.w, 1);
      const [x, y] = spot(r.w, r.id);
      for (const id of walkers) {
        const [wx, wy] = spot(r.w, id);
        overlap = Math.max(overlap, 0.7 - Math.hypot(wx - x, wy - y));
        if (Math.hypot(wx - 20, wy - 16) < 0.8) there++;
      }
    }
    expect(overlap).toBeLessThan(0.05);
    expect(there).toBeGreaterThan(0);
    expect(spot(r.w, r.id)).toEqual([24, 16]);
  });
});

describe("Story 15.4: what a frozen one doesn't do", () => {
  it("it doesn't hit the barricade it stands at; unwatched it breaks its way through, 30 every 1.5 s", () => {
    const hurt = (watched: boolean): { cost: number; first: number } => {
      const r = stalkerAt(23, 16.25, [[10, 16.25, 180], [23, 22, watched ? -90 : 90]]);
      const wall = buildAt(r.w, "wood_barricade", 21, 16);
      r.players[1]!.x = watched ? 23 : 10;
      place(r.w, r.id, wall.maxX + T.radiusM, 16.25);
      r.w.zombies.holdTicks[r.id] = 10_000; // it stays at the wall either way (a zombie in a trap hits what it touches)
      const hp = wall.hp;
      let first = 0;
      for (let i = 0; i < 40; i++) {
        run(r.w, 1);
        if (first === 0) first = hp - wall.hp;
      }
      return { cost: hp - wall.hp, first };
    };
    expect(hurt(true)).toEqual({ cost: 0, first: 0 });
    expect(hurt(false)).toEqual({ cost: 60, first: 30 });
  });

  it("shut out by walls all round the player it breaks one, as a Walker does", () => {
    const r = stalkerAt(26, 16.5, [[20, 16.5, 180]]);
    const walls = ([[18, 14, 0], [20, 14, 0], [18, 18.5, 0], [20, 18.5, 0], [18, 14.5, 1], [18, 16.5, 1], [21.5, 14.5, 1], [21.5, 16.5, 1]] as const).map(([x, y, rot]) => {
      const b = buildAt(r.w, "wood_barricade", 1, 1);
      if (rot === 1) Object.assign(b, { minX: x, minY: y, maxX: x + 0.5, maxY: y + 2 });
      else Object.assign(b, { minX: x, minY: y, maxX: x + 2, maxY: y + 0.5 });
      return b;
    });
    r.w.obstacles.version++;
    const hp = walls.reduce((n, b) => n + b.hp, 0);
    run(r.w, 200);
    expect(hp - walls.reduce((n, b) => n + Math.max(0, b.hp), 0)).toBeGreaterThanOrEqual(30);
  });

  it("a scream doesn't hurry it, running or frozen; a Walker it does", () => {
    const r = stalkerAt(28, 16, [[20, 16, 180]]);
    r.players[0]!.protectTicks = 1e6;
    const walker = spawnZombie(r.w, "walker", 26, 20);
    spawnZombie(r.w, "screamer", 24, 19);
    let top = 0;
    let screamed = false;
    for (let i = 0; i < 100; i++) {
      run(r.w, 1);
      top = Math.max(top, r.w.zombies.boostTicks[r.id] as number);
      screamed ||= r.ev.some((e) => e.type === "screamer.screamed");
      if (i === 40) face(r.players[0]!, 0);
    }
    expect([screamed, (r.w.zombies.boostTicks[walker] as number) > 0, top]).toEqual([true, true, 0]);
  });
});

describe("Story 15.4: the wave's last ones", () => {
  it("it is marked, stays frozen while watched, and rushes when nobody looks; the Walker beside it rushes at once", () => {
    const w = createWorld({ balance, seed: 3 });
    const p = addPlayer(w, "p0", 24, 16);
    p.hp = 1e9;
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 4000 && w.waves.queued > 0; i++) {
      step(w, TICK_DT_S);
      for (let k = w.zombies.aliveCount - 1; k >= 0; k--) killZombie(w, w.zombies.aliveIds[k] as number, null, "cheat");
    }
    expect(w.run.phase).toBe("wave");
    const id = spawnZombie(w, "stalker", p.x + 6, p.y, true);
    const walker = spawnZombie(w, "walker", p.x + 12, p.y + 5, true);
    w.waves.rushing = false;
    w.zombies.state[id] = ZOMBIE_STATE.FROZEN;
    face(p, 0);
    step(w, TICK_DT_S);
    const at = spot(w, id);
    run(w, 30);
    expect([w.waves.rushing, w.zombies.state[walker], frozen(w, id), isRushing(w, id), ...spot(w, id)]).toEqual([true, ZOMBIE_STATE.RUSH, true, true, ...at]);
    face(p, 180);
    run(w, LINGER + 1);
    expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.RUSH);
    // and with it alone the wave ends as soon as it is dead
    killZombie(w, walker, null, "cheat");
    run(w, 5);
    expect(w.run.phase).toBe("wave");
    killZombie(w, id, null, "cheat");
    run(w, 2);
    expect(w.run.phase).toBe("build");
  });

  it("the rush begins just after the last look: it still stands out its 0.25 s, then rushes", () => {
    const w = createWorld({ balance, seed: 3 });
    const p = addPlayer(w, "p0", 24, 16);
    startBuild(w);
    startWave(w);
    w.waves.queued = 0;
    const id = spawnZombie(w, "stalker", p.x + 6, p.y, true);
    face(p, 0);
    run(w, 1);
    w.waves.rushing = false; // it begins on the next tick, with nobody looking any more
    face(p, 180);
    const states: number[] = [];
    for (let i = 0; i <= LINGER; i++) {
      run(w, 1);
      states.push(w.zombies.state[id] as number);
    }
    expect(w.waves.rushing).toBe(true);
    expect(states).toEqual([...Array<number>(LINGER).fill(ZOMBIE_STATE.FROZEN), ZOMBIE_STATE.RUSH]);
  });

  it("a frozen one of no wave is not marked, nor one before the rush", () => {
    const r = stalkerAt(28, 16, [[20, 16, 0]]);
    run(r.w, 1);
    expect([frozen(r.w, r.id), isRushing(r.w, r.id)]).toEqual([true, false]);
    r.w.waves.rushing = true;
    expect(isRushing(r.w, r.id)).toBe(true);
    r.w.zombies.waveZombie[r.id] = 0;
    expect(isRushing(r.w, r.id)).toBe(false);
  });
});

describe("Story 15.4: the Smart turret", () => {
  const target = (state: number, others: ZombieTypeId[], dist = 3.5): string => {
    const r = stalkerAt(26, 16.5, [[2, 2, 0]], { systems: { zombies: () => {} } });
    const b = buildAt(r.w, "smart_turret", 20, 16);
    r.w.zombies.state[r.id] = state;
    r.w.zombies.hp[r.id] = 1e6;
    others.forEach((t, i) => (r.w.zombies.hp[spawnZombie(r.w, t, 20 + dist, 18 + i)] = 1e6));
    r.w.zombies.facing.fill(Math.PI); // a shield points at the turret
    run(r.w, 10);
    return Object.keys(balance.zombies.types).find((t) => zombieTypeIndex(t as ZombieTypeId) === (r.w.zombies.type[b.targetZombie] as number)) ?? "none";
  };
  it("running or opening its arms it goes before a nearer Walker and a nearer Spitter", () => {
    for (const s of [ZOMBIE_STATE.CHASE, ZOMBIE_STATE.RUSH, ZOMBIE_STATE.WINDUP]) expect(target(s, ["walker", "spitter"])).toBe("stalker");
  });
  it("frozen it goes after everyone, and is shot when alone", () => {
    for (const s of [ZOMBIE_STATE.FROZEN, ZOMBIE_STATE.FROZEN_NEAR]) {
      for (const t of ["walker", "riot"] as const) for (const m of [3.5, 8]) expect(target(s, [t], m), `${t} at ${m} m`).toBe(t); // nearer and farther than it; a shield in the way too
      expect(target(s, [])).toBe("stalker");
    }
  });
  it("a turret that shoots at it doesn't watch it: it runs on", () => {
    const r = stalkerAt(26, 16.5, [[10, 16.5, 180]]);
    const b = buildAt(r.w, "smart_turret", 20, 14);
    r.w.zombies.hp[r.id] = 1e6;
    for (let i = 0; i < 12; i++) {
      run(r.w, 1);
      expect(frozen(r.w, r.id)).toBe(false);
    }
    expect(b.targetZombie).toBe(r.id);
    expect(r.w.zombies.hp[r.id]).toBeLessThan(1e6);
  });
});

describe("Story 15.4: traps and fire work on it, frozen or not", () => {
  it.each(["mine", "bear_trap", "spike_trap"])("%s", (type) => {
    for (const looks of [0, 180]) {
      const r = stalkerAt(24, 16, [[16, 16, looks]]);
      const b = buildAt(r.w, type, 24, 16);
      place(r.w, r.id, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
      const z = r.w.zombies;
      let worked = false;
      let wasFrozen = false;
      for (let i = 0; i < 40; i++) {
        run(r.w, 1);
        worked ||= !isZombieAlive(z, r.id) || z.hp[r.id] !== T.hp || (z.holdTicks[r.id] as number) > 0;
        wasFrozen ||= isZombieAlive(z, r.id) && frozen(r.w, r.id);
      }
      expect(worked, `${type}, looks ${looks}`).toBe(true);
      if (type !== "mine") expect(wasFrozen).toBe(looks === 0);
    }
  });

  it("flames and burning cost it the same frozen as running", () => {
    const burn = (state: number): number => {
      const r = stalkerAt(22, 16, [[20, 16, 0]], { systems: { zombies: () => {} } });
      setLoadout(balance, r.players[0]!.loadout, ["flamethrower", null]);
      r.w.zombies.state[r.id] = state;
      r.w.zombies.hp[r.id] = 1000;
      for (let i = 0; i < 20; i++) {
        input(r.w, r.players[0]!, i + 1, 0, 0, 0, i < 10);
        run(r.w, 1);
      }
      const burning = (r.w.zombies.igniteTicks[r.id] as number) > 0;
      const afterFlames = r.w.zombies.hp[r.id] as number;
      run(r.w, 20);
      expect([burning, (r.w.zombies.hp[r.id] as number) < afterFlames]).toEqual([true, true]);
      return 1000 - (r.w.zombies.hp[r.id] as number);
    };
    expect(burn(ZOMBIE_STATE.FROZEN)).toBe(burn(ZOMBIE_STATE.CHASE));
  });
});

describe("Story 15.4: a car's corner", () => {
  it("the corner hides it until the straight line to its middle is free", () => {
    const seen = (y: number): boolean => {
      const r = stalkerAt(28, y, [[20, 16, 0]]);
      r.w.obstacles.solids.push({ name: "car", minX: 23, minY: 13, maxX: 25, maxY: 17, blocksShots: true } as unknown as MapBox);
      r.w.obstacles.shotBlockers.push({ name: "car", minX: 23, minY: 13, maxX: 25, maxY: 17 } as unknown as MapBox);
      run(r.w, 1);
      return frozen(r.w, r.id);
    };
    // the line from (20, 16) past the corner (25, 17) meets x = 28 at y = 17.6; past (23, 17) at 18.67
    expect([18.6, 18.75].map(seen)).toEqual([false, true]);
  });
});

describe("Story 15.4: bots", () => {
  const view = (weapon: WeaponId, m: number, walkerAt: number | null, type: ZombieTypeId = "stalker") => {
    const r = stalkerAt(20 + m, 16, [[20, 16, 90], [20, 25, 90]], { type, systems: { zombies: () => {} } });
    r.players.forEach((p) => setLoadout(balance, p.loadout, [weapon, null]));
    if (walkerAt !== null) spawnZombie(r.w, "walker", 20, 16 + walkerAt);
    run(r.w, 1);
    return r.players.map((p) => {
      const v = createBotView();
      botViewFromWorld(r.w, p.id, v);
      const i = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, i);
      return { aim: [Math.round(i.aimX * 100) / 100, Math.round(i.aimY * 100) / 100], fire: i.fire, move: [Math.round(i.moveX * 100) / 100, Math.round(i.moveY * 100) / 100] };
    });
  };
  it("in range it is shot by its distance, as any other: before a farther Walker, after a nearer one", () => {
    expect(view("pistol", 5, 7)[0]).toMatchObject({ aim: [1, 0], fire: true });
    expect(view("pistol", 6, 4)[0]).toMatchObject({ aim: [0, 1], fire: true });
  });
  it("out of its weapon's range but within 12 m the nearest one turns to it and walks up to it, also when others, out of range too, are nearer; the other one doesn't; farther, and for a Runner there, nobody does", () => {
    const [near] = view("shotgun", 11, 7);
    expect(near).toMatchObject({ aim: [1, 0], fire: false });
    expect(near!.move[0]).toBeGreaterThan(0.9); // along the street's cells, so not to the degree
    expect(view("machete", 6, 4).map((b) => b.aim)).toEqual([[1, 0], [0, -1]]); // the other one, 10.8 m from it, turns to the Walker 5 m north
    expect(view("shotgun", 12.5, 7)[0]!.aim).toEqual([0, 1]);
    expect(view("shotgun", 11, 7, "runner")[0]!.aim).toEqual([0, 1]);
  });
  it("whoever bites is shot first: with the Stalker at 11 m, out of a pistol's range, a bot fires at the Walkers that touch it (review M1: a run that never ended)", () => {
    expect(view("pistol", 11, 0.8)[0]).toMatchObject({ aim: [0, 1], fire: true });
    expect(view("pistol", 11, null)[0]).toMatchObject({ aim: [1, 0], fire: false }); // alone it is watched
  });
  it("one it can't see (a wall between) it doesn't stare at", () => {
    const aim = (wall: boolean): number[] => {
      const r = stalkerAt(31, 16, [[20, 16, 90]], { systems: { zombies: () => {} } });
      setLoadout(balance, r.players[0]!.loadout, ["shotgun", null]);
      spawnZombie(r.w, "walker", 20, 23);
      if (wall) Object.assign(buildAt(r.w, "wood_barricade", 1, 1), { minX: 26, minY: 15, maxX: 26.5, maxY: 17 });
      const v = createBotView();
      botViewFromWorld(r.w, "p0", v);
      const i = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, i);
      return [Math.round(i.aimX), Math.round(i.aimY)];
    };
    expect([aim(false), aim(true)]).toEqual([[1, 0], [0, 1]]);
  });
  it("it looks away only from a frozen one, only with nothing to shoot, and doesn't walk up to it meanwhile", () => {
    const at = (state: number, tick: number, walker: boolean) => {
      const r = stalkerAt(31, 16, [[20, 16, 0]], { systems: { zombies: () => {} } });
      r.w.zombies.state[r.id] = state;
      if (walker) spawnZombie(r.w, "walker", 20, 17);
      r.w.tick = tick;
      const v = createBotView();
      botViewFromWorld(r.w, "p0", v);
      const i = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, i);
      return { aim: [Math.round(i.aimX), Math.round(i.aimY)], fire: i.fire, comes: i.moveX > 0 };
    };
    const every = ticksFor(balance.bots.lookAwayEveryS);
    const last = every + ticksFor(balance.bots.lookAwayS) - 1;
    const away = { aim: [-1, 0], fire: false, comes: false };
    const watches = { aim: [1, 0], fire: false, comes: true };
    expect([at(ZOMBIE_STATE.FROZEN, every, false), at(ZOMBIE_STATE.FROZEN, last, false)]).toEqual([away, away]);
    expect([at(ZOMBIE_STATE.FROZEN, last + 1, false), at(ZOMBIE_STATE.CHASE, every, false)]).toEqual([watches, watches]);
    expect(at(ZOMBIE_STATE.FROZEN, every, true)).toMatchObject({ aim: [0, 1], fire: true });
  });
});

describe("Story 15.4: bots and the last ones", () => {
  it("one behind the team's own turret (bullets pass, a body doesn't) is walked round to and shot: the wave ends", () => {
    // seen in a run of four bots: straight on, they stood against it for ever and watched the Stalker
    const r = stalkerAt(24.67, 21.28, [[14.2, 21.36, 0]]);
    buildAt(r.w, "auto_turret", 15.5, 21);
    setLoadout(balance, r.players[0]!.loadout, ["smg", null]);
    r.w.waves.rushing = true;
    const v = createBotView();
    const i = { ...NEUTRAL_INPUT };
    run(r.w, 1);
    expect(frozen(r.w, r.id)).toBe(true);
    let t = 0;
    for (; t < ticksFor(20) && isZombieAlive(r.w.zombies, r.id); t++) {
      botViewFromWorld(r.w, "p0", v);
      botInput(v, botConfigOf(balance), t + 1, i);
      setInput(r.w, "p0", { ...i });
      step(r.w, TICK_DT_S);
    }
    expect(isZombieAlive(r.w.zombies, r.id)).toBe(false);
    expect(t).toBeGreaterThan(5); // it was out of range at first
  });

  it("before the last ones too: it walks round what lets its look by but not its body, and doesn't push against it", () => {
    const r = stalkerAt(24.67, 21.28, [[14.2, 21.36, 0]], { systems: { zombies: () => {} } });
    buildAt(r.w, "auto_turret", 15.5, 21);
    r.w.buildings.list.forEach((b) => (b.fireCooldownS = 1e9)); // the bot's own work
    setLoadout(balance, r.players[0]!.loadout, ["machete", null]);
    const v = createBotView();
    const i = { ...NEUTRAL_INPUT };
    for (let t = 1; t < ticksFor(8); t++) {
      r.w.tick = Math.max(r.w.tick, ticksFor(balance.bots.lookAwayS)); // between two looks away
      botViewFromWorld(r.w, "p0", v);
      botInput(v, botConfigOf(balance), t, i);
      setInput(r.w, "p0", { ...i });
      step(r.w, TICK_DT_S);
    }
    expect(r.players[0]!.x).toBeGreaterThan(20);
  });

  it("a bot with a machete walks up to it and kills it, and doesn't stop where it backs off from others", () => {
    const r = stalkerAt(29, 16, [[20, 16, 0]]);
    setLoadout(balance, r.players[0]!.loadout, ["machete", null]);
    const v = createBotView();
    const i = { ...NEUTRAL_INPUT };
    for (let t = 1; t < ticksFor(20) && isZombieAlive(r.w.zombies, r.id); t++) {
      botViewFromWorld(r.w, "p0", v);
      botInput(v, botConfigOf(balance), t, i);
      setInput(r.w, "p0", { ...i });
      step(r.w, TICK_DT_S);
    }
    expect(isZombieAlive(r.w.zombies, r.id)).toBe(false);
  });

  it("shut in between our own barricade and turrets, a bot looks away now and then: it comes, and is shot; a bot that never does holds it for ever", () => {
    // seen in a run of four bots: it stood in that corner and held the Stalker with its eyes for ever, 12 m off
    const solid = (minX: number, minY: number, maxX: number, maxY: number, name: string) => ({ minX, minY, maxX, maxY, name, kind: "sandbags" as const, minStage: 1 as const });
    const map = { ...PLACEHOLDER_MAP, cover: [solid(22.5, 22.5, 25.5, 23.5, "a"), solid(10.5, 22, 20, 22.5, "b"), solid(23.5, 19, 24, 22.5, "c")] };
    const stares = loadBalance(withOverrides(bundledBalanceFiles(), [["bots", "lookAwayS", 0]]));
    const held = (looksAway: boolean): boolean => {
      const r = stalkerAt(9.98, 21.23, [[21.9, 20.9, 180]], { map, ...(looksAway ? {} : { balance: stares }) });
      buildAt(r.w, "wood_barricade", 21.5, 20);
      buildAt(r.w, "auto_turret", 20.5, 20.5);
      r.w.buildings.list.forEach((b) => (b.fireCooldownS = 1e9)); // the bot's own work
      setLoadout(balance, r.players[0]!.loadout, ["smg", null]);
      const v = createBotView();
      const i = { ...NEUTRAL_INPUT };
      let was = 0;
      for (let t = 1; t < ticksFor(60) && isZombieAlive(r.w.zombies, r.id); t++) {
        botViewFromWorld(r.w, "p0", v);
        botInput(v, botConfigOf(r.w.balance), t, i);
        setInput(r.w, "p0", { ...i });
        step(r.w, TICK_DT_S);
        if (frozen(r.w, r.id)) was++;
      }
      expect(was).toBeGreaterThan(0);
      return isZombieAlive(r.w.zombies, r.id);
    };
    expect([held(true), held(false)]).toEqual([false, true]);
  });

  it("a frozen one of the last ones, far off, is hunted like any that rushes; before the rush nobody leaves for it", () => {
    const move = (rushing: boolean): number => {
      const r = stalkerAt(40, 16, [[20, 16, 90]], { systems: { zombies: () => {} } });
      r.w.zombies.state[r.id] = ZOMBIE_STATE.FROZEN;
      r.w.waves.rushing = rushing;
      const v = createBotView();
      botViewFromWorld(r.w, "p0", v);
      const i = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, i);
      return i.moveX;
    };
    expect([move(true) > 0, move(false)]).toEqual([true, 0]);
  });

  it("a Screamer of the last ones that screams is still not hunted (runs without a Stalker stay as they were); one that rushes is", () => {
    const move = (state: number): number => {
      const r = stalkerAt(40, 16, [[20, 16, 90]], { systems: { zombies: () => {} } });
      killZombie(r.w, r.id, null, "pistol");
      const id = spawnZombie(r.w, "screamer", 40, 16, true);
      r.w.zombies.state[id] = state;
      r.w.waves.rushing = true;
      const v = createBotView();
      botViewFromWorld(r.w, "p0", v);
      const i = { ...NEUTRAL_INPUT };
      botInput(v, botConfigOf(balance), 1, i);
      return i.moveX;
    };
    expect([move(ZOMBIE_STATE.SCREAM), move(ZOMBIE_STATE.RUSH) > 0]).toEqual([0, true]);
  });
});

describe("Story 15.4: its death", () => {
  it("a pistol kills a frozen one in the bullets its 80 HP say, and it pays $20", () => {
    const r = stalkerAt(24, 16, []);
    const p = playerAt(r.w, 20, 16);
    p.wallet = 0;
    let seq = 1;
    while (isZombieAlive(r.w.zombies, r.id) && seq < 60) {
      shootRight(r.w, p, (seq += 2));
      expect(!isZombieAlive(r.w.zombies, r.id) || spot(r.w, r.id)[0] === 24).toBe(true);
      run(r.w, 4);
    }
    expect(isZombieAlive(r.w.zombies, r.id)).toBe(false);
    expect(p.wallet).toBe(20);
  });
});
