import { beforeEach, describe, expect, it, vi } from "vitest";
import { PAIR_KIND, PLACEHOLDER_MAP, TICK_DT_S, VIEW_WIDTH_M, ZOMBIE_STATE, addPlayer, createWorld, killZombie, linkPair, loadBalance, mirrorPair, pairKind, pairOnWire, spawnZombie, step, tieStatsOf, type SimEvent, type World } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 }, Math: { Vector2: class { constructor(public x: number, public y: number) {} } } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {}, needSheet: () => {} }));
const sounds: string[] = [];
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: (cue: string) => void sounds.push(cue), playWeaponReload: () => false }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));
vi.mock("./city/canvasTexture", async (orig) => ({ ...(await orig<typeof import("./city/canvasTexture")>()), addGeneratedTexture: () => {} }));
vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0 }) });

import { CHAIN_LOOK, ChainedView, LINE_LOOSE_DEPTH, LINE_TIGHT_DEPTH } from "./ChainedView";
import { LINE_LINKS } from "./chainedLine";
import { ZombieView } from "./ZombieView";
import { clearListener, setListener } from "../audio/recordedSfx";
import { DOG_BODY, chainedFaceM, lineOfBody } from "./chainedAnchors";
import { OWNER_LOOK } from "./city/chainedArt";
import { CHAINED_PICS, NEW_ZOMBIE_LOOKS } from "./city/newZombieFrames";
import { clearCharCacheForTests, setCharFxForTests, setCharReadyForTests, setLoopReadyForTests, walkFrames } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { DARKNESS_DEPTH } from "./darkness/aboveDark";
import { FakeObject, fakeScene } from "./darkness/fakeScene.testkit";

const balance = loadBalance();
const PX = 110;
const TIE = tieStatsOf(createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP }))!;
beforeEach(() => {
  sounds.length = 0;
  clearListener();
  clearCharCacheForTests();
  for (const type of ["chained", "chained_dog"] as const)
    for (let v = 0; v < NEW_ZOMBIE_LOOKS[type]; v++) {
      setLoopReadyForTests(type, v);
      for (const f of ANIM_FRAMES[type]) setCharReadyForTests(animFrame(type, v, f.key));
    }
});

/** What the view uses of a Phaser Rope; `sets`: how often its depth was set (each sorts the display list). */
class FakeRope extends FakeObject {
  sets = 0;
  /** The highest depth it ever had. */
  highest = -Infinity;
  readonly alphas = new Float32Array((LINE_LINKS + 1) * 2);
  constructor(key: string, readonly part: string, readonly points: { x: number; y: number }[]) {
    super();
    this.setTexture(key, part);
    Object.defineProperty(this, "texture", { get: () => ({ key: this.key }) });
    Object.defineProperty(this, "frame", { get: () => ({ name: this.strip }) });
  }
  key = "";
  strip = "";
  override setTexture(t = "", f?: string): this {
    this.key = t;
    if (f !== undefined) this.strip = f;
    return this;
  }
  override setDepth(d: number): this {
    this.sets++;
    this.highest = Math.max(this.highest, d);
    return super.setDepth(d);
  }
  updateUVs(): this { return this; }
  setDirty(): this { return this; }
}

/** The two `apart` m from each other, a player `d` m off; the rules run or don't, and the views are wired as the scene wires them. */
function stage(o: { apart?: number; tied?: boolean; slots?: number; solo?: boolean; dog?: boolean } = {}) {
  const fs = fakeScene();
  const time = { now: 1000 };
  const ropes: FakeRope[] = [];
  Object.assign(fs.scene, { time, cameras: { main: { worldView: { x: 0, y: 0, width: 200, height: 200, right: 200, bottom: 200, contains: () => true } } } });
  (fs.scene as unknown as { add: Record<string, unknown> }).add.rope = (_x: number, _y: number, key: string, part: string, points: { x: number; y: number }[]) => {
    const r = new FakeRope(key, part, points);
    ropes.push(r);
    return r;
  };
  const w: World = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
  addPlayer(w, "p0", 30, 16);
  w.run.phase = "wave";
  w.waves.queued = 9;
  for (let i = 0; i < (o.slots ?? 0); i++) spawnZombie(w, "walker", 2, 2, true);
  const zv = new ZombieView(fs.scene as never, balance, w.zombies.capacity, o.solo !== true);
  const v = new ChainedView(fs.scene as never);
  zv.pairLooks = v;
  v.bodyLook = (id) => zv.drawnBody(id);
  const a = spawnZombie(w, "chained", 20, 14, true);
  const b = spawnZombie(w, o.dog ? "chained_dog" : "chained", 20, 14 + (o.apart ?? 3.8), true);
  w.zombies.hp[a] = w.zombies.hp[b] = 1e6;
  if (o.tied !== false) linkPair(w, a, b);
  w.events.subscribe((e: SimEvent) => v.handle(e));
  const opts = { live: true, dt: 0.05, vis: 1, paused: false };
  const frame = (n = 1, rules = false): void => {
    for (let i = 0; i < n; i++) {
      if (rules) step(w, TICK_DT_S);
      time.now += opts.dt * 1000;
      zv.update(w, 1, opts.paused);
      v.draw(w, zv, opts.dt, () => opts.vis, opts.live);
    }
  };
  const move = (id: number, x: number, y: number): void => {
    w.zombies.x[id] = w.zombies.prevX[id] = x;
    w.zombies.y[id] = w.zombies.prevY[id] = y;
  };
  const seen = (part: string): FakeRope[] => ropes.filter((r) => r.visible && r.part === part);
  return { w, a, b, v, zv, ropes, opts, frame, move, seen, heard: (c: string) => sounds.filter((s) => s === c).length };
}
const ends = (r: FakeRope): number[] => [r.points[0]!.x / PX, r.points[0]!.y / PX, r.points[LINE_LINKS]!.x / PX, r.points[LINE_LINKS]!.y / PX];
const lengthOf = (r: FakeRope): number => r.points.reduce((n, p, i) => (i === 0 ? 0 : n + Math.hypot(p.x - r.points[i - 1]!.x, p.y - r.points[i - 1]!.y)), 0) / PX;

