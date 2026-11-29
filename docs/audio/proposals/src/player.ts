// The page's audio engine: 3 buses (music / SFX / ambience) under one master, a limiter on the master, the
// voice limit + positional volume/pan used by the busy wave. The same graph is built in an OfflineAudioContext
// for the level checks, so the numbers on the page come from the exact code that plays.
import { gain, rng, type Ctx } from "./dsp";
import { NOW, NOW_MASTER } from "./now";
import { KITS, WEAPON_SOUNDS } from "./weapons";
import { ZOMBIE_SOUNDS, walker } from "./zombies";
import type { Loop } from "./ambienceTakes";
import LEVELS from "../levels.json";

export const BUS_BASE = { music: 0.5, sfx: 0.9, amb: 0.6 };
export interface Graph { c: Ctx; music: GainNode; sfx: GainNode; amb: GainNode; crowd: GainNode; master: GainNode; limiter: DynamicsCompressorNode | null; out: AudioNode }

export function buildGraph(c: Ctx, dest: AudioNode, limiterOn = true): Graph {
  const master = c.createGain(); master.gain.value = 1;
  let limiter: DynamicsCompressorNode | null = null;
  if (limiterOn) {
    // fast, hard compressor = a limiter: −3 dBFS threshold, 20:1, 2 ms attack, 150 ms release; then a soft ceiling
    limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.15;
    const ceil = c.createWaveShaper();
    const cur = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const x = (i / 2047) * 2 - 1, a = Math.abs(x); cur[i] = Math.sign(x) * (a < 0.89 ? a : 0.89 + 0.11 * Math.tanh((a - 0.89) / 0.11)); }
    ceil.curve = cur as Float32Array<ArrayBuffer>;
    // Chromium's compressor adds a fixed make-up gain (+1.71 dB at these settings, measured): take it back out
    const makeup = c.createGain(); makeup.gain.value = Math.pow(10, -1.71 / 20);
    master.connect(limiter).connect(makeup).connect(ceil).connect(dest);
  } else master.connect(dest);
  const bus = (g: number) => { const n = c.createGain(); n.gain.value = g; n.connect(master); return n; };
  const sfx = bus(BUS_BASE.sfx);
  const crowd = c.createGain(); crowd.connect(sfx);
  return { c, music: bus(BUS_BASE.music), sfx, amb: bus(BUS_BASE.amb), crowd, master, limiter, out: dest };
}

export type Section = "weapon" | "zombie";
const levels = LEVELS as { gain: Record<string, number>; stats: Record<string, { peak: number; rms: number }>; busy?: Record<string, BusyStats>; amb?: Record<string, { peak: number; rms: number }> };
export const LEVEL_DATA = levels;
/** Peak targets (dBFS at the output, sliders at 100 %) that each take's cue is normalized to. */
export function targetDb(id: string): number {
  const T: Record<string, number> = {
    pistol_fire: -9, smg_fire: -9, assault_rifle_fire: -9, hunting_rifle_fire: -7, shotgun_fire: -7, grenade_launcher_fire: -8, explosion: -6,
    machete_fire: -15, fire_axe_fire: -14, machete_hit: -11, fire_axe_hit: -10, chainsaw_fire: -12, chainsaw_start: -13, flamethrower_fire: -12, gas_torch_fire: -13,
    grenade_throw: -15, molotov_throw: -15, molotov_land: -10,
    walker: -20, crawler: -16, runner: -11, spitter: -12, bloater_swell: -12, bloater_blast: -10, brute_roar: -9, brute_windup: -10,
    boss_warning: -7, boss_slam: -6, boss_charge: -6, boss_throw: -7, boss_enrage: -6,
    car_alarm: -13, stampede: -9, gas_leak: -13, flare: -15, crate_land: -12, power_down: -12, survivor_help: -15, survivor_saved: -16,
  };
  return (T[id] ?? (id.endsWith("_reload") ? -14 : -12)) - 3; // −3 dB for all: closer to today's levels, more headroom
}

