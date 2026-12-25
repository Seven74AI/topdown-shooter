/**
 * Story 9.10 (AC 8) / 9.10b: the sounds of the art stories' animation moments (docs/audio/audio-decisions.md ›
 * "Animation timings for 9.10's cues"; the recordings: › "9.10b"). Called from GameScene's event loop.
 *
 * - Attacks (9.4 AN-A): on `player.damaged` from a zombie (any survivor), at the zombie: the Walker's bite, the Runner's
 *   swipe, the Crawler's ankle grab (each timed to its strike picture inside the cue). The Brute's blow (it leaves
 *   WINDUP) and the Spitter's release (`spitter.spat`) already sound; the Spitter's glob hitting a survivor is
 *   `spitHitSound` (`acid.splashed` with a hit player).
 * - Deaths (9.4 DE-*): on `zombie.killed`, the body's landing at the animation's ground time (`zombieAnimPlan.DEATH_S`;
 *   the Brute's chest at `BRUTE_DUST_S`, where `ZombieDeathView` starts the dust). The Bloater's burst already sounds.
 * - Gore (9.5, after it merged): each piece landing (the `ZombieDeathView.smear` callback, once per landing, set by
 *   FxView); at a gore kill (the `goreBlood` callback, gore setting on) the Fire Axe's arm coming off and the Chainsaw's
 *   cut. A blast's 6 pieces are piece landings (the 3 nearest play); a Walker / Runner / Spitter cut in two by the
 *   Chainsaw falls in place (its halves don't fly: no landing), so its cut is its gore sound (re-review RR1-N1).
 *
 * Positional (volume and pan from the listener), voice-limited (the 3 nearest attacks, falls and gore sounds), SFX bus; silent while
 * a recording is missing (these moments made no sound before).
 */
import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";
import { BRUTE_DUST_S, DEATH_S, goreBody, killKindOf, type GoreBody } from "../render/zombieAnimPlan";
import { PLAN } from "../render/newZombiePlan";
import { getSettings } from "../settings/settings";
import { playSfxAt, type SfxName } from "./placeholderSfx";

/** The attack cue of a zombie type (null: its attack sounds elsewhere, or it has none). */
export function attackCueFor(type: ZombieTypeId | undefined): SfxName | null {
  if (type === "walker" || type === "screamer" || type === "sleeper" || type === "stalker" || type === "firefighter" || type === "chained" || type === "chained_dog") return "zombie_attack_walker"; // Story 14.3: the Walker's until its own sounds are picked
  if (type === "lineman") return "zombie_lineman_strike"; // Story 15.6 (LM3-B)
  if (type === "runner") return "zombie_attack_runner";
  if (type === "crawler") return "zombie_attack_crawler";
  return null;
}
/** The body-fall cue of a zombie type and when its body hits the ground (s after the kill); null for the Bloater. */
export function fallCueFor(type: ZombieTypeId | undefined): { cue: SfxName; landS: number } | null {
  switch (type) {
    case "walker":
      return { cue: "zombie_fall_walker", landS: DEATH_S.walker };
    case "runner":
      return { cue: "zombie_fall_runner", landS: DEATH_S.runner };
    case "crawler":
      return { cue: "zombie_fall_crawler", landS: DEATH_S.crawler };
    case "spitter":
      return { cue: "zombie_fall_spitter", landS: DEATH_S.spitter };
    case "brute":
      return { cue: "zombie_fall_brute", landS: BRUTE_DUST_S };
    // Stories 14.3 / 14.4: borrowed until their own sounds are picked
    case "screamer":
      return { cue: "zombie_fall_walker", landS: DEATH_S.screamer };
    case "stalker": // Story 15.4: borrowed too
      return { cue: "zombie_fall_walker", landS: DEATH_S.stalker };
    case "looter": // Story 15.3: borrowed too
      return { cue: "zombie_fall_walker", landS: DEATH_S.looter };
    case "firefighter": // Story 15.5: borrowed too
      return { cue: "zombie_fall_walker", landS: DEATH_S.firefighter };
    case "grabber": // Story 15.7: borrowed too
      return { cue: "zombie_fall_walker", landS: DEATH_S.grabber };
    case "chained": // Story 15.8: borrowed too
    case "chained_dog":
      return { cue: "zombie_fall_walker", landS: DEATH_S.chained };
    case "lineman": // Story 15.6: borrowed too
      return { cue: "zombie_fall_walker", landS: DEATH_S.lineman };
    case "sleeper": // Story 15.2: a Walker once it is up
      return { cue: "zombie_fall_walker", landS: DEATH_S.sleeper };
    case "riot":
      return { cue: "zombie_fall_brute", landS: PLAN.riot.dustS };
    default:
      return null;
  }
}
const FALLS: readonly ({ cue: SfxName; landS: number } | null)[] = ZOMBIE_TYPES.map((t) => fallCueFor(t));
const ATTACKS: readonly (SfxName | null)[] = ZOMBIE_TYPES.map((t) => attackCueFor(t));

/** A zombie of type index `typeIx` (ZOMBIE_TYPES) at (x, y) landed a hit on a survivor. */
export function zombieAttackSound(typeIx: number, x: number, y: number): void {
  const cue = ATTACKS[typeIx];
  if (cue) playSfxAt(cue, x, y);
}

const BODY: GoreBody = { cut: "", halves: false, gone: false };
/**
 * A zombie of type index `typeIx` died at (x, y) by `weapon`: its body lands at the animation's ground time; none when a
 * gore blast left no body (re-review RR1-L1: 9.5's `goreBody`, the kill kind `killed()` takes from the weapon).
 */
export function zombieDeathSound(typeIx: number, x: number, y: number, weapon = ""): void {
  const f = FALLS[typeIx];
  if (!f) return;
  const type = ZOMBIE_TYPES[typeIx];
  if (type && goreBody(type, killKindOf(weapon, false), getSettings().gore !== "bloodOnly", BODY).gone) return;
  playSfxAt(f.cue, x, y, 0, f.landS);
}

/** The Spitter's glob hit a survivor at (x, y). */
export function spitHitSound(x: number, y: number): void {
  playSfxAt("zombie_spit_hit", x, y);
}

/** A gore piece landed at (x, y) (9.5's smear: once per landing). */
export function gorePieceLandedSound(x: number, y: number): void {
  playSfxAt("zombie_gore_land", x, y);
}

/** A gore kill of `kind` at (x, y) (9.5's kill kinds): the Fire Axe takes an arm off, the Chainsaw cuts in two. */
export function goreKillSound(kind: string, x: number, y: number): void {
  if (kind === "axe") playSfxAt("zombie_gore_axe", x, y);
  else if (kind === "saw") playSfxAt("zombie_gore_saw", x, y);
}
