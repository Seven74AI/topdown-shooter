import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("phaser", () => ({ default: {}, BlendModes: { NORMAL: 0, ADD: 1 }, TintModes: { MULTIPLY: 0 } }));
const city = vi.hoisted(() => ({ busy: false }));
vi.mock("./city/bakesBusy", () => ({ cityBakesBusy: () => city.busy }));
import { killZombie, BUILD_GRID_M, ZOMBIE_STATE, TICK_DT_S, addBuildingAt, addPlayer, buildingCentreX, buildingCentreY, createWorld, damageBuilding, loadBalance, removeBuilding, setBuildingType, spawnZombie, startBuild, startWave, step, type Building, type SimEvent, type World } from "@topdown/shared";
import type * as PhaserNs from "phaser";
import { FX_BAND_REPAIR, FX_BAND_UPGRADE, FX_BRASS, FX_STEEL, FX_WOOD, TURRET_FX_KEY, setTurretBakeForTests, type TurretBake } from "./city/turretBake";
import { PLAIN_KEY, TURRET_SHEETS, plainFrames, turretSheetSpec, type TurretSheetCode } from "./city/turretFrames";
import { DOTS_DEPTH } from "./PlaceFxView";
import { TurretView, type TurretContext } from "./TurretView";
import { StubScene, nodeCanvas, type StubImage } from "./objectiveView.testkit";
import { TURRET, lookOf, partOf } from "./turretPlan";
import { POWER, PowerLook } from "./powerLook";

/** Story 14.6: what `TurretView` shows, with the real rules under it and stand-in sheets (the drawings: `turretArt.raster.test.ts`). */
const balance = loadBalance();
const noop = (): void => {};
const FRAME = 1 / 60;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const STEP = (Math.PI * 2) / TURRET.angles;

let ready: Set<TurretSheetCode>;
let asked: Set<TurretSheetCode>;
let scene: StubScene;
const rect = (name: string): [string, { x: number; y: number; w: number; h: number }] => [name, { x: 0, y: 0, w: 8, h: 8 }];
beforeEach(() => {
  city.busy = false;
  scene = new StubScene();
  const canvas = nodeCanvas(8, 8);
  scene.tex.set(PLAIN_KEY, { canvas, frames: new Map(plainFrames().map((f) => rect(f.name))) });
  scene.tex.set(TURRET_FX_KEY, { canvas, frames: new Map([FX_BRASS, FX_STEEL, FX_WOOD, FX_BAND_REPAIR, FX_BAND_UPGRADE].map(rect)) });
  for (const c of TURRET_SHEETS) {
    const s = turretSheetSpec(c);
    scene.tex.set(s.key, { canvas, frames: s.frames });
  }
  ready = new Set(TURRET_SHEETS);
  asked = new Set();
  setTurretBakeForTests({ request: (c: TurretSheetCode) => asked.add(c), pump: () => false, sheets: { get: (c: TurretSheetCode) => ({ ready: ready.has(c) }) } } as unknown as TurretBake);
});

const seenIn = (key: RegExp): StubImage[] => [...scene.top].filter((i) => i.visible && key.test(i.texture.key));
/** The angle a turning picture shows: its own number of 15 degree steps, and the rest it is turned by. */
const angleOf = (i: StubImage): number => Number(/(\d+)$/.exec(i.frame)?.[1]) * STEP + i.rotation;
const layer = (key: RegExp, name: string): StubImage => {
  const i = seenIn(key).find((o) => o.frame.replace(/\d+$/, "").endsWith(name));
  if (!i) throw new Error(`no ${name}: ${seenIn(/./).map((o) => o.frame).join(" ")}`);
  return i;
};

