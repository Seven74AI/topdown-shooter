import { beforeEach, describe, expect, it, vi } from "vitest";
import { BUILD_GRID_M, DOWNTOWN_MAP, TICK_DT_S, addBuildingAt, addPlayer, buildingCentreX, buildingCentreY, createWorld, killZombie, lightsOf, loadBalance, setForcedBlackout, spawnZombie, startBuild, step, type Building, type SimEvent, type World } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
const sounds: unknown[][] = [];
const loops: { x: number; y: number; on: boolean }[] = [];
vi.mock("../audio/placeholderSfx", () => ({
  playSfx: () => {},
  playSfxAt: (...a: unknown[]) => void sounds.push(a),
  playWeaponReload: () => false,
  startLinemanLoop: (x: number, y: number) => {
    const l = { x, y, on: true };
    loops.push(l);
    return { move: (mx: number, my: number) => void Object.assign(l, { x: mx, y: my }), stop: () => void (l.on = false) };
  },
}));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { FloodlightView } from "./FloodlightView";
import { LINE, LINE_RING_DEPTH, LinemanView } from "./LinemanView";
import { ZombieView } from "./ZombieView";
import { DEATH_PAGE_S, END_AT, endDarkS } from "./city/linemanArt";
import { LINEMAN_PICS } from "./city/newZombieFrames";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";
import { PLAN } from "./newZombiePlan";
import { POWER, PowerLook, dying, waking } from "./powerLook";
import { deathAt, deathEndS, newSample, settledS } from "./zombieAnimPlan";

const balance = loadBalance();
const L = balance.zombies.types.lineman!;
const R = L.drain!.radiusM;
const OFF = L.drain!.offS;
beforeEach(() => {
  sounds.length = loops.length = 0;
  clearCharCacheForTests();
  for (const type of ["lineman", "walker"] as const)
    for (const v of [0, 1, 2, 3]) {
      setLoopReadyForTests(type, v);
      for (const f of ANIM_FRAMES[type]) setCharReadyForTests(animFrame(type, v, f.key));
    }
});

/** A Lineman (or a Walker in his place) in the open, the rules running but nobody walking, and the views wired as the scene wires them. */
function stage(type: "lineman" | "walker" = "lineman") {
  const fs = fakeScene();
  const time = { now: 1000 };
  const view = { x: 0, y: 0, width: 200, height: 200, right: 200, bottom: 200, contains: () => true };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: view } } });
  const w: World = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  addPlayer(w, "p0", 60, 60);
  w.run.phase = "wave";
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  const zv = new ZombieView(fs.scene as never, balance, w.zombies.capacity, true);
  const v = new LinemanView(fs.scene as never, w);
  const flood = new FloodlightView(fs.scene as never, balance);
  zv.feeds = v.feeds;
  flood.power = v.power;
  const id = spawnZombie(w, type, 20, 20, true);
  w.zombies.hp[id] = 1e6;
  let fog: (x: number, y: number) => number = () => 1;
  /** One tick of the rules and one frame. */
  const frame = (n = 1, live = true, ms = 50): void => {
    for (let i = 0; i < n; i++) {
      step(w, TICK_DT_S);
      for (const e of ev.splice(0)) v.handle(e, w);
      time.now += Math.min(ms, 100);
      v.tick(w, 1, ms / 1000);
      zv.update(w, 1);
      flood.update(w, 0, 0, 200, 200);
      v.draw(w, (x, y) => fog(x, y), live);
    }
  };
  const move = (o: number, x: number, y: number): void => {
    w.zombies.x[o] = w.zombies.prevX[o] = x;
    w.zombies.y[o] = w.zombies.prevY[o] = y;
  };
  return {
    w, id, v, zv, fs, frame, move, flood,
    put: (what: string, d: number): Building => {
      const b = addBuildingAt(w, { id: w.buildings.nextId, type: what, ownerId: "p0", gx: 20 / BUILD_GRID_M, gy: 20 / BUILD_GRID_M, rot: 0, hp: 100 })!;
      move(id, buildingCentreX(b) + d, buildingCentreY(b));
      return b;
    },
    setFog: (f: typeof fog) => void (fog = f),
    picture: (o = id) => (zv as unknown as { images: FakeObject[] }).images[o]?.frame ?? "",
    rings: () => fs.objects.filter((o) => o.visible && o.depth === LINE_RING_DEPTH),
    pools: () => (flood as unknown as { pool: FakeObject[] }).pool.filter((o) => o.visible),
    heard: (cue: string) => sounds.filter((s) => s[0] === cue).length,
  };
}

