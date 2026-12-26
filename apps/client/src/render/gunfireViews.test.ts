import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
const sfx = vi.hoisted(() => ({ played: [] as string[], recorded: false, short: [] as string[] }));
vi.mock("../audio/placeholderSfx", () => ({ playSfx: (n: string) => void sfx.played.push(n), playSfxAt: () => {}, playSfxHere: (n: string) => void sfx.played.push(n), playWeaponReload: () => sfx.recorded, reloadNeedsReadyClick: (w: string) => sfx.short.includes(w), stopWeaponReload: () => void sfx.played.push("stop:reload"), playTeammateSfxAt: (n: string, id: string, x: number, y: number) => void sfx.played.push(`mate:${id}:${n}@${x},${y}`), playTeammateReload: (w: string, id: string, x: number, y: number, s: number, r: number) => void sfx.played.push(`mate:${id}:reload_${w}@${x},${y}:${s}/${r}`), stopTeammateReload: (id: string) => void sfx.played.push(`stop:mate:${id}`) }));
vi.mock("./fx/fxQuality", () => ({ fxLow: () => false, halfCap: (c: number) => c }));
import { DOWNTOWN_MAP, PROJECTILE_POOL_CAPACITY, ZOMBIE_POOL_CAPACITY, addPlayer, consumableIds, createWorld, freeProjectile, loadBalance, spawnProjectile, spawnZombie, weaponIds, type SimEvent } from "@topdown/shared";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";
import { setTvSound } from "../audio/ears";
import { FxView } from "./FxView";
import { SawClock } from "./meleeFx";
import { GunfireFx } from "./GunfireFx";
import { ProjectileView } from "./ProjectileView";
import { BloodTrailView } from "./BloodTrailView";
import type { ZombieView } from "./ZombieView";
import { streakScales } from "./weaponLook";
import { gf } from "./gunFx";
import { addGeneratedTexture } from "./city/canvasTexture";

/**
 * Story 9.16: the photoreal gunfire views on a fake scene, both ways (9.6 B2): the `gunfire` atlas ready at the run's
 * start → the new looks for the run; not ready → today's effects for the run (never a blank effect).
 */
const balance = loadBalance();
const QUIET = { waves: () => {}, zombies: () => {} };

function scene(keys: string[] = []) {
  const fs = fakeScene(keys);
  const sc = fs.scene as unknown as Record<string, unknown>;
  sc.time = { now: 1000 };
  sc.cameras = { main: { worldView: { x: 0, y: 0, width: 48, height: 32, contains: () => true } } };
  sc.tweens = { add: () => ({}), killTweensOf: () => {} };
  // today's rectangles (sold footprints, streaks): a fake object with the two setters they use
  const add = sc.add as Record<string, (...a: unknown[]) => FakeObject>;
  add.rectangle = () => Object.assign(add.circle!(), { setSize() { return this; }, setFillStyle() { return this; } });
  return fs;
}

/** A ZombieView stand-in recording the flashes. */
function zombies() {
  const lit: [number, number, number][] = [];
  const plain: number[] = [];
  const fireKills: [number, string, unknown][] = [];
  const zv = { flash: (id: number) => plain.push(id), flashLit: (id: number, dx: number, dy: number) => lit.push([id, dx, dy]), killed: () => null, diedLying: () => false, killDir: () => {}, strike: () => {}, burnt: () => false, explosion: () => {}, fireKill: (id: number, w: string, _x: number, _y: number, at: unknown) => fireKills.push([id, w, at]), deaths: { goreBlood: null, smear: null } };
  return { zv: zv as unknown as ZombieView, lit, plain, fireKills };
}

const gunfireFrames = (fs: { objects: FakeObject[] }) => fs.objects.filter((o) => o.texture === "fx_gunfire");
const visibleFrames = (fs: { objects: FakeObject[] }, name: string) => fs.objects.filter((o) => o.visible && o.frame === gf(name));

function fxView(keys: string[]) {
  const fs = scene(keys);
  const z = zombies();
  const fx = new FxView(fs.scene, z.zv, "me");
  fx.balance = balance;
  fx.world = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: QUIET });
  return { fs, fx, z };
}

