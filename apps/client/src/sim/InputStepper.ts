import { BYTES, INPUT_BYTES, NEUTRAL_INPUT, TICK_DT_S, decodeInput, encodeInput, type PlayerInput } from "@topdown/shared";
import type { NetRoomLike } from "../net/session";
import { StepPacing } from "../net/stepPacing";
import { MAX_CATCHUP_STEPS } from "./LocalSimHost";

export type MutableInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };

export const copyInput = (to: MutableInput, from: PlayerInput): void => {
  to.seq = from.seq;
  to.moveX = from.moveX;
  to.moveY = from.moveY;
  to.aimX = from.aimX;
  to.aimY = from.aimY;
  to.fire = from.fire;
  to.swap = from.swap;
  to.consumable = from.consumable;
  to.isMouse = from.isMouse;
  to.viewTick = from.viewTick;
};

/**
 * A device's inputs on the wire (Story 2.4; its own module since Story 16.3): one binary input (`BYTES.INPUT`) per
 * 50 ms step with seq + 1; swap and the consumable are latched until exactly one step takes them. Used by the phone
 * game's host (`NetSimHost`, which predicts each step in `onStep`) and by the TV mode controller (`ControllerHost`,
 * which has no World): the same rules, one implementation.
 */
export class InputStepper {
  /** Story 8.9: my step rate from the server's queue depth. */
  readonly pacing = new StepPacing();
  /** Time towards the next step (s). */
  accumulatorS = 0;
  /** Inputs sent so far (= the last seq). */
  seq = 0;
  private input: PlayerInput = NEUTRAL_INPUT;
  private latchedSwap = false;
  private latchedConsumable = false;
  /** Re-review M: the tap frame's throw-encoded aim, sent (fire off) on the step that takes the flag (LocalSimHost). */
  private latchedThrowAimX = 0;
  private latchedThrowAimY = 0;
  /** Re-review L: the tap frame's own fire (off for a throwable, kept for a medkit). */
  private latchedTapFire = false;
  private readonly sendBuf: MutableInput = { ...NEUTRAL_INPUT };
  /** Story 8.11: `sendBuf` on the wire (`encodeInput`), reused every step. */
  private readonly sendBytes = new Uint8Array(INPUT_BYTES);

  constructor(
    private readonly room: Pick<NetRoomLike, "sendBytes">,
    private readonly now: () => number,
    /** Called after each send with the input as the server decodes it (reused: copy what you keep). */
    private readonly onStep: ((sent: PlayerInput) => void) | null = null,
  ) {}

  setInput(input: PlayerInput): void {
    this.input = input;
    if (input.swap) this.latchedSwap = true;
    if (input.consumable) {
      this.latchedConsumable = true;
      this.latchedThrowAimX = input.aimX;
      this.latchedThrowAimY = input.aimY;
      this.latchedTapFire = input.fire;
    }
  }

  clearEdges(): void {
    this.latchedSwap = false;
    this.latchedConsumable = false;
  }

  /** Story 8.1 (F7): offline steps are never sent or predicted (and never sent late as a burst). */
  hold(): void {
    this.accumulatorS = 0;
    this.clearEdges();
  }

  /**
   * One input per 50 ms step, like LocalSimHost; at most 5 per frame, the rest dropped. `viewTick`: the tick the horde
   * is drawn at (`viewTickOf`; −1 = no picture here); `ackTick`: the newest server tick received. Returns the steps sent.
   */
  run(frameDtS: number, viewTick: number, ackTick: number): number {
    // Story 8.9 (D5): 0.9× while the server holds a backlog of my inputs; never faster than 1×.
    this.accumulatorS += frameDtS * this.pacing.frame();
    let steps = 0;
    while (this.accumulatorS >= TICK_DT_S && steps < MAX_CATCHUP_STEPS) {
      const buf = this.sendBuf;
      copyInput(buf, this.input);
      buf.seq = ++this.seq;
      buf.swap = this.latchedSwap;
      buf.consumable = this.latchedConsumable;
      if (buf.consumable) {
        // Re-review M: the tap frame's aim and fire (off for a throw); before the send, the predictor and the fire clock.
        buf.aimX = this.latchedThrowAimX;
        buf.aimY = this.latchedThrowAimY;
        buf.fire = this.latchedTapFire;
      }
      buf.viewTick = viewTick;
      this.clearEdges(); // consumed by exactly one step
      // Story 8.11 (AC 3): the binary input (18 bytes since 8.13); `buf` is rounded to what the server decodes (1/127 stick steps)
      // BEFORE the predictor and the fire clock see it, so the predicted and the server's moves use the same values.
      // Story 8.13: + the newest server tick received (a patch or a horde frame): the server times its line to me with it.
      // Re-review M1b-R1: + my clock as it is sent (the server times the upload with it).
      encodeInput(buf, this.sendBytes, ackTick, this.now());
      decodeInput(this.sendBytes, buf);
      this.room.sendBytes(BYTES.INPUT, this.sendBytes); // copied synchronously: the bytes can be reused
      this.onStep?.(buf);
      this.accumulatorS -= TICK_DT_S;
      steps++;
    }
    if (this.accumulatorS >= TICK_DT_S) this.accumulatorS %= TICK_DT_S; // hidden tab: never burst
    return steps;
  }
}
