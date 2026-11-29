// Section A (Story 9.8): stage ambience takes + rain beds, synthesized like the game's ambience.ts: pure code
// writing seamless loops (here stereo, 12 s at 22.05 kHz), normalized to a loudness target. Deterministic.
export const SR = 22050;
export const LOOP_S = 12;
const N = SR * LOOP_S;
const FOLD = Math.round(0.5 * SR);
const TAU = Math.PI * 2;

export type Stage = "evening" | "panic" | "breakdown" | "ruins" | "collapse" | "collapse_ash";
export type Take = "AM1" | "AM2" | "AM3";
export type Rain = "RN1" | "RN2";

interface St { L: Float32Array; R: Float32Array }
const mk = (): St => ({ L: new Float32Array(N), R: new Float32Array(N) });

function rng(seed: number): () => number {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
}
class Bq {
  private b0 = 0; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(private type: "lp" | "hp" | "bp", f: number, private q = 0.707) { this.set(f); }
  set(f: number): void {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * this.q);
    let b0, b1, b2;
    if (this.type === "lp") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (this.type === "hp") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * cs) / a0; this.a2 = (1 - al) / a0;
  }
  p(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
const panL = (p: number) => Math.cos(((p + 1) / 4) * Math.PI);
const panR = (p: number) => Math.sin(((p + 1) / 4) * Math.PI);
/** Adds one sample at index i (wrapping round the loop), panned. */
function put(s: St, i: number, v: number, pan: number): void {
  const k = ((i % N) + N) % N;
  s.L[k] = (s.L[k] as number) + v * panL(pan);
  s.R[k] = (s.R[k] as number) + v * panR(pan);
}
/** A continuous bed: gen(i, t) → [l, r] for N + FOLD samples, the tail folded into the head (equal power). */
function bed(s: St, gen: (t: number) => [number, number]): void {
  const tl = new Float32Array(FOLD), tr = new Float32Array(FOLD);
  for (let i = 0; i < N + FOLD; i++) {
    const [l, r] = gen(i / SR);
    if (i < FOLD) { const k = Math.sqrt(i / FOLD); s.L[i] = (s.L[i] as number) + l * k; s.R[i] = (s.R[i] as number) + r * k; }
    else if (i < N) { s.L[i] = (s.L[i] as number) + l; s.R[i] = (s.R[i] as number) + r; }
    else { tl[i - N] = l; tr[i - N] = r; }
  }
  for (let i = 0; i < FOLD; i++) { const k = Math.sqrt(1 - i / FOLD); s.L[i] = (s.L[i] as number) + (tl[i] as number) * k; s.R[i] = (s.R[i] as number) + (tr[i] as number) * k; }
}
/** A one-shot event of `dur` s at `at` s, panned (constant or a function of local time). */
function ev(s: St, at: number, dur: number, pan: number | ((u: number) => number), fn: (u: number) => number): void {
  const i0 = Math.round(at * SR), n = Math.round(dur * SR);
  for (let j = 0; j < n; j++) { const u = j / SR; put(s, i0 + j, fn(u), typeof pan === "number" ? pan : pan(u)); }
}
const bump = (t: number, at: number, w: number) => Math.exp(-(((t - at) / w) ** 2));
/** Circular bump (for events that wrap the loop point). */
const cbump = (t: number, at: number, w: number) => { let d = Math.abs(t - at) % LOOP_S; d = Math.min(d, LOOP_S - d); return Math.exp(-((d / w) ** 2)); };

// ---------- layers ----------
function noiseSrc(seed: number) { const r = rng(seed); return () => r() * 2 - 1; }
function traffic(s: St, g: number, far: number, seed: number, passes: number[]): void {
  const nl = noiseSrc(seed), nr = noiseSrc(seed + 1);
  let bl = 0, br = 0;
  const lp = new Bq("lp", 900 - far * 600), lp2 = new Bq("lp", 900 - far * 600);
  bed(s, (t) => {
    bl = bl * 0.995 + nl() * 0.05; br = br * 0.995 + nr() * 0.05;
    let sw = 0.45, pan = 0;
    passes.forEach((p, i) => { const b = cbump(t, p, 1.1 - far * 0.3); sw += b * (0.9 - far * 0.4); pan += b * Math.tanh((t - p) * 1.2) * (i % 2 ? -1 : 1); });
    const l = lp.p(bl * sw) * (1 - pan * 0.5), r = lp2.p(br * sw) * (1 + pan * 0.5);
    return [l * g * 3, r * g * 3];
  });
}
function tyres(s: St, g: number, passes: number[], seed: number): void {
  const n = noiseSrc(seed);
  const bp = new Bq("bp", 2600, 0.8);
  bed(s, (t) => {
    let sw = 0.04, pan = 0;
    passes.forEach((p, i) => { const b = cbump(t, p, 0.7); sw += b; pan += b * Math.tanh((t - p) * 2.4) * (i % 2 ? -1 : 1); });
    const v = bp.p(n()) * sw * g;
    return [v * panL(pan) * 1.4, v * panR(pan) * 1.4];
  });
}
function music(s: St, g: number, lpHz: number, pan: number): void {
  const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]];
  const lp = new Bq("lp", lpHz);
  const cs = LOOP_S / chords.length;
  bed(s, (t) => {
    const tt = t % LOOP_S, ci = Math.min(3, Math.floor(tt / cs)), ct = tt - ci * cs;
    const win = 0.5 - 0.5 * Math.cos((TAU * ct) / cs);
    let v = 0;
    for (const f of chords[ci] as number[]) v += 0.05 * win * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t));
    const bt = tt % 0.5;
    v += 0.35 * Math.exp(-bt / 0.08) * Math.sin(TAU * 55 * bt) + 0.08 * Math.exp(-((tt + 0.25) % 0.5) / 0.03) * Math.sin(TAU * 180 * bt);
    v = lp.p(v) * g;
    return [v * panL(pan), v * panR(pan)];
  });
}
function horn(s: St, at: number, g: number, pan: number, lpHz: number): void {
  const lp = new Bq("lp", lpHz);
  ev(s, at, 0.6, pan, (u) => { const e = Math.min(1, u / 0.02) * Math.min(1, (0.6 - u) / 0.05); const sq = (f: number) => Math.sign(Math.sin(TAU * f * u)); return lp.p((sq(415) + sq(523)) * 0.5) * e * g; });
}
function siren(s: St, g: number, pan: (t: number) => number, kind: "wail" | "yelp", lpHz: number, dopplerAt = -1, from = 0, dur = LOOP_S, swell = 0): void {
  const lp = new Bq("lp", lpHz);
  let ph = 0;
  const sample = (t: number, e: number) => {
    const tt = t % LOOP_S;
    const f0 = kind === "wail" ? 950 - 350 * Math.cos((TAU * tt) / 4) : 900 + 400 * Math.abs(((tt * 3) % 2) - 1);
    const dop = dopplerAt >= 0 ? 1 + 0.05 * -Math.tanh((tt - dopplerAt) * 1.5) : 1;
    ph += (TAU * f0 * dop) / SR;
    const sw = swell ? swell * bump(tt, dopplerAt, 2.2) : 1;
    return lp.p(Math.sin(ph) + 0.3 * Math.sin(3 * ph)) * e * sw * g;
  };
  if (dur >= LOOP_S) { bed(s, (t) => { const v = sample(t, 1), p = pan(t % LOOP_S); return [v * panL(p), v * panR(p)]; }); return; }
  ev(s, from, dur, (u) => pan(from + u), (u) => sample(from + u, Math.min(1, u / 0.3) * Math.min(1, (dur - u) / 0.3)));
}
function alarmFar(s: St, at: number, dur: number, g: number, pan: number, lpHz: number): void {
  const lp = new Bq("lp", lpHz);
  const sample = (u: number, e: number) => { const on = (u % 0.6) < 0.3 ? 1 : 0; return lp.p(on ? Math.sign(Math.sin(TAU * 1100 * u)) : 0) * g * e; };
  if (dur >= LOOP_S) { bed(s, (t) => { const v = sample(t % LOOP_S, 1); return [v * panL(pan), v * panR(pan)]; }); return; }
  ev(s, at, dur, pan, (u) => sample(u, Math.min(1, (dur - u) / 0.2)));
}
function heli(s: St, g: number, seed: number): void {
  const n = noiseSrc(seed); const lp = new Bq("lp", 260);
  bed(s, (t) => { const ph = (t * 11) % 1; const e = Math.exp(-ph / 0.05) * (0.6 + 0.4 * Math.sin((TAU * t) / LOOP_S)); const v = lp.p(n()) * e * g * 4; const p = 0.6 * Math.sin((TAU * t) / LOOP_S); return [v * panL(p), v * panR(p)]; });
}
function screams(s: St, times: number[], g: number, lpHz: number, seed: number): void {
  const r = rng(seed);
  for (const at of times) {
    const lp = new Bq("lp", lpHz); const f = 600 + r() * 500; const p = r() * 1.6 - 0.8; const d = 0.5 + r() * 0.5; let ph = 0;
    ev(s, at, d, p, (u) => { const ff = f * (1 + 0.3 * Math.sin(Math.PI * u / d)) + 25 * Math.sin(TAU * 6 * u); ph += (TAU * ff) / SR; const e = Math.sin(Math.PI * u / d); return lp.p(Math.sin(ph) + 0.4 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) * e * g; });
  }
}
function shotsFar(s: St, times: number[], g: number, seed: number): void {
  const r = rng(seed);
  for (const at of times) { const lp = new Bq("lp", 1400), tail = new Bq("lp", 500); const n = noiseSrc(seed + at * 10); const p = r() * 1.6 - 0.8; ev(s, at, 0.6, p, (u) => { const x = n(); return (lp.p(x) * Math.exp(-u / 0.012) * 1.2 + tail.p(x) * Math.exp(-u / 0.18) * 0.6) * g; }); }
}
function glass(s: St, at: number, g: number, pan: number, seed: number): void {
  const r = rng(seed); const n = noiseSrc(seed); const hp = new Bq("hp", 2500);
  const tinks = Array.from({ length: 10 }, () => [r() * 0.35, 3000 + r() * 6000, 0.3 + r() * 0.7] as const);
  ev(s, at, 0.5, pan, (u) => { let v = hp.p(n()) * Math.exp(-u / 0.03); for (const [a, f, k] of tinks) if (u > a) v += Math.sin(TAU * f * (u - a)) * Math.exp(-(u - a) / 0.04) * 0.3 * k; return v * g; });
}
function fire(s: St, g: number, crackPerS: number, pan: number, width: number, seed: number, roarHz = 300): void {
  const nl = noiseSrc(seed), nr = noiseSrc(seed + 1), r = rng(seed + 2); const lpl = new Bq("lp", roarHz), lpr = new Bq("lp", roarHz);
  let fl = 0.5;
  bed(s, () => { fl += (r() - 0.5) * 0.01; fl = Math.max(0.2, Math.min(1, fl)); return [lpl.p(nl()) * fl * g * 2.2, lpr.p(nr()) * fl * g * 2.2]; });
  const count = Math.round(crackPerS * LOOP_S);
  for (let i = 0; i < count; i++) { const at = r() * LOOP_S, a = (0.3 + r() * 0.7) * g, d = 0.002 + r() * 0.006, p = pan + (r() * 2 - 1) * width; const hp = new Bq("hp", 1500 + r() * 2500); const n = noiseSrc(i + seed); ev(s, at, d * 6, p, (u) => hp.p(n()) * Math.exp(-u / d) * a * 1.6); }
}
function wind(s: St, g: number, centre: number, seed: number, whistle = 0): void {
  const nl = noiseSrc(seed), nr = noiseSrc(seed + 1), nw = noiseSrc(seed + 2);
  const bl = new Bq("bp", centre, 0.8), br = new Bq("bp", centre, 0.8), wh = new Bq("bp", 1000, 18);
  let i = 0;
  bed(s, (t) => {
    if ((i++ & 63) === 0) { const f = centre * (1 + 0.35 * Math.sin((TAU * t) / 6 + 1) ); bl.set(f); br.set(f * 1.07); wh.set(950 + 250 * Math.sin((TAU * t) / LOOP_S * 2)); }
    const sw = 0.55 + 0.45 * Math.sin((TAU * t) / LOOP_S * 2);
    const w = whistle ? wh.p(nw()) * whistle * sw * sw * 3 : 0;
    return [(bl.p(nl()) * sw + w) * g * 2, (br.p(nr()) * sw + w * 0.7) * g * 2];
  });
}
function creak(s: St, at: number, dur: number, g: number, pan: number, f: number): void {
  let ph = 0;
  ev(s, at, dur, pan, (u) => { const ff = f * (1 + 0.5 * Math.sin(u * 7)) ; ph += (TAU * ff) / SR; const saw = (ph / TAU) % 1 * 2 - 1; const grain = Math.sin(TAU * 31 * u) > 0.6 ? 1 : 0.4; return saw * grain * Math.sin(Math.PI * u / dur) * g; });
}
function fall(s: St, at: number, g: number, pan: number, seed: number): void {
  const n = noiseSrc(seed); const lp = new Bq("lp", 180), bp = new Bq("bp", 1600, 1);
  ev(s, at, 1.6, pan, (u) => lp.p(n()) * Math.exp(-u / 0.25) * g * 3 + bp.p(n()) * bump(u, 0.35, 0.3) * g * 0.35);
}
function growl(s: St, at: number, g: number, pan: number, lpHz: number): void {
  const lp = new Bq("lp", lpHz); let ph = 0; const n = noiseSrc(at * 100);
  ev(s, at, 1.4, pan, (u) => { ph += (TAU * (62 + 10 * Math.sin(u * 3))) / SR; return lp.p((Math.sin(ph) + 0.5 * Math.sin(2.03 * ph) + 0.3 * Math.sin(3.1 * ph)) * (0.7 + 0.3 * n())) * Math.sin(Math.PI * u / 1.4) * g; });
}
function drips(s: St, perS: number, g: number, seed: number, width = 0.8): void {
  const r = rng(seed);
  for (let i = 0; i < perS * LOOP_S; i++) { const at = r() * LOOP_S, f = 1200 + r() * 1600, p = (r() * 2 - 1) * width, a = (0.3 + r() * 0.7) * g; ev(s, at, 0.06, p, (u) => Math.sin(TAU * f * u * (1 + u * 8)) * Math.exp(-u / 0.012) * a); }
}
function buzz(s: St, g: number, pan: number): void {
  const r = rng(4); let fl = 1;
  bed(s, (t) => { if (r() < 0.0004) fl = 0.2; fl += (1 - fl) * 0.001; let v = 0; for (let h = 1; h <= 6; h++) v += Math.sin(TAU * 120 * h * t) / h; v *= g * fl * 0.5; return [v * panL(pan), v * panR(pan)]; });
}
function steps(s: St, at: number, n: number, hz: number, g: number, pan0: number, pan1: number, seed: number): void {
  for (let i = 0; i < n; i++) { const lp = new Bq("lp", 500), nn = noiseSrc(seed + i); const p = pan0 + ((pan1 - pan0) * i) / n; const a = g * Math.sin(Math.PI * (i + 0.5) / n); ev(s, at + i / hz, 0.12, p, (u) => lp.p(nn()) * Math.exp(-u / 0.025) * a * 3); }
}
function drone(s: St, g: number, f0: number, detune: number, bright: number): void {
  const lp = new Bq("lp", 200 + bright * 600);
  bed(s, (t) => { const am = 0.75 + 0.25 * Math.sin((TAU * t) / 6); let v = 0; for (const [h, k] of [[1, 1], [2, 0.5], [3, 0.3], [5, 0.15]] as [number, number][]) v += k * (Math.sin(TAU * f0 * h * t) + (detune ? Math.sin(TAU * f0 * h * (1 + detune) * t) : 0)); v = lp.p(v) * am * g * 0.5; return [v, v * 0.98]; });
}
function embers(s: St, perS: number, g: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < perS * LOOP_S; i++) { const at = r() * LOOP_S, d = 0.002 + r() * 0.004, p = r() * 1.6 - 0.8; const n = noiseSrc(seed + i); const hp = new Bq("hp", 3000); ev(s, at, d * 6, p, (u) => hp.p(n()) * Math.exp(-u / d) * g * (0.3 + r() * 0.7)); }
}
function rumbleBed(s: St, g: number, seed: number): void {
  const n = noiseSrc(seed); let b = 0;
  bed(s, () => { b = b * 0.998 + n() * 0.02; return [b * g * 4, b * g * 4]; });
}

