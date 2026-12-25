/** Story 15.8: the wave director sends the Chained as two or not at all, and the wave always ends. */
import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { pairLinked } from "../zombies/chained";
import { hasFreeSlots, killZombie, spawnZombie } from "../zombies/zombiePool";
import { zombieTypeIndex } from "../zombies/zombieTypes";
import { castAlive } from "./cast";
import { maxAliveNow } from "./waveDirector";

const balance = loadBalance();
const CHAINED = zombieTypeIndex("chained");
const SCREAMER = zombieTypeIndex("screamer");
const SLEEPER = zombieTypeIndex("sleeper");

function wave(n: number, cast: number[], players = 1): World {
  const w = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems: { zombies: () => {} } });
  w.debug.godMode = true;
  for (let i = 0; i < players; i++) addPlayer(w, `p${i}`, 24 + i, 16);
  startBuild(w);
  step(w, TICK_DT_S);
  w.twists.byWave.fill(0);
  w.special.count = 0;
  w.cast.types.set(cast);
  w.waves.number = n - 1;
  startWave(w);
  return w;
}
const DOG = zombieTypeIndex("chained_dog");
/** Of type `t`; the Chained: people and dogs. */
const alive = (w: World, t: number): number[] => Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount)).filter((i) => w.zombies.type[i] === t || (t === CHAINED && w.zombies.type[i] === DOG));

