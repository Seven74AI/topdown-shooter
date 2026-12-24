import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, ZOMBIE_STATE, addPlayer, createWorld, ensureBodies, killZombie, loadBalance, setBody, spawnZombie, type World } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
const sounds: unknown[][] = [];
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: (...a: unknown[]) => void sounds.push(a.slice(0, 3)), playWeaponReload: () => false }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import gameSceneSource from "../scenes/GameScene.ts?raw";
import { BossView } from "./BossView";
import { BODY_DEPTH, BodiesView, RATTLE_AT_S } from "./BodiesView";
import { BloodTrailView } from "./BloodTrailView";
import { FxView } from "./FxView";
import { ZombieView } from "./ZombieView";
import { EyesView } from "./darkness/EyesView";
import { StatusModel, worldStatusSources } from "./statusModel";
import { countInArc } from "./meleeFx";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { PLAN } from "./newZombiePlan";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

const balance = loadBalance();
const S = balance.zombies.types.sleeper!.sleep!;
const { LYING, RISING, CHASE } = ZOMBIE_STATE;
beforeEach(() => {
  sounds.length = 0;
  clearCharCacheForTests();
  for (const v of [0, 1]) {
    setLoopReadyForTests("sleeper", v);
    for (const f of ANIM_FRAMES.sleeper) setCharReadyForTests(animFrame("sleeper", v, f.key));
  }
});

/** A World whose first place holds a lying Sleeper and whose other places hold bodies, with the two views over it. */
function stage(streamed = false) {
  const fs = fakeScene();
  const time = { now: 1000 };
  const view = { x: 0, y: 0, width: 200, height: 200, right: 200, bottom: 200, contains: () => true };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: view } } });
  const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  ensureBodies(w);
  w.run.phase = "wave";
  const zv = new ZombieView(fs.scene as never, balance, w.zombies.capacity, streamed);
  const rattles: number[][] = [];
  const bv = new BodiesView(fs.scene as never, (x, y) => void rattles.push([x, y]));
  const draw = (ms = 50): void => {
    time.now += ms;
    zv.update(w, 1);
    bv.update(w, ms / 1000, w.bodies.x[0] as number, w.bodies.y[0] as number, view.x, view.y, view.width, view.height);
  };
  const lay = (i = 0): number => {
    const id = spawnZombie(w, "sleeper", w.bodies.x[i] as number, w.bodies.y[i] as number, true);
    w.zombies.state[id] = LYING;
    setBody(w.bodies, i, false);
    return id;
  };
  const at = (i: number): FakeObject | null => bv.bodyAt(i) as unknown as FakeObject | null;
  zv.keepBody = (x, y) => bv.keep(x, y); // as the scene wires them
  return { fs, w, zv, bv, draw, lay, at, rattles, time, view };
}
const seen = (o: FakeObject | null) => o && { x: o.x, y: o.y, rot: o.rotation, depth: o.depth, sheet: o.texture, frame: o.frame, w: o.displayWidth, h: o.displayHeight, alpha: o.alpha, tint: o.tint, visible: o.visible };

