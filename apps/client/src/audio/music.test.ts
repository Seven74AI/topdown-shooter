import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ ctx: null as unknown, bus: { kind: "musicBus", to: [] } as unknown, clips: new Map<string, unknown>(), settled: true, loads: 0 }));
vi.mock("./placeholderSfx", () => ({ audioContextIfRunning: () => env.ctx }));
vi.mock("./buses", () => ({ getBuses: () => (env.bus ? { music: env.bus } : null) }));
vi.mock("./clipLoader", () => ({
  getClip: (id: string) => (env.clips.has(id) ? { buffer: env.clips.get(id), loopStart: 0, loopEnd: 1 } : null),
  clipsSettled: () => env.settled,
  loadClips: () => { env.loads++; return Promise.resolve(); },
}));
import { LAYER_EASE_S, MUSIC_CLIP_IDS, MusicEngine, holdFadeIn, layerLevel, musicReady, stopMusic, trackFor, updateMusic } from "./music";

/** Story 9.9: the adaptive music (MU1): tracks by phase, wave layers by zombies alive, bar-line changes, silent fallback. */
type Node = { kind: string; to: unknown[]; buffer: { id?: string } | null; startAt: number; loop: boolean; targets: number[]; [k: string]: unknown };
function param(targets: number[]) {
  const p: Record<string, unknown> = { value: 0 };
  for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "cancelScheduledValues"]) p[m] = () => p;
  p.setTargetAtTime = (v: number) => { targets.push(v); return p; };
  return p;
}
function fakeContext() {
  const nodes: Node[] = [];
  const make = (kind: string) => (): Node => {
    const targets: number[] = [];
    const n: Node = {
      kind, to: [], buffer: null, startAt: -1, loop: false, targets, gain: param(targets), frequency: param([]), Q: param([]), detune: param([]), playbackRate: param([]), type: "", curve: null,
      connect(t: unknown) { (this.to as unknown[]).push(t); return t; },
      disconnect() {}, start(at = 0) { this.startAt = at; }, stop() {},
    };
    nodes.push(n);
    return n;
  };
  const ctx = {
    currentTime: 1, sampleRate: 8000, destination: { kind: "destination" },
    createGain: make("gain"), createOscillator: make("osc"), createBufferSource: make("source"), createBiquadFilter: make("filter"),
    createConvolver: make("convolver"), createWaveShaper: make("shaper"),
    createBuffer: (ch: number, len: number) => { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { getChannelData: (i: number) => d[i] }; },
  };
  return { ctx: ctx as unknown as BaseAudioContext & { currentTime: number }, nodes };
}
const buf = (id: string) => ({ id }) as unknown as AudioBuffer;
const allClips = () => { env.clips.clear(); for (const id of MUSIC_CLIP_IDS) env.clips.set(id, buf(id)); };
const sources = (nodes: Node[], since = 0) => nodes.slice(since).filter((n) => n.kind === "source" && n.buffer?.id);

beforeEach(() => { stopMusic(); allClips(); env.settled = true; env.loads = 0; env.ctx = null; });