describe("Story 15.8: the line as it is seen", () => {
  it("tight, every pair's line is two pixels wide on the smallest phone (568 px for the view's 24 m)", () => {
    for (const m of CHAIN_LOOK.tautM) expect(((m + 0.014) * 568) / VIEW_WIDTH_M).toBeGreaterThan(1.95); // (with its dark edge)
  });
  it("tight exactly where the rule says it sweeps: straight, over the crowd; loose on the street, with its spare length", () => {
    const s = stage();
    for (const apart of [1, 2.5, TIE.tightM - 0.01, TIE.tightM + 0.01, TIE.lengthM]) {
      s.move(s.b, 20, 14 + apart);
      s.frame(8);
      const tight = apart >= TIE.tightM;
      const cord = s.seen("cord");
      expect(cord).toHaveLength(1);
      expect(s.v.drawn, `${apart} m`).toEqual({ lines: 1, tight: tight ? 1 : 0, dragged: 0 });
      expect([cord[0]!.strip, s.seen("shadow")[0]!.strip]).toEqual(tight ? ["taut", "tautShadow"] : ["cord", "shadow"]);
      expect(cord[0]!.depth).toBe(tight ? LINE_TIGHT_DEPTH : LINE_LOOSE_DEPTH);
      const [x0, y0, x1, y1] = ends(cord[0]!) as [number, number, number, number];
      const way = Math.hypot(x1 - x0, y1 - y0);
      if (tight) expect(lengthOf(cord[0]!)).toBeLessThan(way * 1.01);
      else if (apart < 3) expect(lengthOf(cord[0]!)).toBeGreaterThan(way * 1.1);
    }
  });
  it("its ends are in their hands, not at (0, 0), in the very first frame", () => {
    const s = stage();
    s.frame();
    const [x0, y0, x1, y1] = ends(s.seen("cord")[0]!) as [number, number, number, number];
    expect(Math.hypot(x0 - 20, y0 - 14)).toBeLessThan(0.7);
    expect(Math.hypot(x1 - 20, y1 - 17.8)).toBeLessThan(0.7);
  });
  it("outside the wave it is never tight, and two untied ones have none", () => {
    const s = stage();
    s.w.run.phase = "build";
    s.frame(3);
    expect(s.v.drawn.tight).toBe(0);
    const u = stage({ tied: false });
    u.frame(3);
    expect(u.v.drawn.lines).toBe(0);
  });
  it("in a blackout it lies under the dark, tight, loose and torn, and going tight is still heard", () => {
    const s = stage({ apart: 2 });
    s.w.lights.blackoutPct = 20;
    s.frame(2);
    expect(s.heard("zombie_chained_tight")).toBe(0);
    s.move(s.b, 20, 17.8);
    s.frame();
    expect(s.heard("zombie_chained_tight")).toBe(1);
    killZombie(s.w, s.a, "p0", "pistol");
    s.frame(3);
    expect(s.ropes.filter((r) => r.visible).length).toBeGreaterThan(0);
    for (const r of s.ropes) expect(r.highest).toBeLessThan(DARKNESS_DEPTH);
  });
  it("a depth is set only on a change, and nothing is made once it is there", () => {
    const s = stage();
    s.frame(2);
    const [n, sets] = [s.ropes.length, s.ropes.map((r) => r.sets)];
    s.frame(60);
    expect(s.ropes.length).toBe(n);
    expect(s.ropes.map((r) => r.sets)).toEqual(sets);
  });
  it("both bodies are the two of one pair, the line is theirs, whatever slots they have", () => {
    const pairs = new Set<number>();
    for (let slots = 0; slots < 6; slots++) {
      const s = stage({ slots });
      s.frame();
      const [a, b] = [s.zv.drawnLook(s.a), s.zv.drawnLook(s.b)];
      expect([a & 1, b & 1, a >> 1]).toEqual([0, 1, b >> 1]);
      expect(s.seen("cord")[0]!.key).toBe(`chained_line_${a >> 1}`);
      pairs.add(a >> 1);
    }
    expect(pairs.size).toBe(3);
  });
  it("a body goes from this screen without a death: its line goes too, and comes back with it", () => {
    const s = stage();
    s.frame(3);
    const { b, genB } = s.w.chained;
    s.w.chained.genB = 255 - genB;
    s.w.zombies.generation[b] = 255 - genB;
    s.w.chained.a = -1;
    s.frame(5);
    expect([s.v.drawn.lines, s.seen("cord").length, s.seen("shadow").length]).toEqual([0, 0, 0]);
    s.w.chained.a = s.a;
    s.frame(1);
    expect([s.v.drawn.lines, s.seen("cord").length]).toEqual([1, 1]);
  });
});