// ---------- the takes ----------
type Build = (s: St) => void;
const AM1: Record<Stage, Build> = {
  // "a real city mic'd from a rooftop": everything far and wide, a wash with distant events
  evening: (s) => { traffic(s, 0.55, 0.6, 1, [1.5, 5.2, 8.8]); music(s, 0.35, 450, -0.55); horn(s, 3.1, 0.05, 0.6, 900); horn(s, 9.6, 0.04, -0.3, 800); },
  panic: (s) => { traffic(s, 0.3, 0.8, 2, [3]); siren(s, 0.08, () => -0.7, "wail", 1500); siren(s, 0.05, () => 0.75, "yelp", 1200, -1, 2, 7); alarmFar(s, 1, 4, 0.025, 0.4, 1500); alarmFar(s, 7, 4, 0.02, -0.3, 1200); heli(s, 0.12, 3); screams(s, [2.4, 6.1, 9.3], 0.035, 1800, 5); shotsFar(s, [4.4, 4.6, 10.2], 0.18, 6); },
  breakdown: (s) => { fire(s, 0.22, 25, 0, 1, 7); siren(s, 0.035, () => 0.6, "wail", 1000, -1, 1, 7); alarmFar(s, 0, 12, 0.012, -0.7, 900); glass(s, 3.3, 0.14, -0.4, 8); shotsFar(s, [6.2, 6.35, 6.5, 11.0], 0.2, 9); fall(s, 8.4, 0.35, 0.5, 10); screams(s, [5.0], 0.025, 1500, 11); },
  ruins: (s) => { wind(s, 0.35, 450, 12, 0.15); creak(s, 2.1, 0.5, 0.03, -0.5, 170); creak(s, 7.6, 0.6, 0.025, 0.6, 140); fall(s, 4.3, 0.5, 0.4, 13); fall(s, 10.1, 0.35, -0.6, 14); growl(s, 6.0, 0.06, -0.8, 450); },
  collapse: (s) => { wind(s, 0.22, 320, 15); growl(s, 4.8, 0.08, 0.6, 450); growl(s, 10.4, 0.05, -0.7, 400); rumbleBed(s, 0.5, 16); },
  collapse_ash: (s) => { wind(s, 0.26, 700, 17); embers(s, 3, 0.05, 18); growl(s, 4.8, 0.08, 0.6, 450); growl(s, 10.4, 0.05, -0.7, 400); rumbleBed(s, 0.4, 19); },
};
const AM2: Record<Stage, Build> = {
  // "standing in the wet street": close, detailed, a few near things instead of a wide wash
  evening: (s) => { tyres(s, 0.2, [2.0, 6.5, 10.0], 21); traffic(s, 0.25, 0.3, 22, [2.0, 6.5, 10.0]); buzz(s, 0.03, 0.5); music(s, 0.5, 900, -0.8); steps(s, 4, 8, 2.1, 0.06, -0.6, 0.2, 23); drips(s, 1.5, 0.08, 24); },
  panic: (s) => { siren(s, 0.12, (t) => Math.tanh((t - 6) * 0.5), "wail", 2500, 6, 0, LOOP_S, 1); alarmFar(s, 0, 12, 0.05, 0.7, 2500); steps(s, 2.5, 10, 3.5, 0.12, -0.9, 0.9, 25); glass(s, 8.2, 0.25, -0.5, 26); screams(s, [3.8, 9.5], 0.06, 3000, 27); shotsFar(s, [11.0], 0.25, 28); },
  breakdown: (s) => { fire(s, 0.4, 45, 0.5, 0.4, 29, 400); fire(s, 0.12, 15, -0.6, 0.3, 30); alarmFar(s, 0, 7, 0.03, -0.4, 2000); drips(s, 2, 0.08, 31); glass(s, 9.0, 0.2, 0.2, 32); fall(s, 5.1, 0.25, -0.7, 33); },
  ruins: (s) => { wind(s, 0.3, 600, 34, 0.5); creak(s, 1.4, 0.7, 0.06, 0.3, 120); creak(s, 6.3, 0.5, 0.05, -0.4, 190); drips(s, 3, 0.1, 35); fall(s, 9.0, 0.3, 0.7, 36); },
  collapse: (s) => { wind(s, 0.18, 380, 37); drips(s, 2, 0.1, 38); growl(s, 5.5, 0.12, -0.3, 700); steps(s, 8.5, 5, 1.4, 0.05, 0.6, 0.3, 39); },
  collapse_ash: (s) => { wind(s, 0.24, 850, 40, 0.2); embers(s, 6, 0.08, 41); growl(s, 5.5, 0.12, -0.3, 700); steps(s, 8.5, 5, 1.4, 0.05, 0.6, 0.3, 42); },
};
const AM3: Record<Stage, Build> = {
  // "the city's hum dying": a low tonal hum (the city's power) that darkens and detunes each stage, few sounds
  evening: (s) => { drone(s, 0.22, 58.27, 0, 1); traffic(s, 0.25, 0.7, 51, [4, 9]); music(s, 0.15, 400, -0.6); },
  panic: (s) => { drone(s, 0.22, 58.27, 0.012, 0.8); siren(s, 0.04, () => -0.6, "wail", 1200); screams(s, [6.0], 0.03, 1500, 52); },
  breakdown: (s) => { drone(s, 0.22, 55, 0.02, 0.6); fire(s, 0.14, 12, 0, 1, 53); shotsFar(s, [7.4], 0.15, 54); },
  ruins: (s) => { drone(s, 0.2, 49, 0.03, 0.4); wind(s, 0.22, 420, 55, 0.2); fall(s, 6.6, 0.3, 0.4, 56); },
  collapse: (s) => { drone(s, 0.18, 41.2, 0.04, 0.2); wind(s, 0.15, 300, 57); growl(s, 7.0, 0.06, 0.5, 400); },
  collapse_ash: (s) => { drone(s, 0.18, 41.2, 0.04, 0.2); wind(s, 0.2, 750, 58); embers(s, 3, 0.05, 59); growl(s, 7.0, 0.06, 0.5, 400); },
};
export const TAKES: Record<Take, Record<Stage, Build>> = { AM1, AM2, AM3 };

