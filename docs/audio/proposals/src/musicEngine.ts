// Story 9.9 music proposal: the adaptive engine. Every take is a set of tracks (build, wave, boss, extraction) that share
// one bar clock; each track is made of layers. A layer either schedules its notes bar by bar (samples and code synths,
// so all layers stay locked to the beat) or runs a looping bed. The wave track's layers fade in with the zombies alive
// (0 → 150); a track change waits for the next bar line and crossfades.
import { envelope, filter, gain, noise, osc, reverb, rng, type Ctx } from "./dsp";
import MANIFEST from "../music/manifest.json";

export interface Sample { file: string; id: number; name: string; author: string; url: string; dur: number; what: string; bytes: number }
export const MAN = MANIFEST as unknown as Record<string, Sample>;

// ---------------- samples ----------------
const bufs = new Map<string, AudioBuffer>();
const pending = new Map<string, Promise<void>>();
export function load(c: BaseAudioContext, slot: string, base = "music/"): Promise<void> {
  if (bufs.has(slot)) return Promise.resolve();
  let p = pending.get(slot);
  if (!p) {
    const m = MAN[slot];
    if (!m) return Promise.reject(new Error("no sample " + slot));
    p = fetch(base + m.file).then((r) => { if (!r.ok) throw new Error(slot + " " + r.status); return r.arrayBuffer(); })
      .then((a) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(a, res, rej)))
      .then((b) => { bufs.set(slot, b); });
    pending.set(slot, p);
  }
  return p;
}
export const loaded = (slot: string) => bufs.has(slot);
export const bufferOf = (slot: string): AudioBuffer | undefined => bufs.get(slot);

export interface SmpOpts { rate?: number; g?: number; dur?: number; fade?: number; lp?: number; hp?: number; offset?: number; a?: number; reverse?: boolean }
/** Plays a sample at t (rate = pitch), optionally cut to `dur` with a fade. */
export function smp(c: Ctx, out: AudioNode, t: number, slot: string, o: SmpOpts = {}): AudioBufferSourceNode | null {
  const b = bufs.get(slot);
  if (!b) return null;
  let head: AudioNode = out;
  if (o.lp) head = filter(c, head, "lowpass", o.lp);
  if (o.hp) head = filter(c, head, "highpass", o.hp);
  const g = c.createGain();
  const peak = o.g ?? 1;
  if (o.a) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + o.a); } else g.gain.value = peak;
  g.connect(head);
  const s = c.createBufferSource();
  s.buffer = b;
  s.playbackRate.value = o.rate ?? 1;
  s.connect(g);
  if (o.dur) {
    const f = Math.min(o.fade ?? 0.08, o.dur * 0.5);
    g.gain.setValueAtTime(peak, t + Math.max(o.a ?? 0, o.dur - f));
    g.gain.linearRampToValueAtTime(0.0001, t + o.dur);
    s.start(t, o.offset ?? 0);
    s.stop(t + o.dur + 0.02);
  } else s.start(t, o.offset ?? 0);
  return s;
}
/** Playback rate that turns a sample whose root is `rootMidi` into `midi`. */
export const rateFor = (midi: number, rootMidi: number) => Math.pow(2, (midi - rootMidi) / 12);
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// ---------------- code instruments ----------------
/** A saw bass through a low-pass with a short pluck envelope (+ a sine sub an octave under). */
export function bass(c: Ctx, out: AudioNode, t: number, midi: number, dur: number, g: number, cutoff = 600, drv = 0): void {
  const f = filter(c, out, "lowpass", cutoff, 2);
  f.frequency.setValueAtTime(cutoff * 2.2, t); f.frequency.exponentialRampToValueAtTime(cutoff, t + Math.min(0.12, dur));
  const into = drv > 0 ? shaper(c, f, drv) : f;
  osc(c, into, t, dur, { type: "sawtooth", f: hz(midi), g: g * 0.6, a: 0.005 });
  osc(c, out, t, dur, { type: "sine", f: hz(midi - 12), g: g * 0.7, a: 0.005 });
}
function shaper(c: Ctx, out: AudioNode, k: number): AudioNode {
  const s = c.createWaveShaper();
  const cur = new Float32Array(512); const kk = 1 + k * 10;
  for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; cur[i] = Math.tanh(kk * x) / Math.tanh(kk); }
  s.curve = cur as Float32Array<ArrayBuffer>; s.connect(out); return s;
}
/** A slow pad: three detuned saws per note through a soft low-pass. */
export function pad(c: Ctx, out: AudioNode, t: number, notes: number[], dur: number, g: number, cutoff = 1200): void {
  const f = filter(c, out, "lowpass", cutoff, 0.5);
  for (const m of notes) for (const d of [-9, 0, 8]) osc(c, f, t, dur, { type: "sawtooth", f: hz(m), detune: d, g: g / (notes.length * 2.2), a: Math.min(1.2, dur * 0.3), hold: dur * 0.4 });
}
/** A short synth pluck (arpeggios). */
export function pluck(c: Ctx, out: AudioNode, t: number, midi: number, dur: number, g: number, cutoff = 2400, type: OscillatorType = "square"): void {
  const f = filter(c, out, "lowpass", cutoff, 3);
  f.frequency.setValueAtTime(cutoff * 2, t); f.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + dur);
  osc(c, f, t, dur, { type, f: hz(midi), g, a: 0.003 });
}
/** A code kick: a sine dropping 120 → 45 Hz. */
export function kick(c: Ctx, out: AudioNode, t: number, g: number): void { osc(c, out, t, 0.32, { f: 120, f2: 45, glideS: 0.1, g, a: 0.002 }); }
/** A noise hat / snare. */
export function hat(c: Ctx, out: AudioNode, t: number, g: number, open = false): void { noise(c, out, t, open ? 0.22 : 0.05, { type: "highpass", f: 7000, g, a: 0.001 }); }
export function snare(c: Ctx, out: AudioNode, t: number, g: number): void {
  noise(c, out, t, 0.18, { type: "bandpass", f: 1800, q: 0.8, g, a: 0.001 });
  osc(c, out, t, 0.1, { type: "triangle", f: 190, f2: 140, g: g * 0.6, a: 0.001 });
}
/** A noise swell that rises over `dur` (into a downbeat). */
export function riser(c: Ctx, out: AudioNode, t: number, dur: number, g: number): void {
  noise(c, out, t, dur, { type: "bandpass", f: 300, f2: 5000, q: 1.2, g, a: dur * 0.95, curve: "lin" });
}

