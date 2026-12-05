// Story 9.9 music proposal: the three takes (MU1 / MU2 / MU3). D minor throughout; the wave and build tracks walk
// Dm – Bb – Gm – A (one chord per bar), the boss sits on D with a menacing E-flat, the extraction resolves to D major.
// Wave layers come in with the zombies alive: L1 always, L2 from 10 (full at 40), L3 from 50 (full at 100), L4 from
// 100 (full at 150). Samples are the CC0 recordings in music/clips; everything else is made in code.
import { bass, bufferOf, hat, kick, pad, pluck, rateFor, riser, smp, snare, type Bar, type Take } from "./musicEngine";
import { noise, type Ctx } from "./dsp";
import LEVELS from "../music/levels.json";

const LV = LEVELS as Record<string, number>;
/** The chord of a bar (Dm, Bb, Gm, A): root (bass octave) and three chord tones (mid octave). */
const CH: { root: number; tones: [number, number, number] }[] = [
  { root: 38, tones: [50, 53, 57] }, { root: 34, tones: [46, 50, 53] }, { root: 31, tones: [43, 46, 50] }, { root: 33, tones: [45, 49, 52] },
];
const chord = (bar: number) => CH[bar % 4] as (typeof CH)[number];
const at = (b: Bar, beats: number) => b.t + beats * b.beat;
const barS = (b: Bar) => b.beat * 4;

/** A looping bed of a sample (pitched by `rate`), started with its track. */
function bedLoop(c: Ctx, out: AudioNode, t: number, slot: string, rate: number, g: number, lp = 0): AudioBufferSourceNode[] {
  const buf = bufferOf(slot);
  if (!buf) return [];
  let head: AudioNode = out;
  if (lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; f.connect(out); head = f; }
  const gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(g, t + 1.5); gn.connect(head);
  const s = c.createBufferSource();
  s.buffer = buf;
  s.loop = true; s.playbackRate.value = rate; s.connect(gn); s.start(t);
  return [s];
}
/** A reverse cymbal whose peak lands on the next bar line. */
function revInto(b: Bar, g: number): void { const len = 4.0; smp(b.c, b.out, b.t, "rev_cymbal", { g, offset: Math.max(0, len - barS(b)), lp: 9000 }); }