function rainBed(s: St, heavy: boolean, kind: Rain): void {
  const nl = noiseSrc(heavy ? 61 : 62), nr = noiseSrc(heavy ? 63 : 64);
  const hl = new Bq("hp", heavy ? 900 : 2400), hr = new Bq("hp", heavy ? 900 : 2400), ll = new Bq("lp", heavy ? 7000 : 8000), lr = new Bq("lp", heavy ? 7000 : 8000);
  const low = new Bq("lp", 250); const nlow = noiseSrc(65);
  bed(s, () => [ll.p(hl.p(nl())) * (heavy ? 0.5 : 0.25) + (heavy ? low.p(nlow()) * 0.5 : 0), lr.p(hr.p(nr())) * (heavy ? 0.5 : 0.25) + (heavy ? low.p(nlow()) * 0.5 : 0)]);
  if (kind === "RN2") {
    // drops on surfaces: tin, puddles, car roofs; a gutter gush in heavy rain
    const r = rng(heavy ? 66 : 67);
    const count = (heavy ? 40 : 9) * LOOP_S;
    for (let i = 0; i < count; i++) {
      const at = r() * LOOP_S, p = r() * 2 - 1, kindD = r(), a = (0.2 + r() * 0.8) * (heavy ? 0.22 : 0.3);
      if (kindD < 0.5) { const f = 2500 + r() * 3500; ev(s, at, 0.02, p, (u) => Math.sin(TAU * f * u) * Math.exp(-u / 0.003) * a); } // tick on metal
      else if (kindD < 0.85) { const f = 900 + r() * 900; ev(s, at, 0.05, p, (u) => Math.sin(TAU * f * u * (1 + u * 12)) * Math.exp(-u / 0.01) * a * 0.8); } // plip in a puddle
      else { const n = noiseSrc(i + 900); const bp = new Bq("bp", 1800, 1); ev(s, at, 0.03, p, (u) => bp.p(n()) * Math.exp(-u / 0.006) * a * 2); } // splat
    }
    if (heavy) { const n = noiseSrc(68); const bp = new Bq("bp", 700, 1.2); bed(s, (t) => { const v = bp.p(n()) * (0.6 + 0.4 * Math.sin(TAU * t / 3)) * 0.25; return [v * panL(-0.6), v * panR(-0.6)]; }); }
  }
}

