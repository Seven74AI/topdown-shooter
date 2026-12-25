import { beforeEach, describe, expect, it, vi } from "vitest";
import { GRAB, PLACEHOLDER_MAP, TICK_DT_S, TICK_RATE_HZ, ZOMBIE_STATE, addPlayer, createWorld, grabStatsOf, killZombie, loadBalance, spawnZombie, step, type PlayerState, type World } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {}, needSheet: () => {} }));
const sounds: unknown[][] = [];
const loops: { x: number; y: number; on: boolean }[] = [];
vi.mock("../audio/placeholderSfx", () => ({
  playSfx: () => {},
  playSfxAt: (...a: unknown[]) => void sounds.push(a),
  playWeaponReload: () => false,
  startGrabberLoop: (x: number, y: number) => {
    const l = { x, y, on: true };
    loops.push(l);
    return { move: (mx: number, my: number) => void Object.assign(l, { x: mx, y: my }), stop: () => void (l.on = false) };
  },
}));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { DARK_HOLD_OVER_DEPTH, GrabberView, HOLD_OVER_DEPTH } from "./GrabberView";
import { ZombieView } from "./ZombieView";
import { BODY_DEPTH, DARK_BODY_DEPTH } from "./PlayerView";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { fakeScene } from "./darkness/fakeScene.testkit";
import { PLAN } from "./newZombiePlan";

const balance = loadBalance();
const G = grabStatsOf(balance)!;
beforeEach(() => {
  sounds.length = loops.length = 0;
  clearCharCacheForTests();
  for (const type of ["grabber", "walker"] as const)
    for (const v of [0, 1, 2, 3]) {
      setLoopReadyForTests(type, v);
      for (const f of ANIM_FRAMES[type]) setCharReadyForTests(animFrame(type, v, f.key));
    }
});
interface Img { visible: boolean; depth: number; x: number; y: number; rotation: number; alpha: number; frame?: { name: string } | string }
const nameOf = (o: Img | undefined): string => (typeof o?.frame === "string" ? o.frame : (o?.frame?.name ?? ""));

/** A Grabber (or a Walker in its place) `d` m left of a player in the open; the rules run, and the views are wired as the scene wires them. */
function stage(o: { type?: "grabber" | "walker"; players?: number; d?: number } = {}) {
  const fs = fakeScene();
  const time = { now: 1000 };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: { x: 0, y: 0, width: 200, height: 200, right: 200, bottom: 200, contains: () => true } } } });
  const w: World = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
  const me = addPlayer(w, "p0", 20, 16);
  if ((o.players ?? 2) > 1) addPlayer(w, "p1", 40, 28);
  w.run.phase = "wave";
  const zv = new ZombieView(fs.scene as never, balance, w.zombies.capacity, true);
  const v = new GrabberView(fs.scene as never);
  zv.grabs = v;
  const id = spawnZombie(w, o.type ?? "grabber", me.x - (o.d ?? 1), me.y, true);
  w.zombies.hp[id] = 1e6;
  let live = true;
  /** One tick of the rules (`rules` false: a pause) and one frame. */
  const frame = (n = 1, rules = true): void => {
    for (let i = 0; i < n; i++) {
      if (rules) step(w, TICK_DT_S);
      if (rules) time.now += 50;
      v.tick(w, 1, w.tick, rules ? 0.05 : 0);
      zv.update(w, 1);
      v.draw(w, zv, () => 1, live && rules, false);
    }
  };
  const until = (f: () => boolean, max = 200): void => {
    for (let i = 0; i < max && !f(); i++) frame();
    expect(f()).toBe(true);
  };
  const objects = fs.objects as unknown as Img[];
  return {
    w, me, id, v, zv, frame, until, objects,
    mute: () => void (live = false),
    body: () => (zv as unknown as { images: Img[] }).images[id] as Img,
    over: () => objects.filter((x) => x.visible && x.depth >= HOLD_OVER_DEPTH && x.depth < HOLD_OVER_DEPTH + 0.05),
    heard: (cue: string) => sounds.filter((s) => s[0] === cue).length,
  };
}
const held = (p: PlayerState) => (): boolean => p.grabPhase === GRAB.HELD;
const PLACE = { reach: 1, snatch: 2, hold: 3, slip: 4 } as const;
/** The hold in one picture, its arms closed: also what it lets go from. */
const SHUT = /_snatch4$/;
const actOf = (f: string): number => PLACE[(/_(reach|snatch|hold|slip)\d/.exec(f)?.[1] ?? "") as keyof typeof PLACE] ?? 0;