// ===================== MU1 · Rust & Rain =====================
const DRONE_ROOT = 36.2, CELLO_ROOT = 38, CHOIR_ROOT = 47.6, SHORT_CHOIR_ROOT = 71;
const MU1: Take = {
  id: "MU1", name: "Rust & Rain", bpm: 90, level: LV.MU1 ?? 1, room: [2.6, 0.35],
  idea: "Dark ambient drones and industrial percussion: the city itself is the band. Rusted metal, oil drums, a drone under it all.",
  samples: ["drone_rust", "cymbal_drone", "metal_small", "metal_med", "anvil", "oil_drum", "drum_big", "hit_dark"],
  tracks: {
    build: { layers: [
      { name: "drone", g: 0.55, bed: (c, o, t) => bedLoop(c, o, t, "drone_rust", rateFor(38, DRONE_ROOT), 1, 1800) },
      { name: "low pad", g: 0.4, bar: (b) => pad(b.c, b.out, b.t, [chord(b.bar).root + 12, chord(b.bar).tones[1] - 12], barS(b), 0.6, 450) },
      { name: "far metal", g: 0.5, bar: (b) => { if (b.bar % 2 === 0) smp(b.c, b.out, at(b, 0), "metal_small", { rate: 0.7, g: 0.5, lp: 2200 }); if (b.bar % 4 === 0) smp(b.c, b.out, b.t, "cymbal_drone", { rate: 0.8, g: 0.35, lp: 3000, a: 1.5 }); } },
    ] },
    wave: { layers: [
      { name: "L1 drone + pulse", g: 0.55, bed: (c, o, t) => bedLoop(c, o, t, "drone_rust", rateFor(38, DRONE_ROOT), 1, 2400),
        bar: (b) => { const r = chord(b.bar).root; for (let i = 0; i < 4; i++) bass(b.c, b.out, at(b, i), r, b.beat * 0.8, 0.45, 220); } },
      { name: "L2 metal pulse", at: [10, 40], g: 0.6, bar: (b) => { const acc = [1, 0, 0.45, 0, 0.8, 0, 0.45, 0.3]; acc.forEach((a, i) => { if (a) smp(b.c, b.out, at(b, i / 2), "metal_small", { rate: 0.9 + b.r() * 0.05, g: a * 0.55, lp: 4500 }); }); smp(b.c, b.out, at(b, 1), "oil_drum", { g: 0.8 }); smp(b.c, b.out, at(b, 3), "oil_drum", { g: 0.8, rate: 0.94 }); } },
      { name: "L3 drums + bass", at: [50, 100], g: 0.75, bar: (b) => { for (const p of [0, 1.75, 2]) smp(b.c, b.out, at(b, p), "drum_big", { g: p === 1.75 ? 0.6 : 1 }); const r = chord(b.bar).root; for (let i = 0; i < 8; i++) bass(b.c, b.out, at(b, i / 2), r + (i === 7 ? 12 : 0), b.beat * 0.42, 0.5, 520, 0.2); } },
      { name: "L4 anvil + hats + swell", at: [100, 150], g: 0.6, bar: (b) => { smp(b.c, b.out, at(b, 0), "metal_med", { rate: 0.8, g: 0.8 }); for (const p of [1.5, 3.5]) smp(b.c, b.out, at(b, p), "anvil", { rate: 0.9, g: 0.5 }); for (let i = 0; i < 16; i++) hat(b.c, b.out, at(b, i / 4), i % 2 ? 0.07 : 0.12); if (b.bar % 2 === 1) smp(b.c, b.out, b.t, "cymbal_drone", { rate: 1, g: 0.4, a: barS(b) * 0.9, dur: barS(b) * 1.05, lp: 6000 }); } },
    ] },
    boss: { layers: [
      { name: "drone", g: 0.5, bed: (c, o, t) => bedLoop(c, o, t, "drone_rust", rateFor(38, DRONE_ROOT) * 0.98, 1, 3000) },
      { name: "drums", g: 0.8, bar: (b) => { for (let i = 0; i < 8; i++) smp(b.c, b.out, at(b, i / 2), "drum_big", { g: i % 4 === 0 ? 1 : 0.55, rate: i % 2 ? 1.06 : 1 }); for (let i = 0; i < 4; i++) smp(b.c, b.out, at(b, i), "metal_med", { rate: 0.7, g: 0.45 }); } },
      { name: "D–Eb bass", g: 0.7, bar: (b) => { const m = [38, 38, 39, 38, 38, 38, 39, 41]; m.forEach((n, i) => bass(b.c, b.out, at(b, i / 2), n - 12, b.beat * 0.45, 0.55, 900, 0.6)); } },
      { name: "anvil fills + swell", g: 0.55, bar: (b) => { if (b.bar % 2 === 1) for (let i = 0; i < 6; i++) smp(b.c, b.out, at(b, 3 + i / 6), "anvil", { rate: 0.85 + i * 0.03, g: 0.35 + i * 0.06 }); smp(b.c, b.out, b.t, "cymbal_drone", { rate: 0.75, g: 0.3, lp: 4000, dur: barS(b), a: 0.6 }); } },
    ] },
    extraction: { layers: [
      { name: "drone", g: 0.45, bed: (c, o, t) => bedLoop(c, o, t, "drone_rust", rateFor(38, DRONE_ROOT), 1, 1500) },
      { name: "D major", g: 0.5, bar: (b) => { if (b.bar % 2 === 0) pad(b.c, b.out, b.t, [38, 45, 50, 54], barS(b) * 2, 0.7, 900); if (b.bar % 4 === 0) smp(b.c, b.out, b.t, "anvil", { rate: 0.6, g: 0.45, lp: 3000 }); } },
    ] },
  },
  bossHit: (c, o, t) => { smp(c, o, t, "hit_dark", { g: 1 }); smp(c, o, t, "metal_med", { rate: 0.5, g: 0.7 }); },
};

