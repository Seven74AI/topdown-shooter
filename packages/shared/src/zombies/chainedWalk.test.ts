/** Story 15.8: the Chained walk, die, come and go by the rules. A rule about them has two untied ones, or Walkers, as its control. */
import { describe, expect, it } from "vitest";
import { botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt } from "../buildings/buildings";
import { smartTarget } from "../buildings/smartTurret";
import { turretStats } from "../buildings/turret";
import { applyZombieDamage } from "../combat/damage";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld, worldDigest } from "../core/worldSnapshot";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT, type PlayerInput } from "../net/input";
import { GRAB } from "../player/grab";
import { addPlayer, type PlayerState } from "../player/player";
import { endRun, openEvacVote, startBuild, startExtract } from "../run/runStateMachine";
import { saveDigest } from "../save/runSave";
import { setEventPhase } from "../events/common";
import { EVENT_PHASE } from "../events/eventState";
import { requestLureFields } from "./flowField";
import { DOWNTOWN_MAP } from "../map/downtown";
import { eventWorld, startNext, tickN } from "../events/testEvents";
import { updateWaves } from "../waves/waveDirector";
import { PAIR_KIND, chainedStats, leashPair, linkPair, mirrorPair, pairKind, pairLinked, partnerOf } from "./chained";
import { isRushing } from "./screamer";
import { killZombie, removeZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";

const balance = loadBalance();
const C = balance.zombies.types.chained!;
const T = C.tie!;
const REAR = ticksFor(T.rearS);
const noop = (): void => {};

interface Scene {
  w: World;
  p: PlayerState;
  a: number;
  b: number;
  ev: SimEvent[];
  seq: number;
}
/** p0 at (24, 24) on open ground, two Chained `dx` west of them; a wave runs, nothing spawns. */
function open(dx = 8, gap = 0.8, tied = true, type: ZombieTypeId = "chained"): Scene {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 24, 24);
  const a = spawnZombie(w, type, 24 - dx, 24 - gap / 2);
  const b = spawnZombie(w, type, 24 - dx, 24 + gap / 2);
  if (tied) linkPair(w, a, b);
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, a, b, ev, seq: 0 };
}
const run = (s: Scene, n = 1, input: Partial<PlayerInput> = {}, each: (k: number) => void = noop): void => {
  for (let i = 0; i < n; i++) {
    setInput(s.w, "p0", { ...NEUTRAL_INPUT, seq: ++s.seq, ...input });
    step(s.w, TICK_DT_S);
    each(i);
  }
};
const apart = (s: Scene): number => Math.hypot(s.w.zombies.x[s.a]! - s.w.zombies.x[s.b]!, s.w.zombies.y[s.a]! - s.w.zombies.y[s.b]!);
const place = (s: Scene, id: number, x: number, y: number): void => {
  const z = s.w.zombies;
  z.x[id] = z.prevX[id] = x;
  z.y[id] = z.prevY[id] = y;
};
const hits = (s: Scene): number[] => s.ev.flatMap((e) => (e.type === "player.damaged" ? [e.amount] : []));
const sweeps = (s: Scene): number => s.ev.filter((e) => e.type === "chained.swept").length;

