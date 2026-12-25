import { FADE_S, PLAN, armsOpenAt, backToWalkAt, backhandAt, berserkAt, blockAt, blowAt, clawAt, fleeAt, frozenAt, rageAt, reachAt, riseAt, flinchAt, feedAt, grabAt, holdAt, screamAt, shoveAt, slipAt, smotherAt, snatchAt, stayAt, stealAt, strikeEndAt, warningAt, blowStep, type BlowSteps, type PoseSample } from "./newZombiePlan";
import { clamp01 } from "./animSample";
import type { NewZombieType } from "./city/newZombieFrames";

/** What the simulation says a new zombie is doing this frame. */
export const NOW_WALK = 0;
/** A Screamer warning, or a Riot zombie pulling his shield in. */
export const NOW_WINDUP = 1;
export const NOW_SCREAM = 2;
/** A Sleeper getting up. */
export const NOW_RISE = 3;
/** A Looter taking money, and running with it. */
export const NOW_STEAL = 4;
export const NOW_FLEE = 5;
/** A watched Stalker, and one watched from close by. */
export const NOW_STILL = 6;
export const NOW_NEAR = 7;
/** A Firefighter with fire in his cold air. */
export const NOW_SMOTHER = 8;
/** A Lineman with a machine in reach. */
export const NOW_FEED = 9;
/** A Grabber's arms whip shut, it has somebody in them, and it let go (or missed). */
export const NOW_SNATCH = 10;
export const NOW_HOLD = 11;
export const NOW_SLIP = 12;
/** One of the Chained whose partner just died, and it runs. */
export const NOW_RAGE = 13;
export const NOW_BERSERK = 14;

const NEVER = -1e9;

/**
 * Stories 14.3 / 14.4: which action each Screamer / Riot zombie slot shows, and how far into it: the state between the
 * simulation and `newZombiePlan`'s pure functions. No Phaser; nothing is allocated after the constructor.
 *
 * The warning and the scream have no timer of their own: `sample` is told how many seconds of the state the simulation has
 * counted (whole ticks, solo and online alike), and only glides between two ticks. So a phone that joins or reconnects in the
 * middle of a warning shows its middle, and the scream lands when the server screams. The claw, the shove, the duck and the
 * flinch start from what happened (a hit, the end of the windup, a blocked bullet, a wound).
 */
export class NewZombiePoses {
  /** Seconds into the warning / the scream as shown, and which of the two (`NOW_*`). */
  private readonly clock: Float32Array;
  private readonly mode: Uint8Array;
  /** The scene time (s) each action started. */
  private readonly attack: Float64Array;
  private readonly pull: Float64Array;
  private readonly first: Float64Array;
  private readonly last: Float64Array;
  private readonly hurt: Float64Array;
  /** A Looter's stride (0 to 1): it follows the way it runs. */
  private readonly stride: Float32Array;
  /** A Stalker's legs in the blow. */
  private readonly pace: Float32Array;
  private readonly toGo: Float32Array;
  private readonly steps: BlowSteps = { pace: 0, toGo: -1 };

  constructor(
    capacity: number,
    /** One simulation tick (s). */
    private readonly tickS: number,
  ) {
    this.clock = new Float32Array(capacity);
    this.mode = new Uint8Array(capacity);
    this.attack = new Float64Array(capacity).fill(NEVER);
    this.pull = new Float64Array(capacity).fill(NEVER);
    this.first = new Float64Array(capacity).fill(NEVER);
    this.last = new Float64Array(capacity).fill(NEVER);
    this.hurt = new Float64Array(capacity).fill(NEVER);
    this.stride = new Float32Array(capacity);
    this.pace = new Float32Array(capacity);
    this.toGo = new Float32Array(capacity);
  }

  /** A new zombie in the slot, or one coming back into view. */
  reset(id: number): void {
    this.mode[id] = NOW_WALK;
    this.clock[id] = 0;
    this.attack[id] = NEVER;
    this.pull[id] = NEVER;
    this.first[id] = NEVER;
    this.last[id] = NEVER;
    this.hurt[id] = NEVER;
    this.stride[id] = 0;
  }

  /** A Screamer's claw landed. One still reaching or held is not restarted. */
  claw(id: number, now: number): void {
    if (this.mode[id] !== NOW_WALK || now - (this.attack[id] as number) < PLAN.screamer.strike.holdS) return;
    this.attack[id] = now;
  }

  /** A Sleeper's blow landed. */
  blow(id: number, now: number): void {
    if (this.mode[id] === NOW_WALK && now - (this.attack[id] as number) >= PLAN.sleeper.strike.holdS) this.attack[id] = now;
  }

  /** A Firefighter's backhand landed. */
  backhand(id: number, now: number): void {
    if (now - (this.attack[id] as number) >= PLAN.firefighter.strike.holdS) this.attack[id] = now;
  }

  /** A Lineman's gloves closed on somebody. */
  grab(id: number, now: number): void {
    if (now - (this.attack[id] as number) >= PLAN.lineman.strike.holdS) this.attack[id] = now;
  }

