import { describe, expect, it } from "vitest";

/**
 * Story 9.10c: a teammate's loop in Web Audio (`startTeammateLoop`): recordings only, positional from my listener (full
 * within 2 m, silent at 24 m, panned), on the SFX bus, following them without an automation event per tiny step.
 */

type Node = { id: number; kind: string; to: unknown[]; [k: string]: unknown };
function param(log: string[], name: string): Record<string, unknown> {
  const p: Record<string, unknown> = { value: 0 };
  for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "cancelScheduledValues"]) p[m] = () => p;
  p.setTargetAtTime = (v: number) => (log.push(`${name}=${Math.round(v * 1000) / 1000}`), p);
  return p;
}
function fakeContext() {
  const nodes: Node[] = [];
  const follow: string[] = [];
  const destination: Node = { id: -1, kind: "destination", to: [] };
  const make = (kind: string) => (): Node => {
    const n: Node = {
      id: nodes.length, kind, to: [], type: "", buffer: null, loop: false, startAt: -1, stopAt: -1,
      gain: param(follow, "gain"), frequency: param(follow, "f"), detune: param(follow, "d"), Q: param(follow, "q"), pan: param(follow, "pan"), playbackRate: param(follow, "r"), delayTime: param(follow, "dt"),
      connect(t: unknown) { (this.to as unknown[]).push(t); return t; },
      disconnect() { (this.to as unknown[]).length = 0; },
      start(at = 0) { this.startAt = at; },
      stop(at = 0) { this.stopAt = at; },
    };
    nodes.push(n);
    return n;
  };
  const ctx = {
    state: "suspended" as string, sampleRate: 8000, currentTime: 1, destination,
    createGain: make("gain"), createOscillator: make("osc"), createBufferSource: make("source"), createBiquadFilter: make("filter"),
    createStereoPanner: make("panner"), createDelay: make("delay"),
    createBuffer: (_c: number, len: number) => { const d = new Float32Array(len); return { getChannelData: () => d, length: len, sampleRate: 8000 }; },
    resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
  };
  return { ctx, nodes, follow, destination };
}

describe("Story 9.10c: startTeammateLoop", () => {
  it("nothing while audio is locked or the clip isn't loaded; then the recording, positional and panned, on the SFX bus", async () => {
    const f = fakeContext();
    (globalThis as { document?: unknown }).document = { hidden: false, addEventListener() {}, removeEventListener() {} };
    (globalThis as { window?: unknown }).window = { AudioContext: function () { return f.ctx; }, addEventListener() {} };
    const sfx = await import("./placeholderSfx");
    const { getBuses } = await import("./buses");
    const { loadClips, resetClipsForTests } = await import("./clipLoader");
    const { LOOPS, POS_PAN_M, positionalGain, setListener, clearListener } = await import("./recordedSfx");
    sfx.unlockAudio();
    const bus = getBuses()?.sfx;
    expect(bus).toBeTruthy();
    const before = f.nodes.length;
    expect(sfx.startTeammateLoop("chainsaw", 5, 0)).toBe(null); // suspended
    f.ctx.state = "running";
    resetClipsForTests();
    expect(sfx.startTeammateLoop("chainsaw", 5, 0)).toBe(null); // clip not loaded: no procedural stand-in for a teammate
    expect(f.nodes.length, "no node made while it can't play (retried every frame)").toBe(before);

    const fakeBuf = { duration: 2, length: 16000, sampleRate: 8000, getChannelData: () => new Float32Array([0, 0.5, 0.2, 0]) };
    await loadClips(f.ctx as unknown as BaseAudioContext, Object.values(LOOPS).map((l) => l.clip), {
      fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }),
      decode: async () => fakeBuf as unknown as AudioBuffer,
    });
    setListener(0, 0);
    for (const loop of ["chainsaw", "flamethrower", "gas_torch"] as const) {
      const since = f.nodes.length;
      const h = sfx.startTeammateLoop(loop, 13, 0); // 13 m: between 2 m (full) and 24 m (silent)
      expect(h, loop).not.toBe(null);
      const made = f.nodes.slice(since);
      const src = made.filter((n) => n.kind === "source");
      expect(src, loop).toHaveLength(1);
      expect(src[0]?.loop).toBe(true);
      const panner = made.find((n) => n.kind === "panner") as Node;
      const dist = made.find((n) => n.kind === "gain" && n.to.includes(panner)) as Node;
      expect(panner.to).toEqual([bus]); // the SFX bus, once
      expect((dist.gain as { value: number }).value).toBeCloseTo(positionalGain(13, 0), 5);
      expect(positionalGain(13, 0)).toBeGreaterThan(0.1);
      expect((panner.pan as { value: number }).value).toBeCloseTo(Math.min(0.85, 13 / POS_PAN_M), 5);
      // following: tiny steps make no automation event; a real move re-aims volume and pan; 24 m+ is silent
      f.follow.length = 0;
      h?.move(13.001, 0);
      expect(f.follow).toEqual([]);
      h?.move(2, 0);
      expect(f.follow).toEqual(["gain=1", `pan=${Math.round((2 / POS_PAN_M) * 1000) / 1000}`]);
      f.follow.length = 0;
      h?.move(-30, 0);
      expect(f.follow).toEqual(["gain=0", "pan=-0.85"]);
      // stop: the source ends after a short fade
      f.ctx.currentTime += 1;
      h?.stop();
      expect(src[0]?.stopAt as number).toBeGreaterThan(f.ctx.currentTime);
      expect(src[0]?.stopAt as number).toBeLessThan(f.ctx.currentTime + 0.2);
      // review N2: once the source has ended, its gain, the distance gain and the panner are disconnected
      expect(panner.to).toEqual([bus]);
      (src[0]?.onended as () => void)();
      expect(panner.to).toEqual([]);
      expect(dist.to).toEqual([]);
      expect(made.filter((n) => n.kind === "gain" && n !== dist).every((n) => n.to.length === 0)).toBe(true);
    }
    clearListener();
  });
});