describe("Story 15.8: how the two walk", () => {
  it("has the agreed numbers", () => {
    expect([C.hp, C.speedMps, C.damage, T.lengthM, T.tightM, T.knockM, T.againS, T.rearS, T.berserkMps, T.berserkDamage]).toEqual([40, 1.8, 10, 4, 3.6, 1, 1.5, 0.7, 4, 15]);
  });

  it("they spread, pass on both sides, the line sweeps a player who stands there, and they come back for more; two untied ones only bite", () => {
    for (const tied of [true, false]) {
      const s = open(8, 0.8, tied);
      s.p.hp = 1e6;
      let most = 0;
      let passed = false;
      run(s, 20 * 20, {}, () => {
        most = Math.max(most, apart(s));
        const [ax, bx] = [s.w.zombies.x[s.a]!, s.w.zombies.x[s.b]!];
        if (ax > s.p.x + 1 && bx > s.p.x + 1) passed = true;
      });
      expect(most, "never longer than the line").toBeLessThanOrEqual(T.lengthM + 0.01);
      if (tied) {
        expect(most).toBeGreaterThanOrEqual(T.tightM);
        expect(passed).toBe(true);
        expect(sweeps(s)).toBeGreaterThanOrEqual(2);
      } else expect([most < T.tightM, sweeps(s)]).toEqual([true, 0]);
    }
  });

  it.each([[24, 0.5], [24, 3.5], [0.5, 24], [24, 24]])("3 s after they passed they turn and come back, also where a wall or the map's edge held them right beside the player (at %s, %s m)", (px, py) => {
    const s = open(8);
    const H = s.w.map.heightM;
    const y = H - py;
    place(s, s.a, px + 6, y - 6);
    place(s, s.b, px + 6.8, y - 6);
    linkPair(s.w, s.a, s.b);
    let turns = 0;
    let was = [0, 0];
    run(s, 20 * 60, {}, () => {
      s.p.x = s.p.prevX = px; // they stay, whatever knocks them
      s.p.y = s.p.prevY = y;
      s.p.knockTicks = 0;
      s.p.hp = 1e6;
      const c = s.w.chained;
      if ((c.wayX !== 0 || c.wayY !== 0) && (c.wayX !== was[0] || c.wayY !== was[1])) {
        if (c.wayX * was[0]! + c.wayY * was[1]! < 0) turns++;
        was = [c.wayX, c.wayY];
      }
    });
    expect(turns).toBeGreaterThanOrEqual(4);
    expect(sweeps(s)).toBeGreaterThanOrEqual(4);
  });

  it("tied right beside a player they go for them at once, whichever side they stand on", () => {
    for (const [dx, dy] of [[-2.6, 0], [2.6, 0], [0, 2.6], [0, -2.6]] as const) {
      const s = open();
      const [ox, oy] = [Math.abs(dy) > 0 ? 1.9 : 0, Math.abs(dx) > 0 ? 1.9 : 0];
      place(s, s.a, 24 + dx - ox, 24 + dy - oy);
      place(s, s.b, 24 + dx + ox, 24 + dy + oy);
      linkPair(s.w, s.a, s.b);
      run(s, 40);
      expect(sweeps(s), `${dx} ${dy}`).toBe(1);
    }
  });

  /** The two come from (sx, sy) and (bx, by) at a player who always stands at (x, y): what reaches them until there is a line hit (`line`) or anything at all. */
  const reached = (x: number, y: number, sx: number, sy: number, line: boolean, bx = sx, by = sy + 0.8): number => {
    const s = open(8);
    const hold = (): void => {
      s.p.hp = s.p.maxHp; // (whom the line pushed stands there again)
      s.p.x = s.p.prevX = x;
      s.p.y = s.p.prevY = y;
      s.p.knockTicks = 0;
    };
    hold();
    place(s, s.a, sx, sy);
    place(s, s.b, bx, by);
    let n = 0;
    for (let t = 0; t < 500 && n === 0; t++) {
      run(s, 1, {}, hold);
      n = sweeps(s) + (line ? 0 : hits(s).length);
    }
    return n;
  };
  const FAR = { x: PLACEHOLDER_MAP.widthM, y: PLACEHOLDER_MAP.heightM };
  it.each([1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3])("in a corner of the map, %s m from its side, there is no room to spread: they walk at whoever stands there and bite", (dx) => {
    for (let dy = 1; dy <= 3; dy += 0.25)
      for (const [x, sx] of [[dx, dx + 6], [FAR.x - dx, FAR.x - dx - 6]] as const) expect(reached(x, dy, sx, 6, false), `${x}, ${dy}`).toBeGreaterThan(0);
  });

  it("further out of a corner (4.5 m from both walls) they don't shiver: hardly a step turns back on the last one", () => {
    const s = open(8);
    place(s, s.a, 10, 8);
    place(s, s.b, 10, 8.8);
    const z = s.w.zombies;
    const last = new Map([[s.a, [0, 0]], [s.b, [0, 0]]]);
    let back = 0;
    let way = 0;
    const hold = (): void => {
      s.p.hp = s.p.maxHp;
      s.p.x = s.p.prevX = 4.5;
      s.p.y = s.p.prevY = 4.5;
      s.p.knockTicks = 0;
    };
    hold();
    for (let t = 0; t < 1000; t++) {
      const from = [s.a, s.b].map((id) => [z.x[id]!, z.y[id]!] as const);
      run(s, 1, {}, hold);
      let turned = false;
      [s.a, s.b].forEach((id, i) => {
        const [dx, dy] = [z.x[id]! - from[i]![0], z.y[id]! - from[i]![1]];
        const [lx, ly] = last.get(id) as [number, number];
        if (dx * lx + dy * ly < 0) turned = true;
        last.set(id, [dx, dy]);
        way += Math.hypot(dx, dy);
      });
      if (turned) back++;
    }
    expect(way).toBeGreaterThan(30); // (they did walk)
    expect(back).toBeLessThanOrEqual(20);
  });

  it("near a corner where there is still room for the line, it sweeps", () => {
    for (const [x, y] of [[2, 2.5], [2.5, 2.5], [3, 2.5]] as const) expect(reached(x, y, 9, 3, true), `${x}, ${y}`).toBeGreaterThan(0);
  });

  it.each([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3])("%s m beside any edge of the map the line is still tight: whoever stands there is swept, from wherever they come (nearer than one of them can pass, at least bitten)", (d) => {
    // `u` along the edge, `v` away from it
    const edges: Record<string, (u: number, v: number) => [number, number]> = { north: (u, v) => [u, v], south: (u, v) => [u, FAR.y - v], west: (u, v) => [v, u], east: (u, v) => [FAR.x - v, u] };
    for (const [name, at] of Object.entries(edges))
      for (const [u, v] of [[18, 3], [18, 6], [24, 8], [29, 8]] as const) // along it, straight at it, slanting
        for (const half of [0.4, -0.4]) expect(reached(...at(24, d), ...at(u, v - half), d >= 1.25, ...at(u, v + half)), `${name}, from ${u}, ${v}, ${half}`).toBeGreaterThan(0);
  });

  it("in the wave's last rush both go straight at the player and bite; a tight line still sweeps", () => {
    const s = open(6);
    s.p.hp = 1e6;
    s.w.zombies.state[s.a] = s.w.zombies.state[s.b] = ZOMBIE_STATE.RUSH;
    let most = 0;
    run(s, 160, {}, () => void (most = Math.max(most, apart(s))));
    expect(hits(s).length).toBeGreaterThan(2);
    expect(new Set(hits(s))).toEqual(new Set([10]));
    expect(most).toBeLessThan(T.tightM);
    const t = open(1.2, 3.8);
    for (let k = 0; k < 16; k++) {
      place(t, t.a, 22.9 + k * 0.09, 22.1);
      place(t, t.b, 22.9 + k * 0.09, 25.9);
      t.w.zombies.state[t.a] = t.w.zombies.state[t.b] = ZOMBIE_STATE.RUSH;
      run(t, 1);
    }
    expect(sweeps(t)).toBe(1);
  });

  it("in the last rush both go for the same player, the one nearest to their middle; two untied ones each for the nearest to them", () => {
    for (const tied of [true, false]) {
      const s = open(4, 3, tied);
      const p1 = addPlayer(s.w, "p1", 20, 31);
      p1.hp = s.p.hp = 1e6;
      s.p.y = s.p.prevY = 20;
      s.w.zombies.state[s.a] = s.w.zombies.state[s.b] = ZOMBIE_STATE.RUSH;
      place(s, s.a, 20, 22.8);
      place(s, s.b, 20, 25.8); // nearer to p1; their middle is nearer to p0
      run(s, 5);
      expect([s.w.zombies.y[s.a]! < 22.8, s.w.zombies.y[s.b]! < 25.8], `tied ${tied}`).toEqual([true, tied]);
    }
  });

  it("whoever a trap holds is the anchor: the other stays within the line's length and nobody is dragged; untied it walks off", () => {
    for (const tied of [true, false]) {
      const s = open(12, 0.8, tied);
      s.w.zombies.holdTicks[s.a] = 200;
      const at = [s.w.zombies.x[s.a]!, s.w.zombies.y[s.a]!];
      let most = 0;
      run(s, 190, {}, () => void (most = Math.max(most, apart(s))));
      expect([s.w.zombies.x[s.a], s.w.zombies.y[s.a]]).toEqual(at);
      expect(most <= T.lengthM + 0.01).toBe(tied);
    }
  });

  it("together again they stay in single file while a wall hides the player, and spread once they see them", () => {
    for (const hidden of [true, false]) {
      const s = open(6);
      if (hidden) (s.w.obstacles.shotBlockers as unknown as object[]).push({ name: "wall", minX: 21.8, minY: 20, maxX: 22.2, maxY: 28 });
      s.w.chained.file = true;
      run(s, 2);
      expect(s.w.chained.file, `hidden ${hidden}`).toBe(hidden);
    }
  });

  it("whoever waits comes along when the line is at its end, unless a trap holds it", () => {
    for (const trapped of [false, true]) {
      const s = open(8);
      const wall = { name: "wall", minX: 16.8, minY: 21, maxX: 17.2, maxY: 27 };
      (s.w.obstacles.shotBlockers as unknown as object[]).push(wall); // cut off (nothing in the way of the walk itself)
      s.w.chained.file = true;
      place(s, s.a, 19, 24);
      place(s, s.b, 15, 24);
      if (trapped) s.w.zombies.holdTicks[s.a] = 100;
      run(s, 1);
      expect(s.w.chained.lead).toBe(s.a);
      // the one behind has to go the other way first
      const z = s.w.zombies;
      place(s, s.a, 19, 24);
      place(s, s.b, 15, 24);
      z.vx[s.a] = z.vy[s.a] = z.vy[s.b] = 0;
      z.vx[s.b] = -C.speedMps;
      leashPair(s.w, TICK_DT_S);
      expect([z.vx[s.a], z.vx[s.b]].map((v) => Math.round(v! * 100) / 100), `trapped ${trapped}`).toEqual(trapped ? [0, 0] : [-C.speedMps, -C.speedMps]);
    }
  });

  it("a wall between them for 3 s: single file, one behind the other, until they are together", () => {
    const s = open(8, 3);
    const box = { name: "wall", minX: 8, minY: 23.8, maxX: 20, maxY: 24.2 };
    (s.w.obstacles.shotBlockers as unknown as object[]).push(box);
    let first = -1;
    // both stand still so that the wall stays between them: the rule's clock alone
    run(s, 80, {}, (k) => {
      if (first < 0 && s.w.chained.file) first = k + 1;
      if (first < 0) { place(s, s.a, 16, 22.5); place(s, s.b, 16, 25.5); }
    });
    expect(first).toBe(ticksFor(T.fileAfterS));
  });

  it("the car alarm calls both when one is in earshot; two untied ones each for themselves; never a berserk one", () => {
    const R = balance.events.carAlarm.pullRadiusM;
    for (const kind of ["tied", "untied", "berserk"] as const) {
      const { world } = eventWorld({ seed: 11, players: [[24, 16]], systems: { zombies: noop } });
      startNext(world, "car_alarm");
      tickN(world, 1);
      const car = world.special.carAlarm;
      const x = (car.minX + car.maxX) / 2;
      const y = (car.minY + car.maxY) / 2;
      const a = spawnZombie(world, "chained", x + R - 1, y);
      const b = spawnZombie(world, "chained", x + R + 2, y);
      if (kind === "tied") linkPair(world, a, b);
      if (kind === "berserk") world.zombies.state[a] = ZOMBIE_STATE.BERSERK;
      setEventPhase(world, EVENT_PHASE.ALARM, "p0");
      tickN(world, 2);
      expect([world.zombies.lureTicks[a]! > 0, world.zombies.lureTicks[b]! > 0], kind).toEqual([kind !== "berserk", kind === "tied"]);
    }
  });

  it("lured, a player near one of the two draws both off the car; of two untied ones the near one alone; nobody near: both walk to the car", () => {
    for (const [tied, near, toCar] of [[true, true, [false, false]], [false, true, [false, true]], [true, false, [true, true]]] as const) {
      const { world, players } = eventWorld({ seed: 3, players: [[2, 26.5]] });
      startNext(world, "car_alarm");
      tickN(world, 1);
      const car = DOWNTOWN_MAP.cover.find((c) => c.name === "street_car_east")!;
      Object.assign(world.special.carAlarm, { car: car.name, minX: car.minX, minY: car.minY, maxX: car.maxX, maxY: car.maxY });
      requestLureFields(world, car);
      setEventPhase(world, EVENT_PHASE.ALARM, "p0");
      tickN(world, 40);
      expect(world.pathing.lureBuild).toBe(3);
      world.debug.godMode = true;
      const a = spawnZombie(world, "chained", 36, 21, true);
      const b = spawnZombie(world, "chained", 36, 18.2, true);
      if (tied) linkPair(world, a, b);
      if (near) Object.assign(players[0]!, { x: 34.4, y: 21.2, prevX: 34.4, prevY: 21.2 });
      const [cx, cy] = [(car.minX + car.maxX) / 2, (car.minY + car.maxY) / 2];
      const far = (id: number): number => Math.hypot(world.zombies.x[id]! - cx, world.zombies.y[id]! - cy);
      const from = [far(a), far(b)];
      tickN(world, 4);
      expect([world.zombies.lureTicks[a]! > 0, world.zombies.lureTicks[b]! > 0]).toEqual([true, true]);
      expect([far(a) < from[0]!, far(b) < from[1]!], `tied ${tied}, a player near ${near}`).toEqual(toCar);
    }
  });
});