function setup(low = false) {
  const world: World = createWorld({ balance, seed: 1, systems: { waves: noop, zombies: noop, boss: noop } });
  addPlayer(world, "p0", 5, 5);
  const view = new TurretView(scene as unknown as PhaserNs.Scene, low);
  const events: SimEvent[] = [];
  world.events.subscribe((e) => events.push(e));
  startBuild(world);
  startWave(world);
  const ctx: TurretContext = { tick: 0, drops: null, nowMs: 0, placing: null };
  let frames = 0;
  /** Frames at 60 per second over the 20 per second rules, as the game does it. */
  const go = (seconds: number, each: () => void = noop): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      if (frames++ % 3 === 0) step(world, TICK_DT_S);
      ctx.tick = world.tick;
      for (const e of events.splice(0)) view.handle(e, world);
      view.update(world, FRAME, ctx);
      each();
    }
  };
  const put = (type: string, look = 0, part = 0, x = 20, y = 16): Building => {
    let id = world.buildings.nextId;
    while (lookOf(id) !== look || partOf(id) !== part) id++;
    return addBuildingAt(world, { id, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: balance.buildings.types[type]?.hp ?? 1 }) as Building;
  };
  const foe = (b: Building, d: number, deg: number): number => {
    const a = (deg * Math.PI) / 180;
    const id = spawnZombie(world, "walker", buildingCentreX(b) + Math.cos(a) * d, buildingCentreY(b) + Math.sin(a) * d);
    world.zombies.hp[id] = 1e6;
    return id;
  };
  return { world, view, events, ctx, go, put, foe };
}