describe("Story 15.2: a body and a Sleeper on the screen", () => {
  it("nothing changes when a body becomes a Sleeper: the same object with the same picture, place, turn, size and depth", () => {
    const g = stage();
    g.draw();
    expect(g.w.bodies.count).toBe(12);
    const before = Array.from({ length: 12 }, (_, i) => ({ o: g.at(i), s: seen(g.at(i)) }));
    for (const b of before) expect(b.s).toMatchObject({ visible: true, depth: BODY_DEPTH, frame: expect.stringMatching(/^zx_sleeper_[ab]_body$/) as string });
    const id = g.lay();
    for (let k = 0; k < 10; k++) {
      g.draw(10);
      expect(g.at(0)).toBe(before[0]?.o);
      for (let i = 0; i < 12; i++) expect(seen(g.at(i))).toEqual(before[i]?.s);
    }
    expect(g.zv.drawnImage(id)).toBeUndefined();
    expect(g.zv.drawnAlpha(id)).toBe(0);
  });

  it("its hand jerks 0.8 s every 3 s with two rings on the water, and rattles once per jerk; the bodies lie still", () => {
    const g = stage();
    g.lay();
    const others = new Set<string>();
    let jerks = 0;
    const start: number[] = [];
    let rings = 0;
    for (let t = 0; t < 12_000; t += 20) {
      g.draw(20);
      const moves = !/_body$/.test(g.at(0)?.frame ?? "");
      if (moves && t - (start.at(-1) ?? -1e9) > 1000 * PLAN.sleeper.twitchS) {
        jerks++;
        start.push(t);
      }
      rings = Math.max(rings, ...g.fs.objects.map((o) => o.arcs ?? 0));
      for (let i = 1; i < 12; i++) others.add(g.at(i)?.frame.replace(/_[ab]_/, "_") ?? "");
    }
    expect([...others]).toEqual(["zx_sleeper_body"]);
    expect(jerks).toBeGreaterThanOrEqual(3);
    for (let k = 1; k < start.length; k++) expect(Math.abs((start[k] as number) - (start[k - 1] as number) - 1000 * PLAN.sleeper.everyS)).toBeLessThanOrEqual(40);
    expect(g.rattles.length).toBeGreaterThanOrEqual(3);
    expect(g.rattles.length).toBeLessThanOrEqual(4);
    expect(RATTLE_AT_S).toBeLessThan(PLAN.sleeper.twitchS);
    expect(rings).toBeGreaterThan(0);
  });

  it("the rattle is for who is within 6 m", () => {
    const g = stage();
    g.lay();
    for (let t = 0; t < 7000; t += 50) g.bv.update(g.w, 0.05, (g.w.bodies.x[0] as number) + 6.1, g.w.bodies.y[0] as number, 0, 0, 200, 200);
    expect(g.rattles).toEqual([]);
  });

  for (const streamed of [false, true]) {
    it(`it gets up from the pixel it lay on, in its own look, turns to the player, leaves its print; the print goes with the wave (${streamed ? "online" : "solo"})`, () => {
      const g = stage(streamed);
      g.draw();
      const id = g.lay();
      const p = addPlayer(g.w, "p", 0, 0);
      p.x = (g.w.bodies.x[0] as number) - 2;
      p.y = g.w.bodies.y[0] as number;
      g.draw();
      const lay = seen(g.at(0));
      g.w.zombies.state[id] = RISING;
      if (streamed) g.w.zombies.x[id] = g.w.zombies.prevX[id] = (g.w.bodies.x[0] as number) + 0.004; // the stream rounds
      g.draw(16);
      expect(g.at(0)).toBeNull();
      const img = g.zv.drawnImage(id) as unknown as FakeObject;
      expect([img.x, img.y]).toEqual([lay?.x, lay?.y]);
      expect(img.rotation).toBeCloseTo(lay?.rot as number, 5);
      expect([img.texture, img.frame]).toEqual([lay?.sheet, lay?.frame]);
      expect(img.displayWidth / (lay?.w as number)).toBeCloseTo(1, 1);
      expect(sounds.filter((s) => s[0] === "zombie_sleeper_rise")).toHaveLength(1);
      const frames: string[] = [];
      for (let t = 0; t < 1000 * S.riseS; t += 20) {
        g.draw(20);
        const f = (g.zv.drawnImage(id) as unknown as FakeObject).frame.replace(/_[ab]_/, "_");
        if (frames.at(-1) !== f) frames.push(f);
      }
      expect(frames.filter((f) => f.includes("rise"))).toEqual([1, 2, 3, 4, 5, 6, 7].map((k) => `zx_sleeper_rise${k}`));
      const bed = g.fs.objects.find((o) => /_bed$/.test(o.frame)) as FakeObject;
      expect([bed.x, bed.y, bed.rotation, bed.alpha, bed.visible]).toEqual([lay?.x, lay?.y, lay?.rot, 1, true]);
      g.w.zombies.state[id] = CHASE;
      for (let k = 0; k < 5; k++) g.draw(50);
      expect(Math.cos(img.rotation)).toBeLessThan(-0.97); // it faces the player, before its first step too (sway aside)
      expect(img.frame).toMatch(/^zombie_sleeper_[ab]_w0$/);
      g.w.run.phase = "build";
      for (let k = 0; k < 40; k++) g.draw(50);
      expect(bed.visible).toBe(false);
    });
  }

  it("online the streets are ahead of the zombies: a body stays until the one getting up is on the screen", () => {
    const g = stage(true);
    g.draw();
    setBody(g.w.bodies, 3, false); // the latest state: it got up
    for (let k = 0; k < 4; k++) {
      g.draw(50);
      expect(g.at(3)?.visible).toBe(true);
    }
    const id = spawnZombie(g.w, "sleeper", g.w.bodies.x[3] as number, g.w.bodies.y[3] as number, true);
    g.w.zombies.state[id] = RISING;
    g.draw(16);
    expect(g.at(3)).toBeNull();
    expect(g.zv.drawnImage(id)).toBeDefined();
    setBody(g.w.bodies, 4, false); // one that got up out of this screen's stream
    for (let k = 0; k < 12; k++) g.draw(50);
    expect(g.at(4)).toBeNull();
  });
});

