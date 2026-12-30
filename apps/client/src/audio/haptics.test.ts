import { afterEach, describe, expect, it } from "vitest";
import { rumble, setRumblePad, vibrate } from "./haptics";
import { FakeGamepad } from "../input/fakeGamepad";
import { resetSettingsCache, saveSettings } from "../settings/settings";

describe("Story 5.23: haptics (AC 5, D9)", () => {
  afterEach(() => resetSettingsCache());
  it("vibrates the pattern when the setting is on and the browser can", () => {
    const calls: unknown[] = [];
    const nav = { vibrate: (p: number | readonly number[]) => (calls.push(p), true) };
    expect(vibrate(12, nav)).toBe(true);
    expect(vibrate([30, 40, 30], nav)).toBe(true);
    expect(calls).toEqual([12, [30, 40, 30]]);
  });
  it("nothing with the setting off, without vibrate (iOS, desktop) or when the call throws", () => {
    const calls: unknown[] = [];
    const nav = { vibrate: (p: number | readonly number[]) => (calls.push(p), true) };
    saveSettings({ haptics: false });
    expect(vibrate(12, nav)).toBe(false);
    saveSettings({ haptics: true });
    expect(vibrate(12, {})).toBe(false);
    expect(vibrate(12, undefined)).toBe(false);
    expect(
      vibrate(12, {
        vibrate: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe(false);
    expect(calls).toEqual([]);
  });
});


describe("Story 17.1: rumble (AC 4, B8)", () => {
  afterEach(() => {
    resetSettingsCache();
    setRumblePad(null);
  });
  it("rumbles the controller that is my input for the given time, at the balance file's strength", () => {
    const pad = new FakeGamepad();
    setRumblePad(() => pad, 0.6, 0.4);
    expect(rumble(80)).toBe(true);
    expect(pad.effects).toEqual([{ type: "dual-rumble", duration: 80, strongMagnitude: 0.6, weakMagnitude: 0.4 }]);
  });
  it("Story 17.7 (B4): with a controller as my input the buzz goes to the controller, not the phone too", () => {
    const pad = new FakeGamepad();
    const phone: (number | readonly number[])[] = [];
    const nav = { vibrate: (p: number | readonly number[]) => (phone.push(p), true) };
    setRumblePad(() => pad, 0.6, 0.4);
    expect(vibrate([30, 40, 30], nav)).toBe(false); // the phone was not asked
    expect(phone).toEqual([]);
    expect(pad.effects.map((e) => e.duration)).toEqual([100]);
    // a controller the browser cannot buzz (no motor support): the phone buzzes, as with touch
    pad.vibrationActuator = null;
    expect(vibrate(12, nav)).toBe(true);
    expect(phone).toEqual([12]);
    // the controller is not my input (touch took over): the phone
    setRumblePad(() => null, 0.6, 0.4);
    expect(vibrate(20, nav)).toBe(true);
    expect(phone).toEqual([12, 20]);
  });
  it("follows the Vibration setting", () => {
    const pad = new FakeGamepad();
    setRumblePad(() => pad, 0.6, 0.4);
    saveSettings({ haptics: false });
    expect(rumble(80)).toBe(false);
    expect(vibrate(12, {})).toBe(false);
    expect(pad.effects).toEqual([]);
  });
  it("no-op fallback (NR-2): no controller, no motor, an old Firefox pulse, a call that throws or a promise that rejects", async () => {
    expect(rumble(80)).toBe(false); // no source
    setRumblePad(() => null, 1, 1);
    expect(rumble(80)).toBe(false);
    const bare = new FakeGamepad();
    bare.vibrationActuator = null;
    expect(rumble(80, bare)).toBe(false);
    const pulses: number[][] = [];
    expect(rumble(80, { hapticActuators: [{ pulse: (v, ms) => (pulses.push([v, ms]), Promise.resolve(true)) }] })).toBe(true);
    expect(pulses).toEqual([[1, 80]]);
    expect(
      rumble(80, {
        vibrationActuator: {
          playEffect: () => {
            throw new Error("NotSupportedError");
          },
        },
      }),
    ).toBe(false);
    expect(rumble(80, { vibrationActuator: { playEffect: () => Promise.reject(new Error("unplugged")) } })).toBe(true);
    await new Promise((r) => setTimeout(r, 0)); // the rejection is swallowed (no unhandled rejection fails the run)
    expect(rumble(0, new FakeGamepad())).toBe(false);
  });
  it("today's buzzes also rumble for their whole length while a controller is my input, and never without one", () => {
    const pad = new FakeGamepad();
    const calls: unknown[] = [];
    const nav = { vibrate: (p: number | readonly number[]) => (calls.push(p), true) };
    vibrate([30, 40, 30], nav);
    expect(pad.effects).toEqual([]);
    setRumblePad(() => pad, 0.6, 0.4);
    vibrate([30, 40, 30], nav);
    vibrate(12, {}); // a desktop: no navigator.vibrate, the controller still rumbles
    expect(pad.effects.map((e) => e.duration)).toEqual([100, 12]);
    expect(calls).toEqual([[30, 40, 30]]); // Story 17.7 (B4): the second buzz went to the controller only
  });
});
