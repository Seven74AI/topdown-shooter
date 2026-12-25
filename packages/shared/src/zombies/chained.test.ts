/** Story 15.8: the Chained's line. The two ends are moved by the test here; `chainedWalk.test.ts` has their own way of walking. */
import { describe, expect, it } from "vitest";
import { addBuildingAt } from "../buildings/buildings";
import { relocateBodies } from "../decay/decaySystem";
import { holdPlayer, returnPlayer } from "../player/hold";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT, VIEW_TICK_SCALE } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { linkPair, pairLinked } from "./chained";
import { killZombie, spawnZombie } from "./zombiePool";

const balance = loadBalance();
const T = balance.zombies.types.chained!.tie!;
const AGAIN = ticksFor(T.againS);
const noop = (): void => {};

interface Ends {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}
type Swept = Extract<SimEvent, { type: "chained.swept" }>;
interface Scene {
  w: World;
  p: PlayerState;
  a: number;
  b: number;
  swept: { tick: number; e: Swept }[];
  /** One tick with the ends there at its end; the player walks (mx, my) (a stick). `view`: the tick their phone says it draws. */
  go(to: Ends, mx?: number, my?: number, view?: number): void;
  /** The same world from the start: the player at (x, y), never knocked, the line there. */
  again(x: number, y: number, from: Ends): void;
}

/** One player at (x, y) on open ground; the ends go where the test puts them. */
function open(x: number, y: number, from: Ends, tied = true): Scene {
  let next = from;
  let a = -1;
  let b = -1;
  const w = createWorld({
    balance, seed: 1, map: PLACEHOLDER_MAP,
    systems: {
      waves: noop,
      zombies: (world) => {
        const z = world.zombies;
        for (const [id, ex, ey] of [[a, next.ax, next.ay], [b, next.bx, next.by]] as const) {
          z.prevX[id] = z.x[id]!;
          z.prevY[id] = z.y[id]!;
          z.x[id] = ex;
          z.y[id] = ey;
        }
      },
    },
  });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", x, y);
  a = spawnZombie(w, "chained", from.ax, from.ay);
  b = spawnZombie(w, "chained", from.bx, from.by);
  if (tied) linkPair(w, a, b);
  const swept: Scene["swept"] = [];
  w.events.subscribe((e) => {
    if (e.type === "chained.swept") swept.push({ tick: w.tick, e: { ...e } });
  });
  let seq = 0;
  const go = (to: Ends, mx = 0, my = 0, view = -1): void => {
    next = to;
    setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, moveX: mx, moveY: my, ...(view < 0 ? {} : { viewTick: Math.round(view * VIEW_TICK_SCALE) }) });
    step(w, TICK_DT_S);
  };
  const again = (px: number, py: number, at: Ends): void => {
    p.x = p.prevX = px;
    p.y = p.prevY = py;
    p.knockTicks = 0;
    w.chained.seen.clear();
    for (let k = 0; k < 3; k++) go(at); // the player is known, the line has its first rows
    for (const r of w.chained.seen.values()) r.safeTick = 0;
    swept.length = 0;
  };
  again(x, y, from);
  return { w, p, a, b, swept, go, again };
}

/** A line of length `len` whose middle is at (mx, my), across the way (dx, dy), turned by `lean`. */
function across(mx: number, my: number, dx: number, dy: number, len: number, lean = 0): Ends {
  const cos = Math.cos(lean);
  const sin = Math.sin(lean);
  const nx = -dy * cos - dx * sin;
  const ny = dx * cos - dy * sin;
  return { ax: mx + (nx * len) / 2, ay: my + (ny * len) / 2, bx: mx - (nx * len) / 2, by: my - (ny * len) / 2 };
}
/** Open ground on the placeholder map. */
const X = 24;
const Y = 24;