// ---------------- tracks and layers ----------------
/** What a layer gets each bar: its output, the bar's start, the bar number since the track started, the beat length. */
export interface Bar { c: Ctx; out: AudioNode; t: number; bar: number; beat: number; r: () => number }
export interface LayerDef {
  name: string;
  /** Zombies alive where the layer starts to come in and where it is full (wave track); omitted = always on. */
  at?: [number, number];
  /** Its level inside the track. */
  g: number;
  /** Schedules one bar. */
  bar?: (b: Bar) => void;
  /** A looping bed started with the track: returns its sources (stopped with the track). */
  bed?: (c: Ctx, out: AudioNode, t: number) => AudioBufferSourceNode[];
}
export interface TrackDef { layers: LayerDef[] }
export type TrackId = "build" | "wave" | "boss" | "extraction";
export interface Take {
  id: string; name: string; idea: string; bpm: number; samples: string[];
  /** Level so every take's full wave sits at the same loudness (measured offline). */
  level: number;
  /** A reverb send for the take (seconds, wet). */
  room: [number, number];
  tracks: Record<TrackId, TrackDef>;
  /** Plays once on the boss's first downbeat (its entrance). */
  bossHit?: (c: Ctx, out: AudioNode, t: number) => void;
}

export function layerLevel(l: LayerDef, alive: number): number {
  if (!l.at) return 1;
  const [a, b] = l.at;
  return Math.max(0, Math.min(1, (alive - a) / Math.max(1, b - a)));
}

interface Live { id: TrackId; out: GainNode; layers: { def: LayerDef; g: GainNode; srcs: AudioBufferSourceNode[] }[]; startBar: number; until: number }
/** One take playing: its tracks on one bar clock. `music` = where it plays (the music bus). */
export class Player {
  private live: Live[] = [];
  private nextBar = 0;
  private barIx = 0;
  private timer = 0;
  private pendingTrack: TrackId | null = null;
  private wet: AudioNode;
  private dry: GainNode;
  alive = 0;
  current: TrackId | null = null;
  readonly beat: number;
  readonly barS: number;
  /** Listeners for the UI: the track playing and each layer's level. */
  onChange: (() => void) | null = null;
  private stopped = false;
  private seed = 1;

