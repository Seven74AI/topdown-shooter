import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { DUALSENSE_ID, FakeGamepad } from "./fakeGamepad";
import { GamepadReader, MAX_PADS, PAD, anyPadConnected, browserGamepads, padFamily, padUsable, stickQuadrant, type PadState } from "./gamepads";

/** Story 17.1 (AC 1, 3, 5): the one controller reader, with fake Gamepads. */
const CFG = { moveDeadZone: 0.15, aimDeadZone: 0.15, fireThreshold: 0.35, triggerHold: 0.5 };
const reader = () => new GamepadReader(CFG);
const st = (r: GamepadReader, i = 0): PadState => r.states[i] as PadState;

describe("GamepadReader", () => {
  it("AC 5: the starting numbers are in the balance file: 15 % move dead zone, 35 % fire threshold, 80 ms rumble", () => {
    const p = loadBalance().controls.pad;
    expect([p.moveDeadZone, p.fireThreshold, p.rumbleMs]).toEqual([0.15, 0.35, 80]);
    expect(p.aimDeadZone).toBeLessThanOrEqual(p.fireThreshold);
  });

  it("left stick: nothing under 15 %, then 0 → 1 to the rim, direction kept, never longer than 1", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g.left(0.1, 0)]);
    expect([st(r).moveX, st(r).moveY, st(r).moveMag]).toEqual([0, 0, 0]);
    r.poll([g.left(0.15, 0)]);
    expect(st(r).moveMag).toBe(0); // the dead zone's edge is still zero speed
    r.poll([g.left(0.575, 0)]);
    expect(st(r).moveX).toBeCloseTo(0.5, 6);
    r.poll([g.left(0, -1)]);
    expect([st(r).moveX, st(r).moveY, st(r).moveMag]).toEqual([0, -1, 1]);
    r.poll([g.left(1, 1)]); // a square-gate corner: length √2 raw
    expect(Math.hypot(st(r).moveX, st(r).moveY)).toBeCloseTo(1, 6);
    expect(st(r).moveX).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it("right stick (B3): no aim under 15 %, aims without firing to 35 %, fires from 35 %", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g.right(0.1, 0)]);
    expect([st(r).aimX, st(r).aimY, st(r).fire]).toEqual([0, 0, false]);
    r.poll([g.right(0, 0.2)]);
    expect([st(r).aimX, st(r).aimY, st(r).fire]).toEqual([0, 1, false]);
    expect(st(r).aimTilt).toBeCloseTo(0.2, 6);
    r.poll([g.right(0.34, 0)]);
    expect(st(r).fire).toBe(false);
    r.poll([g.right(0.35, 0)]);
    expect([st(r).aimX, st(r).fire]).toEqual([1, true]);
    r.poll([g.right(-0.6, -0.8)]);
    expect(st(r).aimX).toBeCloseTo(-0.6, 6);
    expect(st(r).aimY).toBeCloseTo(-0.8, 6);
    expect(st(r).aimTilt).toBe(1);
    r.poll([g.right(Number.NaN, 0)]);
    expect([st(r).aimX, st(r).fire]).toEqual([0, false]); // a broken axis reads centred
  });

  it("latches: a press is taken once, never again while held, again after a release; other buttons are untouched", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g]);
    r.poll([g.press(PAD.rb)]);
    expect(r.isHeld(0, PAD.rb)).toBe(true);
    expect(r.take(0, PAD.lb)).toBe(false);
    expect(r.take(0, PAD.rb)).toBe(true);
    expect(r.take(0, PAD.rb)).toBe(false);
    for (let i = 0; i < 5; i++) r.poll([g]); // held for 5 more frames
    expect(r.take(0, PAD.rb)).toBe(false);
    r.poll([g.release(PAD.rb)]);
    expect(r.wasReleased(0, PAD.rb)).toBe(true);
    r.poll([g]);
    expect(r.wasReleased(0, PAD.rb)).toBe(false);
    r.poll([g.press(PAD.rb)]);
    expect(r.take(0, PAD.rb)).toBe(true);
  });

  it("a press that came and was not taken for some frames is still there once (no lost tap), and two presses are one latch", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g]);
    r.poll([g.press(PAD.lb)]);
    r.poll([g.release(PAD.lb)]);
    r.poll([g.press(PAD.lb)]);
    r.poll([g.release(PAD.lb)]);
    expect(r.take(0, PAD.lb)).toBe(true);
    expect(r.take(0, PAD.lb)).toBe(false);
    r.poll([g.press(PAD.start)]);
    r.clearPressed(0);
    expect(r.take(0, PAD.start)).toBe(false);
  });

  it("re-review L-c: a trigger resting at the hold point does not flicker: held from 50 %, let go only under 40 %", () => {
    const r = new GamepadReader({ ...CFG, triggerRelease: 0.4 });
    const g = new FakeGamepad();
    r.poll([g]);
    let presses = 0;
    let releases = 0;
    // stateful oscillation ±0.004 around 0.5, 600 polls
    for (let f = 0; f < 600; f++) {
      g.buttons[PAD.lt] = { pressed: true, value: 0.5 + (f % 2 === 0 ? 0.004 : -0.004) };
      r.poll([g]);
      if (r.take(0, PAD.lt)) presses++;
      if (r.wasReleased(0, PAD.lt)) releases++;
    }
    expect([presses, releases, r.isHeld(0, PAD.lt)]).toEqual([1, 0, true]);
    for (let f = 0; f < 600; f++) {
      g.buttons[PAD.lt] = { pressed: true, value: 0.4 + (f % 2 === 0 ? 0.004 : -0.004) };
      r.poll([g]);
      if (r.take(0, PAD.lt)) presses++;
      if (r.wasReleased(0, PAD.lt)) releases++;
    }
    expect([presses, releases, r.isHeld(0, PAD.lt)]).toEqual([1, 1, false]); // let go once under 40 %, never pressed again at 40 %
    g.buttons[PAD.lt] = { pressed: true, value: 0.45 };
    r.poll([g]);
    expect(r.isHeld(0, PAD.lt)).toBe(false); // between the two numbers from below: not held
    // without the number (a config made by hand) the old rule holds: one threshold
    const plain = reader();
    plain.poll([g]);
    g.buttons[PAD.lt] = { pressed: true, value: 0.5 };
    plain.poll([g]);
    g.buttons[PAD.lt] = { pressed: true, value: 0.49 };
    plain.poll([g]);
    expect(plain.isHeld(0, PAD.lt)).toBe(false);
  });

  it("B9: LT / L2 is held from 50 % of its travel; a pad that only reports pressed counts too", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g]);
    g.buttons[PAD.lt] = { pressed: true, value: 0.3 };
    r.poll([g]);
    expect(r.isHeld(0, PAD.lt)).toBe(false);
    g.buttons[PAD.lt] = { pressed: true, value: 0.5 };
    r.poll([g]);
    expect(r.isHeld(0, PAD.lt)).toBe(true);
    expect(r.take(0, PAD.lt)).toBe(true);
    g.buttons[PAD.lt] = { pressed: true, value: 0 };
    r.poll([g]);
    expect(r.isHeld(0, PAD.lt)).toBe(true);
  });

  it("activity: a new press or a stick leaving its dead zone, once; a held button or a held stick is not activity", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g]);
    expect(st(r).activity).toBe(false); // plugged in, nothing touched
    r.poll([g.press(PAD.a)]);
    expect(st(r).activity).toBe(true);
    r.poll([g]);
    expect(st(r).activity).toBe(false);
    r.poll([g.left(0.5, 0)]);
    expect(st(r).activity).toBe(true);
    r.poll([g.left(0.6, 0)]);
    expect(st(r).activity).toBe(false);
    r.poll([g.right(0.1, 0)]);
    expect(st(r).activity).toBe(false); // drift under the aim dead zone
    r.poll([g.right(0.2, 0)]);
    expect(st(r).activity).toBe(false); // review M2: aiming gently (under the fire threshold) is not a take-over
    r.poll([g.right(0.4, 0)]);
    expect(st(r).activity).toBe(true);
    expect(r.activeIndex()).toBe(0);
  });

  it("review M2: a stick wobbling at the dead-zone edge never counts as use; at the fire threshold it counts once (hysteresis)", () => {
    for (const stick of ["left", "right"] as const) {
      const r = reader();
      const g = new FakeGamepad();
      r.poll([g]);
      let edges = 0;
      // stateful oscillation ±0.004 around 0.15, 600 frames
      for (let f = 0; f < 600; f++) {
        g[stick](0.15 + (f % 2 === 0 ? 0.004 : -0.004), 0);
        r.poll([g]);
        if (st(r).activity) edges++;
      }
      expect(edges, `${stick} at 0.15`).toBe(0);
      for (let f = 0; f < 600; f++) {
        g[stick](0.35 + (f % 2 === 0 ? 0.004 : -0.004), 0);
        r.poll([g]);
        if (st(r).activity) edges++;
      }
      expect(edges, `${stick} at 0.35`).toBe(1);
      // back to rest, then pushed again: a new use
      g[stick](0, 0);
      r.poll([g]);
      g[stick](0.5, 0);
      r.poll([g]);
      expect(st(r).activity).toBe(true);
    }
  });

  it("review L2: `down` is this poll's presses; keepNewPresses drops older ones; clearAllPressed drops every controller's", () => {
    const r = reader();
    const a = new FakeGamepad(0);
    const b = new FakeGamepad(1);
    r.poll([a, b]);
    r.poll([a.press(PAD.a), b.press(PAD.b)]);
    expect(st(r).down).toBe(1 << PAD.a);
    r.poll([a.press(PAD.x), b]);
    expect(st(r).down).toBe(1 << PAD.x);
    r.keepNewPresses(0);
    expect([r.take(0, PAD.a), r.take(0, PAD.x)]).toEqual([false, true]);
    expect(r.states[1]?.pressed).toBe(1 << PAD.b);
    r.poll([a.press(PAD.y), b]);
    r.clearAllPressed();
    expect([r.take(0, PAD.y), r.take(1, PAD.b)]).toEqual([false, false]);
  });

  it("review L3: an axis of ±Infinity or NaN reads as centred; an object without axes or buttons is not read", () => {
    const r = reader();
    const g = new FakeGamepad();
    (g.axes as number[])[0] = Number.POSITIVE_INFINITY;
    (g.axes as number[])[2] = Number.NEGATIVE_INFINITY;
    (g.axes as number[])[3] = Number.NaN;
    r.poll([g]);
    expect([st(r).moveX, st(r).moveMag, st(r).aimX, st(r).aimTilt, st(r).fire]).toEqual([0, 0, 0, 0, false]);
    expect(padUsable({ ...new FakeGamepad(), axes: undefined } as never)).toBe(false);
    expect(padUsable({ ...new FakeGamepad(), buttons: null } as never)).toBe(false);
    r.poll([{ id: "x", index: 1, connected: true, mapping: "standard" } as never]);
    expect(r.states[1]?.connected).toBe(false);
  });

  it("review L6: a neutral poll (page not focused) keeps the controller connected but untouched; what was held is let go; back, a button still down presses nothing", () => {
    const r = reader();
    const g = new FakeGamepad();
    r.poll([g]);
    r.poll([g.press(PAD.lt).press(PAD.rb).left(1, 0).right(1, 0)]);
    expect(st(r).fire).toBe(true);
    r.poll([g], true);
    const s = st(r);
    expect([s.connected, s.held, s.pressed, s.moveMag, s.aimTilt, s.fire, s.activity]).toEqual([true, 0, 0, 0, 0, false, false]);
    expect(r.wasReleased(0, PAD.lt)).toBe(true);
    r.poll([g], true);
    expect(r.wasReleased(0, PAD.lt)).toBe(false);
    r.poll([g]); // focus back, RB still down
    expect([r.isHeld(0, PAD.rb), r.take(0, PAD.rb), st(r).fire, st(r).activity]).toEqual([true, false, true, true]);
    r.poll([g.release(PAD.rb)]);
    r.poll([g.press(PAD.rb)]);
    expect(r.take(0, PAD.rb)).toBe(true);
  });

  it("a controller that appears with a button down (how browsers reveal one) takes over but that button does nothing", () => {
    const r = reader();
    const g = new FakeGamepad().press(PAD.rb);
    r.poll([g]);
    expect(st(r).connected).toBe(true);
    expect(st(r).activity).toBe(true);
    expect(r.take(0, PAD.rb)).toBe(false);
    r.poll([g.release(PAD.rb)]);
    r.poll([g.press(PAD.rb)]);
    expect(r.take(0, PAD.rb)).toBe(true);
  });

  it("family (B2): Sony names and the 054c vendor are PlayStation, everything else Xbox", () => {
    expect(padFamily(DUALSENSE_ID)).toBe("playstation");
    expect(padFamily("Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)")).toBe("playstation");
    expect(padFamily("Wireless Controller Extended Gamepad")).toBe("playstation"); // Safari's DualShock 4
    expect(padFamily("DUALSHOCK 4 Wireless Controller Extended Gamepad")).toBe("playstation");
    expect(padFamily("054c-0ce6-DualSense Wireless Controller")).toBe("playstation"); // Firefox
    expect(padFamily("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)")).toBe("xbox");
    expect(padFamily("Xbox Wireless Controller Extended Gamepad")).toBe("xbox");
    expect(padFamily("Logitech Gamepad F310 (STANDARD GAMEPAD Vendor: 046d Product: c21d)")).toBe("xbox");
    expect(padFamily("")).toBe("xbox");
    const r = reader();
    r.poll([new FakeGamepad(0), new FakeGamepad(1, DUALSENSE_ID)]);
    expect([st(r, 0).family, st(r, 1).family]).toEqual(["xbox", "playstation"]);
  });

  it("AC 5: four controllers at once, each one's input apart; a fifth (index 4) is not read", () => {
    const r = reader();
    const pads = [0, 1, 2, 3].map((i) => new FakeGamepad(i));
    r.poll(pads);
    (pads[0] as FakeGamepad).left(1, 0);
    (pads[1] as FakeGamepad).left(0, 1).press(PAD.rb);
    (pads[2] as FakeGamepad).right(-1, 0);
    (pads[3] as FakeGamepad).press(PAD.lb);
    r.poll([...pads, new FakeGamepad(4).press(PAD.a)]);
    expect(r.count).toBe(MAX_PADS);
    expect([st(r, 0).moveX, st(r, 1).moveY, st(r, 2).aimX]).toEqual([1, 1, -1]);
    expect([st(r, 0).moveY, st(r, 1).moveX, st(r, 3).moveMag]).toEqual([0, 0, 0]);
    expect([st(r, 2).fire, st(r, 0).fire]).toEqual([true, false]);
    expect([0, 1, 2, 3].map((i) => r.take(i, PAD.rb))).toEqual([false, true, false, false]);
    expect([0, 1, 2, 3].map((i) => r.take(i, PAD.lb))).toEqual([false, false, false, true]);
    expect(r.activeIndex()).toBe(0);
    expect(r.activeIndex(2)).toBe(2); // the followed one is preferred
  });

  it("the browser's list has holes (null) and its order does not matter: the state is by Gamepad.index", () => {
    const r = reader();
    const g2 = new FakeGamepad(2).left(0, -1);
    r.poll([null, undefined, g2, null]);
    expect([st(r, 0).connected, st(r, 2).connected, st(r, 2).moveY]).toEqual([false, true, -1]);
    r.poll([g2]); // listed at position 0, still index 2
    expect([st(r, 0).connected, st(r, 2).connected]).toEqual([false, true]);
    expect(r.count).toBe(1);
  });

  it("AC 3: a disconnect (gone from the list, null, connected false, no list) leaves nothing held; the name and family stay", () => {
    for (const gone of [(): unknown => [], (): unknown => [null], (g: FakeGamepad): unknown => ((g.connected = false), [g]), (): unknown => null]) {
      const r = reader();
      const g = new FakeGamepad(0, DUALSENSE_ID);
      r.poll([g]);
      r.poll([g.left(1, 0).right(1, 0).press(PAD.rb).press(PAD.lt)]);
      expect([st(r).moveX, st(r).fire, st(r).held !== 0]).toEqual([1, true, true]);
      r.poll(gone(g) as never);
      const s = st(r);
      expect([s.connected, s.moveX, s.moveY, s.aimX, s.aimY, s.fire, s.held, s.pressed, s.activity, s.raw]).toEqual([false, 0, 0, 0, 0, false, 0, 0, false, null]);
      expect(r.take(0, PAD.rb)).toBe(false); // the press before the disconnect is not delivered after it
      expect([s.family, s.id]).toEqual(["playstation", DUALSENSE_ID]);
      expect(r.count).toBe(0);
      // back, with the stick still pushed: connected again and it counts as the player using it
      g.connected = true;
      g.release(PAD.rb).release(PAD.lt);
      r.poll([g]);
      expect([s.connected, s.moveX, s.activity]).toEqual([true, 1, true]);
    }
  });

  it("B1: a controller without the standard layout is ignored", () => {
    const r = reader();
    const g = new FakeGamepad();
    g.mapping = "";
    r.poll([g.left(1, 0).press(PAD.a)]);
    expect([st(r).connected, st(r).moveX, r.count]).toEqual([false, 0, 0]);
    expect(anyPadConnected([g])).toBe(false);
    g.mapping = "standard";
    expect(anyPadConnected([null, g])).toBe(true);
    expect(anyPadConnected(null)).toBe(false);
  });

  it("another controller taking the same index is a new controller (its family is read again, nothing carried over)", () => {
    const r = reader();
    const a = new FakeGamepad(0).press(PAD.rb);
    r.poll([new FakeGamepad(0)]);
    r.poll([a]);
    const b = new FakeGamepad(0, DUALSENSE_ID);
    r.poll([b]);
    expect([st(r).family, r.take(0, PAD.rb)]).toEqual(["playstation", false]);
  });

  it("stickQuadrant (B5): ▲ ▶ ▼ ◀ = 0 1 2 3 past the fire threshold, −1 under it", () => {
    const r = reader();
    const g = new FakeGamepad();
    const q = (x: number, y: number): number => {
      r.poll([g.right(x, y)]);
      return stickQuadrant(st(r));
    };
    expect([q(0, -1), q(1, 0), q(0, 1), q(-1, 0)]).toEqual([0, 1, 2, 3]);
    expect([q(0.3, -0.9), q(0.9, 0.3), q(-0.3, 0.9), q(-0.9, -0.3)]).toEqual([0, 1, 2, 3]);
    expect([q(0, -0.3), q(0, 0)]).toEqual([-1, -1]);
  });

  it("AC 5: a poll allocates nothing: the state objects are the same ones, and the name is not parsed again", () => {
    const r = reader();
    const g = new FakeGamepad();
    const before = r.states.slice();
    let idReads = 0;
    const id = g.id;
    Object.defineProperty(g, "id", { get: () => (idReads++, id) });
    for (let i = 0; i < 100; i++) r.poll([g.left(Math.sin(i), Math.cos(i)).press(PAD.rb, i % 2)]);
    expect(r.states.every((s, i) => s === before[i])).toBe(true);
    expect(Object.isFrozen(r.states)).toBe(true);
    expect(idReads).toBeLessThanOrEqual(200); // compared (a string equality, no parse); the family regex ran once:
    expect(st(r).family).toBe("xbox");
  });

  it("NR-2: browserGamepads is null without the API or when the browser refuses; else the browser's list", () => {
    expect(browserGamepads(undefined)).toBeNull();
    expect(browserGamepads({})).toBeNull();
    expect(
      browserGamepads({
        getGamepads: () => {
          throw new Error("SecurityError");
        },
      }),
    ).toBeNull();
    const list = [new FakeGamepad()];
    expect(browserGamepads({ getGamepads: () => list })).toBe(list);
  });
});