describe("Story 15.8: the line sweeps", () => {
  it("every speed and angle: a standing player is knocked once, the way the line goes", () => {
    let runs = 0;
    const s = open(X, Y, across(X, Y, 1, 0, 3.8));
    for (let deg = 0; deg < 360; deg += 20) {
      const dx = Math.cos((deg * Math.PI) / 180);
      const dy = Math.sin((deg * Math.PI) / 180);
      for (const mps of [1.8, 4, 12, 40]) {
        for (const lean of [-0.6, 0, 0.6]) {
          for (const off of [-1.5, 0, 1.5]) {
            if (Math.abs(off) >= 1.9 * Math.cos(lean)) continue; // leaning, the line is shorter across its way
            s.again(X - dy * off, Y + dx * off, across(X - 1.6 * dx, Y - 1.6 * dy, dx, dy, 3.8, lean));
            const stepM = mps * TICK_DT_S;
            const x0 = s.p.x;
            const y0 = s.p.y;
            for (let m = stepM; m < 3.2 + stepM && m / stepM < AGAIN - 1; m += stepM) s.go(across(X + (m - 1.6) * dx, Y + (m - 1.6) * dy, dx, dy, 3.8, lean));
            const label = `${deg}°, ${mps} m/s, lean ${lean}, ${off} m off the middle`;
            runs++;
            expect(s.swept.length, label).toBe(1);
            const e = s.swept[0]!.e;
            // Straight across the line, on the side it goes to.
            expect(e.dirX * Math.cos(lean) * dx + e.dirY * Math.cos(lean) * dy, label).toBeGreaterThan(0.6);
            expect(Math.abs(e.dirX * (s.w.zombies.x[s.a]! - s.w.zombies.x[s.b]!) + e.dirY * (s.w.zombies.y[s.a]! - s.w.zombies.y[s.b]!)), label).toBeLessThan(1e-3);
            for (let k = 0; k < 6; k++) s.go(across(X + 1.8 * dx, Y + 1.8 * dy, dx, dy, 3.8, lean));
            if (mps > 3) expect(Math.hypot(s.p.x - x0, s.p.y - y0), label).toBeCloseTo(T.knockM, 1);
          }
        }
      }
    }
    expect(runs).toBeGreaterThan(600);
  });

  it("a player who walks into it, along it or away from it, at any angle: the same answer as 200 small steps a tick", () => {
    let hits = 0;
    let free = 0;
    const s = open(X, Y, across(X, Y, 1, 0, 3.8));
    for (let deg = 0; deg < 360; deg += 15) {
      for (let walk = 0; walk < 360; walk += 45) {
        for (const mps of [1.8, 4]) {
          const dx = Math.cos((deg * Math.PI) / 180);
          const dy = Math.sin((deg * Math.PI) / 180);
          s.again(X, Y, across(X - 1.2 * dx, Y - 1.2 * dy, dx, dy, 3.8));
          let touched = false;
          let old = across(X - 1.2 * dx, Y - 1.2 * dy, dx, dy, 3.8);
          for (let k = 1; k <= 20 && s.swept.length === 0; k++) {
            const m = k * mps * TICK_DT_S - 1.2;
            const now = across(X + m * dx, Y + m * dy, dx, dy, 3.8);
            s.go(now, Math.cos((walk * Math.PI) / 180), Math.sin((walk * Math.PI) / 180));
            for (let q = 0; q <= 200; q++) {
              const f = q / 200;
              const ax = old.ax + (now.ax - old.ax) * f;
              const ay = old.ay + (now.ay - old.ay) * f;
              const bx = old.bx + (now.bx - old.bx) * f;
              const by = old.by + (now.by - old.by) * f;
              const px = s.p.prevX + (s.p.x - s.p.prevX) * f;
              const py = s.p.prevY + (s.p.y - s.p.prevY) * f;
              const u = Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
              if (Math.hypot(ax + (bx - ax) * u - px, ay + (by - ay) * u - py) <= s.p.radiusM) touched = true;
            }
            expect(s.swept.length > 0, `${deg}°, walks ${walk}°, ${mps} m/s, tick ${k}`).toBe(touched);
            old = now;
          }
          if (touched) hits++;
          else free++;
        }
      }
    }
    expect(hits).toBeGreaterThan(100);
    expect(free).toBeGreaterThan(30);
  });

  it("never twice within againS, then again", () => {
    const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8));
    // To and fro over wherever the player is.
    const knockTicks: number[] = [];
    for (let k = 0; k < AGAIN * 3 + 5; k++) s.go(across(s.p.x + (k % 2 === 0 ? 0.5 : -0.5), s.p.y, 1, 0, 3.8));
    for (const q of s.swept) knockTicks.push(q.tick);
    expect(knockTicks.length).toBeGreaterThanOrEqual(3);
    for (let k = 1; k < knockTicks.length; k++) expect(knockTicks[k]! - knockTicks[k - 1]!).toBeGreaterThanOrEqual(AGAIN);
    expect(knockTicks[1]! - knockTicks[0]!).toBeLessThanOrEqual(AGAIN + 1);
  });

  it("no damage", () => {
    const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8));
    const hp = s.p.hp;
    for (let k = 1; k < 20; k++) s.go(across(X - 1 + k * 0.1, Y, 1, 0, 3.8));
    expect(s.swept.length).toBe(1);
    expect(s.p.hp).toBe(hp);
  });

  it.each([[T.tightM + 0.01, 1], [T.tightM - 0.01, 0]])("%s m apart: %s knock (tight from tightM on)", (len, knocks) => {
    const s = open(X, Y, across(X - 1, Y, 1, 0, len));
    for (let k = 1; k < 20; k++) s.go(across(X - 1 + k * 0.1, Y, 1, 0, len));
    expect(s.swept.length).toBe(knocks);
  });

  it.each([[T.moveM + 0.002, 1], [T.moveM - 0.002, 0]])("a line that moves %s m a tick: %s knock (from moveM on)", (m, knocks) => {
    const s = open(X, Y, across(X - 0.5, Y, 1, 0, 3.8));
    for (let k = 1; k < 25; k++) s.go(across(X - 0.5 + k * m, Y, 1, 0, 3.8));
    expect(s.swept.length).toBe(knocks);
  });

  it("walking into a line that stands still does nothing", () => {
    const at = across(X + 0.8, Y, 1, 0, 3.8);
    const s = open(X, Y, at);
    for (let k = 0; k < 20; k++) s.go(at, 1, 0);
    expect(s.p.x).toBeGreaterThan(X + 1.5);
    expect(s.swept.length).toBe(0);
  });

  it.each([[true, 1], [false, 0]])("tied %s: %s knock (two that are not tied have no line)", (tied, knocks) => {
    const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8), tied);
    for (let k = 1; k < 20; k++) s.go(across(X - 1 + k * 0.1, Y, 1, 0, 3.8));
    expect(s.swept.length).toBe(knocks);
  });

  it("a barricade between the two doesn't cut the line, a map wall does", () => {
    for (const cut of ["barricade", "wall"] as const) {
      const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8));
      if (cut === "barricade") addBuildingAt(s.w, { id: 1, type: "wood_barricade", ownerId: "p0", gx: (X - 1) * 2, gy: (Y + 1) * 2, rot: 0, hp: 100 });
      else (s.w.obstacles.shotBlockers as unknown as object[]).push({ name: "car", minX: X - 2, minY: Y + 0.9, maxX: X + 2, maxY: Y + 1.4 });
      for (let k = 1; k < 20; k++) s.go(across(X - 1 + k * 0.1, Y, 1, 0, 3.8));
      expect(s.swept.length, cut).toBe(cut === "barricade" ? 1 : 0);
    }
  });

  it("one dies: from that tick on nothing sweeps", () => {
    const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8));
    s.go(across(X - 0.9, Y, 1, 0, 3.8));
    killZombie(s.w, s.a, "p0", "pistol");
    expect(pairLinked(s.w)).toBe(false);
    for (let k = 2; k < 20; k++) s.go(across(X - 1 + k * 0.1, Y, 1, 0, 3.8));
    expect(s.swept.length).toBe(0);
  });

  it("one pair is gone and the next is tied on the other side of a player: nothing went over them; the same line jumping there does", () => {
    for (const next of [true, false]) {
      const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8));
      s.go(across(X - 1, Y, 1, 0, 3.8));
      if (next) linkPair(s.w, s.a, s.b);
      for (let k = 0; k < 3; k++) s.go(across(X + 1, Y, 1, 0, 3.8));
      expect(s.swept.length, `another pair ${next}`).toBe(next ? 0 : 1);
    }
  });

  it("only in a wave, and never a player who is down, protected or in god mode (control: 1 knock)", () => {
    const cases: Record<string, (s: Scene) => void> = {
      control: noop,
      build: (s) => void (s.w.run.phase = "vote"),
      down: (s) => void (s.p.status = "downed"),
      protected: (s) => void (s.p.protectTicks = 1000),
      god: (s) => void (s.w.debug.godMode = true),
    };
    for (const [name, set] of Object.entries(cases)) {
      const s = open(X, Y, across(X - 1, Y, 1, 0, 3.8));
      set(s);
      for (let k = 1; k < 20; k++) s.go(across(X - 1 + k * 0.1, Y, 1, 0, 3.8));
      expect(s.swept.length, name).toBe(name === "control" ? 1 : 0);
    }
  });
});