describe("Story 15.7: the Grabber as it is seen", () => {
  it("warning, snatch, hold, slip: each picture once in that order, never back to an earlier act", () => {
    const s = stage({ players: 1 });
    const acts: number[] = [];
    const reach: number[] = [];
    for (let i = 0; i < 110; i++) {
      s.frame();
      const f = nameOf(s.body());
      const a = SHUT.test(f) && acts.includes(3) ? 4 : actOf(f);
      if (acts[acts.length - 1] !== a) acts.push(a);
      if (a === 1) reach.push(Number(/reach(\d)/.exec(f)![1]));
    }
    expect(acts.slice(acts.indexOf(1), acts.indexOf(4) + 1)).toEqual([1, 2, 3, 4]);
    expect(reach).toEqual([...reach].sort());
    expect(new Set(reach).size).toBeGreaterThan(3);
  });
  it("a miss: the arms shut on nothing, then hang; nobody is marked or heard as held", () => {
    const s = stage();
    s.until(() => s.zv.warnTime(s.id) > 0.3);
    s.me.x = s.me.prevX = 27;
    const acts: number[] = [];
    s.until(() => {
      const a = actOf(nameOf(s.body()));
      if (acts[acts.length - 1] !== a) acts.push(a);
      return a === 4;
    });
    expect(acts.filter((a) => a > 0)).toEqual([1, 2, 4]);
    expect(s.over()).toHaveLength(0);
    expect([s.v.drawn.clocks, s.heard("zombie_grabber_snatch"), loops.length]).toEqual([0, 0, 0]);
    expect(s.heard("zombie_grabber_warn")).toBe(1);
  });
  it("the red ring is round whom the arms would catch: gone the moment they step out, and a Walker has none", () => {
    const s = stage();
    s.until(() => s.zv.warnTime(s.id) > 0.2);
    expect(s.v.drawn.warns).toBe(1);
    s.me.x = s.me.prevX = s.me.x + 3;
    s.frame();
    expect(s.w.zombies.state[s.id]).toBe(ZOMBIE_STATE.WINDUP);
    expect(s.v.drawn.warns).toBe(0);
    const c = stage({ type: "walker" });
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      c.frame();
      seen += c.v.drawn.warns + c.v.drawn.clocks + c.v.drawn.over;
    }
    expect(seen).toBe(0);
  });
  it("in a hold its body is `holdM` behind the player along the hold, the upper arm exactly on it and over the survivor", () => {
    const s = stage();
    s.until(held(s.me));
    s.frame(6);
    const b = s.body();
    expect(nameOf(b)).toMatch(/_hold\d$/);
    expect(Math.hypot(b.x - s.me.x, b.y - s.me.y)).toBeCloseTo(G.holdM, 2);
    expect(Math.cos(b.rotation - Math.atan2(s.me.y - b.y, s.me.x - b.x))).toBeGreaterThan(0.999);
    const o = s.over();
    expect(o.length).toBeGreaterThan(0);
    for (const q of o) {
      expect(nameOf(q)).toMatch(/_over\d$/);
      expect([q.x, q.y, q.rotation]).toEqual([b.x, b.y, b.rotation]);
      expect(q.depth).toBeGreaterThan(BODY_DEPTH);
    }
    expect(b.depth).toBeLessThan(BODY_DEPTH);
    // both halves show the same moment of the squeeze
    expect(nameOf(o[0]).slice(-1)).toBe(nameOf(b).slice(-1));
  });
  it("in a blackout the upper arm is over the survivor too, who stands above the darkness", () => {
    const s = stage();
    s.until(held(s.me));
    s.v.draw(s.w, s.zv, () => 1, true, true);
    const o = s.objects.filter((x) => x.visible && /_over\d$/.test(nameOf(x)));
    expect(o.length).toBeGreaterThan(0);
    for (const q of o) expect(q.depth).toBeGreaterThanOrEqual(DARK_HOLD_OVER_DEPTH);
    expect(DARK_HOLD_OVER_DEPTH).toBeGreaterThan(DARK_BODY_DEPTH);
    expect(DARK_HOLD_OVER_DEPTH).toBeLessThan(ABOVE_DARK.pickup - 0.004);
  });
  it("the hold's pictures follow the player, not the zombie's state: a slow line's state is still the snatch", () => {
    const s = stage();
    s.until(held(s.me));
    s.w.zombies.state[s.id] = ZOMBIE_STATE.SNATCH;
    s.v.tick(s.w, 1, s.w.tick, 0.05);
    s.zv.update(s.w, 1);
    s.v.draw(s.w, s.zv, () => 1, true, false);
    expect(nameOf(s.body())).toMatch(/_hold\d$/);
  });
  it("it steps up while its arms close: never more than a third of the way at once", () => {
    const s = stage({ players: 1 });
    let jump = 0;
    let holds = 0;
    let px = NaN;
    let py = NaN;
    for (let i = 0; i < 130; i++) {
      s.frame();
      const b = s.body();
      if (s.v.drawn.over > 0) holds++;
      if (px === px) jump = Math.max(jump, Math.hypot(b.x - px, b.y - py));
      px = b.x;
      py = b.y;
    }
    expect(holds).toBeGreaterThan(20);
    expect(jump).toBeLessThan((1 - G.holdM) / 3);
  });
  it("killed in the hold: no arm, clock or sound stays", () => {
    const s = stage();
    s.until(held(s.me));
    s.frame(3);
    expect([s.v.drawn.clocks, loops.filter((l) => l.on).length]).toEqual([1, 1]);
    killZombie(s.w, s.id, "p1", "pistol");
    s.frame(2);
    expect(s.over()).toHaveLength(0);
    expect([s.v.drawn.clocks, loops.filter((l) => l.on).length]).toEqual([0, 0]);
  });
  it("caught is heard once, the hold as one loop from the player; not in a pause; nothing after the scene", () => {
    const s = stage();
    s.until(held(s.me));
    s.frame(20);
    expect([s.heard("zombie_grabber_warn"), s.heard("zombie_grabber_snatch"), loops.length]).toEqual([1, 1, 1]);
    expect([loops[0]!.x, loops[0]!.y]).toEqual([s.me.x, s.me.y]);
    s.frame(1, false);
    expect(loops[0]!.on).toBe(false);
    s.frame(1);
    expect(loops.filter((l) => l.on)).toHaveLength(1);
    s.v.destroy();
    expect(loops.filter((l) => l.on)).toHaveLength(0);
  });
  it("a pause stops the squeeze", () => {
    const s = stage();
    s.until(held(s.me));
    s.frame(7);
    const f = nameOf(s.body());
    s.frame(30, false);
    expect(nameOf(s.body())).toBe(f);
    s.frame(Math.round(TICK_RATE_HZ / PLAN.grabber.squeezeHz / 2));
    expect(nameOf(s.body())).not.toBe(f);
  });
  it("the plan's times are the rules'", () => {
    expect(PLAN.grabber.snatchS).toBeCloseTo(G.closeS, 9);
    expect(PLAN.grabber.reachS).toBeLessThan(G.openS);
    expect(PLAN.grabber.slipS).toBeLessThan(G.slipS);
  });

  it("the clock runs from when the arms are shut to its end; not while they close, nor past the end", () => {
    const s = stage();
    s.until(() => s.me.grabPhase === GRAB.CAUGHT);
    expect(s.v.drawn.clocks).toBe(0);
    s.until(held(s.me));
    expect(s.v.drawn.clocks).toBe(1);
    // a friend's hold on a phone whose view is at the end already, their state not yet
    s.v.tick(s.w, 1, s.me.grabEndTick, 0.05);
    expect(s.v.loopOf(s.id)).toBe(-1);
    s.v.draw(s.w, s.zv, () => 1, true, false);
    expect(s.v.drawn.clocks).toBe(0);
  });

  it("a Grabber that has left the drawn ones holds nobody on the screen, whatever its slot still says", () => {
    const s = stage();
    s.until(held(s.me));
    s.frame(2);
    expect(s.v.loopOf(s.id)).toBeGreaterThanOrEqual(0);
    s.w.zombies.alivePos[s.id] = -1; // as the online mirror takes one off: its state stays
    s.w.zombies.aliveCount = 0;
    s.v.tick(s.w, 1, s.w.tick, 0.05);
    expect(s.v.loopOf(s.id)).toBe(-1);
  });

  it("sets the rings' depths when a blackout comes and goes, not every frame (each time sorts the whole display list)", () => {
    const s = stage();
    const rings = [(s.v as unknown as { ground: Img }).ground, (s.v as unknown as { clocks: Img }).clocks];
    let set = 0;
    for (const r of rings) {
      const was = (r as unknown as { setDepth: (d: number) => unknown }).setDepth.bind(r);
      Object.assign(r, { setDepth: (d: number) => (set++, was(d)) });
    }
    const draw = (dark: boolean): number[] => {
      s.v.tick(s.w, 1, s.w.tick, 0.05);
      s.v.draw(s.w, s.zv, () => 1, true, dark);
      return rings.map((r) => r.depth);
    };
    const light = draw(false);
    draw(false);
    expect(set).toBe(0);
    expect(draw(true)).toEqual([ABOVE_DARK.hazard, ABOVE_DARK.telegraph]);
    draw(true);
    expect(set).toBe(2);
    expect(draw(false)).toEqual(light);
  });
});
