/**
 * Story 9.9: adaptive music, take MU1 "Rust & Rain" (designer 2026-12-05: "just build your recommendation"; the builder's
 * pick from docs/audio/proposals/music.html). Dark ambient drones and industrial percussion: the city itself is the band.
 *
 * Four tracks on one bar clock (90 BPM, D minor; build and wave walk Dm – Bb – Gm – A, one chord per bar):
 * - build: the drone, a low pad, far metal hits (calm, between waves);
 * - wave: four layers whose mix follows the zombies alive (L1 always; L2 10 → 40; L3 50 → 100; L4 100 → 150), each layer
 *   easing to its level (time constant 0.6 s), never pumping;
 * - boss: drums, a D – E-flat distorted bass, anvil fills (the Behemoth, until it dies), with an entrance hit;
 * - extraction: the drone under a D-major pad (the vote, the extraction).
 * A track change waits for the next bar line: into the wave a 2-bar crossfade, into the boss half a bar, otherwise 1 bar;
 * the Results (and the lobby) fade the music out.
 *
 * Every layer is scheduled bar by bar (CC0 one-shots + code bass / pad / hats), so the layers stay on the beat; nodes are
 * made per note only (none per frame). The samples come through Story 9.8's clip loader after the game starts (outside
 * the first-load budget); while one is missing or failed, there is no music (the boss keeps 9.8's procedural loop).
 * On the music bus (9.8's Music volume).
 *
 * `MusicEngine` is the take on any context / output (the game's and the listening page's); `updateMusic` wires it
 * into the game.
 */
import type { RunPhase } from "@topdown/shared";
import { getBuses } from "./buses";
import { clipsSettled, getClip, loadClips } from "./clipLoader";
import { audioContextIfRunning } from "./placeholderSfx";

export const MUSIC_CLIP_IDS = ["m_drone_rust", "m_cymbal_drone", "m_metal_small", "m_metal_med", "m_anvil", "m_oil_drum", "m_drum_big", "m_hit_dark"] as const;
export type MusicTrack = "none" | "build" | "wave" | "boss" | "extraction";
export const MUSIC_BPM = 90;
/**
 * The take's level into the music bus: the page set MU1's full wave (150 alive) to −20 dB RMS (level 0.577 there, no
 * bus); here it sits 6 dB lower after the bus at 100 % (≈ −26 dB RMS: under the effects): 0.577 × 0.5 / 0.25.
 */
export const MUSIC_LEVEL = 1.15;
/** Zombies alive where each wave layer starts to come in and where it is full (L1 is always on). */
export const WAVE_LAYERS: readonly (readonly [number, number] | null)[] = [null, [10, 40], [50, 100], [100, 150]];
/** How a layer eases to a new level (s, time constant): smooth, no pumping. */
export const LAYER_EASE_S = 0.6;
/** The drone's root (Hz ≈ MIDI 36.2), pitched to D. */
const DRONE_ROOT = 36.2;

export function layerLevel(i: number, alive: number): number {
  const r = WAVE_LAYERS[i];
  if (!r) return 1;
  return Math.max(0, Math.min(1, (alive - r[0]) / Math.max(1, r[1] - r[0])));
}
/** The track for the run's phase: the build; the wave (the boss while the Behemoth walks); the vote / extraction; else none. */
export function trackFor(phase: RunPhase, bossWalking: boolean): MusicTrack {
  if (phase === "build") return "build";
  if (phase === "wave") return bossWalking ? "boss" : "wave";
  if (phase === "vote" || phase === "extract") return "extraction";
  return "none";
}

type Ctx = BaseAudioContext;
const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const rateFor = (midi: number, root: number): number => Math.pow(2, (midi - root) / 12);
/** The bar's chord (Dm, Bb, Gm, A): its root (bass octave) and middle tone. */
const ROOTS = [38, 34, 31, 33] as const;
const MIDS = [53, 50, 46, 49] as const;
const L2_ACCENTS = [1, 0, 0.45, 0, 0.8, 0, 0.45, 0.3] as const;
const L3_DRUMS = [0, 1.75, 2] as const;
const BOSS_BASS = [38, 38, 39, 38, 38, 38, 39, 41] as const;
const EXTRACT_PAD = [38, 45, 50, 54] as const;

