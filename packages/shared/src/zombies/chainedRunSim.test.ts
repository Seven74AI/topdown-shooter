import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";
import { segmentHitsBuildings } from "../buildings/collision";
import { spotBlocked } from "../player/freeSpot";
import { PAIR_KIND, chainedStats, linkPair, pairKind, pairLinked } from "./chained";
import { zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.8: whole runs with the Chained in every wave. The bots shoot nearly all of them before they are near, so each pair is put on
 * both sides of a bot once, with health for a while: the line sweeps bots, pairs die together and one by one, never two pairs at once, and every wave ends.
 */
const balance = loadBalance();
const say = (m: string): void => (globalThis as unknown as { console: { info(m: string): void } }).console.info(m);

describe("Story 15.8: whole runs with the Chained", () => {
  it.each([[1, 4], [2, 2], [3, 1]])("to wave 8 at least, seed %i, %i bots: bots are swept, some run berserk, no wave hangs", (seed, players) => {
    Object.assign(chainedStats, { pairs: 0, sweeps: 0, berserks: 0, together: 0, files: 0, swaps: 0, longestCutTicks: 0 });
    const types = [zombieTypeIndex("chained"), zombieTypeIndex("chained_dog")];
    let leashes = 0;
    let last = 0;
    let most = 0;
    let outside = 0;
    const log = runHeadless({
      balance, seed, players, // (no god mode: the line ignores it)
      setup: (w) => void (w.debug.cast = [{ type: "chained", wave: 1 }]),
      onTick: (w) => {
        const z = w.zombies;
        for (const p of w.players.values()) if (p.status === "alive") p.hp = p.maxHp;
        let n = 0;
        for (let i = 0; i < z.aliveCount; i++) if (types.includes(z.type[z.aliveIds[i] as number] as number)) n++;
        most = Math.max(most, n);
        if (w.run.phase !== "wave" && pairLinked(w)) outside++;
        const c = w.chained;
        if (!pairLinked(w) || c.serial === last) return;
        const p = [...w.players.values()][c.serial % players];
        if (p?.status !== "alive") return;
        // only where the two could have come: free ground, nothing between
        const free = (s: number): boolean => !spotBlocked(w, p.x - 0.7, p.y + s * 1.85, 0.35, null) && !segmentHitsBuildings(w, p.x, p.y, p.x - 0.7, p.y + s * 1.85, 0);
        if (!free(-1) || !free(1)) return;
        for (const [id, s] of [[c.a, -1], [c.b, 1]] as const) {
          z.x[id] = z.prevX[id] = p.x - 0.7;
          z.y[id] = z.prevY[id] = p.y + s * 1.85;
          z.hp[id] = 150;
        }
        linkPair(w, c.a, c.b); // as if they had come there
        last = w.chained.serial;
        if (pairKind(w) === PAIR_KIND.LEASH) leashes++;
      },
    });
    say(`[chained run] seed ${seed}, ${players} bots: ${JSON.stringify(chainedStats)}, ${log.wavesCleared} waves`);
    expect([log.timedOut, outside, most]).toEqual([false, 0, 2]);
    expect(log.wavesCleared).toBeGreaterThanOrEqual(8); // (a bot alone may die to several at once)
    expect(chainedStats.sweeps).toBeGreaterThan(0);
    expect(chainedStats.berserks).toBeGreaterThan(2);
    expect(chainedStats.pairs).toBeGreaterThan(10);
    expect(leashes).toBeGreaterThan(0);
  });
});
