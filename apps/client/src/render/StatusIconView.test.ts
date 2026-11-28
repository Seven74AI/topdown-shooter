import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { NORMAL: 0, ADD: 1 } }));
const atlas = { ready: true, low: false };
vi.mock("./fx/fxAtlases", () => ({
  fxAtlasReady: () => atlas.ready,
  fxTextureKey: (f: string) => `fx_${f}`,
  fxFrame: () => ({ x: 0, y: 0, w: 60, h: 50, ox: 18, oy: 23, sw: 96, sh: 96 }),
}));
vi.mock("./fx/fxQuality", () => ({ halfCap: (c: number) => (atlas.low ? c >> 1 : c) }));

import { BOSS_STATE, BUILD_GRID_M, TICK_DT_S, addBuildingAt, ZOMBIE_TYPES, addPlayer, createWorld, loadBalance, spawnZombie, startBuild, startWave, step, type World } from "@topdown/shared";
import { ABOVE_DARK, DARKNESS_DEPTH } from "./darkness/aboveDark";
import { FOG_DEPTH } from "./fog/FogView";
import { StatusIconView } from "./StatusIconView";

/**
 * Story 9.22 (AC 4, 5): the view on a fake scene — both atlas paths, the zombie cap (24; 12 with low), survivors and the
 * Behemoth never dropped, hidden zombies none, the depths (survivors / boss above the darkness, zombies under it), the
 * object budget (≤ 13 per body), and a real sim run whose icons appear.
 */
class FakeImage {
  frame = "";
  visible = false;
  depth = 0;
  x = 0;
  y = 0;
  setDepth(d: number) {
    this.depth = d;
    return this;
  }
  setBlendMode() {
    return this;
  }
  setVisible(v: boolean) {
    this.visible = v;
    return this;
  }
  setFrame(f: string) {
    this.frame = f;
    return this;
  }
  setAlpha() {
    return this;
  }
  setOrigin() {
    return this;
  }
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setDisplaySize() {
    return this;
  }
  setRotation() {
    return this;
  }
  destroy() {}
}
class FakeGraphics {
  arcs = 0;
  depth = 0;
  setDepth(d: number) {
    this.depth = d;
    return this;
  }
  setBlendMode() {
    return this;
  }
  clear() {
    this.arcs = 0;
    return this;
  }
  lineStyle() {
    return this;
  }
  strokeCircle() {
    return this;
  }
  beginPath() {
    return this;
  }
  arc() {
    this.arcs++;
    return this;
  }
  strokePath() {
    return this;
  }
  destroy() {}
}
const images: FakeImage[] = [];
const graphics: FakeGraphics[] = [];
const scene = {
  add: {
    image: () => (images.push(new FakeImage()), images[images.length - 1]),
    graphics: () => (graphics.push(new FakeGraphics()), graphics[graphics.length - 1]),
  },
} as never;

const balance = loadBalance();
const radii = Float32Array.from(ZOMBIE_TYPES, (t) => balance.zombies.types[t]?.radiusM ?? 0.3);

function setup() {
  const world = createWorld({ balance, seed: 3, systems: { waves: () => {}, zombies: () => {} } });
  addPlayer(world, "p0", 30, 30);
  startBuild(world);
  startWave(world);
  const view = new StatusIconView(scene, balance, world.zombies.capacity, undefined, radii);
  return { world, view };
}
function frame(view: StatusIconView, world: World, now: number, drawn: (id: number) => number = () => 1): void {
  view.beginFrame();
  world.players.forEach((p) => view.playerAt(p.id, p.x, p.y));
  view.update(world, now, 0, world.zombies.x, world.zombies.y, drawn, world.boss.x, world.boss.y, 30, 30);
}
const visible = () => images.filter((i) => i.visible);

beforeEach(() => {
  images.length = 0;
  graphics.length = 0;
  atlas.ready = true;
  atlas.low = false;
});