/** A fade-in's level at `at` (linear 0.0001 → 1 over [from, to]). */
export function fadeInAt(at: number, from: number, to: number): number {
  if (at >= to) return 1;
  if (at <= from) return 0.0001;
  return 0.0001 + (1 - 0.0001) * ((at - from) / (to - from));
}
/**
 * Review L3 / RR1-H1: keeps a track's fade-in up to `t` and holds its level there, so a fade-out scheduled from `t`
 * starts where the track is (no jump to full, no early drop). Re-schedules the same fade-in line from now (or from the
 * fade's start when it lies ahead, RR1-N1) to `t` on every browser: Chromium's `cancelAndHoldAtTime` adds no hold point
 * once the fade-in has finished, so the next ramp would start from the fade-in's end, long before `t`.
 */
export function holdFadeIn(p: AudioParam, t: number, now: number, from: number, to: number): void {
  const at = Math.max(now, from);
  p.cancelScheduledValues(at);
  p.setValueAtTime(fadeInAt(at, from, to), at);
  p.linearRampToValueAtTime(fadeInAt(t, from, to), t);
}

/** The take on one context: schedule bars by calling `pump()` often (each frame); switch with `go()`. */
export class MusicEngine {
  readonly beat = 60 / MUSIC_BPM;
  readonly barS = this.beat * 4;
  private readonly dry: GainNode;
  private readonly wet: ConvolverNode;
  private readonly noise: AudioBuffer;
  private nextBar = 0;
  private barIx = 0;
  private live: { track: MusicTrack; out: GainNode; layers: GainNode[]; beds: AudioBufferSourceNode[]; startBar: number; until: number; inFrom: number; inTo: number }[] = [];
  private pending: MusicTrack | null = null;
  private readonly shown = new Float32Array(4);
  /** Review L1: the zombie count each layer last eased to (a change under 2 zombies mid-range schedules nothing). */
  private readonly heardN = new Float32Array(4);
  private seed = 0x1f2e3d4c;
  alive = 0;
  current: MusicTrack = "none";

  constructor(private readonly c: Ctx, out: AudioNode, private readonly buf: (id: string) => AudioBuffer | null, level = MUSIC_LEVEL) {
    this.dry = c.createGain();
    this.dry.gain.value = level;
    this.dry.connect(out);
    this.wet = c.createConvolver();
    this.wet.buffer = roomIR(c, 2.6);
    const w = c.createGain();
    w.gain.value = 0.35;
    this.wet.connect(w).connect(this.dry);
    const n = Math.floor(c.sampleRate * 0.5);
    this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = this.rnd() * 2 - 1;
  }

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Asks for `track` (applied on the next bar line; "none" fades out). */
  go(track: MusicTrack): void {
    if (track === this.current) {
      this.pending = null; // review L2: back to what plays before the bar line (no restart, no second bed)
      return;
    }
    this.pending = track;
  }
  /** The zombies alive (the wave layers ease to their levels). */
  setAlive(n: number): void {
    this.alive = n;
    const now = this.c.currentTime;
    for (const L of this.live) {
      if (L.track !== "wave" || L.until !== Infinity) continue;
      for (let i = 0; i < 4; i++) {
        const k = layerLevel(i, n);
        const was = this.shown[i] as number;
        // ease only on a real change (and always reach 0 and 1): a 1-zombie wiggle schedules nothing
        if (k === was || (k !== 0 && k !== 1 && Math.abs(n - (this.heardN[i] as number)) < 2)) continue;
        this.shown[i] = k;
        this.heardN[i] = n;
        (L.layers[i] as GainNode).gain.setTargetAtTime(k * WAVE_GAINS[i]!, now, LAYER_EASE_S);
      }
    }
  }
  /** Schedules the bars due in the next 0.35 s (a hidden tab's missed bars are skipped, never played in a burst). */
  pump(): void {
    const now = this.c.currentTime;
    if (this.nextBar < now) this.nextBar = now + 0.05;
    while (this.nextBar < now + 0.35) this.bar();
  }
  /** Offline: every bar up to `untilS`. */
  renderUntil(untilS: number): void {
    while (this.nextBar < untilS) this.bar();
  }
  /** Fades everything out and lets go of the nodes. */
  stop(fadeS = 1.5): void {
    const t = this.c.currentTime;
    this.dry.gain.cancelScheduledValues(t);
    this.dry.gain.setValueAtTime(this.dry.gain.value, t);
    this.dry.gain.linearRampToValueAtTime(0.0001, t + fadeS);
    for (const L of this.live) for (const s of L.beds) s.stop(t + fadeS + 0.05);
    this.live = [];
    this.current = "none";
    this.pending = null;
  }
  /** Tests: the tracks playing (or crossfading out). */
  get liveTracks(): MusicTrack[] {
    return this.live.map((L) => L.track);
  }

