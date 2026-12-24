import { describe, expect, it } from "vitest";
import type { World } from "../core/world";
import { worldDigest } from "../core/worldSnapshot";
import { balance, tickN } from "../events/testEvents";
import { DOWNTOWN_MAP } from "../map/downtown";
import { endWave, startWave } from "../run/runStateMachine";
import { captureRunSave, type RunSave } from "../save/runSave";
import { migrateRunSave } from "../save/migrations";
import { restoreRunSave } from "../save/restore";
import type { SeatMeta } from "../save/runSave";
import { DROP_PHASE, OBJECTIVE_STATE as S, type ObjectiveKind } from "./objectiveState";
import { away, finish, intoRing, objectiveWorld, ticks } from "./testObjectives";

/** Story 14.5: the run is saved in the break after the wave, whatever the objective is doing, and goes on exactly. */
const seats: SeatMeta[] = [{ seatKey: "acct:1", accountId: "1", name: "A", slot: 0, playerId: "p0", kills: 0 }];
const meta = { runId: "x", district: "downtown" };

const HOLD: Record<string, { kind: ObjectiveKind; wave: number; play: (w: World) => void; state: number }> = {
  "still to come": { kind: "truck", wave: 6, state: S.NONE, play: () => {} },
  "being held in the break": { kind: "truck", wave: 4, state: S.HELD, play: (w) => void (tickN(w, 20), intoRing(w), tickN(w, 200)) },
  "leaving": { kind: "radio", wave: 4, state: S.LEAVING, play: (w) => tickN(w, 40) },
  "a finished Generator": { kind: "generator", wave: 5, state: S.DONE, play: finish },
  "a finished Radio, its crate to come": { kind: "radio", wave: 4, state: S.DONE, play: (w) => void (finish(w), away(w)) },
};

describe("Story 14.5: save and resume", () => {
  it.each(Object.entries(HOLD))("%s: the resumed run is the same World and plays on the same", (name, c) => {
    const { world: w } = objectiveWorld(c.kind, { wave: 4, look: c.kind === "truck" ? 1 : 0, prepare: (x) => void (x.objective.wave = c.wave === 6 ? 6 : 4), seed: 21 });
    c.play(w);
    const held = c.state === S.HELD;
    endWave(w);
    tickN(w, 1);
    if (held) intoRing(w);
    expect(w.run.phase).toBe("build");
    expect(w.objective.state, name).toBe(c.state);
    if (held) expect(w.objective.solid).toBe(3);
    const save = JSON.parse(JSON.stringify(captureRunSave(w, seats, meta))) as RunSave;
    const m = migrateRunSave(save);
    if (!m.ok) throw new Error(m.reason);
    const r = restoreRunSave(m.save, { balance, map: DOWNTOWN_MAP });
    expect(r.digestChecked).toBe(true);
    const b = r.world;
    expect(b.objective).toEqual(w.objective);
    expect(b.obstacles.solids).toEqual(w.obstacles.solids);
    expect(Array.from(b.pathing.nav.wallAt)).toEqual(Array.from(w.pathing.nav.wallAt));
    // …and it goes on the same way through the next wave
    b.debug.objective = w.debug.objective;
    for (const x of [w, b]) {
      tickN(x, 100);
      startWave(x);
      x.waves.paused = true;
      tickN(x, ticks(balance.events.supplyDrop.flareS) + 1);
    }
    expect(b.objective).toEqual(w.objective);
    if (c.kind === "radio" && c.state === S.DONE) expect(b.objective.drop.phase).toBe(DROP_PHASE.LANDED);
    if (c.kind === "generator") expect(b.objective.lights).toBe(true);
    expect(worldDigest(b)).not.toBe(0);
  });

  it("a save from before 14.5 resumes without an objective", () => {
    const { world: w } = objectiveWorld("truck");
    endWave(w);
    tickN(w, 1);
    const save = JSON.parse(JSON.stringify(captureRunSave(w, seats, meta)));
    const old = Object.fromEntries(Object.entries(save.world as object).filter(([k]) => k !== "objective"));
    const m = migrateRunSave({ ...save, schemaVersion: 4, balanceVersion: "before", world: old });
    if (!m.ok) throw new Error(m.reason);
    const o = restoreRunSave(m.save, { balance, map: DOWNTOWN_MAP }).world.objective;
    expect([o.drawn, o.kind, o.wave, o.state]).toEqual([true, -1, 0, S.NONE]);
  });
});
