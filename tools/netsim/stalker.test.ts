/**
 * Story 15.4, the slow line: a player with their back to a running Stalker turns to it. Whoever turned before the arms opened on their
 * own screen is never hit at `?lag=150&loss=1` (the approved 0.25 s windup let 19 of 200 be hit; 0.55 s none), and no frozen picture slides.
 */
import { describe, expect, it } from "vitest";
import { bundledBalanceFiles, createRng, loadBalance, withOverrides, type Balance } from "@topdown/shared";
import { runAtBack, type LineResult } from "./stalkerRun";

const SLOW = { oneWayMs: 75, loss: { pct: 1, stallMs: 200 } };

/** `n` tries that turned in time, at a random moment (or on the last 20 Hz step) before the arms open. */
function tries(n: number, firstSeed: number, last: boolean, balance?: Balance): LineResult[] {
  const rng = createRng(firstSeed);
  const out: LineResult[] = [];
  for (let k = 0; out.length < n && k < n * 3; k++) {
    const line = { ...SLOW, seed: firstSeed + k, ...(balance ? { balance } : {}) };
    const never = runAtBack({ ...line, turnAtMs: Infinity });
    expect(never.hits, "never turned: hit").toBeGreaterThan(0);
    const r = runAtBack({ ...line, turnAtMs: last ? never.armsAtMs - 50 : rng.range(100, never.armsAtMs) });
    if (r.inTime) out.push(r);
  }
  return out;
}
const hit = (rs: LineResult[]): number => rs.filter((r) => r.hits > 0).length;

describe("Story 15.4: a Stalker on a slow line (?lag=150&loss=1)", () => {
  it.each([1000, 2000, 3000, 4000])("50 players who turned in time at a random moment (seeds from %i): none is hit, it stops on every screen, no slide", (seed) => {
    const rs = tries(50, seed, false);
    const ms = rs.map((r) => r.stopMs).sort((a, b) => a - b);
    console.info(`[netsim] Stalker, turned in time: ${hit(rs)} of ${rs.length} hit; stands still on the screen after ${ms[25]?.toFixed(0)} ms (median), ${ms[49]?.toFixed(0)} ms (longest)`);
    expect([rs.length, hit(rs)]).toEqual([50, 0]);
    expect(Math.min(...ms)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rs.map((r) => r.slideM))).toBe(0);
    expect(Math.max(...rs.map((r) => r.offM))).toBeLessThan(0.02); // the wire's step
  });

  it.each([5000, 5500])("50 who turned on the last step before the arms open (seeds from %i): none is hit", (seed) => {
    const rs = tries(50, seed, true);
    expect([rs.length, hit(rs)]).toEqual([50, 0]);
  });

  it("50 who never turn and run straight away as the arms open on their screen: every one is hit", () => {
    const rs = Array.from({ length: 50 }, (_, k) => runAtBack({ ...SLOW, seed: 6000 + k, turnAtMs: Infinity, runsAway: true }));
    expect(rs.filter((r) => r.armsAtMs >= 0).length).toBe(50);
    expect(hit(rs)).toBe(50);
  });

  it("control: with the 0.25 s windup of the first plan the same players are hit", () => {
    const b = loadBalance(withOverrides(bundledBalanceFiles(), [["zombies", "types.stalker.windupS", 0.25]]));
    expect(hit(tries(30, 5000, true, b))).toBeGreaterThan(5);
  });

  it("a server that leaves out one frame in three: still no frozen picture slides", () => {
    let frozen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = runAtBack({ ...SLOW, seed, turnAtMs: 300 + 40 * seed, skipFramesPct: 33 });
      frozen += r.frozenFrames;
      expect([seed, r.slideM]).toEqual([seed, 0]);
    }
    expect(frozen).toBeGreaterThan(500);
  });
});
