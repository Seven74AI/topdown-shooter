/**
 * Story 9.10 (R1, docs/audio/audio-decisions.md rounds 1 + 2): the weapon, zombie, Behemoth and event cues as the CC0
 * recordings the designer picked, shaped in code exactly as on the R1 page (`docs/audio/proposals/src/r1sounds.ts`):
 * pitch / gain / start-offset jitter, layering, a code street slap and sub thump, filters. Every cue plays on the SFX bus
 * (the `out` the caller passes: `placeholderSfx`'s bus) and has a procedural fallback there: `playRecorded` returns false
 * while any clip it needs is missing, loading or failed, and the caller plays today's sound instead.
 *
 * Voice limits per type (Story 9.10 AC 6, the R1 page's numbers): a nearer sound replaces the farthest playing one of its
 * type, a farther one is skipped; walkers never start within 80 ms of each other. Positional volume and pan follow the
 * listening player (`setListener`, once per frame from the Game scene): full within 2 m, silent at 24 m (curve ^1.6), pan =
 * side offset / 12 m, at most ±0.85.
 *
 * Levels: each cue's gain is the R1 page's measured normalization (docs/audio/proposals/levels-r1.json) × 0.9 / 0.25 (the
 * page's SFX bus over the game's), so the game plays the picked recordings as loud as they were heard on the page.
 */
import { MAX_PLAYERS } from "@topdown/shared";
import { BRUTE_KNEES_S, RUNNER_SKID_S } from "../render/zombieAnimPlan";
import { IMPACT_S } from "./clipImpacts";
import { getClip, loadClips } from "./clipLoader";
import { DONE_ENDING, DONE_SIGNAL, WORK_CLIPS, type WorkClip } from "./objectiveWorkSpec";

type Ctx = BaseAudioContext;

/** Deterministic jitter (an LCG, no `Math.random`, no allocation): one shared stream. */
let seed = 0x9e3779b9;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const jit = (amt: number): number => 1 + (rnd() * 2 - 1) * amt;

// ---- positional ---------------------------------------------------------------------------------

/** R1 page rules (AC 5). */
export const POS_FULL_M = 2;
export const POS_SILENT_M = 24;
export const POS_PAN_M = 12;
export const POS_PAN_MAX = 0.85;
const listener = { x: 0, y: 0, set: false };
/** The listening player's position (once per frame, from the Game scene). */
export function setListener(x: number, y: number): void {
  listener.x = x;
  listener.y = y;
  listener.set = true;
}
export function clearListener(): void {
  listener.set = false;
}
/** Volume (0–1) of a sound at world (x, y) for the listener; 1 when no listener is known. */
export function positionalGain(x: number, y: number): number {
  if (!listener.set) return 1;
  const d = Math.hypot(x - listener.x, y - listener.y);
  const k = Math.max(0, Math.min(1, 1 - (d - POS_FULL_M) / (POS_SILENT_M - POS_FULL_M)));
  return Math.pow(k, 1.6);
}
/** Designer S2 a: a walker or crawler you can't see (fog, blackout) is still heard within this distance of the listener. */
export const UNSEEN_HEARING_M = 12;
/** True when (x, y) is within `m` of the listener (false while no listener is known). */
export function withinHearing(x: number, y: number, m: number): boolean {
  if (!listener.set) return false;
  const dx = x - listener.x;
  const dy = y - listener.y;
  return dx * dx + dy * dy <= m * m;
}
/**
 * Story 9.10: the Behemoth's and the special events' cues (the car alarm loop included, designer S1 a) never drop below
 * this volume: team warnings, audible anywhere.
 */
export const TEAM_CUE_MIN_VOLUME = 0.5;
/** Stereo pan (−0.85…0.85) of a sound at world x for the listener; 0 when no listener is known. */
export function positionalPan(x: number): number {
  if (!listener.set) return 0;
  return Math.max(-POS_PAN_MAX, Math.min(POS_PAN_MAX, (x - listener.x) / POS_PAN_M));
}

/** A place in the world as an output: a distance gain and a panner on `out` that follow the listener. */
export interface PlacedOutput {
  readonly input: GainNode;
  /** Once per frame: re-aimed only past `PLACED_STEP`. */
  move(x: number, y: number): void;
  drop(): void;
}
/** A placed loop's volume and pan: smoothing as someone moves (s), and the change that is worth an automation event. */
const PLACED_FOLLOW_S = 0.05;
const PLACED_STEP = 0.01;
export function placedOutput(c: BaseAudioContext, out: AudioNode, x: number, y: number): PlacedOutput {
  let gain = positionalGain(x, y);
  let pan = positionalPan(x);
  const panner = c.createStereoPanner();
  panner.pan.value = pan;
  panner.connect(out);
  const input = c.createGain();
  input.gain.value = gain;
  input.connect(panner);
  return {
    input,
    move(nx: number, ny: number) {
      const g = positionalGain(nx, ny);
      const p = positionalPan(nx);
      if (Math.abs(g - gain) >= PLACED_STEP || (g === 0) !== (gain === 0)) {
        gain = g;
        input.gain.setTargetAtTime(g, c.currentTime, PLACED_FOLLOW_S);
      }
      if (Math.abs(p - pan) >= PLACED_STEP) {
        pan = p;
        panner.pan.setTargetAtTime(p, c.currentTime, PLACED_FOLLOW_S);
      }
    },
    drop() {
      input.disconnect();
      panner.disconnect();
    },
  };
}

// ---- voice limits -------------------------------------------------------------------------------

export const VOICE_TYPES = ["gun", "melee", "reload", "throw", "blast", "walker", "crawler", "runner", "spitter", "bloater", "brute", "behemoth", "event", "voice", "mate", "attack", "fall", "gore", "scream", "shield", "twitch", "rise", "steal", "paid", "shove", "smart", "freeze", "stands", "breath", "douse", "power", "zap", "arms", "chain", "growl"] as const;
export type VoiceType = (typeof VOICE_TYPES)[number];
export const VOICE_LIMITS: Readonly<Record<VoiceType, number>> = Object.freeze({
  gun: 6, melee: 2, reload: 1, throw: 2, blast: 2, walker: 6, crawler: 2, runner: 3, spitter: 3, bloater: 2, brute: 2, behemoth: 1, event: 1, voice: 1, mate: 2,
  // Story 9.10b: zombie attacks landing (bites, swipes, grabs, acid hits), bodies hitting the ground and gore, the 3 nearest each
  attack: 3, fall: 3, gore: 3,
  // Epic 14: Screamers (2 alive at most, each every 12 s, and one killed just after its scream: a 4th within a scream's length can't be, so none is dropped), bullets on shields (10 a second overlap 3 deep), shoves (grunt and slam of 4 Riots at once), Smart turrets
  // Story 15.2: one rattle at a time (it is a hint, not a chorus); the three nearest that get up
  twitch: 1, rise: 3,
  // Story 15.3: one Looter a wave
  steal: 2, paid: 1,
  // Story 15.4: one Stalker at a time
  freeze: 1, stands: 1,
  // Story 15.5: two Firefighters at most; what goes out is heard once a second
  breath: 2, douse: 2,
  // Story 15.6: machines that go off together are heard once; two Linemen at most
  power: 2, zap: 2,
  // Story 15.7: two Grabbers at most, a warning and the snatch it ends in
  arms: 4,
  // Story 15.8: one pair at a time: the warning, the hit, the other one's scream
  chain: 3, growl: 1,
  scream: 3, shield: 4, shove: 8, smart: 2,
});
/**
 * The Behemoth plays one cue per kind at a time (its telegraphs and impacts overlap): the limit applies per cue name for
 * this type. Story 9.10a: the teammates' pool ("mate") applies its limit per teammate (the key is the player id).
 */
const PER_CUE_TYPES: ReadonlySet<VoiceType> = new Set(["behemoth", "event", "mate"]);
/**
 * Story 9.10a (designer S3 a): a teammate's gun, reload and melee sounds share that teammate's 2 voices (a new one cuts
 * that teammate's oldest); all teammates together hold at most 2 × (MAX_PLAYERS − 1) voices, in their own pool, so they
 * never take a slot of my own weapon's sounds (gun / melee / reload / throw) nor of any other type.
 */
