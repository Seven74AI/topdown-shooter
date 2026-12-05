/**
 * Story 9.10 (AC 8): the sound hook points for the art stories' animation moments (docs/audio/audio-decisions.md ›
 * "Animation timings for 9.10's cues"). They are called where the events exist today; their bodies are empty on purpose:
 * no recording was picked for these moments, and the death / gore animations (Stories 9.4, 9.5) are not in the game yet.
 * The 9.4 / 9.5 builder (or a later sound pick) fills them in; nothing else needs to change.
 *
 * TODO(9.4): zombie attack sounds, on `player.damaged.sourceZombieId` (no lead-in): Walker clamp 0.06 s, Runner swipe,
 *   Crawler ankle grab. (The Brute's hit as it leaves WINDUP and the Spitter's spit on `spitter.spat` already play.)
 * TODO(9.4): death sounds, on `zombie.killed`: Brute ground hit at 0.62–0.65 s, Walker crumple 0.7 s, Runner skid 0.6 s…
 * TODO(9.5): gore piece landings (one landing moment per piece, 0.35–0.55 s after the hit).
 */

/** The last hook call (tests and browser checks see that the hook points fire; mutated in place, no allocation). */
export const lastHookCall = { hook: "", zombieId: -1, x: 0, y: 0, count: 0 };
function record(hook: string, zombieId: number, x: number, y: number): void {
  lastHookCall.hook = hook;
  lastHookCall.zombieId = zombieId;
  lastHookCall.x = x;
  lastHookCall.y = y;
  lastHookCall.count++;
}

/** A zombie in slot `zombieId` hit my survivor (its attack animation starts now). TODO(9.4): its attack sound. */
export function zombieAttackSound(zombieId: number, x: number, y: number): void {
  record("attack", zombieId, x, y); // TODO(9.4): no picked recording yet; intentionally silent.
}

/** A zombie died at (x, y) (its death animation starts now). TODO(9.4): its death sound (e.g. the Brute's ground hit at 0.62 s). */
export function zombieDeathSound(zombieId: number, x: number, y: number): void {
  record("death", zombieId, x, y); // TODO(9.4): no picked recording yet; intentionally silent.
}

/** A gore piece landed at (x, y). TODO(9.5): called by 9.5's gore pieces when they land; intentionally silent until then. */
export function gorePieceLandedSound(x: number, y: number): void {
  record("gore", -1, x, y); // TODO(9.5): no picked recording yet; intentionally silent.
}
