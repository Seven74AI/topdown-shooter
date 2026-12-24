/**
 * Story 14.5: the game's side objectives follow the approved plan, moment by moment: every action is compared with the designer's
 * page functions themselves (`docs/art/14-5/src/plan.ts › planAt, partsAt`), with the clocks run as the view runs them.
 */
import { describe, expect, it } from "vitest";
import { ACTIONS, CODES, FINISH_AT, HELD_U as PLAN_HELD, LOOKS, NUM, PAUSE, PIN_Y as PLAN_PIN_Y, PROPS, lenOf, partsAt as planParts, planAt, type ActionId, type PropId } from "../../../../docs/art/14-5/src/plan";
import { HELD_U, OBJECTIVE_CODES, OBJECTIVE_LOOKS, OBJECTIVE_NUM, ObjectiveClock, PIN_Y, newObjectiveLook, newParts, objectiveLook, partsAt, type ObjectiveLook, type ObjectiveSeen } from "./objectivePlan";

const DT = 0.005;
type Seen = { -readonly [K in keyof ObjectiveSeen]: ObjectiveSeen[K] };
/** What the rules say at `t` of an action (`t` < 0: what came before it). */
function seenAt(p: PropId, a: ActionId, t: number, s: Seen): void {
  const H = NUM.holdS[p];
  Object.assign(s, { ageS: 30 + t, progress: 0, held: false, doneS: -1, leaveS: -1 });
  if (a === "wait") s.ageS = t;
  else if (a === "hold") {
    s.held = t > 0;
    s.progress = Math.max(0, Math.min(1, t / H));
  } else if (a === "pause") {
    s.held = t < PAUSE.outS || t >= PAUSE.backS;
    s.progress = PAUSE.u0 + (t - (t > PAUSE.outS ? Math.min(t, PAUSE.backS) - PAUSE.outS : 0)) / H;
  } else if (a === "finish") {
    s.held = t < FINISH_AT;
    s.progress = Math.min(1, 1 + (t - FINISH_AT) / H);
    s.doneS = t < FINISH_AT ? -1 : t - FINISH_AT;
  } else if (a === "done") {
    s.progress = 1;
    s.doneS = 5 + t;
  } else s.leaveS = t;
}
const FIELDS = ["u", "v", "beacon", "work", "white", "alpha", "ringA", "ringOn", "flash", "next", "pinA", "arc", "pinWhite", "pulse", "gift"] as const;

