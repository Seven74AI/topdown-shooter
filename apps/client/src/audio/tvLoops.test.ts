import { afterEach, describe, expect, it, vi } from "vitest";
import { EAR_FOLLOW_S, TV_EAR_FOLLOW_S, setTvSound } from "./ears";
import { setListener } from "./recordedSfx";

/**
 * Story 16.6 (AC 2, review L7): the running sounds themselves (a placed loop, the car alarm) follow at the TV's pace on a TV and
 * at the old one on a phone: the time constant is read off their own Web Audio calls. And (review M2) what lets a silent page go.
 */
const taus: number[] = [];
const param = (): object => {
  const p: Record<string, unknown> = { value: 0, setTargetAtTime: (_v: number, _t: number, tau: number) => (taus.push(tau), p) };
  for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "cancelScheduledValues"]) p[m] = () => p;
  return p;
};
const node = (): object => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), playbackRate: param(), threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: (t: unknown) => t, disconnect() {}, start() {}, stop() {} });
const ctx = {
  state: "running", sampleRate: 8000, currentTime: 1, destination: {},
  createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node, createStereoPanner: node, createDynamicsCompressor: node,
  createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n), duration: n / 8000 }),
  addEventListener() {}, resume: vi.fn(() => Promise.resolve()), suspend: () => Promise.resolve(),
};
const heard = new Map<string, () => void>();
vi.stubGlobal("document", { hidden: false, addEventListener: (e: string, f: () => void) => void heard.set(e, f), removeEventListener() {} });
vi.stubGlobal("window", { AudioContext: function () { return ctx; }, addEventListener() {} });
const sfx = await import("./placeholderSfx");
const { placedOutput } = await import("./recordedSfx");
sfx.unlockAudio();

afterEach(() => {
  setTvSound(false);
  taus.length = 0;
});

describe("Story 16.6: running sounds glide on a TV", () => {
  for (const [where, on, tau] of [["a phone", false, EAR_FOLLOW_S], ["a TV", true, TV_EAR_FOLLOW_S]] as const) {
    it(`${where}: a placed loop and the car alarm, volume and pan, with ${tau} s`, () => {
      setTvSound(on);
      setListener(20, 16);
      const loop = placedOutput(ctx as unknown as BaseAudioContext, {} as AudioNode, 21, 16);
      taus.length = 0;
      loop.move(32, 20);
      expect(taus).toEqual([tau, tau]);
      expect(sfx.startCarAlarmLoop(25, 16)).toBe(true);
      taus.length = 0;
      sfx.setCarAlarmAt(35, 16);
      expect(taus).toEqual([tau, tau]);
      sfx.stopCarAlarmLoop();
    });
  }
});

describe("Story 16.6: a TV's page is let go by a mouse, a finger or a key", () => {
  it("each asks the held context to run; once it runs, nothing more", () => {
    ctx.state = "suspended";
    sfx.startSoundUntouched(() => {});
    for (const e of ["pointerdown", "pointerup", "touchend", "keydown"]) {
      ctx.resume.mockClear();
      heard.get(e)?.();
      expect(ctx.resume, e).toHaveBeenCalledTimes(1);
    }
    ctx.state = "running";
    ctx.resume.mockClear();
    for (const e of ["pointerdown", "pointerup", "touchend", "keydown"]) heard.get(e)?.();
    expect(ctx.resume).not.toHaveBeenCalled();
  });
});