describe("Story 15.6: the stutter", () => {
  it("is the page's: 0.35 s to dark, 0.28 s back; the barrel sinks and rises", () => {
    expect([0, 0.08, 0.15, 0.22, 0.29, 5].map(dying)).toEqual([0.25, 0.8, 0.1, 0.55, 0, 0]);
    expect([0, 0.08, 0.15, 0.22, 0.29, 5].map(waking)).toEqual([0.5, 0.1, 0.75, 0.3, 1, 1]);
    expect(POWER.dyingS).toBeCloseTo(0.35, 6);
  });
  it("a machine first seen off is dark at once; a frame of an app switch skips no stutter; one that is gone is forgotten", () => {
    const s = stage("walker");
    const b = s.put("floodlight", 30);
    const p = new PowerLook();
    b.off = { ticks: 9, by: -1, gen: 0, x: 0, y: 0 };
    p.update(s.w, 0.016);
    expect([p.level(b.id), p.sunk(b.id), p.isOff(b.id)]).toEqual([0, 1, true]);
    b.off = null;
    p.update(s.w, 0);
    expect(p.level(b.id)).toBe(0.5);
    p.update(s.w, 60);
    expect(p.level(b.id)).toBe(0.1);
    b.off = { ticks: 9, by: -1, gen: 0, x: 0, y: 0 };
    p.update(s.w, 0.016);
    expect(p.isOff(b.id)).toBe(true);
    s.w.buildings.list.length = 0;
    p.update(s.w, 0.016);
    expect(p.isOff(b.id)).toBe(false);
  });
});

describe("Story 15.6: feeding", () => {
  for (const machine of ["auto_turret", "smart_turret", "floodlight"])
    it(`${machine}: his arms are out and his ring shows within ${R} m, as the rule says; not a step further, not for a med station`, () => {
      for (const [what, d, feeds] of [[machine, R - 0.01, true], [machine, R + 0.01, false], ["med_station", 1, false], ["spike_trap", 1, false]] as const) {
        const s = stage();
        const b = s.put(what, d);
        s.frame(8);
        expect(b.off !== null, `${what} ${d}`).toBe(feeds);
        expect(s.v.feeds(s.id), `${what} ${d}`).toBe(feeds);
        expect(s.picture().includes("drain"), `${what} ${d}`).toBe(feeds);
        expect(s.rings()).toHaveLength(feeds ? 1 : 0);
      }
    });
  it("the ring is quiet, stays round him, goes with him, and is no Walker's; between waves nobody feeds", () => {
    const s = stage();
    const b = s.put("floodlight", 2);
    s.frame(8);
    const ring = s.rings()[0]!;
    expect([ring.x, ring.y, ring.alpha]).toEqual([buildingCentreX(b) + 2, buildingCentreY(b), 1]); // its lines are drawn at 0.22
    expect(ring.lineAlpha).toBe(LINE.ring.alpha);
    killZombie(s.w, s.id, "p0", "pistol");
    s.frame(6);
    expect(s.rings()).toHaveLength(0);
    const w = stage("walker");
    w.put("floodlight", 2);
    w.frame(8);
    expect(w.rings()).toHaveLength(0);
    const t = stage();
    t.put("floodlight", 2);
    t.w.run.phase = "build";
    t.v.tick(t.w, 1, 0.05);
    expect(t.v.feeds(t.id)).toBe(false);
  });
  it("the ring and the flash are not told through the fog", () => {
    const s = stage();
    s.setFog(() => 0);
    s.put("floodlight", 2);
    s.frame(3);
    expect([s.rings().length, s.v.drawn.flashes]).toEqual([0, 0]);
  });
});

