// Section B (Story 9.10): the arsenal as two kits. Every weapon uses the same layer recipe (crack, body, sub
// thump, mechanics, tail); a kit only changes the shared knobs, so the whole arsenal sounds like one world.
import { drive, echo, envelope, gain, metal, noise, osc, rng, slide, thunk, type Ctx } from "./dsp";

export interface Kit {
  code: string;
  /** sub thump level (0–1) */ sub: number;
  /** street echo level, delay (s), feedback */ tail: number; slapS: number; fb: number;
  /** saturation */ drive: number;
  /** crack brightness multiplier */ bright: number;
  /** echo low-pass (Hz): a far echo is darker */ tailHz: number;
}
export const KITS: Record<string, Kit> = {
  WS1: { code: "WS1", sub: 0.35, tail: 0.28, slapS: 0.045, fb: 0.22, drive: 0.15, bright: 1.0, tailHz: 3200 },
  WS2: { code: "WS2", sub: 1.0, tail: 0.42, slapS: 0.16, fb: 0.38, drive: 0.55, bright: 0.8, tailHz: 1600 },
};

interface Shot { crack: number; body: number; bodyHz: number; thumpHz: number; len: number; tailK?: number }
/** One gunshot through the kit: returns nothing; plays at t into out. */
function shot(c: Ctx, out: AudioNode, t: number, k: Kit, s: Shot): void {
  const sum = gain(c, drive(c, out, k.drive), 1);
  const tailIn = echo(c, out, k.slapS, k.fb, k.tailHz, k.tail * (s.tailK ?? 1), 0.6 + (s.tailK ?? 1) * 0.4, t);
  sum.connect(tailIn);
  noise(c, sum, t, 0.012 + s.len * 0.15, { type: "highpass", f: 2600 * k.bright, g: 0.9 * s.crack, a: 0.0004 });
  noise(c, sum, t, s.len, { type: "bandpass", f: s.bodyHz, f2: s.bodyHz * 0.6, q: 0.8, g: 0.9 * s.body, a: 0.001 });
  osc(c, sum, t, s.len * 1.8, { f: s.thumpHz, f2: 38, g: 0.8 * k.sub, a: 0.002 });
  noise(c, sum, t, s.len * 2.5, { type: "lowpass", f: 900, g: 0.12 * s.body, a: 0.004, buf: "pink" });
}

type Rec = (c: Ctx, out: AudioNode, t: number, k: Kit) => void;
const burstOf = (n: number, hz: number, s: Shot, jitterSeed: number): Rec => (c, o, t, k) => {
  const r = rng(jitterSeed);
  for (let i = 0; i < n; i++) shot(c, o, t + i / hz + r() * 0.004, k, { ...s, bodyHz: s.bodyHz * (0.94 + r() * 0.12) });
};

// mechanics, shared by every gun so the reloads read as one family
const magOut = (c: Ctx, o: AudioNode, t: number) => { metal(c, o, t, 2300, 0.5); slide(c, o, t + 0.02, 0.09, 1800, 900, 0.35); };
const magIn = (c: Ctx, o: AudioNode, t: number) => { slide(c, o, t, 0.07, 900, 1500, 0.3); thunk(c, o, t + 0.07, 180, 0.6); metal(c, o, t + 0.075, 1900, 0.55); };
function rackSlide(c: Ctx, o: AudioNode, t: number, f = 1): void {
  metal(c, o, t, 1500 * f, 0.5); slide(c, o, t + 0.01, 0.06, 2500 * f, 1200 * f, 0.4);
  metal(c, o, t + 0.11, 2600 * f, 0.7, 0.08); thunk(c, o, t + 0.11, 260 * f, 0.35, 0.05);
}
const shell = (c: Ctx, o: AudioNode, t: number) => { slide(c, o, t, 0.06, 1200, 2200, 0.25); metal(c, o, t + 0.06, 1400, 0.45, 0.03); thunk(c, o, t + 0.06, 300, 0.3, 0.04); };
const cartridge = (c: Ctx, o: AudioNode, t: number) => { metal(c, o, t, 3100, 0.35, 0.035); slide(c, o, t + 0.01, 0.04, 2500, 3500, 0.15); };

