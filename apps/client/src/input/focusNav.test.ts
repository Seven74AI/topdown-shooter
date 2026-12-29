import { describe, expect, it } from "vitest";
import { NAV_DOWN, NAV_LEFT, NAV_NONE, NAV_RIGHT, NAV_UP, NavRepeat, nearestFocus, nextFocus, padNavDir, type NavConfig, type NavRect } from "./focusNav";

const r = (x: number, y: number, w = 100, h = 40): NavRect => ({ x, y, w, h });
const CFG: NavConfig = { repeatFirstMs: 400, repeatMs: 120, stickThreshold: 0.5, stickRelease: 0.35 };

describe("Story 17.2: spatial navigation (nextFocus)", () => {
  // a 3 × 2 grid: 0 1 2 / 3 4 5
  const grid = [r(0, 0), r(110, 0), r(220, 0), r(0, 50), r(110, 50), r(220, 50)];

  it("moves to the neighbour in a grid, in all four directions", () => {
    expect(nextFocus(grid, 6, 0, NAV_RIGHT)).toBe(1);
    expect(nextFocus(grid, 6, 1, NAV_RIGHT)).toBe(2);
    expect(nextFocus(grid, 6, 1, NAV_LEFT)).toBe(0);
    expect(nextFocus(grid, 6, 1, NAV_DOWN)).toBe(4);
    expect(nextFocus(grid, 6, 4, NAV_UP)).toBe(1);
    expect(nextFocus(grid, 6, 5, NAV_LEFT)).toBe(4);
  });

  it("stays at an edge: no wrap-around", () => {
    expect(nextFocus(grid, 6, 0, NAV_LEFT)).toBe(-1);
    expect(nextFocus(grid, 6, 0, NAV_UP)).toBe(-1);
    expect(nextFocus(grid, 6, 5, NAV_RIGHT)).toBe(-1);
    expect(nextFocus(grid, 6, 5, NAV_DOWN)).toBe(-1);
  });

  it("prefers a control straight ahead over a nearer one off to the side", () => {
    // from 0: straight below but far (1), nearer but off to the right (2)
    const rects = [r(0, 0), r(0, 200), r(150, 60)];
    expect(nextFocus(rects, 3, 0, NAV_DOWN)).toBe(1);
  });

  it("reaches a control that is not in line when nothing else lies that way", () => {
    const rects = [r(0, 0), r(300, 200)];
    expect(nextFocus(rects, 2, 0, NAV_DOWN)).toBe(1);
    expect(nextFocus(rects, 2, 0, NAV_RIGHT)).toBe(1);
    expect(nextFocus(rects, 2, 1, NAV_UP)).toBe(0);
  });

  it("goes from a narrow button to the wide one under it and back to the one above its start", () => {
    // header: two small buttons at the right; a full-width row below
    const rects = [r(400, 0, 80, 30), r(490, 0, 80, 30), r(0, 50, 570, 40)];
    expect(nextFocus(rects, 3, 1, NAV_DOWN)).toBe(2);
    expect(nextFocus(rects, 3, 2, NAV_UP)).toBe(0); // both overlap the lane: the one most in line with the wide row's centre
  });

  it("a control around the current one, with the same centre, is not 'further' any way", () => {
    const rects = [r(10, 10, 20, 20), r(5, 5, 30, 30)];
    for (const d of [NAV_UP, NAV_RIGHT, NAV_DOWN, NAV_LEFT] as const) expect(nextFocus(rects, 2, 0, d)).toBe(-1);
  });

  it("uses only the first `count` boxes and answers −1 for a bad start", () => {
    expect(nextFocus(grid, 1, 0, NAV_RIGHT)).toBe(-1);
    expect(nextFocus(grid, 6, 9, NAV_RIGHT)).toBe(-1);
  });

  it("nearestFocus finds the box nearest to a place", () => {
    expect(nearestFocus(grid, 6, r(215, 45))).toBe(5);
    expect(nearestFocus(grid, 0, r(0, 0))).toBe(-1);
  });
});

describe("Story 17.2: hold-to-repeat (NavRepeat)", () => {
  it("moves at once, again after 400 ms, then every 120 ms", () => {
    const rep = new NavRepeat();
    const fired: number[] = [];
    for (let t = 0; t <= 800; t += 10) if (rep.step(NAV_DOWN, t, CFG) !== NAV_NONE) fired.push(t);
    expect(fired).toEqual([0, 400, 520, 640, 760]);
  });

  it("starts over on a new direction and stops when let go", () => {
    const rep = new NavRepeat();
    expect(rep.step(NAV_DOWN, 0, CFG)).toBe(NAV_DOWN);
    expect(rep.step(NAV_DOWN, 100, CFG)).toBe(NAV_NONE);
    expect(rep.step(NAV_RIGHT, 110, CFG)).toBe(NAV_RIGHT); // at once
    expect(rep.step(NAV_RIGHT, 500, CFG)).toBe(NAV_NONE); // 390 ms after the turn
    expect(rep.step(NAV_RIGHT, 510, CFG)).toBe(NAV_RIGHT);
    expect(rep.step(NAV_NONE, 520, CFG)).toBe(NAV_NONE);
    expect(rep.step(NAV_RIGHT, 530, CFG)).toBe(NAV_RIGHT); // a new press
  });

  it("a long frame fires once, not a burst", () => {
    const rep = new NavRepeat();
    rep.step(NAV_UP, 0, CFG);
    expect(rep.step(NAV_UP, 2000, CFG)).toBe(NAV_UP);
    expect(rep.step(NAV_UP, 2010, CFG)).toBe(NAV_NONE);
    expect(rep.step(NAV_UP, 2120, CFG)).toBe(NAV_UP);
  });
});

