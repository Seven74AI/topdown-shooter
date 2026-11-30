// R1 (designer pick, 2026-11-29): real CC0 recordings from Freesound, shaped in code. Every row has two candidates
// (RA uses each slot's clip A, RB clip B). Shaping: random pitch, gain and start jitter per play (seeded, so live
// plays never repeat identically and offline checks are reproducible), layering, distance/pan, stage filters, and
// the v1 street echo made in code.
import { echo, filter, gain, osc, rng, type Ctx } from "./dsp";
import MANIFEST from "../r1/manifest.json";

export interface ClipInfo { file: string; id: number; name: string; author: string; license: string; url: string; dur: number; src_dur: number; downloads: number; rating: number; centroid_hz: number; low_share: number }
export const MAN = MANIFEST as unknown as Record<string, ClipInfo[]>;
export type Cand = "A" | "B";

interface Buf { b: AudioBuffer; ls: number; le: number }
const bufs = new Map<string, Buf>();
const pending = new Map<string, Promise<void>>();
/** Fetches and decodes a clip once (shared by every context: AudioBuffers are not tied to one). */
export function load(c: BaseAudioContext, file: string, base = "r1/"): Promise<void> {
  if (bufs.has(file)) return Promise.resolve();
  let p = pending.get(file);
  if (!p) {
    p = fetch(base + file).then((r) => { if (!r.ok) throw new Error(file + " " + r.status); return r.arrayBuffer(); })
      .then((a) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(a, res, rej)))
      .then((b) => {
        // MP3 encoder padding: loop between the first and last non-silent samples
        const d = b.getChannelData(0); let ls = 0, le = d.length - 1;
        while (ls < d.length && Math.abs(d[ls] as number) < 1e-4) ls++;
        while (le > ls && Math.abs(d[le] as number) < 1e-4) le--;
        bufs.set(file, { b, ls: ls / b.sampleRate, le: (le + 1) / b.sampleRate });
      });
    pending.set(file, p);
  }
  return p;
}
export function allFiles(): string[] { return Object.values(MAN).flatMap((v) => v.map((x) => x.file)); }
export function loadAll(c: BaseAudioContext, base = "r1/", onEach?: () => void): Promise<void> {
  return Promise.all(allFiles().map((f) => load(c, f, base).then(() => onEach?.()))).then(() => undefined);
}
export function ready(slot: string, cand: Cand): boolean { const f = MAN[slot]?.[cand === "A" ? 0 : 1]?.file; return !!f && bufs.has(f); }

interface PlayOpts { rate?: number; gain?: number; pan?: number; lp?: number; hp?: number; offset?: number; dur?: number; fade?: number; rateTo?: number; loop?: boolean }
/** Plays slot's clip (A/B) at t into out with shaping; returns the source. */
export function clip(c: Ctx, out: AudioNode, slot: string, cand: Cand, t: number, o: PlayOpts = {}): AudioBufferSourceNode | null {
  const info = MAN[slot]?.[cand === "A" ? 0 : 1] ?? MAN[slot]?.[0];
  const B = info && bufs.get(info.file);
  if (!B) return null;
  let head: AudioNode = out;
  if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); p.connect(head); head = p; }
  const g = c.createGain(); g.gain.value = o.gain ?? 1; g.connect(head); head = g;
  if (o.lp) head = filter(c, head, "lowpass", o.lp);
  if (o.hp) head = filter(c, head, "highpass", o.hp);
  const s = c.createBufferSource(); s.buffer = B.b;
  s.playbackRate.setValueAtTime(o.rate ?? 1, t);
  if (o.rateTo) s.playbackRate.linearRampToValueAtTime(o.rateTo, t + (o.dur ?? B.b.duration));
  s.connect(head);
  if (o.loop) { s.loop = true; s.loopStart = B.ls; s.loopEnd = B.le; s.start(t, B.ls + (o.offset ?? 0)); return s; }
  const off = o.offset ?? 0;
  if (o.dur) {
    const f = o.fade ?? 0.06;
    g.gain.setValueAtTime(o.gain ?? 1, t + Math.max(0, o.dur - f)); g.gain.linearRampToValueAtTime(0.0001, t + o.dur);
    s.start(t, off); s.stop(t + o.dur + 0.02);
  } else s.start(t, off);
  return s;
}

