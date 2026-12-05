import { describe, expect, it } from "vitest";
import {
  AMBIENCE_CLIP_GAIN,
  AMBIENCE_CLIP_IDS,
  AMBIENCE_CLIP_PARTS,
  AMBIENCE_CROSSFADE_S,
  AMBIENCE_LOOPS,
  AmbiencePlayer,
  RAIN_CLIPS,
  ambienceSynthWork,
  rainForLoop,
  type AmbienceClips,
  type AmbienceContext,
} from "./ambience";

/** Story 9.8: the stage ambience from the R1 recordings, the rain beds, and the procedural fallback. */

interface FakeNode {
  id: number;
  kind: string;
  to: unknown[];
  gain: { value: number; ramps: number[] };
  frequency: { value: number };
  type: string;
  buffer: unknown;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  started: number;
  startOffset: number;
  connect(t: unknown): unknown;
  disconnect(): void;
  start(at?: number, off?: number): void;
  stop(): void;
}
function fakeGain(): FakeNode["gain"] {
  const g = { value: 0, ramps: [] as number[] };
  return Object.assign(g, {
    cancelScheduledValues() {},
    setValueAtTime: (v: number) => void (g.value = v),
    linearRampToValueAtTime: (v: number) => void g.ramps.push(v),
  });
}
function fakeContext() {
  const made: FakeNode[] = [];
  const node = (kind: string) => () => {
    const n: FakeNode = {
      id: made.length,
      kind,
      to: [],
      gain: fakeGain(),
      frequency: { value: 0 },
      type: "",
      buffer: null,
      loop: false,
      loopStart: 0,
      loopEnd: 0,
      started: 0,
      startOffset: -1,
      connect(t: unknown) {
        this.to.push(t);
        return t;
      },
      disconnect() {},
      start(_at?: number, off?: number) {
        this.started++;
        this.startOffset = off ?? 0;
      },
      stop() {},
    };
    made.push(n);
    return n;
  };
  const ctx = {
    currentTime: 5,
    destination: { kind: "destination" },
    createGain: node("gain"),
    createBufferSource: node("source"),
    createBiquadFilter: node("filter"),
    createBuffer: (_c: number, len: number) => {
      const d = new Float32Array(len);
      return { getChannelData: () => d };
    },
  };
  return { ctx: ctx as unknown as AmbienceContext, made };
}

/** Fake clips: every id resolves to a tagged buffer unless it is in `failed`; `settled` is switchable. */
function fakeClips(opts: { settled: boolean; failed?: string[] }) {
  const loads: unknown[] = [];
  const state = { settled: opts.settled };
  const clips: AmbienceClips = {
    load: (c) => void loads.push(c),
    settled: () => state.settled,
    get: (id) => (opts.failed?.includes(id) ? null : ({ buffer: { tag: id } as unknown as AudioBuffer, loopStart: 0.03, loopEnd: 11.97 })),
  };
  return { clips, loads, state };
}

/** The clip voice gain (the node the sources' filter feeds) for a loop, found through the graph. */
function voiceOf(made: FakeNode[], firstClip: string): FakeNode {
  const src = made.find((n) => n.kind === "source" && (n.buffer as { tag?: string } | null)?.tag === firstClip) as FakeNode;
  const partGain = src.to[0] as FakeNode;
  const next = partGain.to[0] as FakeNode;
  return (next.kind === "filter" ? next.to[0] : next) as FakeNode;
}

// the procedural loops are the fallback: make them once for every test here
while (!ambienceSynthWork(() => true));