export interface Loop { L: Float32Array; R: Float32Array; peakDb: number; rmsDb: number }
function finish(s: St, rmsTargetDb: number): Loop {
  let sq = 0;
  for (let i = 0; i < N; i++) { const m = ((s.L[i] as number) + (s.R[i] as number)) / 2; sq += m * m; }
  const rms = Math.sqrt(sq / N) || 1e-9;
  const k = Math.pow(10, rmsTargetDb / 20) / rms;
  let peak = 0, sq2 = 0;
  for (const ch of [s.L, s.R]) for (let i = 0; i < N; i++) {
    let v = (ch[i] as number) * k;
    if (Math.abs(v) > 0.8) v = Math.sign(v) * (0.8 + 0.2 * Math.tanh((Math.abs(v) - 0.8) / 0.2)); // soft ceiling at −0 dBFS
    ch[i] = v; peak = Math.max(peak, Math.abs(v)); sq2 += v * v;
  }
  return { L: s.L, R: s.R, peakDb: 20 * Math.log10(peak), rmsDb: 20 * Math.log10(Math.sqrt(sq2 / (2 * N))) };
}
/** Loudness targets (RMS dBFS of the loop before the ambience bus). */
export const AMB_RMS_DB = -25;
export const RAIN_RMS_DB = { drizzle: -35, heavy: -29 };
const cache = new Map<string, Loop>();
export function takeLoop(take: Take, stage: Stage): Loop {
  const key = take + stage;
  let l = cache.get(key);
  if (!l) { const s = mk(); TAKES[take][stage](s); l = finish(s, AMB_RMS_DB); cache.set(key, l); }
  return l;
}
export function rainLoop(kind: Rain, heavy: boolean): Loop {
  const key = kind + heavy;
  let l = cache.get(key);
  if (!l) { const s = mk(); rainBed(s, heavy, kind); l = finish(s, heavy ? RAIN_RMS_DB.heavy : RAIN_RMS_DB.drizzle); cache.set(key, l); }
  return l;
}
/** Story 9.8 rule: drizzle from stage 1, heavy rain from stage 3, none for the ash style. */
export function rainFor(stage: Stage): "drizzle" | "heavy" | null {
  if (stage === "collapse_ash") return null;
  return stage === "evening" || stage === "panic" ? "drizzle" : "heavy";
}
