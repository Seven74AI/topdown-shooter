/**
 * Stories 14.3 / 14.4: the Screamer's and the Riot zombie's actions as functions of time: the approved action plan
 * (`docs/art/14-3/src/plan.ts › planAt`, designer 2026-12-24, all numbers) ported to the game. Pure: no Phaser, no allocation
 * (each function writes the caller's sample).
 *
 * A picture is −1 (the zombie's own walk picture at that moment) or an index into `SCREAMER_PICS` / `RIOT_PICS`. Between two poses
 * the fade is `FADE_S` around the change, or the arms, the megaphone and the shield show twice; the walk keeps the game's own fade.
 */
import { clamp01, easeOut, newSample, ramp, xfade, type AnimSample } from "./animSample";
import { CHAINED_PICS, FIREFIGHTER_PICS, GRABBER_PICS, LINEMAN_PICS, LOOTER_PICS, RIOT_PICS, SCREAMER_PICS, SLEEPER_PICS, STALKER_AFTERS, STALKER_BLOWS, STALKER_LEGS, STALKER_PICS, stalkerAfterS, type FirefighterKey, type GrabberKey, type LinemanKey, type LooterKey, type NewZombieType, type SleeperKey, type StalkerKey, type ChainedKey } from "./city/newZombieFrames";
import type { RiotKey } from "./city/riotArt";
import type { ScreamKey } from "./city/screamerArt";
import { stalkerHips } from "./city/stalkerArt";
import { HELD_S, LET_GO_S, RUN_HZ } from "./city/stalkerGait";

export interface PoseSample extends AnimSample {
  /** Shift sideways (m): the shaking. */
  side: number;
  /** Body scale (1 = as drawn); 0 = this action leaves the breathing alone. */
  swell: number;
  /** The legs' picture under it (a Stalker's blow; -1: none), how far ahead of its middle it lies (m), and the whole picture a fall starts from then. */
  legs: number;
  legsFwd: number;
  whole: number;
}
export const newPoseSample = (): PoseSample => ({ ...newSample(), side: 0, swell: 0, legs: -1, legsFwd: 0, whole: -1 });

const sc = (k: ScreamKey): number => SCREAMER_PICS.findIndex((p) => p.key === k);
const rz = (k: RiotKey): number => RIOT_PICS.findIndex((p) => p.key === k);
const SC = { strike: sc("strike"), inhale: sc("inhale"), warn: sc("warn"), scream: sc("scream"), sag: sc("sag"), heap: sc("heap") } as const;
const RZ = { pull: rz("pull"), shove: rz("shove"), brace: rz("brace"), flinch: rz("flinch"), kneel: rz("kneel"), tip: rz("tip"), fall: rz("fall"), down: rz("down") } as const;
const sl = (k: SleeperKey): number => SLEEPER_PICS.findIndex((p) => p.key === k);
const SL = {
  body: sl("body"),
  /** The hand in each tenth of a twitch (the page's `JERK`). */
  jerk: (["body", "body", "lie1", "lie2", "lie4", "lie3", "lie4", "body", "body", "body"] as const).map(sl),
  rise: (["body", "rise1", "rise2", "rise3", "rise4", "rise5", "rise6", "rise7"] as const).map(sl),
  strike: (["strike1", "strike2", "strike3"] as const).map(sl),
  death: (["death1", "death2", "death3", "death4"] as const).map(sl),
} as const;
const lo = (k: LooterKey): number => LOOTER_PICS.findIndex((p) => p.key === k);
const LO = {
  steal: (["steal1", "steal2", "steal3", "steal4", "steal5"] as const).map(lo),
  flee: Array.from({ length: 10 }, (_, i) => lo(`flee${i}`)),
  death: (["death1", "death2", "death3", "death4"] as const).map(lo),
} as const;
const st = (k: StalkerKey): number => STALKER_PICS.findIndex((p) => p.key === k);
const ST = {
  still: st("still"),
  near: st("near"),
  blow: Array.from({ length: STALKER_BLOWS }, (_, i) => st(`blow${i + 1}`)),
  after: Array.from({ length: STALKER_AFTERS }, (_, i) => st(`after${i + 1}`)),
  legs: Array.from({ length: STALKER_LEGS }, (_, i) => st(`legs${i}`)),
  death: (["death1", "death2", "death3", "death4", "death5"] as const).map(st),
} as const;
/** How far ahead of the running ones the hips are in each picture of the blow and after it (m). */
const LEGS_FWD = [...ST.blow, ...ST.after].map((k) => stalkerHips((STALKER_PICS[k] as { k: number }).k) - stalkerHips(0));
/** Story 15.3: a Looter's fall with nothing in its bag: the same pictures without the money. */
const DROP = lo("drop1") - lo("death1");
export function emptyBag(s: AnimSample): void {
  if (s.a >= (LO.death[0] as number)) s.a += DROP;
  if (s.b >= (LO.death[0] as number)) s.b += DROP;
}
const ff = (k: FirefighterKey): number => FIREFIGHTER_PICS.findIndex((p) => p.key === k);
const FF = {
  smother: Array.from({ length: 10 }, (_, i) => ff(`smother${i}`)),
  strike: (["strike1", "strike2", "strike3", "strike4"] as const).map(ff),
  death: Array.from({ length: 8 }, (_, i) => ff(`death${i + 1}`)),
} as const;
const lm = (k: LinemanKey): number => LINEMAN_PICS.findIndex((p) => p.key === k);
const LM = {
  drain: Array.from({ length: 10 }, (_, i) => lm(`drain${i}`)),
  strike: (["strike1", "strike2", "strike3", "strike4"] as const).map(lm),
  death: Array.from({ length: 9 }, (_, i) => lm(`death${i + 1}`)),
} as const;
const cn = (k: ChainedKey): number => CHAINED_PICS.findIndex((p) => p.key === k);
const CN = {
  rage: (["rage1", "rage2", "rage3", "rage4"] as const).map(cn),
  run: Array.from({ length: 10 }, (_, i) => cn(`run${i}`)),
  death: (["death1", "death2", "death3", "death4"] as const).map(cn),
} as const;
const gk = (k: GrabberKey): number => GRABBER_PICS.findIndex((p) => p.key === k);
const GR = {
  reach: (["reach1", "reach2", "reach3", "reach4", "reach5"] as const).map(gk),
  snatch: (["snatch1", "snatch2", "snatch3", "snatch4"] as const).map(gk),
  hold: (["hold0", "hold1", "hold2", "hold3", "hold2", "hold1"] as const).map(gk),
  over: (["over0", "over1", "over2", "over3", "over2", "over1"] as const).map(gk),
  slip: (["slip1", "slip2", "slip3", "slip4"] as const).map(gk),
  death: (["death1", "death2", "death3", "death4"] as const).map(gk),
} as const;
/** The walk picture showing now. */
const WALK = -1;

