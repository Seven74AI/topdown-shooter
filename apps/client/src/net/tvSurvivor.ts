/**
 * Story 16.4 (AC 8, 9): one phone's survivor as the TV moves it. The server hands every phone's inputs on the moment they
 * arrive; the TV plays them, one per 50 ms step, through the same `Predictor` and `LocalFireClock` the phone itself uses,
 * and corrects to the server's patches. Phaser-free and SDK-free.
 *
 * - **Play-out:** an input waits `playOutS` before it moves the survivor, so the next one is there in time even when it
 *   is that late. The wait is held by playing at most `playOutRate` faster or slower. Nothing left to play: the survivor stands
 *   at the end of the last step and the wait starts again. More than `playOutMaxS` waiting (a stalled line): the surplus plays
 *   at once, without its attacks, and the drawn survivor glides there; what the server has already answered isn't played at all.
 * - **Patches** say where the survivor stands after input `ackSeq`. One that is ahead of what has been played waits for it.
 * - **Shots** are drawn once: a shot fired here and one of the server's are the same when their inputs lie within about half a
 *   cooldown (after a freeze or a stall the two fire clocks can be some steps apart). A server's shot without one here is drawn
 *   when that time is over.
 * - **A new seat** (the phone came back, or someone took the seat: its inputs count from 1 again): everything starts over.
 * - **A local seat** (Story 17.3: a controller or the keyboard at the TV's own computer): the TV sends that seat's inputs
 *   itself, so each is played the moment it is sent (`playLocal`): no play-out wait. The server's copy of it is ignored.
 */
import { NEUTRAL_INPUT, TICK_DT_S, type Balance, type DistrictMap, type PlayerInput, type PlayerStateView, type SimEvent } from "@topdown/shared";
import { LocalFireClock, type FireGateView } from "./localFire";
import { Predictor } from "./prediction";

type MutableInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };
type Copied = "x" | "y" | "slowTicks" | "slowPct" | "knockTicks" | "knockDx" | "knockDy" | "knockStepMm" | "gear" | "grab" | "trainReload";
type Snapshot = { -readonly [K in keyof FireGateView]: FireGateView[K] } & { -readonly [K in Copied]: PlayerStateView[K] };
export type TvPlayOut = Pick<Balance["controls"]["tv"], "playOutS" | "playOutRate" | "playOutMaxS" | "playOutMarginInputs" | "playOutMarginFullS" | "flameOutS">;

/** Plays one input. `quiet`: without its attack. */
export type PlayStep = (s: TvSurvivor, input: PlayerInput, quiet: boolean) => void;

/** Inputs waiting: over 3 s, more than any stall keeps. */
const QUEUE = 64;
/** Patches waiting for their input to be played. */
const PENDING = 8;
/** Shots waiting for their counterpart: more than a stall of a second has. */
const SHOTS = 32;
/** Two shots of one trigger pull lie at most half a cooldown and these steps apart. */
const PAIR_SLACK = 2;

const snapshot = (): Snapshot => ({
  status: "alive", active: 0, swapTicks: 0, ackSeq: 0, weapon0: "", weapon1: "", ammo0: 0, ammo1: 0, reloadTicks0: 0, reloadTicks1: 0, trainReload: 0,
  x: 0, y: 0, slowTicks: 0, slowPct: 0, knockTicks: 0, knockDx: 0, knockDy: 0, knockStepMm: 0, gear: 0, grab: "",
});

export class TvSurvivor {
  readonly predictor: Predictor;
  fireClock: LocalFireClock;
  /** The step fraction to draw at. */
  alpha = 0;
  /** The newest patch in step with what was played (the fire clock's view); null before the first. */
  gate: Snapshot | null = null;
  /** Times the inputs ran out while playing (tests, measurements). */
  starved = 0;
  /** Story 17.3: the TV's own computer drives this seat (`playLocal`); the server's forwarded copies are dropped. */
  local = false;