export const MATE_POOL_SIZE = VOICE_LIMITS.mate * (MAX_PLAYERS - 1);
export const WALKER_RETRIGGER_S = 0.08;
/** The least time between two starts of a type (s): walkers; a Shotgun's pellets on a shield are one sound; Smart
 * turrets: 6 of them in a crowd choose 2 to 3 targets a second, 10 at the worst, so together they tick at most twice a second. */
const RETRIGGER_S: Partial<Record<VoiceType, number>> = { walker: WALKER_RETRIGGER_S, shield: 0.08, smart: 0.5 };
/** My own weapon's sounds (not positional, all the same priority): a new one cuts the oldest (the R1 page's rule). */
const OLDEST_GOES: ReadonlySet<VoiceType> = new Set(["gun", "melee", "reload", "throw"]);

interface Voice {
  start: number;
  end: number;
  prio: number;
  key: string;
  /** The cue playing in this slot (Story 9.10a: a teammate's reload is stopped by its swap). */
  cue: string;
  gain: GainNode | null;
}
const poolSize = (t: VoiceType): number => (t === "mate" ? MATE_POOL_SIZE : VOICE_LIMITS[t] * (PER_CUE_TYPES.has(t) ? 12 : 1));
const voices: Record<VoiceType, Voice[]> = Object.fromEntries(
  VOICE_TYPES.map((t) => [t, Array.from({ length: poolSize(t) }, () => ({ start: 0, end: 0, prio: 0, key: "", cue: "", gain: null }))]),
) as Record<VoiceType, Voice[]>;
const lastStartAt: Partial<Record<VoiceType, number>> = {};
const lastStartPrio: Partial<Record<VoiceType, number>> = {};
/** A hit on a near shield is not lost to one on a far shield just before it: this much louder starts anyway (one shot's pellets differ by less). */
const SHIELD_LOUDER = 0.1;
/** Counters for tests and the browser check. */
export const voiceStats = { played: 0, skipped: 0, stolen: 0 };

/**
 * Takes a voice slot of `type` for a sound of priority `prio` (its positional volume) lasting `durS` from `now`; returns
 * the slot, or null when the type is full of nearer sounds. A slot taken from a farther sound fades that one out (15 ms).
 */
function takeVoice(type: VoiceType, key: string, prio: number, now: number, durS: number, cue: string = key): Voice | null {
  const pool = voices[type];
  const perCue = PER_CUE_TYPES.has(type);
  const mate = type === "mate";
  const limit = VOICE_LIMITS[type];
  const gapS = RETRIGGER_S[type];
  if (gapS !== undefined && now - (lastStartAt[type] ?? -1) < gapS && !(type === "shield" && prio > (lastStartPrio[type] ?? 0) + SHIELD_LOUDER)) {
    voiceStats.skipped++;
    return null;
  }
  let free: Voice | null = null;
  let weakest: Voice | null = null;
  let active = 0;
  for (let i = 0; i < pool.length; i++) {
    const v = pool[i] as Voice;
    if (v.end <= now) {
      if (free === null) free = v;
      continue;
    }
    if (perCue && v.key !== key) continue;
    active++;
    if (mate) {
      if (weakest === null || v.start < weakest.start) weakest = v; // a teammate's newest sound cuts their oldest
    } else if (weakest === null || v.prio < weakest.prio || (v.prio === weakest.prio && v.end < weakest.end)) weakest = v;
  }
  let slot: Voice | null = null;
  if (active < limit) slot = free;
  else if (weakest !== null && (mate || weakest.prio < prio || (weakest.prio === prio && OLDEST_GOES.has(type)))) {
    weakest.gain?.gain.setTargetAtTime(0, now, 0.015);
    voiceStats.stolen++;
    slot = weakest;
  }
  if (slot === null) {
    voiceStats.skipped++;
    return null;
  }
  slot.start = now;
  slot.end = now + durS;
  slot.prio = prio;
  slot.key = key;
  slot.cue = cue;
  if (gapS !== undefined) {
    lastStartAt[type] = now;
    lastStartPrio[type] = prio;
  }
  return slot;
}

/** Story 9.10 review L1: fades out (15 ms) every sound of `type` still playing (a cancelled reload). */
export function stopVoices(type: VoiceType, now: number): void {
  for (const v of voices[type]) {
    if (v.end <= now) continue;
    v.gain?.gain.setTargetAtTime(0, now, 0.015);
    v.end = now;
  }
}

/** Story 9.10a: a teammate's swap cancels their reload: its recording fades out (15 ms), their other sounds go on. */
export function stopMateReload(playerId: string, now: number): void {
  for (const v of voices.mate) {
    if (v.end <= now || v.key !== playerId || !v.cue.startsWith("reload_")) continue;
    v.gain?.gain.setTargetAtTime(0, now, 0.015);
    v.end = now;
  }
}

/** Tests: how many voices of `type` (for `key`, when given) are playing at `now`. */
export function activeVoices(type: VoiceType, now: number, key?: string): number {
  let n = 0;
  for (const v of voices[type]) if (v.end > now && (key === undefined || v.key === key)) n++;
  return n;
}

/** Tests: empty every voice pool and the counters. */
export function resetVoicesForTests(): void {
  for (const t of VOICE_TYPES) for (const v of voices[t]) Object.assign(v, { start: 0, end: 0, prio: 0, key: "", cue: "", gain: null });
  for (const t of VOICE_TYPES) {
    delete lastStartAt[t];
    delete lastStartPrio[t];
  }
  shield.heat = 0;
  shield.take = shield.at = -1;
  voiceStats.played = voiceStats.skipped = voiceStats.stolen = 0;
}

// ---- building blocks ----------------------------------------------------------------------------

interface ClipOpts {
  rate?: number | undefined;
  rateTo?: number | undefined;
  gain?: number | undefined;
  pan?: number | undefined;
  lp?: number | undefined;
  hp?: number | undefined;
  offset?: number | undefined;
  dur?: number | undefined;
  fade?: number | undefined;
}
/**
 * Review N1: the per-play options without an object per sound: `opts()` resets and returns one shared builder, filled by
 * chained setters and read at once by `clip()` (never kept).
 */
class ClipOptsBuilder implements ClipOpts {
  rate: number | undefined = undefined;
  rateTo: number | undefined = undefined;
  gain: number | undefined = undefined;
  pan: number | undefined = undefined;
  lp: number | undefined = undefined;
  hp: number | undefined = undefined;
  offset: number | undefined = undefined;
  dur: number | undefined = undefined;
  fade: number | undefined = undefined;
  reset(): this {
    this.rate = this.rateTo = this.gain = this.pan = this.lp = this.hp = this.offset = this.dur = this.fade = undefined;
    return this;
  }
  rate_(v: number): this {
    this.rate = v;
    return this;
  }
  rateTo_(v: number): this {
    this.rateTo = v;
    return this;
  }
  gain_(v: number): this {
    this.gain = v;
    return this;
  }
  pan_(v: number): this {
    this.pan = v;
    return this;
  }
  lp_(v: number): this {
    this.lp = v;
    return this;
  }
  hp_(v: number): this {
    this.hp = v;
    return this;
  }
  offset_(v: number): this {
    this.offset = v;
    return this;
  }
  dur_(v: number): this {
    this.dur = v;
    return this;
  }
  fade_(v: number): this {
    this.fade = v;
    return this;
  }
}
const OPTS = new ClipOptsBuilder();
const opts = (): ClipOptsBuilder => OPTS.reset();
const NO_OPTS: ClipOpts = {};