describe("Story 15.8: they come as two", () => {
  for (const players of [1, 2, 4])
    it(`${players} players, waves 5, 7 and 8: always two together or none, tied, one pair at a time, at most 6 special ones, all of them came, the wave ends`, () => {
      for (const n of [5, 7, 8]) {
        const w = wave(n, [SCREAMER, CHAINED, -1, -1], players);
        const target = w.waves.typeTarget[CHAINED]!;
        expect(target).toBeGreaterThan(0);
        expect(target % 2).toBe(0);
        let pairs = 0;
        let had = 0;
        for (let k = 0; k < 6000 && w.run.phase === "wave"; k++) {
          const two = alive(w, CHAINED);
          expect([0, 2]).toContain(two.length);
          if (two.length === 2) expect(pairLinked(w)).toBe(true);
          if (two.length === 2 && had === 0) pairs++;
          had = two.length;
          expect(castAlive(w)).toBeLessThanOrEqual(balance.waves.cast.maxAlive);
          expect(w.waves.remaining).toBe(w.waves.queued + w.zombies.aliveCount);
          // the others die as they come; a pair lives for 2 s
          if (k % 40 === 39) for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) killZombie(w, i, "p0", "pistol");
          step(w, TICK_DT_S);
        }
        expect(w.run.phase, `wave ${n}`).not.toBe("wave");
        expect(pairs, `wave ${n}`).toBe(target / 2);
      }
    });

  it("beside Sleepers that lie there from the start: every fixed Brute gets its place, the pairs all come, nothing is over its count, the wave ends", () => {
    for (const n of [7, 8, 9]) {
      const w = wave(n, [SCREAMER, CHAINED, SLEEPER, -1], 4);
      expect(w.waves.typeSpawned[SLEEPER], `wave ${n}`).toBeGreaterThan(0);
      expect(w.waves.fixedTotal, `wave ${n}`).toBeGreaterThan(0);
      let sum = 0;
      for (let k = 0; k < 9000 && w.run.phase === "wave"; k++) {
        if (k % 40 === 39) for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) killZombie(w, i, "p0", "pistol");
        if (w.waves.queued === 0 && sum === 0) {
          sum = 1;
          expect(Array.from(w.waves.typeSpawned), `wave ${n}`).toEqual(Array.from(w.waves.typeTarget));
          expect(w.waves.fixedServed, `wave ${n}`).toBe(w.waves.fixedTotal);
        }
        step(w, TICK_DT_S);
      }
      expect([w.run.phase === "wave", sum], `wave ${n}`).toEqual([false, 1]);
    }
  });

  it("room for one more special zombie only (5 of 6 alive): the pair waits; a slot more and it comes", () => {
    const w = wave(5, [-1, CHAINED, -1, -1]);
    const others = Array.from({ length: 5 }, () => spawnZombie(w, "riot", 5, 5));
    const come = (): number => {
      let most = 0;
      for (let k = 0; k < 900; k++) {
        for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) if (w.zombies.type[i] === 0) killZombie(w, i, "p0", "pistol");
        step(w, TICK_DT_S);
        most = Math.max(most, alive(w, CHAINED).length);
      }
      return most;
    };
    expect(come()).toBe(0);
    expect(w.waves.queued, "they still wait").toBe(w.waves.typeTarget[CHAINED]);
    killZombie(w, others[0]!, "p0", "pistol");
    expect(come()).toBe(2);
  });

  it("no new pair while the berserk one of the last still runs", () => {
    const w = wave(8, [SCREAMER, CHAINED, -1, -1], 4);
    expect(w.waves.typeTarget[CHAINED]).toBeGreaterThanOrEqual(4);
    let left = -1;
    let most = 0;
    for (let k = 0; k < 1500; k++) {
      for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) if (w.zombies.type[i] !== CHAINED && w.zombies.type[i] !== DOG) killZombie(w, i, "p0", "pistol");
      step(w, TICK_DT_S);
      const now = alive(w, CHAINED);
      if (left < 0 && now.length === 2) {
        killZombie(w, now[0]!, "p0", "pistol");
        left = now[1]!;
      } else if (left >= 0) most = Math.max(most, now.length);
    }
    expect(left).toBeGreaterThanOrEqual(0);
    expect(most).toBe(1);
    killZombie(w, left, "p0", "pistol");
    for (let k = 0; k < 200 && most < 2; k++) {
      step(w, TICK_DT_S);
      most = Math.max(most, alive(w, CHAINED).length);
    }
    expect(most).toBe(2);
  });

  it("a wave with place for an odd number of them: one less, a Walker instead, and the size stays", () => {
    const at = (count: number): World => {
      const b = JSON.parse(JSON.stringify(balance)) as { waves: { cast: { share: Record<string, { count: number[]; arriveCount: number }> } } };
      b.waves.cast.share.chained = { count: [count, count, count, count], arriveCount: count };
      const w = createWorld({ balance: b as never, seed: 5, map: DOWNTOWN_MAP, systems: { zombies: () => {} } });
      addPlayer(w, "p0", 24, 16);
      startBuild(w);
      step(w, TICK_DT_S);
      w.special.count = 0;
      w.twists.byWave.fill(0);
      w.cast.types.set([-1, CHAINED, -1, -1]);
      w.waves.number = 4;
      startWave(w);
      return w;
    };
    const [three, two] = [at(3), at(2)];
    expect(three.waves.typeTarget[CHAINED]).toBe(2);
    expect(Array.from(three.waves.typeTarget)).toEqual(Array.from(two.waves.typeTarget));
    expect(three.waves.typeTarget.reduce((x, y) => x + y, 0)).toBe(three.waves.size);
  });

  it("the cheat's mix with one left in the queue and no pair alive: it comes as a Walker, and the wave ends", () => {
    const w = wave(5, [-1, -1, -1, -1]);
    w.debug.waveMix = ["chained"];
    Object.assign(w.waves, { queued: 1, size: 1, remaining: 1 + w.zombies.aliveCount });
    const came = new Map<number, number>();
    w.events.subscribe((e) => {
      if (e.type === "zombie.killed") came.set(w.zombies.type[e.zombieId]!, (came.get(w.zombies.type[e.zombieId]!) ?? 0) + 1);
    });
    for (let k = 0; k < 2000 && w.run.phase === "wave"; k++) {
      expect(w.waves.queued).toBeGreaterThanOrEqual(0);
      if (k % 40 === 39) for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) killZombie(w, i, "p0", "pistol");
      step(w, TICK_DT_S);
    }
    expect([w.run.phase, came.get(CHAINED), came.get(0)]).toEqual(["build", undefined, 1]);
  });

  it.each(["pool", "alive"] as const)("one free place (%s): the pair waits and nobody comes alone; two and it comes", (kind) => {
    const w = wave(5, [-1, CHAINED, -1, -1]);
    for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) killZombie(w, i, "p0", "pistol");
    for (let k = 0; k < 60; k++) step(w, TICK_DT_S);
    for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) killZombie(w, i, "p0", "pistol");
    // only a pair is still to come
    w.waves.typeTarget.fill(0);
    w.waves.typeSpawned.fill(0);
    w.waves.typeTarget[CHAINED] = w.waves.queued = w.waves.size = 2;
    const others: number[] = [];
    if (kind === "alive") while (w.zombies.aliveCount < maxAliveNow(w) - 1) others.push(spawnZombie(w, "crawler", 5, 5));
    else while (hasFreeSlots(w.zombies, w.tick, 2)) others.push(spawnZombie(w, "crawler", 5, 5));
    w.waves.remaining = 2 + w.zombies.aliveCount;
    if (kind === "pool") w.zombies.freedCount = 0; // (slots of the dead would come free again)
    const most = (ticks: number): number => {
      let m = 0;
      for (let k = 0; k < ticks; k++) {
        step(w, TICK_DT_S);
        m = Math.max(m, alive(w, CHAINED).length);
      }
      return m;
    };
    // the pool holds more than may live at once: make place under that cap, not in the pool
    if (kind === "pool") (w as { balance: unknown }).balance = { ...w.balance, waves: { ...w.balance.waves, maxAlive: 1000 } };
    expect(most(200)).toBe(0);
    expect(w.waves.queued).toBe(2);
    killZombie(w, others[0]!, "p0", "pistol");
    expect(most(200)).toBe(2);
    expect(w.run.phase).toBe("wave");
    for (const i of Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount))) killZombie(w, i, "p0", "pistol");
    for (let k = 0; k < 100 && w.run.phase === "wave"; k++) step(w, TICK_DT_S);
    expect([w.run.phase, w.waves.queued, w.waves.remaining], "the wave ends").toEqual(["build", 0, 0]);
  });
});