describe("Story 15.8: one of the two dies", () => {
  it("the other stands and hits nothing for 0.7 s, then runs at 4 m/s and hits for 15; a Walker whose friend dies stays a Walker", () => {
    for (const type of ["chained", "walker"] as const) {
      const s = open(8, 0.8, type === "chained", type);
      s.p.hp = 1e6;
      run(s, 5);
      killZombie(s.w, s.a, "p0", "pistol");
      const x0 = s.w.zombies.x[s.b]!;
      run(s, REAR);
      if (type === "walker") {
        expect(s.w.zombies.state[s.b]).toBe(ZOMBIE_STATE.CHASE);
        expect(s.w.zombies.x[s.b]! - x0).toBeGreaterThan(0.5);
        continue;
      }
      expect(s.w.zombies.x[s.b]! - x0).toBeLessThan(0.21); // one tick's run at most
      run(s, 5);
      const x1 = s.w.zombies.x[s.b]!;
      run(s, 10);
      expect((s.w.zombies.x[s.b]! - x1) / 0.5).toBeCloseTo(4, 1);
      run(s, 60);
      expect(new Set(hits(s))).toEqual(new Set([15]));
      expect(sweeps(s)).toBe(0);
    }
  });

  it.each([[REAR - 1, 0], [REAR, 0], [REAR + 1, 1]])("the second one killed %i ticks later (0.7 s is 14): %i ran berserk", (after, berserks) => {
    const s = open(8);
    run(s, 3);
    const before = chainedStats.berserks;
    killZombie(s.w, s.a, "p0", "pistol");
    run(s, after);
    const rears = s.w.zombies.state[s.b] === ZOMBIE_STATE.BERSERK_WINDUP;
    expect(chainedStats.berserks - before).toBe(berserks);
    expect(rears).toBe(berserks === 0);
    killZombie(s.w, s.b, "p0", "pistol");
    run(s, 40);
    expect(chainedStats.berserks - before).toBe(berserks);
    expect(s.w.zombies.aliveCount).toBe(0);
  });

  it("both on one tick: nobody goes berserk, in either order", () => {
    for (const flip of [false, true]) {
      const s = open(8);
      run(s, 3);
      const before = [chainedStats.berserks, chainedStats.together];
      killZombie(s.w, flip ? s.b : s.a, "p0", "frag_grenade");
      killZombie(s.w, flip ? s.a : s.b, "p0", "frag_grenade");
      run(s, 30);
      expect([chainedStats.berserks - before[0]!, chainedStats.together - before[1]!]).toEqual([0, 1]);
      expect(pairKind(s.w)).toBe(PAIR_KIND.NONE);
    }
  });

  it("one killed while the other sits in a trap: it goes berserk, and runs once the trap lets go", () => {
    const s = open(8);
    s.w.zombies.holdTicks[s.b] = 60;
    killZombie(s.w, s.a, "p0", "pistol");
    run(s, 40);
    const x = s.w.zombies.x[s.b]!;
    expect([s.w.zombies.state[s.b], x]).toEqual([ZOMBIE_STATE.BERSERK, 16]);
    run(s, 40);
    expect(s.w.zombies.x[s.b]!).toBeGreaterThan(x + 2);
  });

  it("the wave's last rush doesn't tame it; a Walker beside it rushes", () => {
    const s = open(8);
    const walker = spawnZombie(s.w, "walker", 14, 20, true);
    s.w.zombies.waveZombie[s.b] = 1;
    killZombie(s.w, s.a, "p0", "pistol");
    run(s, REAR + 2);
    Object.assign(s.w.waves, { queued: 0, remaining: 2, size: 20, rushing: false, number: 5 });
    updateWaves(s.w);
    expect([s.w.waves.rushing, s.w.zombies.state[s.b], s.w.zombies.state[walker]]).toEqual([true, ZOMBIE_STATE.BERSERK, ZOMBIE_STATE.RUSH]);
  });

  it.each([[true, true], [false, false]])("left as one of the wave's last (%s): it is marked, and a bot goes for it from afar: %s", (rushing, goes) => {
    const s = open(18);
    s.w.zombies.waveZombie[s.b] = 1;
    killZombie(s.w, s.a, "p0", "pistol");
    s.w.waves.rushing = rushing;
    for (const state of [ZOMBIE_STATE.BERSERK_WINDUP, ZOMBIE_STATE.BERSERK]) {
      s.w.zombies.state[s.b] = state;
      expect(isRushing(s.w, s.b)).toBe(rushing);
      const view = createBotView();
      botViewFromWorld(s.w, "p0", view);
      expect(view.nearestZombie?.rushing).toBe(goes);
    }
  });

  it("lured by the car alarm when its partner dies: it forgets the car and runs at the player; one that has its partner goes on to the car", () => {
    for (const dies of [true, false]) {
      const s = open(8);
      s.w.zombies.lureTicks[s.a] = s.w.zombies.lureTicks[s.b] = 400;
      if (dies) killZombie(s.w, s.a, "p0", "pistol");
      expect(s.w.zombies.lureTicks[s.b]! > 0).toBe(!dies);
    }
  });

  it("taken off the map (nobody killed it): the other walks on alone and isn't berserk", () => {
    const s = open(8);
    removeZombie(s.w, s.a);
    run(s, REAR + 5);
    expect([s.w.zombies.state[s.b], pairLinked(s.w), pairKind(s.w)]).toEqual([ZOMBIE_STATE.CHASE, false, PAIR_KIND.NONE]);
    expect(s.w.zombies.x[s.b]!).toBeGreaterThan(16.5);
  });
});

