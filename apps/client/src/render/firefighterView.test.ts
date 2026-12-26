import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, addPlayer, applyDecayStage, coldOnWay, createWorld, killZombie, loadBalance, molotovConeAt, spawnZombie, type SimEvent, type World } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
const sounds: unknown[][] = [];
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: (...a: unknown[]) => void sounds.push(a), playWeaponReload: () => false }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { FirefighterView, MIST_DEPTH } from "./FirefighterView";
import { ZombieView } from "./ZombieView";
import { ColdAir, coldStatsOf } from "./coldAir";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";
import { FIREFIGHTER_PICS } from "./city/newZombieFrames";
import { backhandAt, newPoseSample } from "./newZombiePlan";
import { MIST, mistAlpha, mistPuff, mistReach } from "./firefighterPlan";
import type { MolotovZoneDraw } from "./molotovFx";
import gameScene from "../scenes/GameScene.ts?raw";

const balance = loadBalance();
const R = balance.zombies.types.firefighter!.cold!.radiusM;
beforeEach(() => {
  sounds.length = 0;
  clearCharCacheForTests();
  for (const type of ["firefighter", "walker"] as const)
    for (const v of [0, 1, 2, 3]) {
      setLoopReadyForTests(type, v);
      for (const f of ANIM_FRAMES[type]) setCharReadyForTests(animFrame(type, v, f.key));
    }
});

/** A World with one Firefighter in the open and the two views over it, wired as the scene wires them. */
function stage(low = false) {
  const fs = fakeScene();
  const time = { now: 1000 };
  const view = { x: 0, y: 0, width: 200, height: 200, right: 200, bottom: 200, contains: () => true };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: view } } });
  const images: FakeObject[] = [];
  const w: World = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  addPlayer(w, "p0", 25, 20);
  w.run.phase = "wave";
  const zv = new ZombieView(fs.scene as never, balance, w.zombies.capacity, true);
  const add = (fs.scene as unknown as { add: Record<string, (...a: unknown[]) => FakeObject> }).add;
  const real = add.image as (...a: unknown[]) => FakeObject;
  add.image = (...a) => {
    const o = real.apply(add, a);
    images.push(o);
    return o;
  };
  const molotovs: MolotovZoneDraw[] = [];
  const v = new FirefighterView(fs.scene as never, w, molotovs, low);
  zv.fireNear = v.fireNear;
  const id = spawnZombie(w, "firefighter", 20, 20, true);
  let fog = 1;
  const frame = (ms = 50, live = true, events: SimEvent[] = []): void => {
    for (const e of events) v.handle(e, w);
    time.now += Math.min(ms, 100);
    v.tick(w, 1, ms / 1000);
    zv.update(w, 1);
    v.draw(w, () => fog, 0, 0, 200, 200, live);
  };
  const z = w.zombies;
  return {
    w, z, id, v, zv, frame, molotovs,
    burn: (dx: number): number => {
      const o = spawnZombie(w, "walker", 20 + dx, 20, true);
      z.igniteTicks[o] = 40;
      return o;
    },
    mist: () => images.filter((i) => i.visible && i.depth === MIST_DEPTH),
    setFog: (f: number) => void (fog = f),
    picture: () => (zv as unknown as { images: FakeObject[] }).images[id]?.frame ?? "",
    heard: (cue: string) => sounds.filter((s) => s[0] === cue).length,
  };
}
type Stage = ReturnType<typeof stage>;
const reachOf = (s: Stage): number => Math.max(...s.mist().map((i) => Math.hypot(i.x - 20, i.y - 20)));