describe("Story 15.2: nothing gives a lying one away (T3, the client's rows)", () => {
  /** One lying Sleeper and one Walker at the same distance: every view that would show something for the Walker shows nothing for it. */
  function pair() {
    const g = stage();
    const id = g.lay();
    const x = g.w.bodies.x[0] as number;
    const y = g.w.bodies.y[0] as number;
    const walker = spawnZombie(g.w, "walker", x + 1, y, true);
    g.draw();
    return { ...g, id, walker, x, y };
  }

  it("no eyes in the blackout", () => {
    const g = pair();
    const ev = new EyesView(g.fs.scene as never, balance);
    g.w.lights.blackoutPct = 20;
    ev.update(g.w as World, g.zv, g.x, g.y, 20);
    expect(ev.drawn).toBe(1); // the Walker's
    g.w.zombies.state[g.id] = CHASE; // the same one on its feet has eyes
    g.draw();
    ev.update(g.w as World, g.zv, g.x, g.y, 20);
    expect(ev.drawn).toBe(2);
  });

  it("no status, even in a fire; a trap never takes it for the one it holds", () => {
    const g = pair();
    g.w.zombies.igniteTicks[g.id] = 20;
    g.w.zombies.igniteTicks[g.walker] = 20;
    const m = new StatusModel(balance, g.w.zombies.capacity);
    m.update(g.w, { ...worldStatusSources, inMolotov: () => true, inAcid: () => true });
    expect(m.zMask[g.id]).toBe(0);
    expect(m.zMask[g.walker]).not.toBe(0);
  });

  it("a swing over it counts, flashes and sounds nothing", () => {
    const g = pair();
    expect(countInArc(g.w, g.x - 1, g.y, 1, 0, 60, 1.2)).toBe(0);
    expect(countInArc(g.w, g.x - 1, g.y, 1, 0, 60, 3)).toBe(1);
  });

  it("no blood trail", () => {
    const g = pair();
    g.fs.keys.add("blood_trail");
    const tv = new BloodTrailView(g.fs.scene as never, g.w.zombies.capacity);
    const before = g.fs.objects.length;
    for (let k = 0; k < 20; k++) tv.update(g.w, 1, 50, false);
    expect(g.fs.objects.length).toBe(before);
  });

  for (const photo of [false, true]) {
    it(`killed where it lies, it sheds nothing and doesn't fall (${photo ? "photoreal" : "plain"} effects); a Walker does`, () => {
      const g = pair();
      Object.assign(g.fs.scene, { tweens: { add: () => {}, killTweensOf: () => {} } });
      const fx = new FxView(g.fs.scene as never, g.zv, "p");
      const kills: number[] = [];
      if (photo) fx.photo = { killed: (id: number) => void kills.push(id) } as never;
      const falls = vi.spyOn(g.zv, "killed");
      const made = g.fs.objects.length;
      const tag = { killerId: "p", weapon: "pistol" } as const;
      fx.handle({ type: "zombie.killed", zombieId: g.id, x: g.x, y: g.y, ...tag } as never);
      expect([kills.length, falls.mock.calls.length, g.fs.objects.length - made]).toEqual([0, 0, 0]);
      expect(g.zv.shownRecently(g.id)).toBe(false); // no fall is heard
      fx.handle({ type: "zombie.killed", zombieId: g.walker, x: g.x + 1, y: g.y, ...tag } as never);
      expect(falls.mock.calls.length).toBe(1);
      expect(photo ? kills.length : g.fs.objects.length - made).toBeGreaterThan(0);
    });
  }

  it("a bullet over a body and one over a Sleeper give the same puff, once per round and body, along its whole length", () => {
    const g = stage();
    g.lay(0);
    g.draw();
    const b = g.w.bodies;
    const over = (i: number, u: number): number[][] => {
      const c = Math.cos(b.rot[i] as number);
      const s = Math.sin(b.rot[i] as number);
      const cx = (b.x[i] as number) + u * c;
      const cy = (b.y[i] as number) + u * s;
      const out: number[][] = [];
      // across it, in steps of 1 m as a frame draws a round
      for (let k = -3; k < 3; k++) g.bv.shot(g.w, cx - s * k, cy + c * k, cx - s * (k + 1), cy + c * (k + 1), k === -3, (x, y) => void out.push([Math.round((x - cx) * c * 1e6 + (y - cy) * s * 1e6) / 1e6 + 0, Math.round((-(x - cx) * s + (y - cy) * c) * 1e6) / 1e6 + 0]));
      return out;
    };
    for (const u of [-0.7, 0, 0.7]) {
      const a = over(0, u);
      expect(a).toHaveLength(1);
      expect(over(1, u)).toEqual(a);
    }
    for (let i = 1; i < b.count; i++) setBody(b, i, false); // only place 0 is left, so no other body lies on the next line
    g.draw(5000); // past the moment a place waits for its Sleeper's record
    expect(over(0, 0)).toHaveLength(1);
    expect(over(0, 5)).toEqual([]);
  });
});

