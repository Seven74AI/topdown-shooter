/**
 * Stories 14.3 / 14.4: the game's timelines are the approved action plan's, moment by moment: every action is compared with the
 * designer's page function itself (`docs/art/14-3/src/plan.ts › planAt`), 5 ms apart; and the slot logic that starts them.
 */
import { describe, expect, it } from "vitest";
import { ACTIONS, NUM, PICS, REF_R, SHOTS, planAt, type ActionId, type PlanState, type TypeId } from "../../../../docs/art/14-3/src/plan";
import { NEW_ZOMBIE_DRAW_R_M, NEW_ZOMBIE_EXTENT_R, RIOT_PICS, SCREAMER_PICS } from "./city/newZombieFrames";
import { CHAR_EXTENT_R } from "./city/spriteArt";
import { PLAN, blockAt, clawAt, flinchAt, newPoseSample, newZombieFall, ringAlpha, ringRadius, screamAt, shoveAt, warningAt, waveAlpha, waveRadius, type PoseSample } from "./newZombiePlan";
import { NOW_SCREAM, NOW_WALK, NOW_WINDUP, NewZombiePoses } from "./newZombiePoses";

const LISTS = { screamer: SCREAMER_PICS, riot: RIOT_PICS } as const;
const name = (type: TypeId, i: number): string => (i === -2 ? "" : i === -1 ? "walk" : (LISTS[type][i]?.key ?? "?"));
const plain = (k: string): string => (/^w\d$/.test(k) ? "walk" : k);
/** `s` shows the plan's pictures, fade and shifts (a walking zombie: `s` null). */
function same(type: TypeId, p: PlanState, s: PoseSample, what: string): void {
  // two walk pictures in a fade are the walk's own
  const pb = plain(p.a) === "walk" && plain(p.b) === "walk" ? "" : plain(p.b);
  expect([name(type, s.a), name(type, s.b)], what).toEqual([plain(p.a), pb]);
  if (pb) expect(s.w, what).toBeCloseTo(p.w, 5);
  expect(s.fwd - s.back, what).toBeCloseTo(p.fwd, 5);
  expect(s.side, what).toBeCloseTo(p.side, 5);
}
function run(type: TypeId, a: ActionId, sample: (t: number, s: PoseSample) => boolean, extra?: (t: number, p: PlanState, s: PoseSample) => void, from = 0): number {
  const len = ACTIONS[type].find((x) => x.id === a)?.len as number;
  const s = newPoseSample();
  let n = 0;
  for (let i = 0; i * 0.005 + from < len - 1e-9; i++) {
    const t = i * 0.005 + from + 1e-4;
    if (!sample(t, s)) continue;
    n++;
    const p = planAt(type, 0, a, t);
    same(type, p, s, `${type} ${a} at ${t.toFixed(3)}`);
    extra?.(t, p, s);
  }
  return n;
}

