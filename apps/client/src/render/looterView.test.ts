import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, ZOMBIE_STATE, addPlayer, applyZombieDamage, createWorld, killZombie, loadBalance, spawnZombie, step, type SimEvent, type World } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("./city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
const sounds: unknown[][] = [];
const loop = { starts: 0, stops: 0, x: 0, y: 0 };
vi.mock("../audio/placeholderSfx", () => ({
  playSfx: () => {},
  playSfxAt: (...a: unknown[]) => void sounds.push(a),
  playWeaponReload: () => false,
  startLooterLoop: (x: number, y: number) => {
    loop.starts++;
    Object.assign(loop, { x, y });
    return { move: (mx: number, my: number) => void Object.assign(loop, { x: mx, y: my }), stop: () => void loop.stops++ };
  },
}));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { LooterView } from "./LooterView";
import { ZombieView } from "./ZombieView";
import { LOOT, LooterBag, LooterClock, LooterPayback } from "./looterPlan";
import { clearCharCacheForTests, setCharReadyForTests, setLoopReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

const balance = loadBalance();
const S = balance.zombies.types.looter!.steal!;
const { CHASE, STEALING, FLEEING } = ZOMBIE_STATE;
beforeEach(() => {
  sounds.length = 0;
  Object.assign(loop, { starts: 0, stops: 0 });
  clearCharCacheForTests();
  for (const v of [0, 1, 2]) {
    setLoopReadyForTests("looter", v);
    for (const f of ANIM_FRAMES.looter) setCharReadyForTests(animFrame("looter", v, f.key));
  }
});

interface TextObject extends FakeObject {
  text: string;
}
/** A World with one Looter at (20, 20) and the two views over it, wired as the scene wires them. */
function stage() {
  const fs = fakeScene();
  const time = { now: 1000 };
  const view = { x: 0, y: 0, width: 200, height: 200, right: 200, bottom: 200, contains: () => true };
  Object.assign(fs.scene, { time, cameras: { main: { worldView: view } } });
  const texts: TextObject[] = [];
  const images: FakeObject[] = [];
  const rings: FakeObject[] = [];
  const w: World = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  addPlayer(w, "p0", 25, 20);
  w.run.phase = "wave";
  const zv = new ZombieView(fs.scene as never, balance, w.zombies.capacity, true);
  const add = (fs.scene as unknown as { add: Record<string, (...a: unknown[]) => FakeObject> }).add;
  const spy = (kind: string, to: FakeObject[]): void => {
    const real = add[kind] as (...a: unknown[]) => FakeObject;
    add[kind] = (...a) => {
      const o = real.apply(add, a);
      to.push(o);
      return o;
    };
  };
  add.text = () => {
    const o = add.image!(0, 0, "text") as TextObject;
    images.pop();
    o.text = "";
    (o as unknown as { setText(s: string): unknown }).setText = (s) => ((o.text = s), o);
    texts.push(o);
    return o;
  };
  spy("image", images);
  spy("graphics", rings);
  let screen = true;
  const canvas = { width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), addEventListener: () => {}, removeEventListener: () => {} };
  const lv = new LooterView(fs.scene as never, w, () => screen, () => canvas as never);
  zv.fadeOf = lv.fade;
  const id = spawnZombie(w, "looter", 20, 20, true);
  let fog: number | ((x: number, y: number) => number) = 1;
  const frame = (ms = 50, events: SimEvent[] = [], live = true): boolean[] => {
    const told = events.map((e) => lv.handle(e, "p0", zv));
    time.now += Math.min(ms, 100);
    lv.tick(w, ms / 1000);
    zv.update(w, 1);
    lv.draw(w, zv, 25, 20, (x, y) => (typeof fog === "number" ? fog : fog(x, y)), live);
    return told;
  };
  const walk = (dx: number): void => {
    w.zombies.prevX[id] = w.zombies.x[id] as number;
    w.zombies.x[id] = (w.zombies.x[id] as number) + dx;
  };
  const z = w.zombies;
  return {
    w, z, id, zv, lv, frame, walk, images, ring: rings[0] as FakeObject,
    notesAt: (depth: number) => images.filter((i) => i.visible && i.depth === depth),
    says: () => texts.filter((t) => t.visible).map((t) => t.text),
    run: (bag = 60, left = S.goneS) => {
      z.state[id] = FLEEING;
      w.looter.left = left;
      w.looter.bag = bag;
    },
    setFog: (v: typeof fog) => void (fog = v),
    setScreen: (v: boolean) => void (screen = v),
    picture: () => (zv as unknown as { images: FakeObject[] }).images[id]?.frame ?? "",
  };
}
const TRAIL = 1.27;
const AIR = 6.06;
const stole = (amount: number, ageS = 0): SimEvent => ({ type: "looter.stole", zombieId: 0, x: 21, y: 20, amount, ageS });
const returned = (zombieId: number, amount: number, ageS = 0): SimEvent => ({ type: "looter.returned", zombieId, x: 20, y: 20, amount, ageS });
const paid = (amount: number, reason: "returned" | "kill" | "assist" | "wave", playerId = "p0"): SimEvent => ({ type: "money.earned", playerId, amount, reason }) as SimEvent;

describe("Story 15.3: a theft", () => {
  it("six notes fly into the bag, then −$N once; thefts on each other's heels are one amount; it sounds at most every 0.4 s", () => {
    const s = stage();
    s.frame();
    s.frame(50, [stole(5)]);
    expect(s.notesAt(AIR).length).toBe(6);
    expect(s.says()).toEqual([]);
    s.frame(100, [stole(3)]);
    expect(sounds.filter((a) => a[0] === "zombie_looter_steal").length).toBe(1);
    for (let i = 0; i < 9; i++) s.frame(100);
    expect(s.says()).toEqual(["−$8"]);
    expect(s.notesAt(AIR)).toEqual([]);
    s.frame(50, [stole(2)]);
    expect(sounds.filter((a) => a[0] === "zombie_looter_steal").length).toBe(2);
    for (let i = 0; i < 7; i++) s.frame(100);
    expect(s.says().sort()).toEqual(["−$2", "−$8"]);
    for (let i = 0; i < 20; i++) s.frame(100);
    expect(s.says()).toEqual([]);
  });
  it("an old one (a tab that slept) shows and sounds nothing; one in the fog is not drawn", () => {
    const s = stage();
    s.frame();
    s.frame(50, [stole(5, 3)]);
    expect(s.notesAt(AIR)).toEqual([]);
    for (let i = 0; i < 10; i++) s.frame(100);
    expect(s.says()).toEqual([]);
    expect(sounds.filter((a) => a[0] === "zombie_looter_steal")).toEqual([]);
    s.setFog(0);
    s.frame(50, [stole(5)]);
    expect(s.notesAt(AIR)).toEqual([]);
  });
  it("its thief is out of my view: no notes fly to nowhere; the amount still comes up where the kill was", () => {
    const s = stage();
    s.frame();
    killZombie(s.w, s.id, null, "pistol");
    s.frame();
    s.frame(50, [stole(5)]);
    expect(s.notesAt(AIR)).toEqual([]);
    for (let i = 0; i < 9; i++) s.frame(100);
    expect(s.notesAt(AIR)).toEqual([]);
    expect(s.says()).toEqual(["−$5"]);
  });
  it("plays the three steal pictures once, then it sneaks on; another theft starts them again", () => {
    const s = stage();
    s.frame();
    expect(s.picture()).toMatch(/_w\d$/);
    s.z.state[s.id] = STEALING;
    const seen = new Set<string>();
    for (let t = 0; t < S.stealS * 1000; t += 25) {
      s.frame(25);
      seen.add(s.picture().replace(/.*_/, ""));
    }
    expect([...seen].filter((k) => k.startsWith("steal")).sort()).toEqual(["steal1", "steal2", "steal3"]);
    s.z.state[s.id] = CHASE;
    s.frame();
    expect(s.picture()).toMatch(/_w\d$/);
  });
});

describe("Story 15.3: it runs", () => {
  it("the ring empties over 12 s on this screen's clock; an app switch uses at most one short frame up; it fades in the last 0.5 s", () => {
    const s = stage();
    s.frame();
    expect(s.ring.visible).toBe(false);
    s.run();
    s.frame(0);
    expect(s.ring.visible).toBe(true);
    expect(s.lv.fade(s.id)).toBe(1);
    s.frame(60_000); // the app was away; the server says nothing new
    for (let i = 0; i < 100; i++) s.frame(100);
    expect(s.lv.fade(s.id)).toBe(1); // 10.1 s
    for (let i = 0; i < 16; i++) s.frame(100);
    expect(s.lv.fade(s.id)).toBeCloseTo(0.6, 1); // 11.7 s
    expect(s.zv.drawnAlpha(s.id)).toBeCloseTo(0.6, 1);
    s.frame(100);
    s.frame(100);
    expect(s.zv.drawnAlpha(s.id)).toBeLessThan(0.3);
  });
  it("a phone that joins in the middle: no swelling bag, the ring from the server's seconds, right at the next one", () => {
    const s = stage();
    s.run(40, 7);
    s.frame(50);
    expect(s.picture()).toMatch(/_flee\d$/);
    const c = new LooterClock(4, 12);
    expect(c.runs(1, 5, 7, 0.05)).toBe(7);
    c.heard(7);
    for (let i = 0; i < 5; i++) c.runs(1, 5, 7, 0.1);
    expect(c.runs(1, 5, 6, 0.05)).toBe(6); // it was 6.45
    c.heard(6);
    // it slept while the server went on
    expect(c.runs(1, 5, 2, 0.1)).toBe(2);
    // one seen before it ran: the whole time, whatever the rounding says
    c.sneaks(2, 1);
    expect(c.runs(2, 1, 12, 0.05)).toBe(12);
  });
  it("it runs on out of my view and comes back: the ring shows what the server says is left, not where it stopped", () => {
    const c = new LooterClock(4, S.goneS);
    // seen sneaking, it starts to run where I don't see it
    c.sneaks(1, 5);
    expect(c.runs(1, 5, 3, 0.05)).toBe(3);
    // seen running, back in its last second
    c.sneaks(2, 5);
    c.runs(2, 5, 12, 0.05);
    for (let i = 0; i < 10; i++) c.runs(2, 5, 12, 0.1);
    c.heard(12);
    for (let i = 0; i < 100; i++) c.heard(1); // frames without it
    expect(c.runs(2, 5, 1, 0.05)).toBe(1);
    // the control: always seen, it is never put back by the rounding
    c.sneaks(3, 5);
    let left = S.goneS;
    for (let i = 0; i < 230; i++) {
      const next = c.runs(3, 5, Math.ceil(S.goneS - i * 0.05), 0.05);
      expect(Math.abs(left - next)).toBeLessThan(0.11);
      left = next;
      c.heard(Math.ceil(S.goneS - i * 0.05));
    }
  });
  it("the server's bag is empty some frames before it dies or is gone here: it runs on with the full bag and its notes", () => {
    const s = stage();
    s.frame();
    s.run(60);
    for (let i = 0; i < 20; i++) {
      s.walk(0.175);
      s.frame(50);
    }
    s.w.looter.left = 0;
    s.w.looter.bag = 0;
    const fallen = (): number => (s.lv as unknown as { dropped: number }).dropped;
    const before = fallen();
    for (let i = 0; i < 12; i++) {
      s.walk(0.175);
      s.frame(50);
      expect(s.picture()).toMatch(/_flee\d$/);
    }
    expect(fallen()).toBeGreaterThan(before);
    killZombie(s.w, s.id, null, "pistol");
    s.zv.killed(s.id, "pistol");
    expect((s.zv as unknown as { death: { emptyBag: boolean } }).death.emptyBag).toBe(false);
  });
  it("the next one starts with an empty bag, whatever the last one carried", () => {
    const b = new LooterBag();
    expect([b.of(1, 1, 40), b.of(1, 1, 0), b.of(1, 1, 45)]).toEqual([40, 40, 45]);
    expect([b.of(1, 2, 0), b.of(2, 2, 0)]).toEqual([0, 0]);
  });
  it("seen from its start the bag swells first; its legs follow the way it goes and stand when it stands", () => {
    const s = stage();
    s.frame();
    s.run();
    const first: string[] = [];
    for (let i = 0; i < 4; i++) {
      s.walk(0.09);
      s.frame(25);
      first.push(s.picture().replace(/.*_/, ""));
    }
    expect(first.some((k) => /^steal[345]$/.test(k))).toBe(true);
    for (let i = 0; i < 4; i++) {
      s.walk(0.175);
      s.frame(50);
    }
    const legs = new Set<string>();
    for (let i = 0; i < 24; i++) {
      s.walk(0.175);
      s.frame(50);
      legs.add(s.picture());
    }
    expect([...legs].every((k) => /_flee\d$/.test(k))).toBe(true);
    expect(legs.size).toBeGreaterThan(8);
    s.walk(0);
    s.z.prevX[s.id] = s.z.x[s.id] as number;
    s.frame(50);
    const still = s.picture();
    for (let i = 0; i < 20; i++) s.frame(50);
    expect(s.picture()).toBe(still);
  });
  it("with an empty bag it runs in the sneak pictures and loses no notes", () => {
    const s = stage();
    s.frame();
    s.run(0);
    for (let i = 0; i < 30; i++) {
      s.walk(0.175);
      s.frame(50);
      expect(s.picture()).toMatch(/_w\d$/);
    }
    expect(s.notesAt(TRAIL)).toEqual([]);
    expect(s.ring.visible).toBe(true);
  });
  it("loses a note every 0.45 s while it moves: six lie there, the oldest fades, none pops; all fade once it is gone", () => {
    const s = stage();
    s.frame();
    s.run();
    let most = 0;
    let last = new Map<FakeObject, number>();
    for (let i = 0; i < 110; i++) {
      s.walk(0.175);
      s.frame(50);
      const now = new Map(s.notesAt(TRAIL).map((n) => [n, n.alpha]));
      most = Math.max(most, now.size);
      for (const [n, a] of last) if (!now.has(n)) expect(a).toBeLessThan(0.15);
      last = now;
    }
    expect(most).toBe(7);
    const n = s.notesAt(TRAIL).length;
    for (let i = 0; i < 40; i++) s.frame(50); // it stands: nothing more falls
    expect(s.notesAt(TRAIL).length).toBeLessThanOrEqual(n);
    expect(s.notesAt(TRAIL).length).toBeGreaterThanOrEqual(6);
    killZombie(s.w, s.id, null, "pistol");
    s.w.looter.left = 0;
    s.frame(50);
    expect(s.notesAt(TRAIL).length).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < 25; i++) s.frame(50);
    expect(s.notesAt(TRAIL)).toEqual([]);
  });
  it("its cackle goes with it, and stops for a pause, a lost link and its end", () => {
    const s = stage();
    s.frame();
    expect(loop.starts).toBe(0);
    s.run();
    s.frame();
    s.walk(2);
    s.frame();
    expect([loop.starts, loop.x]).toEqual([1, 22]);
    s.frame(50, [], false);
    expect(loop.stops).toBe(1);
    s.frame();
    expect(loop.starts).toBe(2);
    killZombie(s.w, s.id, null, "pistol");
    s.frame();
    expect(loop.stops).toBe(2);
    s.lv.destroy();
    expect(loop.stops).toBe(2);
  });
  it("the scene ends while it cackles: the sound stops", () => {
    const s = stage();
    s.run();
    s.frame();
    expect([loop.starts, loop.stops]).toEqual([1, 0]);
    s.lv.destroy();
    expect(loop.stops).toBe(1);
  });
  it("gone with money: $N LOST at its place; with none: nothing", () => {
    const s = stage();
    s.frame();
    s.frame(50, [{ type: "looter.escaped", zombieId: s.id, x: 20, y: 20, amount: 0 }]);
    s.frame(200);
    expect(s.says()).toEqual([]);
    s.frame(50, [{ type: "looter.escaped", zombieId: s.id, x: 20, y: 20, amount: 60 }]);
    s.frame(100);
    expect(s.says()).toEqual(["$60 LOST"]);
    for (let i = 0; i < 20; i++) s.frame(100);
    expect(s.says()).toEqual([]);
  });
});