describe("Story 15.5: the mist", () => {
  it("none until fire comes near; then it rolls out to where fire ends in 0.8 s, thin and grey, and stays after the fire", () => {
    const s = stage();
    s.frame();
    expect(s.mist()).toHaveLength(0);
    const o = s.burn(R - 0.1);
    s.frame();
    s.frame();
    const early = reachOf(s);
    for (let i = 0; i < 17; i++) s.frame();
    expect(early).toBeLessThan(1);
    expect(s.mist()).toHaveLength(MIST.puffs);
    expect(reachOf(s)).toBeGreaterThan(R - MIST.rimM - 0.15);
    expect(reachOf(s)).toBeLessThanOrEqual(R - MIST.rimM + 0.15);
    expect(Math.max(...s.mist().map((i) => i.alpha))).toBeLessThanOrEqual(0.1);
    s.z.igniteTicks[o] = 0;
    for (let i = 0; i < 40; i++) s.frame();
    expect(s.mist()).toHaveLength(MIST.puffs);
  });
  it("never a white ball at his feet: at no moment thicker anywhere than when it is out", () => {
    const s = stage();
    s.burn(1);
    /** The most puffs' alpha one over the other at a point (a puff is a soft disc: its middle half counts). */
    const thick = (): number => {
      const l = s.mist();
      let most = 0;
      for (let x = 17; x <= 23; x += 0.25) for (let y = 17; y <= 23; y += 0.25) most = Math.max(most, l.reduce((n, i) => n + (Math.hypot(i.x - x, i.y - y) < i.displayWidth / 4 ? i.alpha : 0), 0));
      return most;
    };
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) {
      s.frame(33);
      seen.push(thick());
    }
    const out = seen.at(-1) as number;
    expect(out).toBeGreaterThan(0.1);
    expect(Math.max(...seen)).toBeLessThan(out * 1.35);
  });
  /** The share of the street the drawn mist hides at its thickest point: every puff over the other, each the FX dust disc (`spriteAtlas`). */
  const hidden = (s: Stage): number => {
    const disc = (q: number): number => (q >= 1 ? 0 : q < 0.55 ? 0.9 - (0.5 * q) / 0.55 : (0.4 * (1 - q)) / 0.45);
    const l = s.mist();
    let most = 0;
    for (let x = 17; x <= 24; x += 0.25) for (let y = 17; y <= 23; y += 0.25) most = Math.max(most, 1 - l.reduce((k, i) => k * (1 - i.alpha * disc((2 * Math.hypot(i.x - x, i.y - y)) / i.displayWidth)), 1));
    return most;
  };
  const FIRES: Record<string, (s: Stage) => void> = {
    "a burning zombie": (s) => void s.burn(1),
    "a car fire": (s) => void s.w.decay.fires.push({ index: 0, name: "car", x: 22, y: 20, radiusM: 1 } as never),
    "a jet": (s) => {
      s.frame();
      s.v.cold.jet.fill(1, 0, s.v.cold.n); // in each one's cold air
    },
    "a molotov": (s) => void s.molotovs.push({ id: 1, x: 21, y: 20, dirX: 1, dirY: 0, k: 1, clipM: 9, cone: molotovConeAt(balance, 2) } as never),
  };
  it.each(Object.keys(FIRES).flatMap((f) => [[f, 1], [f, 2]] as const))("%s, %i Firefighter(s): at no moment is a fifth of the street hidden per Firefighter", (fire, n) => {
    const s = stage();
    if (n === 2) spawnZombie(s.w, "firefighter", 21, 20, true);
    (FIRES[fire] as (s: Stage) => void)(s);
    let most = 0;
    for (let i = 0; i < 50; i++) {
      s.frame(33);
      most = Math.max(most, hidden(s));
    }
    expect(s.mist()).toHaveLength(n * MIST.puffs);
    expect(most).toBeGreaterThan(0.1);
    expect(most).toBeLessThan(0.2 * n);
  });
  it("a burning zombie just outside brings none (control for the one inside)", () => {
    const s = stage();
    s.burn(R + 0.1);
    for (let i = 0; i < 20; i++) s.frame();
    expect(s.mist()).toHaveLength(0);
    expect(s.picture()).not.toContain("smother");
  });
  it("it goes with him: gone 0.8 s after he fell, and the cold air at once", () => {
    const s = stage();
    s.burn(1);
    for (let i = 0; i < 20; i++) s.frame();
    expect(s.v.cold.has(20 + R - 0.01, 20)).toBe(true);
    killZombie(s.w, s.id, "p0", "pistol");
    s.frame();
    expect(s.v.cold.n).toBe(0);
    const a = Math.max(...s.mist().map((i) => i.alpha));
    s.frame(400 / 4);
    for (let i = 0; i < 4; i++) s.frame(100);
    expect(Math.max(...s.mist().map((i) => i.alpha))).toBeLessThan(a * 0.6);
    for (let i = 0; i < 4; i++) s.frame(100);
    expect(s.mist()).toHaveLength(0);
  });
  it("out of my streamed view and back: his mist is there whole, at once; another zombie in his slot has none", () => {
    const s = stage();
    s.burn(1);
    for (let i = 0; i < 20; i++) s.frame();
    const ids = s.z.coldCount;
    s.z.coldCount = 0; // the mirror's list without him
    for (let i = 0; i < 30; i++) s.frame();
    expect(s.mist()).toHaveLength(0);
    s.z.igniteTicks.fill(0);
    s.z.coldCount = ids;
    s.frame();
    expect(reachOf(s)).toBeGreaterThan(R - MIST.rimM - 0.15);
    s.z.coldCount = 0;
    for (let i = 0; i < 30; i++) s.frame();
    s.z.coldCount = ids;
    s.z.generation[s.id] = (s.z.generation[s.id] as number) + 1;
    for (let i = 0; i < 20; i++) s.frame();
    expect(s.mist()).toHaveLength(0);
  });
  it("hidden with him by the fog; `?fx=low`: only the outer ring, where fire ends", () => {
    const s = stage();
    s.burn(1);
    for (let i = 0; i < 20; i++) s.frame();
    s.setFog(0);
    s.frame();
    expect(s.mist()).toHaveLength(0);
    const low = stage(true);
    low.burn(1);
    for (let i = 0; i < 20; i++) low.frame();
    expect(low.mist()).toHaveLength(MIST.puffs - MIST.edgeFrom);
    expect(Math.min(...low.mist().map((i) => Math.hypot(i.x - 20, i.y - 20)))).toBeGreaterThan(0.75 * R);
  });
  it("no puff over a roof", () => {
    const s = stage();
    const wall = s.w.obstacles.walls.find((q) => q.maxX - q.minX > 4 && q.maxY - q.minY > 4)!;
    s.z.x[s.id] = s.z.prevX[s.id] = wall.minX - 0.5;
    s.z.y[s.id] = s.z.prevY[s.id] = (wall.minY + wall.maxY) / 2;
    const o = s.burn(0);
    s.z.x[o] = s.z.prevX[o] = wall.minX - 1;
    s.z.y[o] = s.z.prevY[o] = s.z.y[s.id] as number;
    for (let i = 0; i < 20; i++) s.frame();
    expect(s.mist().length).toBeGreaterThan(10);
    expect(s.mist().length).toBeLessThan(MIST.puffs - 10);
    expect(s.mist().some((i) => i.x > wall.minX && i.x < wall.maxX && i.y > wall.minY && i.y < wall.maxY)).toBe(false);
  });
  it("a tab that slept 10 s moves it on by one frame only", () => {
    const s = stage();
    s.burn(1);
    s.frame();
    s.frame(10_000);
    expect(reachOf(s)).toBeLessThan(1);
  });
  it("the plan: the page's reach and alpha, its puffs where the page puts them", () => {
    expect([mistReach(0.4, 3), mistReach(2, 3)]).toEqual([1.5, 3]);
    expect([mistAlpha(0.15, 0), mistAlpha(1, 0), mistAlpha(1, 0.4), mistAlpha(1, 0.8)]).toEqual([0.5, 1, 0.5, 0]);
    // docs/art/new-zombies/src/z/firefighter.ts › mist, i = 5 at t = 2.5, r = 3
    const h1 = (n: number): number => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    const q = 5 * 2.39996, d = (3 - 0.35) * Math.sqrt(5.5 / 64), wd = 2.5 * 0.35 + 5;
    const p = { x: 0, y: 0, r: 0, a: 0 };
    mistPuff(5, 2.5, 1, 0, 3, 3, p);
    expect(p.x).toBeCloseTo(1 + Math.cos(q) * d + Math.sin(wd) * 0.1, 6);
    expect(p.y).toBeCloseTo(Math.sin(q) * d + Math.cos(wd * 1.3) * 0.1, 6);
    expect(p.r).toBeCloseTo(0.55 + 0.4 * h1(5), 5);
    expect(p.a).toBeCloseTo(0.05 + 0.05 * (d / 3), 6);
  });
});