  private bar(): void {
    const t = this.nextBar;
    if (this.pending !== null) {
      const to = this.pending;
      this.pending = null;
      const from = this.current;
      const x = to === "boss" ? this.barS * 0.5 : to === "wave" ? this.barS * 2 : to === "none" ? this.barS * 1.5 : this.barS;
      for (const L of this.live) {
        if (L.until !== Infinity) continue;
        holdFadeIn(L.out.gain, t, this.c.currentTime, L.inFrom, L.inTo); // review L3: a track still fading in fades out from where it is
        L.out.gain.linearRampToValueAtTime(0.0001, t + x);
        L.until = t + x;
        for (const s of L.beds) s.stop(t + x + 0.05);
      }
      if (to !== "none") this.begin(to, t, to === "boss" ? 0.02 : x);
      this.current = to;
      if (to === "boss" && from !== "boss") this.bossHit(t);
    }
    for (const L of this.live) if (t < L.until) this.play(L.track, L.layers, t, this.barIx - L.startBar);
    this.live = this.live.filter((L) => L.until > t);
    this.nextBar += this.barS;
    this.barIx++;
  }

  private begin(track: MusicTrack, t: number, fadeS: number): void {
    const out = this.c.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(1, t + fadeS);
    out.connect(this.dry);
    out.connect(this.wet);
    const layers: GainNode[] = [];
    const n = track === "wave" ? 4 : track === "boss" ? 4 : track === "build" ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const g = this.c.createGain();
      const base = (track === "wave" ? WAVE_GAINS : track === "boss" ? BOSS_GAINS : track === "build" ? BUILD_GAINS : EXTRACT_GAINS)[i] as number;
      const k = track === "wave" ? layerLevel(i, this.alive) : 1;
      if (track === "wave") {
        this.shown[i] = k;
        this.heardN[i] = this.alive;
      }
      g.gain.value = base * k;
      g.connect(out);
      layers.push(g);
    }
    const beds: AudioBufferSourceNode[] = [];
    const drone = this.buf("m_drone_rust");
    if (drone) {
      // the drone bed under every track (layer 0), low-passed per track
      const lp = this.c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = track === "boss" ? 3000 : track === "wave" ? 2400 : track === "build" ? 1800 : 1500;
      const g = this.c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(1, t + 1.5);
      lp.connect(g).connect(layers[0] as GainNode);
      const s = this.c.createBufferSource();
      s.buffer = drone;
      s.loop = true;
      s.playbackRate.value = rateFor(38, DRONE_ROOT) * (track === "boss" ? 0.98 : 1);
      s.connect(lp);
      s.start(t);
      beds.push(s);
    }
    this.live.push({ track, out, layers, beds, startBar: this.barIx, until: Infinity, inFrom: t, inTo: t + fadeS });
  }

  // ---------------- the patterns (one bar each) ----------------
  private play(track: MusicTrack, L: GainNode[], t: number, bar: number): void {
    const b = this.beat;
    const root = ROOTS[bar % 4] as number;
    if (track === "build") {
      this.pad(L[1] as GainNode, t, root + 12, (MIDS[bar % 4] as number) - 12, this.barS, 0.6, 450);
      if (bar % 2 === 0) this.smp(L[2] as GainNode, t, "m_metal_small", 0.7, 0.5, 2200);
      if (bar % 4 === 0) this.smp(L[2] as GainNode, t, "m_cymbal_drone", 0.8, 0.35, 3000, 0, 1.5);
    } else if (track === "wave") {
      // L1: the drone (bed) + a quarter-note pulse on the chord root
      for (let i = 0; i < 4; i++) this.bass(L[0] as GainNode, t + i * b, root, b * 0.8, 0.45, 220, false);
      if (layerLevel(1, this.alive) > 0) {
        for (let i = 0; i < 8; i++) { const a = L2_ACCENTS[i] as number; if (a) this.smp(L[1] as GainNode, t + (i / 2) * b, "m_metal_small", 0.9 + this.rnd() * 0.05, a * 0.55, 4500); }
        this.smp(L[1] as GainNode, t + b, "m_oil_drum", 1, 0.8);
        this.smp(L[1] as GainNode, t + 3 * b, "m_oil_drum", 0.94, 0.8);
      }
      if (layerLevel(2, this.alive) > 0) {
        for (const p of L3_DRUMS) this.smp(L[2] as GainNode, t + p * b, "m_drum_big", 1, p === 1.75 ? 0.6 : 1);
        for (let i = 0; i < 8; i++) this.bass(L[2] as GainNode, t + (i / 2) * b, root + (i === 7 ? 12 : 0), b * 0.42, 0.5, 520, true);
      }
      if (layerLevel(3, this.alive) > 0) {
        this.smp(L[3] as GainNode, t, "m_metal_med", 0.8, 0.8);
        this.smp(L[3] as GainNode, t + 1.5 * b, "m_anvil", 0.9, 0.5);
        this.smp(L[3] as GainNode, t + 3.5 * b, "m_anvil", 0.9, 0.5);
        for (let i = 0; i < 16; i++) this.hat(L[3] as GainNode, t + (i / 4) * b, i % 2 ? 0.07 : 0.12);
        if (bar % 2 === 1) this.smp(L[3] as GainNode, t, "m_cymbal_drone", 1, 0.4, 6000, this.barS * 1.05, this.barS * 0.9);
      }
    } else if (track === "boss") {
      for (let i = 0; i < 8; i++) this.smp(L[1] as GainNode, t + (i / 2) * b, "m_drum_big", i % 2 ? 1.06 : 1, i % 4 === 0 ? 1 : 0.55);
      for (let i = 0; i < 4; i++) this.smp(L[1] as GainNode, t + i * b, "m_metal_med", 0.7, 0.45);
      for (let i = 0; i < 8; i++) this.bass(L[2] as GainNode, t + (i / 2) * b, (BOSS_BASS[i] as number) - 12, b * 0.45, 0.55, 900, true);
      if (bar % 2 === 1) for (let i = 0; i < 6; i++) this.smp(L[3] as GainNode, t + (3 + i / 6) * b, "m_anvil", 0.85 + i * 0.03, 0.35 + i * 0.06);
      this.smp(L[3] as GainNode, t, "m_cymbal_drone", 0.75, 0.3, 4000, this.barS, 0.6);
    } else if (track === "extraction") {
      if (bar % 2 === 0) this.pad4(L[1] as GainNode, t, this.barS * 2, 0.7, 900);
      if (bar % 4 === 0) this.smp(L[1] as GainNode, t, "m_anvil", 0.6, 0.45, 3000);
    }
  }
  private bossHit(t: number): void {
    this.smp(this.dry, t, "m_hit_dark", 1, 1);
    this.smp(this.dry, t, "m_metal_med", 0.5, 0.7);
  }

  // ---------------- instruments ----------------
  /** A sample at t (rate = pitch), optionally low-passed, cut to `dur` (fade), with an attack `a`. */
  private smp(out: AudioNode, t: number, id: string, rate: number, g: number, lp = 0, dur = 0, a = 0): void {
    const b = this.buf(id);
    if (!b) return;
    let head: AudioNode = out;
    if (lp) {
      const f = this.c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      f.connect(out);
      head = f;
    }
    const gn = this.c.createGain();
    if (a) {
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(g, t + a);
    } else gn.gain.value = g;
    gn.connect(head);
    const s = this.c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    s.connect(gn);
    if (dur) {
      const f = Math.min(0.08, dur * 0.5);
      gn.gain.setValueAtTime(g, t + Math.max(a, dur - f));
      gn.gain.linearRampToValueAtTime(0.0001, t + dur);
      s.start(t);
      s.stop(t + dur + 0.02);
    } else s.start(t);
  }
  /** A saw bass (+ a sine an octave under) through a plucked low-pass; `driven` adds a soft clip. */
  private bass(out: AudioNode, t: number, midi: number, dur: number, g: number, cutoff: number, driven: boolean): void {
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(cutoff * 2.2, t);
    f.frequency.exponentialRampToValueAtTime(cutoff, t + Math.min(0.12, dur));
    f.connect(out);
    let into: AudioNode = f;
    if (driven) {
      const sh = this.c.createWaveShaper();
      sh.curve = driveCurve();
      sh.connect(f);
      into = sh;
    }
    this.osc(into, t, dur, "sawtooth", hz(midi), g * 0.6, 0.005);
    this.osc(out, t, dur, "sine", hz(midi - 12), g * 0.7, 0.005);
  }
  /** A slow two-note pad: three detuned saws per note through a soft low-pass. */
  private pad(out: AudioNode, t: number, m1: number, m2: number, dur: number, g: number, cutoff: number): void {
    const f = this.lowpass(out, cutoff);
    for (let d = -1; d <= 1; d++) {
      this.osc(f, t, dur, "sawtooth", hz(m1), g / 4.4, Math.min(1.2, dur * 0.3), d * 8.5, dur * 0.4);
      this.osc(f, t, dur, "sawtooth", hz(m2), g / 4.4, Math.min(1.2, dur * 0.3), d * 8.5, dur * 0.4);
    }
  }
  /** The extraction's D-major pad (four notes). */
  private pad4(out: AudioNode, t: number, dur: number, g: number, cutoff: number): void {
    const f = this.lowpass(out, cutoff);
    for (const m of EXTRACT_PAD) for (let d = -1; d <= 1; d++) this.osc(f, t, dur, "sawtooth", hz(m), g / 8.8, Math.min(1.2, dur * 0.3), d * 8.5, dur * 0.4);
  }
  private hat(out: AudioNode, t: number, g: number): void {
    const f = this.c.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    f.connect(out);
    const gn = this.c.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(g, t + 0.001);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    gn.connect(f);
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    s.connect(gn);
    s.start(t, (t * 7.31) % 0.4);
    s.stop(t + 0.07);
  }
  private lowpass(out: AudioNode, hzCut: number): BiquadFilterNode {
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 0.5;
    f.frequency.value = hzCut;
    f.connect(out);
    return f;
  }
  private osc(out: AudioNode, t: number, dur: number, type: OscillatorType, f: number, g: number, a: number, detune = 0, hold = 0): void {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    if (detune) o.detune.value = detune;
    const gn = this.c.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(g, t + a);
    if (hold > 0) gn.gain.setValueAtTime(g, t + a + hold);
    gn.gain.exponentialRampToValueAtTime(0.0001, Math.max(t + a + hold + 0.002, t + dur));
    o.connect(gn).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}