describe("Story 15.8: the line that caught somebody, and the one that tore", () => {
  const swept = (s: ReturnType<typeof stage>, ageS?: number): void => s.v.handle({ type: "chained.swept", playerId: "p0", x: 20, y: 15.9, dirX: 1, dirY: 0, ...(ageS === undefined ? {} : { ageS }) } as SimEvent);
  const bent = (s: ReturnType<typeof stage>): number => {
    const r = s.seen("cord")[0]!;
    return Math.min(...r.points.map((p, i) => p.x / PX - (r.points[0]!.x + ((r.points[LINE_LINKS]!.x - r.points[0]!.x) * i) / LINE_LINKS) / PX));
  };
  it("a hit bends it back where it caught them, is heard once, and it is straight again after", () => {
    const s = stage();
    s.frame(2);
    expect(bent(s)).toBeGreaterThan(-0.01);
    swept(s);
    let most = 0;
    for (let i = 0; i < 8; i++) {
      s.frame();
      most = Math.min(most, bent(s));
    }
    expect(most).toBeLessThan(-0.12);
    s.frame(25);
    expect(bent(s)).toBeGreaterThan(-0.01);
    expect(s.heard("zombie_chained_hit")).toBe(1);
  });
  it("an old hit (a tab that slept) shows and sounds nothing", () => {
    const s = stage();
    s.frame(2);
    swept(s, 2);
    s.frame(3);
    expect([bent(s) > -0.01, s.heard("zombie_chained_hit")]).toEqual([true, 0]);
  });
  it("tight is heard once, not again within 1.5 s, and not while nobody listens", () => {
    const s = stage();
    const loose = (): void => (s.move(s.b, 20, 16), s.frame(2));
    const tight = (): void => (s.move(s.b, 20, 17.8), s.frame(2));
    tight();
    loose();
    tight();
    expect(s.heard("zombie_chained_tight")).toBe(1);
    loose();
    s.frame(32);
    tight();
    expect(s.heard("zombie_chained_tight")).toBe(2);
    const q = stage();
    q.opts.live = false;
    q.frame(3);
    expect(q.heard("zombie_chained_tight")).toBe(2);
  });
  it("a pause holds everything still", () => {
    const s = stage();
    s.frame(2);
    swept(s);
    s.frame(3);
    const at = [...s.seen("cord")[0]!.points.map((p) => p.x)];
    s.opts.dt = 0;
    s.frame(20);
    expect(s.seen("cord")[0]!.points.map((p) => p.x)).toEqual(at);
  });
  for (const first of [0, 1] as const)
    it(`one dies (${"AB"[first]}): the line falls loose, tears off it, drags behind the other, and is heard once`, () => {
      const s = stage();
      s.frame(3);
      const [dead, left] = first === 0 ? [s.a, s.b] : [s.b, s.a];
      killZombie(s.w, dead, "p0", "pistol");
      s.frame(1, true);
      expect(s.w.zombies.state[left]).toBe(ZOMBIE_STATE.BERSERK_WINDUP);
      expect(s.v.drawn).toEqual({ lines: 1, tight: 0, dragged: 0 });
      s.frame(12, true);
      expect(s.v.drawn).toEqual({ lines: 1, tight: 0, dragged: 1 });
      for (let i = 0; i < 25; i++) {
        s.frame(1, true);
        const r = s.seen("cord")[0]!;
        expect(Math.hypot(r.points[0]!.x / PX - s.zv.drawnXs[left]!, r.points[0]!.y / PX - s.zv.drawnYs[left]!)).toBeLessThan(0.9);
        expect(lengthOf(r)).toBeLessThan(TIE.lengthM);
      }
      expect(s.w.zombies.state[left]).toBe(ZOMBIE_STATE.BERSERK);
      expect(s.heard("zombie_chained_berserk")).toBe(1);
      s.w.zombies.hp[left] = 1;
      killZombie(s.w, left, "p0", "pistol");
      s.frame(400, true);
      expect([s.v.drawn.lines, s.seen("cord").length]).toEqual([0, 0]);
    });
  it("both die at once: still tied, it lies between them, nobody screams, and it goes with them", () => {
    const s = stage();
    s.frame(3);
    killZombie(s.w, s.a, "p0", "pistol");
    killZombie(s.w, s.b, "p0", "pistol");
    s.frame(20, true);
    expect(s.v.drawn).toEqual({ lines: 1, tight: 0, dragged: 0 });
    expect(s.heard("zombie_chained_berserk")).toBe(0);
    s.frame(400, true);
    expect(s.v.drawn.lines).toBe(0);
  });
  it("while nobody listens (my link is gone) the scream of the one that is left isn't heard", () => {
    const s = stage();
    s.opts.live = false;
    s.frame(3);
    killZombie(s.w, s.a, "p0", "pistol");
    s.frame(5, true);
    expect([s.v.drawn.lines, sounds.length]).toEqual([1, 0]);
  });
  it("another zombie killed in the slot of one that lies there doesn't bring its line back", () => {
    const over = (again: boolean): number => {
      const s = stage();
      s.frame(3);
      killZombie(s.w, s.a, "p0", "pistol");
      killZombie(s.w, s.b, "p0", "pistol");
      let n = 0;
      for (; n < 400; n++) {
        s.frame(1, true);
        if (s.v.drawn.lines === 0) break;
        if (again && n === 20) for (const id of [s.a, s.b]) s.v.handle({ type: "zombie.killed", zombieId: id } as SimEvent);
      }
      return n;
    };
    expect(over(true)).toBe(over(false));
  });
  it("one long frame (a tab that slept) is a tenth of a second for it", () => {
    const s = stage();
    s.frame(2);
    swept(s);
    s.opts.dt = 5;
    s.frame();
    expect(bent(s)).toBeLessThan(-0.05);
  });
  it("the one that comes into view first has the pair's look already, and no line; its partner comes: the same body", () => {
    for (let slots = 0; slots < 4; slots++) {
      const s = stage({ slots });
      const z = s.w.zombies;
      const gen = z.generation[s.a]!;
      z.generation[s.a] = gen + 1; // this screen doesn't know that body
      s.frame(2);
      const look = s.zv.drawnLook(s.b);
      expect([look & 1, s.v.drawn.lines]).toEqual([1, 0]);
      z.generation[s.a] = gen;
      s.frame(2);
      expect([s.zv.drawnLook(s.b), s.v.drawn.lines]).toEqual([look, 1]);
    }
  });
  it("only that very zombie has the pair's look, not the next one in its slot", () => {
    const s = stage();
    const { a, genA, b, genB } = s.w.chained;
    expect([s.v.lookOf(s.w, a, genA) & 1, s.v.lookOf(s.w, b, genB) & 1]).toEqual([0, 1]);
    expect([s.v.lookOf(s.w, a, genA + 1), s.v.lookOf(s.w, b, genB + 1)]).toEqual([-1, -1]);
  });
  it("the one that is left keeps its body, stands still at first, then turns to whom it will run at in one smooth turn; its face (the eyes) goes back as it looks up", () => {
    for (const solo of [true, false]) for (let slots = 0; slots < 4; slots++) {
      const s = stage({ slots, solo });
      s.frame(3);
      const look = s.zv.drawnLook(s.b);
      const walking = s.zv.faceAheadM(s.b);
      s.w.zombies.x[s.b] = s.w.zombies.prevX[s.b] = 40; // the player is behind it now
      s.frame();
      const from = s.zv.drawnAngle(s.b);
      killZombie(s.w, s.a, "p0", "pistol");
      const turned: number[] = [];
      for (let i = 0; i < 14; i++) {
        s.frame(1, true);
        turned.push(Math.abs(Math.atan2(Math.sin(s.zv.drawnAngle(s.b) - from), Math.cos(s.zv.drawnAngle(s.b) - from))));
        expect(s.zv.drawnLook(s.b)).toBe(look);
      }
      expect(turned[4]).toBeLessThan(0.05);
      const end = turned[13]!;
      expect(end).toBeGreaterThan(1.5);
      expect(Math.abs(turned[11]! / end - 0.59)).toBeLessThan(0.08); // evenly from 0.3 to 0.7 s, not faster and faster
      expect(turned).toEqual([...turned].sort((p, q) => p - q));
      expect([walking, s.zv.faceAheadM(s.b)]).toEqual([chainedFaceM(look, -1), chainedFaceM(look, CHAINED_PICS.map((q) => q.pose).lastIndexOf("rage"))]);
      expect(s.zv.faceAheadM(s.b)).toBeLessThan(walking - 0.02);
      // out of my view for a moment: the same body comes back
      Object.assign(s.w.chained, { a: -1, b: -1 }); // (the rule has no pair any more)
      const n = s.w.zombies.aliveCount;
      s.w.zombies.aliveCount = 0; // (it left the stream)
      s.frame(2);
      s.w.zombies.aliveCount = n;
      s.frame(2);
      expect(s.zv.drawnLook(s.b)).toBe(look);
    }
  });
  for (const second of [false, true])
    it(`who joins while the ${second ? "second" : "first"} body runs sees it drag the line of its own look, in every frame; it isn't heard again`, () => {
      const looks = new Set<number>();
      for (let slots = 0; slots < 12; slots++) {
        const s = stage({ tied: false, slots });
        s.w.zombies.state[s.b] = ZOMBIE_STATE.BERSERK;
        s.frame();
        if ((s.zv.drawnLook(s.b) & 1) !== (second ? 1 : 0)) continue;
        looks.add(s.zv.drawnLook(s.b));
        for (let i = 0; i < 6; i++, s.frame()) expect(s.v.drawn, `frame ${i}`).toEqual({ lines: 1, tight: 0, dragged: 1 });
        expect(s.seen("cord")[0]!.key).toBe(`chained_line_${lineOfBody(s.zv.drawnBody(s.b))}`);
        expect(s.heard("zombie_chained_berserk")).toBe(0);
      }
      expect(looks.size).toBeGreaterThan(0);
    });
  for (const saw of [true, false])
    it(`the berserk one leaves my view${saw ? "" : " (I never saw the pair)"}: its line is gone within a second, and is back with it, without its scream`, () => {
      const s = stage({ tied: saw });
      s.frame(3);
      if (saw) {
        killZombie(s.w, s.a, "p0", "pistol");
        s.frame(20, true);
      } else {
        s.w.zombies.state[s.b] = ZOMBIE_STATE.BERSERK;
        s.frame(20);
      }
      expect(s.v.drawn.dragged).toBe(1);
      const n = s.w.zombies.aliveCount;
      const [slot, at] = [s.w.zombies.alivePos[s.b]!, s.w.zombies.aliveCount];
      s.w.zombies.aliveCount = 0; // out of the stream
      s.w.zombies.alivePos[s.b] = -1;
      s.frame(2);
      expect(s.v.drawn.lines, "for a moment it stays").toBe(1);
      s.frame(20);
      expect([s.v.drawn.lines, s.seen("cord").length, s.seen("shadow").length]).toEqual([0, 0, 0]);
      s.w.zombies.aliveCount = n;
      s.w.zombies.alivePos[s.b] = slot;
      expect(at).toBe(n);
      sounds.length = 0;
      s.frame(3);
      expect([s.v.drawn.dragged, s.heard("zombie_chained_berserk")]).toEqual([1, 0]);
    });
  it("a tight pair that leaves my view and comes back is not heard going tight again; another pair is", () => {
    const s = stage();
    s.frame(3);
    expect(s.heard("zombie_chained_tight")).toBe(1);
    const z = s.w.zombies;
    const n = z.aliveCount;
    const at = [z.alivePos[s.a]!, z.alivePos[s.b]!];
    for (let k = 0; k < 4; k++) {
      z.aliveCount = 0;
      z.alivePos[s.a] = z.alivePos[s.b] = -1;
      s.frame(k === 0 ? 40 : 12);
      expect(s.v.drawn.lines).toBe(0);
      z.aliveCount = n;
      [z.alivePos[s.a], z.alivePos[s.b]] = at as [number, number];
      s.frame(2);
      expect(s.v.drawn.tight).toBe(1);
    }
    expect(s.heard("zombie_chained_tight")).toBe(1);
    z.generation[s.a] = (z.generation[s.a]! + 1) % 256;
    linkPair(s.w, s.a, s.b);
    s.frame(2);
    expect(s.heard("zombie_chained_tight")).toBe(2);
  });
});