/** The plan's numbers (s, m). The rules' own times (warning, scream, windup) are in the balance; a test holds the two together. */
export const PLAN = Object.freeze({
  screamer: Object.freeze({
    loopS: 1.5,
    warnS: 1.5,
    screamS: 0.8,
    settleS: 0.4,
    waveS: 0.6,
    waveM: 15,
    strike: Object.freeze({ inS: 0.06, holdS: 0.16, outS: 0.42, stepM: 0.05 }),
    deathS: 0.7,
    backM: 0.22,
  }),
  riot: Object.freeze({
    loopS: 1.7,
    /** Times from the start of the pull back. */
    shove: Object.freeze({ windupS: 0.35, hitS: 0.41, holdS: 0.55, outS: 0.9, stepM: 0.08, coilM: 0.03 }),
    block: Object.freeze({ inS: 0.06, stayS: 0.3, outS: 0.25, jarM: 0.02, jarS: 0.12 }),
    flinch: Object.freeze({ inS: 0.06, holdS: 0.16, outS: 0.42 }),
    clangS: 0.5,
    dustS: 0.62,
    /** His chest lands this far ahead of where he stood (m). */
    chestM: 0.45,
    deathS: 0.8,
  }),
  /** Story 15.2: the picked page's times (`docs/art/new-zombies/src/z/sleeper.ts › actions`). Getting up lasts the balance's `riseS`. */
  sleeper: Object.freeze({
    /** The page's 1.5 steps a second at 1.3 m/s, at the 1.2 m/s of the balance. */
    loopS: 0.72,
    /** The hand jerks for `twitchS`, every `everyS`. */
    twitchS: 0.8,
    everyS: 3,
    /** It turns to the player between these parts of getting up. */
    turnFrom: 0.4,
    /** The blow has landed when it starts, so the page's 0.3 s of raising the arms is a flash here; the rest is the page's. */
    strike: Object.freeze({ upS: 0.05, hitS: 0.1, holdS: 0.3, outS: 0.7, stepM: 0.12 }),
    deathS: 0.6,
    backM: 0.35,
    backS: 0.4,
  }),
  /** Story 15.3: the picked page's (`docs/art/new-zombies/src/z/looter.ts › actions`). A theft lasts the balance's `stealS`. */
  looter: Object.freeze({
    /** The page's 1.3 m/s at 1.3 loops a second: one loop a metre, at the balance's 2 m/s. */
    loopS: 0.5,
    /** One loop of running every this many metres (3.4 m/s at 2 loops a second). */
    fleeLoopM: 1.7,
    /** The bag swells this long (s) as it starts to run. */
    swellS: 0.24,
    deathS: 0.55,
    /** It trips over the bag and goes on this far (m), in this time (s). */
    tripM: 0.35,
    tripS: 0.4,
  }),
  /** Story 15.4: the picked page's (`docs/art/new-zombies/src/z/stalker.ts`). Its arms open over the balance's `windupS`. */
  stalker: Object.freeze({
    /** 2.6 loops a second at 5 m/s. */
    loopS: 1 / RUN_HZ,
    deathS: 0.8,
    /** How far ahead of its middle the eyes are in the dark (m): upright, and bent forward. */
    eyesStillM: 0.15,
    eyesM: 0.21,
  }),
  /** Story 15.5: the picked page's (`docs/art/new-zombies/src/z/firefighter.ts › actions`). */
  firefighter: Object.freeze({
    /** The page's loop is 1.15 m of walking: this long (s) at the balance's 1.1 m/s. */
    loopS: 1.045,
    /** The coat swells and the bands light up in this time (s), and stay lit this long after the last fire. */
    swellS: 0.2,
    litS: 0.4,
    /** The blow has landed when it starts: the page's arm out wide is a flash here; the rest is the page's. */
    strike: Object.freeze({ upS: 0.05, hitS: 0.12, holdS: 0.3, outS: 0.62 }),
    deathS: 0.6,
    /** All of the page's fall: on the ground after `deathS`, his last breath after that. */
    breathS: 1.2,
  }),
  /** Story 15.6: the picked page's (`docs/art/new-zombies/src/z/lineman.ts › actions`). */
  lineman: Object.freeze({
    /** The page's loop is 1.1 m of walking: this long (s) at the balance's 1.4 m/s. */
    loopS: 0.786,
    /** The arms push out and the loose ends lift in this time (s). */
    liftS: 0.2,
    /** The blow has landed when it starts: the page's pull back is a flash here. */
    strike: Object.freeze({ upS: 0.05, hitS: 0.12, holdS: 0.3, outS: 0.62 }),
    /** On the ground (s); the last bare end goes dark, and the machines come back (`drain.offS`: a test holds the two together). */
    deathS: 0.6,
    darkS: 2,
  }),
  /** Story 15.7: the picked page's (`docs/art/new-zombies/src/z/grabber.ts › actions`). The rules' own times (warning, snatch, helpless) are in the balance; a test holds the two together. */
  grabber: Object.freeze({
    /** The page's 1.4 m/s at 1.67 loops a second, at the balance's 1.3 m/s. */
    loopS: 0.645,
    /** Both arms are wide open this long into the warning. */
    reachS: 0.6,
    snatchS: 0.2,
    /** It squeezes this many times a second. */
    squeezeHz: 1.25,
    slipS: 0.5,
    /** Out of any of these, back into the walk. */
    outS: 0.12,
    deathS: 0.6,
  }),
  /** Story 15.8: the picked page's (`docs/art/new-zombies/src/z/rope.ts`, `rope-acts.ts`). How long it rears up is the balance's (`rearS`). */
  chained: Object.freeze({
    /** A step each 0.31 m at the balance's 1.8 m/s. */
    loopS: 0.62 / 1.8,
    /** It stands up straight, its face to the sky, this long after the other died. */
    rageS: 0.5,
    /** Then it turns to whom it will run at, from here to there (s). */
    turnFromS: 0.3,
    turnToS: 0.7,
    /** From there into the run. */
    goS: 0.1,
    /** Metres per loop of the berserk run. */
    runLoopM: 1.5,
    deathS: 0.5,
  }),
  /** Story 15.8, part B: the page's (`dog.ts`); the times are the Chained's. A step at a time: metres per loop, at the balance's 1.8 m/s. */
  chained_dog: Object.freeze({
    loopS: 0.56 / 1.8,
    ownerLoopS: 0.7 / 1.8,
    /** Metres per loop of its gallop. */
    runLoopM: 1.55,
  }),
});
/** Half the time of a pose change: it is centred on its moment. */
export const FADE_S = 0.05;