  private readonly queue: MutableInput[] = Array.from({ length: QUEUE }, () => ({ ...NEUTRAL_INPUT }));
  private head = 0;
  private count = 0;
  private readonly pending: Snapshot[] = Array.from({ length: PENDING }, snapshot);
  private pendingHead = 0;
  private pendingCount = 0;
  private readonly gateBuf = snapshot();
  private playing = false;
  private accS = 0;
  private waitS = 0;
  private marginS = 0;
  private lastSeq = 0;
  private playedSeq = 0;
  private lastAck = -1;
  /** Since the last input was played (s). */
  private idleS = Infinity;
  /** `fireClock` has stepped (a fresh one needn't be made again). */
  private stepped = false;
  // shots without a counterpart yet, oldest first: the server's (`seq` −1: its patch isn't here yet) and the ones fired here
  private readonly shots: (SimEvent | null)[] = new Array<SimEvent | null>(SHOTS).fill(null);
  private readonly shotTicks = new Float64Array(SHOTS);
  private readonly shotSeqs = new Float64Array(SHOTS);
  private shotHead = 0;
  private shotCount = 0;
  private readonly ownSeqs = new Float64Array(SHOTS);
  private ownHead = 0;
  private ownCount = 0;
  /** How many steps apart two shots may lie to be one. */
  private pairSteps = PAIR_SLACK;

  constructor(
    private readonly balance: Balance,
    map: DistrictMap,
    readonly id: string,
    private readonly tv: TvPlayOut,
    /** A server shot nobody foresaw: the TV draws it like anyone's. */
    private readonly onMissedShot: (tick: number, e: SimEvent) => void,
  ) {
    this.predictor = new Predictor(balance, map, id);
    this.fireClock = new LocalFireClock(balance);
    this.marginS = tv.playOutS;
  }

  /** The TV can draw this survivor from its own steps. */
  get ready(): boolean {
    return this.predictor.ready;
  }

  /** Inputs waiting to be played. */
  get queued(): number {
    return this.count;
  }

  /** Nothing was played for a moment: what the last input held on to (a flame cone) is over. */
  get idle(): boolean {
    return this.idleS >= this.tv.flameOutS;
  }

  /** The seat is empty or starts over. */
  reset(): void {
    if (!this.ready && this.lastSeq === 0 && this.lastAck < 0) return;
    this.predictor.restart();
    if (this.stepped) this.fireClock = new LocalFireClock(this.balance);
    this.stepped = false;
    this.gate = null;
    this.dropInputs();
    this.pendingCount = 0;
    this.lastSeq = this.playedSeq = 0;
    this.lastAck = -1;
    this.shots.fill(null);
    this.shotCount = this.ownCount = 0;
  }

  /** The World stands still, or goes on again: the server throws away what was on its way, and so does the TV. */
  dropInputs(): void {
    if (this.local) {
      this.predictor.dropOpen();
      return;
    }
    this.count = 0;
    this.playing = false;
    this.waitS = 0;
    this.idleS = Infinity;
    this.marginS = this.tv.playOutS;
    this.predictor.dropOpen();
    // the step being drawn is over: stand at its end (glides there), not part of the way
    const x = this.predictor.renderX(this.alpha);
    const y = this.predictor.renderY(this.alpha);
    this.accS = TICK_DT_S;
    this.alpha = 1;
    this.predictor.renderX(1);
    this.predictor.glideFrom(x, y);
  }

  /** Story 17.3: the TV's own computer takes this seat (a controller or the keyboard), or gives it back to a phone. */
  setLocal(on: boolean): void {
    if (this.local === on) return;
    this.local = on;
    this.reset();
    this.count = 0;
    this.playing = false;
  }

  /**
   * Story 17.3: one input this computer just sent for this seat, played now. `alpha` is set by the caller every frame
   * from the seat's own step clock (`InputStepper.accumulatorS`).
   */
  playLocal(input: PlayerInput, play: PlayStep): void {
    if (!this.local) return;
    if (input.seq <= this.lastSeq) this.reset(); // counts from the start again: the seat was taken back
    this.lastSeq = this.playedSeq = input.seq;
    if (this.ready) {
      const fired = this.fireClock.shotsFired;
      this.idleS = 0;
      this.stepped = true;
      play(this, input, false);
      if (this.fireClock.shotsFired > fired) {
        if (this.ownCount === SHOTS) this.dropOwn();
        this.ownSeqs[(this.ownHead + this.ownCount++) % SHOTS] = input.seq;
        this.pairSteps = this.pairStepsOf(this.fireClock.attack.weapon);
      }
    }
    this.applyDue();
  }