describe("Story 15.8: a berserk one at a barricade", () => {
  it("hits it for 15, one that has its partner for 10", () => {
    const first = (dies: boolean): number => {
      const s = open(4);
      let id = 0;
      const build = (x: number, y: number, rot: 0 | 1) => addBuildingAt(s.w, { id: ++id, type: "wood_barricade", ownerId: "p0", gx: x * 2, gy: y * 2, rot, hp: 1000 })!;
      const ring = [...[22, 24].flatMap((x) => [build(x, 21.5, 0), build(x, 26, 0)]), ...[22, 24].flatMap((y) => [build(21.5, y, 1), build(26, y, 1)])];
      if (dies) killZombie(s.w, s.a, "p0", "pistol");
      const lost = (): number => ring.reduce((n, b) => n + (1000 - b.hp), 0);
      for (let k = 0; k < 400 && lost() === 0; k++) run(s, 1);
      return lost();
    };
    expect(first(true)).toBe(15);
    expect(first(false) % 15).not.toBe(0);
    expect(first(false) % 10).toBe(0); // (both may hit on one tick)
  });
});

describe("Story 15.8: the tie is to one zombie, not to a slot", () => {
  it("a zombie that takes a dead one's slot has no line, no partner and is not berserk", () => {
    const s = open(8);
    run(s, 2);
    killZombie(s.w, s.a, "p0", "pistol");
    killZombie(s.w, s.b, "p0", "pistol");
    const taken = new Map<number, number>();
    for (let k = 0; k < 400 && taken.size < 2; k++) {
      step(s.w, TICK_DT_S);
      const id = spawnZombie(s.w, "chained", 10, 10 + (k % 20) * 0.7);
      if (id === s.a || id === s.b) taken.set(id, k);
    }
    expect(taken.size, "both slots were used again").toBe(2);
    run(s, REAR + 5);
    for (const id of taken.keys()) expect([partnerOf(s.w, id), s.w.zombies.state[id]]).toEqual([-1, ZOMBIE_STATE.CHASE]);
    expect(pairLinked(s.w)).toBe(false);
  });

  it("a zombie in the slot of the one that rears up dies: the clock of the old one is no kill of a pair", () => {
    const s = open(8);
    run(s, 2);
    killZombie(s.w, s.a, "p0", "pistol");
    s.w.zombies.generation[s.b] = (s.w.zombies.generation[s.b]! + 1) % 256; // somebody else stands in that slot now
    const before = chainedStats.together;
    s.w.zombies.state[s.b] = ZOMBIE_STATE.CHASE;
    killZombie(s.w, s.b, "p0", "pistol");
    expect(chainedStats.together).toBe(before);
    run(s, REAR + 2);
    expect(s.w.zombies.aliveCount).toBe(0);
  });

  it("on a phone: the server's pair of older zombies is not the pair of what lies in those slots now", () => {
    const s = open(8);
    const { a, b, genA, genB } = s.w.chained;
    const phone = open(8, 0.8, false);
    mirrorPair(phone.w, PAIR_KIND.ROPE, a, genA, b, genB);
    expect([pairLinked(phone.w), partnerOf(phone.w, a), partnerOf(phone.w, b)]).toEqual([true, b, a]); // (the same two bodies there)
    mirrorPair(phone.w, PAIR_KIND.ROPE, a, genA + 1, b, genB);
    expect([pairLinked(phone.w), partnerOf(phone.w, a), partnerOf(phone.w, b)]).toEqual([false, -1, -1]);
    mirrorPair(phone.w, PAIR_KIND.NONE, 0, 0, 0, 0);
    expect(pairKind(phone.w)).toBe(PAIR_KIND.NONE);
  });
});