describe("Story 9.16: FxView picks its look once per run (9.6 B2)", () => {
  it("atlas ready: the photoreal looks (no Phaser shapes); not ready: today's shapes, never both", () => {
    const on = fxView(["fx_gunfire"]);
    expect(on.fx.atlasReady).toBe(true);
    expect(on.fx.photo).not.toBeNull();
    on.fx.handle({ type: "weapon.fired", playerId: "me", weapon: "pistol", x: 10, y: 10, dirX: 1, dirY: 0 });
    on.fx.update(16);
    expect(visibleFrames(on.fs, "mz_pistol_0").length).toBe(1);
    expect(on.fs.objects.every((o) => o.texture === "fx_gunfire")).toBe(true);

    const off = fxView([]);
    expect(off.fx.atlasReady).toBe(false);
    expect(off.fx.photo).toBeNull();
    off.fx.handle({ type: "weapon.fired", playerId: "me", weapon: "pistol", x: 10, y: 10, dirX: 1, dirY: 0 });
    expect(off.fs.objects.length).toBe(1); // today's flash disc
    expect(gunfireFrames(off.fs).length).toBe(0);
  });

  it("MZ-A: a flash (3 frames over 50 ms), a light pool and 2 smoke wisps per shot; the flash is gone after 50 ms", () => {
    const { fs, fx } = fxView(["fx_gunfire"]);
    fx.handle({ type: "weapon.fired", playerId: "me", weapon: "smg", x: 10, y: 10, dirX: 0, dirY: 1 });
    fx.update(1);
    const c = fx.photo!.counts();
    expect(c.light).toBe(2);
    expect(c.smoke).toBe(2);
    const flash = visibleFrames(fs, "mz_pistol_0")[0] as FakeObject;
    expect(flash.rotation).toBeCloseTo(Math.PI / 2, 6); // down the barrel
    fx.update(17);
    expect(flash.frame).toBe(gf("mz_pistol_1"));
    fx.update(17);
    expect(flash.frame).toBe(gf("mz_pistol_2"));
    fx.update(20);
    expect(flash.visible).toBe(false);
    expect(fx.photo!.counts().smoke).toBe(2); // the wisps drift on (0.65 s)
  });

  it("SG-G: the shotgun's bloom replaces today's flash and 2.4 m cone; a pellet's end kicks dust", () => {
    const { fs, fx } = fxView(["fx_gunfire"]);
    fx.handle({ type: "weapon.fired", playerId: "me", weapon: "shotgun", x: 10, y: 10, dirX: 1, dirY: 0 });
    fx.update(1);
    expect(visibleFrames(fs, "sg_bloom_0").length).toBe(1);
    expect(visibleFrames(fs, "mz_shotgun_0").length).toBe(0);
    for (let k = 0; k < 8; k++) fx.pelletEnded(15, 10 + k * 0.1);
    fx.update(1);
    expect(fx.photo!.counts().dust).toBe(8);
  });

  it("Story 9.5 review N2: a gore kill's drops in all match the page (saw 9, shotgun 8, blast 8, axe 6 + 3 stump); Blood only: shotgun 6, blast 8, axe 6", () => {
    const drops = (kind: string, gore: boolean): number => {
      const { fx } = fxView(["fx_gunfire"]);
      fx.handle({ type: "zombie.killed", zombieId: 3, killerId: "me", x: 10, y: 10, weapon: "pistol" }); // the kill's own 6
      fx.photo!.goreBlood(10, 10, 1, 0, kind, 0.35, gore);
      fx.update(1);
      return fx.photo!.counts().killDrops ?? 0;
    };
    expect([drops("saw", true), drops("shotgun", true), drops("blast", true), drops("axe", true)]).toEqual([9, 8, 8, 9]);
    expect([drops("saw", false), drops("shotgun", false), drops("blast", false), drops("axe", false)]).toEqual([9, 6, 8, 6]);
  });

  it("HT-G: the lit flash with the hit's direction, an exit jet and 4 drops that stay 3 s", () => {
    const { fx, z } = fxView(["fx_gunfire"]);
    fx.handle({ type: "zombie.hit", zombieId: 4, x: 10, y: 10, dirX: 0, dirY: -1, damage: 5, weapon: "pistol", sourceId: "me" });
    expect(z.lit).toEqual([[4, 0, -1]]);
    expect(z.plain).toEqual([]);
    fx.update(1);
    expect(fx.photo!.counts().hitDrops).toBe(4);
    expect(fx.photo!.counts().mist).toBe(2);
    fx.update(2900);
    expect(fx.photo!.counts().hitDrops).toBe(4);
    expect(fx.photo!.counts().mist).toBe(0);
    fx.update(300);
    expect(fx.photo!.counts().hitDrops).toBe(0);
  });

  it("Story 9.5 review L1: every kill asks the zombie view for a fire kill first, with the scene's zone test (both looks)", () => {
    for (const keys of [["fx_gunfire"], []]) {
      const { fx, z } = fxView(keys);
      const at = (): boolean => true;
      fx.fireAt = at;
      fx.handle({ type: "zombie.killed", zombieId: 4, killerId: null, x: 3, y: 4, weapon: "" });
      expect(z.fireKills).toEqual([[4, "", at]]);
    }
  });

  it("BL-G: a kill after its hit (same frame) throws the pool downrange; a pool per kill, kept until the wave ends (9.5 DC-200)", () => {
    const { fs, fx } = fxView(["fx_gunfire"]);
    fx.handle({ type: "zombie.hit", zombieId: 7, x: 10, y: 10, dirX: 1, dirY: 0, damage: 50, weapon: "pistol", sourceId: "me" });
    fx.handle({ type: "zombie.killed", zombieId: 7, killerId: "me", x: 10, y: 10, weapon: "pistol" });
    fx.update(100);
    const pool = fs.objects.find((o) => o.visible && o.frame.startsWith(gf("blood_pool"))) as FakeObject;
    expect(pool).toBeDefined();
    expect(pool.rotation).toBeCloseTo(0, 6); // along +x, the shot
    expect(pool.x).toBeCloseTo(10.12, 5); // 0.12 m past the centre, downrange
    const c = fx.photo!.counts();
    expect([c.pools, c.gloss, c.killDrops, c.mist]).toEqual([1, 1, 6, 2 + 4]); // the hit's 2 jet puffs + the kill's 4 mist
    // Story 9.5 (DC-200): the blood stays until the wave ends (was: faded by 10 s), then fades out over 1 s
    fx.update(60_000);
    expect([fx.photo!.counts().pools, fx.photo!.counts().gloss, fx.photo!.counts().killDrops]).toEqual([1, 1, 6]);
    fx.handle({ type: "wave.ended", number: 1 });
    fx.update(500);
    expect(fx.photo!.counts().pools).toBe(1);
    fx.update(600);
    expect([fx.photo!.counts().pools, fx.photo!.counts().gloss, fx.photo!.counts().killDrops]).toEqual([0, 0, 0]);
  });

  it("BL-G: a quiet Chainsaw kill takes the swing's direction (its swing comes after it); a trap kill a seeded turn", () => {
    const { fs, fx } = fxView(["fx_gunfire"]);
    const w = fx.world as ReturnType<typeof createWorld>;
    fx.handle({ type: "zombie.killed", zombieId: 9, killerId: "me", x: 10, y: 9, weapon: "chainsaw" });
    fx.handle({ type: "melee.swung", playerId: "me", weapon: "chainsaw", x: 10, y: 10, dirX: 0, dirY: -1, arcDeg: 60, rangeM: 1.5, hits: 1 });
    expect(fx.photo!.counts().pools).toBe(0); // waits for the frame's swings
    fx.update(16);
    fx.update(30); // the pool shows after its 20 ms
    const pool = fs.objects.find((o) => o.visible && o.frame.startsWith(gf("blood_pool"))) as FakeObject;
    expect(pool.rotation).toBeCloseTo(-Math.PI / 2, 6);
    void w;
    // a trap kill: no hit, no swing → a seeded turn, drawn the same frame's end
    fx.handle({ type: "zombie.killed", zombieId: 11, killerId: null, x: 20, y: 20, weapon: "bear_trap" });
    fx.update(16);
    expect(fx.photo!.counts().pools).toBe(2);
  });

  it("ML-A: one sweep image + one glint per swing, swept in 4 frames, gone at 120 ms (axe 200 ms)", () => {
    const { fs, fx } = fxView(["fx_gunfire"]);
    fx.handle({ type: "melee.swung", playerId: "me", weapon: "machete", x: 10, y: 10, dirX: 1, dirY: 0, arcDeg: 110, rangeM: 1.8 });
    fx.handle({ type: "melee.swung", playerId: "me", weapon: "fire_axe", x: 20, y: 10, dirX: 1, dirY: 0, arcDeg: 140, rangeM: 2.2 });
    fx.update(1);
    expect(fx.photo!.counts().sweeps).toBe(2);
    expect(fx.photo!.counts().light).toBe(2);
    fx.update(60);
    expect(visibleFrames(fs, "sweep_machete_3").length).toBe(1);
    fx.update(60);
    expect(visibleFrames(fs, "sweep_machete_3").length).toBe(0);
    expect(fx.photo!.counts().sweeps).toBe(1); // the axe's lasts 200 ms
    fx.update(80);
    expect(fx.photo!.counts().sweeps).toBe(0);
  });

  it("CS-A: per cut 6 heavy drops that land and stay (the last 24), a growing smear, sparks as streaks", () => {
    const { fx } = fxView(["fx_gunfire"]);
    for (let k = 0; k < 6; k++) {
      fx.handle({ type: "melee.swung", playerId: "me", weapon: "chainsaw", x: 10, y: 10, dirX: 1, dirY: 0, arcDeg: 60, rangeM: 1.5, hits: 1 });
      fx.update(100);
    }
    const c = fx.photo!.counts();
    expect(c.sawSplats).toBe(24); // 36 thrown, the last 24 kept
    expect(c.sawSmear).toBe(1); // one smear, grown while the saw kept biting the same spot
    expect(fx.liveSparks).toBeGreaterThan(0);
    expect(fx.photo!.visibleSparks).toBe(fx.liveSparks);
  });

  it("BF-G: outlines from the footprint, jaws, the sold print, a 4 s wreck and splinters by material", () => {
    const { fx } = fxView(["fx_gunfire"]);
    fx.handle({ type: "building.repaired", buildingId: 1, playerId: "me", cost: 5, x: 10, y: 10 });
    fx.handle({ type: "building.upgraded", buildingId: 1, playerId: "me", cost: 5, toType: "metal_barricade", x: 10, y: 10 });
    fx.handle({ type: "bear_trap.snapped", buildingId: 2, x: 12, y: 12 } as SimEvent);
    fx.handle({ type: "building.sold", buildingId: 3, buildingType: "wood_barricade", ownerId: "me", rot: 0, x: 14, y: 14 } as SimEvent);
    fx.handle({ type: "building.destroyed", buildingId: 4, buildingType: "wood_barricade", ownerId: "me", gx: 10, gy: 10, rot: 0 });
    fx.update(1);
    const c = fx.photo!.counts();
    expect(c.rings).toBe(2);
    expect(c.splinters).toBe(6);
    expect(c.ghosts).toBe(1);
    fx.update(2000);
    expect(fx.photo!.counts().splinters).toBe(6); // they landed and stay 4 s
    fx.update(2500);
    expect(fx.photo!.counts().splinters).toBe(0);
    expect(fx.photo!.counts().bits).toBe(0); // the wreck halves too (4.45 s)
  });

  it("?fx=low halves the 9.16 caps and the per-event counts", () => {
    const full = GunfireFx.create(scene().scene, balance, ZOMBIE_POOL_CAPACITY, false)!;
    const low = GunfireFx.create(scene().scene, balance, ZOMBIE_POOL_CAPACITY, true)!;
    expect(low.caps().smoke).toBe(full.caps().smoke / 2);
    expect(low.caps().pools).toBe(full.caps().pools / 2);
    expect(low.caps().splinters).toBe(full.caps().splinters / 2);
    full.fired(0, 0, 1, 0, "pistol", 1);
    low.fired(0, 0, 1, 0, "pistol", 1);
    full.update(1);
    low.update(1);
    expect(low.counts().smoke).toBe(1);
    expect(full.counts().smoke).toBe(2);
  });

  it("destroy() destroys every object (today's sold footprints and snap rings too, fixed in passing)", () => {
    const off = fxView([]);
    off.fx.handle({ type: "building.sold", buildingId: 3, buildingType: "wood_barricade", ownerId: "me", rot: 0, x: 14, y: 14 } as SimEvent);
    off.fx.handle({ type: "bear_trap.snapped", buildingId: 2, x: 12, y: 12 } as SimEvent);
    off.fx.destroy();
    expect(off.fs.objects.length).toBeGreaterThan(1);
    expect(off.fs.objects.every((o) => o.destroyed)).toBe(true);
    const on = fxView(["fx_gunfire"]);
    on.fx.handle({ type: "zombie.hit", zombieId: 4, x: 10, y: 10, dirX: 0, dirY: -1, damage: 5, weapon: "pistol", sourceId: "me" });
    on.fx.update(1);
    on.fx.destroy();
    expect(on.fs.objects.every((o) => o.destroyed)).toBe(true);
  });
});

