import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { setLoadout } from "../combat/loadout";
import { loadBalance } from "../config/balance";
import { firesOutSoon } from "./firefighter";

/** Story 15.5: whole runs with Firefighters in every wave: they come, put fires out and die, and every wave ends. */
const balance = loadBalance();
const say = (m: string): void => (globalThis as unknown as { console: { info(m: string): void } }).console.info(m);

describe("Story 15.5: whole runs with Firefighters", () => {
  // Seeds in which Firefighters do walk past burning cars; not every run has one on their way.
  it.each([1, 3])("10 waves, 4 bots, seed %i: they put car fires out for good, no wave hangs", (seed) => {
    let out = 0;
    let most = 0;
    const log = runHeadless({
      balance,
      seed,
      players: 4,
      god: true,
      setup: (w) => {
        w.debug.cast = [{ type: "firefighter", wave: 1 }];
      },
      onTick: (w) => {
        most = Math.max(most, w.zombies.coldCount);
        if ((out & ~firesOutSoon(w.decay)) !== 0) throw new Error(`tick ${w.tick}: a car fire came back`);
        out = w.decay.firesOut;
      },
    });
    say(`[firefighter run] seed ${seed}: ${JSON.stringify(log.firefighters)}, ${log.wavesCleared} waves`);
    expect([log.timedOut, log.wavesCleared]).toEqual([false, 10]);
    expect(log.firefighters.killed).toBeGreaterThan(20);
    expect(most).toBe(2);
    expect(log.firefighters.fires).toBeGreaterThan(0);
  });

  it("2 bots with Flamethrower and Pistol: they change weapons, and the waves end", () => {
    let swaps = 0;
    const log = runHeadless({
      balance,
      seed: 3,
      players: 2,
      god: true,
      vote: "extract",
      list: [],
      setup: (w) => {
        w.debug.cast = [{ type: "firefighter", wave: 1 }];
        w.events.subscribe((e) => {
          if (e.type === "weapon.swapped" && e.weapon === "pistol") swaps++;
          if (e.type === "wave.started") for (const p of w.players.values()) setLoadout(balance, p.loadout, ["flamethrower", "pistol"]);
        });
      },
    });
    say(`[firefighter run] flamethrowers: ${JSON.stringify(log.firefighters)}, ${swaps} swaps, ${log.wavesCleared} waves`);
    expect([log.timedOut, log.wavesCleared]).toEqual([false, 10]);
    expect(swaps).toBeGreaterThan(5);
    expect(log.firefighters.killed).toBeGreaterThan(20);
  });

  it("the same with a Behemoth in waves 3 and 6, which the cold air can shelter from their jets: both fall, no wave hangs", () => {
    let swaps = 0;
    const bosses: number[] = [];
    const log = runHeadless({
      balance,
      seed: 3,
      players: 2,
      vote: "extract",
      god: true,
      list: [],
      setup: (w) => {
        w.debug.cast = [{ type: "firefighter", wave: 1 }];
        w.debug.bossWaves = [3, 6];
        w.events.subscribe((e) => {
          if (e.type === "weapon.swapped" && e.weapon === "pistol") swaps++;
          if (e.type === "boss.killed") bosses.push(w.waves.number);
          if (e.type === "wave.started") for (const p of w.players.values()) setLoadout(balance, p.loadout, ["flamethrower", "pistol"]);
        });
      },
    });
    say(`[firefighter run] with a boss: ${JSON.stringify(log.firefighters)}, ${swaps} swaps, bosses in ${bosses.join(" and ")}, ${log.wavesCleared} waves`);
    expect([log.timedOut, log.wavesCleared]).toEqual([false, 10]);
    expect(bosses).toEqual([3, 6]);
    expect(swaps).toBeGreaterThan(5);
  });
});