/** Kit-level wrapper for mechanical sounds: they get the same street slap as the shots, quieter. */
function mech(fn: (c: Ctx, o: AudioNode, t: number) => void): Rec {
  return (c, o, t, k) => { const g = gain(c, o, 1); g.connect(echo(c, o, k.slapS, k.fb * 0.5, k.tailHz, k.tail * 0.35, 3.2, t)); fn(c, g, t); };
}

function whoosh(c: Ctx, o: AudioNode, t: number, dur: number, f1: number, f2: number, g: number): void {
  noise(c, o, t, dur, { type: "bandpass", f: f1, f2, q: 1.6, g, a: dur * 0.55 });
  noise(c, o, t, dur, { type: "lowpass", f: f1 * 0.6, g: g * 0.4, a: dur * 0.5, buf: "pink" });
}
function chop(c: Ctx, o: AudioNode, t: number, heavy: number, k: Kit): void {
  // flesh: a wet low smack + a crunchy mid; heavy = the axe's bone crack
  noise(c, o, t, 0.09 + heavy * 0.06, { type: "bandpass", f: 700 - heavy * 200, q: 1.1, g: 0.8, a: 0.001 });
  osc(c, o, t, 0.12 + heavy * 0.08, { f: 160 - heavy * 40, f2: 50, g: 0.4 + k.sub * 0.4, a: 0.002 });
  noise(c, o, t + 0.005, 0.04, { type: "highpass", f: 3000, g: 0.25 + heavy * 0.25, a: 0.0005 });
  if (heavy) { metal(c, o, t + 0.002, 900, 0.25, 0.04); noise(c, o, t + 0.01, 0.05, { type: "bandpass", f: 2200, q: 2, g: 0.4, a: 0.001 }); }
}

function engine(c: Ctx, o: AudioNode, t: number, dur: number, rpm: (p: AudioParam) => void, g: number, k: Kit): void {
  // two-stroke: a sawtooth chopped by its own firing rate, through a band, plus chain hiss
  const out = gain(c, drive(c, o, 0.4 + k.drive * 0.5), 1);
  const env = c.createGain(); env.connect(out);
  envelope(env.gain, t, dur, g, { a: 0.05, hold: dur - 0.2 });
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2; bp.frequency.value = 1100; bp.connect(env);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(env);
  const s = c.createOscillator(); s.type = "sawtooth"; rpm(s.frequency);
  const am = c.createGain(); am.gain.value = 0.5;
  const fire = c.createOscillator(); fire.type = "square"; rpm(fire.frequency);
  const fg = c.createGain(); fg.gain.value = 0.5; fire.connect(fg).connect(am.gain);
  s.connect(am); am.connect(bp); am.connect(lp);
  s.start(t); fire.start(t); s.stop(t + dur + 0.05); fire.stop(t + dur + 0.05);
  noise(c, env, t, dur, { type: "bandpass", f: 4200, q: 0.9, g: 0.25, a: 0.05, hold: dur - 0.2 });
  if (k.sub > 0.5) osc(c, env, t, dur, { type: "triangle", f: 55, g: 0.3, a: 0.05, hold: dur - 0.2 });
}