describe("Stories 14.3 / 14.4: the approved plan, moment by moment", () => {
  it("the pictures, their sizes and the plan's numbers are the plan's", () => {
    for (const t of ["screamer", "riot"] as const) {
      expect(LISTS[t].map((p) => [p.key, p.ext, p.pxPerR])).toEqual(PICS[t].filter((p) => p.k !== "walk").map((p) => [p.key, ({ pull: 1.6, kneel: 1.6, heap: 1.8 })[p.key] ?? p.ext, p.pxPerR])); // a baton's tip and a hand need a little more room
      expect(NEW_ZOMBIE_EXTENT_R[t]).toBe(PICS[t][0]?.ext);
      expect(CHAR_EXTENT_R[t]).toBe(NEW_ZOMBIE_EXTENT_R[t]);
      expect(NEW_ZOMBIE_DRAW_R_M[t]).toBe(REF_R[t]);
      expect(PLAN[t].loopS).toBe(NUM[t].loopS);
      expect(PLAN[t].deathS).toBe(NUM[t].deathS);
    }
  });

  it("Screamer: the claw", () => {
    expect(run("screamer", "strike", (t, s) => clawAt(t, s))).toBeGreaterThan(80);
  });

  it("Screamer: the warning only builds, then the scream; body, shaking, ring and wave", () => {
    const W = NUM.screamer.warnS;
    const n = run(
      "screamer",
      "scream",
      (t, s) => {
        if (t < W) warningAt(t, W, s);
        else screamAt(t - W, s);
        return true;
      },
      (t, p, s) => {
        expect(s.swell).toBeCloseTo(p.scale, 5);
        if (t < W) {
          expect(ringRadius(t, W)).toBeCloseTo(p.ringR, 5);
          expect(ringAlpha(t, W)).toBeCloseTo(p.ringA, 5);
        } else {
          expect(waveRadius(t - W, 15)).toBeCloseTo(p.waveR, 4);
          expect(waveAlpha(t - W)).toBeCloseTo(p.waveA, 5);
        }
      },
    );
    expect(n).toBe(540);
  });

  it("Riot zombie: the shove, the flinch, the block (three bullets), the feet never stop", () => {
    expect(run("riot", "shove", (t, s) => shoveAt(t, s))).toBeGreaterThan(170);
    expect(run("riot", "flinch", (t, s) => flinchAt(t - 0.2, s))).toBeGreaterThan(80);
    const first = SHOTS[0] as number;
    const n = run("riot", "block", (t, s) => {
      const last = [...SHOTS].reverse().find((x) => t >= x);
      return last !== undefined && blockAt(t - first, t - last, s);
    });
    expect(n).toBeGreaterThan(200);
  });

  it("the deaths: the Screamer folds (also out of its warning), the Riot zombie goes down with his shield", () => {
    const s = newPoseSample();
    for (const [type, a, at] of [["screamer", "death", 0], ["screamer", "cancel", 1], ["riot", "death", 0]] as const) {
      for (let u = 0.0011; u < 1.19; u += 0.005) {
        s.back = 0;
        newZombieFall(type, u, s);
        const p = planAt(type, 0, a, at + u);
        const want = (k: string): string => (plain(k) === "walk" || (a === "cancel" && k === "warn") ? "walk" : k); // −1: the picture it died in
        expect([name(type, s.a), name(type, s.b)], `${type} ${a} ${u}`).toEqual([want(p.a), want(p.b)]);
        expect(s.w).toBeCloseTo(p.w, 5);
        expect(-s.back).toBeCloseTo(p.fwd, 5);
      }
    }
  });
});