  /** A bullet stopped at the shield. */
  blocked(id: number, now: number): void {
    const B = PLAN.riot.block;
    const quiet = now - (this.last[id] as number);
    // still down, or on his way up: he ducks again without standing up first
    if (quiet >= B.stayS + B.outS) this.first[id] = now;
    else if (quiet >= B.stayS) this.first[id] = now - B.inS;
    this.last[id] = now;
  }

  /** Something hurt a Riot zombie. Under steady fire he stays twisted instead of jerking. */
  hit(id: number, now: number): void {
    const F = PLAN.riot.flinch;
    const t = now - (this.hurt[id] as number);
    this.hurt[id] = t < 0.3 - FADE_S && t >= F.inS ? now - F.inS : t < F.inS ? (this.hurt[id] as number) : now;
  }

  /** Seconds into the warning (`NOW_WINDUP`) or the scream (`NOW_SCREAM`) slot `id` shows; −1 when it does neither. */
  time(id: number, mode: number): number {
    return this.mode[id] === mode ? (this.clock[id] as number) : -1;
  }

  /** A Stalker's legs go on, `moved` loops of ground after `loop`: where they are in their loop now (call it before `sample`). */
  runUp(id: number, loop: number, moved: number, windupS: number, dt: number): number {
    const b = this.steps;
    const on = this.mode[id] === NOW_WINDUP;
    b.pace = this.pace[id] as number;
    b.toGo = on ? (this.toGo[id] as number) : -1;
    const at = blowStep(loop, moved, dt, windupS - (on ? (this.clock[id] as number) + dt : 0), b);
    this.pace[id] = b.pace;
    this.toGo[id] = b.toGo;
    return at;
  }
  /** How far through its stride a running Looter or a berserk Chained is (0 to 1). */
  strideOf(id: number): number {
    return this.stride[id] as number;
  }