/** The Screamer's head snaps back this long into the warning, and comes down again this long after the scream (s). */
export const FACE_UP_S = 0.12;
export const FACE_DOWN_S = 0.3;

const step = (s: AnimSample, a: number, b: number, t: number, at: number): void => xfade(s, a, b, (t - at) / (2 * FADE_S) + 0.5);
const pulse = (t: number, at: number, d: number): number => (t < at || t > at + d ? 0 : 1 - (t - at) / d);
function clear(s: PoseSample): void {
  s.a = WALK;
  s.b = -2;
  s.w = 0;
  s.fwd = 0;
  s.back = 0;
  s.dark = 0;
  s.alpha = 1;
  s.glow = 0;
  s.turn = 0;
  s.side = 0;
  s.swell = 0;
  s.legs = -1;
}
function only(s: AnimSample, a: number): void {
  s.a = a;
  s.b = -2;
  s.w = 0;
}

/* ------------------------------------------------------------------ Screamer */

/** `t` s into the warning of `warnS`: it only builds, nothing pulses against the countdown. */
export function warningAt(t: number, warnS: number, s: PoseSample): void {
  clear(s);
  if (t < 0.25) step(s, WALK, SC.inhale, t, FACE_UP_S);
  else step(s, SC.inhale, SC.warn, t, 0.4);
  s.swell = 1 + 0.05 * ramp(t, 0.1, warnS);
  s.side = 0.01 * ramp(t, 0.5, warnS) * Math.sin(t * 80);
}
/** `u` s after the scream started: everything lets go at once, then it settles back into the walk. */
export function screamAt(u: number, s: PoseSample): void {
  const N = PLAN.screamer;
  clear(s);
  if (u < 0.06) xfade(s, SC.warn, SC.scream, u / 0.06);
  else if (u < N.screamS) only(s, SC.scream);
  else if (u < N.screamS + N.settleS / 2) step(s, SC.scream, SC.inhale, u, N.screamS + 0.1);
  else step(s, SC.inhale, WALK, u, N.screamS + FACE_DOWN_S);
  const h = 1 - ramp(u, 0.45, N.screamS); // the body gives out before the voice does
  s.swell = 1.05 - 0.05 * ramp(u, 0, 0.12);
  s.fwd = 0.05 * ramp(u, 0, 0.05) * h;
  s.side = u < N.screamS ? 0.008 * h * Math.sin(u * 95) : 0;
}
/** The claw `t` s after its hit; false once it is over. */
export function clawAt(t: number, s: PoseSample): boolean {
  const T = PLAN.screamer.strike;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  if (t < T.inS) xfade(s, WALK, SC.strike, t / T.inS);
  else if (t < T.holdS) only(s, SC.strike);
  else step(s, SC.strike, WALK, t, 0.29);
  s.fwd = T.stepM * (ramp(t, 0, T.inS) - ramp(t, T.holdS, T.outS));
  return true;
}
/** The red ring on the ground closes in on it, brighter and brighter: when it is tight, time is up. */
export const ringRadius = (t: number, warnS: number): number => 1.7 - 1.1 * clamp01(t / warnS);
export const ringAlpha = (t: number, warnS: number): number => 0.35 + 0.6 * clamp01(t / warnS);
/** Killed in the warning: the ring dies with it in this time (s), from this alpha. */
export const RING_OUT_S = 0.1;
export const RING_OUT_ALPHA = 0.5;
/** The scream's wave `u` s after the scream started: its radius out to `reachM`, and its alpha (0 = over). */
export const waveRadius = (u: number, reachM: number): number => reachM * easeOut(u / PLAN.screamer.waveS);
export const waveAlpha = (u: number): number => (u < 0 ? 0 : 0.9 * (1 - ramp(u, 0.15, PLAN.screamer.waveS)));