function flameJet(c: Ctx, o: AudioNode, t: number, dur: number, torch: boolean, k: Kit): void {
  const out = gain(c, drive(c, o, k.drive * 0.4), 1);
  if (!torch) {
    // Flamethrower: a fuel "whoomp" ignition, a deep turbulent roar with a slow flutter, liquid crackle
    noise(c, out, t, 0.35, { type: "lowpass", f: 200, f2: 900, g: 0.9, a: 0.02, buf: "brown" });
    osc(c, out, t, 0.3, { f: 70, f2: 45, g: 0.5 * (0.5 + k.sub), a: 0.01 });
    const roarG = c.createGain(); roarG.connect(out); envelope(roarG.gain, t + 0.05, dur, 0.85, { a: 0.12, hold: dur - 0.45 });
    const fl = c.createGain(); fl.gain.value = 0.8; fl.connect(roarG);
    const l = c.createOscillator(); l.frequency.value = 7; const lg = c.createGain(); lg.gain.value = 0.25; l.connect(lg).connect(fl.gain); l.start(t); l.stop(t + dur + 0.1);
    noise(c, fl, t, dur + 0.05, { type: "lowpass", f: 700, g: 1, a: 0.01, hold: dur - 0.1, buf: "brown" });
    noise(c, fl, t, dur + 0.05, { type: "bandpass", f: 1400, q: 0.7, g: 0.35, a: 0.01, hold: dur - 0.1 });
    const r = rng(77);
    for (let i = 0; i < dur * 18; i++) { const at = t + 0.1 + r() * (dur - 0.2); noise(c, out, at, 0.012, { type: "highpass", f: 2500 + r() * 2500, g: 0.15 + r() * 0.2, a: 0.0005 }); }
  } else {
    // Gas torch: a spark-click ignition and a "pop", then a high, steady pressurised hiss with a blue jet
    // whistle; wider (60°) so a short airy fan, no deep roar and no liquid crackle
    metal(c, out, t, 3800, 0.4, 0.02); metal(c, out, t + 0.06, 3800, 0.4, 0.02);
    noise(c, out, t + 0.1, 0.08, { type: "bandpass", f: 900, q: 1, g: 0.8, a: 0.002 });
    noise(c, out, t + 0.1, dur, { type: "highpass", f: 2200, g: 0.55, a: 0.04, hold: dur - 0.3 });
    noise(c, out, t + 0.1, dur, { type: "bandpass", f: 5200, q: 6, g: 0.35, a: 0.05, hold: dur - 0.3 });
    noise(c, out, t + 0.1, dur, { type: "bandpass", f: 650, q: 1, g: 0.3, a: 0.05, hold: dur - 0.3, buf: "pink" });
  }
}

function blast(c: Ctx, o: AudioNode, t: number, k: Kit): void {
  const out = gain(c, drive(c, o, 0.3 + k.drive * 0.5), 1);
  out.connect(echo(c, o, k.slapS * 2.2, k.fb + 0.1, k.tailHz * 0.6, k.tail * 1.3, 1.4, t));
  noise(c, out, t, 0.02, { type: "highpass", f: 1800, g: 0.9, a: 0.0005 });
  osc(c, out, t, 0.7, { f: 80, f2: 28, g: 0.6 + 0.4 * k.sub, a: 0.003 });
  noise(c, out, t, 0.9, { type: "lowpass", f: 600, f2: 120, g: 0.95, a: 0.003, buf: "brown" });
  noise(c, out, t + 0.02, 0.5, { type: "bandpass", f: 1400, f2: 500, q: 0.6, g: 0.5, a: 0.004 });
  const r = rng(5);
  for (let i = 0; i < 14; i++) noise(c, out, t + 0.12 + r() * 0.9, 0.02, { type: "highpass", f: 2000 + r() * 4000, g: 0.08 + r() * 0.12, a: 0.0005 }); // debris
}

function glassSmash(c: Ctx, o: AudioNode, t: number): void {
  const r = rng(9);
  noise(c, o, t, 0.06, { type: "highpass", f: 2500, g: 0.9, a: 0.0005 });
  for (let i = 0; i < 12; i++) osc(c, o, t + r() * 0.25, 0.05 + r() * 0.1, { f: 2500 + r() * 5000, g: 0.12 + r() * 0.12, a: 0.0005 });
}

const S = {
  pistol: { crack: 0.9, body: 1, bodyHz: 950, thumpHz: 150, len: 0.09 },
  smg: { crack: 0.75, body: 0.8, bodyHz: 1350, thumpHz: 190, len: 0.055, tailK: 0.6 },
  rifle: { crack: 1.25, body: 1.1, bodyHz: 650, thumpHz: 95, len: 0.17, tailK: 1.7 },
  shotgun: { crack: 0.6, body: 1.35, bodyHz: 420, thumpHz: 72, len: 0.24, tailK: 1.4 },
  ar: { crack: 1.0, body: 0.95, bodyHz: 780, thumpHz: 120, len: 0.08 },
};

