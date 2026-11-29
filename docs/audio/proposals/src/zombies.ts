// Section C (Story 9.10): zombies, the Behemoth and the special events.
// ZS1 "Throats and flesh": every creature is a synthesized voice (a buzzing throat through vowel formants,
//   jitter, rasp) plus body sounds; warnings rely on frequency slots (crowd low, warnings 1–4 kHz) and ducking.
// ZS2 "Throats + a tell": ZS1 plus one short, bright "tell" layer at the start of every warning cue
//   (a bone crack, a gas whistle, a bubbling ping), still organic, placed in the 2–5 kHz band nothing else uses.
import { drive, envelope, gain, metal, noise, osc, rng, thunk, type Ctx } from "./dsp";

type F3 = [number, number, number];
const V: Record<string, F3> = { uh: [600, 1040, 2250], oh: [450, 800, 2830], aa: [730, 1090, 2440], ee: [300, 2290, 3010], er: [490, 1350, 1690], eh: [530, 1840, 2480] };

interface VoiceOpts {
  f0: number; f0b?: number; f0Peak?: number; peakAt?: number;
  from: F3; to?: F3; rasp?: number; drive?: number; fry?: number; fryHz?: number; g?: number; a?: number; hold?: number; sub?: number; seed?: number; formantShift?: number;
}
/** A throat: a sawtooth + noise source, three formant bands (vowel from → to), jitter, creak (fry) and drive. */
export function throat(c: Ctx, out: AudioNode, t: number, dur: number, o: VoiceOpts): void {
  const r = rng(o.seed ?? 1);
  const env = c.createGain();
  env.connect(out);
  envelope(env.gain, t, dur, o.g ?? 0.6, { a: o.a ?? dur * 0.18, hold: o.hold ?? 0 });
  const dr = drive(c, env, o.drive ?? 0.3);
  const sum = gain(c, dr, 1);
  const fs = o.formantShift ?? 1;
  const to = o.to ?? o.from;
  const bands: AudioNode[] = [];
  for (let i = 0; i < 3; i++) {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass"; bp.Q.value = [5, 7, 9][i] as number;
    bp.frequency.setValueAtTime((o.from[i] as number) * fs, t);
    bp.frequency.linearRampToValueAtTime((to[i] as number) * fs, t + dur);
    const g = c.createGain(); g.gain.value = [1, 0.55, 0.3][i] as number;
    bp.connect(g).connect(sum);
    bands.push(bp);
  }
  const fry = c.createGain(); fry.gain.value = 1 - (o.fry ?? 0.35) * 0.5;
  for (const b of bands) fry.connect(b);
  const s = c.createOscillator(); s.type = "sawtooth";
  s.frequency.setValueAtTime(o.f0, t);
  if (o.f0Peak) { s.frequency.exponentialRampToValueAtTime(o.f0Peak, t + (o.peakAt ?? dur * 0.2)); }
  s.frequency.exponentialRampToValueAtTime(o.f0b ?? o.f0 * 0.85, t + dur);
  // jitter: two detuned slow LFOs on pitch
  for (const [hz, d] of [[5.3 + r() * 2, 0.035], [11.7 + r() * 3, 0.02]] as [number, number][]) {
    const l = c.createOscillator(); l.frequency.value = hz; const lg = c.createGain(); lg.gain.value = o.f0 * d;
    l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + dur + 0.05);
  }
  const sg = c.createGain(); sg.gain.value = 0.6; s.connect(sg).connect(fry);
  s.start(t); s.stop(t + dur + 0.05);
  // creak: amplitude flutter
  const fl = c.createOscillator(); fl.type = "square"; fl.frequency.value = o.fryHz ?? 26 + r() * 8;
  const flg = c.createGain(); flg.gain.value = (o.fry ?? 0.35) * 0.5; fl.connect(flg).connect(fry.gain); fl.start(t); fl.stop(t + dur + 0.05);
  if (o.rasp) noise(c, fry, t, dur + 0.02, { g: o.rasp, a: 0.01, hold: dur - 0.03, curve: "lin" });
  if (o.sub) osc(c, env, t, dur, { type: "square", f: o.f0 * 0.5, f2: (o.f0b ?? o.f0 * 0.85) * 0.5, g: o.sub * 0.25, a: dur * 0.2, hold: dur * 0.4 });
}