describe("Story 14.5: the approved plan, moment by moment", () => {
  it("the plan's numbers, looks and marker places are the plan's", () => {
    for (const [k, v] of Object.entries(NUM)) if (k in OBJECTIVE_NUM) expect((OBJECTIVE_NUM as Record<string, unknown>)[k], k).toBe(v);
    expect(OBJECTIVE_CODES).toEqual(CODES);
    expect(HELD_U).toEqual(PLAN_HELD);
    expect(PIN_Y).toEqual(PLAN_PIN_Y);
    for (const p of PROPS) expect(OBJECTIVE_LOOKS[p]).toEqual(LOOKS[p].map((l) => l.code));
  });

  it("progress does to every part what the plan says", () => {
    const out = newParts();
    let n = 0;
    for (const v of [0, 0.05, 0.2, 0.41, 0.6, 0.83, 1]) for (let i = 0; i <= 1000; i++) {
      const u = i / 1000;
      const want = planParts("GN-E", u, v) as unknown as Record<string, number | readonly number[]>;
      partsAt(out, u, v);
      for (const [k, w] of Object.entries(want)) {
        if (k === "signal") continue; // the set's bar is the dish's turn
        const got = (out as unknown as Record<string, number | Float64Array>)[k];
        const a = typeof w === "number" ? [w] : [...w];
        const b = typeof got === "number" ? [got] : [...(got as Float64Array)];
        expect(b.length).toBe(a.length);
        for (let j = 0; j < a.length; j++) if (Math.abs((a[j] as number) - (b[j] as number)) > 1e-9) throw new Error(`${k}[${j}] at u ${u}, v ${v}: ${b[j]} instead of ${a[j]}`);
        n++;
      }
      expect(want.signal).toBe(want.dish);
    }
    expect(n).toBeGreaterThan(50_000);
  });

  for (const p of PROPS) for (const { id } of ACTIONS) it(`${p}: ${id}`, () => {
    const clock = new ObjectiveClock();
    clock.reset(p === "truck");
    const s: Seen = { ageS: 0, progress: 0, held: false, doneS: -1, leaveS: -1 };
    const o: ObjectiveLook = newObjectiveLook();
    // what came before: the paused job was held first and left once; the finishing one was held all along
    if (id === "pause" || id === "finish") {
      for (const held of [true, false, true]) for (let i = 0; i < 100; i++) clock.update({ ageS: 10, progress: 0.3, held, doneS: -1, leaveS: -1 }, DT);
    }
    // the plan shows the finished prop, not how it got there
    if (id === "done") clock.update({ ageS: 10, progress: 1, held: true, doneS: -1, leaveS: -1 }, DT);
    let n = 0;
    for (let i = 0; i * DT < lenOf(p, id) - 1e-9; i++) {
      const t = i * DT;
      seenAt(p, id, t, s);
      const want = planAt(p, 0, id, t);
      objectiveLook(o, clock.update(s, i === 0 && id !== "hold" ? 0 : DT));
      for (const k of FIELDS) {
        // the plan's own clocks are the clip's: what differs only before anyone stepped in is the blink's start
        if (id === "hold" && t < NUM.stepS + DT && k === "beacon") continue;
        if (id === "hold" && i === 0) continue; // nobody is in it yet
        if (id === "done" && (k === "arc" || k === "ringOn" || k === "pinWhite")) continue; // nothing of either is left to see
        if (id === "leave" && k === "pulse") continue;
        const eps = id === "pause" || id === "hold" ? 0.03 : 1e-6; // a step in or out is seen on the next frame
        if (Math.abs(o[k] - want[k]) > eps) throw new Error(`${k} at ${t.toFixed(3)}: ${o[k]} instead of ${want[k]}`);
      }
      n++;
    }
    expect(n).toBeGreaterThan(300);
  });

  it("someone who joins a job already begun sees it paused; one that is left half done fades with its parts where they are", () => {
    const clock = new ObjectiveClock();
    clock.reset(false);
    const o = newObjectiveLook();
    objectiveLook(o, clock.update({ ageS: 40, progress: 0.5, held: false, doneS: -1, leaveS: -1 }, 0.016));
    expect(o.work).toBeCloseTo(OBJECTIVE_NUM.pausedWork, 5);
    expect(o.arc).toBe(0.5);
    expect(o.pulse).toBe(-1);
    objectiveLook(o, clock.update({ ageS: 42, progress: 0.5, held: false, doneS: -1, leaveS: 0.4 }, 0.016));
    expect([o.u, o.work, o.ringA, o.pinA]).toEqual([0.5, 0, 0, 0]);
    expect(o.alpha).toBe(1);
    objectiveLook(o, clock.update({ ageS: 43, progress: 0.5, held: false, doneS: -1, leaveS: 1.5 }, 0.016));
    expect(o.alpha).toBe(0);
  });

  it("a finished prop that leaves keeps its white glass while its light goes out", () => {
    const clock = new ObjectiveClock();
    clock.reset(true);
    const o = newObjectiveLook();
    objectiveLook(o, clock.update({ ageS: 60, progress: 1, held: false, doneS: 20, leaveS: 0.15 }, 0.016));
    expect(o.white).toBeCloseTo(0.5, 5);
    expect([o.glass, o.beacon, o.ringA, o.pinA, o.gift]).toEqual([1, 0, 0, 0, 0]);
  });
});