/* ------------------------------------------------------------------ Riot zombie */

/** The shove, `t` s after he starts pulling the shield in; false once it is over. The view holds `t` below the windup until the rules let go. */
export function shoveAt(t: number, s: PoseSample): boolean {
  const T = PLAN.riot.shove;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  if (t < T.windupS) step(s, WALK, RZ.pull, t, 0.1);
  else if (t < T.hitS) xfade(s, RZ.pull, RZ.shove, (t - T.windupS) / (T.hitS - T.windupS));
  else if (t < T.holdS) only(s, RZ.shove);
  else step(s, RZ.shove, WALK, t, 0.72);
  s.fwd = -T.coilM * ramp(t, 0, T.windupS * 0.8) + (T.stepM + T.coilM) * ramp(t, T.windupS, T.hitS) - T.stepM * ramp(t, T.holdS, T.outS);
  return true;
}
/** Ducked behind the shield: `sinceFirst` s after the first bullet of the burst, `sinceLast` s after the newest one; false once he is up again. */
export function blockAt(sinceFirst: number, sinceLast: number, s: PoseSample): boolean {
  const T = PLAN.riot.block;
  if (sinceFirst < 0 || sinceLast < 0 || sinceLast >= T.stayS + T.outS) return false;
  clear(s);
  if (sinceFirst < T.inS) xfade(s, WALK, RZ.brace, sinceFirst / T.inS);
  else if (sinceLast < T.stayS) only(s, RZ.brace);
  else xfade(s, RZ.brace, WALK, (sinceLast - T.stayS) / T.outS);
  s.fwd = -T.jarM * pulse(sinceLast, 0, T.jarS);
  return true;
}
/** Hit where it hurts: a short twist, for the eye only; false once it is over. */
export function flinchAt(t: number, s: PoseSample): boolean {
  const T = PLAN.riot.flinch;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  if (t < T.inS) xfade(s, WALK, RZ.flinch, t / T.inS);
  else if (t < T.holdS) only(s, RZ.flinch);
  else step(s, RZ.flinch, WALK, t, 0.3);
  return true;
}

