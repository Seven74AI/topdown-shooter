/** Story 14.5: the rules' state (whole ticks) as the view takes it: smooth, never back, the right moment after a late join. */
import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, OBJECTIVE_KINDS, OBJECTIVE_STATE as S, createWorld, loadBalance } from "@topdown/shared";
import { OBJECTIVE_LOOKS, OBJECTIVE_NUM as N } from "./objectivePlan";
import { ObjectiveReader } from "./objectiveShown";

const world = (kind = 0, look = 0) => {
  const w = createWorld({ balance: loadBalance(), seed: 5, map: DOWNTOWN_MAP });
  Object.assign(w.objective, { kind, look, wave: 4, x: 20, y: 14, state: S.WAITING, stateTick: 100 });
  w.tick = 100;
  return w;
};

describe("Story 14.5: world.objective for the view", () => {
  it("the balance's times and looks are the approved plan's", () => {
    const b = loadBalance().objectives;
    expect([b.appearS, b.finishS, b.leaveSolidS, b.leaveS, b.ringM]).toEqual([N.appearS, N.finishS, N.fadeFromS, N.fadeToS, 4]);
    for (const k of OBJECTIVE_KINDS) expect(b[k].looks.map((l) => l.id)).toEqual(OBJECTIVE_LOOKS[k]);
  });

  it("nothing stands: null; every look of every kind has a drawing, a newer one shows nothing", () => {
    const r = new ObjectiveReader();
    const w = world();
    for (const [k, kind] of OBJECTIVE_KINDS.entries()) for (const [l, look] of loadBalance().objectives[kind].looks.entries()) {
      Object.assign(w.objective, { kind: k, look: l });
      expect(r.read(w, 100)?.code).toBe(look.id);
    }
    w.objective.state = S.NONE;
    expect(r.read(w, 100)).toBeNull();
    Object.assign(w.objective, { kind: 9, state: S.WAITING });
    expect(r.read(w, 100)).toBeNull();
  });

  it("while held progress runs smoothly between ticks, never back, and is full only when the rules say so", () => {
    const r = new ObjectiveReader();
    const w = world();
    const o = w.objective;
    o.state = S.HELD;
    let last = -1;
    let moved = 0;
    for (let t = 0; t < 398; t += 0.25) {
      // news every third tick, a little late
      o.progress = Math.floor(t / 3) * 3;
      const p = r.read(w, 200 + t)?.progress ?? -1;
      expect(p).toBeGreaterThanOrEqual(last);
      if (p > last) moved++;
      last = p;
    }
    expect(moved).toBeGreaterThan(1500);
    expect(last).toBeLessThan(1);
    // a silent server: it waits, it doesn't finish
    for (let t = 398; t < 900; t++) expect(r.read(w, 200 + t)?.progress).toBeLessThan(1);
    Object.assign(o, { state: S.PAUSED, progress: 396 });
    expect(r.read(w, 1200)?.progress).toBeGreaterThanOrEqual(last);
    Object.assign(o, { state: S.FINISHING, progress: 400, stateTick: 1210 });
    expect(r.read(w, 1212)).toMatchObject({ progress: 1, doneS: 0.1, held: false });
  });

  it("each state's clock comes from the server tick, on a first look too (late join), and without a clock from the World's tick", () => {
    const w = world();
    const o = w.objective;
    const at = (state: number, tick: number, progress = 0) => {
      Object.assign(o, { state, stateTick: 100, progress });
      return new ObjectiveReader().read(w, tick);
    };
    expect(at(S.WAITING, 110)).toMatchObject({ ageS: 0.5, doneS: -1, leaveS: -1, holdS: 20 });
    expect(at(S.WAITING, 98)?.ageS).toBe(0);
    expect(at(S.PAUSED, 110, 200)).toMatchObject({ progress: 0.5, held: false });
    expect(at(S.DONE, 110, 400)?.doneS).toBeCloseTo(1.7, 6);
    expect(at(S.LEAVING, 110, 80)).toMatchObject({ leaveS: 0.5, doneS: -1, progress: 0.2 });
    expect(at(S.LEAVING, 110, 400)?.doneS).toBeGreaterThan(100);
    w.tick = 120;
    expect(at(S.WAITING, Number.NaN)?.ageS).toBe(1);
  });
});
