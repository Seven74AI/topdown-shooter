import { describe, expect, it } from "vitest";
import { BUS_BASE, BUS_RAMP_S, LIMITER, LIMITER_MAKEUP, applyBusVolumes, busGain, createBuses, getBuses, limitMaster } from "./buses";
import { resetSettingsCache, saveSettings } from "../settings/settings";

/** Story 9.8 (AC 2): each bus follows its Story 10.1 volume at start and within 100 ms of a change. */

function fakeContext() {
  const made: { gain: { value: number; targets: [number, number, number][] }; to: unknown[] }[] = [];
  const ctx = {
    currentTime: 2,
    destination: { kind: "destination" },
    createGain() {
      const n = {
        gain: {
          value: 0,
          targets: [] as [number, number, number][],
          cancelScheduledValues() {},
          setTargetAtTime(v: number, at: number, tau: number) {
            this.targets.push([v, at, tau]);
          },
        },
        to: [] as unknown[],
        connect(t: unknown) {
          this.to.push(t);
          return t;
        },
      };
      made.push(n);
      return n;
    },
  };
  return { ctx: ctx as unknown as BaseAudioContext, made };
}

describe("audio buses", () => {
  it("today's levels at 100 % (SFX 0.25, ambience 0.16, music 0.25), × volume / 100, clamped", () => {
    expect(BUS_BASE).toEqual({ music: 0.25, sfx: 0.25, ambience: 0.16 });
    expect(busGain("sfx", 40)).toBeCloseTo(0.1);
    expect(busGain("ambience", 150)).toBeCloseTo(0.16);
    expect(busGain("music", -3)).toBe(0);
  });

  it("starts at the saved volumes, follows a slider change at once (ramp done within 100 ms), one listener per context", () => {
    resetSettingsCache();
    saveSettings({ sfxVolume: 50, ambienceVolume: 20, musicVolume: 80 });
    const f = fakeContext();
    const b = createBuses(f.ctx);
    expect(getBuses()).toBe(b);
    expect(createBuses(f.ctx)).toBe(b); // once per context
    expect((b.master as unknown as { to: unknown[] }).to).toEqual([f.ctx.destination]);
    for (const bus of [b.music, b.sfx, b.ambience]) expect((bus as unknown as { to: unknown[] }).to).toEqual([b.master]);
    expect(b.sfx.gain.value).toBeCloseTo(0.125);
    expect(b.ambience.gain.value).toBeCloseTo(0.032);
    expect(b.music.gain.value).toBeCloseTo(0.2);
    saveSettings({ musicVolume: 0 });
    const t = (b.music.gain as unknown as { targets: [number, number, number][] }).targets;
    expect(t.at(-1)).toEqual([0, 2, BUS_RAMP_S]);
    expect(4.6 * BUS_RAMP_S).toBeLessThan(0.1); // 99 % of the way in under 100 ms
    expect((b.sfx.gain as unknown as { targets: unknown[] }).targets.at(-1)).toEqual([busGain("sfx", 50), 2, BUS_RAMP_S]);
    applyBusVolumes(f.ctx, b, { sfxVolume: 100, ambienceVolume: 100, musicVolume: 100 });
    expect((b.ambience.gain as unknown as { targets: unknown[] }).targets.at(-1)).toEqual([0.16, 2, BUS_RAMP_S]);
    resetSettingsCache();
  });
});

describe("Story 16.6: the TV's limiter", () => {
  it("sits between the master and the speakers, once, and only where it is asked for", () => {
    const f = fakeContext();
    const node = (): Record<string, unknown> & { to: unknown[] } => ({ to: [], connect(t: unknown) { this.to.push(t); return t; }, disconnect() { this.to.length = 0; }, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, gain: {} });
    const comps: unknown[] = [];
    const c = { ...f.ctx, createGain: node, createDynamicsCompressor: () => { const n = node(); comps.push(n); return n; } } as unknown as BaseAudioContext;
    const b = createBuses(c);
    const to = (n: unknown): unknown[] => (n as { to: unknown[] }).to;
    expect(to(b.master)).toEqual([c.destination]); // a phone
    expect(b.limiter).toBeNull();
    limitMaster(c, b);
    limitMaster(c, b);
    expect(comps).toHaveLength(1);
    expect(to(b.master)).toEqual([b.limiter]);
    expect(to(b.limiter)).toEqual([b.out]);
    expect(to(b.out)).toEqual([c.destination]);
    // what the node adds by itself is taken off again: a full-scale sample leaves at threshold × (1 − 1 / ratio) dB
    expect(20 * Math.log10(LIMITER_MAKEUP)).toBeCloseTo(0.6 * LIMITER.thresholdDb * (1 - 1 / LIMITER.ratio), 9);
  });
});