describe("Story 15.5: his pictures", () => {
  it("fire near him: the tank blows while it is there and 0.4 s longer; then he walks on", () => {
    const s = stage();
    s.frame();
    expect(s.picture()).not.toContain("smother");
    const o = s.burn(1);
    for (let i = 0; i < 6; i++) s.frame();
    expect(s.picture()).toContain("smother");
    s.z.igniteTicks[o] = 0;
    for (let i = 0; i < 6; i++) s.frame();
    expect(s.picture()).toContain("smother");
    for (let i = 0; i < 10; i++) s.frame();
    expect(s.picture()).not.toContain("smother");
  });
  it("a car fire whose edge is in his cold air, a molotov that reaches into it, a jet that died in it: each brings the smother; just outside, none", () => {
    const near = (put: (s: Stage) => void): boolean => {
      const s = stage();
      s.frame();
      put(s);
      for (let i = 0; i < 6; i++) {
        s.frame();
        if (s.v.cold.n) put(s);
      }
      return s.picture().includes("smother");
    };
    const car = (gap: number) => (s: Stage): void => {
      applyDecayStage(s.w, 3, 0xffff, 0);
      const f = s.w.decay.fires[0]!;
      applyDecayStage(s.w, 3, 0xffff, ~(1 << f.index) >>> 0); // the only one that burns
      expect(s.w.decay.fires).toEqual([f]);
      s.z.x[s.id] = s.z.prevX[s.id] = f.x - f.radiusM - gap;
      s.z.y[s.id] = s.z.prevY[s.id] = f.y;
    };
    expect([near(car(R - 0.05)), near(car(R + 0.05))]).toEqual([true, false]);
    const cone = molotovConeAt(balance, 2)!;
    const zone = (gap: number) => (s: Stage): void => {
      if (s.molotovs.length === 0) s.molotovs.push({ x: 20 + gap + cone.reachEndM, y: 20, id: 1, item: 2, startS: 0, endS: 9, fadeS: 0.6, dirX: -1, dirY: 0, dir: Math.PI, clipM: cone.reachEndM, cone, k: 1, lightX: 0, lightY: 0, lightR: 1 });
    };
    expect([near(zone(R - 0.05)), near(zone(R + 0.2))]).toEqual([true, false]);
    expect(near((s) => void s.v.cold.jetDepth(25, 20, 20 + R - 0.1, 20))).toBe(true);
    expect(near((s) => void s.v.cold.jetDepth(25, 20, 20 + R + 0.1, 20))).toBe(false);
  });
  it("his backhand plays when his blow lands, also with fire near", () => {
    for (const fire of [false, true]) {
      const s = stage();
      if (fire) s.burn(1);
      for (let i = 0; i < 6; i++) s.frame();
      s.zv.strike(s.id);
      s.frame(150);
      s.frame(50);
      expect(s.picture(), `fire ${fire}`).toContain("strike");
      for (let i = 0; i < 15; i++) s.frame();
      expect(s.picture()).not.toContain("strike");
    }
  });
});