describe("Story 15.8, part B: the owner and the dog as they are seen", () => {
  it("an owner's look and the dog of the same look, on their own leash; two people keep the rope's", () => {
    const looks = new Set<number>();
    for (let slots = 0; slots < 6; slots++) {
      const s = stage({ dog: true, slots });
      s.frame();
      const look = s.zv.drawnLook(s.b);
      looks.add(look);
      expect(s.zv.drawnLook(s.a)).toBe(OWNER_LOOK + look);
      expect(s.seen("cord")[0]!.key).toBe(`chained_line_${3 + look}`);
      const [x0, y0, x1, y1] = ends(s.seen("cord")[0]!) as [number, number, number, number];
      expect(Math.hypot(x0 - 20, y0 - 14)).toBeLessThan(0.7);
      expect(Math.hypot(x1 - 20, y1 - 17.8)).toBeLessThan(0.5);
      const r = stage({ slots });
      r.frame();
      expect(r.zv.drawnLook(r.a)).toBeLessThan(OWNER_LOOK);
      expect(r.seen("cord")[0]!.key).toBe(`chained_line_${r.zv.drawnLook(r.a) >> 1}`);
    }
    expect(looks.size).toBe(3);
  });
  for (const first of ["owner", "dog"] as const)
    it(`the ${first} dies: ${first === "owner" ? "the dog howls, the end it drags is torn" : "the owner screams, the end he drags is the hook of its collar"}`, () => {
      const s = stage({ dog: true });
      s.frame(3);
      killZombie(s.w, first === "owner" ? s.a : s.b, "p0", "pistol");
      s.frame(12, true);
      expect(s.v.drawn.dragged).toBe(1);
      expect([s.heard("zombie_dog_berserk"), s.heard("zombie_chained_berserk")]).toEqual(first === "owner" ? [1, 0] : [0, 1]);
      const line = (s.v as unknown as { lines: { on: boolean; end: { frame: string } }[] }).lines.find((l) => l.on)!;
      expect(line.end.frame).toBe(first === "owner" ? "end" : "hook");
    });
  it("solo it is drawn the way the simulation's body points, as it turns in the howl too, where bullets meet it", () => {
    const s = stage({ dog: true, solo: true });
    s.frame(3, true);
    s.w.zombies.facing[s.b] = 2.5; // looking away
    killZombie(s.w, s.a, "p0", "pistol");
    const seen = new Set<number>();
    for (let i = 0; i < 14; i++) {
      s.frame(1, true);
      expect(s.zv.drawnAngle(s.b)).toBeCloseTo(s.w.zombies.facing[s.b]!, 5);
      seen.add(s.zv.drawnAngle(s.b));
    }
    expect(seen.size).toBeGreaterThan(2); // (it turned)
  });
  it("the dog growls now and then while the pair walks: not two people, not once its owner is dead, not while nobody listens", () => {
    const heard = (o: Parameters<typeof stage>[0], act: (s: ReturnType<typeof stage>) => void = () => {}): number => {
      sounds.length = 0;
      const s = stage(o);
      act(s);
      s.frame(20 * 12);
      return s.heard("zombie_dog_growl");
    };
    expect(heard({ dog: true })).toBe(3); // 1, 5 and 10.5 s
    expect(heard({})).toBe(0);
    expect(heard({ dog: true }, (s) => void (s.opts.live = false))).toBe(0);
    expect(heard({ dog: true }, (s) => (s.frame(3), killZombie(s.w, s.a, "p0", "pistol"), s.frame(1, true)))).toBe(0);
  });
  it("one that nobody sees is heard only from near by", () => {
    for (const [far, times] of [[false, 1], [true, 0]] as const) {
      sounds.length = 0;
      const s = stage({ dog: true });
      s.opts.vis = 0;
      setListener(far ? 90 : 21, 16);
      s.frame(30);
      expect(s.heard("zombie_dog_growl"), `far ${far}`).toBe(times);
    }
  });
  it("berserk it gallops: its legs go with the ground it covers", () => {
    const s = stage({ dog: true });
    s.frame(2, true);
    killZombie(s.w, s.a, "p0", "pistol");
    s.frame(16, true);
    const pics = new Set<number>();
    for (let i = 0; i < 20; i++) {
      s.frame(1, true);
      pics.add((s.zv as unknown as { poseShown: Int16Array }).poseShown[s.b]!);
    }
    expect(s.w.zombies.state[s.b]).toBe(ZOMBIE_STATE.BERSERK);
    expect(pics.size).toBeGreaterThan(3);
  });
  it("its eyes are on its head: ahead of its middle, and nearer in the howl", () => {
    const s = stage({ dog: true });
    s.frame(2, true);
    const walking = s.zv.faceAheadM(s.b);
    expect(walking).toBe(chainedFaceM(DOG_BODY + s.zv.drawnLook(s.b), -1));
    expect(walking).toBeGreaterThan(0.3);
    expect(walking).toBeLessThan(0.45);
    killZombie(s.w, s.a, "p0", "pistol");
    s.frame(12, true);
    expect(s.zv.faceAheadM(s.b)).toBeLessThan(walking - 0.05);
  });
});

