import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, TICK_DT_S, ZOMBIE_STATE, createWorld, loadBalance, setScreamElapsedTicks, spawnZombie, type ZombieTypeId } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: () => {}, playWeaponReload: () => false }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { ZombieView } from "./ZombieView";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { NEW_ZOMBIE_DRAW_R_M, NEW_ZOMBIE_EXTENT_R } from "./city/newZombieFrames";
import { DYING_DEPTH } from "./ZombieDeathView";
import { PLAN } from "./newZombiePlan";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

const balance = loadBalance();
const allReady = (): void => {
  for (const t of ["screamer", "riot"] as const) for (const v of [0, 1]) {
    setLoopReadyForTests(t, v);
    for (const f of ANIM_FRAMES[t]) setCharReadyForTests(animFrame(t, v, f.key));
  }
};
function stage(type: ZombieTypeId, streamed = false) {
  const fs = fakeScene();
  const time = { now: 1000 };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: { x: 0, y: 0, width: 48, height: 32, right: 48, bottom: 32 } } } });
  const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  const id = spawnZombie(w, type, 24, 16);
  const zv = new ZombieView(fs.scene as never, balance, 64, streamed);
  const seen: { t: number; u: number }[] = [];
  const draw = (ms: number): void => {
    time.now += ms;
    zv.update(w, 1);
    seen.length = 0;
    zv.forEachScream((_id, _x, _y, t, _w, u) => seen.push({ t, u }));
  };
  const img = (): FakeObject => zv.drawnImage(id) as unknown as FakeObject;
  return { fs, w, id, zv, draw, img, seen, z: w.zombies };
}
beforeEach(() => {
  clearCharCacheForTests();
  allReady();
});

