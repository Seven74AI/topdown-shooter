import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, ZOMBIE_STATE, addPlayer, createWorld, killZombie, loadBalance, spawnZombie, type ZombieTypeId } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: () => {}, playWeaponReload: () => false }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { ZombieView } from "./ZombieView";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { CHAR_EXTENT_R } from "./city/spriteArt";
import { stalkerHips } from "./city/stalkerArt";
import { NEW_ZOMBIE_DRAW_R_M, NEW_ZOMBIE_EXTENT_R } from "./city/newZombieFrames";
import { DYING_DEPTH } from "./ZombieDeathView";
import { EyesView } from "./darkness/EyesView";
import { PLAN, blowStep, newPoseSample, strikeEndAt } from "./newZombiePlan";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

const balance = loadBalance();
const WINDUP_S = balance.zombies.types.stalker?.windupS as number;
const { CHASE, FROZEN, FROZEN_NEAR, WINDUP } = ZOMBIE_STATE;

function stage(type: ZombieTypeId = "stalker", streamed = false) {
  const fs = fakeScene();
  const time = { now: 1000 };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: { x: 0, y: 0, width: 48, height: 32, right: 48, bottom: 32 } } } });
  const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  const id = spawnZombie(w, type, 24, 16);
  const zv = new ZombieView(fs.scene as never, balance, 64, streamed);
  const z = w.zombies;
  const draw = (ms = 16, alpha = 1, paused = false): void => {
    time.now += ms;
    zv.update(w, alpha, paused);
  };
  /** One frame of running by (dx, dy). */
  const run = (dx: number, dy: number): void => {
    z.prevX[id] = z.x[id] as number;
    z.prevY[id] = z.y[id] as number;
    z.x[id] = (z.x[id] as number) + dx;
    z.y[id] = (z.y[id] as number) + dy;
    draw();
  };
  const stop = (state: number): void => {
    z.prevX[id] = z.x[id] as number;
    z.prevY[id] = z.y[id] as number;
    z.state[id] = state;
  };
  const img = (): FakeObject => zv.drawnImage(id) as unknown as FakeObject;
  /** Everything drawn where the zombie is (its picture, a second one fading over it, a gloss). */
  const on = (): string[] => fs.objects.filter((o) => o.visible && !o.destroyed && Math.hypot(o.x - (z.x[id] as number), o.y - (z.y[id] as number)) < 0.5).map((o) => o.frame.replace(/_[ab]_/, "_"));
  const look = (): readonly number[] => { const i = img(); return [i.x, i.y, i.rotation, i.displayWidth, i.displayHeight, i.alpha]; };
  return { fs, w, id, zv, z, draw, run, stop, img, on, look };
}
beforeEach(() => {
  clearCharCacheForTests();
  for (const t of ["stalker", "walker"] as const) for (const v of [0, 1, 2, 3]) {
    setLoopReadyForTests(t, v);
    for (const f of ANIM_FRAMES[t]) setCharReadyForTests(animFrame(t, v, f.key));
  }
});