describe("Story 9.8: picked recordings, layered and filtered as on the R1 page", () => {
  it("the stage → recordings table and the rain rule (drizzle from stage 1, heavy from stage 3, none for ash)", () => {
    expect(AMBIENCE_CLIP_PARTS.evening).toEqual({ parts: [["amb_evening", 1]], lowpassHz: 9000 });
    expect(AMBIENCE_CLIP_PARTS.panic.parts).toEqual([["amb_panic", 1], ["amb_evening", 0.3]]);
    expect(AMBIENCE_CLIP_PARTS.breakdown.parts).toEqual([["amb_breakdown", 1], ["amb_panic", 0.25]]);
    expect(AMBIENCE_CLIP_PARTS.collapse_ash.parts).toEqual([["amb_embers", 0.8], ["amb_collapse", 0.6]]);
    expect(AMBIENCE_LOOPS.map((l) => AMBIENCE_CLIP_PARTS[l].lowpassHz)).toEqual([9000, 7000, 4500, 3000, 3500, 6000]);
    expect(AMBIENCE_LOOPS.map(rainForLoop)).toEqual(["drizzle", "drizzle", "heavy", "heavy", null, "heavy"]);
    expect([...AMBIENCE_CLIP_IDS].sort()).toEqual(["amb_breakdown", "amb_collapse", "amb_embers", "amb_evening", "amb_panic", "amb_ruins", "rain_drizzle", "rain_heavy"]);
  });

  it("recordings already loaded: starts on the Evening recording + drizzle (procedural voices silent), into the ambience bus", () => {
    const f = fakeContext();
    const bus = { kind: "ambienceBus" };
    const { clips, loads } = fakeClips({ settled: true });
    const p = new AmbiencePlayer(() => f.ctx, () => false, null, clips, () => bus as unknown as AudioNode);
    p.update(1);
    expect(loads).toHaveLength(1); // asked once, when the context first ran
    expect(p.playing).toBe("evening");
    expect(p.onRecordings).toBe(true);
    const duck = f.made[0] as FakeNode;
    expect(duck.to).toEqual([bus]); // Story 9.8: through the shared ambience bus
    expect(duck.gain.value).toBe(1); // the bus applies the level and the player's volume
    const evening = voiceOf(f.made, "amb_evening");
    expect(evening.gain.ramps).toEqual([1]);
    const drizzleSrc = f.made.find((n) => (n.buffer as { tag?: string } | null)?.tag === "rain_drizzle") as FakeNode;
    expect(drizzleSrc.loop && drizzleSrc.loopStart === 0.03 && drizzleSrc.loopEnd === 11.97 && drizzleSrc.startOffset === 0.03).toBe(true); // seamless, padding skipped
    expect((drizzleSrc.to[0] as FakeNode).gain.value).toBeCloseTo(RAIN_CLIPS.drizzle[1] * AMBIENCE_CLIP_GAIN);
    expect(((drizzleSrc.to[0] as FakeNode).to[0] as FakeNode).gain.ramps).toEqual([1]);
    // every procedural voice fades to 0 (the recordings play)
    const synthVoices = f.made.filter((n) => n.kind === "source" && n.buffer && !(n.buffer as { tag?: string }).tag).map((s) => s.to[0] as FakeNode);
    expect(synthVoices).toHaveLength(AMBIENCE_LOOPS.length);
    for (const v of synthVoices) expect(v.gain.ramps).toEqual([0]);
    p.dispose();
  });

  it("stage 3: crossfades to Breakdown (fire over the Panic sirens) and the heavy rain over 3 s; the ash style drops the rain", () => {
    const f = fakeContext();
    const p = new AmbiencePlayer(() => f.ctx, () => false, null, fakeClips({ settled: true }).clips, () => ({}) as AudioNode);
    p.update(2);
    const built = f.made.length;
    p.update(3);
    expect(p.playing).toBe("breakdown");
    expect(voiceOf(f.made, "amb_breakdown").gain.ramps.at(-1)).toBe(1);
    const rainGain = (tag: string) => ((f.made.find((n) => (n.buffer as { tag?: string } | null)?.tag === tag) as FakeNode).to[0] as FakeNode).to[0] as FakeNode;
    expect(rainGain("rain_heavy").gain.ramps.at(-1)).toBe(1);
    expect(rainGain("rain_drizzle").gain.ramps.at(-1)).toBe(0);
    p.update(5, 2); // Collapse, ash style
    expect(p.playing).toBe("collapse_ash");
    expect(rainGain("rain_heavy").gain.ramps.at(-1)).toBe(0);
    expect(rainGain("rain_drizzle").gain.ramps.at(-1)).toBe(0);
    expect(f.made.length).toBe(built); // nodes built once
    expect(AMBIENCE_CROSSFADE_S).toBe(3);
    p.dispose();
  });

  it("the recordings arrive late: the procedural loop plays first, then one crossfade onto the recordings; no nodes per frame after", () => {
    const f = fakeContext();
    const fc = fakeClips({ settled: false });
    const p = new AmbiencePlayer(() => f.ctx, () => false, null, fc.clips, () => ({}) as AudioNode);
    p.update(1);
    expect(p.onRecordings).toBe(false);
    const synthEvening = (f.made[1] as FakeNode).to[0] as FakeNode; // first loop's gain
    expect(synthEvening.gain.ramps).toEqual([1]); // the fallback plays (never silence)
    for (let i = 0; i < 100; i++) p.update(1);
    const before = f.made.length;
    fc.state.settled = true;
    p.update(1);
    expect(p.onRecordings).toBe(true);
    expect(synthEvening.gain.ramps).toEqual([1, 0]); // one crossfade down
    expect(voiceOf(f.made, "amb_evening").gain.ramps).toEqual([1]);
    const after = f.made.length;
    expect(after).toBeGreaterThan(before); // built once, here
    for (let i = 0; i < 1000; i++) p.update(1);
    expect(f.made.length).toBe(after);
    expect(p.nodesCreated).toBe(after);
    p.dispose();
  });

  it("a failed recording: the loops using it keep their procedural voice; a failed rain bed is absent; nothing throws", () => {
    const f = fakeContext();
    const p = new AmbiencePlayer(() => f.ctx, () => false, null, fakeClips({ settled: true, failed: ["amb_panic", "rain_heavy"] }).clips, () => ({}) as AudioNode);
    p.update(2); // Panic uses amb_panic: fallback
    const synthPanic = (f.made[3] as FakeNode).to[0] as FakeNode; // second loop (panic): source id 3, its gain id 4
    expect(synthPanic.gain.ramps).toEqual([1]);
    expect(f.made.some((n) => (n.buffer as { tag?: string } | null)?.tag === "amb_panic")).toBe(false);
    p.update(3); // Breakdown uses amb_panic too: fallback; heavy rain failed: no bed
    expect(p.playing).toBe("breakdown");
    expect(f.made.some((n) => (n.buffer as { tag?: string } | null)?.tag === "rain_heavy")).toBe(false);
    p.update(4); // Ruins has its recording
    expect(voiceOf(f.made, "amb_ruins").gain.ramps.at(-1)).toBe(1);
    p.dispose();
  });

  it("review L1: a loop on its procedural fallback gets no recorded rain bed (its own synth carries the rain, never doubled)", () => {
    const f = fakeContext();
    const p = new AmbiencePlayer(() => f.ctx, () => false, null, fakeClips({ settled: true, failed: ["amb_panic"] }).clips, () => ({}) as AudioNode);
    const rainGain = (tag: string) => ((f.made.find((n) => (n.buffer as { tag?: string } | null)?.tag === tag) as FakeNode).to[0] as FakeNode).to[0] as FakeNode;
    p.update(1); // Evening recorded: its drizzle bed plays
    expect(rainGain("rain_drizzle").gain.ramps.at(-1)).toBe(1);
    p.update(2); // Panic: amb_panic failed, procedural
    expect(rainGain("rain_drizzle").gain.ramps.at(-1)).toBe(0);
    p.update(3); // Breakdown needs amb_panic too: procedural, so no heavy bed either
    expect(p.playing).toBe("breakdown");
    expect(rainGain("rain_heavy").gain.ramps.at(-1) ?? 0).toBe(0);
    p.update(4); // Ruins recorded: the heavy bed comes in
    expect(rainGain("rain_heavy").gain.ramps.at(-1)).toBe(1);
    p.dispose();
  });
});
