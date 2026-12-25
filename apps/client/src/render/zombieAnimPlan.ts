/**
 * Story 9.4: the attack and death timelines of the zombies, as functions of time (the approved page's
 * `docs/art/9-4-9-5/src/plan.ts › planAt`, picked takes only). Pure: no Phaser, no allocation (each sample writes a
 * caller's scratch object).
 *
 * A picture is −1 (the zombie's own walking / standing picture at that moment) or an index into
 * `ANIM_FRAMES[type]`. Every step is the game's two-picture crossfade (B19): the first picture alone at either end,
 * blended in the middle half.
 */
import type { ZombieTypeId } from "@topdown/shared";
import { ANIM_FRAMES } from "./city/zombieAnimFrames";
import { isNewZombie } from "./city/newZombieFrames";
import { PLAN, newZombieFall } from "./newZombiePlan";
import { clamp01, easeOut, ramp, xfade, type AnimSample } from "./animSample";

export { newSample, ramp, type AnimSample } from "./animSample";

/** The picture index of `key` in a type's list (−1 when the type has none). */
const ix = (type: ZombieTypeId, key: string): number => ANIM_FRAMES[type].findIndex((f) => f.key === key);
const IX = {
  strike: { walker: ix("walker", "strike"), runner: ix("runner", "strike"), crawler: ix("crawler", "strike"), spitter: ix("spitter", "strike"), brute: ix("brute", "strike"), bloater: -1, screamer: -1, riot: -1, sleeper: -1, looter: -1, stalker: -1, firefighter: -1, lineman: -1, grabber: -1, chained: -1, chained_dog: -1 },
  sag: { walker: ix("walker", "sag"), spitter: ix("spitter", "sag") },
  heap: { walker: ix("walker", "heap"), spitter: ix("spitter", "heap") },
  buckle: ix("runner", "buckle"),
  kneel: ix("brute", "kneel"),
  fall: { runner: ix("runner", "fall"), brute: ix("brute", "fall") },
  down: { runner: ix("runner", "down"), brute: ix("brute", "down") },
  limp: ix("crawler", "limp"),
  flat: ix("crawler", "flat"),
  skin: ix("bloater", "skin"),
} as const;
export const SKIN_FRAME = IX.skin;
export const STRIKE_FRAME: Readonly<Record<ZombieTypeId, number>> = IX.strike;

/* ------------------------------------------------------------------ attack (AT-W/R/C/P/B) */

/** Strike timings (s): in, held to, out by (the page's numbers). */
export const STRIKE: Readonly<Record<ZombieTypeId, { readonly inS: number; readonly holdS: number; readonly outS: number }>> = {
  walker: { inS: 0.06, holdS: 0.16, outS: 0.42 },
  runner: { inS: 0.05, holdS: 0.12, outS: 0.35 },
  crawler: { inS: 0.06, holdS: 0.2, outS: 0.45 },
  spitter: { inS: 0.06, holdS: 0.15, outS: 0.4 },
  brute: { inS: 0.05, holdS: 0.17, outS: 0.45 },
  bloater: { inS: 0, holdS: 0, outS: 0 },
  // Stories 14.3 / 14.4: `newZombiePlan` (the claw, the shove)
  screamer: { inS: 0, holdS: 0, outS: 0 },
  riot: { inS: 0, holdS: 0, outS: 0 },
  sleeper: { inS: 0, holdS: 0, outS: 0 },
  looter: { inS: 0, holdS: 0, outS: 0 },
  stalker: { inS: 0, holdS: 0, outS: 0 },
  firefighter: { inS: 0, holdS: 0, outS: 0 },
  lineman: { inS: 0, holdS: 0, outS: 0 },
  grabber: { inS: 0, holdS: 0, outS: 0 },
  chained: { inS: 0, holdS: 0, outS: 0 },
  chained_dog: { inS: 0, holdS: 0, outS: 0 },
};
/** The Crawler hauls itself this far forward on its grip (m), then eases back over `HAUL_BACK_S` after the strike. */
export const CRAWLER_HAUL_M = 0.06;
export const HAUL_BACK_S = 0.15;
/** A strike's whole length (s), the Crawler's haul-back included. */
export const strikeEndS = (type: ZombieTypeId): number => STRIKE[type].outS + (type === "crawler" ? HAUL_BACK_S : 0);