/** Each layer's level inside its track (MU1 as on the page). */
const WAVE_GAINS = [0.55, 0.6, 0.75, 0.6] as const;
const BOSS_GAINS = [0.5, 0.8, 0.7, 0.55] as const;
const BUILD_GAINS = [0.55, 0.4, 0.5] as const;
const EXTRACT_GAINS = [0.45, 0.5] as const;

let curve: Float32Array<ArrayBuffer> | null = null;
function driveCurve(): Float32Array<ArrayBuffer> {
  if (curve) return curve;
  curve = new Float32Array(512);
  const k = 1 + 0.4 * 10;
  for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k); }
  return curve;
}
const irs = new WeakMap<Ctx, AudioBuffer>();
/** A cheap stereo street reverb from decaying noise (made once per context). */
function roomIR(c: Ctx, len: number): AudioBuffer {
  let ir = irs.get(c);
  if (ir) return ir;
  const n = Math.floor(c.sampleRate * len);
  ir = c.createBuffer(2, n, c.sampleRate);
  let x = 2600;
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      x = (x * 1664525 + 1013904223) >>> 0;
      lp = lp * (0.3 + 0.6 * k) + ((x / 4294967296) * 2 - 1) * (0.7 - 0.6 * k);
      d[i] = lp * Math.pow(1 - k, 2.2) * 0.5;
    }
  }
  irs.set(c, ir);
  return ir;
}