/* ------------------------------------------------------------------ Sleeper */

/** The lying picture `t` s into a twitch: the still body before and after it. */
export function twitchPic(t: number): number {
  return t < 0 || t >= PLAN.sleeper.twitchS ? SL.body : (SL.jerk[Math.floor((t / PLAN.sleeper.twitchS) * SL.jerk.length)] as number);
}
/** The rings on the rainwater (page: `ripple`): when each starts in the twitch (s) and its alpha; how long one spreads (s). */
export const RINGS = Object.freeze({ atS: Object.freeze([0.16, 0.4]), alpha: Object.freeze([0.55, 0.36]), lastS: 0.75, fromM: 0.13, spreadM: 0.25 });
/** Ring `k`, `t` s into the twitch: its radius (m), or 0 when it isn't there. */
export function ringM(k: number, t: number): number {
  const q = (t - (RINGS.atS[k] as number)) / RINGS.lastS;
  return q < 0 || q > 1 ? 0 : RINGS.fromM + RINGS.spreadM * Math.sqrt(q);
}
export function ringFade(k: number, t: number): number {
  const q = (t - (RINGS.atS[k] as number)) / RINGS.lastS;
  return q < 0 || q > 1 ? 0 : (RINGS.alpha[k] as number) * (1 - q) ** 0.8;
}
/** Getting up, `u` (0 to 1) of the way: from the lying picture to the walk's first. */
export function riseAt(u: number, riseS: number, s: PoseSample): void {
  clear(s);
  const n = SL.rise.length;
  const f = clamp01(u) * n;
  const at = Math.round(f); // the change this moment is nearest to
  const from = at < 1 ? 0 : at - 1;
  step(s, SL.rise[from] as number, at < 1 ? (SL.rise[0] as number) : at >= n ? WALK : (SL.rise[at] as number), (f * riseS) / n, (Math.max(1, at) * riseS) / n);
}
/** Its blow, `t` s after it landed; false once it is over. */
export function blowAt(t: number, s: PoseSample): boolean {
  const T = PLAN.sleeper.strike;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  const [low, up, hit] = SL.strike as unknown as readonly [number, number, number];
  if (t < T.upS) xfade(s, WALK, up, t / T.upS);
  else if (t < T.hitS) xfade(s, up, hit, (t - T.upS) / (T.hitS - T.upS));
  else if (t < T.holdS) only(s, hit);
  else if (t < 0.5) step(s, hit, up, t, 0.4);
  else if (t < 0.6) step(s, up, low, t, 0.55);
  else step(s, low, WALK, t, 0.65);
  s.fwd = T.stepM * (ramp(t, 0, T.hitS) - ramp(t, T.holdS, T.outS));
  return true;
}

/* ------------------------------------------------------------------ Looter */

/**
 * A theft, `t` of its `stealS` s: it pushes the open bag at the money and the notes rush in, then it sneaks on. The page's last two
 * pictures (the stuffed bag) are the start of the run: there are two bags, slack and full, and it is slack until it runs.
 */