describe("Story 9.16 (TR-G): ProjectileView's head + one-frame tail", () => {
  it("2 images per slot (ADD), the tail grows from the muzzle, the turret's tail is cyan; a pellet's end calls back", () => {
    const fs = scene(["fx_gunfire"]);
    const ends: [number, number][] = [];
    const pv = new ProjectileView(fs.scene, PROJECTILE_POOL_CAPACITY, streakScales(balance), (x, y) => ends.push([x, y]));
    expect(pv.photo).toBe(true);
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: QUIET });
    const pool = w.projectiles;
    const shotgun = weaponIds(balance).indexOf("shotgun");
    const gun = spawnProjectile(pool, { x: 10, y: 10, dirX: 1, dirY: 0, speedMps: 60, rangeM: 9, damage: 1, pierce: 0, weaponIndex: 0, owner: null, advanceM: 0 });
    const turret = spawnProjectile(pool, { x: 10, y: 12, dirX: 1, dirY: 0, speedMps: 40, rangeM: 9, damage: 1, pierce: 0, weaponIndex: 0, owner: null, advanceM: 0, building: 5 });
    const pellet = spawnProjectile(pool, { x: 10, y: 14, dirX: 1, dirY: 0, speedMps: 60, rangeM: 5, damage: 1, pierce: 0, weaponIndex: shotgun, owner: null, advanceM: 0 });
    pv.update(pool, 1);
    expect(gunfireFrames(fs).length).toBe(6);
    expect(fs.objects.filter((o) => o.frame === gf("round_tail_turret")).length).toBe(1);
    expect(fs.objects.filter((o) => o.frame === gf("round_head_turret")).length).toBe(1);
    for (const id of [gun, turret, pellet]) {
      pool.prevX[id] = pool.x[id] as number;
      pool.x[id] = (pool.x[id] as number) + (pool.speedMps[id] as number) / 60;
    }
    pv.update(pool, 1);
    expect(pv.visibleCount).toBe(6);
    freeProjectile(pool, pellet);
    pv.update(pool, 1);
    expect(ends.length).toBe(1);
    expect(ends[0]?.[0]).toBeCloseTo(11, 5);
    expect(pv.visibleCount).toBe(4);
  });

  it("no atlas: today's streaks (one rectangle per slot)", () => {
    const fs = scene([]);
    const pv = new ProjectileView(fs.scene, PROJECTILE_POOL_CAPACITY, streakScales(balance));
    expect(pv.photo).toBe(false);
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: QUIET });
    spawnProjectile(w.projectiles, { x: 10, y: 10, dirX: 1, dirY: 0, speedMps: 60, rangeM: 9, damage: 1, pierce: 0, weaponIndex: 0, owner: null, advanceM: 0 });
    pv.update(w.projectiles, 1);
    expect(fs.objects.length).toBe(1);
    expect(gunfireFrames(fs).length).toBe(0);
  });
});