describe("Story 15.8, review of part B, M1: the line is in the hand on the partner's side", () => {
  type S = ReturnType<typeof stage>;
  const img = (s: S, id: number): FakeObject => (s.zv as unknown as { images: FakeObject[] }).images[id]!;
  /** Both walk west: the first at (20, 14), the second `at` m south of it. */
  const west = (s: S, at: number, n = 3): void => {
    for (let k = 0; k < n; k++) {
      const x = s.w.zombies.x[s.a]!;
      s.move(s.a, x - 0.09, 14);
      s.move(s.b, x - 0.09, 14 + at);
      s.w.zombies.prevX[s.a] = s.w.zombies.prevX[s.b] = x;
      s.w.zombies.facing[s.b] = Math.PI;
      s.frame();
    }
  };
  /** How far each end of the line is from its body's middle toward the partner (m; negative: the far hand). */
  const hands = (s: S): [number, number] => {
    const [, y0, , y1] = ends(s.seen("cord")[0]!) as [number, number, number, number];
    const [ya, yb] = [s.w.zombies.y[s.a]!, s.w.zombies.y[s.b]!];
    const way = Math.sign(yb - ya);
    return [(y0 - ya) * way, (yb - y1) * way];
  };
  it("each body of all six pairs, the partner on its left and on its right, tight and loose; one of the two pictures is the mirrored one", () => {
    const seen = new Set<string>();
    for (const dog of [false, true])
      for (let slots = 0; slots < 6; slots++)
        for (const at of [3.8, -3.8, 2, -2]) {
          const s = stage({ dog, slots, apart: at });
          west(s, at);
          const [p, q] = hands(s);
          expect(p, `${dog} ${slots} ${at}`).toBeGreaterThan(0.3);
          expect(q, `${dog} ${slots} ${at}`).toBeGreaterThan(dog ? 0.02 : 0.3);
          for (const id of [s.a, s.b]) seen.add(`${s.zv.drawnBody(id)} ${img(s, id).flipY}`);
        }
    expect(seen.size).toBe(2 * 12);
  });
  it("they pass each other: the hands change once, not while one is about ahead of the other, and the feet stay where they are", () => {
    const s = stage({ dog: true });
    west(s, 3.8);
    const was = [img(s, s.a).flipY, img(s, s.b).flipY];
    let changes = 0;
    let last = was[0];
    for (let k = 0; k < 40; k++) {
      // B goes round ahead of A, trembling, then to A's other side
      const a = k < 30 ? Math.PI + (k % 2 ? 0.3 : -0.3) : -Math.PI / 2;
      s.move(s.b, s.w.zombies.x[s.a]! + 3 * Math.cos(a), 14 + 3 * Math.sin(a));
      const phase = s.zv.walkPhaseOf(s.a);
      s.frame();
      const f = img(s, s.a).flipY;
      if (f !== last) {
        changes++;
        expect(k).toBe(30);
        expect(Math.abs(s.zv.walkPhaseOf(s.a) - phase)).toBeCloseTo(0.5, 5);
      }
      last = f;
    }
    expect(changes).toBe(1);
    expect([img(s, s.a).flipY, img(s, s.b).flipY]).not.toEqual(was);
  });
  it("side by side closer than 0.9 m they may change places, nobody changes hands; the first time they are seen it goes by the side, however near", () => {
    for (const apart of [0.6, 3])
      for (const angle of [0.1, 1.5]) {
        const flips = [1, -1].map((side) => {
          const s = stage();
          s.w.zombies.prevX[s.a] = 20.09; // it walks west
          s.w.zombies.x[s.b] = s.w.zombies.prevX[s.b] = 20 - apart * Math.cos(angle);
          s.w.zombies.y[s.b] = s.w.zombies.prevY[s.b] = 14 + side * apart * Math.sin(angle);
          s.frame();
          const first = img(s, s.a).flipY;
          s.w.zombies.y[s.b] = s.w.zombies.prevY[s.b] = 14 - side * apart * Math.sin(angle);
          s.frame();
          expect(img(s, s.a).flipY === first, `${apart} ${angle}`).toBe(apart < 0.9 || angle < 0.35);
          return first;
        });
        expect(flips[0], `${apart} ${angle}`).not.toBe(flips[1]);
      }
  });
  it("seen again it goes by the side at once, also right after a change, and may change again at once", () => {
    const s = stage();
    west(s, 3.8);
    const first = img(s, s.a).flipY;
    const show = (at: number): boolean => {
      const z = s.w.zombies;
      const [n, pa, pb] = [z.aliveCount, z.alivePos[s.a]!, z.alivePos[s.b]!];
      z.aliveCount = 0;
      z.alivePos[s.a] = z.alivePos[s.b] = -1;
      s.frame();
      z.aliveCount = n;
      [z.alivePos[s.a], z.alivePos[s.b]] = [pa, pb];
      west(s, at, 1);
      return img(s, s.a).flipY;
    };
    west(s, -3.8, 1);
    expect(img(s, s.a).flipY).toBe(!first);
    expect(show(3.8)).toBe(first);
    west(s, -3.8, 1);
    expect(img(s, s.a).flipY).toBe(!first);
    west(s, 3.8, 1);
    expect(img(s, s.a).flipY).toBe(!first); // (held)
  });
  it("jostled to and fro it changes hands at most every 0.5 s of play, at any frame rate and through a pause", () => {
    for (const dt of [0.05, 1 / 60, 1 / 144]) {
      const s = stage({ solo: true, apart: 3 });
      s.opts.dt = dt;
      const z = s.w.zombies;
      const at: number[] = [];
      const turns = new Set<boolean>();
      let play = 0;
      let last: boolean | null = null;
      for (let t = 0; play < 6; t += dt) {
        s.opts.paused = t > 2 && t < 3;
        const east = Math.floor(play / 0.2) % 2 === 0; // it is thrown round every 0.2 s
        z.x[s.a] = 20;
        z.prevX[s.a] = 20 + (east ? -0.09 : 0.09);
        s.frame();
        if (!s.opts.paused) play += dt;
        turns.add(Math.cos(img(s, s.a).rotation) > 0);
        const f = img(s, s.a).flipY;
        if (last !== null && f !== last) at.push(play);
        last = f;
      }
      expect(turns.size).toBe(2);
      expect(at.length, `${dt}`).toBeGreaterThan(5);
      for (let k = 1; k < at.length; k++) expect(at[k]! - at[k - 1]!, `${dt}`).toBeGreaterThan(0.5 - dt / 2);
    }
  });
  it("the gloss and the glow on a mirrored body are mirrored with it", () => {
    for (let v = 0; v < 9; v++) setCharFxForTests(walkFrames("chained", v)![0]!, { glow: true, sheen: true, bloater: null });
    const seen = new Set<boolean>();
    for (const at of [3.8, -3.8]) {
      const s = stage({ apart: at });
      west(s, at, 20);
      const layers = s.zv as unknown as { sheen: (FakeObject | undefined)[]; glow: (FakeObject | undefined)[] };
      for (const id of [s.a, s.b]) {
        for (const l of [layers.sheen[id], layers.glow[id]]) expect([l?.visible, l?.flipY]).toEqual([true, img(s, id).flipY]);
        seen.add(img(s, id).flipY);
      }
    }
    expect(seen.size).toBe(2);
  });
  it("the mirrored one rears up and runs mirrored, the picture that fades in over it too", () => {
    let mirrored = 0;
    for (const at of [3.8, -3.8]) {
      const s = stage({ apart: at });
      west(s, at);
      const [id, other] = [s.a, s.b];
      if (!img(s, id).flipY) continue;
      mirrored++;
      killZombie(s.w, other, "p0", "pistol");
      let tops = 0;
      for (let k = 0; k < 40; k++) {
        s.frame(1, true);
        const top = (s.zv as unknown as { top: (FakeObject | undefined)[] }).top[id];
        if (!top?.visible) continue;
        tops++;
        expect([top.flipY, img(s, id).flipY]).toEqual([true, true]);
      }
      expect(tops).toBeGreaterThan(5);
    }
    expect(mirrored).toBe(1);
  });
  for (const at of [3.8, -3.8])
    for (const dog of [false, true])
      it(`${dog ? "leash" : "rope"}, the partner ${at > 0 ? "south" : "north"}: the dead one falls, and the other runs, as they were drawn, with the line in the same hand`, () => {
        for (const first of ["a", "b"] as const) {
          const s = stage({ dog, apart: at });
          west(s, at);
          const left = first === "a" ? s.b : s.a;
          const [dead, lives] = [img(s, s[first]).flipY, img(s, left).flipY];
          const before = ends(s.seen("cord")[0]!);
          s.zv.killed(s[first], "pistol");
          killZombie(s.w, s[first], "p0", "pistol");
          s.frame(1);
          const deaths = (s.zv as unknown as { deaths: { imgA: FakeObject[] } }).deaths.imgA.filter((i) => i?.visible);
          expect(deaths.map((i) => i.flipY)).toEqual([dead]);
          const after = ends(s.seen("cord")[0]!);
          for (let i = 0; i < 4; i++) expect(Math.abs(after[i]! - before[i]!), `end ${i}`).toBeLessThan(0.15);
          for (let k = 0; k < 40; k++) {
            s.frame(1, true);
            expect(img(s, left).flipY).toBe(lives);
          }
        }
      });
  it("out of view and back on the other side: right at once; the slot's next zombie, and a crossfade picture used again, are not mirrored", () => {
    const s = stage();
    west(s, 3.8);
    const id = [s.a, s.b].find((i) => !img(s, i).flipY)!;
    const z = s.w.zombies;
    const [n, pa, pb] = [z.aliveCount, z.alivePos[s.a]!, z.alivePos[s.b]!];
    z.aliveCount = 0;
    z.alivePos[s.a] = z.alivePos[s.b] = -1;
    s.frame(2);
    z.aliveCount = n;
    [z.alivePos[s.a], z.alivePos[s.b]] = [pa, pb];
    west(s, -3.8, 1);
    expect(img(s, id).flipY).toBe(true);
    const tops = new Set<FakeObject>();
    for (let k = 0; k < 40; k++) {
      west(s, -3.8, 1);
      const top = (s.zv as unknown as { top: (FakeObject | undefined)[] }).top[id];
      if (!top) continue;
      tops.add(top);
      expect(top.flipY).toBe(true);
    }
    expect(tops.size).toBeGreaterThan(0);
    for (const i of [s.a, s.b]) killZombie(s.w, i, "p0", "pistol");
    s.frame(2);
    for (const t of tops) expect(t.flipY).toBe(false);
    z.type[id] = 0; // a Walker in its slot
    z.state[id] = ZOMBIE_STATE.CHASE;
    z.generation[id] = (z.generation[id]! + 1) % 256;
    z.aliveIds[z.aliveCount] = id;
    z.alivePos[id] = z.aliveCount++;
    s.frame();
    expect(img(s, id).flipY).toBe(false);
  });
});

