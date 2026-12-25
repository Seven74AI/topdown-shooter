import { C2S, NET_EVENT_KIND, PING_KINDS, TICK_RATE_HZ, type EvacChoice, type PlayerInput, type PlayerStateView, type RunStateView, type SimEventsFlushed } from "@topdown/shared";
import type { NetSession } from "../net/session";
import { InputStepper } from "../sim/InputStepper";
import { waitingView } from "../ui/waitingView";

export interface ControllerHostOptions {
  session: NetSession;
  /** Client clock in ms (tests inject one). */
  now?: () => number;
  /** Story 8.1 (F7): nothing is sent while the link is down (`linkStore`; tests: always up). */
  linkUp?: () => boolean;
  /** The Behemoth turned on me (Story 6.5, D10: the phone buzzes). */
  onBossTarget?: () => void;
}

/** No buzz for an event that reaches me later than this (a woken phone's backlog). */
const STALE_EVENT_TICKS = TICK_RATE_HZ;

/**
 * Story 16.3: one run seen from a phone that is a controller: it sends inputs (the phone game's own steps, `InputStepper`)
 * and requests, and reads my survivor from the room's state. No World, no prediction, no horde: the TV draws the fight.
 * Its inputs carry no view tick: the server aims a controller's shots at what the TV shows (Story 16.2).
 */
export class ControllerHost {
  readonly session: NetSession;
  private readonly inputs: InputStepper;
  private readonly linkUp: () => boolean;
  private readonly offs: (() => void)[] = [];
  private disposed = false;
  /** Patches seen (the view is built again when it moves on). */
  patches = 0;

  constructor(opts: ControllerHostOptions) {
    const room = opts.session.room;
    this.session = opts.session;
    this.linkUp = opts.linkUp ?? (() => true);
    this.inputs = new InputStepper(room, opts.now ?? (() => performance.now()));
    let tick = -1;
    const onState = (): void => {
      this.patches++;
      const t = this.state?.tick ?? -1;
      if (t === tick) return; // a frozen room's patch says nothing new about my inputs
      tick = t;
      this.inputs.pacing.onPatch(this.me?.inputQueued ?? 0);
    };
    room.onStateChange(onState);
    this.offs.push(() => room.onStateChange.remove(onState));
    const onBossTarget = opts.onBossTarget;
    // Always listened to: with nobody listening the inbox keeps the batches for a scene that never comes.
    this.offs.push(
      opts.session.onEvents((m: SimEventsFlushed) => {
        for (const e of m.events) if (e[0] === NET_EVENT_KIND.BOSS_TARGET_CHANGED && e[1] === this.session.slot && (this.state?.tick ?? 0) - m.tick <= STALE_EVENT_TICKS) onBossTarget?.();
      }),
    );
  }

  /** The room's state; undefined before the first one. */
  get state(): RunStateView | undefined {
    return this.session.room.state?.players ? this.session.room.state : undefined;
  }

  get me(): PlayerStateView | undefined {
    return this.state?.players.get(this.session.playerId);
  }

  get waiting(): boolean {
    return waitingView(this.me, this.state?.phase).waiting;
  }

  /** Inputs sent so far (= the last seq). */
  get sentSeq(): number {
    return this.inputs.seq;
  }

  setLocalInput(input: PlayerInput): void {
    this.inputs.setInput(input);
  }

  clearEdges(): void {
    this.inputs.clearEdges();
  }

  /** Every frame: one input per 50 ms while my survivor is in the run (the same gate as `NetSimHost.stepInputs`). */
  update(frameDtS: number): void {
    if (this.disposed || !(frameDtS > 0)) return;
    const phase = this.state?.phase;
    const playing = phase === "build" || phase === "wave" || phase === "vote"; // Story 12.2: nothing is sent during the extraction
    if (!playing || !this.linkUp() || this.waiting) this.inputs.hold();
    else this.inputs.run(frameDtS, -1, this.state?.tick ?? 0);
  }

  setBuildReady(ready: boolean): void {
    if (!this.disposed) this.session.room.send(C2S.BUILD_SET_READY, { ready });
  }

  castVote(choice: EvacChoice): void {
    if (!this.disposed) this.session.room.send(C2S.EVAC_VOTE, { choice });
  }

  /** Story 8.7: `ping.send`; the server pings where my survivor stands. */
  sendPing(kind: number): void {
    const k = PING_KINDS[kind];
    if (!this.disposed && k !== undefined && this.linkUp()) this.session.room.send(C2S.PING_SEND, { kind: k });
  }

  /** Stops listening and leaves the run (nothing to leave once the session was released). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.offs) off();
    this.session.leave();
  }
}