/** Plays one cue (Now or a take) at t into `into` (a node that feeds the SFX or crowd bus). */
export function cue(c: Ctx, into: AudioNode, take: string, id: string, t: number, seed = 1): boolean {
  if (take === "Now") {
    const f = NOW[id];
    if (!f) return false;
    f(c, gain(c, into, NOW_MASTER / BUS_BASE.sfx), t);
    return true;
  }
  const g = gain(c, into, levels.gain[take + ":" + id] ?? 0.5);
  if (take.startsWith("WS")) {
    const w = WEAPON_SOUNDS.find((s) => s.id === id);
    if (!w) return false;
    w.rec(c, g, t, KITS[take]!);
    return true;
  }
  const z = ZOMBIE_SOUNDS.find((s) => s.id === id);
  if (!z) return false;
  z.rec(c, g, t, take === "ZS2", seed);
  return true;
}
export function cueDur(id: string): number {
  return (WEAPON_SOUNDS.find((s) => s.id === id) ?? ZOMBIE_SOUNDS.find((s) => s.id === id))?.durS ?? 1;
}

export function loopSource(c: Ctx, l: Loop, out: AudioNode, t: number, rate: number): AudioBufferSourceNode {
  const b = c.createBuffer(2, l.L.length, rate);
  b.getChannelData(0).set(l.L); b.getChannelData(1).set(l.R);
  const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(out); s.start(t);
  return s;
}

// ---------------- busy wave ----------------
export const VOICE_LIMITS: Record<string, number> = { walker: 6, crawler: 2, runner: 3, spitter: 3, bloater: 2, brute: 2, behemoth: 1, event: 1, gun: 6 };
export const WALKER_RETRIGGER_S = 0.08;
/** Positional rule: full volume within 2 m, silent at 24 m (curve ^1.6); pan = x / 12 m, at most ±0.85. */
export function posGain(x: number, y: number): number { const d = Math.hypot(x, y); return Math.pow(Math.max(0, Math.min(1, 1 - (d - 2) / 22)), 1.6); }
export function posPan(x: number): number { return Math.max(-0.85, Math.min(0.85, x / 12)); }

export interface BusyStats { attempts: number; played: number; dropped: number; stolen: number; peakDb?: number; prePeakDb?: number; noLimitPrePeakDb?: number; warnOverCrowdDb?: Record<string, number> }
/** Where the busy wave's sounds come from (default: the v1 cues). R1 plugs its recordings in here. */
export interface BusySource { walker(c: Ctx, into: AudioNode, t: number, seed: number): void; cue(c: Ctx, into: AudioNode, id: string, t: number, seed: number): void; label?: string }
export interface BusyOpts { limit: boolean; duck: boolean; stems?: "all" | "crowd" | "warn"; ambience?: Loop | null; ambRate?: number; ambGain?: number; source?: BusySource; ambLoops?: (into: AudioNode, t: number, stop: number) => void }
export const BUSY_S = 8.6;
export const BUSY_WARNINGS: { id: string; at: number; x: number; y: number; label: string }[] = [
  { id: "brute_roar", at: 0.8, x: 6, y: 2, label: "Brute roar" },
  { id: "brute_windup", at: 3.0, x: 4, y: 1, label: "Brute wind-up" },
  { id: "runner", at: 4.2, x: -8, y: 3, label: "Runner shriek" },
  { id: "brute_windup", at: 5.9, x: 2.5, y: 0.5, label: "Brute wind-up" },
  { id: "spitter", at: 6.9, x: -5, y: -6, label: "Spitter gurgle" },
];