it("Story 15.8, review of part B, L2: the growl goes on where it was when the pair comes back into view", () => {
  const s = stage({ dog: true });
  s.frame(30); // 1.5 s: heard once
  const z = s.w.zombies;
  const [n, pa, pb] = [z.aliveCount, z.alivePos[s.a]!, z.alivePos[s.b]!];
  for (let k = 0; k < 2; k++) {
    z.aliveCount = 0;
    z.alivePos[s.a] = z.alivePos[s.b] = -1;
    s.frame(20);
    expect(s.v.drawn.lines).toBe(0);
    z.aliveCount = n;
    [z.alivePos[s.a], z.alivePos[s.b]] = [pa, pb];
    s.frame(22);
  }
  expect(s.heard("zombie_dog_growl")).toBe(1);
  s.frame(45);
  expect(s.heard("zombie_dog_growl")).toBe(2);
});

it("Story 15.8, review of part B, L4: who joins when only one of the two is left sees the same body as everybody else, by what the room says of the torn pair", () => {
  const looks = new Set<number>();
  for (const dog of [false, true])
    for (const first of ["a", "b"] as const)
      for (let slots = 0; slots < 6; slots++) {
        const s = stage({ dog, slots });
        s.frame(3);
        const left = first === "a" ? s.b : s.a;
        const look = s.zv.drawnBody(left);
        const c = s.w.chained;
        const ids = [c.a, c.genA, c.b, c.genB] as const;
        killZombie(s.w, s[first], "p0", "pistol");
        const kind = pairOnWire(s.w);
        expect(kind).toBe(dog ? PAIR_KIND.LEASH_TORN : PAIR_KIND.ROPE_TORN);
        expect(pairKind(s.w)).toBe(PAIR_KIND.NONE);
        s.frame(20, true);
        expect(s.zv.drawnBody(left)).toBe(look);
        // the one who joins: only the survivor, and what the room says
        const j = stage({ dog, slots, tied: false });
        killZombie(j.w, j[first], "p0", "pistol");
        j.w.zombies.state[left] = ZOMBIE_STATE.BERSERK;
        mirrorPair(j.w, kind, ...ids);
        j.frame();
        expect(j.zv.drawnBody(left), `${dog} ${first} ${slots}`).toBe(look);
        expect(j.v.drawn).toEqual({ lines: 1, tight: 0, dragged: 1 });
        expect(j.seen("cord")[0]!.key).toBe(`chained_line_${lineOfBody(look)}`);
        looks.add(look);
      }
  expect(looks.size).toBe(12);
});

it("Story 16.2: on a TV, whose own stand-in is no player: the leash, its growl and the howl as on a phone; who rears up turns to the player, not to the stand-in", () => {
  for (const first of ["a", "b"] as const) {
    const s = stage({ dog: true });
    const tv = addPlayer(s.w, "tv", 16, 14);
    tv.status = "out";
    s.frame(30);
    expect(s.v.drawn).toEqual({ lines: 1, tight: 1, dragged: 0 });
    expect(s.heard("zombie_dog_growl")).toBe(1);
    s.w.zombies.state[s.a] = s.w.zombies.state[s.b] = ZOMBIE_STATE.CHASE;
    killZombie(s.w, s[first], "p0", "pistol");
    s.frame(12, true);
    const left = first === "a" ? s.b : s.a;
    expect(s.heard(first === "a" ? "zombie_dog_berserk" : "zombie_chained_berserk")).toBe(1);
    const image = (s.zv as unknown as { images: FakeObject[] }).images[left]!;
    if (first === "b") expect(Math.cos(image.rotation)).toBeGreaterThan(0.9); // the player is east, the stand-in west
    sounds.length = 0;
  }
});