describe("Story 15.2 review: killed as it gets up, seen by everybody", () => {
  const effects = (g: ReturnType<typeof stage>) => {
    Object.assign(g.fs.scene, { tweens: { add: () => {}, killTweensOf: () => {} } });
    const fx = new FxView(g.fs.scene as never, g.zv, "p");
    const kills: number[] = [];
    fx.photo = { killed: (id: number) => void kills.push(id) } as never;
    const kill = (id: number, x: number, y: number): void => fx.handle({ type: "zombie.killed", zombieId: id, x, y, killerId: "p", weapon: "pistol" } as never);
    return { kills, kill };
  };

  it("M1: on a screen where it still lay, the body stays, whatever the stream says of it after", () => {
    const g = stage(true);
    const id = g.lay();
    g.draw();
    const { kills, kill } = effects(g);
    const falls = vi.spyOn(g.zv, "killed");
    const x = g.w.bodies.x[0] as number;
    const y = g.w.bodies.y[0] as number;
    kill(id, x, y); // the event is ahead of the stream, which now shows it getting up for a moment
    g.w.zombies.state[id] = RISING;
    for (let k = 0; k < 6; k++) {
      g.draw(16);
      expect(g.at(0)?.visible).toBe(true);
      expect(g.zv.drawnImage(id)).toBeUndefined();
    }
    killZombie(g.w, id, null, "pistol");
    for (let k = 0; k < 60; k++) {
      g.draw(50);
      expect(g.at(0)?.visible).toBe(true);
    }
    expect([kills, falls.mock.calls.length]).toEqual([[], 0]);
  });

  it("M1: on a screen where it was getting up, it falls like any other, and no body appears beside it while one looks", () => {
    const g = stage(true);
    const id = g.lay();
    g.draw();
    g.w.zombies.state[id] = RISING;
    for (let k = 0; k < 10; k++) g.draw(16);
    expect(g.at(0)).toBeNull();
    const { kills, kill } = effects(g);
    const falls = vi.spyOn(g.zv, "killed");
    kill(id, g.w.bodies.x[0] as number, g.w.bodies.y[0] as number);
    killZombie(g.w, id, null, "pistol");
    setBody(g.w.bodies, 0, true); // the server put the body back
    expect([kills, falls.mock.calls.length]).toEqual([[id], 1]);
    for (let k = 0; k < 40; k++) {
      g.draw(50);
      expect(g.at(0)).toBeNull();
    }
    g.w.run.phase = "build"; // R1: the wave's end doesn't bring it back before my eyes either
    for (let k = 0; k < 40; k++) {
      g.draw(50);
      expect(g.at(0)).toBeNull();
    }
    g.view.x = g.w.bodies.x[0] as number + 30; // looked away
    g.draw();
    g.view.x = 0;
    g.draw();
    expect(g.at(0)?.visible).toBe(true);
  });

  it("low 3: a teammate's kill of a lying one this screen has no picture of sheds nothing; a Walker's does; the slot's next zombie falls", () => {
    const g = stage(true);
    g.draw();
    const { kills, kill } = effects(g);
    kill(7, g.w.bodies.x[2] as number, g.w.bodies.y[2] as number);
    expect(kills).toEqual([]);
    kill(8, (g.w.bodies.x[2] as number) + 1, g.w.bodies.y[2] as number);
    expect(kills).toEqual([8]);
    const id = g.lay();
    g.draw();
    kill(id, g.w.bodies.x[0] as number, g.w.bodies.y[0] as number);
    expect(kills).toEqual([8]);
    expect(g.zv.lying(id)).toBe(false);
  });

  it("low 4: one that gets up beside its place is drawn once from its first frame", () => {
    const g = stage(true);
    const id = g.lay();
    g.draw();
    g.w.zombies.state[id] = RISING;
    g.w.zombies.x[id] = g.w.zombies.prevX[id] = (g.w.bodies.x[0] as number) + 1.4;
    for (let k = 0; k < 5; k++) {
      g.draw(16);
      expect(g.zv.drawnImage(id)).toBeDefined();
      expect(g.at(0)).toBeNull();
    }
  });

  it.each([60, 120, 240])("low 9: up, it turns the way it walks after its first step, at %i frames a second", (hz) => {
    const g = stage(true);
    const id = g.lay();
    const p = addPlayer(g.w, "p", 0, 0);
    p.x = (g.w.bodies.x[0] as number) - 2;
    p.y = g.w.bodies.y[0] as number;
    g.draw();
    g.w.zombies.state[id] = RISING;
    for (let t = 0; t < 1000 * S.riseS; t += 20) g.draw(20);
    g.w.zombies.state[id] = CHASE;
    g.w.zombies.heading[id] = 64; // it walks another way than the player stands: a quarter turn
    for (let k = 0; k < 10; k++) g.draw(1000 / hz);
    const img = g.zv.drawnImage(id) as unknown as FakeObject;
    expect(Math.cos(img.rotation)).toBeLessThan(-0.9); // not a step yet: still at the player
    for (let k = 0; k < hz / 5; k++) {
      g.w.zombies.y[id] = g.w.zombies.prevY[id] = (g.w.zombies.y[id] as number) + 0.9 / hz;
      g.draw(1000 / hz);
    }
    expect(Math.abs(Math.cos(img.rotation))).toBeLessThan(0.3);
  });

  it("low 10: no eyes in a blackout while it gets up (its head is not where a standing one's is); on its feet, yes", () => {
    const g = stage();
    const id = g.lay();
    g.draw();
    g.w.zombies.state[id] = RISING;
    g.draw();
    const ev = new EyesView(g.fs.scene as never, balance);
    g.w.lights.blackoutPct = 20;
    const eyes = (): number => {
      ev.update(g.w as World, g.zv, g.w.bodies.x[0] as number, g.w.bodies.y[0] as number, 20);
      return ev.drawn;
    };
    expect(eyes()).toBe(0);
    g.w.zombies.state[id] = CHASE;
    g.draw();
    expect(eyes()).toBe(1);
  });

  it("low 16: a body is drawn only within 2 m of what the camera shows", () => {
    const g = stage();
    g.draw();
    const x = g.w.bodies.x[0] as number;
    for (const [left, shown] of [[x + 1.9, true], [x + 2.1, false], [x - 5, true]] as const) {
      g.view.x = left;
      g.view.width = 20;
      g.draw();
      expect((g.at(0) as FakeObject).visible, `${left - x}`).toBe(shown);
    }
  });

  it("M2: the Behemoth's picture isn't dimmed for a lying one under it; for a Walker it is", () => {
    const g = stage();
    const id = g.lay();
    Object.assign(g.w.boss, { state: 2, x: g.w.zombies.x[id], y: g.w.zombies.y[id], hp: 100 });
    const under = (): boolean => (BossView.prototype as unknown as { drawnZombieUnder(d: undefined): boolean }).drawnZombieUnder.call({ world: g.w }, undefined);
    expect(under()).toBe(false);
    spawnZombie(g.w, "walker", g.w.boss.x, g.w.boss.y, true);
    expect(under()).toBe(true);
  });

  it("R2: the view is this frame's, not the camera's own (last frame's): after a camera jump no body is missing", () => {
    const g = stage();
    g.draw();
    const main = (g.fs.scene as unknown as { cameras: { main: { worldView: object } } }).cameras.main;
    main.worldView = { ...g.view, x: 500, y: 500, right: 520, bottom: 520 };
    g.draw();
    expect((g.at(0) as FakeObject).visible).toBe(true);
    // the scene hands over the view it has worked out by then: after the camera was placed
    const src = gameSceneSource;
    const call = src.indexOf("this.bodiesView?.update(");
    expect(src.slice(call, src.indexOf("\n", call))).toContain("this.hudModel.camX, this.hudModel.camY, this.scale.width / zoom, this.scale.height / zoom");
    expect(call).toBeGreaterThan(src.indexOf("this.updateRushMarkers(host.alpha, camX, camY)"));
  });
});