describe("Story 15.4: the Stalker in the ZombieView", () => {
  it("its size is the picked page's, and one loop of its run is as long as its feet go", () => {
    expect(CHAR_EXTENT_R.stalker).toBe(NEW_ZOMBIE_EXTENT_R.stalker);
    expect(NEW_ZOMBIE_DRAW_R_M.stalker).toBe(0.35);
    expect(PLAN.stalker.loopS * (balance.zombies.types.stalker?.speedMps as number)).toBeCloseTo(5 / 2.6, 6);
  });

  for (const [state, pic, name] of [[FROZEN, "zx_stalker_still", "far"], [FROZEN_NEAR, "zx_stalker_near", "near"]] as const)
    it(`watched from ${name}: one picture, whole, in the frame its state changes, and nothing of it moves for a minute`, () => {
      const g = stage();
      for (let i = 0; i < 23; i++) g.run(0.06, 0.03);
      expect(g.on().every((f) => /^zombie_stalker_w\d/.test(f))).toBe(true);
      const angle = g.img().rotation;
      expect(angle).toBeCloseTo(Math.atan2(0.03, 0.06), 3); // running, its head doesn't sway either
      g.stop(state);
      g.draw();
      expect(g.on()).toEqual([pic]); // alone: no picture fades over it
      expect(g.img().rotation).toBe(angle);
      const before = g.look();
      for (let i = 0; i < 600; i++) {
        g.draw(100, (i % 7) / 7);
        expect(g.on()).toEqual([pic]);
        expect(g.look()).toEqual(before);
      }
      // the control: a Walker standing still breathes
      const c = stage("walker");
      c.draw();
      const w0 = c.look();
      c.draw(700);
      expect(c.look()).not.toEqual(w0);
      // nobody looks: it runs in the next frame, no picture fading over it
      g.z.state[g.id] = CHASE;
      g.run(0.1, 0);
      expect(g.on().every((f) => /^zombie_stalker_w\d/.test(f))).toBe(true);
    });

  it("a car pushes it while it is frozen: its body goes along, its look doesn't turn; a hit flashes it and moves nothing", () => {
    const g = stage();
    for (let i = 0; i < 5; i++) g.run(0.1, 0);
    g.stop(FROZEN);
    g.draw();
    g.run(0, 0.1);
    expect(g.img().rotation).toBe(0);
    expect(g.img().y).toBeCloseTo(16.1, 5);
    g.stop(FROZEN);
    g.draw();
    const before = g.look();
    g.zv.flashLit(g.id, 0, 1);
    for (let i = 0; i < 12; i++) {
      g.draw();
      expect(g.look()).toEqual(before);
    }
  });

  it("first seen frozen it faces the survivor (alone) or where the server says (online)", () => {
    const g = stage();
    addPlayer(g.w, "p1", 24, 26);
    g.stop(FROZEN);
    g.draw();
    expect(g.img().rotation).toBeCloseTo(Math.PI / 2, 5);
    const o = stage("stalker", true);
    addPlayer(o.w, "p1", 24, 26);
    o.stop(FROZEN);
    o.z.heading[o.id] = 128;
    o.draw();
    expect(Math.abs(o.img().rotation)).toBeCloseTo(Math.PI, 5);
    expect(o.on()).toEqual(["zx_stalker_still"]);
  });

  it("out of my view and back: whatever changed meanwhile, the first frame shows it as it is now", () => {
    for (const [was, now, pic] of [[CHASE, FROZEN, /^zx_stalker_still$/], [FROZEN, CHASE, /^zombie_stalker_w\d/], [WINDUP, CHASE, /^zombie_stalker_w\d/], [FROZEN_NEAR, FROZEN, /^zx_stalker_still$/], [WINDUP, FROZEN_NEAR, /^zx_stalker_near$/]] as const) {
      const g = stage("stalker", true);
      g.stop(was);
      for (let i = 0; i < 20; i++) g.draw();
      const n = g.z.aliveCount;
      g.z.aliveCount = 0; // the stream drops it
      g.draw();
      expect(g.on()).toEqual([]);
      g.z.aliveCount = n;
      g.z.heading[g.id] = 64;
      g.stop(now);
      g.draw();
      for (const f of g.on()) expect(f, `${was} to ${now}`).toMatch(pic);
      expect(g.on().length).toBeGreaterThan(0);
      expect(g.img().rotation).toBeCloseTo(Math.PI / 2, 5);
    }
  });

  const bodyPic = (g: ReturnType<typeof stage>): string => g.img().frame.replace(/_[ab]_/, "_");
  const legsPics = (g: ReturnType<typeof stage>): FakeObject[] => g.fs.objects.filter((o) => o.visible && !o.destroyed && /_legs\d/.test(o.frame));
  const legsNo = (o: FakeObject | undefined): number => Number(/_legs(\d+)$/.exec(o?.frame ?? "")?.[1] ?? NaN);

  it("unwatched to the end: its arms open and close over the whole windup, the hit's picture is there as the blow falls, the hands let go, then it runs on; one pair of legs under it, no picture fades", () => {
    const g = stage();
    addPlayer(g.w, "p1", 25, 16);
    g.draw();
    g.stop(WINDUP);
    const seen: string[] = [];
    const look = (list: string[]): void => {
      if (list[list.length - 1] !== bodyPic(g)) list.push(bodyPic(g));
      if (!/_w\d$/.test(bodyPic(g))) {
        expect(g.on()).toHaveLength(2);
        expect(legsPics(g)).toHaveLength(1);
        expect((legsPics(g)[0] as FakeObject).depth).toBeLessThan(g.img().depth);
        expect(legsPics(g)[0]?.alpha).toBe(1);
      }
    };
    for (let ms = 0; ms < WINDUP_S * 1000 - 1; ms += 10) {
      g.draw(10);
      look(seen);
    }
    expect(seen).toEqual(Array.from({ length: 14 }, (_, i) => `zx_stalker_blow${i + 1}`));
    for (let i = 0; i < 20; i++) g.draw(10); // the server is late: the hands wait
    expect(bodyPic(g)).toBe("zx_stalker_blow14");
    g.stop(CHASE);
    const after: string[] = [];
    for (let i = 0; i < 40; i++) {
      g.draw(10);
      look(after);
    }
    expect(after.slice(0, 4)).toEqual(["blow14", "after1", "after2", "after3"].map((k) => `zx_stalker_${k}`));
    expect(after[4]).toMatch(/^zombie_stalker_w\d$/);
    expect(after).toHaveLength(5);
    expect(legsPics(g)).toEqual([]);
  });

  it("35 D: the blow takes over the run's step without a jump, a foot lands as the hands close, and the run goes on from there: at full speed, walking after a player, stopped by one, wherever its step was", () => {
    for (const mps of [5, 4.5, 2, 0]) for (let before = 0; before < 60; before += 7) {
      const g = stage();
      const go = (v: number): void => { // 1/60 s
        g.z.prevX[g.id] = g.z.x[g.id] as number;
        g.z.prevY[g.id] = g.z.y[g.id] as number;
        g.z.x[g.id] = (g.z.x[g.id] as number) + v / 60;
        g.draw(1000 / 60);
      };
      for (let i = 0; i < 12 + before; i++) go(1.7); // (any step)
      const run = Number(/_w(\d)$/.exec(bodyPic(g))?.[1]) / 10;
      g.stop(WINDUP);
      let was = run;
      for (let i = 0; i < 36; i++) {
        go(mps);
        const now = legsNo(legsPics(g)[0]) / 20;
        const on = (now - was + 1.5) % 1 - 0.5;
        expect(on, `${mps} m/s, frame ${i}`).toBeGreaterThan(i === 0 ? -0.06 : -1e-9); // never back (its run has half as many pictures)
        expect(on, `${mps} m/s, frame ${i}`).toBeLessThan(0.13);
        was = now;
      }
      expect(Math.min(was % 0.5, 0.5 - (was % 0.5)), `${mps} m/s from ${run}: a foot lands`).toBeLessThan(0.051);
      g.stop(CHASE);
      for (let i = 0; i < 25; i++) go(1.7);
      const next = Number(/_w(\d)$/.exec(bodyPic(g))?.[1]) / 10;
      const gone = (25 * 1.7) / 60 / (5 / 2.6);
      expect(Math.abs(((next - was - gone + 10.5) % 1) - 0.5), "after it").toBeLessThan(0.11);
    }
  });

  it("35 D: let go in the middle of the blow (whoever stopped it runs), its legs run with it again: they don't crawl on to the landing they were at", () => {
    for (let from = 0; from < 1; from += 0.05) {
      const b = { pace: 0, toGo: -1 };
      let [at, legs, ground] = [from, 0, 0];
      for (let i = 1; i <= 36; i++) {
        const moved = i < 12 ? 0 : (4.5 / 60) * (2.6 / 5);
        const next = blowStep(at, moved, 1 / 60, 0.6 - i / 60, b);
        if (i >= 18) {
          legs += (next - at + 1) % 1;
          ground += moved;
        }
        at = next;
      }
      expect(Math.min(at % 0.5, 0.5 - (at % 0.5)), `from ${from}`).toBeLessThan(0.07);
      expect(legs, `from ${from}`).toBeGreaterThan(ground * 0.5);
    }
  });

  it("35 D: its legs go with the body: into the hit flash and out of it, into the shadows behind walls; killed in the blow it falls from a whole picture", () => {
    const g = stage();
    g.draw();
    g.stop(WINDUP);
    for (let i = 0; i < 20; i++) g.draw(10);
    const legs = legsPics(g)[0] as FakeObject;
    const out: unknown[] = [];
    const n = g.zv.shownImages(out as never);
    expect(out.slice(0, n)).toContain(legs);
    expect(out.slice(0, n)).toContain(g.img());
    const tint = (o: FakeObject): unknown => [o.tint, o.tintMode];
    const plain = tint(legs);
    g.zv.flashLit(g.id, 0, 1);
    expect(tint(legs)).not.toEqual(plain);
    expect(tint(legs)).toEqual(tint(g.img()));
    for (let i = 0; i < 25; i++) g.draw(10);
    expect(tint(legsPics(g)[0] as FakeObject)).toEqual(plain);
    g.zv.flash(g.id); // the plain white one
    expect(tint(legs)).not.toEqual(plain);
    expect(tint(legs)).toEqual(tint(g.img()));
    expect(g.zv.killed(g.id, "pistol")).not.toBe(null);
    expect(legsPics(g)).toEqual([]);
    g.z.aliveCount = 0;
    g.draw();
    const dying = g.fs.objects.filter((o) => o.visible && !o.destroyed && Math.abs(o.depth - DYING_DEPTH) < 0.001);
    expect(dying.map((o) => o.frame)[0]).toMatch(/^zx_stalker_[ab]_near$/);
  });

  it("35 D: its legs lie under its hips as the body leans into the blow, whichever way it runs, and the fog fades both", () => {
    for (const [dx, dy] of [[0.05, 0], [-0.03, 0.04]] as const) {
      const g = stage();
      for (let i = 0; i < 5; i++) g.run(dx, dy);
      g.stop(WINDUP);
      g.zv.fog = { visibility: () => 0.4 };
      const seen = new Set<number>();
      for (let i = 1; i <= 59; i++) {
        g.draw(10);
        const [legs, body] = [legsPics(g)[0] as FakeObject, g.img()];
        const k = Number(/blow(\d+)$/.exec(body.frame)?.[1]) / 14;
        const fwd = stalkerHips(k) - stalkerHips(0);
        seen.add(fwd);
        const run = Math.atan2(dy, dx);
        expect(legs.rotation).toBe(body.rotation);
        expect(legs.x - body.x, `blow ${k}`).toBeCloseTo(Math.cos(run) * fwd, 4);
        expect(legs.y - body.y, `blow ${k}`).toBeCloseTo(Math.sin(run) * fwd, 4);
        expect(body.alpha).toBeCloseTo(0.4, 5);
        expect(legs.alpha).toBe(body.alpha);
      }
      expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.02); // it does lean
    }
  });

  it("35 D: hit just before the blow, its legs come in as far faded as the body", () => {
    const g = stage();
    g.draw();
    g.zv.flashLit(g.id, 0, 1);
    const full = g.img().tint;
    g.draw(50);
    g.stop(WINDUP);
    g.draw(10);
    const legs = legsPics(g)[0] as FakeObject;
    expect(legs.tint).not.toBe(full);
    expect([legs.tint, legs.tintMode]).toEqual([g.img().tint, g.img().tintMode]);
  });

  it("35 D: the view gone, no picture of it stays, its legs' spare ones neither", () => {
    const g = stage();
    g.draw();
    g.stop(WINDUP);
    g.draw(10);
    const legs = legsPics(g)[0] as FakeObject;
    g.stop(FROZEN_NEAR);
    g.draw(10);
    expect([legs.visible, legs.destroyed]).toEqual([false, false]);
    g.zv.destroy();
    expect(legs.destroyed).toBe(true);
  });

  it("35 D: its run steps from picture to picture (a fade would show four legs), and frozen in the middle of a step it goes on from that step", () => {
    const g = stage();
    for (let i = 0; i < 60; i++) {
      g.run(0.03, 0);
      expect(g.on()).toHaveLength(1);
    }
    const was = bodyPic(g);
    g.stop(FROZEN);
    g.draw();
    expect(g.on()).toEqual(["zx_stalker_still"]);
    for (let i = 0; i < 100; i++) g.draw();
    g.z.state[g.id] = CHASE;
    g.run(0.001, 0);
    expect(g.on()).toEqual([was]);
  });

  it("watched while its arms open, or right after the blow: the frozen picture in that frame, no blow; the next windup starts from the first picture", () => {
    for (const at of [40, 200, 400, 590]) {
      const g = stage();
      addPlayer(g.w, "p1", 25, 16);
      g.draw();
      g.stop(WINDUP);
      for (let ms = 0; ms < at; ms += 10) g.draw(10);
      g.stop(FROZEN_NEAR);
      g.draw(10);
      expect(g.on(), `${at} ms`).toEqual(["zx_stalker_near"]);
      g.stop(CHASE);
      g.draw(10);
      expect(g.on().every((f) => /^zombie_stalker_w\d/.test(f))).toBe(true);
      g.stop(WINDUP);
      g.draw(10);
      expect(bodyPic(g)).toBe("zx_stalker_blow1");
    }
    const g = stage();
    g.draw();
    g.stop(WINDUP);
    for (let i = 0; i < 60; i++) g.draw(10);
    g.stop(CHASE);
    g.draw(10);
    g.stop(FROZEN_NEAR);
    g.draw(10);
    expect(g.on()).toEqual(["zx_stalker_near"]);
    g.stop(CHASE);
    g.draw(10);
    expect(g.on().every((f) => /^zombie_stalker_w\d/.test(f))).toBe(true); // the old blow doesn't play on
  });

  it("solo paused in the middle of the blow: the arms wait, and go on from there", () => {
    const g = stage();
    addPlayer(g.w, "p1", 25, 16);
    g.draw();
    g.stop(WINDUP);
    for (let i = 0; i < 20; i++) g.draw(10);
    const [shown, before] = [g.on(), g.look()];
    for (let i = 0; i < 100; i++) g.draw(16, 1, true);
    expect([g.on(), g.look()]).toEqual([shown, before]);
    for (let i = 0; i < 20; i++) g.draw(10);
    expect(g.on()).not.toEqual(shown);
    expect(g.on().join()).toMatch(/blow(9|10)\b/); // 0.4 s of the blow, not 2
  });

  it("alone, frozen, out of the drawn part and back: it faces where it did, not the player who walked round it; one that froze elsewhere meanwhile faces them", () => {
    for (const [moved, faces] of [[0, 0], [1, Math.PI / 2]] as const) {
      const g = stage();
      const p = addPlayer(g.w, "p1", 24.1 + moved, 26);
      g.run(0.1, 0);
      g.stop(FROZEN);
      g.draw();
      expect(g.img().rotation).toBe(0);
      const n = g.z.aliveCount;
      g.z.aliveCount = 0;
      for (let i = 0; i < 5; i++) g.draw();
      g.z.aliveCount = n;
      g.z.x[g.id] = (g.z.x[g.id] as number) + moved;
      g.stop(FROZEN);
      p.x = g.z.x[g.id] as number;
      for (let i = 0; i < 3; i++) g.draw();
      expect(g.img().rotation).toBeCloseTo(faces, 5);
    }
  });

  it("alone: a new one in the same slot, frozen at the same place, faces the player, not where the old one looked", () => {
    const g = stage();
    addPlayer(g.w, "p1", 24.1, 26);
    g.run(0.1, 0);
    g.stop(FROZEN);
    g.draw();
    expect(g.img().rotation).toBe(0);
    const [x, y, gen] = [g.z.x[g.id] as number, g.z.y[g.id] as number, g.z.generation[g.id]];
    killZombie(g.w, g.id, "p1", "pistol");
    g.w.tick += 1000; // the slot is held for a moment before it is used again
    let id = -1;
    for (let i = 0; i < 2000 && id !== g.id; i++) id = spawnZombie(g.w, "stalker", 2, 16); // until its slot comes round
    expect(id).toBe(g.id);
    expect(g.z.generation[id]).not.toBe(gen);
    [g.z.x[id], g.z.y[id]] = [x, y];
    g.stop(FROZEN);
    g.draw();
    expect(g.img().rotation).toBeCloseTo(Math.PI / 2, 5);
  });

  it("a phone that joins while it stands: its frozen picture shows as soon as that one is baked, the others may still be missing", () => {
    clearCharCacheForTests();
    const g = stage();
    g.stop(FROZEN);
    g.draw();
    expect(g.on()[0]).toMatch(/_w0$/);
    for (const v of [0, 1]) setCharReadyForTests(animFrame("stalker", v, "still"));
    g.draw();
    expect(g.on()).toEqual(["zx_stalker_still"]);
    g.stop(FROZEN_NEAR); // not baked yet
    g.draw();
    expect(g.on()[0]).toMatch(/_w0$/);
    g.stop(WINDUP); // nor are the arms
    g.draw();
    expect(g.on()[0]).toMatch(/_w0$/);
  });

  it("the letting go after the blow ends when the plan says, and it is drawn over the small ones, as the Looter", () => {
    const s = newPoseSample();
    expect([0, 0.29, 0.3, 5].map((t) => strikeEndAt(t, 0, s))).toEqual([true, true, false, false]);
    const depth = (t: ZombieTypeId): number => {
      const g = stage(t);
      g.draw();
      return g.img().depth;
    };
    expect(depth("stalker")).toBe(depth("looter"));
    expect(depth("stalker")).toBeGreaterThan(depth("walker"));
  });

  it("before its pictures are baked a frozen one still doesn't move: the run's first picture stands", () => {
    clearCharCacheForTests();
    const g = stage();
    g.run(0.1, 0);
    g.stop(FROZEN);
    g.draw();
    const before = g.look();
    expect(g.img().frame).toMatch(/_w0$/);
    for (let i = 0; i < 50; i++) {
      g.draw(50);
      expect(g.look()).toEqual(before);
    }
  });

  it("killed frozen, the fall starts from the frozen picture, where it stood", () => {
    const g = stage();
    g.run(0.1, 0);
    g.stop(FROZEN);
    g.draw();
    expect(g.zv.killed(g.id, "pistol")).not.toBe(null);
    g.z.aliveCount = 0;
    g.draw();
    const dying = (): FakeObject[] => g.fs.objects.filter((o) => o.visible && !o.destroyed && Math.abs(o.depth - DYING_DEPTH) < 0.001);
    expect(dying().map((o) => o.frame)[0]).toMatch(/^zx_stalker_[ab]_still$/);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      for (const o of dying()) {
        seen.add(o.frame.replace(/_[ab]_/, "_"));
        expect(o.x).toBeCloseTo(24.1, 5);
        expect(o.y).toBe(16);
      }
      g.draw();
    }
    expect([...seen]).toEqual(["still", "death1", "death2", "death3", "death4", "death5"].map((k) => `zx_stalker_${k}`));
  });

  it("a teammate kills a frozen one outside my screen: back there nothing stands, and a Walker in its slot looks like a Walker", () => {
    const g = stage("stalker", true);
    const cam = (g.fs.scene as unknown as { cameras: { main: { worldView: { x: number; right: number } } } }).cameras.main.worldView;
    g.run(0.1, 0);
    g.stop(FROZEN);
    g.draw();
    expect(g.on().join()).toContain("zx_stalker_still");
    [cam.x, cam.right] = [100, 148];
    g.draw();
    g.zv.killed(g.id, "pistol");
    killZombie(g.w, g.id, "p1", "pistol");
    for (let i = 0; i < 90; i++) g.draw(); // 1.4 s: longer than its fall (0.8 s)
    [cam.x, cam.right] = [0, 48];
    g.draw();
    expect(g.on().filter((f) => /stalker/.test(f))).toEqual([]);
    g.w.tick += 1000; // the slot is held for a moment before it is used again
    let id = -1;
    for (let i = 0; i < 2000 && id !== g.id; i++) id = spawnZombie(g.w, "walker", i % 2 ? 24.1 : 2, 16); // until its slot comes round
    expect(id).toBe(g.id);
    [g.z.x[id], g.z.prevX[id]] = [24.1, 24.1];
    g.draw();
    expect(g.on().length).toBeGreaterThan(0);
    expect(g.on().filter((f) => /stalker/.test(f))).toEqual([]);
  });

  it("in a blackout its eyes are on its head: upright near its middle, out ahead as it runs or reaches", () => {
    const g = stage();
    g.w.lights.blackoutPct = 20;
    const ev = new EyesView(g.fs.scene as never, balance);
    const ahead = (): number => {
      ev.update(g.w, g.zv, 24, 18, 10);
      const e = g.fs.objects.filter((o) => o.visible && !o.destroyed && /eyes/.test(o.frame));
      expect(e).toHaveLength(1);
      return Math.hypot((e[0] as FakeObject).x - g.img().x, (e[0] as FakeObject).y - g.img().y);
    };
    g.run(0.1, 0);
    expect(ahead()).toBeCloseTo(0.21, 5); // the middle of its head in the picture
    expect(ahead()).toBeCloseTo(PLAN.stalker.eyesM, 5);
    g.stop(FROZEN);
    g.draw();
    expect(ahead()).toBeCloseTo(PLAN.stalker.eyesStillM, 5);
    g.stop(FROZEN_NEAR);
    g.draw();
    expect(ahead()).toBeCloseTo(PLAN.stalker.eyesM, 5);
    const walker = stage("walker");
    walker.draw();
    expect(walker.zv.eyesAheadM(walker.id)).toBe(0); // where every zombie's are
  });
});