function bubbles(c: Ctx, out: AudioNode, t: number, dur: number, n: number, lo: number, hi: number, g: number, seed: number, rising = true): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const k = rising ? Math.sqrt(r()) : r();
    const at = t + k * dur;
    const f = lo + (hi - lo) * (rising ? k * 0.6 + r() * 0.4 : r());
    osc(c, out, at, 0.025 + r() * 0.03, { f, f2: f * 1.8, g: g * (0.4 + 0.6 * (rising ? k : 1)), a: 0.002 });
  }
}
function footfall(c: Ctx, out: AudioNode, t: number, g: number, hz = 45): void {
  osc(c, out, t, 0.35, { f: hz * 1.5, f2: hz * 0.6, g, a: 0.004 });
  noise(c, out, t, 0.3, { type: "lowpass", f: 260, g: g * 0.9, a: 0.004, buf: "brown" });
  noise(c, out, t + 0.01, 0.08, { type: "bandpass", f: 1500, q: 1, g: g * 0.15, a: 0.001 });
}
function debris(c: Ctx, out: AudioNode, t: number, dur: number, n: number, g: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) noise(c, out, t + r() * dur, 0.015 + r() * 0.03, { type: "bandpass", f: 1200 + r() * 3500, q: 2, g: g * (0.4 + r() * 0.6), a: 0.0005 });
}
function bigThud(c: Ctx, out: AudioNode, t: number, g: number): void {
  const d = drive(c, out, 0.5);
  osc(c, d, t, 0.9, { f: 70, f2: 24, g: g, a: 0.003 });
  noise(c, d, t, 1.0, { type: "lowpass", f: 400, f2: 90, g: g, a: 0.003, buf: "brown" });
  noise(c, d, t, 0.05, { type: "highpass", f: 1500, g: g * 0.5, a: 0.0005 });
  noise(c, d, t + 0.01, 0.35, { type: "bandpass", f: 900, f2: 300, q: 0.8, g: g * 0.5, a: 0.002 });
  debris(c, out, t + 0.08, 1.0, 22, g * 0.25, 31);
}
function hiss(c: Ctx, out: AudioNode, t: number, dur: number, g: number, f = 3500): void {
  noise(c, out, t, dur, { type: "highpass", f, g, a: 0.02, hold: dur * 0.5 });
}
function tellCrack(c: Ctx, out: AudioNode, t: number, g: number): void {
  noise(c, out, t, 0.02, { type: "bandpass", f: 3200, q: 3, g, a: 0.0005 });
  metal(c, out, t + 0.004, 1700, g * 0.6, 0.03);
  noise(c, out, t + 0.03, 0.02, { type: "bandpass", f: 2600, q: 3, g: g * 0.7, a: 0.0005 });
}

export type ZRec = (c: Ctx, out: AudioNode, t: number, tell: boolean, seed: number) => void;
export interface ZSound { id: string; group: "Zombies" | "Behemoth" | "Events"; label: string; durS: number; warn: boolean; what: string; tellWhat?: string; rec: ZRec }