export function stealAt(t: number, stealS: number, s: PoseSample): void {
  clear(s);
  const [a, b, c] = LO.steal as unknown as readonly [number, number, number];
  const k = t / stealS;
  if (k < 0.24) step(s, WALK, a, t, 0.12 * stealS);
  else if (k < 0.48) step(s, a, b, t, 0.36 * stealS);
  else if (k < 0.72) step(s, b, c, t, 0.6 * stealS);
  else step(s, c, WALK, t, 0.88 * stealS);
}
/** Running with money, `t` s after it started, `loop` (0 to 1) of the way through its stride: the bag swells, then it is all legs. */
export function fleeAt(t: number, loop: number, s: PoseSample): void {
  clear(s);
  const n = LO.flee.length;
  const f = loop * n;
  const i = Math.floor(f) % n;
  if (t >= PLAN.looter.swellS) {
    xfade(s, LO.flee[i] as number, LO.flee[(i + 1) % n] as number, f - Math.floor(f));
    return;
  }
  const d = PLAN.looter.swellS / 4;
  const k = Math.min(3, Math.floor(t / d));
  const from = k === 0 ? WALK : (LO.steal[k + 1] as number);
  xfade(s, from, k === 3 ? (LO.flee[i] as number) : (LO.steal[k + 2] as number), t / d - k);
}

/* ------------------------------------------------------------------ Stalker */

/** Watched: one picture, in one frame, and nothing in it moves; `near`: its hands are up. */
export function frozenAt(near: boolean, s: PoseSample): void {
  clear(s);
  only(s, near ? ST.near : ST.still);
}
/**
 * `t` s into its windup of `windupS`: its arms open wide and close as it runs on; the last picture is the hit, as the windup ends.
 * Under it the legs, `loop` (0 to 1) of the way through their own (`blowStep`). No picture fades: limbs would show twice.
 */
export function reachAt(t: number, windupS: number, loop: number, s: PoseSample): void {
  const n = ST.blow.length;
  blowPic(Math.min(n, Math.max(1, Math.round((t / windupS) * n))) - 1, loop, s);
}
/** `t` s after its blow: the hands stay closed, let go; false once it runs again. */
export function strikeEndAt(t: number, loop: number, s: PoseSample): boolean {
  if (t < 0 || t >= LET_GO_S) return false;
  const i = Math.round((t - HELD_S) / (stalkerAfterS(1) - HELD_S));
  blowPic(ST.blow.length - 1 + Math.min(ST.after.length, Math.max(0, i)), loop, s);
  return true;
}
/** Picture `i` of the blow and the letting go, over the legs. */
function blowPic(i: number, loop: number, s: PoseSample): void {
  clear(s);
  only(s, i < ST.blow.length ? (ST.blow[i] as number) : (ST.after[i - ST.blow.length] as number));
  s.legs = ST.legs[Math.round(loop * ST.legs.length) % ST.legs.length] as number;
  s.legsFwd = LEGS_FWD[i] as number;
  s.whole = ST.near;
}
/** A foot lands twice a loop. Standing, it ends its step no faster than this (loops a second). */
const MAX_STEP_HZ = 1.5;
export interface BlowSteps {
  /** How fast it runs (loops a second, smoothed), and how far its legs go until the blow (loops; under 0: not chosen). */
  pace: number;
  toGo: number;
}
/**
 * The legs in the blow: the new place in their loop, `moved` loops of ground after `loop`, with `left` s until the hands close. They
 * go as fast as the ground, and a little faster or slower so that a foot lands as the hands close. The rules stop it at whoever
 * stands still: then it only ends the step it is in.
 */
export function blowStep(loop: number, moved: number, dt: number, left: number, b: BlowSteps): number {
  let at = loop + moved;
  if (dt <= 0) return at % 1;
  b.pace = b.toGo < 0 ? moved / dt : b.pace + (moved / dt - b.pace) * Math.min(1, dt / 0.06);
  if (left > 0) {
    const own = b.pace * left; // what the ground alone gives
    const off = Math.max(0, b.toGo - moved) - own;
    const next = Math.ceil(2 * at - 1e-4) / 2 - at;
    b.toGo = b.toGo < 0 || off < -0.35 || (off > 0.35 && b.toGo - moved > next + 1e-4) ? next + Math.max(0, Math.round((own - next) * 2)) / 2 : Math.max(0, b.toGo - moved);
    const more = Math.min(MAX_STEP_HZ * dt, Math.max(-moved, ((b.toGo - own) * dt) / (left + dt)));
    at += more;
    b.toGo = Math.max(0, b.toGo - more);
  }
  return at % 1;
}

/* ------------------------------------------------------------------ Firefighter */