/** Plays clip `id` at `t` into `out` (shaped); false when it is not loaded. */
function clip(c: Ctx, out: AudioNode, id: string, t: number, o: ClipOpts = NO_OPTS): boolean {
  const L = getClip(id);
  if (!L) return false;
  let head: AudioNode = out;
  if (o.pan) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, o.pan));
    p.connect(head);
    head = p;
  }
  const g = c.createGain();
  g.gain.value = o.gain ?? 1;
  g.connect(head);
  head = g;
  if (o.lp) head = filter(c, head, "lowpass", o.lp);
  if (o.hp) head = filter(c, head, "highpass", o.hp);
  const s = c.createBufferSource();
  s.buffer = L.buffer;
  s.playbackRate.setValueAtTime(o.rate ?? 1, t);
  if (o.rateTo) s.playbackRate.linearRampToValueAtTime(o.rateTo, t + (o.dur ?? L.buffer.duration));
  s.connect(head);
  const start = L.loopStart + (o.offset ?? 0);
  if (o.dur) {
    const f = o.fade ?? 0.06;
    g.gain.setValueAtTime(o.gain ?? 1, t + Math.max(0, o.dur - f));
    g.gain.linearRampToValueAtTime(0.0001, t + o.dur);
    s.start(t, start);
    s.stop(t + o.dur + 0.02);
  } else s.start(t, start);
  return true;
}
function filter(c: Ctx, out: AudioNode, type: BiquadFilterType, hz: number): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.connect(out);
  return f;
}
/** The R1 page's street: one concrete slap 45 ms after the sound (a feedback delay), gone in under 0.4 s. */
function street(c: Ctx, out: AudioNode, t: number, len: number, wet = 0.3, delayS = 0.045, fb = 0.22): AudioNode {
  const dry = c.createGain();
  dry.connect(out);
  const d = c.createDelay(1);
  d.delayTime.value = delayS;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 3200;
  const g = c.createGain();
  g.gain.value = fb;
  const w = c.createGain();
  w.gain.setValueAtTime(wet, t);
  w.gain.setValueAtTime(wet, t + len);
  w.gain.linearRampToValueAtTime(0, t + len + 0.3);
  dry.connect(d);
  d.connect(f);
  f.connect(g);
  g.connect(d);
  f.connect(w);
  w.connect(out);
  return dry;
}
/** A code sub thump under real shots (the weight a phone speaker loses). */
function sub(c: Ctx, out: AudioNode, t: number, hz: number, g: number, len = 0.16): void {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(38, t + len);
  const e = c.createGain();
  e.gain.setValueAtTime(0.0001, t);
  e.gain.linearRampToValueAtTime(g, t + 0.002);
  e.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(e).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

// ---- the cues -----------------------------------------------------------------------------------

/** Per-play options a cue can read (telegraph length, the reload's time and rounds, a variant). */
export interface CueArgs {
  /** Seconds the cue must fill (a Behemoth telegraph, a reload). */
  durS: number;
  /** Rounds loaded (Shotgun 6, Grenade Launcher 4). */
  rounds: number;
  /** 0 / 1 / 2: which recording (car alarm per car, survivor voice). */
  variant: number;
}
const ARGS: CueArgs = { durS: 0, rounds: 0, variant: 0 };

interface Cue {
  readonly type: VoiceType;
  /** Every clip the cue may use (all must be loaded, else the fallback plays). */
  readonly clips: readonly string[];
  /** Level (R1 page normalization, see the file comment). */
  readonly gain: number;
  /** Seconds the voice is held (for the limiter). */
  readonly holdS: (a: CueArgs) => number;
  readonly play: (c: Ctx, out: AudioNode, t: number, a: CueArgs) => void;
}
const hold = (s: number) => () => s;
const shot = (id: string, subHz: number, subG: number, wet = 0.3) => (c: Ctx, o: AudioNode, t: number): void => {
  const s = street(c, o, t, 1, wet);
  clip(c, s, id, t, opts().rate_(jit(0.035)).gain_(jit(0.12)));
  sub(c, s, t, subHz * jit(0.05), subG);
};
/**
 * Story 9.10 review M3: a one-clip reload ends exactly at the weapon's reload time (`durS`), so its last sound (the mag
 * seated, the bolt closed) is the moment the weapon is ready: a longer clip skips its head. A shorter one (Hunting Rifle,
 * AR, flamethrower) plays from the reload's start, and the "ready" click marks reloadS (designer S4 b).
 */
/** Designer S4 b: the reloads made of one clip (weapon → clip), whose clip may be shorter than the reload. */
const ONE_CLIP_RELOADS: Readonly<Record<string, string>> = {
  pistol: "w_pistol_reload", smg: "w_smg_reload", hunting_rifle: "w_rifle_reload", assault_rifle: "w_ar_reload", flamethrower: "w_flame_reload",
};
/**
 * Designer S4 b: true when `weapon`'s recorded reload is one clip that ends before `reloadS` (it starts with the reload),
 * so the "ready" click must mark the end; false for the others (they fill the reload) or when the clip isn't loaded.
 */
export function reloadNeedsReadyClick(weapon: string, reloadS: number): boolean {
  const id = ONE_CLIP_RELOADS[weapon];
  const L = id === undefined ? null : getClip(id);
  return L !== null && L.loopEnd - L.loopStart < reloadS;
}
const reloadOne = (id: string, echoS: number, wet: number) => (c: Ctx, o: AudioNode, t: number, a: CueArgs): void => {
  const L = getClip(id);
  if (!L) return;
  const rate = jit(0.03);
  const len = (L.loopEnd - L.loopStart) / rate;
  const durS = a.durS > 0 ? a.durS : len;
  // re-review RR1-1: a longer clip skips its head (not its tail), so its last sound (the SMG's charging-handle slap) still
  // lands at reloadS; designer S4 b: a shorter one plays from the reload's start (the "ready" click at reloadS is the
  // caller's: `reloadNeedsReadyClick`)
  const at = t;
  const skipS = Math.max(0, len - durS) * rate; // buffer seconds
  clip(c, street(c, o, at, echoS, wet), id, at, opts().rate_(rate).offset_(skipS).dur_(Math.min(len, durS)));
};

/** Story 9.10: a reload played once per round loaded, spread over the reload time (R1 page: 6 shells / 4 rounds). */
const perRound = (id: string, startS: number, clipS: number) => (c: Ctx, o: AudioNode, t: number, a: CueArgs): void => {
  const n = Math.max(1, a.rounds);
  const step = Math.max(clipS, (a.durS - startS - 0.2) / n);
  for (let i = 0; i < n; i++) clip(c, o, id, t + startS + i * step, opts().rate_(jit(0.04)).gain_(jit(0.1)).dur_(Math.min(clipS, step)).fade_(0.05));
};
const voices3 = ["man", "woman", "child"] as const;
/** Review N1: ids and steps built once, not per play. */
const HELP_IDS = voices3.map((v) => `v_help_${v}`);
const THANKS_IDS = voices3.map((v) => `v_thanks_${v}`);
const RUMBLE_STEPS_S = [0, 0.9, 1.7, 2.4, 3.0, 3.5] as const;
const SCRAPE_STEPS_S = [0, 0.32, 0.56, 0.74, 0.88, 0.98] as const;
/** The thank-you chime: (start s, Hz) pairs. */
const CHIME = [0.15, 784, 0.33, 1046] as const;

/**
 * Story 9.10b review M1: a timed clip keeps this much of its sound before its impact; the rest of its pre-roll is skipped
 * (`IMPACT_S`, measured from the shipped files), so the impact lands on its moment (a bite on its strike picture, a body
 * on its ground time).
 */
const PRE_S = 0.03;
/** Buffer seconds to skip so `id`'s impact comes `PRE_S` after its start. */
const preroll = (id: string): number => Math.max(0, (IMPACT_S[id] ?? 0) - PRE_S);
/**
 * Story 9.10b review M2: where a cue picks one of two recordings, the second one's level relative to the first (the R1
 * page's normalization of each: RB / RA), so both play equally loud.
 */
const VARIANT_GAIN: Readonly<Record<string, number>> = { z_bite_b: 1.595, z_grab_b: 1.004, z_fall_b: 1.009, z_flesh_hit_b: 1.547, z_gore_b: 1.38 };
const variantGain = (id: string): number => VARIANT_GAIN[id] ?? 1;
/** When to start a clip whose impact must land at t + `atS`. */
const landAt = (t: number, atS: number): number => t + Math.max(0, atS - PRE_S);
/** The Runner's skid (the art plan's: from 0.3 s, for 0.3 s; the slide sound starts with it). */
const SKID_S = RUNNER_SKID_S;
/** The Brute's knees hit the ground (the art plan's `BRUTE_KNEES_S`). */
const BRUTE_KNEE_S = BRUTE_KNEES_S;
/** The Walker's bite lands with its strike picture (+0.06 s); the Runner's slap ends its swipe (+0.08 s). */
const BITE_AT_S = 0.06;
const SLAP_AT_S = 0.08;
/** The Fire Axe's three stump spurts after the arm comes off (9.5: "1 arm + 3 stump spurts"). */
const SPURTS_S = [0.15, 0.35, 0.6] as const;

/** Epic 14: which of a cue's two recordings (per look). */
const lookId = (ids: readonly string[], a: CueArgs): string => ids[a.variant === 1 ? 1 : 0] as string;
const SCREAMS = ["z_scream_mourner", "z_scream_steward"] as const;
const SHIELDS = ["z_shield_police", "z_shield_door"] as const;
const SHOVES = ["z_shove_police", "z_shove_door"] as const;
/** RB-B: each shield recording holds four takes, one every 0.4 s, each under 0.32 s long. */
const SHIELD_TAKES = 4;
const SHIELD_TAKE_S = 0.4;
/** Which take played last and when, and how steady the fire is: it eases down to 60 % while it goes on (the page's `hits`). */
const shield = { take: -1, at: -1, heat: 0 };
function shieldHit(c: Ctx, o: AudioNode, t: number, a: CueArgs): void {
  shield.heat = Math.max(0, shield.heat - (t - shield.at) * 2) + 1;
  shield.at = t;
  let i = Math.floor(rnd() * SHIELD_TAKES);
  if (i === shield.take) i = (i + 1) % SHIELD_TAKES;
  shield.take = i;
  const ease = 1 - 0.4 * Math.min(1, Math.max(0, shield.heat - 2) / 4);
  clip(c, o, lookId(SHIELDS, a), t, opts().rate_(jit(0.06)).gain_(jit(0.15) * ease).offset_(i * SHIELD_TAKE_S).dur_(0.34).fade_(0.03));
}
/** RS-A is one recording: the grunt, then the slam 0.41 s in. The game plays the two parts on their own moments. */
const SLAM_IN_CLIP_S = 0.41;
const SLAM_PRE_S = 0.005;
/** The prop's own ending. */
const done = (w: WorkClip): Cue => ({ type: "event", clips: [w.clip], gain: w.gain, holdS: hold(2.3), play: (c, o, t) => void clip(c, o, w.clip, t) });

export const CUES: Readonly<Record<string, Cue>> = {
  // weapons: fire (one shot per `weapon.fired`; bursts come from the fire rate)
  weapon_pistol_fire: { type: "gun", clips: ["w_pistol_fire"], gain: 0.9084, holdS: hold(0.6), play: shot("w_pistol_fire", 150, 0.35) },
  weapon_smg_fire: { type: "gun", clips: ["w_smg_fire"], gain: 0.8537, holdS: hold(0.15), play: (c, o, t) => { const s = street(c, o, t, 0.4, 0.22); clip(c, s, "w_smg_fire", t, opts().rate_(jit(0.045)).gain_(jit(0.15)).dur_(0.133).fade_(0.05)); sub(c, s, t, 190 * jit(0.06), 0.25, 0.1); } },
  weapon_hunting_rifle_fire: { type: "gun", clips: ["w_rifle_fire"], gain: 1.4967, holdS: hold(1.2), play: shot("w_rifle_fire", 95, 0.45, 0.4) },
  weapon_shotgun_fire: { type: "gun", clips: ["w_shotgun_fire"], gain: 1.5421, holdS: hold(1.2), play: shot("w_shotgun_fire", 72, 0.5, 0.35) },
  weapon_assault_rifle_fire: { type: "gun", clips: ["w_ar_fire"], gain: 0.8262, holdS: hold(0.27), play: (c, o, t) => { const s = street(c, o, t, 0.6, 0.22); clip(c, s, "w_ar_fire", t, opts().rate_(jit(0.045)).gain_(jit(0.15)).dur_(0.267).fade_(0.05)); sub(c, s, t, 120 * jit(0.06), 0.25, 0.1); } },
  weapon_grenade_launch: { type: "gun", clips: ["w_gl_fire"], gain: 0.9893, holdS: hold(0.8), play: shot("w_gl_fire", 80, 0.4, 0.25) },
  // melee: Machete swing RA or RB at random; a hit plays the hit clip alone (it contains the swing)
  weapon_machete_swing: { type: "melee", clips: ["w_machete_swing_a", "w_machete_swing_b"], gain: 0.5652, holdS: hold(0.4), play: (c, o, t) => void clip(c, o, rnd() < 0.5 ? "w_machete_swing_a" : "w_machete_swing_b", t, opts().rate_(jit(0.06))) },
  weapon_machete_hit: { type: "melee", clips: ["w_machete_hit"], gain: 1.0476, holdS: hold(0.5), play: (c, o, t) => void clip(c, o, "w_machete_hit", t, opts().rate_(jit(0.05))) },
  weapon_axe_swing: { type: "melee", clips: ["w_axe_swing"], gain: 0.6863, holdS: hold(0.5), play: (c, o, t) => void clip(c, o, "w_axe_swing", t, opts().rate_(0.9 * jit(0.05))) },
  weapon_axe_hit: { type: "melee", clips: ["w_axe_swing", "w_axe_hit"], gain: 0.9231, holdS: hold(0.8), play: (c, o, t) => { clip(c, o, "w_axe_swing", t, opts().rate_(0.9).gain_(0.6).dur_(0.17)); clip(c, o, "w_axe_hit", t + 0.16, opts().rate_(jit(0.05))); sub(c, o, t + 0.16, 110, 0.3); } },
  weapon_chainsaw_start: { type: "melee", clips: ["w_chainsaw_start"], gain: 0.8517, holdS: hold(1.6), play: (c, o, t) => void clip(c, o, "w_chainsaw_start", t, opts().rate_(jit(0.03)).dur_(1.6).fade_(0.2)) },
  // throws
  weapon_grenade_throw: { type: "throw", clips: ["w_grenade_throw", "w_machete_swing_b"], gain: 0.6817, holdS: hold(0.8), play: (c, o, t) => { clip(c, o, "w_grenade_throw", t, opts().rate_(jit(0.04))); clip(c, o, "w_machete_swing_b", t + 0.3, opts().rate_(0.8).gain_(0.7).lp_(3000)); } },
  weapon_molotov_throw: { type: "throw", clips: ["w_molotov_throw", "w_machete_swing_b"], gain: 0.5938, holdS: hold(1), play: (c, o, t) => { clip(c, o, "w_molotov_throw", t, opts().rate_(jit(0.03))); clip(c, o, "w_machete_swing_b", t + 0.55, opts().rate_(0.75).gain_(0.8).lp_(3500)); } },
  fx_molotov_smash: { type: "throw", clips: ["w_molotov_land_a", "w_molotov_land_b", "w_flame"], gain: 0.9317, holdS: hold(1.5), play: (c, o, t) => { clip(c, o, rnd() < 0.5 ? "w_molotov_land_a" : "w_molotov_land_b", t, opts().rate_(jit(0.04))); clip(c, o, "w_flame", t + 0.05, opts().gain_(0.4).dur_(1.4).fade_(0.6).lp_(2500)); } },
  // review L2: blasts have their own pool (positional: the 2 nearest), so my throws never silence a grenade going off
  fx_explosion: { type: "blast", clips: ["w_explosion"], gain: 1.1459, holdS: hold(1.6), play: (c, o, t) => { const s = street(c, o, t, 1.6, 0.35, 0.12, 0.35); clip(c, s, "w_explosion", t, opts().rate_(jit(0.05))); sub(c, s, t, 60, 0.5, 0.6); } },
  // reloads (one per weapon, lasting its reload; Shotgun / Grenade Launcher once per round)
  reload_pistol: { type: "reload", clips: ["w_pistol_reload"], gain: 0.6251, holdS: (a) => a.durS, play: reloadOne("w_pistol_reload", 3.2, 0.12 * 0.35) },
  reload_smg: { type: "reload", clips: ["w_smg_reload"], gain: 0.6789, holdS: (a) => a.durS, play: reloadOne("w_smg_reload", 3.2, 0.12 * 0.35) },
  reload_hunting_rifle: { type: "reload", clips: ["w_rifle_reload"], gain: 0.6624, holdS: (a) => a.durS, play: reloadOne("w_rifle_reload", 3.2, 0.12 * 0.35) },
  reload_assault_rifle: { type: "reload", clips: ["w_ar_reload"], gain: 0.6611, holdS: (a) => a.durS, play: reloadOne("w_ar_reload", 3.2, 0.12 * 0.35) },
  reload_shotgun: { type: "reload", clips: ["w_shotgun_reload"], gain: 0.6041, holdS: (a) => a.durS, play: perRound("w_shotgun_reload", 0.1, 0.36) },
  reload_grenade_launcher: { type: "reload", clips: ["w_gl_reload"], gain: 0.6128, holdS: (a) => a.durS, play: perRound("w_gl_reload", 0.2, 0.6) },
  reload_flamethrower: { type: "reload", clips: ["w_flame_reload"], gain: 0.8779, holdS: (a) => a.durS, play: reloadOne("w_flame_reload", 3, 0.1 * 0.35) },
  reload_gas_torch: { type: "reload", clips: ["w_flame_reload", "w_grenade_throw"], gain: 0.5693, holdS: (a) => a.durS, play: (c, o, t) => { clip(c, o, "w_flame_reload", t, opts().rate_(1.3).dur_(1.6).fade_(0.2).hp_(1200)); clip(c, o, "w_grenade_throw", t + 1.9, opts().rate_(1.2)); clip(c, o, "w_grenade_throw", t + 2.5, opts().rate_(1.35).gain_(0.8)); } },
  // zombies
  // review N2: × 1.6 on top of the normalization, exactly as the R1 page plays its walker horde (docs/audio/proposals/src/r1.ts
  // `walkerGain`), which the designer picked by ear: many quiet groans layered, each a little louder than a lone cue
  zombie_walker_groan: { type: "walker", clips: ["z_walker_a", "z_walker_b"], gain: 0.3062 * 1.6, holdS: hold(1.6), play: (c, o, t) => { const r = rnd(); clip(c, o, r < 0.5 ? "z_walker_a" : "z_walker_b", t, opts().rate_(0.8 + rnd() * 0.4).offset_(rnd() * 0.15).lp_(2600)); } },
  /** Only its drag on the ground: no zombie breathes (designer 2026-12-24: "Remove it too"). */
  zombie_crawler: { type: "crawler", clips: ["z_crawler"], gain: 0.4522, holdS: hold(1.3), play: (c, o, t) => void clip(c, o, "z_crawler", t, opts().rate_(jit(0.04)).lp_(3500).gain_(0.9)) },
  zombie_runner_shriek: { type: "runner", clips: ["z_runner_a", "z_runner_b"], gain: 1.0702, holdS: hold(0.8), play: (c, o, t) => void clip(c, o, rnd() < 0.5 ? "z_runner_a" : "z_runner_b", t, opts().rate_(jit(0.05))) },
  zombie_spitter_gurgle: { type: "spitter", clips: ["z_spitter"], gain: 0.8383, holdS: hold(0.62), play: (c, o, t) => void clip(c, o, "z_spitter", t, opts().rate_(jit(0.04)).dur_(0.62).fade_(0.08)) },
  zombie_spitter_spit: { type: "spitter", clips: ["z_spit"], gain: 0.8383, holdS: hold(0.5), play: (c, o, t) => void clip(c, o, "z_spit", t, opts().rate_(jit(0.05)).gain_(0.45)) },
  zombie_bloater_swell: { type: "bloater", clips: ["z_bloater_swell"], gain: 0.8455, holdS: hold(1), play: (c, o, t) => void clip(c, o, "z_bloater_swell", t, opts().rate_(0.85).rateTo_(1.2).dur_(1.0).fade_(0.08)) },
  zombie_bloater_burst: { type: "bloater", clips: ["z_bloater_blast", "z_bloater_blast_alt"], gain: 0.7565, holdS: hold(1), play: (c, o, t) => { clip(c, o, rnd() < 0.75 ? "z_bloater_blast" : "z_bloater_blast_alt", t, opts().rate_(jit(0.05))); sub(c, o, t, 70, 0.4, 0.3); } },
  zombie_brute_roar: { type: "brute", clips: ["z_brute_roar", "z_brute_roar_alt"], gain: 1.1255, holdS: hold(1.4), play: (c, o, t) => void clip(c, o, rnd() < 0.75 ? "z_brute_roar" : "z_brute_roar_alt", t, opts().rate_(0.85 * jit(0.03))) },
  /** The wind-up growl fills the windup (`durS`: balance `windupS`); the hit is `zombie_brute_hit`, when it leaves WINDUP. */
  zombie_brute_windup: { type: "brute", clips: ["z_brute_windup"], gain: 1.0591, holdS: (a) => a.durS, play: (c, o, t, a) => void clip(c, o, "z_brute_windup", t, opts().rate_(0.8 * jit(0.03)).dur_(Math.max(0.1, a.durS)).fade_(0.04)) },
  zombie_brute_hit: { type: "brute", clips: ["z_heavy_step"], gain: 1.0591, holdS: hold(0.6), play: (c, o, t) => void clip(c, o, "z_heavy_step", t, opts().rate_(1.1)) },
  // the Behemoth: telegraphs fill the telegraph (`durS` from the event's ticks / balance); impacts on their events
  boss_rumble: {
    type: "behemoth", clips: ["b_rumble", "z_heavy_step", "b_roar"], gain: 1.025, holdS: (a) => a.durS,
    play: (c, o, t, a) => {
      const k = a.durS / 4; // the R1 page's 4 s timeline, fitted to the warning time
      const g = c.createGain();
      g.connect(o);
      g.gain.setValueAtTime(0.15, t);
      g.gain.linearRampToValueAtTime(0.9, t + 3.8 * k);
      clip(c, g, "b_rumble", t, opts().dur_(a.durS).fade_(0.3));
      for (let i = 0; i < 6; i++) clip(c, o, "z_heavy_step", t + (RUMBLE_STEPS_S[i] as number) * k, opts().rate_(0.8).gain_(0.3 + i * 0.14).lp_(1000 + i * 400));
      clip(c, o, "b_roar", t + 3.3 * k, opts().rate_(0.75).gain_(0.8).dur_(1.2).fade_(0.4));
    },
  },
  boss_roar: { type: "behemoth", clips: ["b_roar"], gain: 1.2158, holdS: hold(2), play: (c, o, t) => { clip(c, o, "b_roar", t, opts().rate_(0.85)); clip(c, o, "b_roar", t + 0.04, opts().rate_(0.66).gain_(0.7)); } },
  boss_roar_enrage: { type: "behemoth", clips: ["b_roar"], gain: 1.2158, holdS: hold(2), play: (c, o, t) => { clip(c, o, "b_roar", t, opts().rate_(0.85)); clip(c, o, "b_roar", t + 0.04, opts().rate_(0.66).gain_(0.7)); } },
  boss_slam_telegraph: { type: "behemoth", clips: ["b_roar_d"], gain: 1.2603, holdS: (a) => a.durS, play: (c, o, t, a) => void clip(c, o, "b_roar_d", t, opts().rate_(0.6).rateTo_(0.78).dur_(a.durS).fade_(0.06).gain_(0.75)) },
  boss_slam: { type: "behemoth", clips: ["b_slam_d", "b_crack_d"], gain: 1.2603, holdS: hold(1.2), play: (c, o, t) => { clip(c, o, "b_slam_d", t); clip(c, o, "b_crack_d", t + 0.02, opts().gain_(0.6).dur_(1.2).fade_(0.4)); sub(c, o, t, 50, 0.7, 0.7); } },
  boss_charge_scrape: {
    type: "behemoth", clips: ["z_heavy_step", "b_roar"], gain: 0.852, holdS: (a) => a.durS,
    play: (c, o, t, a) => {
      const k = a.durS; // the page's 1.0 s run-up, fitted to the telegraph
      for (let i = 0; i < SCRAPE_STEPS_S.length; i++) clip(c, o, "z_heavy_step", t + (SCRAPE_STEPS_S[i] as number) * k, opts().rate_(0.85 + i * 0.04).gain_(0.35 + i * 0.13));
      clip(c, o, "b_roar", t + 0.55 * k, opts().rate_(0.9).dur_(1.1).fade_(0.3).gain_(0.8));
    },
  },
  boss_charge_rush: { type: "behemoth", clips: ["z_heavy_step"], gain: 0.852, holdS: hold(0.7), play: (c, o, t) => { for (let i = 0; i < 6; i++) clip(c, o, "z_heavy_step", t + i * 0.11, opts().rate_(1.05).gain_(0.9)); } },
  boss_crash: { type: "behemoth", clips: ["b_crash"], gain: 0.852, holdS: hold(1.2), play: (c, o, t) => void clip(c, o, "b_crash", t) },
  boss_throw_lift: {
    type: "behemoth", clips: ["z_brute_windup", "b_crack", "w_machete_swing_b"], gain: 1.5979, holdS: (a) => a.durS + 0.6,
    play: (c, o, t, a) => {
      clip(c, o, "z_brute_windup", t, opts().rate_(0.55).dur_(a.durS).fade_(0.1).gain_(0.8));
      clip(c, o, "b_crack", t + 0.1, opts().dur_(Math.max(0.2, a.durS - 0.05)).fade_(0.15).gain_(0.9));
      clip(c, o, "w_machete_swing_b", t + a.durS, opts().rate_(0.45).lp_(1500).gain_(0.9));
    },
  },
  boss_throw_impact: { type: "behemoth", clips: ["b_slam"], gain: 1.5979, holdS: hold(1), play: (c, o, t) => void clip(c, o, "b_slam", t, opts().rate_(1.15).gain_(0.85)) },
  // events
  event_stampede_rumble: {
    type: "event", clips: ["e_stampede", "e_feet", "e_stampede_alt"], gain: 1.2126, holdS: hold(3),
    play: (c, o, t) => {
      const g = c.createGain();
      g.connect(o);
      g.gain.setValueAtTime(0.3, t);
      g.gain.linearRampToValueAtTime(1, t + 3);
      clip(c, g, rnd() < 0.8 ? "e_stampede" : "e_stampede_alt", t, opts().dur_(3.0).fade_(0.25).lp_(3000));
      clip(c, g, "e_feet", t, opts().dur_(3.0).fade_(0.25).gain_(0.7));
    },
  },
  event_gas_hiss: { type: "event", clips: ["e_gas_leak"], gain: 0.7179, holdS: hold(2.8), play: (c, o, t) => void clip(c, o, "e_gas_leak", t, opts().rate_(jit(0.03)).dur_(2.8).fade_(0.3)) },
  event_flare_pop: { type: "event", clips: ["e_flare"], gain: 0.8205, holdS: hold(1.8), play: (c, o, t) => void clip(c, o, "e_flare", t, opts().rate_(jit(0.03)).dur_(1.8).fade_(0.3)) },
  event_crate_land: { type: "event", clips: ["e_crate"], gain: 0.8015, holdS: hold(1), play: (c, o, t) => void clip(c, street(c, o, t, 1, 0.2), "e_crate", t) },
  event_power_down: { type: "event", clips: ["e_power_down"], gain: 0.8415, holdS: hold(2), play: (c, o, t) => void clip(c, o, "e_power_down", t, opts().rate_(jit(0.03)).dur_(2.0).fade_(0.4)) },
  /** One voice per survivor (`variant` 0 man / 1 woman / 2 child), the same for the call and the thanks; clean (no pitch change). */
  event_survivor_help: { type: "voice", clips: HELP_IDS, gain: 0.6037, holdS: hold(2), play: (c, o, t, a) => void clip(c, street(c, o, t, 1.5, 0.12, 0.09, 0.2), HELP_IDS[a.variant % 3] as string, t) },
  event_survivor_saved: {
    type: "voice", clips: THANKS_IDS, gain: 0.5236, holdS: hold(2),
    play: (c, o, t, a) => {
      clip(c, o, THANKS_IDS[a.variant % 3] as string, t);
      for (let n = 0; n < CHIME.length; n += 2) { // the soft two-note chime (code), as picked
        const at = CHIME[n] as number;
        const hz = CHIME[n + 1] as number;
        const osc = c.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = hz;
        const e = c.createGain();
        e.gain.setValueAtTime(0.0001, t + at);
        e.gain.linearRampToValueAtTime(0.12, t + at + 0.01);
        e.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.55);
        osc.connect(e).connect(o);
        osc.start(t + at);
        osc.stop(t + at + 0.6);
      }
    },
  },
  // Story 9.10b (designer 2026-12-05 "you can use the sound you recommend"): the R1 page's round-3 recommendations.
  // Attacks play on the hit (player.damaged from a zombie, any survivor), at the zombie, as its strike picture shows
  // (+0.05–0.06 s); deaths place the body's landing at the animation's ground-hit time, given as `durS`
  // (zombieAnimPlan.DEATH_S / BRUTE_DUST_S, from the hook). Two recordings where repeats matter.
  zombie_attack_walker: { type: "attack", clips: ["z_bite_a", "z_bite_b", "z_flesh_hit_a"], gain: 0.6566, holdS: hold(0.8), play: (c, o, t) => { const id = rnd() < 0.6 ? "z_bite_a" : "z_bite_b"; clip(c, o, id, landAt(t, BITE_AT_S), opts().rate_(jit(0.05)).gain_(variantGain(id)).offset_(preroll(id))); clip(c, o, "z_flesh_hit_a", landAt(t, BITE_AT_S), opts().gain_(0.5).lp_(2500).offset_(preroll("z_flesh_hit_a"))); } },
  zombie_attack_runner: { type: "attack", clips: ["z_swipe", "z_flesh_hit_a", "z_flesh_hit_b"], gain: 0.4994, holdS: hold(0.5), play: (c, o, t) => { clip(c, o, "z_swipe", t, opts().rate_(1.15 * jit(0.05)).dur_(0.2).fade_(0.05)); const id = rnd() < 0.5 ? "z_flesh_hit_a" : "z_flesh_hit_b"; clip(c, o, id, landAt(t, SLAP_AT_S), opts().rate_(jit(0.05)).gain_(variantGain(id)).offset_(preroll(id))); } },
  zombie_attack_crawler: { type: "attack", clips: ["z_grab_a", "z_grab_b"], gain: 0.5994, holdS: hold(0.8), play: (c, o, t) => { const id = rnd() < 0.5 ? "z_grab_a" : "z_grab_b"; clip(c, o, id, t, opts().rate_(0.9 * jit(0.04)).gain_(variantGain(id)).lp_(3000).offset_(preroll(id))); sub(c, o, t + PRE_S, 90, 0.2, 0.1); } },
  zombie_spit_hit: { type: "attack", clips: ["z_spit_hit"], gain: 0.7026, holdS: hold(0.9), play: (c, o, t) => void clip(c, o, "z_spit_hit", t, opts().rate_(jit(0.04)).dur_(0.9).fade_(0.3)) },
  zombie_fall_walker: { type: "fall", clips: ["z_fall_a", "z_fall_b"], gain: 0.5963, holdS: (a) => a.durS + 0.7, play: (c, o, t, a) => { const id = rnd() < 0.65 ? "z_fall_a" : "z_fall_b"; clip(c, o, id, landAt(t, a.durS), opts().rate_(jit(0.04)).gain_(variantGain(id)).offset_(preroll(id)).dur_(0.7).fade_(0.2)); } },
  zombie_fall_runner: { type: "fall", clips: ["z_skid"], gain: 0.5915, holdS: (a) => a.durS + 0.2, play: (c, o, t, a) => void clip(c, o, "z_skid", t + Math.max(0, a.durS - SKID_S), opts().rate_(1.1 * jit(0.04)).offset_(preroll("z_skid")).dur_(SKID_S + 0.15).fade_(0.15)) }, // a.durS = DEATH_S.runner: from RUNNER_SKID_FROM_S
  zombie_fall_crawler: { type: "fall", clips: ["z_fall_a"], gain: 0.4224, holdS: (a) => a.durS + 0.5, play: (c, o, t, a) => void clip(c, o, "z_fall_a", landAt(t, a.durS), opts().rate_(0.85 * jit(0.04)).lp_(1800).offset_(preroll("z_fall_a")).dur_(0.5).fade_(0.2)) },
  zombie_fall_spitter: { type: "fall", clips: ["z_spitter", "z_fall_a"], gain: 0.5963, holdS: (a) => a.durS + 0.7, play: (c, o, t, a) => { clip(c, o, "z_spitter", t, opts().rate_(0.8).gain_(0.5).dur_(0.3).fade_(0.2)); clip(c, o, "z_fall_a", landAt(t, a.durS), opts().rate_(jit(0.04)).offset_(preroll("z_fall_a")).dur_(0.7).fade_(0.2)); } },
  /** The Brute: a knee thud as it drops (0.3 s), the chest hitting the ground at `durS` (BRUTE_DUST_S, with the dust). */
  zombie_fall_brute: { type: "fall", clips: ["z_fall_heavy", "z_fall_a"], gain: 0.7027, holdS: (a) => a.durS + 1.2, play: (c, o, t, a) => { clip(c, o, "z_fall_a", landAt(t, BRUTE_KNEE_S), opts().rate_(0.8).gain_(0.45).offset_(preroll("z_fall_a")).dur_(0.3).fade_(0.1).lp_(1500)); clip(c, o, "z_fall_heavy", landAt(t, a.durS), opts().rate_(0.85 * jit(0.03)).offset_(preroll("z_fall_heavy"))); sub(c, o, t + a.durS, 55, 0.6, 0.45); } },
  // Story 9.10b after 9.5: a gore piece landing (each landing; two recordings, pitch / level jitter so repeats differ), the
  // Fire Axe taking an arm off (a wet tear + three stump spurts), the Chainsaw cutting a zombie in two (the wet tear; a
  // Walker / Runner / Spitter cut in two falls in place: its halves don't fly, so no landing: re-review RR1-N1)
  zombie_gore_land: { type: "gore", clips: ["z_gore_a", "z_gore_b"], gain: 0.4342, holdS: hold(0.5), play: (c, o, t) => { const id = rnd() < 0.7 ? "z_gore_a" : "z_gore_b"; clip(c, o, id, t, opts().rate_(0.8 + rnd() * 0.45).gain_((0.7 + rnd() * 0.3) * variantGain(id)).offset_(rnd() * 0.03).lp_(6000)); } },
  zombie_gore_axe: { type: "gore", clips: ["z_limb_off", "z_gore_a"], gain: 0.8558, holdS: hold(0.8), play: (c, o, t) => { clip(c, o, "z_limb_off", t, opts().rate_(jit(0.04)).dur_(0.6).fade_(0.2)); for (let i = 0; i < 3; i++) clip(c, o, "z_gore_a", t + (SPURTS_S[i] as number), opts().rate_(1.3 + i * 0.1).gain_(0.5 - i * 0.1).hp_(900)); } },
  zombie_gore_saw: { type: "gore", clips: ["z_saw_half"], gain: 0.8119, holdS: hold(0.8), play: (c, o, t) => void clip(c, o, "z_saw_half", t, opts().rate_(jit(0.04)).dur_(0.7).fade_(0.2)) },
  // Epic 14 (designer 2026-12-24: SS-A, RB-B, RS-A, OD-D, BK-B, TW-A, ST-A); the levels are the proposal page's / 0.25
  zombie_screamer_scream: { type: "scream", clips: SCREAMS, gain: 1.7892, holdS: hold(1.7), play: (c, o, t, a) => void clip(c, o, lookId(SCREAMS, a), t, opts().rate_(jit(0.03))) },
  zombie_shield_hit: { type: "shield", clips: SHIELDS, gain: 1.7892, holdS: hold(0.3), play: shieldHit },
  zombie_riot_shove: { type: "shove", clips: SHOVES, gain: 1.4212, holdS: hold(0.4), play: (c, o, t, a) => void clip(c, o, lookId(SHOVES, a), t, opts().dur_(0.4).fade_(0.04)) },
  /** `durS`: how long after the call the slam lands. */
  zombie_riot_shove_hit: { type: "shove", clips: SHOVES, gain: 1.4212, holdS: hold(1.2), play: (c, o, t, a) => void clip(c, o, lookId(SHOVES, a), t + Math.max(0, a.durS - SLAM_PRE_S), opts().offset_(SLAM_IN_CLIP_S - SLAM_PRE_S)) },
  event_bounty_paid: { type: "event", clips: ["e_bounty"], gain: 1.5947, holdS: hold(1.4), play: (c, o, t) => void clip(c, o, "e_bounty", t) },
  event_twist_announced: { type: "event", clips: ["e_twist_bell"], gain: 1.4212, holdS: hold(3), play: (c, o, t) => void clip(c, o, "e_twist_bell", t) },
  turret_smart_target: { type: "smart", clips: ["t_smart_target"], gain: 0.4135, holdS: hold(0.12), play: (c, o, t) => void clip(c, o, "t_smart_target", t, opts().rate_(jit(0.04))) },
  // Story 15.2 (designer 2026-12-24: SL1-E, SL2-B): both at the same factor from the page's levels (−14 and −4), so that getting up is as loud as the Screamer's scream
  zombie_sleeper_twitch: { type: "twitch", clips: ["z_sleeper_twitch"], gain: 2.8, holdS: hold(0.8), play: (c, o, t) => void clip(c, o, "z_sleeper_twitch", t, opts().rate_(jit(0.04))) },
  zombie_sleeper_rise: { type: "rise", clips: ["z_sleeper_rise"], gain: 2.33, holdS: hold(1.35), play: (c, o, t) => void clip(c, o, "z_sleeper_rise", t, opts().rate_(jit(0.03))) },
  // Story 15.3 (designer 2026-12-24: LO1-B, LO3-A and B in turn): the levels are in the clips, one factor for all
  zombie_looter_steal: { type: "steal", clips: ["z_looter_steal"], gain: 2.4, holdS: hold(0.82), play: (c, o, t) => void clip(c, o, "z_looter_steal", t, opts().rate_(jit(0.04))) },
  zombie_looter_paid: { type: "paid", clips: ["z_looter_paid_a", "z_looter_paid_b"], gain: 2.4, holdS: hold(1.45), play: (c, o, t, a) => void clip(c, o, a.variant % 2 === 0 ? "z_looter_paid_a" : "z_looter_paid_b", t) },
  // Story 15.4 (designer 2026-12-24: ST1-A, ST3-A): the levels are in the clips here too, one factor for the three (as loud as the running feet's peaks allow)
  zombie_stalker_freeze: { type: "freeze", clips: ["z_stalker_freeze"], gain: 1.95, holdS: hold(0.8), play: (c, o, t) => void clip(c, o, "z_stalker_freeze", t, opts().rate_(jit(0.03))) },
  zombie_stalker_stands: { type: "stands", clips: ["z_stalker_stands"], gain: 1.95, holdS: hold(1.6), play: (c, o, t) => void clip(c, o, "z_stalker_stands", t, opts().rate_(jit(0.03))) },
  // Story 15.5 (designer 2026-12-24: FF1-B, FF2-B): the same
  zombie_firefighter_breath: { type: "breath", clips: ["z_firefighter_breath"], gain: 2.4, holdS: hold(3.4), play: (c, o, t) => void clip(c, o, "z_firefighter_breath", t, opts().rate_(jit(0.04))) },
  fire_doused: { type: "douse", clips: ["z_fire_doused"], gain: 2.4, holdS: hold(1.45), play: (c, o, t) => void clip(c, o, "z_fire_doused", t, opts().rate_(jit(0.04))) },
  // Story 15.6 (designer 2026-12-24: LM2-B, LM3-B): the levels are in the clips, one factor for all: 2.1, not the page's 2.4, with which the end of a machine and the hit peak 2.8 dB above the scream (at most 2: `recordedSfx.test.ts`)
  machine_off: { type: "power", clips: ["z_machine_off"], gain: 2.1, holdS: hold(1.65), play: (c, o, t) => void clip(c, o, "z_machine_off", t, opts().rate_(jit(0.03))) },
  zombie_lineman_strike: { type: "zap", clips: ["z_lineman_strike"], gain: 2.1, holdS: hold(0.55), play: (c, o, t) => void clip(c, o, "z_lineman_strike", t, opts().rate_(jit(0.04))) },
  // Story 15.7 (designer 2026-12-24: GR1-B, GR2-A): the same
  zombie_grabber_warn: { type: "arms", clips: ["z_grabber_warn"], gain: 2.1, holdS: hold(0.82), play: (c, o, t) => void clip(c, o, "z_grabber_warn", t) },
  zombie_grabber_snatch: { type: "arms", clips: ["z_grabber_snatch"], gain: 2.1, holdS: hold(0.7), play: (c, o, t) => void clip(c, o, "z_grabber_snatch", t, opts().rate_(jit(0.03))) },
  // Story 15.8 (designer 2026-12-24: CH1-F, CH2-D, CH3-B): the same
  zombie_chained_tight: { type: "chain", clips: ["z_chained_tight"], gain: 2.1, holdS: hold(1.35), play: (c, o, t) => void clip(c, o, "z_chained_tight", t, opts().rate_(jit(0.04))) },
  zombie_chained_hit: { type: "chain", clips: ["z_chained_hit"], gain: 2.1, holdS: hold(0.6), play: (c, o, t) => void clip(c, o, "z_chained_hit", t, opts().rate_(jit(0.04))) },
  zombie_chained_berserk: { type: "chain", clips: ["z_chained_berserk"], gain: 2.1, holdS: hold(1.7), play: (c, o, t) => void clip(c, o, "z_chained_berserk", t) },
  // Story 15.8, part B (CH4-A, CH5-A): the same
  zombie_dog_berserk: { type: "chain", clips: ["z_dog_berserk"], gain: 2.1, holdS: hold(2.1), play: (c, o, t) => void clip(c, o, "z_dog_berserk", t) },
  zombie_dog_growl: { type: "growl", clips: ["z_dog_growl"], gain: 2.1, holdS: hold(1.6), play: (c, o, t) => void clip(c, o, "z_dog_growl", t, opts().rate_(jit(0.05))) },
  objective_done_generator: done(DONE_ENDING.generator),
  objective_done_truck: done(DONE_ENDING.truck),
  objective_done_radio: done(DONE_ENDING.radio),
  /** OD-D, `durS` after the call. A recording and a voice of its own: the car alarm (a loop outside these pools) never cuts it, nor it the alarm. */
  objective_done_horn: { type: "event", clips: [DONE_SIGNAL.clip], gain: DONE_SIGNAL.gain, holdS: (a) => a.durS + 1.4, play: (c, o, t, a) => void clip(c, o, DONE_SIGNAL.clip, t + a.durS) },
};