  constructor(private readonly c: Ctx, music: AudioNode, readonly take: Take, private readonly offline = false) {
    this.beat = 60 / take.bpm;
    this.barS = this.beat * 4;
    this.dry = gain(c, music, take.level);
    this.wet = reverb(c, this.dry, take.room[0], take.room[1]);
  }

  /** Starts with `track` at t (or now + 0.05). */
  start(track: TrackId, t = this.c.currentTime + 0.05): void {
    this.nextBar = t;
    this.begin(track, t, 0.02);
    if (!this.offline) this.timer = window.setInterval(() => this.pump(), 40);
    this.pump();
  }
  /** Offline: schedule every bar up to `untilS`. */
  renderUntil(untilS: number): void { while (this.nextBar < untilS) this.scheduleBar(); }

  /** Switches track at the next bar line (crossfade by the pair). */
  go(track: TrackId): void {
    if (this.current === track && !this.pendingTrack) return;
    this.pendingTrack = track;
  }
  setAlive(n: number, at = this.c.currentTime): void {
    this.alive = n;
    for (const L of this.live) if (L.id === "wave") for (const l of L.layers) l.g.gain.setTargetAtTime(l.def.g * layerLevel(l.def, n), at, 0.6);
    this.onChange?.();
  }
  /** Fades everything out over fadeS and stops. */
  stop(fadeS = 1.5): void {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    const t = this.c.currentTime;
    this.dry.gain.cancelScheduledValues(t); this.dry.gain.setValueAtTime(this.dry.gain.value, t); this.dry.gain.linearRampToValueAtTime(0.0001, t + fadeS);
    for (const L of this.live) for (const l of L.layers) for (const s of l.srcs) s.stop(t + fadeS + 0.05);
    setTimeout(() => this.dry.disconnect(), (fadeS + 0.3) * 1000);
  }

  private pump(): void {
    if (this.stopped) return;
    while (this.nextBar < this.c.currentTime + 0.35) this.scheduleBar();
  }
  private scheduleBar(): void {
    const t = this.nextBar;
    if (this.pendingTrack) {
      const to = this.pendingTrack;
      this.pendingTrack = null;
      const from = this.current;
      // crossfades: into the wave 2 bars; into the boss half a bar (it slams in); into the extraction 1 bar
      const x = to === "boss" ? this.barS * 0.5 : to === "wave" ? this.barS * 2 : this.barS;
      for (const L of this.live) if (L.until === Infinity) { L.out.gain.setValueAtTime(L.out.gain.value || 1, t); L.out.gain.linearRampToValueAtTime(0.0001, t + x); L.until = t + x; for (const l of L.layers) for (const s of l.srcs) s.stop(t + x + 0.05); }
      this.begin(to, t, to === "boss" ? 0.02 : x);
      if (to === "boss" && from !== "boss") this.take.bossHit?.(this.c, this.dry, t);
    }
    for (const L of this.live) {
      if (t >= L.until) continue;
      const bar = this.barIx - L.startBar;
      for (const l of L.layers) if (l.def.bar && (L.id !== "wave" || layerLevel(l.def, this.alive) > 0.001 || this.offline)) {
        const send = l.g;
        l.def.bar({ c: this.c, out: send, t, bar, beat: this.beat, r: rng(this.seed++) });
      }
    }
    this.live = this.live.filter((L) => L.until > t);
    this.nextBar += this.barS;
    this.barIx++;
  }
  private begin(id: TrackId, t: number, fadeS: number): void {
    const out = this.c.createGain();
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(1, t + fadeS);
    out.connect(this.dry); out.connect(this.wet);
    const layers = this.take.tracks[id].layers.map((def) => {
      const g = this.c.createGain();
      g.gain.value = def.g * (id === "wave" ? layerLevel(def, this.alive) : 1);
      g.connect(out);
      const srcs = def.bed ? def.bed(this.c, g, t) : [];
      return { def, g, srcs };
    });
    this.live.push({ id, out, layers, startBar: this.barIx, until: Infinity });
    this.current = id;
    this.onChange?.();
  }
}

export { envelope };
