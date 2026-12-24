import { beforeEach, describe, expect, it, vi } from "vitest";

/** Epic 14: the side objective's working sound follows its record: progress, pause, stop, a late join, its ending once. */
const h = vi.hoisted(() => ({ calls: [] as unknown[][], ctx: null as unknown, bus: null as unknown }));
vi.mock("./placeholderSfx", () => ({ playSfxAt: (...a: unknown[]) => void h.calls.push(a), playSfx: (...a: unknown[]) => void h.calls.push(a), audioContextIfRunning: () => h.ctx }));
vi.mock("./buses", () => ({ getBuses: () => (h.bus ? { sfx: h.bus } : null) }));
import type { ObjectiveKind } from "@topdown/shared";
import type { ObjectiveCode } from "../render/objectivePlan";
import type { ObjectiveShown } from "../render/ObjectiveView";
import { CLIP_URLS } from "./clipUrls";
import { loadClips, resetClipsForTests } from "./clipLoader";
import { KIND_OF, ObjectiveSound } from "./objectiveWork";
import { DONE_ENDING, DONE_SIGNAL, OBJECTIVE_WORK, WORK_CLIPS } from "./objectiveWorkSpec";
import { clearListener, setListener } from "./recordedSfx";

type Param = { value: number; goal: number; sets: number };
type Node = { kind: string; to: Node[]; dropped: boolean; id: string; startAt: number; stopAt: number; onended: (() => void) | null; gain: Param; frequency: Param; playbackRate: Param; pan: Param };
let nodes: Node[] = [];
const param = (): Param => {
  const p = { value: 0, goal: Number.NaN, sets: 0, setTargetAtTime(v: number) { p.goal = v; p.sets++; } };
  return p;
};
function context() {
  const make = (kind: string) => () => {
    const n = {
      kind, to: [] as Node[], dropped: false, id: "", startAt: -1, stopAt: -1, onended: null, gain: param(), frequency: param(), playbackRate: param(), pan: param(), loop: false,
      set buffer(b: { id: string }) { n.id = b.id; },
      connect(t: Node) { n.to.push(t); return t; },
      disconnect() { n.dropped = true; },
      start(t: number) { n.startAt = t; },
      stop(t: number) { n.stopAt = t; },
    };
    nodes.push(n as unknown as Node);
    return n;
  };
  return { currentTime: 1, createGain: make("gain"), createStereoPanner: make("panner"), createBiquadFilter: make("filter"), createBufferSource: make("source"), createOscillator: make("osc") };
}
let ctx = context();
const load = (ids: readonly string[]): Promise<void> =>
  loadClips({} as BaseAudioContext, ids, {
    fetch: async (url) => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode([...CLIP_URLS].find(([, u]) => u === url)?.[0] ?? "").buffer as ArrayBuffer }),
    decode: async (d) => ({ id: new TextDecoder().decode(d), duration: 2, length: 4, sampleRate: 2, getChannelData: () => new Float32Array([0.5, 0.4, 0.3, 0.5]) }) as unknown as AudioBuffer,
  });

const shown = (code: ObjectiveCode, o: Partial<ObjectiveShown> = {}): ObjectiveShown => ({ id: 1, code, x: 3, y: 0, holdS: 20, ageS: 5, progress: 0, held: false, doneS: -1, leaveS: -1, ...o });
const FRAME = 1 / 60;
/** Holds the job from `from` s of work to `to` s, frame by frame. */
function work(s: ObjectiveSound, code: ObjectiveCode, holdS: number, from: number, to: number): void {
  for (let t = from; t <= to; t += FRAME) {
    ctx.currentTime += FRAME;
    s.update(shown(code, { holdS, held: true, progress: t / holdS }), true);
  }
}
const played = (id: string): Node[] => nodes.filter((n) => n.kind === "source" && n.id === id);
const shots = (kind: ObjectiveKind): Node[] => nodes.filter((n) => n.kind === "source" && WORK_CLIPS[kind].includes(n.id) && n.id !== "o_truck_rustle" && n.id !== "o_radio_static");
/** The gain a looped source goes through. */
const level = (n: Node): Param => (n.to[0]?.kind === "gain" ? n.to[0].gain : (n.to[0]?.to[0] as Node).gain);

beforeEach(async () => {
  nodes = [];
  ctx = context();
  h.calls.length = 0;
  h.ctx = ctx;
  h.bus = { kind: "sfx", to: [] };
  clearListener();
  resetClipsForTests();
  await load(Object.values(WORK_CLIPS).flat());
});