/** Story 9.10a: weapon → its reload cue name (built once: no string per reload). */
const RELOAD_CUES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.keys(CUES).filter((k) => k.startsWith("reload_")).map((k) => [k.slice("reload_".length), k]),
);
export const reloadCueFor = (weapon: string): string | null => RELOAD_CUES[weapon] ?? null;

/** The looping recordings (Chainsaw rev, the two flame weapons, the car alarm A / B per car, a running Looter, a running Stalker, a Lineman, a Grabber's hold). */
export const LOOPS = {
  chainsaw: { clip: "w_chainsaw", gain: 0.8372, rate: 1, hp: 0 },
  flamethrower: { clip: "w_flame", gain: 1.1271, rate: 1, hp: 0 },
  gas_torch: { clip: "w_torch", gain: 0.5883, rate: 1.05, hp: 1500 },
  car_alarm_a: { clip: "e_car_alarm_a", gain: 0.752, rate: 1, hp: 0 },
  car_alarm_b: { clip: "e_car_alarm_b", gain: 0.752, rate: 1, hp: 0 },
  looter_run: { clip: "z_looter_run", gain: 2.4, rate: 1, hp: 0 }, // Story 15.3 (LO2-B)
  stalker_run: { clip: "z_stalker_run", gain: 1.95, rate: 1, hp: 0 }, // Story 15.4 (ST2-A)
  lineman_hum: { clip: "z_lineman_hum", gain: 2.1, rate: 1, hp: 0 }, // Story 15.6 (LM1-A)
  grabber_hold: { clip: "z_grabber_hold", gain: 2.1, rate: 1, hp: 0 }, // Story 15.7 (GR3-B)
} as const;
export type LoopId = keyof typeof LOOPS;

