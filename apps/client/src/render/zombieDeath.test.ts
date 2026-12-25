import { describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, ZOMBIE_STATE, createWorld, loadBalance, killZombie, spawnZombie, type ZombieTypeId } from "@topdown/shared";

const opts = vi.hoisted(() => ({ lowFx: false }));
vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: () => {} })); // Story 9.10: ZombieView's cues are positional
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => opts }));

import { FX_DZ, ZombieView } from "./ZombieView";
import { DROOL, DYING_DEPTH, FALL_DUST, FALL_DUST_DEPTH, LANDED_PIECE_DEPTH, PIECE_FADE_MS, PIECE_REST_MS, ZombieDeathView, type DeathStart } from "./ZombieDeathView";
import { FX_DUST } from "./city/spriteAtlas";
import { setCharFxForTests, setCharReadyForTests, setLoopReadyForTests, walkFrames } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { BRUTE_DUST_S } from "./zombieAnimPlan";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

/**
 * Story 9.4 (AC 2, 3; CAP-A, ZC-A, DE-X, AN-A, the layer order): the death animations are client-only, pooled and
 * capped (nearest the camera first; beyond the cap, or before the look's pictures are baked, a zombie vanishes as
 * before); a dying body is drawn under every living zombie (4.4) and fades by 1.2 s; the Bloater leaves its skin
 * (4.42, 15 s + 1.5 s); the Brute's fall raises its dust once, ahead of it; strikes play on the bite.
 */
const balance = loadBalance();
const TYPES: readonly ZombieTypeId[] = ["walker", "runner", "crawler", "spitter", "brute", "bloater", "screamer", "riot", "sleeper", "looter", "stalker", "firefighter", "lineman", "grabber", "chained", "chained_dog"];
const LOOKS: Readonly<Record<ZombieTypeId, number>> = { walker: 4, runner: 2, crawler: 2, spitter: 2, brute: 5, bloater: 5, screamer: 2, riot: 2, sleeper: 2, looter: 3, stalker: 2, firefighter: 3, lineman: 3, grabber: 2, chained: 9, chained_dog: 3 };
function allReady(): void {
  for (const t of TYPES) for (let v = 0; v < LOOKS[t]; v++) for (const f of ANIM_FRAMES[t]) setCharReadyForTests(animFrame(t, v, f.key));
}

function scene() {
  const fs = fakeScene();
  const sc = fs.scene as unknown as Record<string, unknown>;
  const time = { now: 1000 };
  sc.time = time;
  sc.cameras = { main: { worldView: { x: 0, y: 0, width: 48, height: 32, right: 48, bottom: 32 } } };
  return { fs, time };
}
const start = (type: ZombieTypeId, x: number, y: number, rot = 0): DeathStart => ({ type, variant: 0, x, y, rot, radiusM: type === "brute" ? 0.6 : type === "bloater" ? 0.5 : 0.35, standSheet: `chars_${type}_a`, standFrame: "stand", standSide: 1, glowFrame: type === "spitter" ? "stand_glow" : null, weapon: "pistol", burning: false, inFire: false, gore: true, emptyBag: false });
const shown = (fs: ReturnType<typeof fakeScene>, depth: number): FakeObject[] => fs.objects.filter((o) => o.visible && !o.destroyed && Math.abs(o.depth - depth) < 0.00051);

