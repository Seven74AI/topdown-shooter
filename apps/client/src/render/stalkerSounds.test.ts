import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, TICK_DT_S, ZOMBIE_STATE, createWorld, loadBalance, spawnZombie, type World } from "@topdown/shared";

type Loop = { x: number; y: number; on: boolean };
const played: { cue: string; x: number; y: number; at: number }[] = [];
const loops: Loop[] = [];
let loaded = true;
let clock = 0;
vi.mock("../audio/placeholderSfx", () => ({
  playSfxAt: (cue: string, x: number, y: number) => played.push({ cue, x, y, at: clock }),
  startStalkerLoop: (x: number, y: number) => {
    if (!loaded) return null;
    const l: Loop = { x, y, on: true };
    loops.push(l);
    return { move: (nx: number, ny: number) => void ((l.x = nx), (l.y = ny)), stop: () => void (l.on = false) };
  },
}));
import { FEET_MORE_M, FREEZE_GAP_S, STANDS_EVERY_S, STANDS_FIRST_S, STANDS_M, StalkerSounds } from "./StalkerSounds";

const balance = loadBalance();
const stats = balance.zombies.types.stalker!;
const RANGE = stats.stalk!.watchM;
const { CHASE, FROZEN, FROZEN_NEAR, WINDUP } = ZOMBIE_STATE;
const none = { drawn: () => false, drawnXs: [], drawnYs: [] };
const DT = 1 / 60;

function stage(x = 30) {
  const w: World = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  const id = spawnZombie(w, "stalker", x, 16);
  const s = new StalkerSounds(balance);
  let live = true;
  /** `sec` seconds of frames; it moves at `mps` towards my survivor at (20, 16). */
  const go = (sec: number, mps = 0): void => {
    for (let t = 0; t < sec - 1e-9; t += DT) {
      w.zombies.x[id] = (w.zombies.x[id] as number) - mps * DT;
      clock += DT;
      s.update(w, none, DT, 20, 16, live);
    }
  };
  return { w, id, s, go, z: w.zombies, set: (st: number) => void (w.zombies.state[id] = st), live: (v: boolean) => void (live = v) };
}
const on = (): Loop[] => loops.filter((l) => l.on);
const cues = (): string[] => played.map((p) => p.cue);
beforeEach(() => {
  played.length = 0;
  loops.length = 0;
  loaded = true;
  clock = 0;
});