/** The strike of a `type` zombie `t` s after its bite / swing / spit; false once it is over. */
export function strikeAt(type: ZombieTypeId, t: number, s: AnimSample): boolean {
  const T = STRIKE[type];
  const f = STRIKE_FRAME[type];
  if (f < 0 || t < 0 || t >= strikeEndS(type)) return false;
  s.fwd = type === "crawler" ? CRAWLER_HAUL_M * (ramp(t, T.holdS, T.outS) - ramp(t, T.outS, T.outS + HAUL_BACK_S)) : 0;
  s.back = 0;
  s.dark = 0;
  s.alpha = 1;
  s.glow = 1;
  if (t < T.inS) xfade(s, -1, f, t / T.inS);
  else if (t < T.holdS) xfade(s, f, f, 1);
  else if (t < T.outS) xfade(s, f, -1, (t - T.holdS) / (T.outS - T.holdS));
  else xfade(s, -1, -1, 1);
  return true;
}

/* ------------------------------------------------------------------ death (DE-*-A, ZC-A) */

/** ZC-A: the body fades 0.8 → 1.2 s after the kill, leaving the pool. */
export const ZC = Object.freeze({ fadeFromS: 0.8, fadeToS: 1.2 });
/** Time to the ground per type (s, ≤ 0.8; the Bloater's last swell frame is held 0.06 s). */
export const DEATH_S: Readonly<Record<ZombieTypeId, number>> = { walker: 0.7, runner: 0.6, crawler: 0.45, spitter: 0.7, brute: 0.8, bloater: 0.06, screamer: PLAN.screamer.deathS, riot: PLAN.riot.deathS, sleeper: PLAN.sleeper.deathS, looter: PLAN.looter.deathS, stalker: PLAN.stalker.deathS, firefighter: PLAN.firefighter.deathS, lineman: PLAN.lineman.deathS, grabber: PLAN.grabber.deathS, chained: PLAN.chained.deathS, chained_dog: PLAN.chained.deathS };
/** A crumple is pushed back along the kill direction onto its pool (m, over 0.25 s). */
export const CRUMPLE_BACK_M = 0.22;
/** The Runner's skid along its run (m, 0.3 → 0.6 s). */
export const RUNNER_SKID_M = 0.35;
/** The Runner's skid starts (s after the kill) and lasts (s); the Brute is on its knees (s) (Story 9.10b: the sounds' times). */
export const RUNNER_SKID_FROM_S = 0.3;
export const RUNNER_SKID_S = 0.3;
export const BRUTE_KNEES_S = 0.3;
/** The Brute's chest hits the ground at this time (s): the fall dust (FX 5) starts there. */
export const BRUTE_DUST_S = 0.62;
/** The Bloater's empty skin appears this long after the kill (s), thrown this far downrange (m). */
export const SKIN_AT_S = 0.1;
export const SKIN_IN_S = 0.06;
export const SKIN_THROW_M = 0.15;
/** How long a death plays (s): until the ZC-A fade is done (the Bloater: its held swell frame). */
export const deathEndS = (type: ZombieTypeId): number => (type === "bloater" ? DEATH_S.bloater : fadeFromS(type) + ZC.fadeToS - ZC.fadeFromS);
/** Story 15.6: a Lineman's bare ends count the machines' return down: his body stays until the last is dark. */
const fadeFromS = (type: ZombieTypeId): number => (type === "lineman" ? PLAN.lineman.darkS : ZC.fadeFromS);
/** From when on a body may make room for a nearer kill (s after its own): it lies, and says nothing more. */
export const settledS = (type: ZombieTypeId): number => (type === "lineman" ? PLAN.lineman.darkS : DEATH_S[type]);