/** The v1 WS1 street: one concrete slap 45 ms after the sound, gone in under 0.4 s (made in code). */
function street(c: Ctx, out: AudioNode, t: number, len: number, wet = 0.3, delay = 0.045, fb = 0.22): AudioNode {
  const g = gain(c, out, 1);
  g.connect(echo(c, out, delay, fb, 3200, wet, len, t));
  return g;
}
/** A code sub thump layered under real shots (the weight a phone speaker loses). */
function sub(c: Ctx, out: AudioNode, t: number, hz: number, g: number, len = 0.16): void { osc(c, out, t, len, { f: hz, f2: 38, g, a: 0.002 }); }

type Rec = (c: Ctx, out: AudioNode, t: number, k: Cand, seed: number) => void;
const jit = (r: () => number, amt: number) => 1 + (r() * 2 - 1) * amt;
const one = (slot: string, o: (r: () => number) => PlayOpts = () => ({}), echoWet = 0.25): Rec => (c, out, t, k, seed) => {
  const r = rng(seed);
  clip(c, street(c, out, t, 1, echoWet), slot, k, t, { rate: jit(r, 0.03), ...o(r) });
};
const shot = (slot: string, subHz: number, subG: number, echoWet = 0.3): Rec => (c, out, t, k, seed) => {
  const r = rng(seed);
  const s = street(c, out, t, 1, echoWet);
  clip(c, s, slot, k, t, { rate: jit(r, 0.035), gain: jit(r, 0.12) });
  sub(c, s, t, subHz * jit(r, 0.05), subG);
};
const burst = (slot: string, n: number, hz: number, subHz: number): Rec => (c, out, t, k, seed) => {
  const r = rng(seed);
  const s = street(c, out, t, n / hz + 0.4, 0.22);
  for (let i = 0; i < n; i++) {
    const at = t + i / hz + r() * 0.004;
    clip(c, s, slot, k, at, { rate: jit(r, 0.045), gain: jit(r, 0.15), dur: Math.max(0.12, 1.6 / hz), fade: 0.05 });
    sub(c, s, at, subHz * jit(r, 0.06), 0.25, 0.1);
  }
};
const seq = (...parts: [string, number, PlayOpts?][]): Rec => (c, out, t, k, seed) => {
  const r = rng(seed);
  for (const [slot, at, o] of parts) clip(c, out, slot, k, t + at, { rate: jit(r, 0.03), ...(o ?? {}) });
};

