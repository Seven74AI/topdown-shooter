import { afterAll, describe, expect, it } from "vitest";
import { loadBalance } from "../../config/balance";
import { generateCity } from "./generateCity";
import { pickCity } from "./pickCity";

/**
 * Story 11.2: 1,000 run seeds in four files of 250 (about 70 s each, so CI can spread them over its shards). Each run
 * ends on a fair city (`pickCity` returns only those); the rejects are counted per check.
 */
const PER_FILE = 250;
const PER_TEST = 25;

export function fairCitiesPart(part: 0 | 1 | 2 | 3): void {
  const balance = loadBalance();
  const rejects: Record<string, number> = {};
  let tries = 0;
  let runs = 0;
  const first = part * PER_FILE;
  describe(`Story 11.2: 1,000 run seeds give 1,000 fair cities (part ${part + 1} of 4)`, () => {
    for (let from = first; from < first + PER_FILE; from += PER_TEST) {
      it(`run seeds ${from}–${from + PER_TEST - 1}`, () => {
        for (let seed = from; seed < from + PER_TEST; seed++) {
          const c = pickCity(seed * 7919, balance, (why) => {
            for (const k of why === "plan" ? ["plan"] : why) rejects[k] = (rejects[k] ?? 0) + 1;
          });
          expect(generateCity(c.citySeed)?.version).toBe(c.map.version); // what a phone builds from the sent seed
          tries += c.tries;
          runs++;
        }
      });
    }
    it("every run found one", () => expect(runs).toBe(PER_FILE));
    afterAll(() => (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[city checks] ${runs} runs, ${tries} cities tried; rejects ${JSON.stringify(rejects)}`));
  });
}