describe("Story 9.9: adaptive music (MU1 Rust & Rain)", () => {
  it("the track follows the run: build; wave (the boss while the Behemoth walks); the vote / extraction; none in the lobby and Results", () => {
    expect(trackFor("build", false)).toBe("build");
    expect(trackFor("wave", false)).toBe("wave");
    expect(trackFor("wave", true)).toBe("boss");
    expect(trackFor("vote", false)).toBe("extraction");
    expect(trackFor("extract", true)).toBe("extraction");
    expect(trackFor("results", false)).toBe("none");
    expect(trackFor("lobby", false)).toBe("none");
  });

  it("wave layers: L1 always; L2 10 → 40; L3 50 → 100; L4 100 → 150", () => {
    expect([0, 40, 100, 150].map((n) => [0, 1, 2, 3].map((i) => +layerLevel(i, n).toFixed(2)))).toEqual([
      [1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 1, 0], [1, 1, 1, 1],
    ]);
    expect(layerLevel(2, 75)).toBeCloseTo(0.5);
  });

  it("changes wait for the next bar line: build → wave crossfades 2 bars; the boss slams in with its entrance hit; none fades out", () => {
    const f = fakeContext();
    const e = new MusicEngine(f.ctx, f.ctx.destination as unknown as AudioNode, (id) => buf(id));
    e.go("build");
    e.pump();
    expect(e.current).toBe("build");
    const drone = sources(f.nodes).find((n) => n.buffer?.id === "m_drone_rust") as Node;
    expect(drone.loop).toBe(true); // the drone bed
    e.go("wave");
    e.pump(); // nothing due yet: still the build
    expect(e.current).toBe("build");
    f.ctx.currentTime += e.barS;
    e.pump();
    expect(e.current).toBe("wave");
    expect(e.liveTracks).toEqual(["build", "wave"]); // crossfading
    f.ctx.currentTime += e.barS * 2.2;
    e.pump();
    expect(e.liveTracks).toEqual(["wave"]);
    const since = f.nodes.length;
    e.go("boss");
    f.ctx.currentTime += e.barS;
    e.pump();
    expect(sources(f.nodes, since).some((n) => n.buffer?.id === "m_hit_dark")).toBe(true);
    e.go("none");
    f.ctx.currentTime += e.barS;
    e.pump(); // applied on this bar line: fading out over 1.5 bars
    f.ctx.currentTime += e.barS * 2;
    e.pump();
    expect(e.liveTracks).toEqual([]);
    expect(e.current).toBe("none");
  });

  it("the wave layers ease to their level (no jump, no pumping): a 1-zombie wiggle schedules nothing; 0 → 150 moves L2–L4", () => {
    const f = fakeContext();
    const e = new MusicEngine(f.ctx, f.ctx.destination as unknown as AudioNode, (id) => buf(id));
    e.go("wave");
    e.pump();
    const trackOut = f.nodes.find((n) => n.kind === "gain" && n.to.length === 2) as Node; // to the dry level and the reverb
    const layerGains = f.nodes.filter((n) => n.kind === "gain" && n.to[0] === trackOut);
    expect(layerGains).toHaveLength(4);
    e.setAlive(150);
    expect(layerGains.map((g) => g.targets.length)).toEqual([0, 1, 1, 1]); // L1 was already full
    e.setAlive(149.9);
    e.setAlive(150);
    expect(layerGains.map((g) => g.targets.length)).toEqual([0, 1, 1, 1]);
    expect(LAYER_EASE_S).toBeGreaterThan(0.3);
  });

  it("review L2: go(boss) then go(wave) within one bar while the wave plays: the wave goes on (no restart, one bed)", () => {
    const f = fakeContext();
    const e = new MusicEngine(f.ctx, f.ctx.destination as unknown as AudioNode, (id) => buf(id));
    e.go("wave");
    e.pump();
    const beds = () => sources(f.nodes).filter((n) => n.buffer?.id === "m_drone_rust").length;
    expect(beds()).toBe(1);
    e.go("boss");
    e.go("wave");
    f.ctx.currentTime += e.barS;
    e.pump();
    expect(e.current).toBe("wave");
    expect(e.liveTracks).toEqual(["wave"]);
    expect(beds()).toBe(1);
  });

  it("review L3 / RR1-H1: a track fades out from where it is: the fade-in line re-scheduled up to the bar line on every browser", () => {
    const calls: string[] = [];
    const rec = () => {
      const p: Record<string, unknown> = { value: 0.3 };
      for (const m of ["setValueAtTime", "linearRampToValueAtTime", "cancelScheduledValues", "cancelAndHoldAtTime"])
        p[m] = (...a: number[]) => { calls.push(`${m}(${a.map((v) => +v.toFixed(3)).join(",")})`); return p; };
      return p as unknown as AudioParam;
    };
    holdFadeIn(rec(), 3, 2.8, 2, 6); // mid-ramp (fading in 2 → 6): held at its level at 3
    expect(calls).toEqual(["cancelScheduledValues(2.8)", "setValueAtTime(0.2,2.8)", "linearRampToValueAtTime(0.25,3)"]);
    calls.length = 0;
    holdFadeIn(rec(), 7, 6.9, 2, 6); // already in: holds full until the bar line (Chromium's cancelAndHold would not)
    expect(calls).toEqual(["cancelScheduledValues(6.9)", "setValueAtTime(1,6.9)", "linearRampToValueAtTime(1,7)"]);
    calls.length = 0;
    holdFadeIn(rec(), 3, 1.5, 2, 6); // RR1-N1: the fade starts ahead: kept silent until it starts
    expect(calls).toEqual(["cancelScheduledValues(2)", "setValueAtTime(0,2)", "linearRampToValueAtTime(0.25,3)"]);
    const f = fakeContext();
    const e = new MusicEngine(f.ctx, f.ctx.destination as unknown as AudioNode, (id) => buf(id));
    e.go("wave"); // fades in over 2 bars
    e.pump();
    const waveOut = f.nodes.find((n) => n.kind === "gain" && n.to.length === 2) as Node;
    const g = waveOut.gain as Record<string, unknown>;
    const seen: number[] = [];
    g.setValueAtTime = (v: number) => { seen.push(v); return g; };
    e.go("build"); // one bar in: the wave is half in
    f.ctx.currentTime += e.barS;
    e.pump();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeGreaterThan(0.2);
    expect(seen[0]).toBeLessThan(0.8); // never set to full
  });

  it("review L1: hysteresis of 2 zombies mid-range (25 ↔ 26 schedules nothing), and the exact 0 / 1 targets are still reached", () => {
    const f = fakeContext();
    const e = new MusicEngine(f.ctx, f.ctx.destination as unknown as AudioNode, (id) => buf(id));
    e.go("wave");
    e.pump();
    const trackOut = f.nodes.find((n) => n.kind === "gain" && n.to.length === 2) as Node;
    const l2 = f.nodes.filter((n) => n.kind === "gain" && n.to[0] === trackOut)[1] as Node;
    e.setAlive(25);
    expect(l2.targets).toHaveLength(1);
    for (const n of [26, 25, 26, 25]) e.setAlive(n);
    expect(l2.targets).toHaveLength(1);
    e.setAlive(27);
    expect(l2.targets).toHaveLength(2);
    e.setAlive(40); // full
    e.setAlive(39);
    e.setAlive(40);
    expect(l2.targets.at(-1)).toBe(l2.targets[2]);
    e.setAlive(11);
    e.setAlive(10); // exactly off, though only 1 zombie away
    expect(l2.targets.at(-1)).toBe(0);
  });

  it("no nodes per frame: pumping between bar lines makes nothing; a hidden tab's missed bars are skipped (no burst)", () => {
    const f = fakeContext();
    const e = new MusicEngine(f.ctx, f.ctx.destination as unknown as AudioNode, (id) => buf(id));
    e.go("wave");
    e.setAlive(150);
    e.pump();
    const n0 = f.nodes.length;
    for (let i = 0; i < 30; i++) { f.ctx.currentTime += 0.016; e.pump(); }
    expect(f.nodes.length).toBe(n0);
    f.ctx.currentTime += 60; // the tab was hidden a minute
    const before = sources(f.nodes).length;
    e.pump();
    const after = sources(f.nodes).length;
    expect(after - before).toBeLessThan(60); // one bar's notes, not 22 bars
  });

  it("the game's wiring: asks the samples once; silent while they load or after one failed; on the music bus once ready", () => {
    const f = fakeContext();
    env.ctx = f.ctx;
    env.settled = false;
    expect(updateMusic("build", 0, false)).toBe(false);
    expect(updateMusic("build", 0, false)).toBe(false);
    expect(env.loads).toBe(1);
    expect(f.nodes.filter((n) => n.kind === "source")).toHaveLength(0);
    env.settled = true;
    env.clips.delete("m_anvil"); // a failed sample: no music (the boss keeps 9.8's loop)
    expect(musicReady()).toBe(false);
    expect(updateMusic("wave", 80, true)).toBe(false);
    allClips();
    expect(updateMusic("build", 0, false)).toBe(true);
    const dry = f.nodes.find((n) => n.kind === "gain") as Node;
    expect(dry.to).toEqual([env.bus]);
  });
});