describe("Story 15.8: every way out of a wave", () => {
  const ways: Record<string, (s: Scene) => void> = {
    "a build phase": (s) => startBuild(s.w),
    "the endless vote": (s) => {
      s.w.waves.number = 10;
      openEvacVote(s.w);
    },
    "the end of the run": (s) => endRun(s.w),
    "the extraction": (s) => startExtract(s.w),
  };
  for (const [name, out] of Object.entries(ways)) {
    it(`${name}: no line, nobody berserk, and a save there is one of a run that never saw a pair`, () => {
      for (const oneDead of [false, true]) {
        const s = open();
        run(s, 5);
        if (oneDead) killZombie(s.w, s.a, "p0", "pistol");
        else expect(pairKind(s.w)).toBe(PAIR_KIND.ROPE);
        if (name === "the extraction") {
          s.w.run.phase = "vote"; // (it always comes after the vote, which cleared the pair already)
        }
        out(s);
        expect(pairKind(s.w)).toBe(PAIR_KIND.NONE);
        expect("chained" in (snapshotWorld(s.w) as object)).toBe(false);
        for (let i = 0; i < s.w.zombies.aliveCount; i++) expect([ZOMBIE_STATE.BERSERK_WINDUP, ZOMBIE_STATE.BERSERK]).not.toContain(s.w.zombies.state[s.w.zombies.aliveIds[i]!]);
        if (name === "the extraction" || name === "the end of the run") continue;
        const save = saveDigest(s.w);
        s.w.chained.tiedTicks = 99;
        expect(saveDigest(s.w)).toBe(save);
      }
    });
  }
});