/** Fire near him: the same step with the tank blowing, `loop` (0 to 1) of the way through it; `on` (0 to 1): how far the coat has swollen. */
export const smotherAt = (loop: number, on: number, s: PoseSample): void => secondWalk(FF.smother, loop, on, s);
/** Story 15.6: a machine in reach: the same step with the arms pushed out and every bare end live. */
export const feedAt = (loop: number, on: number, s: PoseSample): void => secondWalk(LM.drain, loop, on, s);
function secondWalk(pics: readonly number[], loop: number, on: number, s: PoseSample): void {
  clear(s);
  const n = pics.length;
  const f = loop * n;
  if (on < 1) {
    xfade(s, WALK, pics[Math.round(f) % n] as number, on);
    return;
  }
  const i = Math.floor(f) % n;
  xfade(s, pics[i] as number, pics[(i + 1) % n] as number, f - Math.floor(f));
}
/** His backhand, `t` s after it landed; false once it is over. */
export const backhandAt = (t: number, s: PoseSample): boolean => armBlow(FF.strike, PLAN.firefighter.strike, t, s);
/** Story 15.6: both gloves close on you, the spark between them. */
export const grabAt = (t: number, s: PoseSample): boolean => armBlow(LM.strike, PLAN.lineman.strike, t, s);
/** Pulled back, wide, across, home: the four pictures of an arm that hits. */
function armBlow(pics: readonly number[], T: { readonly upS: number; readonly hitS: number; readonly holdS: number; readonly outS: number }, t: number, s: PoseSample): boolean {
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  const [wind, wide, across, hit] = pics as unknown as readonly [number, number, number, number];
  if (t < T.upS) xfade(s, WALK, wind, t / T.upS);
  else if (t < T.hitS) {
    const k = (2 * (t - T.upS)) / (T.hitS - T.upS);
    if (k < 1) xfade(s, wind, wide, k);
    else xfade(s, wide, across, k - 1);
  }
  else if (t < T.holdS) step(s, across, hit, t, T.hitS + FADE_S);
  else step(s, hit, WALK, t, (T.holdS + T.outS) / 2);
  return true;
}

/* ------------------------------------------------------------------ Grabber */

/** `u` (0 to 1) of the way through `pics`, each at its place; from picture `from` (the page's first). */
function through(from: number, pics: readonly number[], u: number, s: PoseSample): void {
  clear(s);
  const f = clamp01(u) * pics.length;
  const i = Math.min(pics.length - 1, Math.floor(f));
  xfade(s, i === 0 ? from : (pics[i - 1] as number), pics[i] as number, f - i);
}
/** The warning, `t` s into it: it rears back and opens both arms, and stays so. */
export const armsOpenAt = (t: number, s: PoseSample): void => through(WALK, GR.reach, t / PLAN.grabber.reachS, s);
/** The arms whip shut, `t` s after they started; shut, they stay so. */
export const snatchAt = (t: number, s: PoseSample): void => through(GR.reach[4] as number, GR.snatch, t / PLAN.grabber.snatchS, s);
/** It holds somebody, `loop` (0 to 1) of the way through a squeeze: what lies under them. What lies over them: `overAt`, of the same `loop`. */
export const holdAt = (loop: number, s: PoseSample): void => squeeze(GR.hold, loop, s);
export const overAt = (loop: number, s: PoseSample): void => squeeze(GR.over, loop, s);
function squeeze(pics: readonly number[], loop: number, s: PoseSample): void {
  clear(s);
  const f = loop * pics.length;
  const i = Math.floor(f) % pics.length;
  xfade(s, pics[i] as number, pics[(i + 1) % pics.length] as number, f - Math.floor(f));
}
/** Picture `k`, still. */
export function stayAt(k: number, s: PoseSample): void {
  clear(s);
  s.a = k;
}
/** Its arms slide off and hang, `t` s after they let go. */
export const slipAt = (t: number, s: PoseSample): void => through(GR.snatch[3] as number, GR.slip, t / PLAN.grabber.slipS, s);
/** Back into the walk from picture `from`, `t` s after; false once it walks. */
export function backToWalkAt(from: number, t: number, s: PoseSample): boolean {
  if (t < 0 || t >= PLAN.grabber.outS) return false;
  clear(s);
  xfade(s, from, WALK, t / PLAN.grabber.outS);
  return true;
}
/** How far ahead of its middle a Grabber's face is in picture `k` (m; −1: the walk): the head goes back in the warning and forward in the hold. */
export function grabberFaceM(k: number): number {
  const p = GRABBER_PICS[k];
  return p === undefined ? 0.35 : p.pose === "reach" ? 0.25 : p.pose === "snatch" ? 0.44 : p.pose === "slip" ? 0.32 : 0.41;
}

/* ------------------------------------------------------------------ Chained */