export const walker: ZRec = (c, o, t, _tell, seed) => {
  const r = rng(seed * 7 + 3);
  const dur = 0.9 + r() * 0.7;
  const f0 = 70 + r() * 38;
  throat(c, o, t, dur, { f0, f0b: f0 * (0.8 + r() * 0.1), from: V.uh as F3, to: (r() < 0.5 ? V.oh : V.er) as F3, rasp: 0.35, drive: 0.3, fry: 0.5, g: 0.5, a: dur * 0.35, seed, formantShift: 0.9 + r() * 0.2 });
};
export const runner: ZRec = (c, o, t, tell, seed) => {
  if (tell) { noise(c, o, t, 0.06, { type: "bandpass", f: 3400, q: 2, g: 0.6, a: 0.004 }); }
  throat(c, o, t + (tell ? 0.03 : 0), 0.5, { f0: 380, f0Peak: 860, peakAt: 0.08, f0b: 300, from: V.aa as F3, to: V.ee as F3, rasp: 0.9, drive: 0.65, fry: 0.2, g: 0.7, a: 0.03, seed, formantShift: 1.15 });
  noise(c, o, t, 0.45, { type: "bandpass", f: 2600, f2: 1400, q: 1.5, g: 0.25, a: 0.03 });
};
export const crawler: ZRec = (c, o, t, tell, seed) => {
  const r = rng(seed);
  for (let i = 0; i < 3; i++) noise(c, o, t + i * 0.28, 0.22, { type: "bandpass", f: 900 + r() * 400, f2: 600, q: 2, g: 0.45, a: 0.08 }); // body drags
  throat(c, o, t + 0.1, 0.75, { f0: 55, f0b: 48, from: V.er as F3, to: V.uh as F3, rasp: 0.7, drive: 0.4, fry: 0.7, fryHz: 18, g: 0.45, a: 0.2, seed });
  if (tell) for (let i = 0; i < 4; i++) noise(c, o, t + i * 0.2, 0.06, { type: "bandpass", f: 4200, q: 4, g: 0.35, a: 0.01 }); // nails on asphalt
};
const spitter: ZRec = (c, o, t, tell, seed) => {
  throat(c, o, t, 0.6, { f0: 88, f0b: 130, from: V.oh as F3, to: V.uh as F3, rasp: 0.3, drive: 0.35, fry: 0.85, fryHz: 17, g: 0.55, a: 0.4, seed });
  bubbles(c, o, t, 0.58, 22, 220, 800, 0.35, seed + 1);
  if (tell) bubbles(c, o, t, 0.58, 10, 1500, 2600, 0.3, seed + 2);
};
const spit: ZRec = (c, o, t) => {
  noise(c, o, t, 0.05, { type: "bandpass", f: 1300, q: 1.5, g: 0.7, a: 0.002 });
  osc(c, o, t, 0.06, { f: 260, f2: 120, g: 0.4, a: 0.002 });
  noise(c, o, t + 0.04, 0.25, { type: "bandpass", f: 2200, f2: 600, q: 2, g: 0.35, a: 0.01 });
};
const bloaterSwell: ZRec = (c, o, t, tell, seed) => {
  throat(c, o, t, 1.0, { f0: 52, f0b: 96, from: V.uh as F3, to: V.aa as F3, rasp: 0.25, drive: 0.35, fry: 0.6, g: 0.55, a: 0.7, seed });
  // skin stretch: a slow creak speeding up
  const cr = c.createOscillator(); cr.type = "sawtooth"; cr.frequency.setValueAtTime(14, t); cr.frequency.exponentialRampToValueAtTime(45, t + 1);
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500; bp.Q.value = 3;
  const g = c.createGain(); envelope(g.gain, t, 1, 0.5, { a: 0.8 }); cr.connect(bp).connect(g).connect(o); cr.start(t); cr.stop(t + 1.02);
  bubbles(c, o, t, 0.95, 26, 120, 500, 0.3, seed + 5);
  if (tell) noise(c, o, t, 1.0, { type: "bandpass", f: 1100, f2: 3800, q: 14, g: 0.6, a: 0.8 }); // gas whistle through the skin
};
const bloaterBlast: ZRec = (c, o, t, _tell, seed) => {
  const d = drive(c, o, 0.4);
  osc(c, d, t, 0.35, { f: 90, f2: 35, g: 0.8, a: 0.002 });
  noise(c, d, t, 0.4, { type: "lowpass", f: 500, f2: 120, g: 0.9, a: 0.002, buf: "brown" });
  const r = rng(seed);
  for (let i = 0; i < 18; i++) noise(c, o, t + 0.03 + r() * 0.45, 0.03 + r() * 0.05, { type: "bandpass", f: 500 + r() * 1800, q: 2, g: 0.25 + r() * 0.2, a: 0.002 }); // splatter
  hiss(c, o, t + 0.05, 0.8, 0.25, 2500);
};
const bruteRoar: ZRec = (c, o, t, tell, seed) => {
  if (tell) tellCrack(c, o, t, 0.6);
  throat(c, o, t, 1.3, { f0: 82, f0Peak: 95, peakAt: 0.25, f0b: 58, from: V.aa as F3, to: V.uh as F3, rasp: 0.55, drive: 0.85, fry: 0.45, g: 0.75, a: 0.12, sub: 1, seed, formantShift: 0.8 });
};
const bruteWindup: ZRec = (c, o, t, tell, seed) => {
  // 0.5 s: a sharp inhale and a rising grunt, then the hit lands at exactly 0.5 s
  noise(c, o, t, 0.3, { type: "bandpass", f: 500, f2: 1500, q: 2, g: 0.45, a: 0.25, curve: "lin" });
  throat(c, o, t + 0.28, 0.22, { f0: 72, f0b: 120, from: V.uh as F3, to: V.aa as F3, rasp: 0.5, drive: 0.8, fry: 0.3, g: 0.75, a: 0.05, hold: 0.12, sub: 1, seed, formantShift: 0.8 });
  if (tell) { tellCrack(c, o, t, 0.7); noise(c, o, t + 0.05, 0.45, { type: "bandpass", f: 600, f2: 2400, q: 8, g: 0.5, a: 0.4, curve: "lin" }); }
  thunk(c, o, t + 0.5, 90, 0.9, 0.2); noise(c, o, t + 0.5, 0.1, { type: "bandpass", f: 700, q: 1, g: 0.6, a: 0.001 });
};