describe("Story 14.6: TurretView", () => {
  it("draws the look and the part that the turret's number says; a basic one has no part", () => {
    const { go, put } = setup();
    const b = put("auto_turret", 1, 0);
    go(0.1);
    expect(new Set(seenIn(/^turret_/).map((i) => i.texture.key))).toEqual(new Set(["turret_b0"]));
    b.type = "smart_turret";
    go(2);
    expect(new Set(seenIn(/^turret_/).map((i) => i.texture.key))).toEqual(new Set(["turret_b0", "turret_bs", "turret_c0"]));
  });

  it("the foot lies under the owner's tab; the owner's dot over all of a Smart turret, under the zombies", () => {
    const { go, put } = setup();
    for (let i = 0; i < 30; i++) put("auto_turret", i & 1, 0, 10 + (i % 10) * 2, 10 + Math.floor(i / 10) * 2);
    go(0.1);
    const feet = seenIn(/^turret_/).filter((i) => i.frame.includes("base"));
    expect(feet.length).toBe(30);
    for (const f of feet) expect(f.depth).toBeLessThan(3.25); // PlaceFxView
    for (let i = 0; i < 70; i++) put("smart_turret", i & 1, (i >> 1) & 1, 10 + (i % 20), 20 + Math.floor(i / 20));
    go(0.1);
    const all = seenIn(/^turret_/).filter((i) => i.depth < 5);
    expect(all.length).toBeGreaterThan(300);
    for (const i of all) expect(i.depth).toBeLessThan(DOTS_DEPTH);
    expect(DOTS_DEPTH).toBeLessThan(5);
  });

  it("the gun is on the shot's line in the very frame of the shot, for both kinds", () => {
    for (const type of ["auto_turret", "smart_turret"]) {
      const { world, view, go, put, foe, events } = setup();
      const b = put(type);
      go(0.1);
      foe(b, 4, 77);
      let shots = 0;
      let last = 0;
      world.events.subscribe((e) => { if (e.type === "turret.fired") { shots++; last = Math.atan2(e.dirY, e.dirX); } });
      go(3, () => {
        const was = shots;
        if (was > 0 && world.tick > 0 && events.length === 0 && type === "auto_turret") expect(Math.abs(wrap(angleOf(layer(/^turret_a0$/, "gun")) - last))).toBeLessThan(1e-6);
      });
      expect(shots, type).toBeGreaterThan(3);
      expect(Math.abs(wrap(angleOf(layer(/^turret_a0$/, "gun")) - last))).toBeLessThan(0.02);
      view.destroy();
    }
  });

  it("a new target: the camera is on it within 0.1 s, before the gun, and its light goes to full; no shot is moved", () => {
    const run = (withView: boolean): { shots: string[]; part: number[]; gun: number[]; light: number[] } => {
      const { world, go, put, foe, view } = setup();
      const shots: string[] = [];
      world.events.subscribe((e) => { if (e.type === "turret.fired") shots.push(`${world.tick} ${e.dirX} ${e.dirY}`); });
      const b = put("smart_turret");
      if (!withView) view.update = noop;
      go(0.5);
      const id = foe(b, 5, 0);
      go(1.5);
      world.zombies.x[id] = world.zombies.prevX[id] = 90;
      foe(b, 5, 120);
      const part: number[] = [], gun: number[] = [], light: number[] = [];
      const target = b.targetZombie;
      let turned = -1;
      go(1, () => {
        if (turned < 0 && b.targetZombie === target) return;
        turned++;
        if (!withView) return;
        part.push(angleOf(layer(/^turret_c0$/, "part")));
        gun.push(angleOf(layer(/^turret_a0$/, "gun")));
        light.push(seenIn(/^turret_c0$/).find((i) => i.blend === 1)?.alpha ?? 0);
      });
      return { shots, part, gun, light };
    };
    const seen = run(true);
    const to = (120 * Math.PI) / 180;
    expect(seen.part.length).toBeGreaterThan(20);
    expect(Math.abs(wrap((seen.part[6] as number) - to))).toBeLessThan(0.06); // 6 frames: 0.1 s
    const at = (a: number[]): number => a.findIndex((v) => Math.abs(wrap(v - to)) < 0.1);
    expect(at(seen.part)).toBeLessThanOrEqual(at(seen.gun));
    expect(Math.max(...seen.light)).toBeGreaterThan(0.9);
    expect(run(false).shots).toEqual(seen.shots);
    expect(seen.shots.length).toBeGreaterThan(4);
  });

  it("watches from 12 m with its dim light, and only turns the gun in range", () => {
    const { go, put, foe } = setup();
    const b = put("smart_turret", 0, 0);
    foe(b, 11, 90);
    go(1);
    expect(Math.abs(wrap(angleOf(layer(/^turret_c0$/, "part")) - Math.PI / 2))).toBeLessThan(0.05);
    expect(angleOf(layer(/^turret_a0$/, "gun"))).toBeCloseTo(0, 6);
    expect(seenIn(/^turret_c0$/).find((i) => i.blend === 1)?.alpha).toBeCloseTo(TURRET.light.watch, 2);
  });

  it("damage: the worn sheets at the bar's own steps, chips each time; repaired: whole again", () => {
    const { go, put, view } = setup();
    const b = put("smart_turret", 1, 1);
    go(1);
    for (const [k, step] of [[0.61, 0], [0.59, 1], [0.31, 1], [0.29, 2]] as const) {
      b.hp = Math.round(b.maxHp * k);
      go(0.05);
      expect(layer(/^turret_b/, "base").texture.key, String(k)).toBe(`turret_b${step}`);
      expect(layer(/^turret_d/, "part").texture.key).toBe(`turret_d${step}`);
      expect(view.counts().chips > 0).toBe(step > 0);
    }
    b.hp = b.maxHp;
    go(3);
    expect(layer(/^turret_b/, "base").texture.key).toBe("turret_b0");
    expect(view.counts().chips).toBe(0);
  });

  it("upgraded: the part comes down onto the bracket and lights up, in 1.2 s, with a square band", () => {
    const { world, go, put } = setup();
    const b = put("auto_turret", 0, 1);
    go(0.5);
    setBuildingType(world, b, "smart_turret");
    world.events.emit({ type: "building.upgraded", buildingId: b.id, playerId: "p0", cost: 1, toType: "smart_turret", x: 20.5, y: 16.5 });
    go(0.1);
    expect(seenIn(/^turret_d/).length).toBe(0);
    expect(seenIn(/^turret_fx$/).filter((i) => i.frame === FX_BAND_UPGRADE).length).toBe(1);
    go(0.15);
    const high = layer(/^turret_d0$/, "part").y;
    go(0.2);
    expect(layer(/^turret_d0$/, "part").y).toBeGreaterThan(high);
    go(0.8);
    expect(seenIn(/^turret_d0$/).some((i) => i.blend === 1 && i.alpha > 0.2)).toBe(true);
    expect(seenIn(/^turret_fx$/).length).toBe(0);
  });

  it("destroyed: the wreck lies there, fades, and is gone after 4.4 s; sold: nothing is left", () => {
    const { world, go, put } = setup();
    const b = put("smart_turret", 0, 0);
    const sold = put("smart_turret", 1, 1, 30, 16);
    go(0.5);
    removeBuilding(world, sold.id);
    go(0.05);
    expect(seenIn(/^turret_[bd]/).length).toBe(0);
    damageBuilding(world, b, 1e6);
    go(0.5);
    expect(seenIn(/^turret_/).length).toBe(6);
    expect(seenIn(/^turret_/).every((i) => i.alpha > 0.9)).toBe(true);
    go(4.5);
    expect(seenIn(/^turret_/).length).toBe(0);
  });

  it("until its sheets are in, a plain turret stands there; then the real one, asked for in time", () => {
    ready.clear();
    const { world, go, put, ctx } = setup();
    ctx.placing = "auto_turret";
    go(0.05);
    expect([...asked].sort()).toEqual(["a0", "b0"]);
    ctx.placing = null;
    const b = put("smart_turret", 0, 1);
    go(0.05);
    expect(seenIn(/^turret_plain$/).length).toBeGreaterThanOrEqual(3);
    expect(seenIn(/^turret_(?!plain)/).length).toBe(0);
    expect([...asked].sort()).toEqual(["a0", "a1", "a2", "as", "b0", "d0", "d1", "d2"]);
    ready = new Set(["a0", "as", "d0"]);
    b.hp = Math.round(b.maxHp * 0.2); // the damaged ones aren't in: the whole one, never the plain one again
    go(2);
    expect(seenIn(/^turret_plain$/).length).toBe(0);
    expect(layer(/^turret_a0$/, "base")).toBeDefined();
    damageBuilding(world, b, 1e6);
    expect(() => go(1)).not.toThrow();
  });

  it("the basic looks are baked before the first turret, one after the other, once the city's own bakes are still; the parts with the first turret", () => {
    ready.clear();
    city.busy = true;
    const { go, put } = setup();
    go(3);
    expect([...asked]).toEqual([]);
    city.busy = false;
    go(0.5);
    city.busy = true; // a short pause between two of the city's
    go(0.5);
    city.busy = false;
    go(0.5);
    expect([...asked]).toEqual([]);
    go(0.5);
    expect([...asked]).toEqual(["a0"]);
    ready.add("a0");
    go(0.1);
    expect([...asked]).toEqual(["a0", "b0"]);
    put("auto_turret", 1, 0);
    go(0.05);
    expect([...asked]).toEqual(expect.arrayContaining(["bs", "c0"]));
  });

  it("a tab that wakes up: old upgrades, repairs and wrecks aren't played, only their result", () => {
    const { world, view, go, put } = setup();
    const b = put("auto_turret", 0, 1);
    const gone = put("smart_turret", 1, 0, 30, 16);
    go(0.5);
    const at = { x: 20.5, y: 16.5 };
    const wreck: SimEvent = { type: "building.destroyed", buildingId: gone.id, buildingType: gone.type, ownerId: "p0", gx: gone.gx, gy: gone.gy, rot: 0 };
    const up: SimEvent = { type: "building.upgraded", buildingId: b.id, playerId: "p0", cost: 1, toType: "smart_turret", ...at };
    setBuildingType(world, b, "smart_turret");
    view.handle({ ...up, ageS: 3 }, world);
    view.handle({ type: "building.repaired", buildingId: b.id, playerId: "p0", cost: 1, ...at, ageS: 3 }, world);
    view.handle({ ...wreck, ageS: 3 }, world);
    removeBuilding(world, gone.id);
    go(0.05);
    expect(seenIn(/^turret_fx$/).length).toBe(0);
    expect(seenIn(/^turret_[bc]/).length).toBe(0);
    expect(layer(/^turret_d0$/, "part").alpha).toBe(1);
    const y = layer(/^turret_d0$/, "part").y;
    go(1);
    expect(layer(/^turret_d0$/, "part").y).toBeCloseTo(y, 6); // it stood there already
  });

  it("a sold turret in the middle of the list doesn't change the others", () => {
    const { world, go, put, foe } = setup();
    const list = [0, 1, 2, 3, 4].map((i) => put("smart_turret", i & 1, (i >> 1) & 1, 12 + i * 3, 16));
    foe(list[2] as Building, 4, 200);
    go(2);
    const gunsAt = (): string[] => seenIn(/^turret_[ab]0$/).filter((i) => /gun\d+$/.test(i.frame)).map((i) => `${Math.round(i.x)} ${i.texture.key}`).sort();
    const before = gunsAt();
    expect(before.length).toBe(5);
    removeBuilding(world, (list[1] as Building).id);
    go(FRAME);
    expect(gunsAt()).toEqual(before.filter((s) => s !== before.find((q) => Math.abs(Number(q.split(" ")[0]) - buildingCentreX(list[1] as Building)) < 0.8)));
  });

  it("24 turrets firing: no new objects after the first seconds; low effects: half the cases and chips", () => {
    for (const low of [false, true]) {
      const { go, put, foe, view } = setup(low);
      const list = Array.from({ length: 24 }, (_, i) => put("smart_turret", i & 1, (i >> 1) & 1, 14 + (i % 8) * 1.5, 12 + Math.floor(i / 8) * 2));
      foe(list[3] as Building, 3, -80);
      foe(list[20] as Building, 3, 80);
      go(6);
      const made = scene.made;
      const c = view.counts();
      expect(c.brass).toBeGreaterThan(24);
      expect(c.brass).toBeLessThanOrEqual(24 * TURRET.brass.max * (low ? 0.5 : 1));
      go(6);
      expect(scene.made).toBe(made);
      view.destroy();
    }
  });

  it("Story 15.2: bitten beside a lying Sleeper it shakes away from the Walker, and not at all with only the Sleeper near", () => {
    const shaken = (walker: boolean): number => {
      const { world, view, go, put, foe } = setup();
      const b = put("auto_turret");
      world.zombies.state[foe(b, 1, 0)] = ZOMBIE_STATE.LYING;
      if (walker) foe(b, 2, 180);
      go(0.1);
      b.hp -= 1;
      go(0.05);
      const s = (view as unknown as { slots: { id: number; joltX: number; joltAt: number }[] }).slots.find((o) => o.id === b.id);
      return s && s.joltAt > 0 ? s.joltX : 0;
    };
    expect(shaken(true)).toBeGreaterThan(0.9); // the Walker stands to its left
    expect(shaken(false)).toBe(0);
  });
});

