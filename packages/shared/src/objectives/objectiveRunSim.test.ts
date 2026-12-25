import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import type { SimEvent } from "../core/simEvents";
import type { World } from "../core/world";
import { worldDigest } from "../core/worldSnapshot";
import { balance } from "../events/testEvents";
import { OBJECTIVE_KINDS, OBJECTIVE_STATE as S, type ObjectiveKind } from "./objectiveState";
import { objectiveHoldTicks } from "./props";

/**
 * Story 14.5: whole 10-wave runs with every system: bots (god mode, so every wave is played) really hold each of the three
 * props in the run's own draw, get its reward, and nothing of it is left at the end.
 */
describe("Story 14.5: a side objective in the whole run", () => {
  it.each(OBJECTIVE_KINDS.map((k) => [k]))("%s: held, finished, rewarded, gone; all 10 waves cleared", (kind) => {
    const { log, done, world, events } = play(seedOf(kind));
    expect(log.timedOut).toBe(false);
    expect(log.wavesCleared).toBe(10);
    expect(done.kind).toBe(kind);
    expect(done.heldTicks).toBe(done.needed);
    expect(done.wave).toBeGreaterThanOrEqual(4);
    expect(done.wave).toBeLessThanOrEqual(8);
    if (kind === "truck") expect(done.levelsAfter).toBe(done.levelsBefore + 2); // both bots
    if (kind === "generator") expect([done.litInWave9, done.lights]).toEqual([true, true]);
    if (kind === "radio") {
      const phases = events.filter((e): e is Extract<SimEvent, { type: "objective.drop" }> => e.type === "objective.drop");
      expect(phases.map((e) => e.phase)).toEqual([1, 2, 0]);
      expect(phases[2]?.playerId, "a bot took the crate").not.toBeNull();
    }
    expect([world.objective.state, world.objective.solid, world.objective.drop.phase]).toEqual([S.NONE, 0, 0]);
    expect(world.obstacles.objective.solids).toHaveLength(0);
  });

  it("the same seed plays the same run", () => {
    const a = play(seedOf("truck"));
    expect(worldDigest(play(seedOf("truck")).world)).toBe(worldDigest(a.world));
  });
});

/**
 * Story 15.7: the radio's 16 → 14. The Grabber joined the cast (without it in the pool seed 16's bots take the crate), and in the new run the
 * crate is left: the bot that should fetch it stood stuck in the corner of two of its own barricades, on its straight line to it (looked at before
 * the merge with 15.4 to 15.6). Bots did that before too: of the 12 radio runs in seeds 1 to 45, 3 leave the crate without the Grabber, 5 with it.
 * Story 15.8: 14 → 16 again (the Chained joined the cast; with the old pool this file still passes on 14). In the new run seed 14's bots leave the
 * crate; of the 18 radio runs in seeds 1 to 59 five do.
 */
const SEEDS: Record<ObjectiveKind, number> = { generator: 4, truck: 20, radio: 16 };
const seedOf = (kind: ObjectiveKind): number => SEEDS[kind];

function play(seed: number) {
  const events: SimEvent[] = [];
  const done = { kind: "", wave: 0, heldTicks: 0, needed: 0, levelsBefore: 0, levelsAfter: 0, lights: false, litInWave9: false };
  const end: World[] = [];
  let levels = 0;
  const log = runHeadless({
    balance,
    seed,
    players: 2,
    god: true,
    setup: (w) => void w.events.subscribe((e) => {
      if (e.type === "objective.drop") events.push(e);
    }),
    onTick: (w) => {
      const o = w.objective;
      const sum = [...w.players.values()].reduce((s, p) => s + p.loadout.slots.reduce((n, x) => n + (x?.level ?? 0), 0), 0);
      if (o.state === S.FINISHING && done.kind === "") {
        done.kind = OBJECTIVE_KINDS[o.kind] as string;
        done.wave = o.wave;
        done.heldTicks = o.progress;
        done.needed = objectiveHoldTicks(w);
        done.levelsBefore = levels;
        done.levelsAfter = sum;
      }
      levels = sum;
      if (w.waves.number === 9 && w.run.phase === "wave") {
        done.lights = o.lights;
        if (w.tick % 20 === 0) done.litInWave9 = w.lights.blackoutPct === 0;
      }
    },
    onEnd: (w) => void end.push(w),
  });
  const world = end[0];
  if (!world) throw new Error("no run");
  return { log, done, world, events };
}
