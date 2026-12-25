import { beforeEach, describe, expect, it, vi } from "vitest";
import { BUILD_GRID_M, DOWNTOWN_MAP, MAX_PLAYERS, addBuildingAt, buildingCentreX, buildingCentreY, createWorld, loadBalance, removeBuilding, type Building } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 } }));
const atlas = { ready: true, asked: 0 };
vi.mock("./fx/fxAtlases", () => ({
  fxAtlasReady: () => (atlas.asked++, atlas.ready),
  fxTextureKey: (f: string) => `fx_${f}`,
  fxFrame: (_: string, name: string) => (name === "fx_status_nopower_a" ? { x: 0, y: 0, w: 128, h: 128, ox: 0, oy: 0, sw: 128, sh: 128 } : null),
}));

import statusAtlas from "./fx/atlas/status.json";
import { MachineOffIcons, NO_POWER, OFF_ICON_M } from "./MachineOffIcons";
import { ABOVE_DARK, DARKNESS_DEPTH } from "./darkness/aboveDark";
import { fakeScene } from "./darkness/fakeScene.testkit";
import { OFF_ICON, PowerLook, dying } from "./powerLook";
import { BADGE_M } from "./statusIconPlan";
import { TURRET } from "./turretPlan";

const balance = loadBalance();
beforeEach(() => void Object.assign(atlas, { ready: true, asked: 0 }));

function stage() {
  const fs = fakeScene();
  const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  const power = new PowerLook();
  const v = new MachineOffIcons(fs.scene as never);
  let fog: (x: number, y: number) => number = () => 1;
  const s = {
    w, v, fs, power,
    setFog: (f: typeof fog) => void (fog = f),
    put: (type: string, x = 20, y = 20): Building => addBuildingAt(w, { id: w.buildings.nextId++, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot: 0, hp: 1e6 })!,
    set: (b: Building, off: boolean): void => void (b.off = off ? { ticks: 40, by: -1, gen: 0, x: 0, y: 0 } : null),
    /** `sec` seconds in frames of 10 ms. */
    run: (sec: number): void => {
      for (let i = Math.round(sec * 100); i > 0; i--) s.frame(0.01);
    },
    frame: (dt: number): void => {
      power.update(w, dt);
      v.draw(w, power, (x, y) => fog(x, y));
    },
    icons: () => fs.objects.filter((o) => o.visible),
  };
  return s;
}