/** The death of a `type` zombie `t` s after its kill; false once it is over. */
export function deathAt(type: ZombieTypeId, t: number, s: AnimSample): boolean {
  if (t < 0 || t >= deathEndS(type)) return false;
  s.fwd = 0;
  s.back = 0;
  s.glow = 0;
  s.dark = 0.15 * ramp(t, 0.3, 0.8);
  s.alpha = 1 - ramp(t, fadeFromS(type), deathEndS(type));
  switch (type) {
    case "walker":
    case "spitter": {
      // crumple / fold: the legs give, folded on its knees (the Spitter curls over its gland); pushed back onto its pool
      s.back = CRUMPLE_BACK_M * easeOut(t / 0.25);
      if (t < 0.2) xfade(s, -1, IX.sag[type], t / 0.2);
      else xfade(s, IX.sag[type], IX.heap[type], (t - 0.2) / 0.15);
      // the Spitter's glow dies first (0.15 s), before anything moves: a dying Spitter never reads as one about to spit
      if (type === "spitter") s.glow = 1 - ramp(t, 0, 0.15);
      return true;
    }
    case "crawler":
      // flatten: the grip lets go, the arms splay; it stays long and low
      if (t < 0.2) xfade(s, -1, IX.limp, t / 0.2);
      else xfade(s, IX.limp, IX.flat, (t - 0.2) / 0.2);
      return true;
    case "runner":
    case "brute": {
      // pitch: knees, tipping forward along its heading, face down (the Brute: knees first, then like a tree)
      const brute = type === "brute";
      const kE = brute ? BRUTE_KNEES_S : 0.18;
      const tE = brute ? 0.65 : 0.45;
      const first = brute ? IX.kneel : IX.buckle;
      if (!brute && t > RUNNER_SKID_FROM_S) s.fwd = RUNNER_SKID_M * easeOut((t - RUNNER_SKID_FROM_S) / RUNNER_SKID_S);
      if (t < kE) xfade(s, -1, first, t / kE);
      else if (t < tE) xfade(s, first, IX.fall[type], (t - kE) / (tE - kE));
      else xfade(s, IX.fall[type], IX.down[type], (t - tE) / 0.12);
      return true;
    }
    case "screamer":
    case "riot":
    case "sleeper":
    case "looter":
    case "stalker":
    case "firefighter":
    case "lineman":
    case "grabber":
    case "chained":
    case "chained_dog":
      newZombieFall(type, t, s);
      return true;
    case "bloater":
      // DE-X: the last swell frame holds (the view shows the look's `swell3`), then BX-G's flash; the skin is a piece
      s.a = -1;
      s.b = -2;
      s.w = 0;
      s.dark = 0;
      s.alpha = 1;
      return true;
  }
}

/* ------------------------------------------------------------------ Story 9.5: gore (GO-*, FD-A, GB-A) */

/**
 * How a zombie was killed, for its death's look: the plain death (guns, turrets, the Machete, traps …), a heavy blow
 * (Fire Axe, Chainsaw, Shotgun), an explosion, or fire (FD-A: charred, no blood).
 */
export type KillKind = "plain" | "axe" | "saw" | "shotgun" | "blast" | "fire";
/**
 * Weapons whose kills burn (FD-A). Online, molotov zones and street fires reach the client with no weapon name, and
 * the record's burning bit covers the flame weapons' ignites only: `ZombieView.fireKill` marks a nameless kill inside a
 * live fire burning first (review L1).
 */
