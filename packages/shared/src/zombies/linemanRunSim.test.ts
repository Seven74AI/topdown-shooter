import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";
import { ticksFor } from "../core/time";

/** Story 15.6: whole runs with Linemen in every wave and the bots' own turrets: they switch machines off, die, and every machine is back 2 s after a wave at the latest (choice 24 B). */
const balance = loadBalance();
const say = (m: string): void => (globalThis as unknown as { console: { info(m: string): void } }).console.info(m);

describe("Story 15.6: whole runs with Linemen", () => {
  it.each([[1, 4], [3, 4]])("10 waves, seed %i, %i bots: machines go off and come back, no wave hangs", (seed, players) => {
    let most = 0;
    let outside = 0;
    let longest = 0;
    const log = runHeadless({
      balance,
      seed,
      players,
      god: true,
      setup: (w) => {
        w.debug.cast = [{ type: "lineman", wave: 1 }];
      },
      onTick: (w) => {
        most = Math.max(most, w.zombies.drainCount);
        outside = w.run.phase !== "wave" && w.buildings.list.some((b) => b.off) ? outside + 1 : 0;
        longest = Math.max(longest, outside);
      },
    });
    say(`[lineman run] seed ${seed}, ${players} bots: ${JSON.stringify(log.linemen)}, ${log.wavesCleared} waves`);
    expect([log.timedOut, log.wavesCleared]).toEqual([false, 10]);
    expect(longest).toBeLessThanOrEqual(ticksFor(balance.zombies.types.lineman!.drain!.offS));
    expect(log.linemen.killed).toBeGreaterThan(10);
    expect(most).toBe(2);
    expect(log.linemen.off).toBeGreaterThan(3);
    // one that is destroyed while it is off never comes back
    expect(log.linemen.on).toBeGreaterThan(0);
    expect(log.linemen.on).toBeLessThanOrEqual(log.linemen.off);
  });
});
