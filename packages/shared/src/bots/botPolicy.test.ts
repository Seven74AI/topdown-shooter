import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { createWorld, setInput, step, type World } from "../core/world";
import { NEUTRAL_INPUT, type PlayerInput } from "../net/input";
import { applyDecayStage } from "../decay/applyDecayStage";
import { gameplayDecayMasks } from "../decay/decayState";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { downPlayer } from "../player/downed";
import { teamSpawnPoint } from "../player/spawn";
import { spawnZombie } from "../zombies/zombiePool";
import { addBuildingAt } from "../buildings/buildings";
import { setLoadout } from "../combat/loadout";
import { ZOMBIE_STATE } from "../zombies/zombieTypes";
import { setBuildReady, startBuild, startWave } from "../run/runStateMachine";
import { consumableIndex, molotovConeAt } from "../economy/consumables";
import { botConfigOf, botInput, botViewFromWorld, createBotView, type BotView } from "./botPolicy";

const balance = loadBalance();
const cfg = botConfigOf(balance);
const IDS = ["p0", "p1", "p2", "p3"] as const;

/** 4 bots in a World with the real systems (or `systems` replaced), driven by the policy each tick. */
function botTeam(seed: number, systems?: Parameters<typeof createWorld>[0]["systems"]) {
  const world = createWorld({ balance, seed, ...(systems ? { systems } : {}) });
  const at = { x: 0, y: 0 };
  IDS.forEach((id, slot) => {
    teamSpawnPoint(world, slot, at);
    addPlayer(world, id, at.x, at.y);
  });
  const views = IDS.map(() => createBotView());
  const inputs: PlayerInput[] = IDS.map(() => ({ ...NEUTRAL_INPUT }));
  let seq = 0;
  const tick = (): void => {
    seq++;
    for (let i = 0; i < IDS.length; i++) {
      const id = IDS[i] as string;
      if (!world.players.has(id)) continue;
      botViewFromWorld(world, id, views[i] as BotView);
      botInput(views[i] as BotView, cfg, seq, inputs[i] as PlayerInput);
      setInput(world, id, inputs[i] as PlayerInput);
    }
    // Story 3.1: the bots tap Ready in every build phase.
    if (world.run.phase === "build") for (const id of IDS) setBuildReady(world, id, true);
    step(world, TICK_DT_S);
  };
  startBuild(world);
  return { world, tick };
}

const ticksOf = (s: number): number => Math.round(s / TICK_DT_S);

/** A cheap fingerprint of the World (positions, HP, waves) for the determinism check. */
function fingerprint(world: World): string {
  const parts: string[] = [String(world.tick), String(world.waves.number), String(world.zombies.aliveCount)];
  for (const id of IDS) {
    const p = world.players.get(id);
    if (p) parts.push(`${p.x.toFixed(6)},${p.y.toFixed(6)},${p.hp},${p.status}`);
  }
  return parts.join("|");
}