describe("the icon over a machine a Lineman switched off (designer 2026-12-25: 36B, 37A)", () => {
  for (const type of ["auto_turret", "smart_turret", "floodlight"])
    it(`${type}: pops in as its last light is gone, stays while it is off, fades in 0.15 s when it is back`, () => {
      const s = stage();
      const b = s.put(type);
      s.run(0.1);
      expect(s.icons()).toHaveLength(0);
      s.set(b, true);
      s.frame(0);
      s.run(0.27);
      expect([dying(0.27) > 0, s.icons().length]).toEqual([true, 0]);
      s.run(0.07);
      const pop = s.icons()[0]!;
      expect(pop.frame).toBe(NO_POWER);
      expect(pop.alpha).toBeGreaterThan(0.3);
      expect(pop.alpha).toBeLessThan(0.7);
      expect(pop.displayWidth).toBeLessThan(OFF_ICON_M.size);
      s.run(0.1);
      const o = s.icons()[0]!;
      expect([o.alpha, o.displayWidth, o.displayHeight]).toEqual([1, OFF_ICON_M.size, OFF_ICON_M.size]);
      expect([o.x, o.y]).toEqual([buildingCentreX(b), buildingCentreY(b) - OFF_ICON_M.up]);
      s.run(5);
      expect(s.icons()).toHaveLength(1);
      s.set(b, false);
      s.frame(0);
      s.run(0.07);
      expect(s.icons()[0]!.alpha).toBeCloseTo(1 - 0.07 / OFF_ICON.outS, 5);
      s.run(0.09);
      expect(s.icons()).toHaveLength(0);
    });
  it("only machines lose power: none over anything else, whatever its state says", () => {
    const s = stage();
    for (const [i, type] of ["med_station", "spike_trap", "wood_barricade"].entries()) s.set(s.put(type, 20 + i * 4), true);
    expect(s.w.buildings.list).toHaveLength(3);
    s.run(1);
    expect(s.icons()).toHaveLength(0);
  });
  it("off for a moment only: no icon flashes up as it comes back; half in: it fades from there", () => {
    for (const [offS, most] of [[0.1, 0], [0.34, 0.51]] as const) {
      const s = stage();
      const b = s.put("auto_turret");
      s.run(0.1);
      s.set(b, true);
      s.frame(0);
      s.run(offS);
      s.set(b, false);
      s.frame(0);
      expect(s.icons()[0]?.alpha ?? 0).toBeLessThanOrEqual(most);
      expect(s.icons()).toHaveLength(most ? 1 : 0);
    }
  });
  it("a late join or a return: a machine that is off has its icon from the first frame; one that is on has none", () => {
    const s = stage();
    s.set(s.put("floodlight"), true);
    s.put("floodlight", 26);
    s.frame(0.016);
    expect(s.icons().map((o) => [o.alpha, o.displayWidth])).toEqual([[1, OFF_ICON_M.size]]);
  });
  it("choice 39: of machines stacked 1 m apart, it is plain which one is off: the icon is nearest to its own, whole or damaged", () => {
    for (const type of ["auto_turret", "smart_turret", "floodlight"])
      for (const frac of [1, 0.4])
        for (const off of [[0], [1], [0, 1]]) {
          const s = stage();
          const pair = [s.put(type, 20, 20), s.put(type, 20, 21)]; // the upper one, the lower one
          expect(buildingCentreY(pair[1]!) - buildingCentreY(pair[0]!)).toBe(1);
          for (const b of pair) b.hp = b.maxHp * frac;
          for (const k of off) s.set(pair[k]!, true);
          s.frame(0.016);
          const nearest = s.icons().map((o) => [0, 1].sort((a, b) => Math.abs(o.y - buildingCentreY(pair[a]!)) - Math.abs(o.y - buildingCentreY(pair[b]!)))[0]);
          expect(nearest.sort(), `${type} ${frac}`).toEqual(off);
          for (const o of s.icons()) for (const b of pair) expect(Math.abs(o.y - buildingCentreY(b)), "it covers no machine's middle").toBeGreaterThan(BADGE_M / 2);
        }
  });
  it("a damaged machine's health bar stays free: a turret's above the icon, a lamp's (on its middle) below it", () => {
    for (const type of ["auto_turret", "smart_turret", "floodlight"]) {
      const s = stage();
      const b = s.put(type);
      b.hp = b.maxHp / 2;
      s.set(b, true);
      s.frame(0.016);
      const up = buildingCentreY(b) - s.icons()[0]!.y;
      if (type === "floodlight") expect(up - BADGE_M / 2).toBeGreaterThan(0.07 + 0.02); // `BuildingView`: a bar 0.14 m high with its edge
      else expect(up + BADGE_M / 2).toBeLessThan(-TURRET.bar.y - TURRET.bar.h / 2);
    }
  });
  it("sold or broken while off: its icon goes with it; the others keep theirs", () => {
    const s = stage();
    const a = s.put("auto_turret");
    const b = s.put("floodlight", 26);
    s.set(a, true);
    s.set(b, true);
    s.frame(0.016);
    expect(s.icons()).toHaveLength(2);
    removeBuilding(s.w, a.id);
    s.frame(0.016);
    expect(s.icons().map((o) => o.x)).toEqual([buildingCentreX(b)]);
  });
  it("reads in a blackout, and is not told through the fog", () => {
    const s = stage();
    s.set(s.put("auto_turret"), true);
    s.setFog(() => 0.4);
    s.frame(0.016);
    expect(s.icons()[0]!.depth).toBe(ABOVE_DARK.status);
    expect(s.icons()[0]!.depth).toBeGreaterThan(DARKNESS_DEPTH);
    expect(s.icons()[0]!.alpha).toBeCloseTo(0.4, 5);
    s.setFog(() => 0);
    s.frame(0.016);
    expect(s.icons()).toHaveLength(0);
  });
  it("one sprite a machine, used again; room for every machine the players may own", () => {
    const s = stage();
    const n = balance.buildings.maxPerPlayer * MAX_PLAYERS;
    const all = Array.from({ length: n }, (_, i) => s.put(i % 2 ? "auto_turret" : "floodlight", 4 + i * 2));
    expect(all.every(Boolean)).toBe(true);
    for (const b of all) s.set(b, true);
    s.run(0.5);
    expect(s.icons()).toHaveLength(n);
    s.run(1);
    expect(s.fs.objects).toHaveLength(n);
  });
  it("the picture did not load: no icon and no object, and it isn't asked for again in this run", () => {
    atlas.ready = false;
    const s = stage();
    s.set(s.put("auto_turret"), true);
    s.run(1);
    atlas.ready = true;
    s.run(1);
    expect([s.fs.objects.length, atlas.asked]).toEqual([0, 1]);
  });
  it("the shipped atlas has the picture, whole", () => {
    const f = (statusAtlas.frames as Record<string, { sw: number; sh: number }>)[NO_POWER];
    expect([f?.sw, f?.sh]).toEqual([128, 128]);
  });
});

describe("the icon in the game's own view", () => {
  it("LinemanView draws it with its own power and fog, and takes it away with the run", async () => {
    vi.doMock("../audio/placeholderSfx", () => ({ playSfxAt: () => {}, startLinemanLoop: () => null }));
    const { LinemanView } = await import("./LinemanView");
    const s = stage();
    const v = new LinemanView(s.fs.scene as never, s.w);
    s.set(s.put("auto_turret"), true);
    v.tick(s.w, 1, 0.016);
    v.draw(s.w, () => 1, true);
    const mine = s.fs.objects.filter((o) => o.frame === NO_POWER);
    expect(mine.map((o) => o.visible)).toEqual([true]);
    v.draw(s.w, () => 0, true);
    expect(mine[0]!.visible).toBe(false);
    v.destroy();
    expect(mine[0]!.destroyed).toBe(true);
  });
});