// Behemoth (balance: warning 4 s, slam telegraph 1.2 s, charge telegraph 1.0 s, throw lift 1.0 s)
const bossWarning: ZRec = (c, o, t, tell, seed) => {
  const steps = [0, 0.95, 1.8, 2.5, 3.1, 3.6];
  steps.forEach((s, i) => footfall(c, o, t + s, 0.25 + i * 0.13, 40));
  throat(c, o, t + 0.5, 3.5, { f0: 42, f0b: 50, from: V.oh as F3, to: V.aa as F3, rasp: 0.3, drive: 0.6, fry: 0.6, fryHz: 14, g: 0.45, a: 3, seed, formantShift: 0.6, sub: 1 });
  debris(c, o, t + 1.8, 2.2, 18, 0.18, seed);
  if (tell) for (let i = 0; i < 4; i++) noise(c, o, t + steps[i + 2]! + 0.02, 0.05, { type: "bandpass", f: 2800, q: 3, g: 0.35, a: 0.002 }); // glass rattling with each step
};
const bossSlam: ZRec = (c, o, t, tell, seed) => {
  throat(c, o, t, 1.15, { f0: 48, f0b: 78, from: V.uh as F3, to: V.aa as F3, rasp: 0.4, drive: 0.7, fry: 0.4, g: 0.55, a: 0.9, seed, formantShift: 0.65, sub: 1 });
  noise(c, o, t, 1.15, { type: "bandpass", f: 200, f2: 900, q: 1, g: 0.35, a: 1.0, curve: "lin" }); // arms coming up
  if (tell) { tellCrack(c, o, t, 0.6); noise(c, o, t + 0.2, 1.0, { type: "bandpass", f: 900, f2: 3000, q: 9, g: 0.4, a: 0.95, curve: "lin" }); }
  bigThud(c, o, t + 1.2, 0.95);
};
const bossCharge: ZRec = (c, o, t, tell, seed) => {
  for (const s of [0, 0.45]) { noise(c, o, t + s, 0.35, { type: "bandpass", f: 380, f2: 180, q: 1.5, g: 0.6, a: 0.05, buf: "pink" }); debris(c, o, t + s, 0.35, 8, 0.2, seed + s * 10); }
  noise(c, o, t + 0.8, 0.15, { type: "bandpass", f: 900, q: 1.2, g: 0.6, a: 0.01 }); // snort
  if (tell) { tellCrack(c, o, t, 0.55); tellCrack(c, o, t + 0.45, 0.55); }
  for (let i = 0; i < 6; i++) footfall(c, o, t + 1.0 + i * 0.12, 0.4 + i * 0.06, 50);
  throat(c, o, t + 1.0, 0.7, { f0: 60, f0b: 48, from: V.aa as F3, rasp: 0.5, drive: 0.8, g: 0.5, a: 0.1, seed, formantShift: 0.7, sub: 1 });
  bigThud(c, o, t + 1.75, 0.9);
  metal(c, o, t + 1.76, 700, 0.5, 0.3); // a car crumples
};
const bossThrow: ZRec = (c, o, t, tell, seed) => {
  const r = rng(seed);
  for (let i = 0; i < 30; i++) { const k = r(); noise(c, o, t + k * 1.0, 0.03 + r() * 0.05, { type: "bandpass", f: 300 + r() * 1200, q: 1.5, g: 0.2 + k * 0.35, a: 0.002 }); } // concrete tearing
  throat(c, o, t + 0.2, 0.8, { f0: 45, f0b: 70, from: V.uh as F3, to: V.aa as F3, rasp: 0.4, drive: 0.7, g: 0.45, a: 0.6, seed, formantShift: 0.65, sub: 1 });
  if (tell) { tellCrack(c, o, t, 0.6); tellCrack(c, o, t + 0.5, 0.5); }
  noise(c, o, t + 1.0, 0.6, { type: "bandpass", f: 300, f2: 120, q: 1.2, g: 0.5, a: 0.3 }); // the chunk flies
  bigThud(c, o, t + 1.6, 0.85);
};
const bossEnrage: ZRec = (c, o, t, tell, seed) => {
  if (tell) tellCrack(c, o, t, 0.7);
  throat(c, o, t, 1.8, { f0: 62, f0Peak: 80, peakAt: 0.3, f0b: 44, from: V.aa as F3, to: V.oh as F3, rasp: 0.6, drive: 0.95, fry: 0.4, g: 0.7, a: 0.1, sub: 1, seed, formantShift: 0.6 });
  throat(c, o, t + 0.05, 1.7, { f0: 93, f0b: 66, from: V.aa as F3, to: V.uh as F3, rasp: 0.4, drive: 0.9, g: 0.4, a: 0.15, seed: seed + 1, formantShift: 0.75 });
};

