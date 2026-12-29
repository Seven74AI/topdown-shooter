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

  it("a stick pushed to the fire threshold also takes over; under it, it does not (review M2)", () => {
    const { router, pad, frame } = setup();
    frame();
    pad.left(0.1, 0);
    frame();
    pad.left(0.3, 0);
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

  it("B5: LT / L2 holding the chips open: the right stick picks a ping way once per push and does not fire, nor after until it is back under 35 %", () => {
    const { router, pad, frame } = setup();
    pad.right(1, 0);
    frame();
    expect(frame().fire).toBe(true);
    pad.press(PAD.lt).right(0, 0);
    let i = frame();
    expect([router.padPing.pressed, router.padPing.held, router.padPing.dir, i.fire]).toEqual([true, true, -1, false]);
    router.pingChipsOpen = true; // the scene: the press opened the chips
    pad.right(0, -1);
    i = frame();
    expect([router.padPing.pressed, router.padPing.dir, i.fire, i.aimX, i.aimY]).toEqual([false, 0, false, 0, 0]); // the last aim is kept: the survivor does not turn
    router.pingChipsOpen = false; // the pick closed them; LT and the stick are still held
    i = frame();
    expect([router.padPing.dir, i.fire]).toEqual([-1, false]); // held the same way: not again, and no shot
    pad.right(1, 0);
    i = frame();
    expect([router.padPing.dir, i.fire]).toEqual([1, false]);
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

  it("review H1: LT pressed with the stick already tilted sends nothing, however long; centre, then push sends once", () => {
    const { router, pad, frame } = setup();
    pad.right(1, 0);
    frame();
    frame();
    pad.press(PAD.lt); // the stick is still pushed right, as in any fight (FR A)
    const dirs: number[] = [];
    for (let f = 0; f < 120; f++) {
      frame();
      if (f === 0) router.pingChipsOpen = true;
      dirs.push(router.padPing.dir);
    }
    expect(dirs.every((d) => d === -1)).toBe(true);
    pad.right(0.9, 0.1); // still tilted, another angle in the same way: nothing
    frame();
    pad.right(0, 1); // another way without passing the centre: nothing either
    frame();
    expect(router.padPing.dir).toBe(-1);
    pad.right(0.2, 0); // back under the fire threshold: armed
    frame();
    expect(router.padPing.dir).toBe(-1);
    pad.right(0, 1);
    frame();
    expect(router.padPing.dir).toBe(2);
    let more = 0;
    for (let f = 0; f < 30; f++) {
      frame();
      if (router.padPing.dir >= 0) more++;
    }
    expect(more).toBe(0);
    // the next hold starts unarmed again
    pad.release(PAD.lt);
    frame();
    pad.press(PAD.lt);
    frame();
    expect(router.padPing.dir).toBe(-1);
  });

  it("review M1: LT held where no chips open (solo, downed, the cooldown, the menu) changes nothing: the stick still aims and fires", () => {
    const { pad, frame } = setup();
    pad.right(1, 0);
    frame();
    pad.press(PAD.lt);
    for (let f = 0; f < 10; f++) {
      const i = frame(); // pingChipsOpen stays false: nothing opened
      expect([i.fire, i.aimX]).toEqual([true, 1]);
    }
    pad.right(0, 1);
    const i = frame();
    expect([i.fire, i.aimY]).toEqual([true, 1]);
    pad.release(PAD.lt);
    expect(frame().fire).toBe(true);
  });

  it("review M2: a stick resting at the dead-zone edge does not take the input back from the mouse; a real push does, once", () => {
    const { router, pad, frame } = setup();
    let takeOvers = 0;
    router.onSourceChange = (s) => {
      if (s === "pad") takeOvers++;
    };
    frame();
    for (let f = 0; f < 600; f++) {
      pad.left(0.15 + (f % 2 === 0 ? 0.004 : -0.004), 0);
      router.pointerDown(1, 10, 10, false, 0, false, W); // the player is on the mouse
      frame();
    }
    expect([takeOvers, router.source]).toEqual([0, "mouse"]);
    for (let f = 0; f < 600; f++) {
      pad.left(0.35 + (f % 2 === 0 ? 0.004 : -0.004), 0);
      frame();
      router.pointerDown(1, 10, 10, false, 0, false, W);
    }
    expect(takeOvers).toBe(1); // one take-over at the first crossing, then the mouse keeps the input
  });

  it("review L2: presses made on a controller before I followed it do nothing once I do; dropPadPresses drops untaken ones", () => {
    const { router } = setup();
    const out = { ...NEUTRAL_INPUT } as MutablePlayerInput;
    const a = new FakeGamepad(0);
    const b = new FakeGamepad(1);
    const frame = () => {
      router.pollPads([a, b]);
      return router.build(out, false, 0, 0, 5, 0);
    };
    frame();
    a.press(PAD.a);
    frame(); // I follow controller 0
    b.press(PAD.lt).press(PAD.start);
    frame(); // controller 1 pressed LT and Start: I follow it now, those presses are this poll's: kept
    expect([router.padIndex, router.padPing.pressed, router.takeMenu()]).toEqual([1, true, true]);
    a.release(PAD.a);
    frame();
    b.release(PAD.lt).release(PAD.start);
    frame();
    // an untaken press on controller 0 (X is taken by nobody in a fight) …
    a.press(PAD.x);
    frame();
    expect(router.padIndex).toBe(0);
    a.release(PAD.x);
    frame();
    b.press(PAD.y);
    frame();
    a.press(PAD.b); // … is gone when I come back to controller 0 later: only this poll's B is left
    frame();
    expect([router.pads.take(0, PAD.x), router.pads.take(0, PAD.b)]).toEqual([false, true]);
    a.press(PAD.y);
    frame();
    router.dropPadPresses();
    expect([router.pads.take(0, PAD.y), router.pads.take(1, PAD.y)]).toEqual([false, false]);
  });

  it("review L6: with the page not focused the controller reads as untouched and takes nothing over; it stays connected (no padLost)", () => {
    const { router, pad, build } = setup();
    router.pollPads([pad]);
    pad.press(PAD.a).left(1, 0).right(1, 0);
    router.pollPads([pad]);
    expect(build().fire).toBe(true);
    router.pollPads([pad], false);
    const i = build();
    expect([i.moveX, i.fire, router.padLost, router.source]).toEqual([0, false, false, "pad"]);
    router.pointerDown(1, 10, 10, false, 0, false, W);
    router.pollPads([pad], false);
    expect(router.source).toBe("mouse"); // an unfocused controller never takes over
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