describe("Story 9.16 (BT-G): BloodTrailView's smear + alternating hand prints", () => {
  it("a smear, its gloss and a print per 0.35 m step, prints left / right in turn; the fog rule is kept", () => {
    const fs = scene(["fx_gunfire"]);
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: QUIET });
    const seen = spawnZombie(w, "crawler", 20, 10);
    const hidden = spawnZombie(w, "crawler", 40, 20);
    const tv = new BloodTrailView(fs.scene, 64);
    expect(tv.photoreal).toBe(true);
    tv.fog = { visibility: (x: number) => (x < 30 ? 1 : 0) };
    for (let k = 0; k < 20; k++) {
      for (const [id, x0, y] of [[seen, 20, 10], [hidden, 40, 20]] as const) {
        w.zombies.prevX[id] = w.zombies.x[id] as number;
        w.zombies.x[id] = x0 + k * 0.36;
        w.zombies.prevY[id] = w.zombies.y[id] = y;
      }
      tv.update(w, 1, 50, false);
    }
    const prints = fs.objects.filter((o) => o.visible && o.frame.startsWith(gf("hand_print")));
    const smears = fs.objects.filter((o) => o.visible && o.frame.startsWith(gf("trail_smear")));
    expect(smears.length).toBeGreaterThan(10);
    expect(prints.length).toBe(smears.length);
    expect([...prints, ...smears].every((m) => m.x < 30)).toBe(true); // none from the hidden Crawler
    const sides = prints.map((p) => Math.sign(p.y - 10));
    for (let i = 1; i < sides.length; i++) expect(sides[i]).toBe(-(sides[i - 1] as number));
    expect(fs.objects.some((o) => o.texture === "blood_trail")).toBe(false);
    tv.update(w, 1, 5100, false);
    expect(tv.visibleCount).toBe(0); // faded over 5 s
  });
});