// ===================== MU2 · Night Signal =====================
const arpNotes = (b: Bar, oct: number) => { const c = chord(b.bar).tones; return [c[0], c[1], c[2], c[0] + 12, c[2], c[1], c[0], c[1]].map((n) => n + oct); };
const MU2: Take = {
  id: "MU2", name: "Night Signal", bpm: 110, level: LV.MU2 ?? 1, room: [2.0, 0.3],
  idea: "A tense synth score: a pulsing arpeggio that never stops, like a siren left running in an empty city.",
  samples: ["drum_hit2", "cymbal_drone", "hit_dark"],
  tracks: {
    build: { layers: [
      { name: "pad", g: 0.6, bar: (b) => pad(b.c, b.out, b.t, chord(b.bar).tones, barS(b) * 1.05, 0.55, 850) },
      { name: "slow arp", g: 0.4, bar: (b) => arpNotes(b, 12).forEach((n, i) => pluck(b.c, b.out, at(b, i / 2), n, b.beat * 0.45, 0.13, 900, "triangle")) },
    ] },
    wave: { layers: [
      { name: "L1 pad + bass pulse", g: 0.6, bar: (b) => { pad(b.c, b.out, b.t, chord(b.bar).tones, barS(b) * 1.05, 0.5, 1100); for (let i = 0; i < 8; i++) bass(b.c, b.out, at(b, i / 2), chord(b.bar).root, b.beat * 0.4, 0.38, 320); } },
      { name: "L2 16th arpeggio", at: [10, 40], g: 0.55, bar: (b) => { const ns = arpNotes(b, 12); for (let i = 0; i < 16; i++) pluck(b.c, b.out, at(b, i / 4), ns[i % 8] as number, b.beat * 0.22, 0.12, 1700); } },
      { name: "L3 kick + snare", at: [50, 100], g: 0.75, bar: (b) => { for (let i = 0; i < 4; i++) { kick(b.c, b.out, at(b, i), 0.8); smp(b.c, b.out, at(b, i), "drum_hit2", { g: 0.35, lp: 1800 }); } snare(b.c, b.out, at(b, 1), 0.35); snare(b.c, b.out, at(b, 3), 0.35); } },
      { name: "L4 hats + stabs + riser", at: [100, 150], g: 0.6, bar: (b) => { for (let i = 0; i < 16; i++) hat(b.c, b.out, at(b, i / 4), i % 2 ? 0.16 : 0.08); const top = chord(b.bar).tones[2] + 12; for (const p of [0, 1.5, 2.5]) pluck(b.c, b.out, at(b, p), top, b.beat * 0.6, 0.12, 3200, "sawtooth"); if (b.bar % 4 === 3) riser(b.c, b.out, b.t, barS(b), 0.22); } },
    ] },
    boss: { layers: [
      { name: "D–Eb ostinato", g: 0.6, bar: (b) => { const m = [50, 50, 51, 50]; for (let i = 0; i < 16; i++) { const n = m[i % 4] as number; pluck(b.c, b.out, at(b, i / 4), n, b.beat * 0.2, 0.12, 2600, "sawtooth"); pluck(b.c, b.out, at(b, i / 4), n - 12, b.beat * 0.2, 0.1, 1200, "square"); } } },
      { name: "bass", g: 0.5, bar: (b) => { for (let i = 0; i < 8; i++) bass(b.c, b.out, at(b, i / 2), i === 6 ? 27 : 26, b.beat * 0.45, 0.5, 700, 0.5); } },
      { name: "drums", g: 0.5, bar: (b) => { for (let i = 0; i < 8; i++) kick(b.c, b.out, at(b, i / 2), i % 2 ? 0.55 : 0.85); snare(b.c, b.out, at(b, 1), 0.4); snare(b.c, b.out, at(b, 3), 0.4); for (let i = 0; i < 16; i++) hat(b.c, b.out, at(b, i / 4), 0.1); } },
      { name: "riser", g: 0.5, bar: (b) => { if (b.bar % 2 === 1) riser(b.c, b.out, b.t, barS(b), 0.25); } },
    ] },
    extraction: { layers: [
      { name: "D major pad", g: 0.6, bar: (b) => pad(b.c, b.out, b.t, [50, 54, 57, 62], barS(b) * 1.05, 0.55, 1400) },
      { name: "slow arp", g: 0.4, bar: (b) => [50, 54, 57, 62, 57, 54, 50, 45].forEach((n, i) => pluck(b.c, b.out, at(b, i / 2), n + 12, b.beat * 0.45, 0.1, 1200, "triangle")) },
    ] },
  },
  bossHit: (c, o, t) => { smp(c, o, t, "hit_dark", { g: 1 }); kick(c, o, t, 1); noise(c, o, t, 1.2, { type: "lowpass", f: 3000, f2: 200, g: 0.25 }); },
};