/** Every clip 9.10 and Epic 14 use (asked for once, after the game starts). */
export const RECORDED_CLIP_IDS: readonly string[] = [...new Set([...Object.values(CUES).flatMap((q) => q.clips), ...Object.values(LOOPS).map((l) => l.clip), ...Object.values(WORK_CLIPS).flat()])];

let loadAsked = false;
/** Starts loading the 9.10 clips once (from the first gesture: the game has started). */
export function loadRecordedSfx(c: Ctx): void {
  if (loadAsked) return;
  loadAsked = true;
  void loadClips(c, RECORDED_CLIP_IDS);
}

/** Every clip of a cue is loaded (allocation-free). */
export function cueReady(name: string): boolean {
  const q = CUES[name];
  if (!q) return false;
  for (let i = 0; i < q.clips.length; i++) if (getClip(q.clips[i] as string) === null) return false;
  return true;
}

/**
 * Plays the recorded cue `name` on `out` (the SFX bus), panned and scaled by `volume` (its positional gain for zombies,
 * the Behemoth and world events). Returns false when the cue has no recording or one of its clips is not loaded (the
 * caller plays the procedural fallback) — and true when the voice limit skipped it (a skipped cue is meant to be silent).
 */
export function playRecorded(c: Ctx, out: AudioNode, name: string, pan = 0, volume = 1, durS = 0, rounds = 0, variant = 0): boolean {
  return playCue(c, out, name, null, pan, volume, durS, rounds, variant);
}

