import { afterEach, describe, expect, it } from "vitest";
import { NEUTRAL_INPUT, lobAimLength } from "@topdown/shared";
import { DUALSENSE_ID, FakeGamepad, PAD } from "./fakeGamepad";
import { InputRouter, type MutablePlayerInput } from "./InputRouter";
import { selectSource } from "./selectSource";
import { TouchSticks } from "./TouchSticks";
import { resetSettingsCache, saveSettings } from "../settings/settings";

/** Story 17.1 (AC 1, 2): the controller as an input source of the router. */
const CFG = { moveDeadZone: 0.15, aimDeadZone: 0.15, fireThreshold: 0.35, triggerHold: 0.5 };
const W = 800;

function setup() {
  const router = new InputRouter(new TouchSticks(60, 0.1, 0.3), CFG);
  const out = { ...NEUTRAL_INPUT } as MutablePlayerInput;
  const build = (hudSwap = false, lob: { minLobM: number; lobRangeM: number } | null = null, throwLob: { minLobM: number; lobRangeM: number } | null = null): MutablePlayerInput => router.build(out, hudSwap, 0, 0, 5, 0, lob as never, 0, false, throwLob as never);
  const pad = new FakeGamepad();
  const frame = (...a: Parameters<typeof build>): MutablePlayerInput => {
    router.pollPads([pad]);
    return build(...a);
  };
  return { router, pad, frame, build };
}

describe("selectSource with a controller (B4)", () => {
  it("a controller event picks the controller from anywhere; touch, keys and the mouse take it back as before", () => {
    expect(selectSource("touch", "pad")).toBe("pad");
    expect(selectSource("mouse", "pad")).toBe("pad");
    expect(selectSource("pad", "touchDown")).toBe("touch");
    expect(selectSource("pad", "key")).toBe("mouse");
    expect(selectSource("pad", "mouseButton")).toBe("mouse");
    expect(selectSource("pad", "mouseMove", 4)).toBe("pad");
    expect(selectSource("pad", "mouseMove", 4.5)).toBe("mouse");
  });
});