// ===================== MU3 · Last Choir =====================
const cello = (b: Bar, t: number, midi: number, dur: number, g: number, a = 0.01) => smp(b.c, b.out, t, "cello", { rate: rateFor(midi, CELLO_ROOT), g, dur, a, fade: Math.min(0.3, dur * 0.4) });
const choir = (b: Bar, t: number, midi: number, dur: number, g: number) => smp(b.c, b.out, t, "choir_dark", { rate: rateFor(midi, CHOIR_ROOT), g, dur, a: Math.min(1, dur * 0.3), fade: Math.min(1, dur * 0.4), lp: 3000 });
const MU3: Take = {
  id: "MU3", name: "Last Choir", bpm: 96, level: LV.MU3 ?? 1, room: [3.2, 0.4],
  idea: "Orchestral-cinematic: low strings and a dark male choir, timpani that grow heavier as the horde grows. The film-score take.",
  samples: ["cello", "choir_dark", "choir_short", "timp_dark", "timp_massive", "drum_big", "rev_cymbal", "hit_dark"],
  tracks: {
    build: { layers: [
      { name: "cello pedal", g: 0.6, bar: (b) => { if (b.bar % 2 === 0) cello(b, b.t, b.bar % 4 === 0 ? 38 : 33, barS(b) * 2, 0.5, 0.5); } },
      { name: "far choir", g: 0.45, bar: (b) => { if (b.bar % 4 === 0) choir(b, b.t, 50, barS(b) * 3, 0.35); } },
    ] },
    wave: { layers: [
      { name: "L1 cello + choir", g: 0.6, bar: (b) => { cello(b, b.t, chord(b.bar).root, barS(b), 0.45, 0.3); if (b.bar % 2 === 0) choir(b, b.t, chord(b.bar).root + 12, barS(b) * 2, 0.3); } },
      { name: "L2 cello ostinato", at: [10, 40], g: 0.6, bar: (b) => { const c = chord(b.bar).tones.map((n) => n - 12); const idx = [0, 0, 1, 0, 2, 0, 1, 0]; idx.forEach((k, i) => cello(b, at(b, i / 2), c[k] as number, b.beat * 0.42, 0.42)); } },
      { name: "L3 timpani + drum", at: [50, 100], g: 0.75, bar: (b) => { smp(b.c, b.out, at(b, 0), "timp_dark", { g: 0.9 }); smp(b.c, b.out, at(b, 2), "timp_dark", { g: 0.75, rate: 0.89 }); for (const p of [2.5, 3.5]) smp(b.c, b.out, at(b, p), "drum_big", { g: 0.45 }); } },
      { name: "L4 choir stabs + high strings", at: [100, 150], g: 0.6, bar: (b) => { const c = chord(b.bar).tones; for (const p of [1, 3]) smp(b.c, b.out, at(b, p), "choir_short", { rate: rateFor(c[2] + 12, SHORT_CHOIR_ROOT), g: 0.4, dur: b.beat * 0.9 }); cello(b, at(b, 0), c[2], b.beat * 2, 0.32, 0.05); cello(b, at(b, 2), c[1], b.beat * 2, 0.32, 0.05); if (b.bar % 4 === 3) { for (let i = 0; i < 4; i++) smp(b.c, b.out, at(b, 3 + i / 4), "timp_dark", { g: 0.35 + i * 0.12, rate: 1.06 }); revInto(b, 0.45); } } },
    ] },
    boss: { layers: [
      { name: "timpani + drums", g: 0.8, bar: (b) => { smp(b.c, b.out, at(b, 0), "timp_massive", { g: 1 }); smp(b.c, b.out, at(b, 2), "timp_massive", { g: 0.85, rate: 0.94 }); for (let i = 0; i < 8; i++) smp(b.c, b.out, at(b, i / 2), "drum_big", { g: i % 2 ? 0.4 : 0.6 }); } },
      { name: "D–Eb cello ostinato", g: 0.65, bar: (b) => { const m = [38, 38, 39, 38]; for (let i = 0; i < 16; i++) cello(b, at(b, i / 4), (m[i % 4] as number) + 12, b.beat * 0.2, 0.4); } },
      { name: "choir clash", g: 0.55, bar: (b) => { choir(b, b.t, 50, barS(b) * 1.05, 0.55); choir(b, b.t, 51, barS(b) * 1.05, 0.3); } },
      { name: "swells", g: 0.5, bar: (b) => { if (b.bar % 2 === 1) revInto(b, 0.5); } },
    ] },
    extraction: { layers: [
      { name: "D major choir", g: 0.55, bar: (b) => { if (b.bar % 2 === 0) for (const n of [50, 54, 57]) choir(b, b.t, n, barS(b) * 2.1, 0.32); } },
      { name: "cello pedal", g: 0.55, bar: (b) => { if (b.bar % 2 === 0) cello(b, b.t, 38, barS(b) * 2, 0.45, 0.4); } },
    ] },
  },
  bossHit: (c, o, t) => { smp(c, o, t, "hit_dark", { g: 1 }); smp(c, o, t, "timp_massive", { g: 1, rate: 0.85 }); },
};

export const TAKES: Take[] = [MU1, MU2, MU3];