describe("Story 15.5: his sounds", () => {
  it("his backhand shows its four pictures in turn, none twice, each for at least a frame of a 30 fps phone", () => {
    const s = newPoseSample();
    const seen: string[] = [];
    const ms: Record<string, number> = {};
    for (let t = 0; backhandAt(t / 1000, s); t++) {
      const ix = s.b >= -1 && s.w > 0.5 ? s.b : s.a;
      const key = ix < 0 ? "walk" : (FIREFIGHTER_PICS[ix]?.key as string);
      if (seen.at(-1) !== key) seen.push(key);
      ms[key] = (ms[key] ?? 0) + 1;
    }
    expect(seen).toEqual(["walk", "strike1", "strike2", "strike3", "strike4", "walk"]);
    for (const k of seen.slice(1, 5)) expect(ms[k], k).toBeGreaterThanOrEqual(33);
  });

  it("he breathes every 3 to 5 s; silent while the run is not heard", () => {
    const s = stage();
    for (let i = 0; i < 1200; i++) s.frame(50);
    const n = s.heard("zombie_firefighter_breath");
    expect(n).toBeGreaterThanOrEqual(12);
    expect(n).toBeLessThanOrEqual(20);
    for (let i = 0; i < 400; i++) s.frame(50, false);
    expect(s.heard("zombie_firefighter_breath")).toBe(n);
  });
  it("one hiss a second at most for what goes out: a zombie, a car fire, a molotov; none for old news or a zombie that burns out elsewhere", () => {
    const s = stage();
    applyDecayStage(s.w, 3, 0xffff, 0);
    const f = s.w.decay.fires[0]!;
    const a = s.burn(1);
    const far = s.burn(R + 5);
    s.frame();
    s.z.igniteTicks[far] = 0;
    s.frame();
    expect(s.heard("fire_doused")).toBe(0);
    s.z.igniteTicks[a] = 0;
    s.frame(50, true, [{ type: "fire.doused", index: f.index }]);
    s.frame(50, true, [{ type: "fire.doused", index: f.index }]);
    expect(s.heard("fire_doused")).toBe(1);
    for (let i = 0; i < 20; i++) s.frame();
    s.frame(50, true, [{ type: "fire.doused", index: f.index, ageS: 3 }]);
    expect(s.heard("fire_doused")).toBe(1);
    s.frame(50, true, [{ type: "fire.doused", index: f.index }]);
    expect(sounds.filter((q) => q[0] === "fire_doused").at(-1)).toEqual(["fire_doused", f.x, f.y]);
    for (let i = 0; i < 20; i++) s.frame();
    s.molotovs.push({ id: 7, cone: null, lightX: 3, lightY: 4 } as MolotovZoneDraw);
    s.frame(50, true, [{ type: "molotov.doused", zoneId: 8 }]);
    expect(s.heard("fire_doused")).toBe(2);
    s.frame(50, true, [{ type: "molotov.doused", zoneId: 7 }]);
    expect(sounds.at(-1)).toEqual(["fire_doused", 3, 4]);
  });
});