describe("Story 15.3: killed with money", () => {
  it("in the fog: no $N LOST and no notes there; my own money I am told", () => {
    const s = stage();
    s.setFog((x) => (x > 23 ? 1 : 0)); // clear round me, fog where it was
    s.frame();
    s.frame(50, [{ type: "looter.escaped", zombieId: s.id, x: 20, y: 20, amount: 60 }]);
    s.frame(100);
    expect(s.says()).toEqual([]);
    s.frame(50, [returned(s.id, 60), paid(60, "returned")]);
    let near = 0;
    for (let i = 0; i < 20; i++) {
      s.frame(100);
      if (i === 6) expect(s.says()).toEqual(["+$60"]);
      for (const n of s.notesAt(AIR)) {
        expect(n.x).toBeGreaterThan(23);
        near++;
      }
    }
    expect(near).toBeGreaterThan(0); // they come out of it to me
  });
  it("+$N is my share and my kill's pay, told once: the HUD leaves exactly that out; the notes come to me", () => {
    const s = stage();
    s.frame();
    s.run();
    s.frame();
    const told = s.frame(50, [paid(2, "kill"), returned(s.id, 60), paid(35, "returned"), paid(25, "returned", "p1"), paid(30, "kill"), paid(15, "assist", "p1"), paid(30, "kill"), paid(4, "wave")]);
    expect(told).toEqual([false, false, true, false, true, false, false, false]);
    for (let i = 0; i < 6; i++) s.frame(100);
    expect(s.says()).toEqual(["+$65"]);
    expect(s.notesAt(AIR).length).toBe(LOOT.back.notes);
    for (let i = 0; i < 9; i++) s.frame(100);
    const close = s.notesAt(AIR).filter((n) => Math.hypot(n.x - 25, n.y - 20) < 1).length;
    expect(close).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) s.frame(100);
    expect([s.says(), s.notesAt(AIR)]).toEqual([[], []]);
    expect(s.frame(50, [paid(30, "kill")])).toEqual([false]); // the next frame's money is another kill's
  });
  it("only a teammate's money in it: the notes fade there, no amount, and my kill's pay stays the HUD's", () => {
    const s = stage();
    s.frame();
    expect(s.frame(50, [returned(s.id, 10), paid(10, "returned", "p1"), paid(30, "kill")])).toEqual([false, false, false]);
    for (let i = 0; i < 14; i++) {
      s.frame(100);
      expect(s.says()).toEqual([]);
      for (const n of s.notesAt(AIR)) expect(Math.hypot(n.x - 25, n.y - 20)).toBeGreaterThan(2.5);
    }
  });
  it("off my screen or long ago: the HUD tells it", () => {
    const s = stage();
    s.frame();
    expect(s.frame(50, [paid(10, "returned"), paid(30, "kill")])).toEqual([false, false]); // a mate's kill far away: only the money reaches me
    s.setScreen(false);
    expect(s.frame(50, [returned(s.id, 10), paid(10, "returned"), paid(30, "kill")])).toEqual([false, false, false]);
    s.setScreen(true);
    expect(s.frame(50, [returned(s.id, 10, 5), paid(10, "returned"), paid(30, "kill")])).toEqual([false, false, false]);
  });
  it("killed right after a theft: no −$N comes up afterwards; the till rings A and B in turn", () => {
    const s = stage();
    s.frame();
    s.frame(50, [stole(5)]);
    s.frame(50, [returned(s.id, 5), paid(5, "returned")]);
    for (let i = 0; i < 10; i++) {
      s.frame(100);
      expect(s.says().some((t) => t.startsWith("−"))).toBe(false);
    }
    s.frame(50, [returned(s.id, 5)]);
    expect(sounds.filter((a) => a[0] === "zombie_looter_paid").map((a) => a[6])).toEqual([0, 1]);
  });
  it("the bag bursts in front of it, whichever way it ran, though its picture is hidden by then", () => {
    for (const [heading, way] of [[0, 1], [128, -1]] as const) {
      const s = stage();
      s.z.heading[s.id] = heading;
      s.run();
      s.frame();
      s.frame();
      killZombie(s.w, s.id, null, "pistol");
      s.zv.killed(s.id, "pistol");
      expect(s.zv.drawn(s.id)).toBe(false);
      s.frame(50, [returned(s.id, 5), paid(5, "returned")]);
      for (let i = 0; i < 6; i++) s.frame(100);
      const n = s.notesAt(AIR);
      const mean = n.reduce((a, i) => a + i.x, 0) / n.length;
      expect(Math.sign(mean - 20)).toBe(way);
      expect(Math.abs(mean - 20)).toBeCloseTo(LOOT.back.bagM, 0);
    }
  });
  /** Real kills in a real World (p0 and p1): what the events of the Looter's death are, and what each wallet got by it. */
  const death = (stolen: readonly [killer: string, type: "walker" | "brute"][], killer: string, helper: string | null) => {
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
    for (const id of ["p0", "p1"]) addPlayer(w, id, 25, 20);
    w.run.phase = "wave";
    const thief = spawnZombie(w, "looter", 20, 20, true);
    for (const [by, type] of stolen) applyZombieDamage(w, spawnZombie(w, type, 21, 20, true), 1e6, 1, 0, 0, by, "pistol");
    step(w, 0.05);
    const wallets = () => ["p0", "p1"].map((id) => w.players.get(id)!.wallet);
    const before = wallets();
    const ev: SimEvent[] = [];
    w.events.subscribe((e) => void ev.push({ ...e }));
    if (helper) applyZombieDamage(w, thief, 1, 0, 0, 0, helper, "pistol");
    applyZombieDamage(w, thief, 1e6, 1, 0, 0, killer, "pistol");
    step(w, 0.05);
    return { ev, thief, got: wallets().map((v, i) => v - (before[i] as number)) as [number, number] };
  };
  /** What `me` is told over the bag and what is left for the HUD. */
  const told = (ev: readonly SimEvent[], thief: number, me: string, seen = true) => {
    const s = stage();
    expect(s.id).toBe(thief);
    s.frame();
    let hud = 0;
    for (const e of ev) {
      if (!seen && e.type.startsWith("looter.")) continue; // out of my stream: only the money reaches me
      const over = s.lv.handle(e, me, s.zv);
      if (e.type === "money.earned" && e.playerId === me && !over) hud += e.amount;
    }
    for (let i = 0; i < 7; i++) s.frame(100);
    return { says: s.says(), hud, notes: s.notesAt(AIR).length };
  };

  it("two who lost different amounts, one of them kills it, with and without the other's help: each is told exactly what their wallet got", () => {
    const d = death([["p0", "brute"], ["p1", "walker"], ["p1", "walker"]], "p1", null);
    expect(d.got).toEqual([25, 4 + 30]);
    expect(told(d.ev, d.thief, "p0")).toMatchObject({ says: ["+$25"], hud: 0 });
    expect(told(d.ev, d.thief, "p1")).toMatchObject({ says: ["+$34"], hud: 0 });
    const h = death([["p0", "brute"], ["p1", "walker"], ["p1", "walker"]], "p1", "p0");
    expect(h.got).toEqual([25 + 15, 4 + 30]);
    expect(told(h.ev, h.thief, "p0")).toMatchObject({ says: ["+$40"], hud: 0 });
    expect(told(h.ev, h.thief, "p1")).toMatchObject({ says: ["+$34"], hud: 0 });
  });
  it("a teammate's kill outside my stream: the HUD tells all of it, nothing over a bag I don't see", () => {
    const d = death([["p0", "brute"], ["p1", "walker"]], "p1", "p0");
    expect(d.got).toEqual([25 + 15, 2 + 30]);
    expect(told(d.ev, d.thief, "p0", false)).toEqual({ says: [], hud: 40, notes: 0 });
  });
  it("killed with an empty bag: no notes, no till, no amount over it; its $30 are the HUD's", () => {
    const d = death([], "p0", null);
    expect(d.got).toEqual([30, 0]);
    expect(told(d.ev, d.thief, "p0")).toEqual({ says: [], hud: 30, notes: 0 });
    expect(sounds.filter((a) => a[0] === "zombie_looter_paid")).toEqual([]);
    const full = death([["p0", "walker"]], "p0", null); // the control: one dollar bag, the same way
    expect(told(full.ev, full.thief, "p0")).toEqual({ says: ["+$32"], hud: 0, notes: LOOT.back.notes });
    expect(sounds.filter((a) => a[0] === "zombie_looter_paid").length).toBe(1);
  });
  it("its body knows whether it carried anything, though the server's bag is empty by the time it is told", () => {
    for (const bag of [0, 25]) {
      const s = stage();
      s.w.looter.bag = bag;
      s.frame();
      s.frame();
      s.w.looter.bag = 0; // the server's, some frames before the horde drawn here gets there
      for (let i = 0; i < 6; i++) s.frame();
      killZombie(s.w, s.id, null, "pistol");
      s.zv.killed(s.id, "pistol");
      expect((s.zv as unknown as { death: { emptyBag: boolean } }).death.emptyBag).toBe(bag === 0);
    }
  });
  it("killed while −$N is up: +$N takes its place; a teammate's money leaves it", () => {
    for (const [owner, says] of [["p0", ["+$25"]], ["p1", ["−$25"]]] as const) {
      const s = stage();
      s.frame();
      s.frame(50, [stole(25)]);
      for (let i = 0; i < 11; i++) s.frame(100);
      expect(s.says()).toEqual(["−$25"]);
      s.frame(50, [returned(s.id, 25), paid(25, "returned", owner)]);
      s.frame(16);
      expect(s.says().filter((t) => t.startsWith("−"))).toEqual(says.filter((t) => t.startsWith("−")));
      for (let i = 0; i < 6; i++) s.frame(100);
      if (owner === "p0") expect(s.says()).toEqual(says);
    }
  });
  it("adds only what this kill can pay, once", () => {
    const p = new LooterPayback([30, 15]);
    expect(p.mine("returned", 5)).toBe(-1);
    p.open(1, 0);
    expect(p.mine("kill", 30)).toBe(-1); // nothing of mine in the bag
    expect(p.mine("returned", 5)).toBe(0);
    expect(p.mine("kill", 2)).toBe(-1);
    expect(p.mine("assist", 15)).toBe(0);
    expect(p.mine("assist", 15)).toBe(-1);
    p.close();
    expect(p.mine("returned", 5)).toBe(-1);
  });
});