/** Stories 14.3 / 14.4: the real art on the simulation's state and events. */
describe("the Screamer and the Riot zombie in the ZombieView", () => {
  it("the plan's times and reach are the balance's", () => {
    const s = balance.zombies.types.screamer?.scream;
    expect([s?.windupS, s?.screamS, s?.recoverS, s?.radiusM]).toEqual([PLAN.screamer.warnS, PLAN.screamer.screamS, PLAN.screamer.settleS, PLAN.screamer.waveM]);
    expect(balance.zombies.types.riot?.windupS).toBe(PLAN.riot.shove.windupS);
  });

  it("each type shows both its looks, picked by the zombie's slot and generation, at the plan's size; a zombie keeps its look", () => {
    for (const t of ["screamer", "riot"] as const) {
      const looks = new Set<string>();
      for (let k = 0; k < 6; k++) {
        const g = stage(t);
        g.z.generation[g.id] = k;
        g.draw(16);
        const look = g.img().texture;
        looks.add(look);
        expect(g.img().displayWidth).toBeCloseTo(2 * NEW_ZOMBIE_DRAW_R_M[t] * NEW_ZOMBIE_EXTENT_R[t], 1);
        for (let i = 0; i < 20; i++) g.draw(100);
        expect(g.img().texture).toBe(look);
      }
      expect([...looks].sort()).toEqual([`chars_${t}_a`, `chars_${t}_b`]);
    }
  });

  it("warning, scream, walk: on the simulation's ticks", () => {
    const g = stage("screamer");
    g.draw(16);
    expect(g.img().frame).toMatch(/^zombie_screamer_[ab]_w\d$/);
    g.z.state[g.id] = ZOMBIE_STATE.WINDUP;
    const frames: string[] = [];
    for (let k = 0; k < 30; k++) {
      setScreamElapsedTicks(g.w, g.id, k);
      g.draw(50);
      expect(g.seen).toHaveLength(1);
      expect(Math.abs((g.seen[0]?.t ?? -9) - k * TICK_DT_S)).toBeLessThanOrEqual(TICK_DT_S + 1e-6);
      frames.push(g.img().frame.replace(/_[ab]_/, "_"));
    }
    expect([...new Set(frames)].slice(-2)).toEqual(["zx_screamer_inhale", "zx_screamer_warn"]);
    g.z.state[g.id] = ZOMBIE_STATE.SCREAM;
    setScreamElapsedTicks(g.w, g.id, 0);
    g.draw(50);
    setScreamElapsedTicks(g.w, g.id, 2);
    g.draw(100);
    expect(g.img().frame).toMatch(/^zx_screamer_[ab]_scream$/);
    expect(g.seen[0]?.u).toBeCloseTo(0.1, 1);
    g.z.state[g.id] = ZOMBIE_STATE.CHASE;
    g.draw(50);
    expect(g.img().frame).toMatch(/^zombie_screamer_[ab]_w\d$/);
    expect(g.seen).toHaveLength(0);
  });

  it("its thrown-back face shows from the head's snap to its return: the blackout's eyes move to the sockets (`EyesView`)", () => {
    const g = stage("screamer");
    g.draw(16);
    expect(g.zv.faceUp(g.id)).toBe(false);
    g.z.state[g.id] = ZOMBIE_STATE.WINDUP;
    const at = (k: number): boolean => {
      setScreamElapsedTicks(g.w, g.id, k);
      g.draw(50);
      g.draw(1);
      return g.zv.faceUp(g.id);
    };
    expect([at(0), at(4), at(29)]).toEqual([false, true, true]);
    g.z.state[g.id] = ZOMBIE_STATE.SCREAM;
    expect([at(0), at(15), at(23)]).toEqual([true, true, false]);
    g.z.state[g.id] = ZOMBIE_STATE.CHASE;
    g.draw(50);
    expect(g.zv.faceUp(g.id)).toBe(false);
  });

  it("joining online in the middle of a warning: the first frame already shows its middle, and a stopped stream doesn't run ahead", () => {
    const g = stage("screamer", true);
    g.z.state[g.id] = ZOMBIE_STATE.WINDUP;
    setScreamElapsedTicks(g.w, g.id, 24); // what the mirror does with the streamed byte
    g.draw(16);
    expect(g.img().frame).toMatch(/^zx_screamer_[ab]_warn$/);
    expect(g.seen[0]?.t).toBeCloseTo(1.2, 5);
    for (let i = 0; i < 60; i++) g.draw(100);
    expect(g.seen[0]?.t).toBeLessThanOrEqual(1.25 + 1e-5);
  });

  it("the ring's clock runs while the pictures still bake: the body walks, the warning is still told", () => {
    clearCharCacheForTests();
    const g = stage("screamer");
    g.z.state[g.id] = ZOMBIE_STATE.WINDUP;
    setScreamElapsedTicks(g.w, g.id, 10);
    g.draw(16);
    expect(g.img().frame).toMatch(/_w0$/);
    expect(g.seen[0]?.t).toBeCloseTo(0.5, 5);
  });

  it("the shield keeps pointing where the rules hold it, also while he pulls back; the shove follows the windup", () => {
    const g = stage("riot");
    g.w.players.clear?.();
    g.z.facing[g.id] = 1;
    g.draw(16);
    g.z.state[g.id] = ZOMBIE_STATE.WINDUP;
    for (let i = 0; i < 6; i++) {
      g.draw(50);
      expect(g.img().rotation).toBeCloseTo(1, 5);
    }
    expect(g.img().frame).toMatch(/^zx_riot_[ab]_pull$/);
    g.z.state[g.id] = ZOMBIE_STATE.CHASE;
    g.draw(50);
    g.draw(100);
    expect(g.img().frame).toMatch(/^zx_riot_[ab]_shove$/);
    g.draw(600);
    expect(g.img().frame).toMatch(/^zombie_riot_/);
  });

  it("a blocked bullet ducks him, without the hit flash or the flinch; a wound twists him", () => {
    const g = stage("riot");
    g.draw(16);
    g.zv.blocked(g.id);
    g.draw(100);
    expect(g.img().frame).toMatch(/^zx_riot_[ab]_brace$/);
    expect(g.img().tint).toBe(0xffffff);
    g.draw(1000);
    expect(g.img().frame).toMatch(/^zombie_riot_/);
    for (const hit of [() => g.zv.flash(g.id), () => g.zv.flashLit(g.id, 1, 0)]) {
      hit();
      g.draw(100);
      expect(g.img().frame).toMatch(/^zx_riot_[ab]_flinch$/);
      g.draw(1000);
    }
  });

  it("a Screamer's hit claws", () => {
    const g = stage("screamer");
    g.draw(16);
    g.zv.strike(g.id);
    expect(g.zv.strikes).toBe(1);
    g.draw(100);
    expect(g.img().frame).toMatch(/^zx_screamer_[ab]_strike$/);
    g.draw(500);
    expect(g.img().frame).toMatch(/^zombie_screamer_/);
  });

  it("killed in its warning, the fall starts from the warning's picture; every weapon plays the whole-body fall", () => {
    for (const weapon of ["pistol", "fire_axe", "chainsaw", "shotgun", "grenades", "flamethrower"]) {
      for (const t of ["screamer", "riot"] as const) {
        const g = stage(t);
        g.draw(16);
        if (t === "screamer") {
          g.z.state[g.id] = ZOMBIE_STATE.WINDUP;
          setScreamElapsedTicks(g.w, g.id, 20);
          g.draw(16);
        }
        let blood = 0;
        g.zv.deaths.goreBlood = () => blood++;
        expect(g.zv.killed(g.id, weapon), `${t} ${weapon}`).not.toBe(null);
        g.z.aliveCount = 0;
        const body = (): FakeObject => g.fs.objects.find((o) => o.visible && o.depth === DYING_DEPTH) as FakeObject;
        g.draw(1);
        expect(body().frame).toMatch(t === "screamer" ? /^zx_screamer_[ab]_warn$/ : /^zombie_riot_/);
        g.draw(790);
        expect(body().frame, `${t} ${weapon}`).toMatch(t === "screamer" ? /^zx_screamer_[ab]_heap$/ : /^zx_riot_[ab]_down$/);
        expect(g.zv.deaths.pieceCount).toBe(0);
        expect(blood).toBe(["fire_axe", "chainsaw", "shotgun", "grenades"].includes(weapon) ? 1 : 0);
        expect(g.zv.deaths.dustBursts).toBe(t === "riot" && weapon !== "flamethrower" ? 1 : 0);
        g.draw(500);
        expect(g.zv.deaths.playing).toBe(0);
      }
    }
  });
});
