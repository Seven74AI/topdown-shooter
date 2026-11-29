// Small WebAudio toolkit for the sound proposals (docs only, not game code). Every helper takes the context,
// the node to play into and a start time, so the same recipe plays live (AudioContext) and renders offline
// (OfflineAudioContext) for the level checks. Noise is a deterministic LCG (no Math.random) like the game's.
export type Ctx = BaseAudioContext;

const noiseCache = new WeakMap<Ctx, { white: AudioBuffer; brown: AudioBuffer; pink: AudioBuffer }>();
export function bufs(c: Ctx): { white: AudioBuffer; brown: AudioBuffer; pink: AudioBuffer } {
  let b = noiseCache.get(c);
  if (b) return b;
  const n = Math.floor(c.sampleRate * 2);
  const mk = () => c.createBuffer(1, n, c.sampleRate);
  const white = mk(), brown = mk(), pink = mk();
  const w = white.getChannelData(0), br = brown.getChannelData(0), pk = pink.getChannelData(0);
  let s = 12345, x = 0, b0 = 0, b1 = 0, b2 = 0;
  let pkPeak = 0, brPeak = 0;
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = (s / 4294967296) * 2 - 1;
    w[i] = v;
    x = x * 0.985 + v * 0.15; br[i] = x; brPeak = Math.max(brPeak, Math.abs(x));
    b0 = 0.99765 * b0 + v * 0.099; b1 = 0.963 * b1 + v * 0.2965; b2 = 0.57 * b2 + v * 1.0527;
    pk[i] = (b0 + b1 + b2 + v * 0.1848) * 0.2; pkPeak = Math.max(pkPeak, Math.abs(pk[i] as number));
  }
  for (let i = 0; i < n; i++) { br[i] = (br[i] as number) / brPeak; pk[i] = (pk[i] as number) / pkPeak; }
  b = { white, brown, pink };
  noiseCache.set(c, b);
  return b;
}

/** Deterministic random for recipes (each call site seeds its own). */
export function rng(seed: number): () => number {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
}

export interface Env { a?: number; hold?: number; curve?: "exp" | "lin" }
/** Attack to `peak` in `a` s, hold, then an exponential (or linear) fall to silence at t + dur. */
export function envelope(p: AudioParam, t: number, dur: number, peak: number, e: Env = {}): void {
  const a = e.a ?? 0.003, hold = e.hold ?? 0;
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, t + a);
  if (hold > 0) p.setValueAtTime(peak, t + a + hold);
  if (e.curve === "lin") p.linearRampToValueAtTime(0.0001, t + dur);
  else p.exponentialRampToValueAtTime(0.0001, Math.max(t + a + hold + 0.002, t + dur));
}

export function gain(c: Ctx, out: AudioNode, g = 1): GainNode {
  const n = c.createGain();
  n.gain.value = g;
  n.connect(out);
  return n;
}

export function panTo(c: Ctx, out: AudioNode, pan: number): AudioNode {
  if (!pan) return out;
  const p = c.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(out);
  return p;
}

export interface NoiseOpts extends Env {
  type?: BiquadFilterType; f?: number; f2?: number; q?: number; g?: number; buf?: "white" | "brown" | "pink"; rate?: number; offset?: number;
  /** A second filter in series (e.g. highpass + lowpass = band). */
  type2?: BiquadFilterType; fB?: number;
}
/** Filtered noise with a sweep from f to f2 and an envelope. */
export function noise(c: Ctx, out: AudioNode, t: number, dur: number, o: NoiseOpts = {}): void {
  const src = c.createBufferSource();
  src.buffer = bufs(c)[o.buf ?? "white"];
  src.loop = true;
  if (o.rate) src.playbackRate.value = o.rate;
  let head: AudioNode = src;
  if (o.type) {
    const f = c.createBiquadFilter();
    f.type = o.type;
    f.Q.value = o.q ?? 0.7;
    f.frequency.setValueAtTime(o.f ?? 1000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    head.connect(f); head = f;
  }
  if (o.type2) {
    const f = c.createBiquadFilter();
    f.type = o.type2; f.frequency.value = o.fB ?? 1000;
    head.connect(f); head = f;
  }
  const g = c.createGain();
  envelope(g.gain, t, dur, o.g ?? 0.5, o);
  head.connect(g).connect(out);
  src.start(t, o.offset ?? ((t * 7.31) % 1.9));
  src.stop(t + dur + 0.02);
}

export interface OscOpts extends Env {
  type?: OscillatorType; f: number; f2?: number; g?: number; detune?: number; vibHz?: number; vibDepth?: number;
  /** "exp" glide (default) or "lin". */
  glide?: "exp" | "lin"; glideS?: number;
}
export function osc(c: Ctx, out: AudioNode, t: number, dur: number, o: OscOpts): OscillatorNode {
  const n = c.createOscillator();
  n.type = o.type ?? "sine";
  n.frequency.setValueAtTime(o.f, t);
  if (o.f2) {
    const end = t + (o.glideS ?? dur);
    if (o.glide === "lin") n.frequency.linearRampToValueAtTime(o.f2, end);
    else n.frequency.exponentialRampToValueAtTime(o.f2, end);
  }
  if (o.detune) n.detune.value = o.detune;
  if (o.vibHz) {
    const l = c.createOscillator(); l.frequency.value = o.vibHz;
    const lg = c.createGain(); lg.gain.value = o.vibDepth ?? 10;
    l.connect(lg).connect(n.frequency); l.start(t); l.stop(t + dur + 0.02);
  }
  const g = c.createGain();
  envelope(g.gain, t, dur, o.g ?? 0.5, o);
  n.connect(g).connect(out);
  n.start(t); n.stop(t + dur + 0.02);
  return n;
}

export function filter(c: Ctx, out: AudioNode, type: BiquadFilterType, f: number, q = 0.7, gainDb = 0): BiquadFilterNode {
  const n = c.createBiquadFilter();
  n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gainDb;
  n.connect(out);
  return n;
}

const curves = new Map<number, Float32Array>();
/** Soft saturation (tanh) of strength k (0 = clean). */
export function drive(c: Ctx, out: AudioNode, k: number): AudioNode {
  if (k <= 0) return out;
  let cur = curves.get(k);
  if (!cur) {
    cur = new Float32Array(1024);
    const kk = 1 + k * 8;
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; cur[i] = Math.tanh(kk * x) / Math.tanh(kk); }
    curves.set(k, cur);
  }
  const s = c.createWaveShaper();
  s.curve = cur as Float32Array<ArrayBuffer>;
  s.oversample = "2x";
  s.connect(out);
  return s;
}