describe("Story 15.8: who shoots which", () => {
  it("a bot takes the one of the two with more health; of two untied ones the nearer", () => {
    for (const tied of [true, false]) {
      const s = open(5, 1.6, tied);
      place(s, s.a, 20, 24);
      place(s, s.b, 19, 25);
      s.w.zombies.hp[s.a] = 20;
      step(s.w, TICK_DT_S);
      const view = createBotView();
      botViewFromWorld(s.w, "p0", view);
      expect(Math.round(view.shot.x), `tied ${tied}`).toBe(tied ? 19 : 20);
    }
  });

  it("a Smart turret takes the berserk one before a nearer Walker; before its partner's death the Walker", () => {
    for (const dies of [true, false]) {
      const s = open(9);
      place(s, s.b, 18, 24);
      const b = addBuildingAt(s.w, { id: 1, type: "smart_turret", ownerId: "p0", gx: 46, gy: 46, rot: 0, hp: 100 })!;
      const [cx, cy] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
      const walker = spawnZombie(s.w, "walker", 21, 21);
      if (dies) killZombie(s.w, s.a, "p0", "pistol");
      else removeZombie(s.w, s.a);
      run(s, 1);
      const t = turretStats(balance, "smart_turret")!;
      expect(smartTarget(s.w, b, t, t.smart!, cx, cy, TICK_DT_S), `dies ${dies}`).toBe(dies ? s.b : walker);
    }
  });
});