// ---------------- the game's wiring ----------------
let engine: MusicEngine | null = null;
let engineCtx: BaseAudioContext | null = null;
let asked = false;
const clipBuffer = (id: string): AudioBuffer | null => getClip(id)?.buffer ?? null;
/** True when every music sample loaded (false while loading or after a failure: no music then). */
export function musicReady(): boolean {
  if (!clipsSettled(MUSIC_CLIP_IDS)) return false;
  for (const id of MUSIC_CLIP_IDS) if (!getClip(id)) return false;
  return true;
}
/**
 * Each frame from GameScene: the run's phase, the zombies alive, whether the Behemoth walks. Asks for the samples once
 * the audio runs; plays nothing until they all loaded. Returns true while MU1 plays (the boss track replaces 9.8's
 * procedural boss loop then).
 */
export function updateMusic(phase: RunPhase, alive: number, bossWalking: boolean): boolean {
  const c = audioContextIfRunning();
  if (!c) return engine !== null && engine.current !== "none";
  if (!asked) {
    asked = true;
    void loadClips(c, MUSIC_CLIP_IDS);
  }
  if (!musicReady()) return false;
  const bus = getBuses()?.music;
  if (!bus) return false;
  if (!engine || engineCtx !== c) {
    engine = new MusicEngine(c, bus, clipBuffer);
    engineCtx = c;
  }
  if (alive !== engine.alive) engine.setAlive(alive);
  engine.go(trackFor(phase, bossWalking));
  engine.pump();
  return engine.current !== "none";
}
/** The scene ends: the music fades out (the next run starts from its build). */
export function stopMusic(): void {
  engine?.stop(1);
  engine = null;
}