/** Row id (same ids as v1) → recipe, and which slots it uses (for the credits). */
export const R1: Record<string, { rec: Rec; slots: string[]; how: string }> = {
  pistol_fire: { rec: shot("pistol_fire", 150, 0.35), slots: ["pistol_fire"], how: "pitch ±3.5 %, gain ±1 dB, + code sub thump 150 Hz, + street slap" },
  pistol_reload: { rec: one("pistol_reload", () => ({ dur: 1.3 }), 0.12), slots: ["pistol_reload"], how: "trimmed to 1.3 s, light slap" },
  smg_fire: { rec: burst("smg_fire", 10, 12, 190), slots: ["smg_fire"], how: "one shot ×10 at 12/s, each pitch ±4.5 % and gain jittered, + sub" },
  smg_reload: { rec: one("smg_reload", () => ({ dur: 1.9 }), 0.12), slots: ["smg_reload"], how: "trimmed to 1.9 s" },
  hunting_rifle_fire: { rec: shot("rifle_fire", 95, 0.45, 0.4), slots: ["rifle_fire"], how: "+ sub 95 Hz, longer slap" },
  hunting_rifle_reload: { rec: one("rifle_reload", () => ({ dur: 2.6 }), 0.12), slots: ["rifle_reload"], how: "trimmed to 2.6 s" },
  machete_fire: { rec: one("machete_swing", (r) => ({ rate: jit(r, 0.06) }), 0), slots: ["machete_swing"], how: "pitch ±6 %, dry" },
  machete_hit: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "machete_swing", k, t, { rate: jit(r, 0.05), gain: 0.6, dur: 0.12 }); clip(c, o, "machete_hit", k, t + 0.1, { rate: jit(r, 0.05) }); }, slots: ["machete_swing", "machete_hit"], how: "swing (0.12 s) layered into the flesh hit" },
  shotgun_fire: { rec: shot("shotgun_fire", 72, 0.5, 0.35), slots: ["shotgun_fire"], how: "+ sub 72 Hz, slap" },
  shotgun_reload: { rec: one("shotgun_reload", () => ({ dur: 2.6 }), 0.12), slots: ["shotgun_reload"], how: "trimmed to 2.6 s" },
  assault_rifle_fire: { rec: burst("ar_fire", 6, 6, 120), slots: ["ar_fire"], how: "one shot ×6 at 6/s, jittered, + sub" },
  assault_rifle_reload: { rec: one("ar_reload", () => ({ dur: 2.2 }), 0.12), slots: ["ar_reload"], how: "trimmed to 2.2 s" },
  fire_axe_fire: { rec: one("axe_swing", (r) => ({ rate: 0.9 * jit(r, 0.05) }), 0), slots: ["axe_swing"], how: "pitched down 10 % (heavier), ±5 %" },
  fire_axe_hit: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "axe_swing", k, t, { rate: 0.9, gain: 0.6, dur: 0.17 }); clip(c, o, "axe_hit", k, t + 0.16, { rate: jit(r, 0.05) }); sub(c, o, t + 0.16, 110, 0.3); }, slots: ["axe_swing", "axe_hit"], how: "swing into the chop, + sub" },
  chainsaw_fire: { rec: one("chainsaw", () => ({ dur: 2.0, fade: 0.25 }), 0), slots: ["chainsaw"], how: "2 s, faded out" },
  chainsaw_start: { rec: one("chainsaw_start", () => ({ dur: 1.6, fade: 0.2 }), 0), slots: ["chainsaw_start"], how: "1.6 s" },
  flamethrower_fire: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "flame", k, t, { rate: 0.92 * jit(r, 0.03), dur: 2.0, fade: 0.3, lp: 5000 }); sub(c, o, t, 60, 0.3, 0.35); }, slots: ["flame"], how: "pitched down 8 %, low-passed 5 kHz (a deep roar), + ignition thump" },
  flamethrower_reload: { rec: one("flame_reload", () => ({ dur: 2.5 }), 0.1), slots: ["flame_reload"], how: "2.5 s" },
  gas_torch_fire: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "torch", k, t, { rate: 1.06 * jit(r, 0.03), dur: 2.0, fade: 0.3, hp: 900 }); }, slots: ["torch"], how: "pitched up 6 %, high-passed 900 Hz (a hiss, no roar): distinct from the Flamethrower" },
  gas_torch_reload: { rec: (c, o, t, k) => { clip(c, o, "torch_reload", k, t, { dur: 1.2, fade: 0.15 }); clip(c, o, "torch_reload", k, t + 1.6, { rate: 1.1, dur: 1.0, fade: 0.2 }); }, slots: ["torch_reload"], how: "the old canister out (0 s) and the new one in (1.6 s): the same recording twice, the second pitched up 10 %" },
  grenade_launcher_fire: { rec: shot("gl_fire", 80, 0.4, 0.25), slots: ["gl_fire"], how: "+ sub 80 Hz" },
  grenade_launcher_reload: { rec: one("gl_reload", () => ({ dur: 2.8 }), 0.1), slots: ["gl_reload"], how: "2.8 s" },
  grenade_throw: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "grenade_throw", k, t, { rate: jit(r, 0.04) }); if (k === "B") clip(c, o, "machete_swing", k, t + 0.3, { rate: 0.8, gain: 0.7, lp: 3000 }); }, slots: ["grenade_throw", "machete_swing"], how: "A: a recorded grenade throw; B: a metal click (the pin) + a slower whoosh (the throw)" },
  explosion: { rec: (c, o, t, k, s) => { const r = rng(s); const st = street(c, o, t, 1.6, 0.35, 0.12, 0.35); clip(c, st, "explosion", k, t, { rate: jit(r, 0.05) }); sub(c, st, t, 60, 0.5, 0.6); }, slots: ["explosion"], how: "pitch ±5 %, + sub, a longer city echo" },
  molotov_throw: { rec: one("molotov_throw", () => ({}), 0), slots: ["molotov_throw"], how: "as recorded" },
  molotov_land: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "molotov_land", k, t, { rate: jit(r, 0.04) }); clip(c, o, "flame", k, t + 0.05, { gain: 0.4, dur: 1.4, fade: 0.6, lp: 2500 }); }, slots: ["molotov_land", "flame"], how: "smash + the flame clip low-passed as the fire catches" },
  // zombies
  walker: { rec: (c, o, t, k, s) => { const r = rng(s); [0, 0.5, 1.0].forEach((d, i) => clip(c, o, "walker", k, t + d, { rate: [0.86, 1.0, 1.12][i]! * jit(r, 0.04), pan: [-0.5, 0.4, 0][i], lp: 2600 })); }, slots: ["walker"], how: "3 walkers from one clip: pitch 0.86 / 1.0 / 1.12 ±4 %, panned, cut above 2.6 kHz (crowd slot)" },
  runner: { rec: one("runner", (r) => ({ rate: jit(r, 0.05) }), 0), slots: ["runner"], how: "pitch ±5 %" },
  crawler: { rec: one("crawler", (r) => ({ rate: jit(r, 0.05), lp: 3000 }), 0), slots: ["crawler"], how: "pitch ±5 %, cut above 3 kHz" },
  spitter: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "spitter", k, t, { rate: jit(r, 0.04), dur: 0.62, fade: 0.08 }); clip(c, o, "spit", k, t + 0.6, { rate: jit(r, 0.05), gain: 0.45 }); }, slots: ["spitter", "spit"], how: "a gurgling throat cut to the 0.6 s windup (the warning, kept loudest), then a quieter spit" },
  bloater_swell: { rec: one("bloater_swell", () => ({ rate: 0.85, rateTo: 1.2, dur: 1.0, fade: 0.08 }), 0), slots: ["bloater_swell"], how: "pitch rising 0.85 → 1.2 over the 1 s fuse" },
  bloater_blast: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "bloater_blast", k, t, { rate: jit(r, 0.05) }); sub(c, o, t, 70, 0.4, 0.3); }, slots: ["bloater_blast"], how: "+ sub" },
  brute_roar: { rec: one("brute_roar", (r) => ({ rate: 0.85 * jit(r, 0.03) }), 0), slots: ["brute_roar"], how: "pitched down 15 % (bigger body)" },
  brute_windup: { rec: (c, o, t, k, s) => { const r = rng(s); clip(c, o, "brute_windup", k, t, { rate: 0.85 * jit(r, 0.03), dur: 0.5, fade: 0.04 }); clip(c, o, "heavy_step", k, t + 0.5, { rate: 1.1 }); }, slots: ["brute_windup", "heavy_step"], how: "grunt cut to 0.5 s, then the hit (a heavy thud) lands at 0.5 s" },
  boss_warning: { rec: (c, o, t, k) => { [0, 0.95, 1.8, 2.5, 3.1, 3.6].forEach((d, i) => clip(c, o, "heavy_step", k, t + d, { rate: 0.7, gain: 0.25 + i * 0.15, lp: 900 + i * 300 })); clip(c, o, "enrage", k, t + 2.4, { rate: 0.6, gain: 0.4, lp: 1200, dur: 1.8, fade: 0.6 }); }, slots: ["heavy_step", "enrage"], how: "6 footsteps pitched down 30 %, louder and brighter as it nears, + a far growl" },
  boss_slam: { rec: (c, o, t, k) => { clip(c, o, "enrage", k, t, { rate: 0.65, rateTo: 0.8, dur: 1.2, fade: 0.08, gain: 0.7 }); clip(c, o, "slam", k, t + 1.2, { rate: 0.85 }); sub(c, o, t + 1.2, 55, 0.6, 0.6); }, slots: ["enrage", "slam"], how: "a straining roar (pitch rising) for the 1.2 s telegraph, then the slam + sub" },
  boss_charge: { rec: (c, o, t, k) => { clip(c, o, "heavy_step", k, t, { rate: 0.6, lp: 1500 }); clip(c, o, "heavy_step", k, t + 0.45, { rate: 0.6, lp: 1500 }); for (let i = 0; i < 6; i++) clip(c, o, "heavy_step", k, t + 1.0 + i * 0.12, { rate: 0.75, gain: 0.5 + i * 0.08 }); clip(c, o, "crash", k, t + 1.75); }, slots: ["heavy_step", "crash"], how: "two scraping stamps (1.0 s telegraph), a run of steps, the car crash" },
  boss_throw: { rec: (c, o, t, k) => { clip(c, o, "tear", k, t, { rate: 0.8, dur: 1.0, fade: 0.1 }); clip(c, o, "slam", k, t + 1.6, { rate: 1.1, gain: 0.8 }); }, slots: ["tear", "slam"], how: "concrete tearing (1.0 s lift), the chunk lands at 1.6 s" },
  boss_enrage: { rec: (c, o, t, k) => { clip(c, o, "enrage", k, t, { rate: 0.8 }); clip(c, o, "enrage", k, t + 0.04, { rate: 0.62, gain: 0.7 }); }, slots: ["enrage"], how: "the roar twice at once (0.8 and 0.62 pitch): one huge throat" },
  car_alarm: { rec: one("car_alarm", () => ({ dur: 2.6, fade: 0.2 }), 0.15), slots: ["car_alarm"], how: "2.6 s" },
  stampede: { rec: (c, o, t, k) => { clip(c, o, "stampede", k, t, { dur: 3.0, fade: 0.2, lp: 2500, gain: 1 }); const g = c.createGain(); g.connect(o); g.gain.setValueAtTime(0.3, t); g.gain.linearRampToValueAtTime(1, t + 3); clip(c, g, "stampede", k, t, { rate: 0.7, dur: 3, lp: 400 }); }, slots: ["stampede"], how: "the crowd + a pitched-down copy (−30 %) swelling in: the rumble comes nearer" },
  gas_leak: { rec: one("gas_leak", () => ({ dur: 2.8, fade: 0.3 }), 0), slots: ["gas_leak"], how: "2.8 s" },
  flare: { rec: one("flare", () => ({ dur: 1.8, fade: 0.3 }), 0), slots: ["flare"], how: "1.8 s" },
  crate_land: { rec: one("crate_land", () => ({}), 0.2), slots: ["crate_land"], how: "as recorded + slap" },
  power_down: { rec: one("power_down", () => ({ dur: 2.0, fade: 0.4 }), 0), slots: ["power_down"], how: "2 s" },
  survivor_help: { rec: (c, o, t, k) => { const st = street(c, o, t, 1.5, 0.35, 0.12, 0.3); clip(c, st, "survivor_help", k, t, { lp: 3500, gain: 0.9 }); }, slots: ["survivor_help"], how: "a far voice: cut above 3.5 kHz, a long street echo" },
  survivor_saved: { rec: (c, o, t, k) => { clip(c, o, "survivor_saved", k, t); osc(c, o, t + 0.15, 0.5, { type: "triangle", f: 784, g: 0.12 }); osc(c, o, t + 0.33, 0.6, { type: "triangle", f: 1046, g: 0.12 }); }, slots: ["survivor_saved"], how: "the voice + a soft two-note chime (code)" },
};