describe("Story 15.8: the line among the others", () => {
  const sweepOver = (s: Scene, ticks = 16): void => {
    // the pair is walked over (24, 24) by hand, tight all the way
    for (let k = 0; k < ticks; k++) {
      place(s, s.a, 22.9 + k * 0.09, 22.1);
      place(s, s.b, 22.9 + k * 0.09, 25.9);
      s.w.zombies.vx[s.a] = s.w.zombies.vx[s.b] = 0;
      run(s, 1);
    }
  };
  it("a held player (15.7) stays in the Grabber's arms; a free one is knocked", () => {
    for (const held of [true, false]) {
      const s = open(1.1, 3.8);
      place(s, s.a, 22.9, 22.1);
      place(s, s.b, 22.9, 25.9);
      const hold = held ? { grabPhase: GRAB.HELD, grabBy: 99, grabTick: s.w.tick, grabEndTick: s.w.tick + 400 } : {};
      Object.assign(s.p, hold);
      run(s, 40, {}, () => void Object.assign(s.p, hold));
      expect(sweeps(s) > 0, `held ${held}`).toBe(!held);
    }
  });

  it("other zombies, a Sleeper and each of the special ones among them, are not moved by it, and take no harm", () => {
    const line = (tied: boolean): number[] => {
      const s = open(1.1, 3.8, tied);
      const ids = (["sleeper", "walker", "looter", "stalker", "firefighter", "lineman", "grabber"] as const).map((t, i) => spawnZombie(s.w, t, 25.5, 22.6 + i * 0.45));
      const from = s.w.zombies.x[ids[1]!]!;
      s.p.protectTicks = 1000; // the player isn't thrown: the others have the same one to walk to
      const tight = chainedStats.tight;
      sweepOver(s, 40);
      expect(chainedStats.tight - tight).toBe(tied ? 40 : 0);
      expect(Math.abs(s.w.zombies.x[ids[1]!]! - from), "they walk, nothing holds them").toBeGreaterThan(0.3);
      return ids.flatMap((i) => [s.w.zombies.x[i]!, s.w.zombies.y[i]!, s.w.zombies.hp[i]!]);
    };
    expect(line(true)).toEqual(line(false));
  });

  it("a player thrown across a line that stands still isn't knocked by it", () => {
    const s = open(1.1, 3.8);
    for (let k = 0; k < 30; k++) {
      place(s, s.a, 25, 22.1);
      place(s, s.b, 25, 25.9);
      s.w.zombies.holdTicks[s.a] = s.w.zombies.holdTicks[s.b] = 9;
      if (k > 3 && k < 12) s.p.x = s.p.prevX = s.p.x + 0.3;
      run(s, 1);
    }
    expect(s.p.x).toBeGreaterThan(26);
    expect(sweeps(s)).toBe(0);
  });

  it("a push on one of the two never stretches the line", () => {
    const s = open(8, 3.6);
    let most = 0;
    let thrown = 0;
    run(s, 60, {}, (k) => {
      most = Math.max(most, apart(s));
      if (k % 10 !== 5) return;
      applyZombieDamage(s.w, k % 20 === 5 ? s.a : s.b, 1, 0, k % 20 === 5 ? -1 : 1, 1.5, "p0", "pump_shotgun");
      thrown = Math.max(thrown, apart(s));
    });
    expect(most).toBeLessThanOrEqual(T.lengthM + 0.01);
    expect(thrown, "the push itself went further").toBeGreaterThan(T.lengthM + 0.5);
  });
});

