import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { loadBalance } from "../config/balance";
import { GRAB } from "../player/grab";
import { ZOMBIE_STATE, zombieTypeIndex } from "./zombieTypes";
import { grabberStats } from "./grabber";

/**
 * Story 15.7: whole runs with Grabbers in every wave. The bots shoot nearly all of them before they are near, and walk
 * out of the arms of the others, so each is put beside a standing bot once, its arms open and with health for a while: they hold bots, bots free each other, and every wave ends.
 */
const balance = loadBalance();
const say = (m: string): void => (globalThis as unknown as { console: { info(m: string): void } }).console.info(m);

describe("Story 15.7: whole runs with Grabbers", () => {
  it.each([[1, 4], [2, 2], [3, 1]])("10 waves, seed %i, %i bots: players are held and freed, no wave hangs", (seed, players) => {
    Object.assign(grabberStats, { warnings: 0, snatches: 0, holds: 0, missed: 0, hits: 0 });
    const type = zombieTypeIndex("grabber");
    const put = new Set<number>();
    let left = 0;
    let killedIn = 0;
    const log = runHeadless({
      balance,
      seed,
      players,
      god: true,
      setup: (w) => {
        w.debug.cast = [{ type: "grabber", wave: 1 }];
        w.events.subscribe((e) => {
          if (e.type === "zombie.killed") for (const p of w.players.values()) if (p.grabPhase === GRAB.HELD && p.grabBy === e.zombieId) killedIn++;
        });
      },
      onTick: (w) => {
        const z = w.zombies;
        for (let i = 0; i < z.aliveCount; i++) {
          const id = z.aliveIds[i] as number;
          const key = id | ((z.generation[id] as number) << 8);
          if (z.type[id] !== type || put.has(key) || z.state[id] !== ZOMBIE_STATE.CHASE) continue;
          const p = [...w.players.values()][put.size % players];
          if (p?.status !== "alive") continue;
          put.add(key);
          z.x[id] = z.prevX[id] = p.x - 0.8;
          z.y[id] = z.prevY[id] = p.y;
          z.hp[id] = 120;
          z.state[id] = ZOMBIE_STATE.WINDUP;
          z.facing[id] = 0;
          z.spitTicks[id] = 1;
        }
        // a build phase's first ticks: until each player has seen it
        if (w.run.phase !== "wave" && w.run.phase !== "build") for (const p of w.players.values()) if (p.grabPhase !== GRAB.NONE) left++;
      },
    });
    const s = { ...grabberStats };
    say(`[grabber run] seed ${seed}, ${players} bots: ${JSON.stringify(s)}, ${killedIn} killed in a hold, ${log.wavesCleared} waves`);
    expect([log.timedOut, log.wavesCleared, left]).toEqual([false, 10, 0]);
    expect(s.holds).toBeGreaterThan(players === 1 ? 2 : 5);
    if (players > 1) expect(killedIn).toBeGreaterThan(1);
  });
});