/** Busy-wave walker: one of the two walker clips (or a crawler 1 time in 8), pitch 0.8–1.2, its own start offset. */
export function walkerVoice(c: Ctx, into: AudioNode, t: number, seed: number, k: Cand, g: number): void {
  const r = rng(seed);
  const slot = r() < 0.12 ? "crawler" : "walker";
  const kk: Cand = r() < 0.3 ? (k === "A" ? "B" : "A") : k;
  clip(c, into, slot, kk, t, { rate: 0.8 + r() * 0.4, gain: g, offset: r() * 0.15, lp: 2600 });
}

// ---- ambience (A) ----
export const STAGE_PARTS: Record<string, { parts: [string, number][]; lp: number; how: string }> = {
  evening: { parts: [["amb_evening", 1]], lp: 9000, how: "traffic bed, open (low-pass 9 kHz)" },
  panic: { parts: [["amb_panic", 1], ["amb_evening", 0.3]], lp: 7000, how: "sirens over the Evening bed at −10 dB, low-pass 7 kHz" },
  breakdown: { parts: [["amb_breakdown", 1], ["amb_panic", 0.25]], lp: 6000, how: "fire over the Panic loop at −12 dB, low-pass 6 kHz" },
  ruins: { parts: [["amb_ruins", 1]], lp: 4500, how: "wind and creaks, low-pass 4.5 kHz" },
  collapse: { parts: [["amb_collapse", 1]], lp: 3000, how: "low wind, darkest filter (3 kHz)" },
  collapse_ash: { parts: [["amb_ash", 0.8], ["amb_collapse", 0.6]], lp: 3500, how: "embers over the Collapse wind, no rain" },
};
/** Plays a stage's R1 ambience (+ its rain bed) into out from t; returns the sources (to stop them). */
export function stageAmbience(c: Ctx, out: AudioNode, stage: string, k: Cand, rain: "drizzle" | "heavy" | null, t: number, level = 0.56): AudioBufferSourceNode[] {
  const sp = STAGE_PARTS[stage]!;
  const f = filter(c, out, "lowpass", sp.lp);
  const hp = filter(c, f, "highpass", 50);
  const g = gain(c, hp, level);
  const srcs: AudioBufferSourceNode[] = [];
  for (const [slot, gg] of sp.parts) { const s = clip(c, g, slot, k, t, { gain: gg, loop: true }); if (s) srcs.push(s); }
  if (rain) { const s = clip(c, gain(c, out, level), rain === "heavy" ? "rain_heavy" : "rain_drizzle", k, t, { gain: rain === "heavy" ? 0.55 : 0.3, loop: true }); if (s) srcs.push(s); }
  return srcs;
}
