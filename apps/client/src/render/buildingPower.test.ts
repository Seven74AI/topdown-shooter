import { describe, expect, it, vi } from "vitest";
import { BUILD_GRID_M, addBuildingAt, createWorld, loadBalance, removeBuilding } from "@topdown/shared";

/** Story 15.6: the floodlight's own picture as a Lineman switches it off (the light on the ground: `linemanView.test.ts`). */
const atlas = vi.hoisted(() => ({ relit: true }));
vi.mock("phaser", () => ({ BlendModes: { ADD: 1 }, TintModes: { FILL: 1, MULTIPLY: 0 } }));
vi.mock("./city/buildingsAtlas", async (orig) => ({
  ...(await orig<typeof import("./city/buildingsAtlas")>()),
  ensureBuildingsAtlas: () => {},
  pumpBuildingsAtlas: () => {},
  buildingFx: (f: string) => (atlas.relit ? { glow: "blink", glowFrame: f, spots: [] } : undefined),
}));
import { BuildingView } from "./BuildingView";
import type { PowerLook } from "./powerLook";
import { FakeObject, fakeScene } from "./darkness/fakeScene.testkit";
import type { Placement } from "../scenes/placement";

const balance = loadBalance();
/** Any drawing call does nothing. */
const pen = (): unknown => {
  const o: Record<string, unknown> = {};
  const p: unknown = new Proxy(o, { get: (_t, k) => (k === "then" ? undefined : () => p) });
  return p;
};
class Img extends FakeObject {
  originX = 0.5;
  originY = 0.5;
  setY(y: number): this {
    this.y = y;
    return this;
  }
}
function setup() {
  const w = createWorld({ balance, seed: 1, systems: { waves: () => {}, zombies: () => {} } });
  const at = (type: string, x: number): number => addBuildingAt(w, { id: w.buildings.nextId, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: 16 / BUILD_GRID_M, rot: 0, hp: 100 })!.id;
  at("wood_barricade", 24);
  const lamp = at("floodlight", 20); // the last picture: nobody takes it when the lamp is gone
  const fs = fakeScene();
  const imgs: Img[] = [];
  const scene = { ...(fs.scene as object), add: { graphics: pen, image: (x: number, y: number, t: string, f = "") => { const i = new Img().setTexture(t).setPosition(x, y); (i as { frame: unknown }).frame = { name: f, width: 64, height: 64 }; i.setFrame = (n: string) => { (i as { frame: unknown }).frame = { name: n, width: 64, height: 64 }; return i; }; i.setTexture = (n: string, g?: string) => { i.texture = n; return g === undefined ? i : i.setFrame(g); }; imgs.push(i as Img); return i; } } };
  const v = new BuildingView(scene as never, balance);
  let level = 1;
  v.power = { level: (id: number) => (id === lamp ? level : 1) } as unknown as PowerLook;
  const show = (l: number, liftM = 0): { shade: Img[]; glow: Img[] } => {
    level = l;
    v.update(w, { active: false } as Placement, { dropOf: (id: number) => (id === lamp ? liftM : 0), dropping: () => liftM > 0 }, 1000);
    return { shade: imgs.filter((i) => i.visible && i.texture === "__WHITE"), glow: imgs.filter((i) => i.visible && i.blend === 1 && i.texture !== "__WHITE") };
  };
  const sell = (): void => void removeBuilding(w, lamp);
  return { show, sell };
}

describe("Story 15.6: the floodlight's lamp", () => {
  it("dark glass and no glow while it is off, in step with its power; nothing on the barricade beside it", () => {
    atlas.relit = true;
    const { show } = setup();
    const lit = show(1);
    expect(lit.shade).toHaveLength(0);
    const full = lit.glow.map((g) => g.alpha);
    expect(Math.max(...full)).toBeGreaterThan(0);
    const half = show(0.5);
    expect(half.shade.map((s) => s.alpha)).toEqual([0.44]);
    const off = show(0);
    expect(off.shade.map((s) => s.alpha)).toEqual([0.88]);
    expect(Math.hypot(off.shade[0]!.x - 20.5, off.shade[0]!.y - 16.5)).toBeLessThan(0.6);
    expect(off.glow.filter((g) => g.alpha > 0)).toHaveLength(full.length - 1); // the barricade's stand-in glow stays
    expect(show(1).shade).toHaveLength(0);
  });
  it("the dark goes up with a lamp that is just being put down, and away with one that is gone", () => {
    const { show, sell } = setup();
    const y = show(0).shade[0]!.y;
    expect(show(0, 0.4).shade.map((s) => s.y - y)).toEqual([expect.closeTo(-0.4, 6)]);
    expect(show(0).shade.map((s) => s.y)).toEqual([y]);
    sell();
    expect(show(0).shade).toHaveLength(0);
  });
  it("its glass is dark too while its relit picture isn't in yet", () => {
    atlas.relit = false;
    expect(setup().show(0).shade).toHaveLength(1);
  });
});