// events
const carAlarm: ZRec = (c, o, t, tell) => {
  // arming chirp, then a real cycling alarm: 1 s of whoop sweeps then 1 s of fast yelp
  osc(c, o, t, 0.08, { type: "square", f: 2000, g: 0.3, a: 0.003 }); osc(c, o, t + 0.16, 0.08, { type: "square", f: 2000, g: 0.3, a: 0.003 });
  if (tell) metal(c, o, t, 3500, 0.3, 0.04);
  const s = c.createOscillator(); s.type = "sawtooth";
  const a = t + 0.6;
  for (let i = 0; i < 4; i++) { s.frequency.setValueAtTime(700, a + i * 0.25); s.frequency.linearRampToValueAtTime(1500, a + i * 0.25 + 0.24); }
  for (let i = 0; i < 10; i++) { s.frequency.setValueAtTime(i % 2 ? 1300 : 900, a + 1 + i * 0.1); }
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3000;
  const g = c.createGain(); envelope(g.gain, a, 2, 0.22, { a: 0.01, hold: 1.95, curve: "lin" });
  s.connect(lp).connect(g).connect(o); s.start(a); s.stop(a + 2.05);
};
const stampede: ZRec = (c, o, t, tell, seed) => {
  const r = rng(seed);
  for (let i = 0; i < 70; i++) { const k = Math.sqrt(r()); footfall(c, o, t + k * 3, 0.05 + k * 0.22, 50 + r() * 30); } // hundreds of feet, nearer
  noise(c, o, t, 3, { type: "lowpass", f: 120, f2: 300, g: 0.6, a: 2.6, buf: "brown" });
  for (let i = 0; i < 6; i++) walker(c, o, t + 1.2 + r() * 1.6, false, seed + i);
  if (tell) for (let i = 0; i < 3; i++) runner(c, o, t + 1.5 + i * 0.5, false, seed + 20 + i);
};
const gasLeak: ZRec = (c, o, t, tell) => {
  metal(c, o, t, 600, 0.7, 0.2); thunk(c, o, t, 200, 0.5);
  const f = c.createGain(); f.connect(o);
  noise(c, f, t + 0.02, 2.8, { type: "highpass", f: 2500, g: 0.45, a: 0.02, hold: 2 });
  noise(c, f, t + 0.02, 2.8, { type: "bandpass", f: 800, q: 1, g: 0.25, a: 0.02, hold: 2, buf: "pink" });
  if (tell) noise(c, o, t + 0.02, 2.8, { type: "bandpass", f: 3600, q: 18, g: 0.45, a: 0.3, hold: 2 }); // pressure whistle
};
const flare: ZRec = (c, o, t, tell, seed) => {
  noise(c, o, t, 0.04, { type: "bandpass", f: 1200, q: 1, g: 0.7, a: 0.001 }); osc(c, o, t, 0.05, { f: 400, f2: 150, g: 0.4 });
  noise(c, o, t + 0.05, 1.6, { type: "bandpass", f: 3000, q: 0.6, g: 0.35, a: 0.05, hold: 1 });
  debris(c, o, t + 0.1, 1.4, 30, 0.12, seed); // sputter
  if (tell) noise(c, o, t, 0.5, { type: "bandpass", f: 1500, f2: 3500, q: 12, g: 0.4, a: 0.05 }); // rising whistle
};
const crateLand: ZRec = (c, o, t, tell) => {
  noise(c, o, t, 0.25, { type: "bandpass", f: 400, f2: 1400, q: 1, g: 0.25, a: 0.2 }); // falling air
  thunk(c, o, t + 0.25, 110, 1, 0.25); noise(c, o, t + 0.25, 0.2, { type: "bandpass", f: 600, q: 1, g: 0.5, a: 0.001 });
  metal(c, o, t + 0.27, 1100, 0.35, 0.12); metal(c, o, t + 0.33, 1500, 0.2, 0.08);
  if (tell) for (let i = 0; i < 2; i++) osc(c, o, t + 0.6 + i * 0.25, 0.1, { type: "square", f: 2400, g: 0.18, a: 0.003 }); // beacon chirps
};
const powerDown: ZRec = (c, o, t, tell) => {
  thunk(c, o, t, 70, 1, 0.4); metal(c, o, t, 500, 0.4, 0.15);
  for (const [h, gg] of [[60, 0.35], [120, 0.25], [180, 0.15]] as [number, number][]) osc(c, o, t, 1.8, { type: "sawtooth", f: h, f2: h * 0.35, g: gg * 0.5, a: 0.01 });
  noise(c, o, t + 0.05, 0.3, { type: "highpass", f: 4000, g: 0.2, a: 0.01 });
  if (tell) osc(c, o, t, 1.2, { f: 2200, f2: 400, g: 0.2, a: 0.01 }); // falling power-down tone
};
const survivorHelp: ZRec = (c, o, t, tell, seed) => {
  // a far shout "heelp!" twice: a human throat (pitch ~200 Hz), vowel eh → oh, with a street echo
  for (const s of [0, 0.75]) throat(c, o, t + s, 0.5, { f0: 210, f0Peak: 260, peakAt: 0.1, f0b: 170, from: V.eh as F3, to: V.oh as F3, rasp: 0.15, drive: 0.25, fry: 0.05, g: 0.55, a: 0.05, seed: seed + s * 10 });
  if (tell) for (const s of [0, 0.75]) osc(c, o, t + s, 0.35, { f: 2400, f2: 2900, g: 0.15, a: 0.03 }); // a whistle
};
const survivorSaved: ZRec = (c, o, t, tell, seed) => {
  throat(c, o, t, 0.7, { f0: 190, f0b: 140, from: V.aa as F3, to: V.uh as F3, rasp: 0.25, drive: 0.1, fry: 0.1, g: 0.35, a: 0.1, seed }); // a relieved "aah"
  osc(c, o, t + 0.1, 0.5, { type: "triangle", f: 784, g: 0.18, a: 0.01 }); osc(c, o, t + 0.28, 0.6, { type: "triangle", f: 1046, g: 0.18, a: 0.01 });
  if (tell) osc(c, o, t + 0.45, 0.6, { type: "triangle", f: 1568, g: 0.14, a: 0.01 });
};

