// "Now": today's placeholder cues, ported from apps/client/src/audio/placeholderSfx.ts (Stories 3.x–7.12) so they
// play through this page's buses and render offline. Same recipes and numbers; only the output node is a parameter.
// The game's SFX master (0.25) is applied by the caller (NOW_MASTER), so "Now" plays at today's level.
import { bufs, type Ctx } from "./dsp";

export const NOW_MASTER = 0.25;

function burst(c: Ctx, out: AudioNode, at: number, durS: number, gain: number, filterHz: number): void {
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true;
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filterHz;
  const g = c.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + durS);
  src.connect(f).connect(g).connect(out); src.start(at); src.stop(at + durS);
}
function sweep(c: Ctx, out: AudioNode, at: number, durS: number, gain: number, fromHz: number, toHz: number): void {
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true;
  const f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.5;
  f.frequency.setValueAtTime(fromHz, at); f.frequency.exponentialRampToValueAtTime(toHz, at + durS);
  const g = c.createGain(); g.gain.setValueAtTime(0.001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + durS * 0.3); g.gain.exponentialRampToValueAtTime(0.001, at + durS);
  src.connect(f).connect(g).connect(out); src.start(at); src.stop(at + durS);
}
function tone(c: Ctx, out: AudioNode, at: number, durS: number, gain: number, hz: number): void {
  const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = hz;
  const g = c.createGain(); g.gain.setValueAtTime(0.001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, at + durS);
  o.connect(g).connect(out); o.start(at); o.stop(at + durS + 0.02);
}
function click(c: Ctx, out: AudioNode, at: number, hz: number, gain: number): void {
  const o = c.createOscillator(); o.frequency.value = hz;
  const g = c.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.04);
  o.connect(g).connect(out); o.start(at); o.stop(at + 0.05);
}
function sawVoices(c: Ctx, into: AudioNode, at: number, dur: number, detunes: number[], f: (o: OscillatorNode, d: number) => void, mod: AudioNode | null): void {
  for (const d of detunes) {
    const o = c.createOscillator(); o.type = "sawtooth"; f(o, d);
    if (mod) mod.connect(o.frequency);
    o.connect(into); o.start(at); o.stop(at + dur);
  }
}
function lfo(c: Ctx, at: number, dur: number, hz: number, depth: number): GainNode {
  const o = c.createOscillator(); o.frequency.value = hz; const g = c.createGain(); g.gain.value = depth;
  o.connect(g); o.start(at); o.stop(at + dur); return g;
}
function noiseInto(c: Ctx, out: AudioNode, at: number, durS: number, gain: number, src0: number, q = 0, type: BiquadFilterType = "lowpass"): void {
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = src0; if (q) f.Q.value = q;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(out); src.start(at); src.stop(at + durS);
  void durS;
}
function roar(c: Ctx, out: AudioNode, at: number): void {
  const dur = 1.1;
  const g = c.createGain(); g.gain.setValueAtTime(0.001, at); g.gain.exponentialRampToValueAtTime(0.5, at + 0.12);
  g.gain.exponentialRampToValueAtTime(0.25, at + 0.7); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(900, at); lp.frequency.exponentialRampToValueAtTime(300, at + dur);
  lp.connect(g).connect(out);
  sawVoices(c, lp, at, dur, [0, 23], (o, d) => { o.frequency.setValueAtTime(95, at); o.frequency.exponentialRampToValueAtTime(62, at + dur); o.detune.value = d; }, lfo(c, at, dur, 31, 18));
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true;
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2; bp.frequency.setValueAtTime(700, at); bp.frequency.exponentialRampToValueAtTime(250, at + dur);
  src.connect(bp).connect(lp); src.start(at); src.stop(at + dur);
}
function shriek(c: Ctx, out: AudioNode, at: number): void {
  const dur = 0.42;
  const g = c.createGain(); g.gain.setValueAtTime(0.001, at); g.gain.exponentialRampToValueAtTime(0.32, at + 0.04);
  g.gain.exponentialRampToValueAtTime(0.12, at + 0.25); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 2.5;
  bp.frequency.setValueAtTime(1800, at); bp.frequency.exponentialRampToValueAtTime(2600, at + 0.08); bp.frequency.exponentialRampToValueAtTime(1100, at + dur);
  bp.connect(g).connect(out);
  sawVoices(c, bp, at, dur, [0, 37], (o, d) => { o.frequency.setValueAtTime(900 + d, at); o.frequency.exponentialRampToValueAtTime(1500 + d, at + 0.07); o.frequency.exponentialRampToValueAtTime(620 + d, at + dur); }, lfo(c, at, dur, 23, 60));
  const hiss = c.createGain(); hiss.gain.value = 0.35; hiss.connect(bp);
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true; src.connect(hiss); src.start(at); src.stop(at + dur);
}
function gurgle(c: Ctx, out: AudioNode, at: number): void {
  const dur = 0.6;
  const g = c.createGain(); g.gain.setValueAtTime(0.001, at); g.gain.exponentialRampToValueAtTime(0.3, at + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 3; bp.frequency.setValueAtTime(260, at); bp.frequency.exponentialRampToValueAtTime(520, at + dur);
  bp.connect(g).connect(out);
  const o = c.createOscillator(); o.type = "square"; o.frequency.setValueAtTime(90, at); o.frequency.exponentialRampToValueAtTime(150, at + dur);
  lfo(c, at, dur, 14, 40).connect(o.frequency); o.connect(bp); o.start(at); o.stop(at + dur);
  const h = c.createGain(); h.gain.value = 0.2; h.connect(bp);
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true; src.connect(h); src.start(at); src.stop(at + dur);
}
function swellRise(c: Ctx, out: AudioNode, at: number, dur: number): void {
  const g = c.createGain(); g.gain.setValueAtTime(0.001, at); g.gain.exponentialRampToValueAtTime(0.35, at + dur * 0.92); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 4; bp.frequency.setValueAtTime(180, at); bp.frequency.exponentialRampToValueAtTime(900, at + dur);
  bp.connect(g).connect(out);
  const o = c.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(220, at + dur);
  const w = c.createOscillator(); w.frequency.setValueAtTime(8, at); w.frequency.linearRampToValueAtTime(22, at + dur);
  const wg = c.createGain(); wg.gain.value = 25; w.connect(wg).connect(o.frequency); w.start(at); w.stop(at + dur);
  o.connect(bp); o.start(at); o.stop(at + dur);
  const h = c.createGain(); h.gain.value = 0.15; h.connect(bp);
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true; src.connect(h); src.start(at); src.stop(at + dur);
}
function chainsaw(c: Ctx, out: AudioNode, t: number, dur: number): void {
  const o2 = c.createGain(); o2.gain.setValueAtTime(0.001, t); o2.gain.exponentialRampToValueAtTime(0.16, t + 0.08);
  o2.gain.setValueAtTime(0.16, t + dur - 0.08); o2.gain.exponentialRampToValueAtTime(0.001, t + dur); o2.connect(out);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; lp.connect(o2);
  const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = 112;
  const chop = c.createGain(); chop.gain.value = 0.6; lfo(c, t, dur, 22, 0.4).connect(chop.gain);
  o.connect(chop).connect(lp); o.start(t); o.stop(t + dur);
  const h = c.createGain(); h.gain.value = 0.25; h.connect(lp);
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true; src.connect(h); src.start(t); src.stop(t + dur);
}
function flame(c: Ctx, out: AudioNode, t: number, dur: number): void {
  const o2 = c.createGain(); o2.gain.setValueAtTime(0.001, t); o2.gain.exponentialRampToValueAtTime(0.2, t + 0.1);
  o2.gain.setValueAtTime(0.2, t + dur - 0.1); o2.gain.exponentialRampToValueAtTime(0.001, t + dur); o2.connect(out);
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 0.7; bp.connect(o2);
  const fl = c.createGain(); fl.gain.value = 0.75; lfo(c, t, dur, 9, 0.25).connect(fl.gain);
  const src = c.createBufferSource(); src.buffer = bufs(c).white; src.loop = true; src.connect(fl).connect(bp); src.start(t); src.stop(t + dur);
}
function alarm(c: Ctx, out: AudioNode, t: number, dur: number): void {
  const g = c.createGain(); g.gain.value = 0.18; g.gain.setValueAtTime(0.18, t + dur - 0.02); g.gain.linearRampToValueAtTime(0.0001, t + dur); g.connect(out);
  const o = c.createOscillator(); o.type = "square"; o.frequency.value = 900;
  const l = c.createOscillator(); l.type = "square"; l.frequency.value = 2.5; const lg = c.createGain(); lg.gain.value = 250;
  l.connect(lg).connect(o.frequency); o.connect(g); o.start(t); l.start(t); o.stop(t + dur); l.stop(t + dur);
}

type NowCue = (c: Ctx, out: AudioNode, t: number) => void;
const pistol: NowCue = (c, o, t) => { burst(c, o, t, 0.06, 0.9, 3500); click(c, o, t, 200, 0.5); };
const reload: NowCue = (c, o, t) => { click(c, o, t, 900, 0.3); click(c, o, t + 0.12, 700, 0.3); };
/** Plays the reload start, then "reloaded" after the weapon's reload time (as FxView does). */
const reloadAfter = (s: number): NowCue => (c, o, t) => { reload(c, o, t); click(c, o, t + s, 1200, 0.35); };
const repeat = (cue: NowCue, n: number, hz: number): NowCue => (c, o, t) => { for (let i = 0; i < n; i++) cue(c, o, t + i / hz); };

/** Today's cue for each proposal slot (null = today the game plays nothing there). */
export const NOW: Record<string, NowCue | null> = {
  // weapons (FxView: guns without their own entry use the Pistol's shot; every reload uses the same two clicks)
  pistol_fire: pistol,
  smg_fire: repeat(pistol, 10, 12),
  hunting_rifle_fire: pistol,
  shotgun_fire: (c, o, t) => { burst(c, o, t, 0.16, 1, 1400); click(c, o, t, 90, 0.8); },
  assault_rifle_fire: repeat((c, o, t) => { burst(c, o, t, 0.045, 0.8, 4200); click(c, o, t, 260, 0.4); }, 6, 6),
  grenade_launcher_fire: (c, o, t) => { click(c, o, t, 220, 0.5); burst(c, o, t, 0.06, 0.5, 600); },
  machete_fire: (c, o, t) => sweep(c, o, t, 0.12, 0.5, 900, 3200),
  fire_axe_fire: (c, o, t) => { sweep(c, o, t, 0.2, 0.6, 400, 1600); burst(c, o, t + 0.12, 0.08, 0.6, 300); },
  chainsaw_fire: (c, o, t) => chainsaw(c, o, t, 2),
  flamethrower_fire: (c, o, t) => flame(c, o, t, 2),
  gas_torch_fire: (c, o, t) => flame(c, o, t, 2),
  pistol_reload: reloadAfter(1.0), smg_reload: reloadAfter(1.6), hunting_rifle_reload: reloadAfter(2.5), shotgun_reload: reloadAfter(2.5),
  assault_rifle_reload: reloadAfter(2.0), grenade_launcher_reload: reloadAfter(3.0), flamethrower_reload: reloadAfter(3.0), gas_torch_reload: reloadAfter(3.0),
  machete_hit: (c, o, t) => burst(c, o, t, 0.05, 0.4, 500), fire_axe_hit: (c, o, t) => burst(c, o, t, 0.05, 0.4, 500),
  chainsaw_start: null,
  grenade_throw: null, molotov_throw: null,
  explosion: (c, o, t) => { burst(c, o, t, 0.5, 1, 140); burst(c, o, t + 0.03, 0.3, 0.7, 1100); },
  molotov_land: null,
  // zombies
  walker: null, crawler: null,
  runner: shriek,
  spitter: gurgle,
  spitter_spit: (c, o, t) => { burst(c, o, t, 0.08, 0.5, 700); sweep(c, o, t, 0.15, 0.3, 1400, 400); },
  bloater_swell: (c, o, t) => swellRise(c, o, t, 1.0),
  bloater_blast: (c, o, t) => { burst(c, o, t, 0.22, 0.9, 260); sweep(c, o, t + 0.03, 0.5, 0.35, 1800, 500); },
  brute_roar: roar,
  brute_windup: null,
  boss_warning: (c, o, t) => { burst(c, o, t, 1.2, 0.9, 90); burst(c, o, t + 1.0, 1.4, 1, 70); burst(c, o, t + 2.2, 1.6, 1, 60); },
  boss_slam: (c, o, t) => { burst(c, o, t + 1.2, 0.45, 1, 110); burst(c, o, t + 1.23, 0.3, 0.7, 700); click(c, o, t + 1.25, 70, 0.9); },
  boss_charge: (c, o, t) => { sweep(c, o, t, 0.4, 0.5, 300, 120); sweep(c, o, t + 0.45, 0.4, 0.5, 300, 120); burst(c, o, t + 1, 0.7, 0.8, 140); sweep(c, o, t + 1, 0.7, 0.4, 200, 600); burst(c, o, t + 1.7, 0.5, 1, 90); burst(c, o, t + 1.72, 0.25, 0.8, 1200); click(c, o, t + 1.74, 60, 1); },
  boss_throw: (c, o, t) => { sweep(c, o, t, 0.9, 0.5, 90, 220); burst(c, o, t + 1.6, 0.35, 0.9, 130); click(c, o, t + 1.62, 80, 0.8); },
  boss_enrage: (c, o, t) => { roar(c, o, t); roar(c, o, t + 0.2); roar(c, o, t + 0.4); },
  // events
  car_alarm: (c, o, t) => { click(c, o, t, 2200, 0.35); click(c, o, t + 0.14, 2200, 0.35); alarm(c, o, t + 0.6, 2); },
  stampede: (c, o, t) => { burst(c, o, t, 0.9, 0.7, 110); burst(c, o, t + 0.8, 1.0, 0.85, 95); burst(c, o, t + 1.7, 1.3, 1, 85); },
  gas_leak: (c, o, t) => { burst(c, o, t, 2.2, 0.35, 5200); burst(c, o, t + 1.8, 2.0, 0.3, 4800); },
  flare: (c, o, t) => { click(c, o, t, 900, 0.5); burst(c, o, t + 0.05, 1.2, 0.3, 2600); },
  crate_land: (c, o, t) => { burst(c, o, t, 0.35, 0.9, 140); click(c, o, t + 0.02, 300, 0.3); },
  power_down: (c, o, t) => { burst(c, o, t, 0.3, 0.9, 160); sweep(c, o, t + 0.05, 1.6, 0.3, 120, 30); },
  survivor_help: (c, o, t) => { sweep(c, o, t, 0.35, 0.25, 700, 520); sweep(c, o, t + 0.45, 0.45, 0.25, 760, 480); },
  survivor_saved: (c, o, t) => { tone(c, o, t, 0.2, 0.3, 784); tone(c, o, t + 0.18, 0.35, 0.3, 1046); },
};
void noiseInto;