describe("Epic 14: working at a side objective", () => {
  it("silent until somebody works at it; then it starts, on the SFX bus, by distance", () => {
    setListener(0, 0);
    const s = new ObjectiveSound();
    s.update(shown("GN-E"), true);
    expect(s.playing).toBe(false);
    s.update(shown("GN-E", { held: true, x: 13 }), true);
    expect(s.playing).toBe(true);
    const panner = nodes.find((n) => n.kind === "panner") as Node;
    expect(panner.to).toEqual([h.bus]);
    expect(panner.pan.value).toBe(0.85);
    const input = nodes.find((n) => n.kind === "gain" && n.to.includes(panner)) as Node;
    expect(input.gain.value).toBeCloseTo(Math.pow(0.5, 1.6), 6);
    s.update(shown("GN-E", { held: true, x: 40 }), true);
    expect(input.gain.goal).toBe(0); // silent past 24 m, and heard again on the way back
    s.stop();
  });

  it("not while audio isn't running or a clip is missing: asked again each frame, no error", async () => {
    const s = new ObjectiveSound();
    h.ctx = null;
    s.update(shown("RD-A", { held: true }), true);
    expect(s.playing).toBe(false);
    h.ctx = ctx;
    resetClipsForTests();
    s.update(shown("RD-A", { held: true }), true);
    expect(s.playing).toBe(false);
    await load(WORK_CLIPS.radio);
    s.update(shown("RD-A", { held: true }), true);
    expect(s.playing).toBe(true);
  });

  it("the Generator (OG-E): a clunk per coil at 0, a third and two thirds, whatever the job's length; hum and coils spin up together", () => {
    for (const holdS of [20, 30]) {
      nodes = [];
      const s = new ObjectiveSound();
      work(s, "GN-E", holdS, 0, 0.5);
      expect(played("o_gen_coil")).toHaveLength(1);
      const [hum] = played("o_gen_spin") as [Node];
      const coils = played("o_gen_hum");
      expect(coils).toHaveLength(3);
      const [rate0, level0, coil0] = [hum.playbackRate.goal, level(hum).goal, level(coils[0] as Node).goal];
      work(s, "GN-E", holdS, 0.5, holdS / 3 - 0.1);
      expect(played("o_gen_coil")).toHaveLength(1);
      expect(level(coils[1] as Node).goal).toBe(0);
      work(s, "GN-E", holdS, holdS / 3 - 0.1, holdS - 0.05);
      expect(played("o_gen_coil")).toHaveLength(3);
      expect(played("o_gen_spin")).toHaveLength(1);
      expect(hum.playbackRate.goal).toBeGreaterThan(rate0 * 2);
      expect(hum.playbackRate.goal).toBeCloseTo(1.6, 1); // the page's speed at the end
      expect(level(hum).goal).toBeGreaterThan(level0);
      expect(level(coils[0] as Node).goal).toBeGreaterThan(coil0);
      for (const [i, k] of OBJECTIVE_WORK.generator.coils.entries()) {
        expect((coils[i] as Node).playbackRate.goal / hum.playbackRate.goal).toBeCloseTo(k.ratio, 1);
        expect(level(coils[i] as Node).goal).toBeGreaterThan(level(hum).goal * 0.6);
      }
      s.stop();
    }
  });

  it("the Truck: tarps and crates, faster and faster", () => {
    const s = new ObjectiveSound();
    work(s, "AT-B", 20, 0, 19.9);
    const at = shots("truck").map((n) => n.startAt);
    expect(at.length).toBeGreaterThan(12);
    expect((at.at(-1) as number) - (at.at(-2) as number)).toBeLessThan((at[1] as number) - (at[0] as number) - 0.5);
    expect(new Set(shots("truck").map((n) => n.id)).size).toBe(7);
  });

  it("the Radio: the static gives way to the Morse tone", () => {
    const s = new ObjectiveSound();
    work(s, "RD-B", 20, 0, 0.1); // the first dash of D
    const hiss = level(played("o_radio_static")[0] as Node);
    const morse = level(nodes.find((n) => n.kind === "osc") as Node);
    const [hiss0, morse0] = [hiss.goal, morse.goal];
    expect(morse0).toBeCloseTo(OBJECTIVE_WORK.radio.morse.from, 2);
    work(s, "RD-B", 20, 0.1, 0.28); // the gap after it
    expect(morse.goal).toBe(0);
    work(s, "RD-B", 20, 0.28, 16.65); // 208 units = 4 words: the first dash again
    expect(morse.goal).toBeGreaterThan(morse0 * 5);
    expect(hiss.goal).toBeLessThan(hiss0 * 0.6);
  });

  it("paused: nothing moves on, the levels sink, and the same voice goes on when they come back", () => {
    const s = new ObjectiveSound();
    work(s, "AT-A", 20, 0, 5);
    const rustle = level(played("o_truck_rustle")[0] as Node);
    expect(rustle.goal).toBeGreaterThan(0);
    const n = shots("truck").length;
    for (let i = 0; i < 300; i++) {
      ctx.currentTime += FRAME;
      s.update(shown("AT-A", { progress: 0.25 }), true);
    }
    expect(shots("truck")).toHaveLength(n);
    expect(rustle.goal).toBe(0);
    expect(rustle.sets).toBeLessThan(80); // not an automation event per frame
    work(s, "AT-A", 20, 5, 8);
    expect(played("o_truck_rustle")).toHaveLength(1);
    expect(shots("truck").length).toBeGreaterThan(n);
  });

  it("the Generator paused sinks to a low idle and comes back where it was, without a second clunk", () => {
    const g = new ObjectiveSound();
    work(g, "GN-E", 20, 0, 8);
    const hum = played("o_gen_spin")[0] as Node;
    const [full, rate] = [level(hum).goal, hum.playbackRate.goal];
    ctx.currentTime += 1;
    g.update(shown("GN-E", { progress: 0.4 }), true);
    expect(level(hum).goal / full).toBeCloseTo(0.28, 1);
    expect(hum.playbackRate.goal / rate).toBeCloseTo(0.6, 1);
    ctx.currentTime += 5;
    work(g, "GN-E", 20, 8, 8.1);
    expect(level(hum).goal / full).toBeCloseTo(1, 1);
    expect(hum.playbackRate.goal / rate).toBeCloseTo(1, 1);
    expect(played("o_gen_coil")).toHaveLength(2);
    expect(played("o_gen_spin")).toHaveLength(1);
  });

  it("stops, sources and nodes, when it leaves, is gone, is replaced, or nothing is to be heard (run over, solo pause, hidden tab)", () => {
    const ends: [string, (s: ObjectiveSound) => void][] = [
      ["leaves", (s) => s.update(shown("GN-E", { progress: 0.3, leaveS: 0 }), true)],
      ["leaves while held", (s) => s.update(shown("GN-E", { progress: 0.3, held: true, leaveS: 0 }), true)],
      ["gone", (s) => s.update(null, true)],
      ["another one", (s) => s.update(shown("AT-A", { id: 2 }), true)],
      ["not live", (s) => s.update(shown("GN-E", { progress: 0.3, held: true }), false)],
      ["scene end", (s) => s.stop()],
    ];
    for (const [label, end] of ends) {
      nodes = [];
      const s = new ObjectiveSound();
      work(s, "GN-E", 20, 5, 6);
      expect(s.playing, label).toBe(true);
      const hums = played("o_gen_hum");
      expect(hums).toHaveLength(3);
      end(s);
      expect(s.playing, label).toBe(false);
      for (const n of hums) expect(n.stopAt, label).toBeGreaterThan(ctx.currentTime);
      for (const n of nodes) n.onended?.();
      expect(nodes.filter((n) => n.kind === "panner").every((n) => n.dropped), label).toBe(true);
    }
    expect(h.calls).toEqual([]); // no ending: none was finished
  });

  it("a late join at two thirds: that sound at once, no clunks for coils that came on before; a job already done stays silent", () => {
    const s = new ObjectiveSound();
    work(s, "GN-E", 20, 15, 16);
    expect(played("o_gen_coil")).toHaveLength(0);
    for (const n of played("o_gen_hum")) expect(level(n).goal).toBeGreaterThan(0);
    const whole = new ObjectiveSound();
    work(whole, "GN-E", 20, 0, 16);
    const [late1, whole1] = played("o_gen_spin") as [Node, Node];
    expect(late1.playbackRate.goal).toBeCloseTo(whole1.playbackRate.goal, 1); // as loud and as fast as for who was there
    expect(level(late1).goal / level(whole1).goal).toBeCloseTo(1, 1);
    const late = new ObjectiveSound();
    late.update(shown("GN-E", { progress: 1, doneS: 0.2 }), true);
    late.update(shown("GN-E", { progress: 1, doneS: 0.3 }), true);
    expect(late.playing).toBe(false);
    expect(h.calls).toEqual([]);
  });

  it("finished: the work stops and the prop's own ending plays once where it stands, then the horn once for everybody", () => {
    for (const [code, kind] of Object.entries(KIND_OF) as [ObjectiveCode, ObjectiveKind][]) {
      h.calls.length = 0;
      const s = new ObjectiveSound();
      work(s, code, 20, 19, 19.9);
      for (let i = 0; i < 60; i++) s.update(shown(code, { progress: 1, doneS: i * FRAME }), true);
      expect(s.playing).toBe(false);
      expect(h.calls).toEqual([[`objective_done_${kind}`, 3, 0], ["objective_done_horn", 0, 1, DONE_SIGNAL.atS]]);
    }
    h.calls.length = 0;
    const slept = new ObjectiveSound();
    work(slept, "GN-E", 20, 19, 19.9);
    slept.update(shown("GN-E", { progress: 1, doneS: 4 }), true); // the tab slept through it
    expect(h.calls).toEqual([]);
  });

  it("every clip named here ships", () => {
    for (const id of [...Object.values(WORK_CLIPS).flat(), ...Object.values(DONE_ENDING).map((w) => w.clip), DONE_SIGNAL.clip]) expect(CLIP_URLS.has(id), id).toBe(true);
  });
});