describe("InputRouter with a controller", () => {
  afterEach(() => resetSettingsCache());

  it("a plugged-in controller that nobody touches changes nothing: touch stays the source", () => {
    const { router, frame } = setup();
    frame();
    expect([router.source, router.padIndex, router.padFamily]).toEqual(["touch", -1, ""]);
  });

  it("AC 1: a button press makes it my input; the sticks walk, aim and fire by the touch rule (FR A)", () => {
    const { router, pad, frame } = setup();
    const seen: string[] = [];
    router.onSourceChange = (s) => seen.push(s);
    frame();
    pad.press(PAD.a);
    frame();
    expect([router.source, router.isPad, router.padIndex, router.padFamily]).toEqual(["pad", true, 0, "xbox"]);
    expect(seen).toEqual(["pad"]);
    pad.release(PAD.a).left(0, -1).right(0.2, 0);
    let i = frame();
    expect([i.moveX, i.moveY, i.aimX, i.aimY, i.fire]).toEqual([0, -1, 1, 0, false]); // aims without firing under 35 %
    pad.right(0, 0.5);
    i = frame();
    expect([i.aimX, i.aimY, i.fire, i.isMouse]).toEqual([0, 1, true, false]); // fires; asks for aim assist like touch
    pad.right(0, 0);
    i = frame();
    expect([i.aimX, i.aimY, i.fire]).toEqual([0, 0, false]); // stick at rest: no aim (the sim faces the walk)
  });

  it("a stick leaving its dead zone also takes over; under it, it does not", () => {
    const { router, pad, frame } = setup();
    frame();
    pad.left(0.1, 0);
    frame();
    expect(router.source).toBe("touch");
    pad.left(0.5, 0);
    expect(frame().moveX).toBeGreaterThan(0);
    expect(router.source).toBe("pad");
  });

  it("aim assist off rides the same no-assist bit as touch; Always full speed runs at 1 from any tilt past the dead zone", () => {
    const { pad, frame } = setup();
    pad.left(0.3, 0).right(1, 0);
    frame();
    expect(frame().moveX).toBeCloseTo((0.3 - 0.15) / 0.85, 6);
    saveSettings({ aimAssist: false, alwaysFullSpeed: true });
    const i = frame();
    expect([i.isMouse, i.moveX, i.moveY]).toEqual([true, 1, 0]);
  });

  it("AC 2: the keyboard and the mouse take over again when used, and the controller again when used", () => {
    const { router, pad, frame } = setup();
    pad.left(1, 0);
    frame();
    expect(router.source).toBe("pad");
    router.keyDown("KeyW");
    let i = frame(); // the stick is still pushed, but that is not a new use
    expect([router.source, router.padFamily, i.moveX, i.moveY, i.isMouse]).toEqual(["mouse", "", 0, -1, true]);
    router.keyUp("KeyW");
    pad.press(PAD.rb);
    i = frame();
    expect([router.source, i.moveX, i.swap]).toEqual(["pad", 1, true]);
    // the mouse must really move (> 4 px from where it was when the controller took over)
    router.pointerMove(1, 100, 100, false, false);
    router.pointerMove(1, 103, 100, false, false);
    expect(router.source).toBe("pad");
    router.pointerMove(1, 110, 100, false, false);
    expect(router.source).toBe("mouse");
    pad.release(PAD.rb).press(PAD.rb);
    frame();
    router.pointerDown(1, 110, 100, false, 0, false, W);
    expect(router.source).toBe("mouse");
    expect(frame().fire).toBe(true); // the mouse fires, the pad does not
    router.pointerUp(1, false, false);
    pad.release(PAD.rb).press(PAD.rb);
    frame();
    router.pointerDown(7, 600, 300, true, 0, false, W); // a touch
    expect(router.source).toBe("touch");
  });

  it("a held mouse button does not keep firing once the controller took over; touch sticks let go", () => {
    const { router, pad, frame } = setup();
    router.pointerDown(3, 100, 300, true, 0, false, W);
    expect(router.sticks.move).not.toBeNull();
    router.pointerDown(1, 400, 300, false, 0, false, W);
    expect(frame().fire).toBe(true);
    pad.press(PAD.a);
    const i = frame();
    expect([router.source, i.fire, router.kbm.leftButton]).toEqual(["pad", false, false]);
    expect(router.sticks.move).toBeNull();
  });

  it("swap (RB / R1) and consumable (LB / L1) are one sample per press, however long they are held", () => {
    const { pad, frame } = setup();
    frame();
    pad.press(PAD.rb).press(PAD.lb);
    const first = frame();
    expect([first.swap, first.consumable]).toEqual([true, true]);
    for (let n = 0; n < 5; n++) {
      const i = frame();
      expect([i.swap, i.consumable]).toEqual([false, false]);
    }
    pad.release(PAD.rb).release(PAD.lb);
    frame();
    pad.press(PAD.lb);
    const again = frame();
    expect([again.swap, again.consumable]).toEqual([false, true]);
  });

  it("RT / R2 is free and the face buttons do nothing in a fight (17.2 uses them)", () => {
    const { pad, frame } = setup();
    frame();
    for (const b of [PAD.rt, PAD.a, PAD.b, PAD.x, PAD.y, PAD.up, PAD.down, PAD.left, PAD.right]) pad.press(b);
    const i = frame();
    expect([i.fire, i.swap, i.consumable, i.moveX, i.moveY]).toEqual([false, false, false, 0, 0]);
  });

  it("Start is the menu key, once per press; Esc still is", () => {
    const { router, pad, frame } = setup();
    frame();
    expect(router.takeMenu()).toBe(false);
    pad.press(PAD.start);
    frame();
    expect([router.takeMenu(), router.takeMenu()]).toEqual([true, false]);
    frame();
    expect(router.takeMenu()).toBe(false);
    router.keyDown("Escape");
    expect(router.takeMenu()).toBe(true);
  });

  it("a launcher's lob grows from the fire threshold to the rim (B3); a throw from LB carries its range", () => {
    const { pad, frame } = setup();
    const lob = { minLobM: 4, lobRangeM: 14 };
    pad.right(0.35, 0);
    frame(false, lob);
    let i = frame(false, lob);
    expect(Math.hypot(i.aimX, i.aimY)).toBeCloseTo(lobAimLength(lob as never, 4), 6);
    pad.right(1, 0);
    i = frame(false, lob);
    expect(Math.hypot(i.aimX, i.aimY)).toBeCloseTo(lobAimLength(lob as never, 14), 6);
    pad.right(0.675, 0);
    i = frame(false, lob);
    expect(Math.hypot(i.aimX, i.aimY)).toBeCloseTo(lobAimLength(lob as never, 9), 6);
    pad.press(PAD.lb);
    i = frame(false, null, lob);
    expect([i.consumable, i.fire]).toEqual([true, false]); // the throw's input fires nothing (5.12 review L5)
    expect(Math.hypot(i.aimX, i.aimY)).toBeCloseTo(lobAimLength(lob as never, 9), 6);
  });

  it("B5: LT / L2 held: the right stick picks a ping way once per push and does not fire, nor after until it is back under 35 %", () => {
    const { router, pad, frame } = setup();
    pad.right(1, 0);
    frame();
    expect(frame().fire).toBe(true);
    pad.press(PAD.lt).right(0, 0);
    let i = frame();
    expect([router.padPing.pressed, router.padPing.held, router.padPing.dir, i.fire]).toEqual([true, true, -1, false]);
    expect([i.aimX, i.aimY]).toEqual([1, 0]); // the last aim is kept: the survivor does not turn
    pad.right(0, -1);
    i = frame();
    expect([router.padPing.pressed, router.padPing.dir, i.fire, i.aimX]).toEqual([false, 0, false, 1]);
    frame();
    expect(router.padPing.dir).toBe(-1); // held the same way: not again
    pad.right(1, 0);
    frame();
    expect(router.padPing.dir).toBe(1);
    pad.release(PAD.lt);
    i = frame(); // let go with the stick still pushed: no shot
    expect([router.padPing.held, router.padPing.released, i.fire]).toEqual([false, true, false]);
    expect(frame().fire).toBe(false);
    pad.right(0.1, 0);
    frame();
    expect(router.padPing.released).toBe(false);
    pad.right(1, 0);
    expect(frame().fire).toBe(true);
  });

  it("AC 3: a disconnect stops every input and reports padLost; back, it plays again with no press carried over", () => {
    const { router, pad, frame } = setup();
    pad.left(1, 0).right(1, 0);
    frame();
    pad.press(PAD.rb);
    router.pollPads([pad]); // RB pressed, not built yet
    pad.connected = false;
    const i = frame();
    expect([router.source, router.padLost, i.moveX, i.moveY, i.fire, i.swap, i.consumable]).toEqual(["pad", true, 0, 0, false, false, false]);
    expect(router.padFamily).toBe("xbox"); // the prompts do not flip while it is gone
    pad.connected = true;
    pad.release(PAD.rb);
    const j = frame();
    expect([router.padLost, j.moveX, j.fire, j.swap]).toEqual([false, 1, true, false]);
  });

  it("padLost is only about the controller that is my input: with the mouse in hand an unplug is nothing", () => {
    const { router, pad, frame } = setup();
    pad.press(PAD.a);
    frame();
    router.keyDown("KeyD");
    pad.connected = false;
    frame();
    expect([router.source, router.padLost]).toEqual(["mouse", false]);
  });

  it("several controllers: the one used last is followed, with its own family and its own buttons", () => {
    const router = new InputRouter(new TouchSticks(60, 0.1, 0.3), CFG);
    const out = { ...NEUTRAL_INPUT } as MutablePlayerInput;
    const a = new FakeGamepad(0);
    const b = new FakeGamepad(1, DUALSENSE_ID);
    const frame = (): MutablePlayerInput => {
      router.pollPads([a, b]);
      return router.build(out, false, 0, 0, 0, 0);
    };
    frame();
    a.left(1, 0);
    expect([frame().moveX, router.padIndex, router.padFamily]).toEqual([1, 0, "xbox"]);
    b.left(0, 1).press(PAD.rb);
    const i = frame();
    expect([i.moveX, i.moveY, i.swap, router.padIndex, router.padFamily]).toEqual([0, 1, true, 1, "playstation"]);
    a.press(PAD.rb); // the first one again
    const j = frame();
    expect([j.moveX, j.swap, router.padIndex]).toEqual([1, true, 0]);
  });

  it("no controller API (null list): nothing happens", () => {
    const router = new InputRouter(new TouchSticks(60, 0.1, 0.3), CFG);
    router.pollPads(null);
    router.pollPads(undefined);
    expect([router.source, router.padLost, router.pad]).toEqual(["touch", false, null]);
  });
});