/** A feedback echo (a wall slap or a city echo): returns the input node. */
export function echo(c: Ctx, out: AudioNode, delayS: number, fb: number, lpHz: number, wet: number, durS: number, t: number): AudioNode {
  const inp = c.createGain();
  const d = c.createDelay(2); d.delayTime.value = delayS;
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lpHz;
  const g = c.createGain(); g.gain.value = fb;
  const w = c.createGain();
  w.gain.setValueAtTime(wet, t);
  w.gain.setValueAtTime(wet, t + durS);
  w.gain.linearRampToValueAtTime(0, t + durS + 0.3);
  inp.connect(d); d.connect(f); f.connect(g); g.connect(d); f.connect(w); w.connect(out);
  return inp;
}

const irCache = new WeakMap<Ctx, Map<number, AudioBuffer>>();
/** A cheap stereo room/street reverb from decaying noise (len s). */
export function reverb(c: Ctx, out: AudioNode, len: number, wet: number): AudioNode {
  let m = irCache.get(c);
  if (!m) { m = new Map(); irCache.set(c, m); }
  let ir = m.get(len);
  if (!ir) {
    const n = Math.floor(c.sampleRate * len);
    ir = c.createBuffer(2, n, c.sampleRate);
    const r = rng(Math.round(len * 1000));
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        lp = lp * (0.3 + 0.6 * k) + (r() * 2 - 1) * (0.7 - 0.6 * k);
        d[i] = lp * Math.pow(1 - k, 2.2) * 0.5;
      }
    }
    m.set(len, ir);
  }
  const cv = c.createConvolver();
  cv.normalize = true;
  cv.buffer = ir;
  const w = c.createGain(); w.gain.value = wet;
  cv.connect(w).connect(out);
  return cv;
}

/** A short metallic tick: a noise click and two inharmonic partials (gun parts, latches, pins). */
export function metal(c: Ctx, out: AudioNode, t: number, f: number, g: number, ringS = 0.05): void {
  noise(c, out, t, 0.012, { type: "highpass", f: Math.min(9000, f * 1.6), g: g * 0.9, a: 0.0005 });
  osc(c, out, t, ringS, { f, g: g * 0.35, a: 0.0005 });
  osc(c, out, t, ringS * 0.7, { f: f * 2.76, g: g * 0.2, a: 0.0005 });
}
/** A sliding scrape (a magazine in a well, a bolt travel). */
export function slide(c: Ctx, out: AudioNode, t: number, dur: number, f: number, f2: number, g: number): void {
  noise(c, out, t, dur, { type: "bandpass", f, f2, q: 3, g, a: dur * 0.3, curve: "lin" });
}
/** A dull body knock (a magazine seating, a crate landing). */
export function thunk(c: Ctx, out: AudioNode, t: number, f: number, g: number, dur = 0.08): void {
  osc(c, out, t, dur, { f: f * 1.6, f2: f * 0.7, g: g * 0.8, a: 0.001 });
  noise(c, out, t, dur * 0.6, { type: "lowpass", f: f * 6, g: g * 0.6, a: 0.0008 });
}
