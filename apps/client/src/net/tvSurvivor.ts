/**
 * Story 16.4 (AC 8, 9): one phone's survivor as the TV moves it. The server hands every phone's inputs on the moment they
 * arrive; the TV plays them, one per 50 ms step, through the same `Predictor` and `LocalFireClock` the phone itself uses,
 * and corrects to the server's patches. Phaser-free and SDK-free.
 *
 * - **Play-out:** an input waits `playOutS` before it moves the survivor, so the next one is there in time even when it
 *   is that late. The wait is held by playing at most `playOutRate` faster or slower. Nothing left to play: the survivor stands
 *   at the end of the last step and the wait starts again. More than `playOutMaxS` waiting (a stalled line): the surplus plays
 *   at once and the drawn survivor glides there.
 * - **Patches** say where the survivor stands after input `ackSeq`. One that is ahead of what has been played waits for it.
 * - **A new seat** (the phone came back, or someone took the seat: its inputs count from 1 again): everything starts over.
 */
import { NEUTRAL_INPUT, TICK_DT_S, type Balance, type DistrictMap, type PlayerInput, type PlayerStateView, type SimEvent } from "@topdown/shared";
import { LocalFireClock, type FireGateView } from "./localFire";
import { Predictor } from "./prediction";

type MutableInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };
type Copied = "x" | "y" | "slowTicks" | "slowPct" | "knockTicks" | "knockDx" | "knockDy" | "knockStepMm" | "gear" | "grab" | "trainReload";
type Snapshot = { -readonly [K in keyof FireGateView]: FireGateView[K] } & { -readonly [K in Copied]: PlayerStateView[K] } & {
  /** The server's shots that had come when this patch did. */
  shots: number;
};
export type TvPlayOut = Pick<Balance["controls"]["tv"], "playOutS" | "playOutRate" | "playOutMaxS">;

/** Inputs waiting: over 3 s, more than any stall keeps. */
const QUEUE = 64;
/** Patches waiting for their input to be played. */
const PENDING = 8;
const SHOTS = 32;
/** The wait is averaged over about this many inputs, … */
const MARGIN_INPUTS = 16;
/** … and this much too long or short (s) asks for the full `playOutRate`. */
const MARGIN_FULL_S = 0.03;

