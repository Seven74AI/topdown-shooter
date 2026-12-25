import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";

/** Story 15.6: whole runs with Linemen in every wave and the bots' own turrets: they switch machines off, die, and every wave ends with all of them on. */
const balance = loadBalance();
const say = (m: string): void => (globalThis as unknown as { console: { info(m: string): void } }).console.info(m);

describe("Story 15.6: whole runs with Linemen", () => {
  it.each([[1, 4], [3, 4]])("10 waves, seed %i, %i bots: machines go off and come back, no wave hangs", (seed, players) => {
    let most = 0;
    let offInBuild = 0;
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
        if (w.run.phase !== "wave") for (const b of w.buildings.list) if (b.off) offInBuild++;
      },
    });
    say(`[lineman run] seed ${seed}, ${players} bots: ${JSON.stringify(log.linemen)}, ${log.wavesCleared} waves`);
    expect([log.timedOut, log.wavesCleared, offInBuild]).toEqual([false, 10, 0]);
    expect(log.linemen.killed).toBeGreaterThan(10);
    expect(most).toBe(2);
    expect(log.linemen.off).toBeGreaterThan(3);
    // one that is destroyed while it is off never comes back
    expect(log.linemen.on).toBeGreaterThan(0);
    expect(log.linemen.on).toBeLessThanOrEqual(log.linemen.off);
  });
});