describe("Stories 14.3 / 14.4: what a slot shows (NewZombiePoses)", () => {
  const TICK = 0.05;
  const W = NUM.screamer.warnS;
  const make = (): { p: NewZombiePoses; s: PoseSample } => ({ p: new NewZombiePoses(8, TICK), s: newPoseSample() });

  it("the warning follows the simulation's ticks, never more than one tick apart, whatever the frames do", () => {
    const { p, s } = make();
    p.reset(3);
    let now = 10;
    // 60 fps, a 400 ms hitch, and a stopped simulation (pause)
    for (const [simS, dt] of [[0, 0.016], [0, 0.016], [0.05, 0.016], [0.45, 0.4], [0.45, 0.016], [0.45, 5], [0.5, 0.016]] as const) {
      now += dt;
      expect(p.sample(3, "screamer", NOW_WINDUP, simS, W, now, dt, s)).toBe(true);
      const t = p.time(3, NOW_WINDUP);
      expect(t).toBeGreaterThanOrEqual(simS - 1e-6);
      expect(t).toBeLessThanOrEqual(simS + TICK + 1e-6);
    }
    expect(p.time(3, NOW_SCREAM)).toBe(-1);
  });

  it("a phone that reconnects in the middle of a warning, or of a scream, shows its middle at once", () => {
    const { p, s } = make();
    p.reset(1);
    p.sample(1, "screamer", NOW_WINDUP, 1.1, W, 50, 0.016, s);
    expect(p.time(1, NOW_WINDUP)).toBeCloseTo(1.1, 5);
    expect(name("screamer", s.a)).toBe("warn");
    p.reset(1);
    p.sample(1, "screamer", NOW_SCREAM, 0.3, W, 51, 0.016, s);
    expect(p.time(1, NOW_SCREAM)).toBeCloseTo(0.3, 5);
    expect(name("screamer", s.a)).toBe("scream");
  });

  it("the scream starts on the tick the simulation screams; afterwards it walks", () => {
    const { p, s } = make();
    p.reset(0);
    p.sample(0, "screamer", NOW_WINDUP, 1.45, W, 1, 0.016, s);
    p.sample(0, "screamer", NOW_SCREAM, 0, W, 1.016, 0.016, s);
    expect(p.time(0, NOW_SCREAM)).toBe(0);
    expect(p.time(0, NOW_WINDUP)).toBe(-1);
    expect(p.sample(0, "screamer", NOW_WALK, 0, W, 3, 0.016, s)).toBe(false);
  });

  it("the shove waits pulled in until the windup ends, then hits; it wins over a flinch and a block", () => {
    const { p, s } = make();
    p.reset(2);
    p.sample(2, "riot", NOW_WINDUP, 0, 0.35, 1, 0.016, s);
    p.sample(2, "riot", NOW_WINDUP, 0, 0.35, 1.2, 0.016, s);
    expect(name("riot", s.a)).toBe("pull");
    p.hit(2, 1.3);
    p.blocked(2, 1.3);
    p.sample(2, "riot", NOW_WINDUP, 0, 0.35, 1.9, 0.016, s); // late: still pulled in, no blow yet
    expect([name("riot", s.a), s.fwd < 0]).toEqual(["pull", true]);
    p.sample(2, "riot", NOW_WALK, 0, 0.35, 2, 0.016, s);
    p.sample(2, "riot", NOW_WALK, 0, 0.35, 2.1, 0.016, s);
    expect(name("riot", s.a)).toBe("shove");
    expect(s.fwd).toBeCloseTo(PLAN.riot.shove.stepM, 5);
    expect(p.sample(2, "riot", NOW_WALK, 0, 0.35, 3, 0.016, s)).toBe(false);
  });

  it("a blocked bullet ducks and never flinches; steady fire keeps him down, and again without standing up first", () => {
    const { p, s } = make();
    p.reset(4);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const now = 5 + i * 0.05;
      if (i % 2 === 0) p.blocked(4, now);
      p.sample(4, "riot", NOW_WALK, 0, 0.35, now + 0.01, 0.016, s);
      seen.add(name("riot", s.a));
      if (i > 2) expect(name("riot", s.a)).toBe("brace");
    }
    expect(seen.has("flinch")).toBe(false);
    const last = 5 + 38 * 0.05;
    p.blocked(4, last + 0.4); // half way up
    p.sample(4, "riot", NOW_WALK, 0, 0.35, last + 0.401, 0.016, s);
    expect(name("riot", s.a)).toBe("brace");
  });

  it("a wound twists him; under steady fire he stays twisted instead of jerking back to the walk", () => {
    const { p, s } = make();
    p.reset(5);
    let walks = 0;
    for (let i = 0; i < 100; i++) {
      const now = 9 + i * 0.01;
      if (i % 10 === 0) p.hit(5, now);
      p.sample(5, "riot", NOW_WALK, 0, 0.35, now, 0.01, s);
      if (i > 6 && name("riot", s.a) !== "flinch") walks++;
    }
    expect(walks).toBe(0);
    expect(p.sample(5, "riot", NOW_WALK, 0, 0.35, 12, 0.01, s)).toBe(false);
  });

  it("a new zombie in a slot inherits nothing", () => {
    const { p, s } = make();
    p.hit(6, 1);
    p.blocked(6, 1);
    p.claw(7, 1);
    p.reset(6);
    p.reset(7);
    expect(p.sample(6, "riot", NOW_WALK, 0, 0.35, 1.05, 0.016, s)).toBe(false);
    expect(p.sample(7, "screamer", NOW_WALK, 0, W, 1.05, 0.016, s)).toBe(false);
  });
});