describe("Story 15.6: the flash", () => {
  it("runs from the machine to him as it goes off, follows him, and is gone after 0.35 s; back again when the machine returns", () => {
    const s = stage();
    const b = s.put("auto_turret", 3);
    s.frame();
    expect(s.v.drawn.flashes).toBe(1);
    const g = (s.v as unknown as { sparks: FakeObject }).sparks;
    expect(g.line[0]).toEqual([buildingCentreX(b), buildingCentreY(b)].map(Math.fround));
    expect(g.line.at(-1)).toEqual([buildingCentreX(b) + 3, buildingCentreY(b)].map(Math.fround));
    s.move(s.id, buildingCentreX(b) + 3, buildingCentreY(b) + 1);
    s.frame();
    expect(g.line.at(-1)![1]).toBeCloseTo(buildingCentreY(b) + 1, 4);
    s.frame(8);
    expect(s.v.drawn.flashes).toBe(0);
    killZombie(s.w, s.id, "p0", "pistol");
    let at = 0;
    for (let i = 1; i <= 60 && at === 0; i++) {
      s.frame();
      if (s.v.drawn.flashes > 0) at = i;
    }
    expect(at * TICK_DT_S).toBeCloseTo(OFF, 1);
    expect(b.off).toBeNull();
    expect(g.line.at(-1)![1]).toBeCloseTo(buildingCentreY(b) + 1, 4); // from where he fell
  });
  it("one group of machines is heard once; a late event neither flashes nor sounds; nothing is heard while the run stands still", () => {
    const s = stage();
    for (let i = 0; i < 6; i++) addBuildingAt(s.w, { id: 100 + i, type: "auto_turret", ownerId: "p0", gx: (18 + i) / BUILD_GRID_M, gy: 21 / BUILD_GRID_M, rot: 0, hp: 100 });
    s.frame();
    expect(s.v.drawn.flashes).toBe(6);
    s.frame(5);
    expect(s.heard("machine_off")).toBe(1);
    const t = stage();
    const b = t.put("auto_turret", 30);
    sounds.length = 0;
    t.v.handle({ type: "machine.off", buildingId: b.id, zombieId: t.id, x: 1, y: 1, ageS: 2 }, t.w);
    t.frame();
    expect([t.v.drawn.flashes, t.heard("machine_off")]).toEqual([0, 0]);
    t.v.handle({ type: "machine.off", buildingId: b.id, zombieId: t.id, x: 1, y: 1 }, t.w);
    t.frame(1, false);
    expect([t.v.drawn.flashes, t.heard("machine_off")]).toEqual([1, 0]);
  });
  it("he dies in the flash and another zombie takes his slot: the flash stays where he fell, and a Lineman there gets his own ring", () => {
    const s = stage();
    const b = s.put("auto_turret", 3);
    s.frame(5);
    const ring = (): number => (s.v as unknown as { slots: { id: number; gen: number; ring: number }[] }).slots.find((o) => o.id === s.id && o.gen === s.w.zombies.generation[s.id])?.ring ?? 0;
    expect(ring()).toBe(1);
    killZombie(s.w, s.id, "p0", "pistol");
    // the phone may skip the ticks between: the same slot, the next generation
    s.w.zombies.freedAtTick.fill(-1e6);
    s.v.handle({ type: "machine.off", buildingId: b.id, zombieId: s.id, x: buildingCentreX(b) + 3, y: buildingCentreY(b) }, { ...s.w, zombies: { ...s.w.zombies, generation: s.w.zombies.generation.slice() } } as World);
    expect(spawnZombie(s.w, "lineman", 60, 60, true)).toBe(s.id);
    s.frame();
    const g = (s.v as unknown as { sparks: FakeObject }).sparks;
    expect(s.v.drawn.flashes).toBe(2); // the first is not over yet; the later one is drawn last
    expect(g.line.at(-1)![0]).toBeCloseTo(buildingCentreX(b) + 3, 4);
    expect(ring()).toBe(0);
  });
  it("two groups a moment apart: one sound; a second later: another", () => {
    const s = stage();
    const b = s.put("auto_turret", 30);
    s.frame(25);
    const off = (): void => s.v.handle({ type: "machine.off", buildingId: b.id, zombieId: s.id, x: 1, y: 1 }, s.w);
    for (const [wait, heard] of [[0, 1], [5, 1], [16, 2]] as const) {
      s.frame(wait);
      off();
      s.frame();
      expect(s.heard("machine_off"), `${wait}`).toBe(heard);
    }
  });
  it("his hit: a spark in front of him; a Walker's none", () => {
    const s = stage();
    s.frame(3);
    const ix = s.zv.drawnTypeIx(s.id);
    s.v.strike(s.id, ix, s.zv);
    s.v.draw(s.w, () => 1, true);
    expect(s.v.drawn.hits).toBe(1);
    s.zv.strike(s.id);
    s.frame(2);
    expect(s.picture()).toContain("strike");
    s.frame(5);
    expect(s.v.drawn.hits).toBe(0);
    s.v.strike(s.id, ix + 1, s.zv);
    s.v.draw(s.w, () => 1, true);
    expect(s.v.drawn.hits).toBe(0);
  });
});

