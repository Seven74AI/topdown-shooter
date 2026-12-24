import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";
import { sleeperStats } from "./sleeper";
import { ZOMBIE_STATE, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.2: a whole run of ten waves with four bots, the Sleepers from wave 3 on: they lie down, get up, bite and die, and
 * every wave ends. Bots hold one place and shoot what comes, so on their own nearly all Sleepers get up as the wave's last
 * ones and none gets to bite (9 seeds). One of the four therefore walks the streets: it stands by a Sleeper until it is bitten.
 */
const balance = loadBalance();
const SLEEPER = zombieTypeIndex("sleeper");

describe("Story 15.2: a whole run with Sleepers", () => {
  it("10 waves, 4 bots: 6 a wave lie down; one gets up under whoever comes near, the rest at the end; they bite and are killed; no wave hangs", () => {
    for (const k of Object.keys(sleeperStats) as (keyof typeof sleeperStats)[]) sleeperStats[k] = 0;
    const type = new Map<number, number>();
    const waves = new Set<number>();
    let killed = 0;
    let bites = 0;
    let last = 0;
    let visit = -1;
    let bittenIn = 0;
    const log = runHeadless({
      balance,
      seed: 4,
      players: 4,
      setup: (w) => {
        w.debug.cast = [{ type: "sleeper", wave: 3 }];
        w.events.subscribe((e) => {
          if (e.type === "zombie.killed" && type.get(e.zombieId) === SLEEPER) killed++;
          if (e.type === "player.damaged" && e.tag === "zombie" && type.get(e.sourceZombieId) === SLEEPER) {
            bites++;
            bittenIn = last;
          }
        });
      },
      onTick: (w) => {
        type.clear();
        const z = w.zombies;
        for (let i = 0; i < z.aliveCount; i++) {
          const id = z.aliveIds[i] as number;
          type.set(id, z.type[id] as number);
          if (z.type[id] !== SLEEPER) continue;
          waves.add(w.waves.number);
          if (visit < 0 && bittenIn !== w.waves.number && z.state[id] === ZOMBIE_STATE.LYING) visit = id;
        }
        last = w.waves.number;
        w.players.forEach((p) => void (p.hp = 1e9));
        if (visit < 0) return;
        if (bittenIn === last || type.get(visit) !== SLEEPER) {
          visit = -1;
          return;
        }
        const p = w.players.get([...w.players.keys()][3] as string);
        if (!p) return;
        p.x = (z.x[visit] as number) + 0.6;
        p.y = z.y[visit] as number;
      },
    });
    expect(last).toBeGreaterThanOrEqual(10);
    expect(log.timedOut).toBe(false);
    expect(log.wavesCleared).toBeGreaterThanOrEqual(9);
    expect([...waves].sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(sleeperStats.laid).toBeGreaterThan(30);
    expect(sleeperStats.laid).toBeLessThanOrEqual(7 * 6);
    expect(sleeperStats.woken).toBeGreaterThan(20);
    expect(killed).toBeGreaterThan(20);
    expect(bites).toBeGreaterThan(0);
    expect(sleeperStats.woken - sleeperStats.wokenLast).toBeGreaterThan(3);
  });
});