describe("Story 15.5: what is not on, or not for me", () => {
  it("a zombie that burnt out while no Firefighter lived makes no hiss when the next one comes", () => {
    const s = stage();
    const o = s.burn(1);
    s.frame();
    const n = s.z.coldCount;
    s.z.coldCount = 0; // none lives (or is streamed) now
    s.frame();
    s.z.igniteTicks[o] = 0;
    for (let i = 0; i < 5; i++) s.frame();
    s.z.coldCount = n;
    for (let i = 0; i < 5; i++) s.frame();
    expect(s.heard("fire_doused")).toBe(0);
    s.z.igniteTicks[o] = 40;
    s.frame();
    s.z.igniteTicks[o] = 0;
    s.frame();
    expect(s.heard("fire_doused")).toBe(1);
  });
  it("no hiss while the run is not heard, nor later for what went out then", () => {
    const s = stage();
    const o = s.burn(1);
    s.frame();
    s.z.igniteTicks[o] = 0;
    s.frame(50, false);
    for (let i = 0; i < 5; i++) s.frame();
    expect(s.heard("fire_doused")).toBe(0);
  });
  it("mist off my screen is not drawn, also when it was", () => {
    const s = stage();
    s.burn(1);
    for (let i = 0; i < 20; i++) s.frame();
    expect(s.mist().length).toBe(MIST.puffs);
    s.v.draw(s.w, () => 1, 30, 0, 40, 40, true);
    expect(s.mist()).toHaveLength(0);
    s.v.draw(s.w, () => 1, 23.5, 0, 40, 40, true); // its edge reaches in
    expect(s.mist().length).toBe(MIST.puffs);
  });
  it("online, a nameless kill in a fire is a burnt death for a Walker, never for a Firefighter", () => {
    const s = stage();
    const o = spawnZombie(s.w, "walker", 22, 20, true);
    s.frame();
    for (const id of [s.id, o]) s.zv.fireKill(id, "", s.z.x[id] as number, 20, () => true);
    expect([s.zv.burnt(s.id, ""), s.zv.burnt(o, "")]).toEqual([false, true]);
  });
});

