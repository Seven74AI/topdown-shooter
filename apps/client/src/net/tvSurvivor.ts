/**
 * Story 16.4 / 17.3: one survivor as the TV moves it. Every survivor at a TV is a seat of the TV page itself (a
 * controller or the keyboard, Story 17.6: phones are gone), so the page sends that seat's inputs and plays each the moment
 * it is sent (`playLocal`), through the same `Predictor` and `LocalFireClock` a phone uses for its own survivor, and
 * corrects to the server's patches. Phaser-free and SDK-free.
 *
 * - **Patches** say where the survivor stands after input `ackSeq`.
 * - **Shots** are drawn once: a shot fired here and one of the server's are the same when their inputs lie within about half a
 *   cooldown (after a freeze or a stall the two fire clocks can be some steps apart). A server's shot without one here is drawn
 *   when that time is over.
 * - **A new seat** (someone took the seat: its inputs count from 1 again): everything starts over.
 */
import { TICK_DT_S, type Balance, type DistrictMap, type PlayerInput, type PlayerStateView, type SimEvent } from "@topdown/shared";
import { LocalFireClock, type FireGateView } from "./localFire";
import { Predictor } from "./prediction";

type Copied = "x" | "y" | "slowTicks" | "slowPct" | "knockTicks" | "knockDx" | "knockDy" | "knockStepMm" | "gear" | "grab" | "trainReload";
type Snapshot = { -readonly [K in keyof FireGateView]: FireGateView[K] } & { -readonly [K in Copied]: PlayerStateView[K] };
export type TvPlayOut = Pick<Balance["controls"]["tv"], "flameOutS">;

/** Plays one input. */
export type PlayStep = (s: TvSurvivor, input: PlayerInput) => void;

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
  /** Story 17.3: a controller or the keyboard at the TV drives this seat now (`playLocal`). */
  local = false;

  private readonly pending: Snapshot[] = Array.from({ length: PENDING }, snapshot);
  private pendingHead = 0;
  private pendingCount = 0;
  private readonly gateBuf = snapshot();
  private lastSeq = 0;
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
  }

  /** The TV can draw this survivor from its own steps. */
  get ready(): boolean {
    return this.predictor.ready;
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
    this.lastSeq = 0;
    this.lastAck = -1;
    this.shots.fill(null);
    this.shotCount = this.ownCount = 0;
  }

  /** The World stands still, or goes on again: the server throws away what was on its way, and so does the TV. */
  dropInputs(): void {
    this.predictor.dropOpen();
  }

  /** Story 17.3: a controller or the keyboard takes this seat, or lets it go. */
  setLocal(on: boolean): void {
    if (this.local === on) return;
    this.local = on;
    this.reset();
  }

  /**
   * Story 17.3: one input this computer just sent for this seat, played now. `alpha` is set by the caller every frame
   * from the seat's own step clock (`InputStepper.accumulatorS`).
   */
  playLocal(input: PlayerInput, play: PlayStep): void {
    if (!this.local) return;
    if (input.seq <= this.lastSeq) this.reset(); // counts from the start again: the seat was taken back
    this.lastSeq = input.seq;
    if (this.ready) {
      const fired = this.fireClock.shotsFired;
      this.idleS = 0;
      this.stepped = true;
      play(this, input);
      if (this.fireClock.shotsFired > fired) {
        if (this.ownCount === SHOTS) this.dropOwn();
        this.ownSeqs[(this.ownHead + this.ownCount++) % SHOTS] = input.seq;
        this.pairSteps = this.pairStepsOf(this.fireClock.attack.weapon);
      }
    }
    this.applyDue();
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

  /** One frame. The seat's step clock gives `alpha`, `playLocal` plays. */
  frame(dtS: number): void {
    this.predictor.frame(dtS);
    this.idleS += dtS;
  }

  /** Every waiting patch: an input is played the moment it is sent, so no patch is ahead of what was played. */
  private applyDue(): void {
    while (this.pendingCount > 0) this.applyPatch();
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
    // both sides are known up to here: patched, and played
    const known = acked;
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