  /**
   * The moment slot `id` shows now into `s`; false: it just walks. `simS`: seconds the simulation has counted in this
   * state (Screamer) the metres it moved since the last frame (Looter) or how far through his step he is (Firefighter, Lineman, Stalker: 0 to 1) or through its squeeze (Grabber: 0 to 1), `windupS`: how long the windup (a Sleeper's getting up, a theft, a Stalker's reach) lasts, `now` / `dt`: the scene's time and frame (s).
   */
  sample(id: number, type: NewZombieType, state: number, simS: number, windupS: number, now: number, dt: number, s: PoseSample): boolean {
    if (type === "screamer") {
      if (state !== NOW_WALK) {
        const c = this.clock[id] as number;
        // on the simulation's tick, gliding at most one tick ahead of it
        this.clock[id] = this.mode[id] === state ? Math.min(simS + this.tickS, Math.max(simS, c + dt)) : simS;
        this.mode[id] = state;
        this.attack[id] = NEVER;
        if (state === NOW_WINDUP) warningAt(this.clock[id] as number, windupS, s);
        else screamAt(this.clock[id] as number, s);
        return true;
      }
      this.mode[id] = NOW_WALK;
      return clawAt(now - (this.attack[id] as number), s);
    }
    if (type === "sleeper") {
      if (state === NOW_RISE) {
        // from when this screen first saw it (a phone that joins in the middle can't know more); it ends with the state
        this.clock[id] = this.mode[id] === NOW_RISE ? Math.min(windupS, (this.clock[id] as number) + dt) : 0;
        this.mode[id] = NOW_RISE;
        this.attack[id] = NEVER;
        riseAt((this.clock[id] as number) / windupS, windupS, s);
        return true;
      }
      this.mode[id] = NOW_WALK;
      return blowAt(now - (this.attack[id] as number), s);
    }
    if (type === "looter") {
      if (state === NOW_FLEE) {
        // only who saw it before it ran sees its bag swell (`first`: it was here): a phone that joins sees it run
        this.clock[id] = this.mode[id] === NOW_FLEE ? Math.min(PLAN.looter.swellS, (this.clock[id] as number) + dt) : this.first[id] === NEVER ? PLAN.looter.swellS : 0;
        this.mode[id] = NOW_FLEE;
        this.stride[id] = ((this.stride[id] as number) + simS / PLAN.looter.fleeLoopM) % 1;
        fleeAt(this.clock[id] as number, this.stride[id] as number, s);
        return true;
      }
      this.first[id] = now;
      if (state !== NOW_STEAL) {
        this.mode[id] = NOW_WALK;
        return false;
      }
      // more money while it still takes the last: once more from the start
      const t = this.mode[id] === NOW_STEAL ? (this.clock[id] as number) + dt : 0;
      this.clock[id] = t >= windupS ? 0 : t;
      this.mode[id] = NOW_STEAL;
      stealAt(this.clock[id] as number, windupS, s);
      return true;
    }
    if (type === "stalker") {
      if (state === NOW_STILL || state === NOW_NEAR) {
        this.mode[id] = state;
        this.attack[id] = NEVER;
        frozenAt(state === NOW_NEAR, s);
        return true;
      }
      if (state === NOW_WINDUP) {
        // the open arms wait for the rules: only they say when the blow falls
        this.clock[id] = this.mode[id] === NOW_WINDUP ? (this.clock[id] as number) + dt : 0;
        this.mode[id] = NOW_WINDUP;
        reachAt(this.clock[id] as number, windupS, simS, s);
        return true;
      }
      if (this.mode[id] === NOW_WINDUP) this.attack[id] = now; // unwatched to the end: the blow
      this.mode[id] = NOW_WALK;
      return strikeEndAt(now - (this.attack[id] as number), simS, s);
    }
    if (type === "firefighter") {
      const F = PLAN.firefighter;
      const lit = state === NOW_SMOTHER;
      if (lit) this.last[id] = now;
      const on = lit || now - (this.last[id] as number) < F.litS;
      this.clock[id] = clamp01((this.clock[id] as number) + (on ? dt : -dt) / F.swellS);
      this.mode[id] = on ? NOW_SMOTHER : NOW_WALK;
      if (backhandAt(now - (this.attack[id] as number), s)) return true;
      if ((this.clock[id] as number) <= 0) return false;
      smotherAt(simS, this.clock[id] as number, s);
      return true;
    }
    if (type === "lineman") {
      const on = state === NOW_FEED;
      // who comes into view already feeding has his arms out
      this.clock[id] = this.first[id] === NEVER ? (on ? 1 : 0) : clamp01((this.clock[id] as number) + (on ? dt : -dt) / PLAN.lineman.liftS);
      this.first[id] = now;
      this.mode[id] = on ? NOW_FEED : NOW_WALK;
      if (grabAt(now - (this.attack[id] as number), s)) return true;
      if ((this.clock[id] as number) <= 0) return false;
      feedAt(simS, this.clock[id] as number, s);
      return true;
    }
    if (type === "chained" || type === "chained_dog") {
      const was = this.mode[id] as number;
      const here = this.first[id] !== NEVER; // it was on this screen before: what it does now, it started now
      this.first[id] = now;
      this.mode[id] = state;
      if (state !== NOW_RAGE && state !== NOW_BERSERK) return false;
      this.clock[id] = state === was ? (this.clock[id] as number) + dt : here ? 0 : PLAN.chained.rageS;
      if (state === NOW_RAGE) {
        rageAt(this.clock[id] as number, s);
        return true;
      }
      this.stride[id] = ((this.stride[id] as number) + simS / (type === "chained" ? PLAN.chained.runLoopM : PLAN.chained_dog.runLoopM)) % 1;
      berserkAt(this.clock[id] as number, this.stride[id] as number, s);
      return true;
    }
    if (type === "grabber") {
      const was = this.mode[id] as number;
      if (state === NOW_SNATCH && was === NOW_HOLD) {
        // the hold is over here and its state isn't yet: it stays as it is, the arms don't close again
        stayAt(this.last[id] as number, s);
        return true;
      }
      const here = this.first[id] !== NEVER; // it was on this screen before: what it does now, it started now
      this.first[id] = now;
      if (state !== was) {
        this.mode[id] = state;
        this.clock[id] = 0;
        // straight from the warning to helpless: the arms close on nothing first
        if (state === NOW_SLIP) this.clock[id] = !here ? PLAN.grabber.slipS : was === NOW_WINDUP ? -PLAN.grabber.snatchS : 0;
        if (state === NOW_WALK && here) this.pull[id] = now;
      } else this.clock[id] = (this.clock[id] as number) + dt;
      const t = this.clock[id] as number;
      if (state === NOW_WALK) return this.last[id] !== NEVER && backToWalkAt(this.last[id] as number, now - (this.pull[id] as number), s);
      if (state === NOW_WINDUP) armsOpenAt(t, s);
      else if (state === NOW_SNATCH) snatchAt(t, s);
      else if (state === NOW_HOLD) holdAt(simS, s);
      else if (t < 0) snatchAt(t + PLAN.grabber.snatchS, s);
      else slipAt(t, s);
      this.last[id] = s.w > 0.5 ? s.b : s.a;
      return true;
    }
    if (state === NOW_WINDUP) {
      if (this.mode[id] !== NOW_WINDUP) this.pull[id] = now;
      this.mode[id] = NOW_WINDUP;
      // the shield waits pulled in until the rules let the blow go
      return shoveAt(Math.min(now - (this.pull[id] as number), PLAN.riot.shove.windupS - 1e-3), s);
    }
    if (this.mode[id] === NOW_WINDUP) this.attack[id] = now; // the windup ended: the blow
    this.mode[id] = NOW_WALK;
    if (shoveAt(now - (this.attack[id] as number) + PLAN.riot.shove.windupS, s)) return true;
    if (flinchAt(now - (this.hurt[id] as number), s)) return true;
    return blockAt(now - (this.first[id] as number), now - (this.last[id] as number), s);
  }
}