describe("Story 15.5: the cold air on my screen", () => {
  it("a ray's reach is where stepping along it first finds the cold; two circles that overlap", () => {
    const c = new ColdAir();
    c.add(5, 0, 3);
    c.add(8, 1, 3);
    for (let deg = 0; deg < 360; deg += 1.7) {
      const dx = Math.cos((deg * Math.PI) / 180);
      const dy = Math.sin((deg * Math.PI) / 180);
      let d = 0;
      while (d < 12 && !c.has(dx * d, dy * d)) d += 0.001;
      expect(Math.abs(c.reach(0, 0, dx, dy, 12) - d), `${deg}°`).toBeLessThan(0.03);
    }
    expect(c.reach(5, 1, 1, 0, 6)).toBe(0);
    expect(c.jetDepth(0, 0, 5, 0)).toBeCloseTo(3, 5);
    expect(c.jetDepth(0, 0, 13, 0)).toBeCloseTo(11, 5); // behind them: still past the edge
    expect(c.jetDepth(5, 1, 7, 1)).toBeCloseTo(2, 5); // from inside
    expect([...c.jet.slice(0, 2)]).toEqual([1, 0]);
    expect(c.jetDepth(0, 0, 1.9, 0)).toBe(0);
    expect(c.jetDepth(0, 0, -9, 0)).toBe(0);
    expect(coldStatsOf(balance)?.radiusM).toBe(R);
  });
  it("a flame is drawn exactly where the simulation still burns: over a whole street, from outside and from inside", () => {
    const w = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    const c = new ColdAir();
    for (const [x, y] of [[14, 16], [11.5, 21]] as const) {
      spawnZombie(w, "firefighter", x, y);
      c.add(x, y, R);
    }
    const seen = [0, 0];
    for (const [ox, oy] of [[10, 16], [10.7, 18.1], [13, 15]] as const)
      for (let x = 4; x < 24; x += 0.23)
        for (let y = 8; y < 28; y += 0.23) {
          const cold = coldOnWay(w, ox, oy, x, y);
          expect(c.jetDepth(ox, oy, x, y) > 0, `${ox},${oy} to ${x},${y}`).toBe(cold);
          seen[cold ? 1 : 0]!++;
        }
    expect(Math.min(...seen)).toBeGreaterThan(1000);
  });
});

describe("Story 15.5: the scene hands the one cold air on", () => {
  it("to the flames when it is made, to the darkness every frame before the plan", () => {
    expect(gameScene).toMatch(/this\.flameView\.cold = this\.firefighterView\.cold;/);
    // one place sets it, before the TV's views (Story 16.5: `paintView` plans with the same inputs) and before a phone's plan
    const set = gameScene.indexOf("inp.cold = this.firefighterView?.cold ?? null;");
    const tv = gameScene.indexOf("this.paintView(WHOLE_SCREEN", set);
    const phone = gameScene.indexOf("planDarkness(plan, world, inp);", set);
    expect(set).toBeGreaterThan(0);
    expect([tv > set, phone > tv]).toEqual([true, true]);
    expect(gameScene.slice(set, phone)).toMatch(/const inp = this\.darkInputs;/);
    expect(gameScene).toMatch(/paintView = [\s\S]*?const inp = this\.darkInputs;[\s\S]*?planDarkness\(plan, world, inp\);/);
  });
});