const snapshot = (): Snapshot => ({
  status: "alive", active: 0, swapTicks: 0, ackSeq: 0, weapon0: "", weapon1: "", ammo0: 0, ammo1: 0, reloadTicks0: 0, reloadTicks1: 0, trainReload: 0,
  x: 0, y: 0, slowTicks: 0, slowPct: 0, knockTicks: 0, knockDx: 0, knockDy: 0, knockStepMm: 0, gear: 0, grab: "", shots: 0,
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
  // the server's shots against the ones played here
  private readonly shots: (SimEvent | null)[] = new Array<SimEvent | null>(SHOTS).fill(null);
  private readonly shotTicks = new Float64Array(SHOTS);
  private serverShots = 0;
  /** Of `shotsAcked` + these, all server shots up to a patch are accounted for (may be negative: shots the server refused). */
  private shotDebt = 0;
  private settledShots = 0;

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
  }

  /** The TV can draw this survivor from its own steps. */
  get ready(): boolean {
    return this.predictor.ready;
  }

  /** Inputs waiting to be played. */
  get queued(): number {
    return this.count;
  }

  /** The seat is empty or starts over. */
  reset(): void {
    if (!this.ready && this.lastSeq === 0 && this.lastAck < 0) return;
    this.predictor.restart();
    this.fireClock = new LocalFireClock(this.balance);
    this.gate = null;
    this.dropInputs();
    this.pendingCount = 0;
    this.lastSeq = this.playedSeq = 0;
    this.lastAck = -1;
    this.shots.fill(null);
    this.serverShots = this.settledShots = this.shotDebt = 0;
  }

  /** The World stands still, or goes on again: the server throws away what was on its way, and so does the TV. */
  dropInputs(): void {
    this.count = 0;
    this.playing = false;
    this.waitS = 0;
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

  /** One input the server handed on. */
  push(input: PlayerInput): void {
    if (input.seq <= this.lastSeq) this.reset(); // counts from the start again: a new seat
    this.lastSeq = input.seq;
    if (this.count === QUEUE) {
      this.head = (this.head + 1) % QUEUE;
      this.count--;
    }
    // how long before it is needed did it come?
    const early = this.playing ? this.count * TICK_DT_S + (TICK_DT_S - this.accS) : this.tv.playOutS;
    this.marginS += (Math.min(early, this.tv.playOutMaxS) - this.marginS) / MARGIN_INPUTS;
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
    to.shots = this.serverShots;
    this.applyDue();
  }

  /** The server's own `weapon.fired` of this survivor: drawn only if it turns out that no step here fired it. */
  serverShot(tick: number, e: SimEvent): void {
    const i = this.serverShots++ % SHOTS;
    this.shots[i] = e;
    this.shotTicks[i] = tick;
  }

  /** One frame: `play` runs for each input whose time has come, before the next. */
  frame(dtS: number, play: (s: TvSurvivor, input: PlayerInput) => void): void {
    this.predictor.frame(dtS);
    if (!this.playing) {
      if (this.count === 0) return;
      this.waitS += dtS;
      if (this.waitS < this.tv.playOutS && this.count < 2) return;
      this.playing = true;
      this.accS = TICK_DT_S; // the first one plays now
    } else {
      const off = (this.marginS - this.tv.playOutS) / MARGIN_FULL_S;
      this.accS += dtS * (1 + this.tv.playOutRate * Math.min(1, Math.max(-1, off)));
    }
    const surplus = Math.ceil(this.count - this.tv.playOutMaxS / TICK_DT_S);
    if (surplus > 0) {
      const x = this.predictor.renderX(this.alpha);
      const y = this.predictor.renderY(this.alpha);
      for (let i = 0; i < surplus; i++) this.playNext(play);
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
      this.playNext(play);
      this.accS -= TICK_DT_S;
    }
    this.alpha = this.accS / TICK_DT_S;
  }

  private playNext(play: (s: TvSurvivor, input: PlayerInput) => void): void {
    const input = this.queue[this.head] as MutableInput;
    this.head = (this.head + 1) % QUEUE;
    this.count--;
    this.playedSeq = input.seq;
    if (this.ready) play(this, input);
    this.applyDue();
  }

  /** Every waiting patch whose input has been played (or will never come). */
  private applyDue(): void {
    while (this.pendingCount > 0) {
      const ack = (this.pending[this.pendingHead] as Snapshot).ackSeq;
      if (ack > this.playedSeq && this.count > 0 && (this.queue[this.head] as MutableInput).seq <= ack) return;
      this.applyPatch();
    }
  }

  private applyPatch(): void {
    const s = this.pending[this.pendingHead] as Snapshot;
    this.pendingHead = (this.pendingHead + 1) % PENDING;
    this.pendingCount--;
    Object.assign(this.gateBuf, s);
    this.gate = this.gateBuf;
    this.predictor.reconcile(s.ackSeq, s.x, s.y, s.status, s.slowTicks, s.slowPct, s.knockTicks, s.knockDx, s.knockDy, s.knockStepMm, s.gear, s.grab);
    this.fireClock.ack(s.ackSeq);
    // Every server shot up to this ack had come before the patch (one socket): what is over was not played here.
    let over = s.shots - (this.fireClock.shotsAcked + this.shotDebt);
    this.shotDebt += over;
    for (; over > 0; over--) {
      const n = s.shots - over;
      const e = this.shots[n % SHOTS];
      if (n >= this.settledShots && this.serverShots - n <= SHOTS && e) this.onMissedShot(this.shotTicks[n % SHOTS] as number, e);
    }
    this.settledShots = s.shots;
  }
}
