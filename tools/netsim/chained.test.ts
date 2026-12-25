import { describe, expect, it } from "vitest";
import { simulateChained, type ChainedOptions } from "./chainedSim";

/**
 * Story 15.8: the line on a slow phone. What the player sees decides: on the server's own tick (`noView`) nearly every knock
 * hits somebody whose screen shows the line elsewhere. The player runs about at random, turning at random moments.
 */
const LINES: Record<string, Omit<ChainedOptions, "seed" | "seconds">> = {
  "?lag=150&loss=1": { oneWayMs: 75, jitterHalfMs: 10, loss: { pct: 1, stallMs: 200 } },
  "150 ms each way, 1 % lost": { oneWayMs: 150, jitterHalfMs: 10, loss: { pct: 1, stallMs: 300 } },
  "150 ms each way, jitter 40 ms, 2 % lost": { oneWayMs: 150, jitterHalfMs: 40, loss: { pct: 2, stallMs: 300 } },
};
const S = 60;

describe("Story 15.8: the line sweeps what the player saw it sweep", () => {
  for (const [name, line] of Object.entries(LINES))
    for (const seed of [1, 2]) {
      it(`${name} (seed ${seed}): nobody clear of the drawn line is hit, nobody it went through is missed, never twice in 1.5 s, always its way`, () => {
        const r = simulateChained({ seed, seconds: S, ...line });
        console.info(`[netsim] Chained ${name} seed ${seed}: ${JSON.stringify(r)}`);
        expect(r.knocks).toBeGreaterThanOrEqual(5);
        expect([r.unfair, r.missed, r.early, r.wrongWay, r.snaps]).toEqual([0, 0, 0, 0, 0]);
        expect(r.roomMax).toBeLessThan(0.05);
        expect(r.endGapMm).toBeLessThan(1);
      });
    }

  it("the control: decided on the server's own tick, most knocks hit somebody who was clear of it", () => {
    const r = simulateChained({ seed: 1, seconds: S, ...LINES["150 ms each way, 1 % lost"]!, noView: true });
    expect(r.knocks).toBeGreaterThanOrEqual(5);
    expect(r.unfair).toBeGreaterThan(r.knocks / 2);
  });

  it("its knock corrects the player's own position less than a Brute's would there", () => {
    for (const line of Object.values(LINES)) {
      const [own, brute] = [false, true].map((b) => simulateChained({ seed: 1, seconds: S, ...line, brute: b })) as [ReturnType<typeof simulateChained>, ReturnType<typeof simulateChained>];
      console.info(`[netsim] largest correction after a knock: the line ${own.knockMaxM.toFixed(2)} m, a Brute's ${brute.knockMaxM.toFixed(2)} m`);
      expect(brute.knocks).toBeGreaterThanOrEqual(5);
      expect(own.knockMaxM).toBeLessThan(brute.knockMaxM);
    }
  });
});
