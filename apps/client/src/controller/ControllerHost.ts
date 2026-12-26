import { C2S, NET_EVENT_KIND, TICK_DT_S, TICK_RATE_HZ, decodeNetEvent, loadBalance, type Balance, type BuildingHand, type DistrictMap, type PlayerInput, type PlayerStateView, type RunStateView, type SimEvent, type SimEventsFlushed } from "@topdown/shared";
import { runMap } from "../net/runMap";
import type { NetSession } from "../net/session";
import { InputStepper } from "../sim/InputStepper";
import { RunRequests } from "../sim/RunRequests";
import { waitingView } from "../ui/waitingView";
import { ControllerWorld } from "./ControllerWorld";

export interface ControllerHostOptions {
  session: NetSession;
  /** Client clock in ms (tests inject one). */
  now?: () => number;
  /** Story 8.1 (F7): nothing is sent while the link is down (`linkStore`; tests: always up). */
  linkUp?: () => boolean;
  /** The Behemoth turned on me (Story 6.5, D10: the phone buzzes). */
  onBossTarget?: () => void;
  /** Story 16.7: the numbers and the map placements are checked against (default: the bundled balance, the run's own map). */
  balance?: Balance;
  map?: DistrictMap;
}

/** No buzz for an event that reaches me later than this (a woken phone's backlog). */
const STALE_EVENT_TICKS = TICK_RATE_HZ;
/** Story 16.7: the events that say what I paid for a building (`BuildSpend`). */
const BUILD_EVENTS: ReadonlySet<number> = new Set([NET_EVENT_KIND.BUILD_STARTED, NET_EVENT_KIND.BUILDING_PLACED, NET_EVENT_KIND.BUILDING_UPGRADED, NET_EVENT_KIND.BUILDING_SOLD, NET_EVENT_KIND.BUILDING_DESTROYED]);

/**
 * Story 16.3: one run seen from a phone that is a controller: it sends inputs (the phone game's own steps, `InputStepper`)
 * and requests, and reads my survivor from the room's state. No horde and no picture: the TV draws the fight. Story 16.7:
 * it knows where my survivor and the buildings stand (`ControllerWorld`), to carry and check a building.
 * Its inputs carry no view tick: the server aims a controller's shots at what the TV shows (Story 16.2).
 */
export class ControllerHost extends RunRequests {
  readonly mirror: ControllerWorld;
  private readonly inputs: InputStepper;
  /** Patches seen (the view is built again when it moves on). */
  patches = 0;
  /** Story 16.7: `BUILD_EVENTS` as they come. */
  onBuildEvent: ((e: SimEvent) => void) | null = null;

  constructor(opts: ControllerHostOptions) {
    super(opts.session, opts.linkUp);
    const room = opts.session.room;
    const balance = opts.balance ?? loadBalance();
    this.mirror = new ControllerWorld(balance, opts.map ?? runMap(room.state), opts.session.playerId);
    this.inputs = new InputStepper(room, opts.now ?? (() => performance.now()), (sent) => this.mirror.sent(sent, this.me));
    let tick = -1;
    const onState = (): void => {
      this.patches++;
      const t = this.state?.tick ?? -1;
      if (t === tick) return; // a frozen room's patch says nothing new about my inputs
      tick = t;
      this.inputs.pacing.onPatch(this.me?.inputQueued ?? 0);
      if (this.state) this.mirror.patch(this.state);
    };
    room.onStateChange(onState);
    this.offs.push(() => room.onStateChange.remove(onState));
    if (this.state) this.mirror.patch(this.state);
    const onBossTarget = opts.onBossTarget;
    const ctx = { balance, tick: 0 };
    // Always listened to: with nobody listening the inbox keeps the batches for a scene that never comes.
    this.offs.push(
      opts.session.onEvents((m: SimEventsFlushed) => {
        for (const t of m.events) {
          if (t[0] === NET_EVENT_KIND.BOSS_TARGET_CHANGED && t[1] === this.session.slot && (this.state?.tick ?? 0) - m.tick <= STALE_EVENT_TICKS) onBossTarget?.();
          if (!BUILD_EVENTS.has(t[0] as number)) continue;
          ctx.tick = m.tick;
          const e = decodeNetEvent(t, ctx);
          if (e) this.onBuildEvent?.(e);
        }
      }),
    );
  }

  get world(): ControllerWorld["world"] {
    return this.mirror.world;
  }

  get localPlayerId(): string {
    return this.session.playerId;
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
    this.mirror.frame(frameDtS, this.state, this.inputs.accumulatorS / TICK_DT_S);
  }

  /** Story 16.7: `building.hand` (paced by `HandSender`): what I hold, for the TV. */
  sendHand(m: Readonly<BuildingHand>): void {
    if (!this.disposed && this.linkUp()) this.session.room.send(C2S.BUILDING_HAND, { type: m.type, gx: m.gx, gy: m.gy, rot: m.rot, look: m.look, id: m.id });
  }

  /** Story 16.7: how old the TV's picture of my hand is (ms): my line up and the TV's down, half a round trip each; the TV's at most `tv.handTvLagMaxMs`. */
  get handLagMs(): number {
    return this.session.rttMs / 2 + Math.min((this.session.inbox.tvRttMs || this.session.rttMs) / 2, this.world.balance.controls.tv.handTvLagMaxMs);
  }

  nameOf(playerId: string): string {
    return this.state?.players.get(playerId)?.name ?? "";
  }

  /** Stops listening and leaves the run (nothing to leave once the session was released). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.offs) off();
    this.session.leave();
  }
}
