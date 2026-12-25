/** Story 15.8, part B: the dog on the leash: its long body, its howl, how the wave sends it. A person of a pair, or a Walker, is the control. */
import { describe, expect, it } from "vitest";
import { recordZombieHistory, rewoundView, setZombieHistoryEnabled } from "../combat/rewind";
import { loadBalance, type Balance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld } from "../core/worldSnapshot";
import { DOWNTOWN_MAP } from "../map/downtown";
import { pickCity } from "../map/gen/pickCity";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT, VIEW_TICK_SCALE, type PlayerInput } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { SPAWN_STATE, spawnPointStates } from "../waves/spawnPick";
import { castAlive, castPictures } from "../waves/cast";
import { PAIR_KIND, linkPair, pairKind, pairLinked } from "./chained";
import { DOG, bulletMeets, pointDogs } from "./chainedDog";
import { killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";

const balance = loadBalance();
const D = balance.zombies.types.chained_dog!;
const T = balance.zombies.types.chained!.tie!;
const REAR = ticksFor(T.rearS);
const TURN = ticksFor(D.dog!.turnS);
const CHAINED = zombieTypeIndex("chained");
const noop = (): void => {};

interface Scene {
  w: World;
  p: PlayerState;
  owner: number;
  dog: number;
  seq: number;
}
/** p0 at (24, 24) on open ground, a pair `dx` west of them; a wave runs, nothing spawns. */
function open(dx = 6, second: ZombieTypeId = "chained_dog", b: Balance = balance): Scene {
  const w = createWorld({ balance: b, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 24, 24);
  p.hp = 1e6;
  const owner = spawnZombie(w, "chained", 24 - dx, 23.6);
  const dog = spawnZombie(w, second, 24 - dx, 24.4);
  linkPair(w, owner, dog);
  return { w, p, owner, dog, seq: 0 };
}
const run = (s: Scene, n = 1, input: Partial<PlayerInput> = {}): void => {
  for (let i = 0; i < n; i++) {
    setInput(s.w, "p0", { ...NEUTRAL_INPUT, seq: ++s.seq, ...input });
    step(s.w, TICK_DT_S);
  }
};
const at = (s: Scene): [number, number] => [s.w.zombies.x[s.dog]!, s.w.zombies.y[s.dog]!];
const place = (s: Scene, id: number, x: number, y: number): void => {
  const z = s.w.zombies;
  z.x[id] = z.prevX[id] = x;
  z.y[id] = z.prevY[id] = y;
};
const turnBetween = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe("Story 15.8: the owner and the dog are a pair", () => {
  it("has the agreed numbers", () => {
    expect([D.hp, D.speedMps, D.damage, D.radiusM, D.dog!.lengthM, T.leashPct]).toEqual([40, 1.8, 10, 0.35, 0.9, 50]);
  });
  it("tied by a leash (two people: by a rope), and the line sweeps for both", () => {
    for (const [second, kind] of [["chained_dog", PAIR_KIND.LEASH], ["chained", PAIR_KIND.ROPE]] as const) {
      const s = open(8, second);
      let sweeps = 0;
      s.w.events.subscribe((e) => void (e.type === "chained.swept" && sweeps++));
      expect(pairKind(s.w)).toBe(kind);
      run(s, 120);
      expect(sweeps, second).toBeGreaterThan(0);
    }
  });
  it("the dog dies: its owner runs berserk; the owner dies: the dog does, 4 m/s, and bites for 15", () => {
    for (const first of ["dog", "owner"] as const) {
      const s = open(8);
      const bites = new Set<number>();
      s.w.events.subscribe((e: SimEvent) => void (e.type === "player.damaged" && bites.add(e.amount)));
      run(s, 5);
      const left = first === "dog" ? s.owner : s.dog;
      killZombie(s.w, first === "dog" ? s.dog : s.owner, "p0", "pistol");
      run(s, REAR + 4);
      expect(s.w.zombies.state[left]).toBe(ZOMBIE_STATE.BERSERK);
      const x = s.w.zombies.x[left]!;
      run(s, 10);
      expect((s.w.zombies.x[left]! - x) / 0.5).toBeCloseTo(4, 0);
      run(s, 60);
      expect(bites).toEqual(new Set([15]));
    }
  });
});

describe("Story 15.8: the dog's long body", () => {
  /** Shots across the body at `along` m from its middle, by which `id` pointing `f` is met. */
  const meets = (s: Scene, id: number, f: number, along: number): boolean => {
    const x = 20 + Math.cos(f) * along;
    const y = 20 + Math.sin(f) * along;
    const nx = -Math.sin(f);
    const ny = Math.cos(f);
    return bulletMeets(s.w, id, x + nx * 3, y + ny * 3, x - nx * 3, y - ny * 3, 20, 20, f) >= 0;
  };
  it("a shot across its nose or its rump meets it, 0.44 m from its middle and no further, whichever way it points; a person's circle ends at 0.35 m", () => {
    const s = open();
    for (let deg = 0; deg < 360; deg += 15) {
      const f = (deg * Math.PI) / 180;
      expect([0, 0.3, 0.44, -0.44].map((a) => meets(s, s.dog, f, a)), `${deg}`).toEqual([true, true, true, true]);
      expect([0.46, -0.46].map((a) => meets(s, s.dog, f, a)), `${deg}`).toEqual([false, false]);
      expect([0.34, 0.44, -0.44].map((a) => meets(s, s.owner, f, a)), `${deg}`).toEqual([true, false, false]);
    }
  });
  it("a real shot past the middle hits its nose while it points across the shot, and misses it end on; an owner is missed both times", () => {
    const shoot = (second: ZombieTypeId, facing: number): number => {
      const s = open(6, second);
      // it stands still in a trap, 0.43 m beside the way of the shot
      s.w.zombies.holdTicks[s.dog] = s.w.zombies.holdTicks[s.owner] = 1000;
      place(s, s.owner, 10, 10);
      place(s, s.dog, 22.5, 24.43);
      s.w.zombies.facing[s.dog] = facing;
      const hp = s.w.zombies.hp[s.dog]!;
      run(s, 12, { aimX: -1, aimY: 0, fire: true });
      return hp - s.w.zombies.hp[s.dog]!;
    };
    expect(shoot("chained_dog", Math.PI / 2)).toBeGreaterThan(0);
    expect(shoot("chained_dog", 0)).toBe(0);
    expect(shoot("chained", Math.PI / 2)).toBe(0);
  });
  it("a shot fired at an older view meets it as it pointed then", () => {
    const s = open();
    setZombieHistoryEnabled(s.w, true);
    for (const f of [1, 2, 2]) {
      s.w.tick++;
      s.w.zombies.facing[s.dog] = f;
      recordZombieHistory(s.w);
    }
    const [x, y] = at(s);
    const nose = (f: number): number => bulletMeets(s.w, s.dog, x + Math.cos(1) * 0.42 - Math.sin(1) * 2, y + Math.sin(1) * 0.42 + Math.cos(1) * 2, x + Math.cos(1) * 0.42 + Math.sin(1) * 2, y + Math.sin(1) * 0.42 - Math.cos(1) * 2, x, y, f);
    const then = rewoundView(s.w, s.w.tick - 2)!.facing[s.dog]!;
    expect(then).toBeCloseTo(1, 5);
    expect(nose(then)).toBeGreaterThan(0);
    expect(nose(s.w.zombies.facing[s.dog]!)).toBe(-1);
  });
  it("a real shot by a phone that draws 6 ticks back hits the nose where it was then; one that says nothing misses it", () => {
    const shoot = (late: number): number => {
      const s = open();
      const z = s.w.zombies;
      setZombieHistoryEnabled(s.w, true);
      s.p.rewindMaxTicks = 6; // (as the server gives it)
      z.holdTicks[s.dog] = z.holdTicks[s.owner] = 1000;
      place(s, s.owner, 10, 10);
      place(s, s.dog, 22.5, 24.43);
      z.facing[s.dog] = Math.PI / 2;
      run(s, 10);
      z.facing[s.dog] = 0; // now it points along the shot
      const hp = z.hp[s.dog]!;
      for (let k = 0; k < 6; k++) run(s, 1, { aimX: -1, aimY: 0, fire: k === 0, isMouse: true, viewTick: late < 0 ? -1 : Math.round((s.w.tick - late) * VIEW_TICK_SCALE) });
      return hp - z.hp[s.dog]!;
    };
    expect(shoot(6)).toBeGreaterThan(0);
    expect(shoot(-1)).toBe(0);
  });
  it("it comes pointing at the players, a person doesn't point anywhere", () => {
    const s = open(6);
    expect(turnBetween(s.w.zombies.facing[s.dog]!, Math.atan2(24 - 24.4, 6))).toBeLessThan(0.01);
    const n = spawnZombie(s.w, "chained_dog", 24, 30, true);
    expect(turnBetween(s.w.zombies.facing[n]!, -Math.PI / 2)).toBeLessThan(0.01);
    expect(s.w.zombies.facing[s.owner]).toBe(0);
  });
  it("it points the way it goes, a Walker's own direction is not kept; the save has it", () => {
    const s = open(6);
    let ahead = 0;
    for (let k = 0; k < 60; k++) {
      const [x, y] = at(s);
      run(s);
      const [nx, ny] = at(s);
      if (Math.hypot(nx - x, ny - y) < 0.05) continue;
      if (turnBetween(s.w.zombies.facing[s.dog]!, Math.atan2(ny - y, nx - x)) < 0.3) ahead++;
    }
    expect(ahead).toBeGreaterThan(35);
    const zs = snapshotWorld(s.w).zombies.alive as { id: number; facing?: number }[];
    expect(zs.map((q) => q.facing !== undefined)).toEqual([false, true]);
  });
  it("it turns by its own steps only: 0.09 m by 0.3 of a radian at most, a millimetre of jostling hardly, a push of a bat or the leash not at all", () => {
    const s = open(6);
    const z = s.w.zombies;
    const moved = (dx: number, dy: number, id = s.dog): number => {
      z.facing[id] = 0;
      z.prevX[id] = z.x[id]! - dx;
      z.prevY[id] = z.y[id]! - dy;
      z.vx[id] = dx; // it goes where it wants to
      z.vy[id] = dy;
      pointDogs(s.w);
      return z.facing[id]!;
    };
    const step1 = D.speedMps * TICK_DT_S;
    expect(moved(0, step1)).toBeCloseTo(step1 / D.dog!.turnM, 5);
    expect(moved(0, -step1)).toBeCloseTo(-step1 / D.dog!.turnM, 5);
    expect(moved(step1, step1 * 0.1)).toBeCloseTo(Math.atan2(0.1, 1), 4); // no further than the way it goes
    expect(Math.abs(moved(0, 0.001))).toBeLessThan(0.01);
    expect(moved(0, 0)).toBe(0);
    expect(moved(-0.01, 0.4)).toBe(0); // pushed
    expect(moved(0, step1, s.owner)).toBe(0); // (nobody else's: a shield points by its own rule)
    z.state[s.dog] = ZOMBIE_STATE.BERSERK_WINDUP; // jostled in its howl
    expect(moved(0, step1)).toBe(0);
    z.state[s.dog] = ZOMBIE_STATE.BERSERK; // running, the same step is its own
    expect(moved(-0.01, 0.35)).toBeCloseTo(0.35 / D.dog!.turnM, 1);
  });
  /** Pushed about: the player is always up against it on one side and walks on into it. How far it points from the player, over the ticks they touch. */
  const shoved = (second: ZombieTypeId, berserk: boolean, side: number): { off: number[]; turned: number; ticks: number } => {
    const s = open(6, second);
    const z = s.w.zombies;
    place(s, s.dog, 23, 24);
    place(s, s.owner, 23, 22);
    if (berserk) {
      killZombie(s.w, s.owner, "p0", "pistol");
      run(s, REAR + 2);
    } else {
      place(s, s.dog, 2, 2); // (tied it walks on past the player: a lone one comes at them)
      place(s, s.owner, 2, 4);
      s.dog = spawnZombie(s.w, second, 23, 24, true);
    }
    z.hp[s.dog] = 1e6;
    s.p.x = s.p.prevX = z.x[s.dog]! + Math.cos(side) * 0.8;
    s.p.y = s.p.prevY = z.y[s.dog]! + Math.sin(side) * 0.8;
    z.facing[s.dog] = side; // it looks at them
    const off: number[] = [];
    let turned = 0;
    let ticks = 0;
    const hard = berserk ? 1 : 0.8; // (a push longer than its own step never turned it)
    for (let k = 0; k < 90; k++) {
      s.p.hp = 1e6;
      const dx = z.x[s.dog]! - s.p.x;
      const dy = z.y[s.dog]! - s.p.y;
      const d = Math.hypot(dx, dy);
      const f = z.facing[s.dog]!;
      run(s, 1, { moveX: (dx / d) * hard, moveY: (dy / d) * hard });
      const [sx, sy] = [z.x[s.dog]! - z.prevX[s.dog]!, z.y[s.dog]! - z.prevY[s.dog]!];
      if (sx * dx + sy * dy > 0) ticks++; // (pushed back)
      if (sx * z.vx[s.dog]! + sy * z.vy[s.dog]! <= 0) turned = Math.max(turned, turnBetween(z.facing[s.dog]!, f));
      off.push(turnBetween(z.facing[s.dog]!, Math.atan2(s.p.y - z.y[s.dog]!, s.p.x - z.x[s.dog]!)));
    }
    return { off, turned, ticks };
  };
  it("review of part B, L1: a player walks into it: a berserk one keeps facing whom it bites, a walking one isn't turned by the push", () => {
    for (const side of [0, 1, 2, 3, 4, 5]) {
      const mad = shoved("chained_dog", true, side);
      expect(mad.ticks, `pushed back, side ${side}`).toBeGreaterThan(40);
      expect(mad.off.filter((o) => o > 0.5), `side ${side}`).toEqual([]);
      const calm = shoved("chained_dog", false, side);
      expect(calm.ticks, `pushed back, side ${side}`).toBeGreaterThan(20);
      expect(calm.turned, `side ${side}`).toBe(0);
    }
  });
  it("review of part B, L1: a berserk one that comes at a player who stands still faces them as it bites, also if it looked away", () => {
    const s = open(6);
    place(s, s.dog, 23.2, 24);
    place(s, s.owner, 23, 22);
    killZombie(s.w, s.owner, "p0", "pistol");
    run(s, REAR + 2);
    const z = s.w.zombies;
    z.facing[s.dog] = Math.PI;
    run(s, 20);
    expect(Math.hypot(z.x[s.dog]! - s.p.x, z.y[s.dog]! - s.p.y)).toBeLessThan(0.8);
    expect(turnBetween(z.facing[s.dog]!, Math.atan2(s.p.y - z.y[s.dog]!, s.p.x - z.x[s.dog]!))).toBeLessThan(0.05);
  });
  it("along a whole way through a city it never swings about by more than it can turn", () => {
    for (const seed of [1, 2, 3]) {
      const w = createWorld({ balance, seed, map: pickCity(seed, balance).map, systems: { waves: noop } });
      w.run.phase = "wave";
      w.waves.queued = 9;
      w.debug.godMode = true;
      addPlayer(w, "p0", w.map.widthM / 2, w.map.heightM / 2);
      const states = spawnPointStates(w, new Uint8Array(w.map.spawnPoints.length));
      const sp = w.map.spawnPoints.find((_, i) => states[i] !== SPAWN_STATE.CLOSED && states[i] !== SPAWN_STATE.BLOCKED)!;
      const owner = spawnZombie(w, "chained", sp.x, sp.y, true);
      const dog = spawnZombie(w, "chained_dog", sp.x, sp.y, true);
      linkPair(w, owner, dog);
      let last = w.zombies.facing[dog]!;
      let way = 0;
      for (let t = 0; t < 400; t++) {
        const [x, y] = [w.zombies.x[dog]!, w.zombies.y[dog]!];
        step(w, TICK_DT_S);
        way += Math.hypot(w.zombies.x[dog]! - x, w.zombies.y[dog]! - y);
        expect(turnBetween(w.zombies.facing[dog]!, last)).toBeLessThanOrEqual((D.speedMps * balance.zombies.crowd.maxSpeedFactor * TICK_DT_S) / D.dog!.turnM + 1e-6);
        last = w.zombies.facing[dog]!;
      }
      expect(way).toBeGreaterThan(10);
    }
  });
});

describe("Story 15.8: the howl", () => {
  /** The dog at (18, 24) points north, its owner is killed: where it is and points after each tick. */
  const howls = (setup: (s: Scene) => void = noop, second: ZombieTypeId = "chained_dog", b = balance): { s: Scene; x: number[]; y: number[]; f: number[] } => {
    const s = open(6, second, b);
    run(s);
    place(s, s.owner, 18, 22);
    place(s, s.dog, 18, 24);
    s.w.zombies.facing[s.dog] = -Math.PI / 2;
    setup(s);
    killZombie(s.w, s.owner, "p0", "pistol");
    const out = { s, x: [18], y: [24], f: [-Math.PI / 2] };
    for (let k = 0; k < REAR; k++) {
      run(s);
      out.x.push(at(s)[0]);
      out.y.push(at(s)[1]);
      out.f.push(s.w.zombies.facing[s.dog]!);
    }
    return out;
  };
  it("it turns to the player in 0.15 s and stands where it is until it runs, facing them, also in a bear trap; a person stands still too", () => {
    for (const held of [0, 200]) {
      const { x, y, f } = howls((s) => void (s.w.zombies.holdTicks[s.dog] = held));
      expect(new Set(x.slice(0, REAR))).toEqual(new Set([18]));
      expect(new Set(y.slice(0, REAR))).toEqual(new Set([24]));
      expect(f[TURN - 1]!).toBeLessThan(-0.1); // (it takes the whole time)
      for (let k = TURN; k < REAR; k++) expect(f[k]!).toBeCloseTo(0, 5);
    }
    const person = howls(noop, "chained");
    expect(new Set(person.x.slice(0, REAR))).toEqual(new Set([18]));
  });
  it("once it has turned it is braced: it doesn't follow a player who walks round it", () => {
    const d = open(6);
    run(d);
    place(d, d.owner, 18, 22);
    place(d, d.dog, 18, 24);
    killZombie(d.w, d.owner, "p0", "pistol");
    run(d, TURN + 1);
    const f = d.w.zombies.facing[d.dog]!;
    d.p.x = d.p.prevX = 18;
    d.p.y = d.p.prevY = 30;
    run(d, REAR - TURN - 3);
    expect(d.w.zombies.state[d.dog]).toBe(ZOMBIE_STATE.BERSERK_WINDUP);
    expect(d.w.zombies.facing[d.dog]).toBe(f);
  });
  it("nobody standing: it doesn't turn", () => {
    const none = howls((s) => void (s.p.status = "downed"));
    expect(new Set(none.x.slice(0, REAR))).toEqual(new Set([18]));
    expect(new Set(none.f.slice(1, REAR)).size).toBe(1);
  });
});

describe("Story 15.8: the wave sends a rope or a leash", () => {
  const wave = (seed: number, b: Balance = balance, n = 7): World => {
    const w = createWorld({ balance: b, seed, map: DOWNTOWN_MAP, systems: { zombies: noop } });
    w.debug.godMode = true;
    for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, 24 + i, 16);
    startBuild(w);
    step(w, TICK_DT_S);
    w.twists.byWave.fill(0);
    w.special.count = 0;
    w.cast.types.set([-1, CHAINED, -1, -1]);
    w.waves.number = n - 1;
    startWave(w);
    return w;
  };
  const ids = (w: World): number[] => Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount));
  const tied = (w: World): number[] => ids(w).filter((i) => w.zombies.type[i] === CHAINED || w.zombies.type[i] === DOG);
  /** Which kinds came, in order; every other zombie dies as it comes, a pair after a second. */
  const kinds = (w: World): number[] => {
    const out: number[] = [];
    let since = 0;
    for (let k = 0; k < 6000 && w.run.phase === "wave"; k++) {
      const two = tied(w);
      expect([0, 2]).toContain(two.length);
      if (two.length === 2 && ++since === 1) {
        expect(pairLinked(w)).toBe(true);
        expect(w.zombies.type[w.chained.a]).toBe(CHAINED);
        out.push(pairKind(w));
      }
      for (const i of ids(w)) if (!two.includes(i) || since > 20) killZombie(w, i, "p0", "pistol");
      if (tied(w).length === 0) since = 0;
      step(w, TICK_DT_S);
    }
    expect(w.run.phase).not.toBe("wave");
    return out;
  };
  const withPct = (pct: number): Balance => {
    const b = JSON.parse(JSON.stringify(balance)) as Balance;
    (b.zombies.types.chained!.tie as { leashPct: number }).leashPct = pct;
    return b;
  };
  it("about half of the pairs are an owner and a dog, both kinds within one wave too; all of them come and the wave ends", () => {
    const all: number[] = [];
    let mixed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const w = wave(seed);
      const k = kinds(w);
      expect(k.length).toBe(w.waves.typeTarget[CHAINED]! / 2);
      if (new Set(k).size === 2) mixed++;
      all.push(...k);
    }
    const share = all.filter((k) => k === PAIR_KIND.LEASH).length / all.length;
    expect(all.length).toBeGreaterThan(30);
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.7);
    expect(mixed).toBeGreaterThan(0);
  });
  it("0 in 100: ropes only; 100: leashes only", () => {
    expect(new Set([1, 2, 3].flatMap((s) => kinds(wave(s, withPct(0)))))).toEqual(new Set([PAIR_KIND.ROPE]));
    expect(new Set([1, 2, 3].flatMap((s) => kinds(wave(s, withPct(100)))))).toEqual(new Set([PAIR_KIND.LEASH]));
  });
  it("the kind moves nothing else: the same zombies come at the same ticks and places with ropes only as with leashes only", () => {
    const log = (pct: number): string[] => {
      const w = wave(3, withPct(pct));
      const out: string[] = [];
      const seen = new Set<string>();
      for (let k = 0; k < 900; k++) {
        for (const i of ids(w)) if (seen.size < seen.add(`${i} ${w.zombies.generation[i]}`).size) out.push(`${w.tick} ${w.zombies.type[i] === DOG ? CHAINED : w.zombies.type[i]} ${w.zombies.x[i]} ${w.zombies.y[i]}`);
        step(w, TICK_DT_S);
      }
      return out;
    };
    const rope = log(0);
    expect(rope.length).toBeGreaterThan(10);
    expect(log(100)).toEqual(rope);
  });
  it("a dog left alone still counts among the special ones, and no new pair comes before it is dead", () => {
    const w = wave(4, withPct(100), 8);
    expect(w.waves.typeTarget[CHAINED]).toBeGreaterThanOrEqual(4);
    let left = -1;
    for (let k = 0; k < 1500; k++) {
      for (const i of ids(w)) if (!tied(w).includes(i)) killZombie(w, i, "p0", "pistol");
      step(w, TICK_DT_S);
      if (left < 0 && tied(w).length === 2) {
        expect(castAlive(w)).toBe(2);
        left = w.chained.b;
        killZombie(w, w.chained.a, "p0", "pistol");
        expect(castAlive(w)).toBe(1);
      } else if (left >= 0) expect(tied(w)).toEqual([left]);
    }
    killZombie(w, left, "p0", "pistol");
    for (let k = 0; k < 200 && tied(w).length === 0; k++) step(w, TICK_DT_S);
    expect(tied(w).length).toBe(2);
  });
  it("its pictures are asked for with the Chained's, and only then", () => {
    const w = wave(1);
    expect((castPictures(w) >>> DOG) & 1).toBe(1);
    w.cast.types.set([-1, zombieTypeIndex("riot"), -1, -1]);
    expect((castPictures(w) >>> DOG) & 1).toBe(0);
  });
});