interface Voice { end: number; prio: number; g: GainNode }
/** Schedules the whole 8.6 s wave from t0 (live or offline). */
export function busyWave(g: Graph, t0: number, mode: "Now" | "ZS1" | "ZS2" | "RA" | "RB", o: BusyOpts): BusyStats {
  const c = g.c;
  const st: BusyStats = { attempts: 0, played: 0, dropped: 0, stolen: 0 };
  const want = (k: "crowd" | "warn" | "other") => !o.stems || o.stems === "all" || o.stems === k;
  const placed = (into: AudioNode, x: number, y: number, extra = 1) => { const p = c.createStereoPanner(); p.pan.value = posPan(x); p.connect(into); return gain(c, p, posGain(x, y) * extra); };
  if (o.ambience && want("other")) loopSource(c, o.ambience, gain(c, g.amb, o.ambGain ?? 1), t0, o.ambRate ?? 22050).stop(t0 + BUSY_S);
  if (o.ambLoops && want("other")) o.ambLoops(g.amb, t0, t0 + BUSY_S);
  const src = o.source;
  // 40 walkers around the player, 3–20 m away, each trying to groan every 1.5–4 s
  const r = rng(99);
  const att: { t: number; x: number; y: number; seed: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = 3 + r() * 17, x = Math.cos(a) * d, y = Math.sin(a) * d;
    for (let t = r() * 2.5; t < BUSY_S - 1.2; t += 1.5 + r() * 2.5) att.push({ t, x, y, seed: i * 31 + Math.round(t * 10) });
  }
  att.sort((p, q) => p.t - q.t);
  const active: Voice[] = [];
  let lastStart = -1;
  const walkGain = levels.gain[mode + ":walker"] ?? 0.5;
  for (const a of att) {
    st.attempts++;
    if (mode === "Now") { st.dropped++; continue; } // today walkers make no sound
    const t = t0 + a.t, prio = posGain(a.x, a.y);
    for (let i = active.length - 1; i >= 0; i--) if ((active[i] as Voice).end <= t) active.splice(i, 1);
    if (o.limit) {
      if (t - lastStart < WALKER_RETRIGGER_S) { st.dropped++; continue; }
      if (active.length >= (VOICE_LIMITS.walker as number)) {
        let lo = 0;
        for (let i = 1; i < active.length; i++) if ((active[i] as Voice).prio < (active[lo] as Voice).prio) lo = i;
        const v = active[lo] as Voice;
        if (v.prio >= prio) { st.dropped++; continue; }
        v.g.gain.setTargetAtTime(0, t, 0.015); active.splice(lo, 1); st.stolen++;
      }
    }
    lastStart = t;
    st.played++;
    if (!want("crowd")) continue;
    const vg = gain(c, placed(g.crowd, a.x, a.y), 1);
    if (src) src.walker(c, vg, t, a.seed);
    else walker(c, gain(c, vg, walkGain * 1.6), t, mode === "ZS2", a.seed); // ×1.6: one groan alone (the card plays 3 at once)
    active.push({ end: t + 1.6, prio, g: vg });
  }
  // the player's gun: Assault Rifle bursts, then a reload at 5.0 s
  const kit = mode === "Now" ? "Now" : "WS1";
  if (want("other")) {
    for (const at of [0.2, 1.7, 3.3, 7.4]) { if (src) src.cue(c, g.sfx, "assault_rifle_fire", t0 + at, Math.round(at * 10)); else cue(c, g.sfx, kit, "assault_rifle_fire", t0 + at); }
    if (src) src.cue(c, g.sfx, "assault_rifle_reload", t0 + 4.9, 1); else cue(c, g.sfx, kit, "assault_rifle_reload", t0 + 4.9);
  }
  // the warnings, positional, with the crowd ducked 6 dB while one plays
  for (const w of BUSY_WARNINGS) {
    const t = t0 + w.at;
    if (o.duck && mode !== "Now") { g.crowd.gain.setTargetAtTime(0.5, t, 0.01); g.crowd.gain.setTargetAtTime(1, t + cueDur(w.id) * 0.8, 0.12); }
    if (want("warn")) { if (src) src.cue(c, placed(g.sfx, w.x, w.y, 1.4), w.id, t, 7); else cue(c, placed(g.sfx, w.x, w.y, 1.4), mode, w.id, t, 7); }
  }
  return st;
}