export const ZOMBIE_SOUNDS: ZSound[] = [
  { id: "walker", group: "Zombies", label: "Walker groan", durS: 1.8, warn: false, what: "3 different walkers (pitch 70–108 Hz each)", rec: (c, o, t, tell) => { walker(c, o, t, tell, 1); walker(c, o, t + 0.5, tell, 2); walker(c, o, t + 1.0, tell, 3); } },
  { id: "runner", group: "Zombies", label: "Runner shriek", durS: 0.7, warn: true, what: "a scream rising to 860 Hz in 0.08 s", tellWhat: "a sharp breath click in front", rec: runner },
  { id: "crawler", group: "Zombies", label: "Crawler", durS: 1.0, warn: false, what: "a body dragged on asphalt + a low wet rasp", tellWhat: "nails scraping", rec: crawler },
  { id: "spitter", group: "Zombies", label: "Spitter gurgle (0.6 s windup)", durS: 0.9, warn: true, what: "a gargling throat filling with bubbles, then the spit", tellWhat: "high bubbling pings", rec: (c, o, t, tell, s) => { spitter(c, o, t, tell, s); spit(c, o, t + 0.6, tell, s); } },
  { id: "bloater_swell", group: "Zombies", label: "Bloater swelling (1 s fuse)", durS: 1.1, warn: true, what: "a groan rising, skin creaking faster, bubbles", tellWhat: "gas whistling through the skin", rec: bloaterSwell },
  { id: "bloater_blast", group: "Zombies", label: "Bloater blast", durS: 1.0, warn: false, what: "a wet boom, splatter, gas hiss", rec: bloaterBlast },
  { id: "brute_roar", group: "Zombies", label: "Brute roar", durS: 1.4, warn: true, what: "a huge low roar (82 → 58 Hz)", tellWhat: "a bone crack in front", rec: bruteRoar },
  { id: "brute_windup", group: "Zombies", label: "Brute wind-up 0.5 s → hit", durS: 0.9, warn: true, what: "inhale + rising grunt; the hit lands at 0.5 s", tellWhat: "a knuckle crack + a rising grind that ends on the hit", rec: bruteWindup },
  { id: "boss_warning", group: "Behemoth", label: "Arrival warning (4 s)", durS: 4.3, warn: true, what: "giant footsteps getting nearer + a growl", tellWhat: "glass rattling with each step", rec: bossWarning },
  { id: "boss_slam", group: "Behemoth", label: "Slam: 1.2 s telegraph → hit", durS: 2.5, warn: true, what: "a straining growl as the arms rise, then the ground slam", tellWhat: "a rising grind that ends on the slam", rec: bossSlam },
  { id: "boss_charge", group: "Behemoth", label: "Charge: 1.0 s telegraph → rush → crash", durS: 3.0, warn: true, what: "two hoof scrapes + a snort, the rush, a car crumpled", tellWhat: "a crack on each scrape", rec: bossCharge },
  { id: "boss_throw", group: "Behemoth", label: "Throw: 1.0 s lift → impact", durS: 2.8, warn: true, what: "concrete tearing loose, the chunk flies, lands", tellWhat: "two cracks while it tears", rec: bossThrow },
  { id: "boss_enrage", group: "Behemoth", label: "Enrage roar", durS: 2.0, warn: true, what: "two throats roaring together", tellWhat: "a crack in front", rec: bossEnrage },
  { id: "car_alarm", group: "Events", label: "Car alarm (armed → going off)", durS: 2.8, warn: true, what: "arming chirp, then a real whoop/yelp alarm", tellWhat: "a key-fob click", rec: carAlarm },
  { id: "stampede", group: "Events", label: "Stampede warning (3 s)", durS: 3.4, warn: true, what: "hundreds of feet coming nearer + groans", tellWhat: "runner shrieks in the crowd", rec: stampede },
  { id: "gas_leak", group: "Events", label: "Gas leak", durS: 3.0, warn: true, what: "a pipe bursts, a pressurised hiss", tellWhat: "a pressure whistle", rec: gasLeak },
  { id: "flare", group: "Events", label: "Supply flare", durS: 1.8, warn: false, what: "pop + sputtering fizz", tellWhat: "a rising whistle", rec: flare },
  { id: "crate_land", group: "Events", label: "Crate lands", durS: 1.2, warn: false, what: "falling air, a heavy wooden-metal thud", tellWhat: "two beacon chirps", rec: crateLand },
  { id: "power_down", group: "Events", label: "Power fails", durS: 2.0, warn: true, what: "a breaker clunk, the hum dying", tellWhat: "a falling power-down tone", rec: powerDown },
  { id: "survivor_help", group: "Events", label: "Survivor calls for help", durS: 1.5, warn: false, what: "a far shout, twice", tellWhat: "a whistle", rec: survivorHelp },
  { id: "survivor_saved", group: "Events", label: "Survivor saved", durS: 1.2, warn: false, what: "a relieved \"aah\" + a two-note chime", tellWhat: "a third, higher note", rec: survivorSaved },
];