describe("Story 15.6: a turret a Lineman switched off", () => {
  /** A Lineman (or a Walker in his place) `d` m from a Smart turret that has a Walker to shoot at. */
  const beside = (type: "lineman" | "walker", smart = "smart_turret") => {
    const t = setup();
    const b = t.put(smart);
    const power = new PowerLook();
    t.view.power = power;
    // as the scene does: the events, the power, then the turrets
    const draw = t.view.update.bind(t.view);
    t.view.update = (w, dt, ctx) => { power.update(w, dt); draw(w, dt, ctx); };
    const go = t.go;
    go(0.2);
    t.foe(b, 6, 120);
    go(1);
    const id = spawnZombie(t.world, type, buildingCentreX(b) + 3, buildingCentreY(b));
    t.world.zombies.hp[id] = 1e6;
    return { ...t, b, go, id, power };
  };
  it("stutters 0.35 s, then its light is out, its barrel has sunk and it is dull and still; a Walker there changes nothing", () => {
    const seen = (type: "lineman" | "walker") => {
      const s = beside(type);
      const gun0 = angleOf(layer(/^turret_a0$/, "gun"));
      const glows: number[] = [];
      s.go(0.35, () => void glows.push(seenIn(/^turret_/).filter((i) => i.frame.includes("glow")).reduce((n, i) => n + i.alpha, 0)));
      s.go(0.65);
      const part = angleOf(layer(/^turret_[cd]0$/, "part"));
      const gun = angleOf(layer(/^turret_a0$/, "gun"));
      s.go(1);
      return { s, glows, glow: seenIn(/^turret_/).filter((i) => i.frame.includes("glow")).length, sank: wrap(gun - gun0), moved: Math.abs(wrap(angleOf(layer(/^turret_[cd]0$/, "part")) - part)) + Math.abs(wrap(angleOf(layer(/^turret_a0$/, "gun")) - gun)), tint: layer(/^turret_a0$/, "gun").tint };
    };
    const off = seen("lineman");
    expect(off.s.b.off).not.toBeNull();
    expect(new Set(off.glows.map((g) => Math.round(g * 20))).size).toBeGreaterThan(3); // on, off, on: a stutter
    expect(off.glow).toBe(0);
    expect(off.sank).toBeCloseTo(POWER.sinkRad, 2);
    expect(off.moved).toBeLessThan(1e-6);
    expect(off.tint & 255).toBeLessThan(150);
    const slot = (s: typeof off.s): { id: number; target: number } => (s.view as unknown as { slots: { id: number; target: number }[] }).slots.find((o) => o.id === s.b.id)!;
    expect(slot(off.s).target).toBe(-1);
    // its own pictures land while it is off: dull at once
    off.s.b.hp -= 1;
    ready.delete("a0" as TurretSheetCode);
    off.s.go(0.1);
    ready.add("a0" as TurretSheetCode);
    off.s.go(0.1);
    for (const i of seenIn(/^turret_[a-d]/)) if (!i.frame.includes("glow")) expect(i.tint & 255, i.frame).toBeLessThan(150);
    scene.top.clear();
    const on = seen("walker");
    expect(on.s.b.off).toBeNull();
    expect(on.glow).toBe(1);
    expect((on.s.view as unknown as { slots: { id: number; target: number }[] }).slots.find((o) => o.id === on.s.b.id)!.target).toBeGreaterThanOrEqual(0);
    expect(on.tint & 255).toBe(255);
  });
  it("comes back 2 s after he dies: bright, its barrel up, its light on, and it shoots", () => {
    const s = beside("lineman");
    s.go(1);
    let shots = 0;
    s.world.events.subscribe((e) => { if (e.type === "turret.fired") shots++; });
    killZombie(s.world, s.id, "p0", "pistol");
    s.go(1.9);
    expect([shots, s.power.isOff(s.b.id)]).toEqual([0, true]);
    s.go(0.8);
    expect(shots).toBeGreaterThan(0);
    expect(layer(/^turret_a0$/, "gun").tint & 255).toBe(255);
    expect(seenIn(/^turret_/).some((i) => i.frame.includes("glow"))).toBe(true);
    expect(s.power.sunk(s.b.id)).toBe(0);
  });
  it("review F3: the first shot after the power is back is drawn along its own line", () => {
    for (const type of ["auto_turret", "smart_turret"]) {
      const s = beside("lineman", type);
      s.go(1);
      killZombie(s.world, s.id, "p0", "pistol");
      let shot: number | null = null;
      s.world.events.subscribe((e) => { if (e.type === "turret.fired") shot = Math.atan2(e.dirY, e.dirX); });
      let seen = 0;
      let rising = 0;
      s.go(3, () => {
        if (s.power.sunk(s.b.id) > 0 && !s.power.isOff(s.b.id)) rising++;
        if (shot === null || seen >= 12) return;
        seen++;
        expect(Math.abs(wrap(angleOf(layer(/^turret_a0$/, "gun")) - shot)), `${type}, frame ${seen}`).toBeLessThan(0.02);
      });
      expect([seen, rising > 0], type).toEqual([12, true]);
      s.view.destroy();
    }
  });
  it("with nobody to shoot at its barrel comes up slowly, not at once", () => {
    const t = setup();
    const b = t.put("auto_turret");
    const power = new PowerLook();
    const draw = t.view.update.bind(t.view);
    t.view.update = (w, dt, ctx) => { power.update(w, dt); draw(w, dt, ctx); };
    t.view.power = power;
    t.go(0.2);
    const up = angleOf(layer(/^turret_a0$/, "gun"));
    b.off = { ticks: 1e6, by: -1, gen: 0, x: 0, y: 0 };
    t.world.buildings.someOff = true;
    t.go(1);
    b.off = null;
    t.go(POWER.riseS / 2);
    const part = power.sunk(b.id);
    expect([part > 0.1, part < 0.9]).toEqual([true, true]);
    expect(wrap(angleOf(layer(/^turret_a0$/, "gun")) - up)).toBeCloseTo(POWER.sinkRad * part, 2);
    t.go(POWER.riseS);
    expect(wrap(angleOf(layer(/^turret_a0$/, "gun")) - up)).toBeCloseTo(0, 2);
  });
  it("its barrel starts to sink at once, also right after a shot", () => {
    const s = beside("walker", "auto_turret");
    s.go(1);
    let shot = 0;
    let since = -1;
    s.world.events.subscribe((e) => { if (e.type === "turret.fired") { shot = Math.atan2(e.dirY, e.dirX); since = 0; } });
    while (since !== 0) s.go(FRAME);
    s.b.off = { ticks: 1e6, by: -1, gen: 0, x: 0, y: 0 };
    s.world.buildings.someOff = true;
    s.go(0.25);
    expect(wrap(angleOf(layer(/^turret_a0$/, "gun")) - shot)).toBeCloseTo(POWER.sinkRad * s.power.sunk(s.b.id), 1);
    expect(s.power.sunk(s.b.id)).toBeGreaterThan(0.4);
  });
  it("its lamp's glow is never darkened, only dimmed: the parts are", () => {
    const s = beside("lineman");
    let glows = 0;
    let dull = 0;
    s.go(0.35, () => {
      for (const i of seenIn(/^turret_/)) {
        if (i.frame.includes("glow")) {
          if (s.power.level(s.b.id) < 1) glows++;
          expect(i.tint, i.frame).toBe(0xffffff);
        } else if ((i.tint & 255) < 250) dull++;
      }
    });
    expect([glows > 3, dull > 3]).toEqual([true, true]);
  });
  it("one that was off before this screen saw it is dark at once, without a stutter", () => {
    const t = setup();
    const b = t.put("smart_turret");
    b.off = { ticks: 1e6, by: -1, gen: 0, x: 0, y: 0 };
    t.world.buildings.someOff = true;
    const power = new PowerLook();
    t.view.power = power;
    power.update(t.world, FRAME);
    t.view.update(t.world, FRAME, t.ctx);
    expect([power.level(b.id), power.sunk(b.id)]).toEqual([0, 1]);
    expect(seenIn(/^turret_[a-d]/).length).toBeGreaterThan(1);
    for (const i of seenIn(/^turret_[a-d]/)) expect(i.tint & 255, i.frame).toBeLessThan(150);
    expect(seenIn(/^turret_/).some((i) => i.frame.includes("glow"))).toBe(false);
  });
});