  /** One input the server handed on. */
  push(input: PlayerInput): void {
    if (this.local) return; // Story 17.3: played when it was sent
    if (input.seq <= this.lastSeq) this.reset(); // counts from the start again: a new seat
    this.lastSeq = input.seq;
    if (this.count === QUEUE) {
      this.head = (this.head + 1) % QUEUE;
      this.count--;
    }
    // how long before it is needed did it come?
    const early = this.playing ? this.count * TICK_DT_S + (TICK_DT_S - this.accS) : this.tv.playOutS;
    this.marginS += (Math.min(early, this.tv.playOutMaxS) - this.marginS) / this.tv.playOutMarginInputs;
    Object.assign(this.queue[(this.head + this.count++) % QUEUE] as MutableInput, input);
  }

  /** A patch: the server's truth about this survivor after `s.ackSeq`. */
  patch(s: PlayerStateView): void {
    if (s.ackSeq < this.lastAck) this.reset();
    this.lastAck = s.ackSeq;
    if (this.pendingCount === PENDING) this.applyPatch(); // never waits longer than this
    const to = this.pending[(this.pendingHead + this.pendingCount++) % PENDING] as Snapshot;
    to.status = s.status;
    to.active = s.active;
    to.swapTicks = s.swapTicks;
    to.ackSeq = s.ackSeq;
    to.weapon0 = s.weapon0;
    to.weapon1 = s.weapon1;
    to.ammo0 = s.ammo0;
    to.ammo1 = s.ammo1;
    to.reloadTicks0 = s.reloadTicks0;
    to.reloadTicks1 = s.reloadTicks1;
    to.trainReload = s.trainReload ?? 0;
    to.x = s.x;
    to.y = s.y;
    to.slowTicks = s.slowTicks;
    to.slowPct = s.slowPct;
    to.knockTicks = s.knockTicks;
    to.knockDx = s.knockDx;
    to.knockDy = s.knockDy;
    to.knockStepMm = s.knockStepMm;
    to.gear = s.gear;
    to.grab = s.grab;
    // its shots came before it (one socket): they belong to the inputs up to this one
    for (let k = this.shotCount - 1; k >= 0; k--) {
      const i = (this.shotHead + k) % SHOTS;
      if ((this.shotSeqs[i] as number) >= 0) break;
      this.shotSeqs[i] = s.ackSeq;
    }
    this.applyDue();
  }

  /** The server's own `weapon.fired` of this survivor: drawn only if it turns out that no step here fired it. */
  serverShot(tick: number, e: SimEvent): void {
    if (this.shotCount === SHOTS) this.dropShot();
    const i = (this.shotHead + this.shotCount++) % SHOTS;
    this.shots[i] = e;
    this.shotTicks[i] = tick;
    this.shotSeqs[i] = -1;
  }

  /** One frame: `play` runs for each input whose time has come, before the next. `quiet`: a late one, it shows no attack. */
  frame(dtS: number, play: PlayStep): void {
    this.predictor.frame(dtS);
    this.idleS += dtS;
    if (this.local) return; // Story 17.3: `playLocal` plays, the seat's step clock gives `alpha`
    while (this.gate && this.count > 0 && (this.queue[this.head] as MutableInput).seq <= this.gate.ackSeq) this.skip(); // the patch has it already
    if (!this.playing) {
      if (this.count === 0) return;
      this.waitS += dtS;
      if (this.waitS < this.tv.playOutS && this.count < 2) return;
      this.playing = true;
      this.accS = TICK_DT_S; // the first one plays now
    } else {
      const off = (this.marginS - this.tv.playOutS) / this.tv.playOutMarginFullS;
      this.accS += dtS * (1 + this.tv.playOutRate * Math.min(1, Math.max(-1, off)));
    }
    const surplus = Math.ceil(this.count - this.tv.playOutMaxS / TICK_DT_S);
    if (surplus > 0) {
      const x = this.predictor.renderX(this.alpha);
      const y = this.predictor.renderY(this.alpha);
      for (let i = 0; i < surplus && this.count > 0; i++) {
        if ((this.queue[this.head] as MutableInput).seq <= this.lastAck) this.skip();
        else this.playNext(play, true);
      }
      this.applyDue();
      this.predictor.glideFrom(x, y);
      this.marginS = this.tv.playOutS;
    }
    while (this.accS >= TICK_DT_S) {
      if (this.count === 0) {
        this.accS = TICK_DT_S; // stands where the last step ends
        this.playing = false;
        this.waitS = 0;
        this.starved++;
        break;
      }
      this.playNext(play, false);
      this.accS -= TICK_DT_S;
    }
    this.alpha = this.accS / TICK_DT_S;
  }