describe("13.10a L3: an fx_gunfire atlas that became the 13.10a placeholder (1 × 1, nothing on screen)", () => {
  it("FxView and ProjectileView fall back to today's effects (never an invisible effect)", () => {
    const fs = scene([]);
    const textures = (fs.scene as unknown as { textures: { create: (k: string) => unknown } }).textures;
    const create = textures.create;
    let fails = 2; // both of addCanvasTexture's tries throw (B2) → the placeholder takes the key
    textures.create = (k: string) => {
      if (fails-- > 0) throw new Error("InvalidStateError");
      return create(k);
    };
    vi.stubGlobal("document", { createElement: () => fs.makeCanvas() });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const c = fs.makeCanvas();
      c.width = 64;
      c.height = 32;
      expect(addGeneratedTexture(fs.scene, "fx_gunfire", c, () => {})).not.toBeNull();
      vi.unstubAllGlobals();
      expect(fs.keys.has("fx_gunfire")).toBe(true); // the key exists, holding the placeholder
      const z = zombies();
      const fx = new FxView(fs.scene, z.zv, "me");
      expect(fx.atlasReady).toBe(false);
      expect(fx.photo).toBeNull();
      expect(new ProjectileView(fs.scene, PROJECTILE_POOL_CAPACITY, streakScales(balance)).photo).toBe(false);
      // BloodTrailView decides by the same line as ProjectileView (`lookup !== null || fxAtlasReady(…)`); its fallback
      // texture needs a real 2D canvas, which this fake scene has not.
      fx.balance = balance;
      fx.world = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: QUIET });
      fx.handle({ type: "weapon.fired", playerId: "me", weapon: "pistol", x: 10, y: 10, dirX: 1, dirY: 0 });
      expect(gunfireFrames(fs).length).toBe(0); // today's flash, nothing drawn from the placeholder
    } finally {
      warn.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

describe("Story 9.10 review M1: my Machete / Fire Axe hit sound online (the server's zombie.hit arrives later)", () => {
  {
    it("a local swing with a zombie in its arc plays the hit alone; an empty arc the swing (today's look: the same call, meleeSound.test.ts)", () => {
      const { fx } = fxView(["fx_gunfire"]);
      const w = fx.world as ReturnType<typeof createWorld>;
      spawnZombie(w, "walker", 11, 10);
      sfx.played.length = 0;
      // the online local swing: no hits, no zombie.hit in this frame
      fx.handle({ type: "melee.swung", playerId: "me", weapon: "machete", x: 10, y: 10, dirX: 1, dirY: 0, arcDeg: 110, rangeM: 1.8 });
      fx.update(16);
      fx.handle({ type: "melee.swung", playerId: "me", weapon: "fire_axe", x: 10, y: 10, dirX: -1, dirY: 0, arcDeg: 140, rangeM: 2.2 });
      fx.update(16);
      fx.handle({ type: "melee.swung", playerId: "mate", weapon: "machete", x: 10, y: 10, dirX: 1, dirY: 0, arcDeg: 110, rangeM: 1.8 });
      fx.update(16);
      expect(sfx.played.filter((n) => n.startsWith("weapon_"))).toEqual(["weapon_machete_hit", "weapon_axe_swing"]);
    });
  }
  it("designer S4 b: a recorded reload shorter than the reload gets the ready click at its end; a full-length one doesn't; a swap cancels it", () => {
    const { fx } = fxView(["fx_gunfire"]);
    sfx.recorded = true;
    sfx.short = ["hunting_rifle"];
    try {
      sfx.played.length = 0;
      fx.handle({ type: "weapon.reload_started", playerId: "me", weapon: "hunting_rifle", reloadS: 2.5 });
      fx.handle({ type: "weapon.reloaded", playerId: "me", weapon: "hunting_rifle" });
      fx.handle({ type: "weapon.reload_started", playerId: "me", weapon: "smg", reloadS: 1.6 });
      fx.handle({ type: "weapon.reloaded", playerId: "me", weapon: "smg" });
      expect(sfx.played).toEqual(["weapon_reloaded"]); // the rifle's click only
      sfx.played.length = 0;
      fx.handle({ type: "weapon.reload_started", playerId: "me", weapon: "hunting_rifle", reloadS: 2.5 });
      fx.handle({ type: "weapon.swap_started", playerId: "me" });
      fx.handle({ type: "weapon.reloaded", playerId: "me", weapon: "pistol" }); // a later reload of the new weapon (full-length)
      expect(sfx.played).toEqual(["stop:reload"]);
    } finally {
      sfx.recorded = false;
      sfx.short = [];
    }
  });
  it("review L1: my swap starting stops my reload's recording; a teammate's doesn't", () => {
    const { fx } = fxView(["fx_gunfire"]);
    sfx.played.length = 0;
    fx.handle({ type: "weapon.swap_started", playerId: "mate" });
    fx.handle({ type: "weapon.swap_started", playerId: "me" });
    expect(sfx.played).toEqual(["stop:mate:mate", "stop:reload"]); // Story 9.10a: the teammate's swap stops only their reload
    sfx.played.length = 0;
    // re-review RR1-2: going down or out doesn't cancel a reload in the sim (firing.ts), so its sound keeps going
    fx.handle({ type: "player.downed", playerId: "me" });
    fx.handle({ type: "player.out", playerId: "me" });
    expect(sfx.played).toEqual([]);
  });
});

describe("Story 9.10a: teammates' gun sounds (designer S3 a)", () => {
  for (const keys of [["fx_gunfire"], []]) {
    const look = keys.length > 0 ? "photoreal" : "today's look";
    it(`${look}: a living teammate's shot, swing and reload play as theirs, from where they stand; mine stay mine (no double)`, () => {
      const { fs, fx } = fxView(keys);
      // today's swing wedge draws slices: give the fake Graphics the path calls it uses
      const add = (fs.scene as unknown as { add: Record<string, (...a: unknown[]) => Record<string, unknown>> }).add;
      const graphics = add.graphics!.bind(add);
      add.graphics = (...a: unknown[]) => {
        const g = graphics(...a);
        for (const m of ["slice", "fillPath", "strokePath", "beginPath", "lineStyle", "arc"]) g[m] ??= () => g;
        return g;
      };
      const w = fx.world as ReturnType<typeof createWorld>;
      addPlayer(w, "me", 10, 10);
      addPlayer(w, "mate", 20, 12);
      sfx.played.length = 0;
      fx.handle({ type: "weapon.fired", playerId: "mate", weapon: "assault_rifle", x: 20.5, y: 12, dirX: 1, dirY: 0 }); // (no shotgun: the fake scene has no blast cone)
      fx.handle({ type: "weapon.fired", playerId: "me", weapon: "pistol", x: 10.5, y: 10, dirX: 1, dirY: 0 });
      expect(sfx.played).toEqual(["mate:mate:weapon_assault_rifle_fire@20.5,12", "weapon_pistol_fire"]);
      sfx.played.length = 0;
      fx.handle({ type: "weapon.reload_started", playerId: "mate", weapon: "shotgun", reloadS: 2.5 });
      fx.handle({ type: "weapon.reloaded", playerId: "mate", weapon: "shotgun" }); // no "ready" click for a teammate
      expect(sfx.played).toEqual([`mate:mate:reload_shotgun@20,12:2.5/${(balance.weapons.shotgun as { magazine: number }).magazine}`]);
      sfx.played.length = 0;
      // a Machete swing that hit (its zombie.hit drains in the same frame): the hit alone; a miss: the swing
      fx.handle({ type: "melee.swung", playerId: "mate", weapon: "machete", x: 20, y: 12, dirX: 1, dirY: 0, arcDeg: 110, rangeM: 1.8 });
      fx.handle({ type: "zombie.hit", zombieId: 0, x: 21, y: 12, dirX: 1, dirY: 0, damage: 1, weapon: "machete", sourceId: "mate" } as SimEvent);
      fx.update(16);
      fx.handle({ type: "melee.swung", playerId: "mate", weapon: "fire_axe", x: 20, y: 12, dirX: -1, dirY: 0, arcDeg: 140, rangeM: 2.2 });
      fx.handle({ type: "melee.swung", playerId: "mate", weapon: "chainsaw", x: 20, y: 12, dirX: -1, dirY: 0, arcDeg: 60, rangeM: 1.5 });
      fx.update(16);
      expect(sfx.played.filter((n) => n.startsWith("mate:"))).toEqual(["mate:mate:weapon_machete_hit@20,12", "mate:mate:weapon_axe_swing@20,12"]);
    });
  }
  it("Story 16.6 AC 4: on a TV every survivor has the sounds a phone plays for its own (reload clicks, saw, upgrade, sale, repair)", () => {
    const { fx } = fxView(["fx_gunfire"]);
    const w = fx.world as ReturnType<typeof createWorld>;
    for (const [i, id] of ["me", "a", "b", "c"].entries()) addPlayer(w, id, 10 + i, 10); // "me": the TV's stand-in
    const all = (): void => {
      for (const id of ["a", "b", "c"]) {
        fx.handle({ type: "weapon.reload_started", playerId: id, weapon: "pistol", reloadS: 1 }); // the mocked recording doesn't play
        fx.handle({ type: "weapon.reloaded", playerId: id, weapon: "pistol" });
        fx.handle({ type: "weapon.swapped", playerId: id, weapon: "chainsaw" } as SimEvent);
        fx.handle({ type: "building.repaired", playerId: id, x: 11, y: 10 } as SimEvent);
        fx.handle({ type: "building.upgraded", buildingId: 1, playerId: id, cost: 5, toType: "metal_barricade", x: 11, y: 10 });
        fx.handle({ type: "building.sold", ownerId: id, x: 11, y: 10, buildingType: "wood_barricade", gx: 20, gy: 20, rot: 0 } as unknown as SimEvent);
      }
    };
    const count = (n: string): number => sfx.played.filter((p) => p === n).length;
    sfx.played.length = 0;
    all();
    for (const n of ["weapon_reload_start", "weapon_reloaded", "weapon_chainsaw_start", "building_repaired", "building_upgraded", "building_sold"]) expect(count(n), `phone: ${n}`).toBe(0);
    setTvSound(true);
    all();
    setTvSound(false);
    for (const n of ["weapon_reload_start", "weapon_reloaded", "weapon_chainsaw_start", "building_repaired", "building_upgraded", "building_sold"]) expect(count(n), `TV: ${n}`).toBe(3);
  });
  it("nothing for a teammate not on the drawn world (held: dropped / quiet, 8.1; or gone)", () => {
    const { fx } = fxView(["fx_gunfire"]);
    sfx.played.length = 0;
    fx.handle({ type: "weapon.fired", playerId: "held", weapon: "pistol", x: 20, y: 12, dirX: 1, dirY: 0 });
    fx.handle({ type: "weapon.reload_started", playerId: "held", weapon: "pistol", reloadS: 1 });
    fx.handle({ type: "melee.swung", playerId: "held", weapon: "machete", x: 20, y: 12, dirX: 1, dirY: 0, arcDeg: 110, rangeM: 1.8 });
    fx.update(16);
    expect(sfx.played.filter((n) => n.startsWith("mate:"))).toEqual([]);
  });
  it("review L1: a shot fired just before the teammate went down still sounds (the patch's status is newer than the drained event)", () => {
    const { fx } = fxView(["fx_gunfire"]);
    const w = fx.world as ReturnType<typeof createWorld>;
    const down = addPlayer(w, "down", 20, 12);
    down.status = "downed"; // the latest patch; the shot drains at the render tick, fired while still alive
    const out = addPlayer(w, "out", 22, 12);
    out.status = "out";
    sfx.played.length = 0;
    fx.handle({ type: "weapon.fired", playerId: "down", weapon: "pistol", x: 20, y: 12, dirX: 1, dirY: 0 });
    fx.handle({ type: "melee.swung", playerId: "out", weapon: "fire_axe", x: 22, y: 12, dirX: 1, dirY: 0, arcDeg: 140, rangeM: 2.2 });
    fx.update(16);
    expect(sfx.played.filter((n) => n.startsWith("mate:"))).toEqual(["mate:down:weapon_pistol_fire@20,12", "mate:out:weapon_axe_swing@22,12"]);
  });
});

describe("Story 9.10c: teammates' throws (designer 2026-12-05 \"a\")", () => {
  for (const keys of [["fx_gunfire"], []]) {
    const look = keys.length > 0 ? "photoreal" : "today's look";
    it(`${look}: a teammate's grenade / molotov throw plays where they stand in their voices; mine stays mine (once); nothing for a held teammate or a medkit`, () => {
      const { fx } = fxView(keys);
      const w = fx.world as ReturnType<typeof createWorld>;
      addPlayer(w, "me", 10, 10);
      addPlayer(w, "mate", 20, 12);
      const ids = consumableIds(w.balance);
      const item = (id: string) => ids.indexOf(id as (typeof ids)[number]);
      expect(item("grenades")).toBeGreaterThanOrEqual(0);
      sfx.played.length = 0;
      fx.handle({ type: "consumable.used", playerId: "mate", item: item("grenades") });
      fx.handle({ type: "consumable.used", playerId: "mate", item: item("molotovs") });
      fx.handle({ type: "consumable.used", playerId: "me", item: item("grenades") });
      fx.handle({ type: "consumable.used", playerId: "me", item: item("molotovs") });
      fx.handle({ type: "consumable.used", playerId: "mate", item: item("medkit") });
      fx.handle({ type: "consumable.used", playerId: "held", item: item("grenades") }); // held (8.1) / gone: off the drawn world
      expect(sfx.played).toEqual(["mate:mate:weapon_grenade_throw@20,12", "mate:mate:weapon_molotov_throw@20,12", "weapon_grenade_throw", "weapon_molotov_throw"]);
    });
  }
  it("review L1: a woken tab's stale teammate throw stays silent and a stale saw swing doesn't run their saw", () => {
    const { fx } = fxView(["fx_gunfire"]);
    const w = fx.world as ReturnType<typeof createWorld>;
    addPlayer(w, "mate", 20, 12);
    fx.saw = new SawClock(150);
    const ids = consumableIds(w.balance);
    sfx.played.length = 0;
    fx.handle({ type: "consumable.used", playerId: "mate", item: ids.indexOf("grenades" as (typeof ids)[number]), ageS: 20 });
    fx.handle({ type: "consumable.used", playerId: "mate", item: ids.indexOf("grenades" as (typeof ids)[number]), ageS: 0.15 });
    expect(sfx.played).toEqual(["mate:mate:weapon_grenade_throw@20,12"]);
    const now = (fx as unknown as { scene: { time: { now: number } } }).scene.time.now;
    fx.handle({ type: "melee.swung", playerId: "mate", weapon: "chainsaw", x: 20, y: 12, dirX: 1, dirY: 0, arcDeg: 60, rangeM: 1.5, ageS: 20 });
    expect(fx.saw.running("mate", now)).toBe(false);
    fx.handle({ type: "melee.swung", playerId: "mate", weapon: "chainsaw", x: 20, y: 12, dirX: 1, dirY: 0, arcDeg: 60, rangeM: 1.5, ageS: 0.15 });
    expect(fx.saw.running("mate", now)).toBe(true);
  });
});
