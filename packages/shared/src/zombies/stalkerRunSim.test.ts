import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";
import { stalkerStats } from "./stalker";
import { isFrozenState, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.4: whole runs of ten waves with four bots, a Stalker in every wave from wave 1 on (two from wave 2): never two alive, it runs,
 * freezes, hits and dies, and every wave ends.
 */
const balance = loadBalance();
const STALKER = zombieTypeIndex("stalker");

describe("Story 15.4: whole runs with Stalkers", () => {
  it.each([2, 5])("10 waves, 4 bots, seed %i", (seed) => {
    const freezes = stalkerStats.freezes;
    const type = new Map<number, number>();
    const perWave = new Map<number, Set<number>>();
    const seen = { killed: 0, hits: 0, frozen: 0, ran: 0, last: 0, alive: 0 };
    const log = runHeadless({
      balance,
      seed,
      players: 4,
      setup: (w) => {
        w.debug.cast = [{ type: "stalker", wave: 1 }];
        w.events.subscribe((e) => {
          if (e.type === "zombie.killed" && type.get(e.zombieId) === STALKER) seen.killed++;
          if (e.type === "player.damaged" && e.tag === "zombie" && type.get(e.sourceZombieId) === STALKER) seen.hits++;
        });
      },
      onTick: (w) => {
        w.players.forEach((p) => void (p.hp = p.maxHp)); // the bots live through ten waves: this is about the Stalker
        type.clear();
        const z = w.zombies;
        let alive = 0;
        for (let i = 0; i < z.aliveCount; i++) {
          const id = z.aliveIds[i] as number;
          type.set(id, z.type[id] as number);
          if (z.type[id] !== STALKER) continue;
          alive++;
          let s = perWave.get(w.waves.number);
          if (!s) perWave.set(w.waves.number, (s = new Set()));
          s.add(id | ((z.generation[id] as number) << 8));
          if (isFrozenState(z.state[id] as number)) seen.frozen++;
          else seen.ran++;
        }
        seen.alive = Math.max(seen.alive, alive);
        seen.last = w.waves.number;
      },
    });
    (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[stalker run] seed ${seed}: ${JSON.stringify(seen)}, ${stalkerStats.freezes - freezes} freezes, ${stalkerStats.stopped} blows stopped`);
    expect([log.timedOut, seen.last]).toEqual([false, 10]);
    expect([...perWave].map(([n, s]) => [n, s.size])).toEqual([[1, 1], ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, 2])]);
    expect(seen.alive).toBe(1);
    expect(seen.killed).toBe(17);
    expect(seen.frozen).toBeGreaterThan(100);
    expect(seen.ran).toBeGreaterThan(100);
    expect(stalkerStats.freezes - freezes).toBeGreaterThanOrEqual(15);
  });
});