describe("StatusIconView (Story 9.22)", () => {
  it("atlas missing for this run: no icons, no objects (today's cues stay), nothing throws", () => {
    atlas.ready = false;
    const { world, view } = setup();
    for (let i = 0; i < 10; i++) world.zombies.igniteTicks[spawnZombie(world, "walker", 31 + i, 30)] = 40;
    frame(view, world, 1000);
    expect(view.ready).toBe(false);
    expect(images.length + graphics.length).toBe(0);
    expect(view.model.zMask[0], "the model still runs").not.toBe(0);
  });

  it("40 burning zombies → 24 shown (12 with ?fx=low); survivors and the Behemoth never dropped; hidden zombies none", () => {
    for (const low of [false, true]) {
      images.length = 0;
      atlas.low = low;
      const { world, view } = setup();
      const types = ["walker", "crawler", "runner", "brute", "bloater", "spitter"] as const;
      for (let i = 0; i < 40; i++) world.zombies.igniteTicks[spawnZombie(world, types[i % 6] as (typeof types)[number], 20 + (i % 10) * 2, 20 + Math.floor(i / 10) * 2)] = 50;
      const p0 = world.players.get("p0");
      if (p0) p0.protectTicks = 40;
      world.boss.state = BOSS_STATE.STUN;
      world.boss.x = 40;
      world.boss.y = 40;
      frame(view, world, 1000);
      expect(view.zombieCap).toBe(low ? 12 : 24);
      expect(view.zombiesShown).toBe(low ? 12 : 24);
      expect(view.plan.count).toBe((low ? 12 : 24) + 2); // + the survivor's shield + the Behemoth's stun
      // hidden: the drawn test says no → none, while the survivor and the boss stay
      frame(view, world, 1100, () => 0);
      expect(view.zombiesShown).toBe(0);
      expect(view.plan.count).toBe(2);
    }
  });

  it("depths: survivors' and the Behemoth's above the darkness, zombies' just under it; ≤ 13 objects per body", () => {
    const { world, view } = setup();
    const p0 = world.players.get("p0");
    if (p0) {
      p0.protectTicks = 40;
      p0.slowTicksLeft = 10;
      p0.slowPct = 30;
    }
    const z = spawnZombie(world, "walker", 34, 30);
    world.zombies.igniteTicks[z] = 50;
    world.zombies.holdTicks[z] = 30;
    world.zombies.slowPct[z] = 40;
    frame(view, world, 1000);
    frame(view, world, 1400);
    const hi = visible().filter((i) => i.depth >= ABOVE_DARK.status);
    const lo = visible().filter((i) => i.depth < DARKNESS_DEPTH);
    expect(hi.length).toBeGreaterThan(0);
    expect(lo.length).toBeGreaterThan(0);
    expect(hi.every((i) => i.depth < ABOVE_DARK.ping)).toBe(true);
    expect(lo.every((i) => i.depth > 11.62)).toBe(true);
    expect(lo.length, "the zombie: 3 badges + 2 flames + 2 jaws + 2 chevrons at most").toBeLessThanOrEqual(13);
    expect(hi.length).toBeLessThanOrEqual(13);
    // rings: one Graphics per layer, redrawn each frame (burning + trapped rings on the zombie; slowed + protected on me)
    expect(graphics.length).toBe(2);
    expect(graphics.reduce((a, g) => a + g.arcs, 0)).toBeGreaterThanOrEqual(4);
  });

  it("a real sim run: a bear trap's snap shows TRAPPED over the zombie, north of it", () => {
    const world = createWorld({ balance, seed: 3, systems: { waves: () => {}, zombies: () => {} } });
    addPlayer(world, "p0", 30, 40);
    startBuild(world);
    startWave(world);
    const view = new StatusIconView(scene, balance, world.zombies.capacity, undefined, radii);
    world.buildings.list.length = 0;
    addBuildingAt(world, { id: 1, type: "bear_trap", ownerId: "p0", gx: 20 / BUILD_GRID_M, gy: 20 / BUILD_GRID_M, rot: 0, hp: 100 });
    const z = spawnZombie(world, "walker", 20.5, 20.5);
    world.zombies.hp[z] = 1000;
    step(world, TICK_DT_S);
    frame(view, world, 1000);
    expect(view.plan.count).toBe(1);
    expect(view.plan.status[0]).toBe(5); // TRAPPED
    expect(view.plan.y[0]).toBeLessThan(20.5);
    frame(view, world, 1300); // popped in
    expect(visible().some((i) => i.frame === "fx_status_jaw_top")).toBe(true);
  });

  it("review L2: a zombie's last status fades for 0.15 s (not cut at once)", () => {
    const { world, view } = setup();
    const z = spawnZombie(world, "walker", 34, 30);
    world.zombies.igniteTicks[z] = 50;
    frame(view, world, 1000);
    frame(view, world, 1300);
    world.zombies.igniteTicks[z] = 0; // the burn ended
    frame(view, world, 1350);
    expect(view.plan.count, "fading").toBe(1);
    expect(view.plan.alpha[0]).toBeGreaterThan(0);
    // the cap pass (every 8 frames) runs during the fade: the fading zombie keeps its seat
    for (let f = 0; f < 8; f++) frame(view, world, 1360 + f);
    expect(view.plan.count, "still fading after a cap pass").toBe(1);
    frame(view, world, 1350 + 160);
    expect(view.plan.count).toBe(0);
  });

  it("review L4: a survivor leaving leaves no ghost icon on the one who takes its record", () => {
    const { world, view } = setup();
    const p1 = addPlayer(world, "p1", 36, 30);
    const p0 = world.players.get("p0");
    if (p0) {
      p0.slowTicksLeft = 15;
      p0.slowPct = 30;
    }
    p1.protectTicks = 40;
    frame(view, world, 1000);
    frame(view, world, 1300);
    expect(view.plan.count).toBe(2);
    world.players.delete("p0"); // left
    frame(view, world, 1350);
    expect(view.plan.count, "only p1's shield").toBe(1);
    expect(view.plan.status[0]).toBe(6); // PROTECTED
    // (p1's record moved up a key, so its shield pops in once more: harmless, and no leaver's icon is drawn on it)
  });

  it("review L6: at the fog edge a zombie's icons fade with its body; they draw under the fog", () => {
    const { world, view } = setup();
    const z = spawnZombie(world, "walker", 34, 30);
    world.zombies.igniteTicks[z] = 50;
    frame(view, world, 1000, () => 0.3);
    frame(view, world, 1400, () => 0.3);
    expect(view.plan.count).toBe(1);
    expect(view.plan.alpha[0]).toBeCloseTo(0.3, 5);
    const lo = visible().filter((i) => i.depth < DARKNESS_DEPTH);
    expect(lo.length).toBeGreaterThan(0);
    expect(lo.every((i) => i.depth < FOG_DEPTH && i.depth > 11.62)).toBe(true);
  });
});