const FIRE_WEAPONS: ReadonlySet<string> = new Set(["flamethrower", "gas_torch", "molotovs", "molotov", "fire"]);
/** Weapons whose kills burst (explosions also match by place: `explosion.happened` / `bloater.burst`, online names are lost). */
const BLAST_WEAPONS: ReadonlySet<string> = new Set(["grenade_launcher", "grenades", "hand_grenade", "mine", "gas_leak", "bloater_blast"]);
/** Guns and blades: a burning zombie they finish dies by them, not by the fire. */
const HAND_WEAPONS: ReadonlySet<string> = new Set(["pistol", "smg", "hunting_rifle", "assault_rifle", "machete", "turret"]);
/** The kill kind of `weapon` (`burning`: the zombie was on fire when it died). `""` = no name (online consumables, hazards). */
export function killKindOf(weapon: string, burning: boolean): KillKind {
  if (weapon === "fire_axe") return "axe";
  if (weapon === "chainsaw") return "saw";
  if (weapon === "shotgun") return "shotgun";
  if (FIRE_WEAPONS.has(weapon)) return "fire";
  if (BLAST_WEAPONS.has(weapon)) return "blast";
  // a burning zombie finished by no named gun or blade (a molotov zone, a street fire, an ignite tick) burnt to death
  if (burning && !HAND_WEAPONS.has(weapon)) return "fire";
  return "plain";
}
export const isHeavy = (k: KillKind): boolean => k === "axe" || k === "saw" || k === "shotgun";

/** Which body pictures a kill uses: `cut` ("" | "NoArm" | "NoHead"), the Chainsaw's halves, the body gone at once (a blast). */
export interface GoreBody {
  cut: "" | "NoArm" | "NoHead";
  halves: boolean;
  gone: boolean;
}
/** The page's choices (`planAt`): an axe takes the arm; a Chainsaw halves Walkers / Runners / Spitters (the Brute and the Crawler lose an arm / the head); a Shotgun the head (the Brute an arm); a blast bursts it apart (the Brute loses its arms). Stories 14.3 / 14.4, known simplification: a Screamer and a Riot zombie fall whole by any weapon (with the heavy kill's bigger blood, or charred). */
export function goreBody(type: ZombieTypeId, kind: KillKind, gore: boolean, out: GoreBody): GoreBody {
  out.cut = "";
  out.halves = false;
  out.gone = false;
  if (!gore || type === "bloater" || isNewZombie(type) || kind === "plain" || kind === "fire") return out;
  const brute = type === "brute";
  if (kind === "axe") out.cut = "NoArm";
  else if (kind === "saw") {
    if (brute) out.cut = "NoArm";
    else if (type === "crawler") out.cut = "NoHead";
    else out.halves = true;
  } else if (kind === "shotgun") out.cut = brute ? "NoArm" : "NoHead";
  else if (kind === "blast") {
    if (brute) out.cut = "NoArm";
    else out.gone = true;
  }
  return out;
}

