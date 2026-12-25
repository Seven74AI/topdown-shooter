import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";
import type { World } from "../core/world";
import { bagTotal, looterStats } from "./looter";
import { isFleeingState, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.3: whole runs of ten waves with four bots, a Looter in every wave from wave 1 on: it steals, some get away with
 * their bag and others lose it, every wave ends, and on every tick no dollar appears or is lost: what each player earned is their
 * `money.earned`, and what a bag gained or lost is what the three `looter.*` events say.
 */
const balance = loadBalance();
const LOOTER = zombieTypeIndex("looter");

const bags = (w: World): number => {
  let n = 0;
  for (let i = 0; i < w.zombies.aliveCount; i++) n += bagTotal(w, w.zombies.aliveIds[i] as number);
  return n;
};

describe("Story 15.3: whole runs with Looters", () => {
  it.each([[2, false], [5, true]] as const)("10 waves, 4 bots, seed %i: exact money, no wave hangs (tough: %s)", (seed, tough) => {
    const before = { ...looterStats };
    const waves = new Set<number>();
    const seen = { earned: 0, bag: 0, stole: 0, back: 0, lost: 0, earnedBack: 0, ran: 0, ticks: 0, last: 0 };
    const withMoney = { away: 0, dead: 0 };
    const log = runHeadless({
      balance,
      seed,
      players: 4,
      setup: (w) => {
        w.debug.cast = [{ type: "looter", wave: 1 }];
        w.events.subscribe((e) => {
          if (e.type === "money.earned") {
            seen.earned += e.amount;
            if (e.reason === "returned") seen.earnedBack += e.amount;
          } else if (e.type === "looter.stole") {
            seen.bag += e.amount;
            seen.stole += e.amount;
          } else if (e.type === "looter.returned") {
            seen.bag -= e.amount;
            seen.back += e.amount;
            withMoney.dead++;
          } else if (e.type === "looter.escaped") {
            seen.bag -= e.amount;
            seen.lost += e.amount;
            if (e.amount > 0) withMoney.away++;
          }
        });
      },
      onTick: (w) => {
        seen.ticks++;
        seen.last = w.waves.number;
        let sum = 0;
        for (const p of w.players.values()) sum += p.earned;
        if (sum !== seen.earned) throw new Error(`tick ${w.tick}: players earned $${sum}, the events say $${seen.earned}`);
        if (bags(w) !== seen.bag) throw new Error(`tick ${w.tick}: $${bags(w)} in the bag, the events say $${seen.bag}`);
        for (let i = 0; i < w.zombies.aliveCount; i++) {
          const id = w.zombies.aliveIds[i] as number;
          if (w.zombies.type[id] !== LOOTER) continue;
          waves.add(w.waves.number);
          if (tough && w.waves.number % 3 !== 0) w.zombies.hp[id] = 1000;
          if (isFleeingState(w.zombies.state[id] as number)) seen.ran++;
        }
      },
    });
    (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[looter run] seed ${seed}: ${JSON.stringify(log.looters)}, $${seen.earned} earned`);
    expect(log.timedOut).toBe(false);
    expect(seen.last).toBeGreaterThanOrEqual(10);
    expect(seen.ticks).toBeGreaterThan(5000);
    expect([...waves].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // Bots shoot it (20 HP) before it runs; `tough` ones live through two waves of three, so that some do run and get away.
    if (tough) expect([seen.ran > 100, seen.lost > 50, log.looters.escaped >= 4]).toEqual([true, true, true]);
    // In that one run a Looter steals, gets away with money, and dies with money.
    if (tough) expect([log.looters.stolen, withMoney.away, withMoney.dead].map((n) => n > 0), JSON.stringify(withMoney)).toEqual([true, true, true]);
    expect(seen.back).toBeGreaterThan(20);
    expect(seen.stole).toBeGreaterThan(50);
    expect(seen.stole).toBe(seen.back + seen.lost);
    expect(seen.earnedBack).toBe(seen.back); // nobody left: every returned dollar reached its owner
    expect(log.looters).toMatchObject({ stolen: seen.stole, returned: seen.back, lost: seen.lost });
    expect(log.looters.killed + log.looters.escaped).toBe(9);
    expect([looterStats.stolen - before.stolen, looterStats.returned - before.returned, looterStats.lost - before.lost]).toEqual([seen.stole, seen.back, seen.lost]);
  });
});