/** The other one just died: it lets go of the line, stands up and throws its arms wide, `t` s into it; it stays so until it runs. */
export const rageAt = (t: number, s: PoseSample): void => through(WALK, CN.rage, t / PLAN.chained.rageS, s);
/** Berserk, `t` s after it started to run, `loop` (0 to 1) of the way through its stride. */
export function berserkAt(t: number, loop: number, s: PoseSample): void {
  clear(s);
  const n = CN.run.length;
  const f = loop * n;
  const i = Math.floor(f) % n;
  if (t >= PLAN.chained.goS) xfade(s, CN.run[i] as number, CN.run[(i + 1) % n] as number, f - Math.floor(f));
  else xfade(s, CN.rage[3] as number, CN.run[i] as number, t / PLAN.chained.goS);
}

/* ------------------------------------------------------------------ deaths */

/** The falls (the darkening and the fade are every zombie's: `zombieAnimPlan.deathAt`). */
export function newZombieFall(type: NewZombieType, t: number, s: AnimSample): void {
  if (type === "screamer") {
    // folds up like empty clothes, pushed back onto its blood
    if (t < 0.18) step(s, WALK, SC.sag, t, 0.08);
    else step(s, SC.sag, SC.heap, t, 0.27);
    s.back = PLAN.screamer.backM * easeOut(t / 0.25);
    return;
  }
  if (type === "sleeper") {
    // it falls the way it was found
    const d = PLAN.sleeper.deathS / SL.death.length;
    const k = Math.min(SL.death.length - 1, Math.floor(t / d));
    step(s, k === 0 ? WALK : (SL.death[k - 1] as number), SL.death[k] as number, t, (k + 0.5) * d);
    s.back = PLAN.sleeper.backM * easeOut(t / PLAN.sleeper.backS);
    return;
  }
  if (type === "looter") {
    // falls on the bag; it bursts under him, his arms stay round it
    const d = PLAN.looter.deathS / LO.death.length;
    const k = Math.min(LO.death.length - 1, Math.floor(t / d));
    step(s, k === 0 ? WALK : (LO.death[k - 1] as number), LO.death[k] as number, t, (k + 0.5) * d);
    s.fwd = PLAN.looter.tripM * ramp(t, 0, PLAN.looter.tripS);
    return;
  }
  if (type === "stalker") {
    // straight down, like dropped washing; the hair spreads on the street
    const d = PLAN.stalker.deathS / ST.death.length;
    const k = Math.min(ST.death.length - 1, Math.floor(t / d));
    step(s, k === 0 ? WALK : (ST.death[k - 1] as number), ST.death[k] as number, t, (k + 0.5) * d);
    return;
  }
  if (type === "firefighter") {
    // on his face at the page's pace; the tank blows out its last beside him
    const d = PLAN.firefighter.breathS / FF.death.length;
    const k = Math.min(FF.death.length - 1, Math.floor(t / d));
    step(s, k === 0 ? WALK : (FF.death[k - 1] as number), FF.death[k] as number, t, (k + 0.5) * d);
    return;
  }
  if (type === "lineman") {
    // down in 0.6 s, then the bare ends go dark one by one: each picture from its own moment on, the last one as the machines come back
    const d = PLAN.lineman.darkS / LM.death.length;
    const k = Math.min(LM.death.length, Math.floor(t / d + 1e-6));
    const next = Math.min(k, LM.death.length - 1);
    if (k === 0) step(s, WALK, LM.death[0] as number, t, d / 2);
    else if (t < PLAN.lineman.deathS) step(s, LM.death[k - 1] as number, LM.death[next] as number, t, (k + 0.5) * d);
    else only(s, LM.death[Math.max(k, Math.floor(PLAN.lineman.deathS / d + 0.5)) - 1] as number); // never back to one before the fall's last
    return;
  }
  if (type === "grabber") {
    // on its face, the arms thrown out in front
    const d = PLAN.grabber.deathS / GR.death.length;
    const k = Math.min(GR.death.length - 1, Math.floor(t / d));
    step(s, k === 0 ? WALK : (GR.death[k - 1] as number), GR.death[k] as number, t, (k + 0.5) * d);
    return;
  }
  if (type === "chained" || type === "chained_dog") {
    // down in half a second, its arm toward the other one
    const d = PLAN.chained.deathS / CN.death.length;
    const k = Math.min(CN.death.length - 1, Math.floor(t / d));
    step(s, k === 0 ? WALK : (CN.death[k - 1] as number), CN.death[k] as number, t, (k + 0.5) * d);
    return;
  }
  // knees, the shield tips away and lands face down, he lies on it
  if (t < 0.25) step(s, WALK, RZ.kneel, t, 0.14);
  else if (t < 0.44) step(s, RZ.kneel, RZ.tip, t, 0.36);
  else if (t < 0.58) step(s, RZ.tip, RZ.fall, t, PLAN.riot.clangS);
  else step(s, RZ.fall, RZ.down, t, 0.7);
}