describe("Story 15.8: thrown to the line's end", () => {
  it("one thrown at a player further than the line reaches is back on it before it could bite; untied it bites", () => {
    for (const tied of [true, false]) {
      const s = open(4.8, 1, tied);
      const z = s.w.zombies;
      z.holdTicks[s.a] = 100;
      place(s, s.a, 19, 24);
      place(s, s.b, 23.3, 24);
      z.attackCooldownTicks[s.b] = 0;
      run(s, 1);
      expect(z.x[s.b]! - z.x[s.a]!, `tied ${tied}`)[tied ? "toBeLessThanOrEqual" : "toBeGreaterThan"](T.lengthM + 0.01);
      expect(hits(s).length).toBe(tied ? 0 : 1);
    }
  });

  it("one in a trap that is shoved keeps its place: the other comes after it", () => {
    const s = open(8, 3.9);
    const z = s.w.zombies;
    z.holdTicks[s.a] = z.holdTicks[s.b] = 0;
    z.holdTicks[s.a] = 100;
    run(s, 1);
    z.y[s.a] = z.y[s.a]! - 1.5;
    const at = z.y[s.a]!;
    const other = z.y[s.b]!;
    run(s, 1);
    expect(z.y[s.a]).toBeCloseTo(at, 5);
    expect(z.y[s.b]!).toBeLessThan(other - 1);
    expect(apart(s)).toBeLessThanOrEqual(T.lengthM + 0.01);
  });
});

it("Story 15.8: a world that never had a pair holds nothing of it", () => {
  const s = open(8, 0.8, false, "walker");
  run(s, 40);
  const d = worldDigest(s.w);
  s.w.chained.tiedTicks = 7;
  expect(worldDigest(s.w)).toBe(d);
  expect(zombieTypeIndex("chained")).toBe(14);
});