describe("Story 15.4: the Stalker's sounds", () => {
  it("its feet: from the distance at which looking stops it, from where it is; on while its arms open; silent the frame it freezes, and when it stands at a wall or at somebody", () => {
    const g = stage(20 + RANGE + 3);
    g.go(0.3, stats.speedMps);
    expect(loops).toEqual([]); // farther than anyone could stop it
    g.go(0.5, stats.speedMps);
    expect(on()).toEqual([{ x: g.z.x[g.id], y: 16, on: true }]);
    expect(loops).toHaveLength(1);
    g.set(FROZEN);
    g.go(DT);
    expect(on()).toEqual([]);
    g.set(CHASE);
    g.go(0.3, stats.speedMps);
    expect(on()).toHaveLength(1);
    g.set(WINDUP); // it runs on while its arms open
    g.go(0.3, stats.speedMps);
    expect(on()).toHaveLength(1);
    g.go(2); // it stands against somebody
    expect(on()).toEqual([]);
    g.set(CHASE);
    g.go(2);
    expect(on()).toEqual([]); // it hits a wall: no steps
  });

  it("at the edge of its hearing the feet don't flutter; farther off they stop", () => {
    const g = stage(20 + RANGE + 0.02);
    for (let i = 0; i < 40; i++) g.go(DT * 2, i % 2 ? -stats.speedMps : stats.speedMps);
    expect(loops).toHaveLength(1);
    expect(on()).toHaveLength(1);
    g.go(0.5, -stats.speedMps);
    expect(g.z.x[g.id]).toBeGreaterThan(20 + RANGE + FEET_MORE_M);
    expect(on()).toEqual([]);
  });

  it("until the clip is loaded nothing plays, then it starts by itself", () => {
    loaded = false;
    const g = stage(28);
    g.go(0.3, 5);
    expect(loops).toEqual([]);
    loaded = true;
    g.go(DT, 5);
    expect(on()).toHaveLength(1);
  });

  it("the crack: once as it freezes, where it stands, at most every 0.6 s however the look flickers", () => {
    const g = stage(26);
    g.go(0.2, 5);
    g.set(FROZEN);
    g.go(1);
    expect(played).toHaveLength(1);
    expect(played[0]).toMatchObject({ cue: "zombie_stalker_freeze", x: g.z.x[g.id], y: 16 });
    g.set(FROZEN_NEAR); // the other frozen picture is no new freeze
    g.go(0.2);
    expect(played).toHaveLength(1);
    played.length = 0;
    for (let i = 0; i < 100; i++) {
      g.set(i % 2 ? CHASE : FROZEN);
      g.go(TICK_DT_S);
    }
    const at = played.filter((p) => p.cue === "zombie_stalker_freeze").map((p) => p.at);
    expect(at.length).toBeGreaterThan(5);
    for (let i = 1; i < at.length; i++) expect((at[i] as number) - (at[i - 1] as number)).toBeGreaterThanOrEqual(FREEZE_GAP_S - 1e-6);
  });

  it("the breath: only close, first after a while, then now and then; one that runs starts over", () => {
    const g = stage(20 + STANDS_M - 0.5);
    g.set(FROZEN);
    g.go(STANDS_FIRST_S + 2 * STANDS_EVERY_S + 0.5);
    expect(cues()).toEqual(Array(3).fill("zombie_stalker_stands")); // (first seen frozen: no crack)
    expect((played[2] as { at: number }).at - (played[1] as { at: number }).at).toBeCloseTo(STANDS_EVERY_S, 1);
    g.set(CHASE);
    g.go(DT);
    g.set(FROZEN);
    g.go(STANDS_FIRST_S - 0.1);
    expect(cues().slice(3)).toEqual(["zombie_stalker_freeze"]);
    g.go(0.2);
    expect(cues().slice(3)).toEqual(["zombie_stalker_freeze", "zombie_stalker_stands"]); // its own first wait, not what was left of the last one
    const far = stage(20 + STANDS_M + 0.5);
    played.length = 0;
    far.set(FROZEN);
    far.go(20);
    expect(played).toEqual([]);
  });

  it("a pause, a hidden tab or a lost link is silent, and what happened meanwhile is not told afterwards", () => {
    const g = stage(28);
    g.go(0.3, 5);
    expect(on()).toHaveLength(1);
    g.live(false);
    g.go(0.1, 5);
    expect(on()).toEqual([]);
    g.set(FROZEN);
    g.go(3);
    g.live(true);
    g.go(1);
    expect(played).toEqual([]);
  });

  it("one frame counts 0.1 s at most: a frame of 20 s brings no breath early", () => {
    const g = stage(20 + STANDS_M - 0.5);
    g.set(FROZEN);
    g.go(DT);
    g.s.update(g.w, none, 20, 20, 16, true);
    expect(played).toEqual([]);
    g.go(STANDS_FIRST_S);
    expect(cues()).toEqual(["zombie_stalker_stands"]);
  });

  it("one that stands and is put elsewhere at once isn't heard running", () => {
    const g = stage(28);
    g.go(1);
    g.z.x[g.id] = 24; // a jump, no run
    g.go(0.1);
    expect(loops).toEqual([]);
  });

  it("another one in its slot between two frames, frozen: no crack", () => {
    const g = stage(28);
    g.go(0.3, 5);
    g.z.generation[g.id] = (g.z.generation[g.id] as number) + 1;
    g.set(FROZEN);
    g.go(1);
    expect(played).toEqual([]);
  });

  it("dead or gone, and at the scene's end, the feet stop; the next one in its slot cracks nothing by itself", () => {
    const g = stage(28);
    g.go(0.3, 5);
    g.z.aliveCount = 0;
    g.go(DT);
    expect(on()).toEqual([]);
    g.z.aliveCount = 1;
    g.z.generation[g.id] = (g.z.generation[g.id] as number) + 1;
    g.set(FROZEN);
    g.go(1);
    expect(played).toEqual([]);
    const e = stage(28);
    e.go(0.3, 5);
    expect(on()).toHaveLength(1);
    e.s.destroy();
    expect(on()).toEqual([]);
  });

  it("the control: a Walker freezing nowhere makes none of it", () => {
    const g = stage(28);
    g.z.type[g.id] = 0;
    g.go(0.5, 5);
    g.set(FROZEN);
    g.go(10);
    expect([loops, played]).toEqual([[], []]);
  });
});