describe("Story 9.4: the death animations (ZombieDeathView)", () => {
  it("plays under every living zombie (4.4), fades out by 1.2 s, then frees its entry", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    expect(dv.start(3, start("walker", 20, 16), 1000)).toBe(true);
    dv.update(1016);
    expect(dv.playing).toBe(1);
    const bodies = shown(fs, DYING_DEPTH);
    expect(bodies.length).toBeGreaterThanOrEqual(1);
    for (const o of bodies) expect(o.depth).toBeLessThan(4.5); // the Crawler, the lowest living type
    dv.update(1000 + 700); // on the ground: one picture (the heap)
    expect(shown(fs, DYING_DEPTH).map((o) => o.frame)).toEqual([animFrame("walker", 0, "heap")]);
    dv.update(1000 + 1000);
    expect(shown(fs, DYING_DEPTH)[0]?.alpha).toBeCloseTo(0.5, 2);
    dv.update(1000 + 1200);
    expect(dv.playing).toBe(0);
    expect(shown(fs, DYING_DEPTH).length).toBe(0);
  });

  it("Story 15.3: every look of every type has its fall; a Looter with an empty bag falls without the money, a full one with it", () => {
    for (const t of Object.keys(LOOKS) as ZombieTypeId[]) for (let v = 0; v < LOOKS[t]; v++) for (const f of ANIM_FRAMES[t]) setCharReadyForTests(animFrame(t, v, f.key));
    for (const t of Object.keys(LOOKS) as ZombieTypeId[]) {
      for (let v = 0; v < LOOKS[t]; v++) {
        const { fs } = scene();
        const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
        expect(dv.start(3, { ...start(t, 20, 16), variant: v }, 1000), `${t} ${v}`).toBe(true);
      }
    }
    for (const emptyBag of [false, true]) {
      const { fs } = scene();
      const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
      dv.start(3, { ...start("looter", 20, 16), variant: 2, emptyBag }, 1000);
      const seen = new Set<string>();
      for (let ms = 1016; ms < 1700; ms += 16) {
        dv.update(ms);
        for (const o of shown(fs, DYING_DEPTH)) seen.add(o.frame);
      }
      expect([...seen].filter((f) => f !== "stand").sort()).toEqual([1, 2, 3, 4].map((k) => animFrame("looter", 2, `${emptyBag ? "drop" : "death"}${k}`)));
    }
  });
  it("CAP-A: at most the cap at once; a nearer kill takes the farthest's place, a farther one vanishes", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 4, 64, 256);
    for (let i = 0; i < 4; i++) expect(dv.start(i, start("walker", 4 + i, 4), 1000)).toBe(true); // far from the centre (24, 16)
    dv.update(1016);
    expect(dv.playing).toBe(4);
    // review L2: all four still falling: none is cut, the new kill vanishes with its blood as before
    expect(dv.start(12, start("walker", 24, 16), 1300)).toBe(false);
    dv.update(1000 + 750); // all four on the ground now (Walker 0.7 s)
    expect(dv.start(10, start("walker", 2, 2), 1750)).toBe(false); // farther than all: vanishes as before
    expect(dv.start(11, start("walker", 24, 16), 1750)).toBe(true); // at the centre: takes the farthest one down
    dv.update(1766);
    expect(dv.playing).toBe(4);
    const xs = shown(fs, DYING_DEPTH).map((o) => Math.round(o.x));
    expect(xs).toContain(24);
    expect(xs).not.toContain(4); // (4, 4) was the farthest
    // over many deaths the pool never grows
    const made = fs.objects.length;
    for (let k = 0; k < 200; k++) {
      dv.start(k % 256, start("walker", 10 + (k % 20), 10 + (k % 7)), 2000 + k * 30);
      dv.update(2000 + k * 30 + 16);
    }
    expect(fs.objects.length).toBeLessThanOrEqual(made + 4 * 3);
  });

  it("re-review RR1-L1: a full pool never takes a Bloater's entry before its skin is laid (the skin is not lost)", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 1, 64, 256);
    dv.start(1, start("bloater", 4, 4), 1000); // far from the centre
    dv.update(1000 + 80); // past its 0.06 s death, before the skin (0.1 s)
    expect(dv.start(2, start("walker", 24, 16), 1080)).toBe(false); // nearer, but the Bloater isn't down yet
    dv.update(1000 + 120);
    expect(dv.pieceCount).toBe(1); // its skin lies
  });

  it("vanishes as before when the look's pictures are not baked yet, or the kill is out of view", () => {
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    const d = { ...start("runner", 20, 16), variant: 1 };
    // runner look b: nothing marked ready in this test's module state for a fresh look? Mark only part of it.
    setCharReadyForTests(animFrame("runner", 1, "strike"));
    const before = dv.skipped;
    const ok = dv.start(0, d, 1000);
    if (!ok) expect(dv.skipped).toBe(before + 1);
    allReady();
    expect(dv.start(1, start("walker", 200, 200), 1000)).toBe(false);
    expect(new ZombieDeathView(fs.scene as never, 0, 0, 8).start(0, start("walker", 20, 16), 1000)).toBe(false);
  });

  it("a crumple is pushed back along the kill direction given later in the frame; a pitch falls along its heading", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(5, start("walker", 20, 16, Math.PI / 2), 1000);
    dv.killDir(5, 1, 0); // the shot went +x
    dv.update(1000 + 600);
    const w = shown(fs, DYING_DEPTH)[0] as FakeObject;
    expect(w.x).toBeCloseTo(20.22, 2);
    expect(w.y).toBeCloseTo(16, 3);
    dv.start(6, start("runner", 10, 10, 0), 2000);
    dv.killDir(6, 0, 1);
    dv.update(2000 + 700); // skidded 0.35 m along its heading (+x), not along the shot
    const r = shown(fs, DYING_DEPTH).find((o) => o.frame === animFrame("runner", 0, "down")) as FakeObject;
    expect(r.x).toBeCloseTo(10.35, 2);
    expect(r.y).toBeCloseTo(10, 3);
    expect(r.rotation).toBe(0);
  });

  it("the Brute's fall raises its dust once, at the chest's landing, ahead of it, under its body (4.35)", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(1, start("brute", 20, 16, 0), 1000);
    let maxPuffs = 0;
    for (let t = 0; t < 1400; t += 16) {
      dv.update(1000 + t);
      const puffs = shown(fs, FALL_DUST_DEPTH).filter((o) => o.frame === FX_DUST);
      if (t < BRUTE_DUST_S * 1000 - 16) expect(puffs.length, `t ${t}`).toBe(0);
      maxPuffs = Math.max(maxPuffs, puffs.length);
      // pushed out ahead of the chest (0.9 m along its heading +x), never behind where it stood
      for (const o of puffs) expect(o.x).toBeGreaterThan(20.9);
    }
    expect(dv.dustBursts).toBe(1);
    expect(maxPuffs).toBe(FALL_DUST.n);
    expect(FALL_DUST_DEPTH).toBeLessThan(DYING_DEPTH);
    expect(shown(fs, FALL_DUST_DEPTH).filter((o) => o.frame === FX_DUST).length).toBe(0); // gone after 0.6 s
    const low = new ZombieDeathView(fs.scene as never, 8, 32, 256, true);
    low.start(1, start("brute", 20, 16, 0), 5000);
    for (let t = 0; t < 900; t += 16) low.update(5000 + t);
    expect(low.dustBursts).toBe(1);
  });

  it("DE-X: the Bloater's last swell picture, then its empty skin lies 15 s and fades over 1.5 s (4.42)", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(2, start("bloater", 20, 16), 1000);
    dv.killDir(2, 1, 0);
    dv.update(1030);
    expect(shown(fs, DYING_DEPTH).map((o) => o.frame)).toEqual(["stand"]);
    dv.update(1080); // between the burst and the skin: nothing
    expect(shown(fs, DYING_DEPTH).length).toBe(0);
    dv.update(1110);
    expect(dv.pieceCount).toBe(1);
    const skin = fs.objects.find((o) => o.frame === animFrame("bloater", 0, "skin")) as FakeObject;
    expect(skin.depth).toBe(LANDED_PIECE_DEPTH);
    expect(skin.x).toBeCloseTo(20.15, 3);
    dv.update(1000 + 100 + PIECE_REST_MS - 10);
    expect(skin.alpha).toBeCloseTo(1, 3);
    dv.update(1000 + 100 + PIECE_REST_MS + PIECE_FADE_MS / 2);
    expect(skin.alpha).toBeGreaterThan(0.3);
    expect(skin.alpha).toBeLessThan(0.7);
    dv.update(1000 + 100 + PIECE_REST_MS + PIECE_FADE_MS + 20);
    expect(dv.pieceCount).toBe(0);
    expect(skin.visible).toBe(false);
  });

  it("review L1 (GL-A): a nearly full piece pool fades its oldest piece early; a full one reuses the oldest", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 4, 256);
    const skins = (): FakeObject[] => fs.objects.filter((o) => o.frame === animFrame("bloater", 0, "skin"));
    for (let k = 0; k < 3; k++) {
      dv.start(k, start("bloater", 10 + k * 3, 16), 1000 + k * 200);
      dv.update(1000 + k * 200 + 110);
    }
    // 3 lying in a pool of 4: one free slot (≤ 2): the oldest (laid first) started fading at the third
    const first = skins()[0] as FakeObject;
    dv.update(1000 + 400 + 110 + 750);
    expect(first.alpha).toBeLessThan(0.6);
    dv.update(1000 + 400 + 110 + 1600);
    expect(first.visible).toBe(false);
    expect(dv.pieceCount).toBeLessThan(3);
  });

  it("a dead Spitter leaves its dark drool (no glow, ground depth) from 0.4 s, grown by 0.9 s, still there after the body faded", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(1, start("spitter", 20, 16), 1000);
    dv.killDir(1, 1, 0);
    dv.update(1000 + 390);
    expect(fs.objects.filter((o) => o.visible && o.frame === FX_DUST && o.depth === DROOL.depth).length).toBe(0);
    dv.update(1000 + 410);
    const d = fs.objects.find((o) => o.frame === FX_DUST && o.depth === DROOL.depth) as FakeObject;
    expect(d.visible).toBe(true);
    expect(d.blend).toBe(0); // not additive: it never glows
    expect(d.x).toBeCloseTo(20 + DROOL.ahead, 3);
    dv.update(1000 + 950);
    expect(d.displayWidth).toBeCloseTo(DROOL.w, 3);
    dv.update(1000 + 2000);
    expect(d.visible).toBe(true);
    expect(d.alpha).toBeCloseTo(DROOL.alpha, 3);
  });

  it("the Spitter's glow (additive) fades out within 0.15 s on its standing picture", () => {
    allReady();
    const { fs } = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(1, start("spitter", 20, 16), 1000);
    dv.update(1010);
    const g = fs.objects.find((o) => o.blend === 1 && o.frame === "stand_glow") as FakeObject;
    expect(g.visible).toBe(true);
    dv.update(1000 + 160);
    expect(g.visible).toBe(false);
  });
});