/** A piece's flight (the page's `flyPiece`), in the kill's frame: +x downrange (the kill direction), +y the blow's far side. */
export interface PieceFlight {
  key: "pArmR" | "pArmL" | "pHead" | "pChunk" | "pUpper" | "pLower";
  x0: number;
  y0: number;
  /** Direction (rad, in the kill's frame), distance (m), arc height (m), flight time (s), spin (rad/s), start turn (rad). */
  ang: number;
  d: number;
  h: number;
  fly: number;
  spin: number;
  rot0: number;
  flip: boolean;
}
/** The page's pieces ([0, 1) hash, deterministic). */
function hash01(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const H = Math.PI;
/** Landing: a piece slides this far after it lands (over `PIECE_SLIDE_S`). */
export const PIECE_SLIDE_M = 0.08;
export const PIECE_SLIDE_S = 0.25;
/**
 * The pieces a kill throws (written into `out`, returns how many; ≤ 6). The page's list per weapon and type; a blast
 * throws 6 (`low`: 3) away from the blast. Angles in the kill's frame (the page's: the zombie faces −x, the shot goes +x).
 */
export function goreFlights(type: ZombieTypeId, kind: KillKind, gore: boolean, low: boolean, seed: number, out: PieceFlight[]): number {
  if (!gore || type === "bloater" || isNewZombie(type) || kind === "plain" || kind === "fire") return 0;
  const brute = type === "brute";
  let n = 0;
  const put = (key: PieceFlight["key"], x0: number, y0: number, ang: number, d: number, h: number, fly: number, spin: number, rot0: number, flip = false): void => {
    const p = out[n++] as PieceFlight;
    p.key = key;
    p.x0 = x0;
    p.y0 = y0;
    p.ang = ang;
    p.d = d;
    p.h = h;
    p.fly = fly;
    p.spin = spin;
    p.rot0 = rot0;
    p.flip = flip;
  };
  if (kind === "axe") put("pArmR", brute ? 0.3 : 0.1, brute ? -0.5 : -0.22, -Math.PI / 2 + 0.5, brute ? 1.0 : 0.9, 0.45, 0.4, 7, H);
  else if (kind === "saw") {
    if (type === "crawler") put("pHead", -0.14, 0, -Math.PI / 2 + 0.35, 0.55, 0.25, 0.35, 5, H);
    else if (brute) put("pArmR", 0.3, -0.5, -Math.PI / 2 + 0.3, 0.7, 0.3, 0.4, 5, H);
  } else if (kind === "shotgun") {
    if (brute) put("pArmR", 0.3, -0.5, 0.35, 1.3, 0.4, 0.45, 6, H);
    else {
      put("pHead", type === "spitter" ? -0.2 : -0.12, 0, 0.18, 1.25, 0.55, 0.45, 9, H);
      put("pChunk", -0.05, 0.1, -0.25, 1.4, 0.4, 0.4, 6, 0.4);
    }
  } else if (kind === "blast") {
    if (brute) {
      put("pArmR", 0.3, -0.5, -0.6, 1.4, 0.9, 0.5, 8, H);
      put("pArmL", 0.3, 0.5, 0.7, 1.2, 0.8, 0.5, -7, H, true);
    } else {
      // the page's list flies away from a blast at its lower left (angle −0.9): re-based so "away" is the kill direction
      const list: [PieceFlight["key"], number, number, number, number, boolean][] = [
        ["pHead", -0.12, 0, -0.5, 1.8, false],
        ["pArmR", 0, -0.22, -1.0, 1.5, false],
        ["pArmL", 0, 0.22, 0.4, 1.4, true],
        ["pChunk", 0.02, 0, 0, 1.1, false],
        ["pLower", 0.1, 0, 0.9, 0.7, false],
        ["pChunk", 0.05, 0.05, -0.2, 2.0, false],
      ];
      const m = low ? 3 : list.length;
      for (let i = 0; i < m; i++) {
        const [k, x0, y0, ang, d, flip] = list[i] as (typeof list)[number];
        if (type === "crawler" && k === "pLower") continue; // no legs to lose
        put(k, x0, y0, ang, d, 0.5 + hash01(seed + i) * 0.6, 0.35 + hash01(seed * 7 + i) * 0.2, (hash01(seed + i * 3) - 0.5) * 16, H + i, flip);
      }
    }
  }
  return n;
}
export const newFlight = (): PieceFlight => ({ key: "pArmR", x0: 0, y0: 0, ang: 0, d: 0, h: 0, fly: 0.4, spin: 0, rot0: 0, flip: false });

/** A piece `tt` s into its flight: position (kill frame), height, turn; `landed` once down (it slides 0.08 m, spins a little more). */
export function flightAt(p: PieceFlight, tt: number, out: { x: number; y: number; z: number; rot: number; landed: boolean }): void {
  const f = clamp01(tt / p.fly);
  const after = tt > p.fly ? easeOut((tt - p.fly) / PIECE_SLIDE_S) : 0;
  const dd = p.d * (f * (2 - f) * 0.35 + f * 0.65) + PIECE_SLIDE_M * after;
  out.x = p.x0 + Math.cos(p.ang) * dd;
  out.y = p.y0 + Math.sin(p.ang) * dd;
  out.z = 4 * p.h * f * (1 - f);
  out.rot = p.rot0 + p.spin * Math.min(tt, p.fly) + p.spin * 0.1 * after;
  out.landed = tt >= p.fly;
}

/** A heavy blow at close range turns a pitching body away from the blade (rad, in the kill's frame; −1.25 by 0.45 s). */
export const heavyTurn = (t: number): number => (t > 0.05 ? -1.25 * easeOut((t - 0.05) / 0.4) : 0);

/** The Chainsaw's halves (walker, runner, spitter): the hips stay, the top topples off to the sweep's side (kill frame). */
export function halvesAt(t: number, out: { lowerX: number; upperX: number; upperY: number; upperRot: number; inA: number; standA: number }): void {
  const u = easeOut(t / 0.45);
  out.lowerX = 0.05 * u;
  out.upperX = 0.04 * u;
  out.upperY = 0.5 * u;
  out.upperRot = 0.3 * u;
  out.inA = ramp(t, 0, 0.12);
  out.standA = t < 0.12 ? 1 - t / 0.12 : 0;
}

/** FD-A: a burnt body chars to near black over 0.5 s (multiply darkening 0.25 → 0.85). */
export const burntDark = (t: number): number => 0.25 + 0.6 * ramp(t, 0, 0.5);

/**
 * The death of a kill of kind `kind` with the body pictures `g`: as `deathAt`, then the cut picture names (`cut` suffix
 * on the falling / lying pictures), a heavy blow's turn (`turn`), FD-A's crumple and char (fire: every type folds;
 * the Crawler flattens). Returns false once over. The halves and a body gone at once are drawn by the view.
 */
export function goreDeathAt(type: ZombieTypeId, kind: KillKind, g: GoreBody, t: number, s: AnimSample): boolean {
  const fire = kind === "fire";
  const path: ZombieTypeId = fire && type !== "crawler" && type !== "bloater" && !isNewZombie(type) ? "walker" : type;
  if (!deathAtPath(type, path, t, s)) return false;
  s.turn = 0;
  if (fire) s.dark = Math.max(s.dark, burntDark(t));
  if (g.cut) {
    s.a = cutOf(type, s.a, g.cut);
    if (s.b >= 0) s.b = cutOf(type, s.b, g.cut);
  }
  if (isHeavy(kind) && (type === "runner" || type === "brute") && !fire) s.turn = heavyTurn(t);
  return true;
}
/** `deathAt` along another type's path (FD-A: a Runner or a Brute folds like a Walker), its own pictures by key. */
function deathAtPath(type: ZombieTypeId, path: ZombieTypeId, t: number, s: AnimSample): boolean {
  if (path === type) return deathAt(type, t, s);
  if (!deathAt(path, t, s)) return false;
  s.a = s.a >= 0 ? ixOf(type, ANIM_FRAMES[path][s.a]?.key ?? "") : s.a;
  s.b = s.b >= 0 ? ixOf(type, ANIM_FRAMES[path][s.b]?.key ?? "") : s.b;
  s.fwd = 0;
  return true;
}
const IX_CACHE = new Map<string, number>();
function ixOf(type: ZombieTypeId, key: string): number {
  const k = type + key;
  let i = IX_CACHE.get(k);
  if (i === undefined) {
    i = ANIM_FRAMES[type].findIndex((f) => f.key === key);
    IX_CACHE.set(k, i);
  }
  return i;
}
/** The cut version of picture `k` (its key + the cut), or `k` itself when the type has none (the knees, the sag). */
function cutOf(type: ZombieTypeId, k: number, cut: string): number {
  if (k < 0) return k;
  const key = ANIM_FRAMES[type][k]?.key ?? "";
  const c = ixOf(type, key + cut);
  return c >= 0 ? c : k;
}
/** A piece's picture index (−1: the type has none). */
export const pieceIndex = (type: ZombieTypeId, key: string): number => ixOf(type, key === "pArmL" ? "pArmR" : key);