describe("Story 15.8: what a changed phone says it draws", () => {
  /** What the phone says on tick `t`; `true`: 3 ticks late, as an honest one. */
  const VIEWS: Record<string, (t: number, start: number) => number> = {
    honest: (t) => t - 3,
    "always 0": () => 0,
    "frozen where it stood": (_t, start) => start - 3,
    "backward": (t, start) => Math.max(0, start - 3 - (t - start)),
    "on every 8th tick": (t) => t - 3 - (t % 8),
    "on every 14th tick": (t) => t - 3 - (t % 14),
    "from the future": (t) => t + 200,
    "once from the future, then honest": (t, start) => (t === start ? t + 200 : t - 3),
  };
  for (const [name, view] of Object.entries(VIEWS))
    it(`${name}: whoever walks through the tight line that comes on is knocked, at every moment`, () => {
      for (let wait = 0; wait < 14; wait++) {
        const at = (k: number): Ends => across(X - 6 + k * 0.09, Y, 1, 0, 3.8); // it has been coming on all the time
        const s = open(X + 1, Y, at(0));
        let k = 0;
        while (k < 30 + 2 * wait) s.go(at(++k), k > 30 ? -1 : 0, 0, s.w.tick - 3); // known, honest, until up to 28 ticks after they started to walk
        const start = s.w.tick;
        let crossed = Infinity;
        while (k < 110 && s.swept.length === 0) {
          s.go(at(++k), k > 30 && s.p.x > X - 5 ? -1 : 0, 0, view(s.w.tick, start));
          if (s.p.x < s.w.zombies.x[s.a]!) crossed = Math.min(crossed, s.w.tick);
        }
        expect(s.swept.length, `${2 * wait} ticks before the change`).toBe(1);
        expect(s.swept[0]!.tick, `${2 * wait} ticks before the change`).toBeLessThanOrEqual(crossed + ticksFor(T.lateS) + 1);
      }
    });

  /** Runs at a tight line that comes on, honest until `gap` m before it, then the view stands for `frozen` ticks and ONE tick is `odd`; then honest again. */
  const slip = (gap: number, frozen: number, odd: "says nothing" | "skips an input" | "honest"): number => {
    const at = (k: number): Ends => across(X - 6 + k * 0.09, Y, 1, 0, 3.8);
    const s = open(X + 1, Y, at(0));
    let k = 0;
    const on = (mx: number, view: number): void => s.go(at(++k), mx, 0, view);
    while (k < 12) on(0, s.w.tick - 3);
    while (s.p.x - s.w.zombies.x[s.a]! > gap) on(-1, s.w.tick - 3);
    const view = s.w.tick - 3;
    for (let i = 0; i < frozen; i++) on(-1, view);
    s.p.weaponsPaused = odd === "skips an input"; // (as the server marks a tick without an input)
    on(s.p.weaponsPaused ? 0 : -1, odd === "honest" ? s.w.tick - 3 : -1);
    s.p.weaponsPaused = false;
    for (let i = 0; i < 30; i++) on(s.p.x > X - 5 ? -1 : 0, s.w.tick - 3);
    expect(s.p.x, "they are through").toBeLessThan(s.w.zombies.x[s.a]!);
    return s.swept.length;
  };
  it.each(["says nothing", "skips an input", "honest"] as const)("the view stands while they run through and then one tick %s: knocked, from every distance and for every length", (odd) => {
    for (let gap = 0.45; gap < 1.6; gap += 0.1)
      for (let frozen = 0; frozen <= ticksFor(T.lateS) + 2; frozen++) expect(slip(gap, frozen, odd), `${gap.toFixed(2)} m, ${frozen} ticks`).toBe(1);
  });

  it("who is put on the line's other side didn't walk through it: moved out of a new solid, or held and back within a tick; one who walked did", () => {
    const put = (how: "solid" | "held" | "walked", view: number): number => {
      const s = open(X + 0.7, Y, across(X - 0.5, Y, 1, 0, 3.8));
      let x = X - 0.5;
      const on = (vx: number): void => s.go(across((x += vx), Y, 1, 0, 3.8), 0, 0, view < 0 ? -1 : s.w.tick - 3);
      for (let k = 0; k < 6; k++) on(0.09);
      const to = X - 1.6;
      if (how === "solid") {
        const box = { minX: X + 0.35, minY: Y - 0.5, maxX: X + 1.5, maxY: Y + 0.5 };
        s.w.obstacles.solids.push(box as never);
        relocateBodies(s.w, [box as never]);
        s.w.obstacles.solids.pop();
      }
      if (how === "held") {
        holdPlayer(s.w, "p0");
        returnPlayer(s.w, "p0", false);
      }
      s.p.x = s.p.prevX = to; // (the same place in all three)
      for (let k = 0; k < 20; k++) on(0.09);
      return s.swept.length;
    };
    for (const view of [-1, 0]) expect([put("solid", view), put("held", view), put("walked", view)], `view ${view}`).toEqual([0, 0, 1]);
  });

  it("who was away (their link was gone) is looked at afresh: not swept along from where they were, nor by a line that went by meanwhile, whatever their phone says", () => {
    for (const away of [true, false])
      for (const view of [0, 3, 1e4]) {
        const s = open(X + 1, Y, across(X - 1, Y, 1, 0, 3.8));
        let x = X - 1;
        const on = (vx: number, v: number): void => s.go(across((x += vx), Y, 1, 0, 3.8), 0, 0, v);
        for (let k = 0; k < 5; k++) on(0, s.w.tick - 3);
        if (away) s.w.players.delete("p0");
        for (let k = 0; k < 8; k++) on(0.09, s.w.tick - 3); // it comes on, up to 0.3 m short of them
        s.p.x = s.p.prevX = X - 2; // they are back on its other side
        s.w.players.set("p0", s.p);
        s.swept.length = 0;
        for (let k = 0; k < 30; k++) on(0.09, view === 1e4 ? s.w.tick + 200 : view === 0 ? 0 : s.w.tick - 3);
        expect(s.swept.length > 0, `away ${away}, view ${view}`).toBe(!away);
      }
  });

  it("back after a line went over the place where they are now: it isn't their line; the next one is, also when their phone says it draws the future", () => {
    for (const view of ["0", "honest", "future"] as const) {
      const s = open(X + 6, Y, across(X - 1, Y, 1, 0, 3.8));
      let x = X - 1;
      const on = (vx: number): void => s.go(across((x += vx), Y, 1, 0, 3.8), 0, 0, view === "0" ? 0 : view === "honest" ? s.w.tick - 3 : s.w.tick + 200);
      s.w.players.delete("p0");
      for (let k = 0; k < 26; k++) on(0.09);
      s.p.x = s.p.prevX = X - 0.6; // it was there 18 to 26 ticks ago
      s.w.players.set("p0", s.p);
      for (let k = 0; k < 6; k++) on(0.09);
      expect(s.swept.length, view).toBe(0);
      for (let k = 0; k < 40 && s.swept.length === 0; k++) on(-0.12); // it comes back
      for (let k = 0; k < 20 && s.swept.length === 0; k++) on(0);
      expect(s.swept.length, `${view}, the next one`).toBe(1);
    }
  });
});