/**
 * Story 9.10a: a teammate's weapon cue (`name`: a fire, reload or melee cue), in that teammate's 2 voices of the "mate"
 * pool instead of the cue's own type (mine), at its positional `volume` and `pan`. Same return as `playRecorded`.
 */
export function playRecordedMate(c: Ctx, out: AudioNode, name: string, playerId: string, pan: number, volume: number, durS = 0, rounds = 0): boolean {
  return playCue(c, out, name, playerId, pan, volume, durS, rounds, 0);
}

function playCue(c: Ctx, out: AudioNode, name: string, mate: string | null, pan: number, volume: number, durS: number, rounds: number, variant: number): boolean {
  const q = CUES[name];
  if (!q || !cueReady(name)) return false;
  ARGS.durS = durS;
  ARGS.rounds = rounds;
  ARGS.variant = variant;
  const t = c.currentTime;
  const holdS = Math.max(0.05, q.holdS(ARGS));
  const v = mate === null ? takeVoice(q.type, name, volume, t, holdS) : takeVoice("mate", mate, volume, t, holdS, name);
  if (v === null) return true;
  const g = c.createGain();
  g.gain.value = q.gain * Math.max(0, Math.min(1, volume));
  let into: AudioNode = out;
  if (pan) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(out);
    into = p;
  }
  g.connect(into);
  v.gain = g;
  q.play(c, g, t, ARGS);
  voiceStats.played++;
  return true;
}