describe("Story 17.2: a controller's direction (padNavDir)", () => {
  const pad = (held: number, x = 0, y = 0) => ({ held, moveX: x, moveY: y, moveMag: Math.min(1, Math.hypot(x, y)) });
  const UP = 1 << 12;
  const DOWN = 1 << 13;
  const LEFT = 1 << 14;
  const RIGHT = 1 << 15;

  it("reads the d-pad", () => {
    expect(padNavDir(pad(UP), NAV_NONE, CFG)).toBe(NAV_UP);
    expect(padNavDir(pad(RIGHT), NAV_NONE, CFG)).toBe(NAV_RIGHT);
    expect(padNavDir(pad(DOWN), NAV_NONE, CFG)).toBe(NAV_DOWN);
    expect(padNavDir(pad(LEFT), NAV_NONE, CFG)).toBe(NAV_LEFT);
    expect(padNavDir(pad(0), NAV_NONE, CFG)).toBe(NAV_NONE);
  });

  it("two d-pad directions at once keep the one already held, else none", () => {
    expect(padNavDir(pad(UP | RIGHT), NAV_UP, CFG)).toBe(NAV_UP);
    expect(padNavDir(pad(UP | RIGHT), NAV_NONE, CFG)).toBe(NAV_NONE);
  });

  it("the d-pad wins over the stick", () => {
    expect(padNavDir(pad(LEFT, 1, 0), NAV_NONE, CFG)).toBe(NAV_LEFT);
  });

  it("the left stick counts from 50 % and lets go under 35 %", () => {
    expect(padNavDir(pad(0, 0.49, 0), NAV_NONE, CFG)).toBe(NAV_NONE);
    expect(padNavDir(pad(0, 0.5, 0), NAV_NONE, CFG)).toBe(NAV_RIGHT);
    expect(padNavDir(pad(0, 0.4, 0), NAV_RIGHT, CFG)).toBe(NAV_RIGHT);
    expect(padNavDir(pad(0, 0.34, 0), NAV_RIGHT, CFG)).toBe(NAV_NONE);
    expect(padNavDir(pad(0, 0, -0.9), NAV_NONE, CFG)).toBe(NAV_UP);
    expect(padNavDir(pad(0, 0, 0.9), NAV_NONE, CFG)).toBe(NAV_DOWN);
    expect(padNavDir(pad(0, -0.9, 0), NAV_NONE, CFG)).toBe(NAV_LEFT);
  });

  it("review L4: a stick pointed the other way lets the kept direction go, also between 35 % and 50 %", () => {
    // held right, then swung to 40 % left: no longer right (a held repeat stops), not yet left
    expect(padNavDir(pad(0, -0.4, 0), NAV_RIGHT, CFG)).toBe(NAV_NONE);
    expect(padNavDir(pad(0, -0.4, 0.1), NAV_RIGHT, CFG)).toBe(NAV_NONE);
    expect(padNavDir(pad(0, 0, 0.45), NAV_UP, CFG)).toBe(NAV_NONE);
    // past 50 % it is the new direction at once
    expect(padNavDir(pad(0, -0.6, 0), NAV_RIGHT, CFG)).toBe(NAV_LEFT);
    // within 90° of the kept direction the hysteresis still holds
    expect(padNavDir(pad(0, 0.3, 0.3), NAV_RIGHT, CFG)).toBe(NAV_RIGHT);
  });

  it("a stick held near a diagonal does not flicker between two directions", () => {
    let dir = padNavDir(pad(0, 0.62, 0.6), NAV_NONE, CFG);
    expect(dir).toBe(NAV_RIGHT);
    // sweep 0.01 steps round the diagonal: it keeps RIGHT until the stick is clearly down
    for (let y = 0.6; y <= 0.9; y += 0.01) {
      dir = padNavDir(pad(0, 0.62, y), dir, CFG);
      if (y < 0.62 * 1.5 - 0.011) expect(dir).toBe(NAV_RIGHT);
    }
    expect(padNavDir(pad(0, 0.3, 0.95), dir, CFG)).toBe(NAV_DOWN);
    // straight to the other side switches at once
    expect(padNavDir(pad(0, -0.9, 0), NAV_RIGHT, CFG)).toBe(NAV_LEFT);
  });
});