describe("bot policy (Story 2.10)", () => {
  it("clears waves 1 and 2 with 4 bots and reaches wave 3 without a team wipe", () => {
    const { world, tick } = botTeam(0x2010);
    const limit = ticksOf(6 * 60);
    let downs = 0;
    world.events.subscribe((e) => {
      if (e.type === "player.downed") downs++;
    });
    while (world.tick < limit && !world.teamWiped && !(world.waves.number >= 3 && world.run.phase === "wave")) tick();
    expect(world.teamWiped).toBe(false);
    expect(world.waves.number).toBe(3);
    // With the bots.json defaults (no tuning needed) seed 0x2010 reaches wave 3 at tick 1109 with 0 downs.
    expect(downs).toBeLessThan(IDS.length);
  });

  it("copes with Crawlers too (Story 3.9 wave mix): waves 1 and 2 cleared without a team wipe", () => {
    const { world, tick } = botTeam(0x2010);
    world.debug.waveMix = ["walker", "crawler"];
    const limit = ticksOf(6 * 60);
    while (world.tick < limit && !world.teamWiped && !(world.waves.number >= 3 && world.run.phase === "wave")) tick();
    expect(world.teamWiped).toBe(false);
    expect(world.waves.number).toBe(3);
  });

  it("revives a downed teammate", () => {
    // No waves and no zombies: only the revive is tested.
    const { world, tick } = botTeam(7, { waves: () => {} });
    const downed = world.players.get("p3");
    if (!downed) throw new Error("no p3");
    downPlayer(world, downed);
    let revived = false;
    world.events.subscribe((e) => {
      if (e.type === "player.revived" && e.playerId === "p3") revived = true;
    });
    const limit = ticksOf(balance.player.reviveS + 3);
    while (world.tick < limit && !revived) tick();
    expect(revived).toBe(true);
    expect(world.players.get("p3")?.status).toBe("alive");
  });

  it("aims at the nearest zombie and fires only within range", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    addPlayer(world, "p0", 10, 10);
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    spawnZombie(world, "walker", 30, 10);
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 1, out);
    expect(out.aimX).toBeCloseTo(1);
    expect(out.fire).toBe(false); // 20 m away: beyond the Pistol's range
    spawnZombie(world, "walker", 10, 15);
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 2, out);
    expect(out.aimY).toBeCloseTo(1);
    expect(out.fire).toBe(true);
    expect(out.isMouse).toBe(false);
    expect(out.swap).toBe(false);
    expect(out.seq).toBe(2);
  });

  it("Story 14.3: a warning Screamer in range is shot before a nearer zombie", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    addPlayer(world, "p0", 10, 10);
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    spawnZombie(world, "walker", 10, 13);
    const s = spawnZombie(world, "screamer", 15, 10);
    for (const [state, x, y] of [[ZOMBIE_STATE.CHASE, 0, 1], [ZOMBIE_STATE.WINDUP, 1, 0]] as const) {
      world.zombies.state[s] = state;
      botViewFromWorld(world, "p0", view);
      botInput(view, cfg, 1, out);
      expect([Math.round(out.aimX), Math.round(out.aimY), out.fire]).toEqual([x, y, true]);
    }
  });

  it("Story 14.4: with a gun a bot doesn't shoot at a shield held toward it, circles its bearer and kills it alone; an axe just swings", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    const p = addPlayer(world, "p0", 24, 16);
    p.hp = 1e9;
    const id = spawnZombie(world, "riot", 28, 16);
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    botViewFromWorld(world, "p0", view);
    expect(view.shotZombie).toBeNull();
    expect(view.zombie.flankSide).not.toBe(0);
    botInput(view, cfg, 1, out);
    expect(out.fire).toBe(false);
    expect(Math.abs(out.moveY)).toBeGreaterThan(0.5); // sideways round it
    const log = { hits: 0, blocks: 0 };
    world.events.subscribe((e) => {
      if (e.type === "zombie.hit") log.hits++;
      if (e.type === "zombie.shot_blocked") log.blocks++;
    });
    for (let t = 2; t < ticksOf(60) && world.zombies.aliveCount > 0; t++) {
      botViewFromWorld(world, "p0", view);
      botInput(view, cfg, t, out);
      setInput(world, "p0", out);
      step(world, TICK_DT_S);
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[riot vs 1 bot, Pistol] ${(world.tick / 20).toFixed(1)} s, ${log.hits} hits, ${log.blocks} blocked, left alive ${world.zombies.aliveCount}`);
    expect(world.zombies.aliveCount).toBe(0);
    expect(log.hits).toBeGreaterThan(log.blocks);

    const melee = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    const q = addPlayer(melee, "p0", 24, 16);
    setLoadout(balance, q.loadout, ["fire_axe", null]);
    spawnZombie(melee, "riot", 25.5, 16);
    botViewFromWorld(melee, "p0", view);
    expect(view.shotZombie).not.toBeNull();
    expect(view.zombie.flankSide).toBe(0);
    expect(id).toBeGreaterThanOrEqual(0);
  });

  /** Runs one bot until no zombie is left (or `seconds`); returns the seconds it took and the blocked shots. */
  function botAlone(world: World, seconds: number): { s: number; blocks: number } {
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    let blocks = 0;
    world.events.subscribe((e) => void (e.type === "zombie.shot_blocked" && blocks++));
    let t = 1;
    for (; t < ticksOf(seconds) && world.zombies.aliveCount > 0; t++) {
      botViewFromWorld(world, "p0", view);
      botInput(view, cfg, t, out);
      setInput(world, "p0", out);
      step(world, TICK_DT_S);
    }
    return { s: t * TICK_DT_S, blocks };
  }
  const report = (msg: string): void => (globalThis as unknown as { console: { info(msg: string): void } }).console.info(msg);

  it("Story 14.4: held by two Riot zombies where there is no room to circle, an immortal bot walks to open ground and kills both", () => {
    // [place, bearing and distance (m) of each Riot zombie from the bot]; the bot of d39eaef0 never got out of the dead ends or the corners
    const cases = [
      ["open", -90, 0.75, 90, 0.75],
      ["lane", -90, 0.75, 90, 0.75],
      ["dead end", -90, 0.75, -90, 1.5],
      ["corner", 0, 0.75, 45, 0.75],
      ["corner", 90, 0.75, 0, 0.75],
      ["corner", 40, 0.75, 45, 0.75],
    ] as const;
    for (const [place, a, da, b, db] of cases) {
      const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
      let n = 1;
      const barricade = (x: number, y: number, rot: 0 | 1): void => void expect(addBuildingAt(world, { id: n++, type: "metal_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: 1e9 })).not.toBeNull();
      if (place === "lane" || place === "dead end") for (const x of [23, 24.5]) for (const y of [13, 15, 17]) barricade(x, y, 1); // 1 m wide, 6 m long
      if (place === "dead end") barricade(23, 19, 0);
      const [x, y] = place === "corner" ? [0.4, 0.4] : place === "dead end" ? [24, 18.6] : [24, 16];
      addPlayer(world, "p0", x, y).hp = 1e9;
      for (const [deg, d] of [[a, da], [b, db]] as const) {
        const dx = Math.cos((deg * Math.PI) / 180);
        const dy = Math.sin((deg * Math.PI) / 180);
        world.zombies.facing[spawnZombie(world, "riot", x + dx * d, y + dy * d)] = Math.atan2(-dy, -dx);
      }
      const r = botAlone(world, 150);
      report(`[2 riots vs 1 bot, ${place} ${a}/${b}] ${r.s.toFixed(1)} s, ${r.blocks} blocked, left alive ${world.zombies.aliveCount}`);
      expect([place, a, b, world.zombies.aliveCount]).toEqual([place, a, b, 0]);
    }
  });

  it("Story 14.4: with a gun a bot doesn't shoot at a zombie right behind a shield held toward it; with the shield turned away it does", () => {
    for (const [facing, shoots] of [[Math.PI, false], [0, true]] as const) {
      const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
      addPlayer(world, "p0", 20, 16);
      world.zombies.facing[spawnZombie(world, "riot", 24, 16)] = facing;
      spawnZombie(world, "spitter", 26, 16);
      const view = createBotView();
      botViewFromWorld(world, "p0", view);
      expect([facing, view.shotZombie !== null]).toEqual([facing, shoots]);
      spawnZombie(world, "walker", 20, 22); // off the line, farther away: a target either way
      botViewFromWorld(world, "p0", view);
      expect(view.shotZombie).toMatchObject({ x: shoots ? 24 : 20 });
    }
  });

  it("Story 14.4: the last Riot zombie holds a teammate behind a wall: the bot goes round the wall to it", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    // a wall x ∈ [19.5, 20], y ∈ [10, 22] between the bot (resting against it) and the Riot zombie
    for (let k = 0; k < 6; k++) expect(addBuildingAt(world, { id: k + 1, type: "metal_barricade", ownerId: "p0", gx: 19.5 / BUILD_GRID_M, gy: (10 + 2 * k) / BUILD_GRID_M, rot: 1, hp: 1e9 })).not.toBeNull();
    const p = addPlayer(world, "p0", 19.1, 16);
    addPlayer(world, "p1", 33, 16).hp = 1e9;
    const id = spawnZombie(world, "riot", 34, 16);
    world.zombies.state[id] = ZOMBIE_STATE.RUSH;
    world.run.phase = "wave";
    step(world, TICK_DT_S); // the nav grid picks the wall up
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    let t = 1;
    for (; t < ticksOf(20) && Math.hypot(p.x - (world.zombies.x[id] as number), p.y - (world.zombies.y[id] as number)) > 8; t++) {
      botViewFromWorld(world, "p0", view);
      botInput(view, cfg, t, out);
      setInput(world, "p0", out);
      step(world, TICK_DT_S);
    }
    expect(p.x).toBeGreaterThan(20.4); // past the wall
    expect(t).toBeLessThan(ticksOf(20));
  });

  /** Downtown, everyone immortal: a bot, a teammate who stands still, and the wave's last Riot zombies holding them. */
  function lastRiots(stage: number, mask: number, bot: [number, number], mate: [number, number], riots: [number, number][]): World {
    const world = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {} } });
    const masks = gameplayDecayMasks(DOWNTOWN_MAP);
    world.decay.variants = masks[mask % masks.length] as number;
    applyDecayStage(world, stage, world.decay.variants);
    world.debug.godMode = true;
    addPlayer(world, "p0", bot[0], bot[1]);
    addPlayer(world, "p1", mate[0], mate[1]);
    for (const [x, y] of riots) world.zombies.state[spawnZombie(world, "riot", x, y)] = ZOMBIE_STATE.RUSH;
    return world;
  }

  it("Story 14.4 review M1: 6 to 9 m from a held shield the bot takes the way round to it and hurts it (it strafed there for ever)", () => {
    const world = lastRiots(1, 3, [17.86, 21.52], [28.7, 29.7], [[29.13, 30.31]]);
    const id = world.zombies.aliveIds[0] as number;
    botAlone(world, 10);
    const p = world.players.get("p0");
    expect(Math.hypot((p?.x ?? 0) - (world.zombies.x[id] as number), (p?.y ?? 0) - (world.zombies.y[id] as number))).toBeLessThan(cfg.flankWithinM as number);
    botAlone(world, 30);
    expect(world.zombies.hp[id]).toBeLessThan(150);
  });

  it("Story 14.4 review M2: the point it steers at never lies behind a wall's end: it gets past the police barrier and kills both", () => {
    const world = lastRiots(3, 41, [22.86, 3.16], [27.5, 29.19], [[27.5, 30], [28.3, 29.19]]);
    expect(botAlone(world, 120).s).toBeLessThan(120);
    expect(world.zombies.aliveCount).toBe(0);
  });

  it("Story 14.4: turned round by a wall while circling, the bot keeps that side (it went back and forth before the wall for ever)", () => {
    // beside a wall the short way round the shield is closed
    const world = lastRiots(4, 41, [40.11, 21.27], [40.29, 22.28], [[40.58, 23.05]]);
    expect(botAlone(world, 120).s).toBeLessThan(120);
    expect(world.zombies.aliveCount).toBe(0);
  });

  it("holds fire at a zombie behind a barricade and strafes to open a line; fires at a clear one instead", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    addPlayer(world, "p0", 10, 10);
    expect(addBuildingAt(world, { id: 1, type: "wood_barricade", ownerId: "p0", gx: 9 / BUILD_GRID_M, gy: 11.5 / BUILD_GRID_M, rot: 0, hp: 200 })).not.toBeNull(); // [9, 11] × [11.5, 12]
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    spawnZombie(world, "walker", 10, 13); // 3 m, behind the barricade
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 1, out);
    expect(view.shotZombie).toBeNull();
    expect(out.fire).toBe(false);
    expect(out.aimY).toBeCloseTo(1); // still facing it
    expect(Math.hypot(out.moveX, out.moveY)).toBeCloseTo(1); // strafing…
    expect(out.moveY).toBeCloseTo(0); // …sideways
    spawnZombie(world, "walker", 14, 10); // 4 m, in the open
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 2, out);
    expect(out.fire).toBe(true);
    expect(out.aimX).toBeCloseTo(1);
  });

  it("backs away from a zombie closer than keepDistanceM", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    addPlayer(world, "p0", 10, 10);
    spawnZombie(world, "walker", 10 + cfg.keepDistanceM / 2, 10);
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 1, out);
    expect(out.moveX).toBeCloseTo(-1);
    expect(out.moveY).toBeCloseTo(0);
  });

  it("Story 5.6 review M2: closes in only on a Spitter holding its spot just out of range, never on a walking zombie", () => {
    const move = (type: "walker" | "spitter", dist: number, weapon: string, rush = false) => {
      const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
      const p = addPlayer(world, "p0", 10, 10);
      setLoadout(balance, p.loadout, [weapon, null]);
      const id = spawnZombie(world, type, 10 + dist, 10);
      if (rush) world.zombies.state[id] = ZOMBIE_STATE.RUSH;
      const view = createBotView();
      const out: PlayerInput = { ...NEUTRAL_INPUT };
      botViewFromWorld(world, "p0", view);
      botInput(view, cfg, 1, out);
      return out.moveX;
    };
    const shotgun = balance.weapons.shotgun?.rangeM ?? 0; // 5 m
    expect(move("spitter", shotgun + 1, "shotgun")).toBeCloseTo(1); // a Spitter at 6 m: step in
    expect(move("walker", shotgun + 1, "shotgun")).toBeCloseTo(0); // a Walker at 6 m comes by itself
    expect(move("spitter", shotgun + 1, "shotgun", true)).toBeCloseTo(1); // a rushing (marked) Spitter out of range: hunted (rule 4)
    expect(move("spitter", shotgun + 1 + (cfg.closeInExtraM ?? 0), "shotgun")).toBeCloseTo(0); // too far: no chase
    const pistol = balance.weapons.pistol?.rangeM ?? 0;
    expect(move("walker", pistol + 1, "pistol")).toBeCloseTo(0); // review M2: Pistol bots never chase Walkers
  });

  it("Epic 5 balance pass: hunts a marked last-rush zombie out of range (players see the marks), never one in range", () => {
    const move = (dist: number, rush: boolean) => {
      const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
      const p = addPlayer(world, "p0", 10, 10);
      setLoadout(balance, p.loadout, ["pistol", null]);
      const id = spawnZombie(world, "walker", 10 + dist, 10);
      if (rush) world.zombies.state[id] = ZOMBIE_STATE.RUSH;
      const view = createBotView();
      const out: PlayerInput = { ...NEUTRAL_INPUT };
      botViewFromWorld(world, "p0", view);
      botInput(view, cfg, 1, out);
      return out.moveX;
    };
    const pistol = balance.weapons.pistol?.rangeM ?? 0;
    expect(move(pistol + 6, true)).toBeCloseTo(1); // a marked rusher 15 m away: walk to it
    expect(move(pistol + 6, false)).toBeCloseTo(0); // an ordinary Walker: wait for it
    expect(move(pistol - 1, true)).toBeCloseTo(0); // in range: stand and shoot
  });

  it("regroups toward the team centre and stands still inside regroupDistM", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    addPlayer(world, "p0", 5, 10);
    addPlayer(world, "p1", 25, 10);
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 1, out);
    expect(out.moveX).toBeCloseTo(1); // centre at x = 15, 10 m away
    const p0 = world.players.get("p0");
    if (p0) p0.x = 25 - cfg.regroupDistM; // centre (incl. me) is regroupDistM / 2 away
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 2, out);
    expect(out.moveX).toBe(0);
    expect(out.moveY).toBe(0);
  });

  it("does nothing while downed", () => {
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    const p = addPlayer(world, "p0", 10, 10);
    addPlayer(world, "p1", 11, 10);
    spawnZombie(world, "walker", 12, 10);
    downPlayer(world, p);
    const view = createBotView();
    const out: PlayerInput = { ...NEUTRAL_INPUT, fire: true, moveX: 1 };
    botViewFromWorld(world, "p0", view);
    botInput(view, cfg, 3, out);
    expect(out).toEqual({ ...NEUTRAL_INPUT, seq: 3 });
  });

  it("is deterministic: the same seed gives the same run", () => {
    const a = botTeam(42);
    const b = botTeam(42);
    for (let i = 0; i < ticksOf(45); i++) {
      a.tick();
      b.tick();
    }
    expect(fingerprint(a.world)).toBe(fingerprint(b.world));
  });
});

describe("Story 6.5: bots fight the Behemoth", () => {
  it("the boss is a target measured to its body's edge; in range with a clear line it is shot; out of range the bot walks to it; never backs off its body", async () => {
    const { BOSS_STATE } = await import("../boss/bossState");
    const balance = loadBalance();
    const w = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    addPlayer(w, "p0", 10, 16);
    w.run.phase = "wave";
    w.boss.state = BOSS_STATE.WALK;
    w.boss.x = 10 + balance.boss.radiusM + 5;
    w.boss.y = 16;
    const v = createBotView();
    botViewFromWorld(w, "p0", v);
    expect(v.nearestZombie).toMatchObject({ boss: true, rushing: true });
    expect(v.nearestZombie?.distM).toBeCloseTo(5, 6);
    expect(v.shotZombie).not.toBeNull(); // pistol 9 m ≥ 5 m to its edge
    w.boss.x = 10 + balance.boss.radiusM + 1; // inside keepDistanceM of its edge: no back-off
    botViewFromWorld(w, "p0", v);
    const out = { ...NEUTRAL_INPUT };
    botInput(v, botConfigOf(balance), 1, out);
    expect(out.moveX).toBeGreaterThanOrEqual(0);
    w.boss.x = 40; // out of range: walk to it
    botViewFromWorld(w, "p0", v);
    botInput(v, botConfigOf(balance), 2, out);
    expect(out.moveX).toBeGreaterThan(0);
  });
});

describe("fix bloater-car-corner (review round 2): the hunt never routes a bot through a slot it doesn't fit", () => {
  it("two barricades 0.5 m apart (one nav cell): the bot hunting the Behemoth beyond them is never sent into the slot", async () => {
    const { BOSS_STATE } = await import("../boss/bossState");
    const w = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    // [10, 14] × [10, 10.5] and [10, 14] × [11, 11.5]: a 0.5 m slot at y ∈ [10.5, 11]; a survivor is 0.8 m wide.
    let id = 1;
    for (const [x, y] of [[10, 10], [12, 10], [10, 11], [12, 11]] as const) addBuildingAt(w, { id: id++, type: "metal_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: 1e9 });
    addPlayer(w, "p0", 9.4, 10.75); // at the slot's west mouth
    w.run.phase = "wave";
    w.boss.state = BOSS_STATE.WALK;
    w.boss.x = 30;
    w.boss.y = 10.75;
    step(w, TICK_DT_S); // the nav grid picks the buildings up
    const v = createBotView();
    botViewFromWorld(w, "p0", v);
    expect(v.nearestZombie).toMatchObject({ boss: true, rushing: true });
    expect(v.huntStepX !== 0 || v.huntStepY !== 0, "liveness: the hunt gave a way").toBe(true);
    const tx = 9.4 + v.huntStepX;
    const ty = 10.75 + v.huntStepY;
    const intoSlot = tx > 10 && ty > 10.5 && ty < 11;
    expect(intoSlot, `carrot (${tx.toFixed(2)}, ${ty.toFixed(2)}) is in the slot`).toBe(false);
  });
});

describe("Story 9.18 (AC 9): a bot's Molotov aims the cone at the pack", () => {
  /** A still lined-up pack ahead of the bot (+x), a Molotov in hand; returns how many zombies the fire touched. */
  function throwAt(mode: "bot" | "centre"): { burnt: number; hits: number; target: { x: number; y: number; distM: number } } {
    const world = createWorld({ balance, seed: 3, systems: { waves: () => {}, zombies: () => {} } });
    addPlayer(world, "p0", 6, 16);
    startBuild(world);
    startWave(world);
    const p = world.players.get("p0")!;
    p.consumable = "molotovs";
    p.consumableCount = 2;
    const ids: number[] = [];
    // two files along the throw line, 6.5 … 10.5 m from the bot (1 m spacing)
    for (let i = 0; i < 10; i++) {
      ids.push(spawnZombie(world, "walker", 12.5 + (i >> 1) * 1.0, 16 + (i & 1 ? 0.5 : -0.5)));
      world.zombies.hp[ids[ids.length - 1] as number] = 1000;
    }
    const view = createBotView();
    botViewFromWorld(world, "p0", view);
    const t = view.throwTarget!;
    expect(t).not.toBeNull();
    const target = { x: t.x, y: t.y, distM: t.distM };
    const input = { ...NEUTRAL_INPUT };
    botInput(view, cfg, 1, input);
    expect(input.consumable).toBe(true);
    // the zombie it picked as the cluster centre (before the cone's shift back by d/2)
    const back = molotovConeAt(balance, consumableIndex(balance, "molotovs"))!.d / 2;
    const picked = { x: p.x + ((t.x - p.x) / t.distM) * (t.distM + back), y: p.y + ((t.y - p.y) / t.distM) * (t.distM + back) };
    expect(ids.some((id) => Math.hypot((world.zombies.x[id] as number) - picked.x, (world.zombies.y[id] as number) - picked.y) < 1e-6)).toBe(true);
    if (mode === "centre") {
      // the 5.12 aim: at the picked cluster centre itself
      const d = Math.hypot(picked.x - p.x, picked.y - p.y);
      const len = Math.min(1, (d - view.self.muzzleM) / view.self.throwRangeM);
      input.aimX = ((picked.x - p.x) / d) * len;
      input.aimY = ((picked.y - p.y) / d) * len;
    }
    setInput(world, "p0", input);
    step(world, TICK_DT_S);
    for (let k = 0; k < 120; k++) {
      setInput(world, "p0", { ...NEUTRAL_INPUT, seq: 2 + k });
      step(world, TICK_DT_S);
    }
    expect(world.molotovs.nextId).toBe(2); // liveness: one zone was lit
    const burnt = ids.filter((id) => (world.zombies.hp[id] as number) < 1000).length;
    return { burnt, hits: ids.reduce((s, id) => s + (1000 - (world.zombies.hp[id] as number)), 0), target };
  }

  it("lands short of the pack along the bot → pack line, and burns more of a lined-up pack than a throw at the centre", () => {
    const bot = throwAt("bot");
    const centre = throwAt("centre");
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[9.18 bot molotov] burnt ${bot.burnt}/10 (cone aim) vs ${centre.burnt}/10 (at the centre)`);
    expect(bot.target.y).toBeCloseTo(16, 0);
    expect(bot.target.x).toBeLessThan(12.5); // short of the pack's first rank
    expect(bot.burnt).toBeGreaterThan(centre.burnt);
    expect(bot.burnt).toBeGreaterThanOrEqual(6);
    expect(centre.burnt).toBeGreaterThan(0); // liveness of the comparison
  });
});