/** A running recorded loop (Chainsaw, flames, car alarm), or null when its clip is not loaded. */
/** Story 9.10c review N2: `stop`'s `ended` runs when the source has ended (after its gain and panner are disconnected). */
export function startRecordedLoop(c: Ctx, out: AudioNode, id: LoopId, pan = 0, fadeS = 0.08): { stop(at: number, ended?: () => void): void; pan: StereoPannerNode | null } | null {
  const spec = LOOPS[id];
  const L = getClip(spec.clip);
  if (!L) return null;
  const t = c.currentTime;
  let into: AudioNode = out;
  let panner: StereoPannerNode | null = null;
  if (id.startsWith("car_alarm")) {
    panner = c.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(out);
    into = panner;
  }
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(spec.gain, t + fadeS);
  g.connect(into);
  const head: AudioNode = spec.hp ? filter(c, g, "highpass", spec.hp) : g;
  const s = c.createBufferSource();
  s.buffer = L.buffer;
  s.loop = true;
  s.loopStart = L.loopStart;
  s.loopEnd = L.loopEnd;
  s.playbackRate.value = spec.rate;
  s.connect(head);
  s.start(t, L.loopStart);
  return {
    pan: panner,
    stop(at: number, ended?: () => void) {
      g.gain.cancelScheduledValues(at);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), at);
      g.gain.linearRampToValueAtTime(0.0001, at + fadeS);
      // review N2 (9.10c): the finished graph is disconnected (WebKit is the least forgiving about lingering nodes)
      s.onended = () => {
        g.disconnect();
        panner?.disconnect();
        ended?.();
      };
      s.stop(at + fadeS + 0.02);
    },
  };
}