describe("Story 15.6: his hum", () => {
  it("one per Lineman, moves with him, ends with him, with a pause and with the scene; none for a Walker", () => {
    const s = stage();
    s.frame(2);
    expect(loops).toHaveLength(1);
    s.move(s.id, 24, 21);
    s.frame();
    expect(loops[0]).toEqual({ x: 24, y: 21, on: true });
    s.frame(1, false);
    expect(loops[0]!.on).toBe(false);
    s.frame();
    expect(loops.filter((l) => l.on)).toHaveLength(1);
    killZombie(s.w, s.id, "p0", "pistol");
    s.frame();
    expect(loops.filter((l) => l.on)).toHaveLength(0);
    spawnZombie(s.w, "lineman", 20, 20, true);
    s.frame();
    expect(loops.filter((l) => l.on)).toHaveLength(1);
    s.v.destroy();
    expect(loops.filter((l) => l.on)).toHaveLength(0);
    loops.length = 0;
    stage("walker").frame(3);
    expect(loops).toHaveLength(0);
    const f = stage();
    f.setFog(() => 0);
    f.frame(3);
    expect(loops).toHaveLength(0);
  });
});

describe("Story 15.6: the floodlight's pool", () => {
  it("stutters as the lamp dies, though the rules' list has lost it at once; and as it comes back; a Walker changes nothing", () => {
    const s = stage();
    s.put("floodlight", 30);
    s.frame(2);
    const full = s.pools()[0]!.alpha;
    expect(full).toBeGreaterThan(0);
    const b = s.w.buildings.list[0]!;
    s.move(s.id, buildingCentreX(b) + 2, buildingCentreY(b));
    const seen: number[] = [];
    for (let i = 0; i < 10; i++) {
      s.frame();
      expect(lightsOf(s.w).filter((l) => l.kind === "floodlight")).toHaveLength(0);
      seen.push((s.pools()[0]?.alpha ?? 0) / full);
    }
    expect(new Set(seen.slice(0, 7).map((x) => Math.round(x * 100))).size).toBeGreaterThan(2);
    expect(seen.slice(7)).toEqual([0, 0, 0]);
    startBuild(s.w);
    const back: number[] = [];
    for (let i = 0; i < 8; i++) {
      s.frame();
      back.push((s.pools()[0]?.alpha ?? 0) / full);
    }
    expect(back[0]).toBeLessThan(1);
    expect(back.at(-1)).toBe(1);
    const c = stage("walker");
    c.put("floodlight", 2);
    c.frame(4);
    expect(c.pools()[0]!.alpha).toBe(full);
  });
  it("a dying lamp off screen draws no pool, and one that dies beside a lit one adds none", () => {
    const s = stage();
    const b = s.put("floodlight", 30);
    s.frame();
    s.move(s.id, buildingCentreX(b) + 2, buildingCentreY(b));
    s.frame();
    expect(b.off).not.toBeNull();
    expect(s.pools()).toHaveLength(1); // dying
    s.flood.update(s.w, 100, 100, 20, 20);
    expect(s.pools()).toHaveLength(0);
    const near = addBuildingAt(s.w, { id: 50, type: "floodlight", ownerId: "p0", gx: 24, gy: 20 / BUILD_GRID_M, rot: 0, hp: 100 });
    const lit = addBuildingAt(s.w, { id: 51, type: "floodlight", ownerId: "p0", gx: 22 / BUILD_GRID_M, gy: 20 / BUILD_GRID_M, rot: 0, hp: 100 });
    expect([near === null, lit === null]).toEqual([false, false]);
    s.w.buildings.version++;
    s.flood.update(s.w, 0, 0, 200, 200);
    const merge = balance.controls.fx.floodLightMergeM;
    const p = s.pools();
    for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) expect(Math.hypot(p[a]!.x - p[b]!.x, p[a]!.y - p[b]!.y)).toBeGreaterThanOrEqual(merge);
  });
  it("in a blackout the light is gone, and there again, in the same moment as in the rules", () => {
    const s = stage();
    setForcedBlackout(s.w, 20);
    s.put("floodlight", 30);
    s.frame(2);
    expect(s.pools()).toHaveLength(1);
    const full = s.pools()[0]!.alpha;
    const b = s.w.buildings.list[0]!;
    s.move(s.id, buildingCentreX(b) + 2, buildingCentreY(b));
    s.frame();
    expect([lightsOf(s.w).filter((l) => l.kind === "floodlight").length, s.pools().length]).toEqual([0, 0]);
    killZombie(s.w, s.id, "p0", "pistol");
    for (let i = 0; i < 60; i++) {
      s.frame();
      const on = lightsOf(s.w).some((l) => l.kind === "floodlight");
      expect(s.pools().map((p) => p.alpha)).toEqual(on ? [full] : []);
    }
    expect(s.pools()).toHaveLength(1);
  });
});