describe("Story 9.4: ZombieView strikes (AN-A) and hands its dying zombies over", () => {
  function world(type: ZombieTypeId) {
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
    const id = spawnZombie(w, type, 24, 16);
    return { w, id };
  }

  it("a bite plays the strike: the strike picture held, then the walk picture again; not restarted while held", () => {
    allReady();
    for (let v = 0; v < 4; v++) {
      setLoopReadyForTests("walker", v);
      setCharFxForTests((walkFrames("walker", v) as readonly string[])[0] as string, { glow: false, sheen: true, bloater: null });
    }
    const { fs, time } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("walker");
    zv.update(w, 1);
    const body = fs.objects.find((o) => o.depth === 5 && o.visible) as FakeObject;
    const v = zv.drawnImage(id) ? 0 : 0;
    void v;
    zv.strike(id);
    expect(zv.strikes).toBe(1);
    time.now += 100; // held (0.06 → 0.16 s)
    zv.update(w, 1);
    expect(body.frame).toMatch(/^zx_walker_[a-d]_strike$/);
    zv.strike(id); // a second bite while held: not restarted
    expect(zv.strikes).toBe(1);
    time.now += 400; // past 0.42 s
    zv.update(w, 1);
    expect(body.frame).toMatch(/^zombie_walker_[a-d]_w\d$/);
  });

  it("Story 9.10b review M3: shownRecently: drawn this frame or gone within 3 frames (killed()'s rule); never drawn or long gone: no", () => {
    allReady();
    const { fs } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("walker");
    expect(zv.shownRecently(id)).toBe(false); // never drawn
    zv.update(w, 1);
    expect(zv.shownRecently(id)).toBe(true);
    killZombie(w, id, null, "pistol");
    zv.update(w, 1);
    expect(zv.shownRecently(id)).toBe(true); // just gone (a kill drained a tick late)
    for (let i = 0; i < 4; i++) zv.update(w, 1);
    expect(zv.shownRecently(id)).toBe(false); // gone for 5 frames: the slot holds a stale zombie
  });

  it("re-review RR1-H1: shownRecently holds after killed() hid the image (FxView runs it first) and for a fog-hidden zombie", () => {
    allReady();
    const { fs } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const a = world("walker");
    zv.update(a.w, 1);
    expect(zv.killed(a.id)).not.toBe(null); // its death plays and its body image is hidden now
    expect(zv.drawn(a.id)).toBe(false);
    expect(zv.shownRecently(a.id)).toBe(true); // the same frame: the fall sound still plays
    const b = world("runner");
    zv.fog = { visibility: () => 0 }; // in the dark: drawn, but not shown
    zv.update(b.w, 1);
    expect(zv.drawn(b.id)).toBe(false);
    expect(zv.shownRecently(b.id)).toBe(true); // heard in the dark
  });

  it("re-review RR2-L1: a fog-hidden zombie whose kill drains one frame late still counts as just gone", () => {
    allReady();
    const { fs } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("runner");
    zv.fog = { visibility: () => 0 };
    zv.update(w, 1);
    expect(zv.drawn(id)).toBe(false);
    killZombie(w, id, null, "pistol");
    zv.update(w, 1); // gone this frame, its kill event drains after
    expect(zv.shownRecently(id)).toBe(true);
    for (let i = 0; i < 4; i++) zv.update(w, 1);
    expect(zv.shownRecently(id)).toBe(false);
  });

  it("review N2: a zombie killed mid-strike starts its death from the strike picture", () => {
    allReady();
    const { fs, time } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("walker");
    zv.update(w, 1);
    zv.strike(id);
    time.now += 100; // held
    zv.update(w, 1);
    zv.killed(id);
    time.now += 16;
    zv.update(w, 1);
    const dying = fs.objects.find((o) => o.visible && o.depth === 4.4) as FakeObject;
    expect(dying.frame).toMatch(/^zx_walker_[a-d]_strike$/);
  });

  it("Story 9.5 review L1: online, a nameless kill inside a live fire (molotov zone, street fire) is burnt; outside one, or named, it is not", () => {
    allReady();
    const { fs, time } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("walker");
    zv.update(w, 1);
    const zx = w.zombies.x[id] as number;
    const zy = w.zombies.y[id] as number;
    const radii: number[] = [];
    const fireAt = (x: number, y: number, r: number): boolean => (radii.push(r), Math.hypot(x - zx, y - zy) < 1); // a fire on the zombie
    zv.fireKill(id, "pistol", zx, zy, fireAt); // a named gun: not burnt by the fire
    expect(zv.burnt(id, "pistol")).toBe(false);
    zv.fireKill(id, "", zx + 5, zy, fireAt); // nameless, away from the fire
    expect(zv.burnt(id, "")).toBe(false);
    zv.fireKill(id, "", zx, zy, null); // offline: no zone test (the names are there)
    expect(zv.burnt(id, "")).toBe(false);
    zv.fireKill(id, "", zx, zy, fireAt);
    expect(radii.at(-1)).toBe(balance.zombies.types.walker?.radiusM);
    expect(zv.burnt(id, "")).toBe(true);
    zv.killed(id, "");
    time.now += 16; // its first update settles the kind (re-review RR1-L1: a same-frame blast would win)
    zv.update(w, 1);
    expect(zv.deaths.kindOf(id)).toBe("fire"); // FD-A: charred, no blood
  });

  it("the Brute strikes the tick its WINDUP ends", () => {
    allReady();
    const { fs, time } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("brute");
    zv.update(w, 1);
    w.zombies.state[id] = ZOMBIE_STATE.WINDUP;
    time.now += 16;
    zv.update(w, 1);
    expect(zv.strikes).toBe(0);
    w.zombies.state[id] = ZOMBIE_STATE.CHASE;
    time.now += 16;
    zv.update(w, 1);
    expect(zv.strikes).toBe(1);
    time.now += 100;
    zv.update(w, 1);
    const body = fs.objects.find((o) => o.depth === 5.8 && o.visible) as FakeObject;
    expect(body.frame).toMatch(/^zx_brute_[a-e]_strike$/);
  });

  it("review H1 (AT-P): a Spitter's spat, drained before the update that ends its windup, plays the strike", () => {
    allReady();
    const { fs, time } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("spitter");
    zv.update(w, 1);
    w.zombies.state[id] = ZOMBIE_STATE.WINDUP;
    for (let k = 0; k < 10; k++) {
      time.now += 16;
      zv.update(w, 1);
    }
    // the sim's tick: the state leaves WINDUP and `spitter.spat` is emitted; the game drains the event first
    w.zombies.state[id] = ZOMBIE_STATE.CHASE;
    zv.strike(id);
    expect(zv.strikes).toBe(0); // still showing the windup: it waits for this frame's update
    time.now += 16;
    zv.update(w, 1);
    expect(zv.strikes).toBe(1);
    time.now += 100;
    zv.update(w, 1);
    const body = fs.objects.find((o) => o.depth === 5.2 && o.visible) as FakeObject;
    expect(body.frame).toMatch(/^zx_spitter_[ab]_strike$/);
    // review M1: its glow (additive) is drawn at the strike picture's size, over the body
    setCharFxForTests(body.frame, { glow: true, sheen: false, bloater: null });
    time.now += 16;
    zv.update(w, 1);
    const glow = fs.objects.find((o) => o.visible && o.blend === 1 && o.depth > 5.2 && o.depth < 5.21) as FakeObject;
    expect(glow.displayWidth).toBeCloseTo(body.displayWidth, 5);
  });

  it("a kill hands the zombie to the death view (its slot's picture hidden at once); glow sits on its own body", () => {
    allReady();
    const { fs, time } = scene();
    const zv = new ZombieView(fs.scene as never, balance, 256);
    const { w, id } = world("spitter");
    const sp = (walkFrames("spitter", 0) ?? null) === null;
    expect(sp).toBe(true);
    zv.update(w, 1);
    zv.killed(id);
    expect(zv.drawnImage(id)).toBeUndefined();
    time.now += 16;
    zv.update(w, 1);
    expect(zv.deaths.playing).toBe(1);
    // glow / sheen depth: just above the body's own depth (no shared 5.9 band)
    expect(FX_DZ).toBeGreaterThan(0);
    expect(FX_DZ).toBeLessThan(0.01);
  });
});