/** id → { label, durS (how long the clip runs), rec } */
export interface WeaponSound { id: string; weapon: string; label: string; durS: number; what: string; rec: Rec }
export const WEAPON_SOUNDS: WeaponSound[] = [
  { id: "pistol_fire", weapon: "Pistol", label: "Fire", durS: 0.8, what: "one shot (3/s in game)", rec: (c, o, t, k) => shot(c, o, t, k, S.pistol) },
  { id: "pistol_reload", weapon: "Pistol", label: "Reload 1.0 s", durS: 1.3, what: "mag out · mag in · slide", rec: mech((c, o, t) => { magOut(c, o, t); magIn(c, o, t + 0.5); rackSlide(c, o, t + 0.82); }) },
  { id: "smg_fire", weapon: "SMG", label: "Fire ×10", durS: 1.4, what: "10 shots at 12/s", rec: burstOf(10, 12, S.smg, 3) },
  { id: "smg_reload", weapon: "SMG", label: "Reload 1.6 s", durS: 1.9, what: "mag out · mag in · charging handle", rec: mech((c, o, t) => { magOut(c, o, t); magIn(c, o, t + 0.85); rackSlide(c, o, t + 1.38, 0.8); }) },
  { id: "hunting_rifle_fire", weapon: "Hunting Rifle", label: "Fire", durS: 1.6, what: "one shot + bolt cycle", rec: (c, o, t, k) => { shot(c, o, t, k, S.rifle); mech((c2, o2, t2) => { metal(c2, o2, t2, 1200, 0.45); slide(c2, o2, t2 + 0.02, 0.1, 1500, 2600, 0.3); metal(c2, o2, t2 + 0.2, 2100, 0.55); })(c, o, t + 0.45, k); } },
  { id: "hunting_rifle_reload", weapon: "Hunting Rifle", label: "Reload 2.5 s", durS: 2.8, what: "bolt open · 5 rounds · bolt shut", rec: mech((c, o, t) => { metal(c, o, t, 1200, 0.5); slide(c, o, t + 0.02, 0.1, 1500, 2600, 0.3); for (let i = 0; i < 5; i++) cartridge(c, o, t + 0.45 + i * 0.32); slide(c, o, t + 2.15, 0.1, 2600, 1500, 0.3); metal(c, o, t + 2.3, 2100, 0.6); thunk(c, o, t + 2.3, 240, 0.3); }) },
  { id: "machete_fire", weapon: "Machete", label: "Swing", durS: 0.5, what: "fast light whoosh", rec: (c, o, t) => whoosh(c, o, t, 0.13, 1100, 4200, 0.6) },
  { id: "machete_hit", weapon: "Machete", label: "Hit", durS: 0.5, what: "blade into a zombie", rec: (c, o, t, k) => { whoosh(c, o, t, 0.1, 1100, 4200, 0.4); chop(c, o, t + 0.1, 0, k); metal(c, o, t + 0.1, 3400, 0.15, 0.06); } },
  { id: "shotgun_fire", weapon: "Shotgun", label: "Fire", durS: 1.4, what: "boom + pump", rec: (c, o, t, k) => { shot(c, o, t, k, S.shotgun); mech((c2, o2, t2) => { slide(c2, o2, t2, 0.07, 700, 1400, 0.4); thunk(c2, o2, t2 + 0.07, 220, 0.5); slide(c2, o2, t2 + 0.15, 0.06, 1400, 700, 0.4); metal(c2, o2, t2 + 0.21, 1500, 0.55); })(c, o, t + 0.42, k); } },
  { id: "shotgun_reload", weapon: "Shotgun", label: "Reload 2.5 s", durS: 2.8, what: "6 shells · pump", rec: mech((c, o, t) => { for (let i = 0; i < 6; i++) shell(c, o, t + 0.1 + i * 0.33); slide(c, o, t + 2.15, 0.07, 700, 1400, 0.4); thunk(c, o, t + 2.22, 220, 0.5); metal(c, o, t + 2.36, 1500, 0.55); }) },
  { id: "assault_rifle_fire", weapon: "Assault Rifle", label: "Fire ×6", durS: 1.5, what: "6 shots at 6/s", rec: burstOf(6, 6, S.ar, 4) },
  { id: "assault_rifle_reload", weapon: "Assault Rifle", label: "Reload 2.0 s", durS: 2.3, what: "mag out · mag drops · mag in · bolt release", rec: mech((c, o, t) => { magOut(c, o, t); thunk(c, o, t + 0.3, 140, 0.3, 0.1); metal(c, o, t + 0.31, 1100, 0.2, 0.06); magIn(c, o, t + 1.05); rackSlide(c, o, t + 1.7, 1.1); }) },
  { id: "fire_axe_fire", weapon: "Fire Axe", label: "Swing", durS: 0.6, what: "slow heavy whoosh", rec: (c, o, t) => { whoosh(c, o, t, 0.24, 400, 1900, 0.75); } },
  { id: "fire_axe_hit", weapon: "Fire Axe", label: "Hit", durS: 0.7, what: "bone-crunching chop", rec: (c, o, t, k) => { whoosh(c, o, t, 0.18, 400, 1900, 0.5); chop(c, o, t + 0.17, 1, k); } },
  { id: "chainsaw_fire", weapon: "Chainsaw", label: "Cut 2 s", durS: 2.2, what: "idle → rev while cutting → idle", rec: (c, o, t, k) => engine(c, o, t, 2, (p) => { p.setValueAtTime(48, t); p.linearRampToValueAtTime(118, t + 0.25); p.setValueAtTime(118, t + 1.5); p.linearRampToValueAtTime(52, t + 1.9); }, 0.55, k) },
  { id: "chainsaw_start", weapon: "Chainsaw", label: "Start", durS: 1.6, what: "pull cord twice, catches, idles", rec: (c, o, t, k) => { slide(c, o, t, 0.22, 700, 2400, 0.5); slide(c, o, t + 0.45, 0.22, 700, 2600, 0.55); engine(c, o, t + 0.7, 0.8, (p) => { p.setValueAtTime(30, t + 0.7); p.linearRampToValueAtTime(70, t + 0.85); p.linearRampToValueAtTime(48, t + 1.1); }, 0.45, k); } },
  { id: "flamethrower_fire", weapon: "Flamethrower", label: "Fire 2 s", durS: 2.4, what: "whoomp · deep roar · liquid crackle", rec: (c, o, t, k) => flameJet(c, o, t, 2, false, k) },
  { id: "flamethrower_reload", weapon: "Flamethrower", label: "Reload 3.0 s", durS: 3.2, what: "valve shut · tank off · tank on · re-pressure", rec: mech((c, o, t) => { metal(c, o, t, 900, 0.5); noise(c, o, t + 0.02, 0.3, { type: "highpass", f: 3000, g: 0.3, a: 0.01 }); for (let i = 0; i < 5; i++) metal(c, o, t + 0.45 + i * 0.09, 2600, 0.25, 0.02); thunk(c, o, t + 1.1, 120, 0.7, 0.14); thunk(c, o, t + 1.9, 150, 0.7, 0.12); for (let i = 0; i < 5; i++) metal(c, o, t + 2.05 + i * 0.09, 2400, 0.25, 0.02); noise(c, o, t + 2.55, 0.35, { type: "bandpass", f: 2500, f2: 4500, q: 2, g: 0.4, a: 0.2 }); metal(c, o, t + 2.95, 1800, 0.5); }) },
  { id: "gas_torch_fire", weapon: "Gas torch", label: "Fire 2 s", durS: 2.4, what: "spark clicks · pop · high hiss (no roar)", rec: (c, o, t, k) => flameJet(c, o, t, 2, true, k) },
  { id: "gas_torch_reload", weapon: "Gas torch", label: "Reload 3.0 s", durS: 3.2, what: "small canister unscrewed and screwed on", rec: mech((c, o, t) => { noise(c, o, t, 0.15, { type: "highpass", f: 5000, g: 0.25 }); for (let i = 0; i < 8; i++) metal(c, o, t + 0.25 + i * 0.07, 3600, 0.2, 0.015); metal(c, o, t + 1.0, 2900, 0.35, 0.12); metal(c, o, t + 1.8, 2900, 0.35, 0.12); for (let i = 0; i < 8; i++) metal(c, o, t + 1.95 + i * 0.07, 3600, 0.2, 0.015); metal(c, o, t + 2.85, 3800, 0.45, 0.02); }) },
  { id: "grenade_launcher_fire", weapon: "Grenade Launcher", label: "Fire", durS: 1.0, what: "hollow 'thoonk'", rec: (c, o, t, k) => { const s = gain(c, drive(c, o, k.drive * 0.5), 1); s.connect(echo(c, o, k.slapS, k.fb, k.tailHz, k.tail * 0.8, 0.5, t)); osc(c, s, t, 0.16, { f: 190, f2: 70, g: 0.9, a: 0.002 }); noise(c, s, t, 0.14, { type: "bandpass", f: 380, q: 5, g: 0.9, a: 0.002 }); noise(c, s, t, 0.02, { type: "highpass", f: 2500, g: 0.3 }); metal(c, s, t + 0.01, 700, 0.2, 0.15); } },
  { id: "grenade_launcher_reload", weapon: "Grenade Launcher", label: "Reload 3.0 s", durS: 3.3, what: "break open · 4 shells · snap shut", rec: mech((c, o, t) => { metal(c, o, t, 900, 0.7); thunk(c, o, t + 0.02, 160, 0.4); metal(c, o, t + 0.25, 2400, 0.2, 0.08); metal(c, o, t + 0.31, 2700, 0.2, 0.08); for (let i = 0; i < 4; i++) { thunk(c, o, t + 0.7 + i * 0.5, 260, 0.6, 0.06); metal(c, o, t + 0.72 + i * 0.5, 1300, 0.25, 0.04); } metal(c, o, t + 2.8, 1000, 0.8); thunk(c, o, t + 2.8, 200, 0.5); }) },
  { id: "grenade_throw", weapon: "Grenade", label: "Throw", durS: 1.0, what: "pin ping · spoon flick · throw", rec: (c, o, t) => { metal(c, o, t, 2900, 0.5, 0.3); metal(c, o, t + 0.28, 3600, 0.3, 0.05); whoosh(c, o, t + 0.35, 0.22, 600, 2400, 0.55); } },
  { id: "explosion", weapon: "Grenade", label: "Blast", durS: 2.2, what: "grenade / launcher round lands", rec: (c, o, t, k) => blast(c, o, t, k) },
  { id: "molotov_throw", weapon: "Molotov", label: "Throw", durS: 1.1, what: "slosh · lighter flick · throw", rec: (c, o, t) => { noise(c, o, t, 0.3, { type: "bandpass", f: 500, f2: 900, q: 3, g: 0.35, a: 0.1 }); metal(c, o, t + 0.35, 2200, 0.35, 0.03); noise(c, o, t + 0.38, 0.12, { type: "bandpass", f: 1500, q: 1, g: 0.35, a: 0.01 }); whoosh(c, o, t + 0.55, 0.25, 500, 2000, 0.5); } },
  { id: "molotov_land", weapon: "Molotov", label: "Smash", durS: 1.8, what: "glass smash · fire whoomp", rec: (c, o, t, k) => { glassSmash(c, o, t); noise(c, o, t + 0.03, 1.4, { type: "lowpass", f: 300, f2: 1100, g: 0.9, a: 0.08, buf: "brown" }); osc(c, o, t + 0.03, 0.4, { f: 60, f2: 40, g: 0.4 + 0.3 * k.sub, a: 0.03 }); } },
];
