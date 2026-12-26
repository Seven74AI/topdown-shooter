import type { SimEvent, World } from "@topdown/shared";
import { PLAN } from "../render/newZombiePlan";
import { tvSound } from "./ears";
import { playSfx, playSfxAt } from "./placeholderSfx";

/**
 * Epic 14 (designer picks 2026-12-24, docs/audio/audio-decisions.md): the one-shot sounds of the Screamer, the Riot zombie, the
 * bounty, the wave twist and the Smart turret. The events are the same in solo and online, so each plays once. The side objective's
 * sounds are in `objectiveWork.ts`.
 *
 * `look`: 0 / 1 = the Screamer's mourner / steward, the Riot zombie's police shield / car door.
 */

/** A sound older than this (s: a tab that slept) is skipped. */
const LATE_S = 1;

/** Which of its two looks the Screamer or Riot zombie in slot `id` has (`ZombieView.newLook`); `generation`: the event's own (online), else the slot's. */
export type LookOf = (world: Readonly<World>, id: number, generation?: number) => number;

/** A TV: this frame's bounty has sounded. */
let paidFrame = false;
/** Before a frame's events. */
export function epic14Frame(): void {
  paidFrame = false;
}

/** Every event of the frame, once. Nothing sounds for `screamer.warned`: the warning is to be seen, not heard (designer). */
export function epic14EventSound(e: SimEvent, world: Readonly<World>, localId: string, lookOf: LookOf): void {
  switch (e.type) {
    case "screamer.screamed":
      if ((e.ageS ?? 0) <= LATE_S) playSfxAt("zombie_screamer_scream", e.x, e.y, 0, 0, 0, lookOf(world, e.zombieId, e.generation));
      break;
    case "zombie.shot_blocked":
      if ((e.ageS ?? 0) <= LATE_S) playSfxAt("zombie_shield_hit", e.x, e.y, 0, 0, 0, lookOf(world, e.zombieId, e.generation));
      break;
    case "money.earned": // everybody is paid and gets their own event: heard once, wherever the Brute fell
      if (e.reason !== "bounty" || (e.ageS ?? 0) > LATE_S) break;
      if (tvSound()) {
        if (paidFrame) break; // Story 16.6: nobody there is "me", so the first one paid
        paidFrame = true;
      } else if (e.playerId !== localId) break;
      playSfx("event_bounty_paid");
      break;
    case "turret.fired":
      if (e.newTarget) // Story 14.6: a Smart turret's first shot at a new target
        smartTurretTargetSound(e.x, e.y);
      break;
  }
}

/** A Smart turret at (x, y) chose a new target. (x, y) is NaN online when its building is gone. */
export function smartTurretTargetSound(x: number, y: number): void {
  if (Number.isFinite(x) && Number.isFinite(y)) playSfxAt("turret_smart_target", x, y);
}

/** The Riot zombie pulls his shield in: the grunt. */
export function shoveGruntSound(x: number, y: number, look: number): void {
  playSfxAt("zombie_riot_shove", x, y, 0, PLAN.riot.shove.windupS, 0, look);
}
/** The windup is over: the shield slams when its picture is fully out (`hitS`). Killed before that, he never gets here. */
export function shoveHitSound(x: number, y: number, look: number): void {
  playSfxAt("zombie_riot_shove_hit", x, y, 0, PLAN.riot.shove.hitS - PLAN.riot.shove.windupS, 0, look);
}

/** Story 15.2 (SL1-E): a Sleeper's hand jerks: a rattle deep in its throat, for who listens. */
export function sleeperRattleSound(x: number, y: number): void {
  playSfxAt("zombie_sleeper_twitch", x, y);
}
/** Story 15.2 (SL2-B): it gets up. */
export function sleeperUpSound(x: number, y: number): void {
  playSfxAt("zombie_sleeper_rise", x, y);
}

/** The next wave's twist is announced (with its banner, once per twist). */
export function twistSound(): void {
  playSfx("event_twist_announced");
}