describe("Story 15.6: his death is the countdown of the machines", () => {
  it("the last bare end goes dark exactly `drain.offS` after he dies, and his body stays until then", () => {
    expect(PLAN.lineman.darkS).toBe(OFF);
    expect(DEATH_PAGE_S).toBe(OFF);
    expect(PLAN.lineman.loopS).toBeCloseTo(1.1 / L.speedMps, 2);
    const s = newSample();
    /** How many bare ends are still lit in the picture that shows most, `t` s after his death. */
    const lit = (t: number): number => {
      expect(deathAt("lineman", t, s)).toBe(true);
      const ix = s.b >= -1 && s.w > 0.5 ? s.b : s.a;
      const p = LINEMAN_PICS[ix];
      if (!p) return END_AT.length;
      return END_AT.filter((e) => p.k * DEATH_PAGE_S < endDarkS(e)).length;
    };
    const n: number[] = [];
    for (let t = 0; t < OFF + 0.2; t += 0.01) n.push(lit(t));
    expect(n.lastIndexOf(1) * 0.01).toBeCloseTo(OFF - 0.01, 6);
    expect(n.at(-1)).toBe(0);
    for (let i = 1; i < n.length; i++) expect(n[i] as number).toBeLessThanOrEqual(n[i - 1] as number);
    deathAt("lineman", OFF - 0.01, s);
    expect(s.alpha).toBe(1);
    expect(deathEndS("lineman")).toBeCloseTo(OFF + 0.4, 6);
    expect(settledS("lineman")).toBe(OFF);
    deathAt("walker", 1, s);
    expect(s.alpha).toBeLessThan(1);
    expect(settledS("walker")).toBeLessThan(1);
  });
});