  /** The next input counts as played: the server's answer to it is here. */
  private skip(): void {
    this.playedSeq = (this.queue[this.head] as MutableInput).seq;
    this.head = (this.head + 1) % QUEUE;
    this.count--;
  }

  private playNext(play: PlayStep, quiet: boolean): void {
    const input = this.queue[this.head] as MutableInput;
    this.skip();
    if (this.ready) {
      const fired = this.fireClock.shotsFired;
      this.idleS = 0;
      this.stepped = true;
      play(this, input, quiet);
      if (!quiet && this.fireClock.shotsFired > fired) {
        if (this.ownCount === SHOTS) this.dropOwn();
        this.ownSeqs[(this.ownHead + this.ownCount++) % SHOTS] = input.seq;
        this.pairSteps = this.pairStepsOf(this.fireClock.attack.weapon);
      }
    }
    this.applyDue();
  }

  /** Every waiting patch whose input has been played (or will never come). */
  private applyDue(): void {
    while (this.pendingCount > 0) {
      const ack = (this.pending[this.pendingHead] as Snapshot).ackSeq;
      if (ack > this.playedSeq && this.count > 0 && (this.queue[this.head] as MutableInput).seq <= ack) break;
      this.applyPatch();
    }
    this.pairShots();
  }

  private applyPatch(): void {
    const s = this.pending[this.pendingHead] as Snapshot;
    this.pendingHead = (this.pendingHead + 1) % PENDING;
    this.pendingCount--;
    Object.assign(this.gateBuf, s);
    this.gate = this.gateBuf;
    this.predictor.reconcile(s.ackSeq, s.x, s.y, s.status, s.slowTicks, s.slowPct, s.knockTicks, s.knockDx, s.knockDy, s.knockStepMm, s.gear, s.grab);
    this.fireClock.ack(s.ackSeq);
  }

  /** Pairs the server's shots with the ones fired here, oldest first; draws the server's that stay alone, forgets ours that do. */
  private pairShots(): void {
    const acked = this.gate ? this.gate.ackSeq : -1;
    // both sides are known up to here: patched, and played (what is still in the queue may fire yet)
    const known = this.count > 0 ? Math.min(acked, (this.queue[this.head] as MutableInput).seq - 1) : acked;
    for (;;) {
      const i = this.shotHead;
      const theirs = this.shotCount > 0 && (this.shotSeqs[i] as number) >= 0 ? (this.shotSeqs[i] as number) : Infinity;
      const ours = this.ownCount > 0 ? (this.ownSeqs[this.ownHead] as number) : Infinity;
      const e = this.shots[i];
      const reach = theirs < Infinity && e && e.type === "weapon.fired" ? this.pairStepsOf(e.weapon) : this.pairSteps;
      if (theirs < Infinity && ours < Infinity && Math.abs(theirs - ours) <= reach) {
        this.dropShot();
        this.dropOwn();
      } else if (theirs < ours) {
        if (known - theirs <= reach) return;
        const tick = this.shotTicks[i] as number;
        this.dropShot();
        if (e) this.onMissedShot(tick, e);
      } else {
        if (ours === Infinity || known - ours <= reach) return;
        this.dropOwn();
      }
    }
  }

  private pairStepsOf(weapon: string): number {
    const w = this.balance.weapons[weapon];
    return PAIR_SLACK + (w ? Math.ceil(0.5 / (w.rateHz * TICK_DT_S)) : 0);
  }

  private dropShot(): void {
    this.shots[this.shotHead] = null;
    this.shotHead = (this.shotHead + 1) % SHOTS;
    this.shotCount--;
  }

  private dropOwn(): void {
    this.ownHead = (this.ownHead + 1) % SHOTS;
    this.ownCount--;
  }
}
