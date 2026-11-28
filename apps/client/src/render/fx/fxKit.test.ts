import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { NORMAL: 0, ADD: 1 } }));

import { SpritePool } from "./fxKit";
import { BLOOD, FX_WIND, FxRand, KEY_LIGHT, PoolCore, cropOrigin, fxRand, halfCap } from "./fxKitCore";
import { FxRandom, WIND_X, WIND_Y } from "../city/fireParticles";

/** Story 9.6 (AC 5): the shared effects kit. */
class FakeImage {
  frame = "";
  alpha = 0;
  visible = false;
  depth = 0;
  blend = -1;
  setDepth(d: number) {
    this.depth = d;
    return this;
  }
  setBlendMode(b: number) {
    this.blend = b;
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
  setAlpha(a: number) {
    this.alpha = a;
    return this;
  }
  destroy() {}
}
function fakeScene() {
  const images: FakeImage[] = [];
  return { images, scene: { add: { image: () => (images.push(new FakeImage()), images[images.length - 1]) } } as never };
}

describe("Story 9.6: PoolCore", () => {
  it("takes fresh slots in order, then reuses the OLDEST live one when full", () => {
    const p = new PoolCore(3);
    expect([p.take(), p.take(), p.take()]).toEqual([0, 1, 2]);
    expect(p.live).toBe(3);
    expect(p.take()).toBe(0); // oldest
    expect(p.take()).toBe(1);
    expect(p.live).toBe(3);
    p.release(2);
    expect(p.live).toBe(2);
    expect(p.take()).toBe(2); // a free slot before any reuse
    expect(p.take()).toBe(0); // oldest live again (taken before 1's reuse)
  });

  it("releaseAll frees every slot; takes come back in slot order; a stale release is ignored", () => {
    const p = new PoolCore(4);
    for (let i = 0; i < 4; i++) p.take();
    p.releaseAll();
    expect(p.live).toBe(0);
    p.release(1); // already free
    expect(p.live).toBe(0);
    expect([p.take(), p.take()]).toEqual([0, 1]);
    p.release(9); // never made
    expect(p.live).toBe(2);
    expect(() => new PoolCore(0)).toThrow();
  });
});

describe("Story 9.6: SpritePool", () => {
  it("makes images lazily up to the cap, then reuses them: no new object across 10 000 takes after warm-up", () => {
    const { images, scene } = fakeScene();
    const pool = new SpritePool(scene, 8, "fx_gunfire", 4.2, "add");
    for (let i = 0; i < 8; i++) pool.take("fx_gunfire_a_a");
    expect(images.length).toBe(8);
    expect(images.every((im) => im.depth === 4.2 && im.blend === 1)).toBe(true);
    const seen = new Set<unknown>(images);
    for (let i = 0; i < 10_000; i++) {
      const im = pool.take(i % 2 ? "fx_gunfire_a_a" : "fx_gunfire_b_a");
      if (!seen.has(im)) throw new Error("a new object after warm-up");
      if (i % 3 === 0) pool.release(pool.lastSlot);
    }
    expect(images.length).toBe(8); // counted: zero objects made by the 10 000 takes
    expect(pool.made).toBe(8);
    expect(pool.live).toBeLessThanOrEqual(8);
  });

  it("eager pools make every image up front, hidden; take shows one at full alpha with its frame; releaseAll hides all", () => {
    const { images, scene } = fakeScene();
    const pool = new SpritePool(scene, 4, "fx_fire", 2, "normal", true);
    expect(images.length).toBe(4);
    expect(images.every((im) => !im.visible && im.blend === 0)).toBe(true);
    const im = pool.take("fx_fire_x_a") as unknown as FakeImage;
    expect([im.visible, im.alpha, im.frame]).toEqual([true, 1, "fx_fire_x_a"]);
    expect(pool.live).toBe(1);
    pool.take("fx_fire_x_a");
    pool.releaseAll();
    expect(pool.live).toBe(0);
    expect(images.every((i) => !i.visible)).toBe(true);
    expect(pool.take("fx_fire_x_a")).toBe(images[0]); // slot order after releaseAll
  });

  it("reuse order: the oldest image comes back first when the pool is full", () => {
    const { images, scene } = fakeScene();
    const pool = new SpritePool(scene, 3, "t", 0);
    pool.take("a");
    pool.take("a");
    pool.take("a");
    expect([pool.take("b"), pool.take("b")]).toEqual([images[0], images[1]]);
  });
});

describe("Story 9.6: the kit's shared numbers", () => {
  it("one wind (the street's, fireParticles) and the key light from the upper left (groundDamageArt)", () => {
    expect([FX_WIND.x, FX_WIND.y]).toEqual([WIND_X, WIND_Y]);
    expect([KEY_LIGHT.x, KEY_LIGHT.y]).toEqual([-0.55, -0.83]);
  });

  it("one blood palette, BL-A's dark red-brown (never the warning red)", () => {
    expect(BLOOD.deep).toBe(0x340906);
    expect(BLOOD.mid).toBe(0x56120b);
    expect(BLOOD.thin).toBe(0x702214);
    for (const c of [BLOOD.deepRgb, BLOOD.midRgb, BLOOD.thinRgb]) expect(Math.max(...c)).toBeLessThan(120);
  });

  it("fxRand is the FxRandom stream (mulberry32), seeded, reseedable", () => {
    const a = fxRand(42);
    const b = new FxRandom(42);
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next());
    const r = new FxRand(7);
    const first = [r.next(), r.next()];
    r.seed(7);
    expect([r.next(), r.next()]).toEqual(first);
    for (let i = 0; i < 1000; i++) {
      const k = r.int(5);
      expect(k >= 0 && k < 5 && Number.isInteger(k)).toBe(true);
    }
  });

  it("halfCap halves under ?fx=low", () => {
    expect(halfCap(48, true)).toBe(24);
    expect(halfCap(7, true)).toBe(3);
    expect(halfCap(48, false)).toBe(48);
  });

  it("cropOrigin keeps a cropped frame's page centre on the sprite's position (9.15 B8)", () => {
    const o = { x: 0, y: 0 };
    expect(cropOrigin({ x: 0, y: 0, w: 6, h: 4, ox: 25, oy: 5, sw: 40, sh: 30 }, o)).toEqual({ x: (20 - 25) / 6, y: (15 - 5) / 4 });
    expect(cropOrigin({ x: 0, y: 0, w: 48, h: 48, ox: 0, oy: 0, sw: 48, sh: 48 }, o)).toEqual({ x: 0.5, y: 0.5 });
  });
});
