import { mirrorLootBag, mirrorSpecialEvent } from "../net/mirrorEvent";
import { waitingView } from "../ui/waitingView";
import { FlameCues } from "../render/flameCues";
import {
  C2S,
  NET_EVENT_KIND,
  BYTES,
  INPUT_BYTES,
  SCREEN_REPORT_BYTES,
  encodeScreenReport,
  spectateTarget,
  NEUTRAL_INPUT,
  clampGrabAim,
  grabAim,
  grabStatsOf,
  isGrabbed,
  readGrab,
  decodeForwardedInput,
  decodeInput,
  encodeInput,
  MUZZLE_OFFSET_M,
  createLobTarget,
  lobFlightTicks,
  lobTarget,
  NET_NONE,
  PING_KINDS,
  type PingKind,
  NO_SYSTEMS,
  TICK_DT_S,
  acidSpitOf,
  consumableAt,
  addPlayer,
  assistAim,
  buildingById,
  buildingCentreX,
  buildingCentreY,
  turretStats,
  type Building,
  weaponIds,
  createSlot,
  createWorld,
  DOWNTOWN_MAP,
  decodeNetEvent,
  findReviver,
  headingToRad,
  playerSlotOf,
  removePlayer,
  rotateBySeqSpread,
  ticksFor,
  type Balance,
  type DistrictMap,
  type PlaceError,
  type PlaceRequest,
  type RepairError,
  type UpgradeError,
  type SellError,
  type MoveRequest,
  type PlayerInput,
  type PlayerState,
  type PlayerStateView,
  type RunStateView,
  type ShopOfferView,
  type SimEvent,
  type SimEventsFlushed,
  type WeaponSlot,
  type World,
  type EvacChoice,
  evacPadPoint,
  type AdminCheat,
} from "@topdown/shared";
import { viewTickOf } from "../net/viewTick";
import { MOVE_REFUSALS_MAX, type PlayerInfo, type ShopAnswer, type SimHost } from "./SimHost";
import { MAX_CATCHUP_STEPS, type SimStepStats } from "./LocalSimHost";
import type { MoveRefusal, NetSession } from "../net/session";
import type { TeammateGhosts } from "../net/teammateGhosts";
import type { PingModel } from "../render/pingModel";
import { ServerClock } from "../net/serverClock";
import { SnapshotRing, type SampledPose } from "../net/snapshots";
import { EventQueue } from "../net/eventQueue";
import { HordeBuffer, HordeSample } from "../net/hordeBuffer";
import { HordeDecoder } from "../net/hordeDecoder";
import { mirrorZombies } from "../net/mirrorZombies";
import { mirrorBuildings } from "../net/mirrorBuildings";
import { PowerMirror } from "../net/mirrorPower";
import { mirrorDecay } from "../net/mirrorDecay";
import { bossDrawAt, bossRenderPos, createBossTrack, mirrorBoss, trackBoss, type BossTrack } from "../net/mirrorBoss";
import { mirrorObjective } from "../net/mirrorObjective";
import { Predictor } from "../net/prediction";
import { AdaptiveDelay } from "../net/adaptiveDelay";
import { endingOf } from "../net/onlineFlow";
import { RENDER_DELAY_MIN_MS, STALE_COSMETIC_TICKS } from "../net/netConfig";
import { StepPacing } from "../net/stepPacing";
import { LocalFireClock } from "../net/localFire";
import { TvSurvivor } from "../net/tvSurvivor";
import { CosmeticProjectiles } from "../net/cosmeticProjectiles";
import { EARLY_HIT_SLACK_MS, REVERSED_HIT_SLACK_MS, ReversedHits } from "../debug/reversedHits";

/** Starting interpolation delay in ticks (100 ms); `AdaptiveDelay` then moves it within 100–250 ms (Story 8.9). */
export const RENDER_DELAY_TICKS = RENDER_DELAY_MIN_MS / (TICK_DT_S * 1000);

/** Netcode numbers for the perf overlay (Stories 2.6, 2.7, 2.10), updated every frame (one object, reused). */
export interface NetStats {
  rttMs: number;
  /** Interpolation delay of others (ms) and the jitter it follows. Story 8.9: the delay's target, the p95 lateness it covers, the playback rate. */
  delayMs: number;
  targetMs: number;
  lateP95Ms: number;
  rate: number;
  /** Story 8.9: times the render tick ran past the newest horde frame (others held still), and my queued inputs on the server. */
  freezes: number;
  queued: number;
  /** `Predictor.stats` of the local survivor. */
  corrections: number;
  snaps: number;
  maxErrorM: number;
  unackedInputs: number;
  /** Story 2.7 reversed-hit counter (`ReversedHits.counts`). */
  apparentHits: number;
  confirmed: number;
  reversed: number;
}

/** Local cosmetic events (own shots and swings) handed out per frame at most; a ring of reused objects. */
const LOCAL_EVENT_RING = 8;
/** Own weapon-state events held for the next drain (arrive between frames). */
const ARRIVAL_EVENTS_MAX = 64;

type FiredEvent = Extract<SimEvent, { type: "weapon.fired" }>;
type SwungEvent = Extract<SimEvent, { type: "melee.swung" }>;
type LaunchedEvent = Extract<SimEvent, { type: "grenade.launched" }>;

/** Whose attacks are played here at once: mine, or on the TV each phone's (Story 16.4). */
interface Shooter {
  readonly id: string;
  readonly predictor: Predictor;
  readonly fireClock: LocalFireClock;
}
/** Story 16.4: the TV plays four survivors' attacks. */
const TV_EVENT_RING = 4 * LOCAL_EVENT_RING;
const TV_SLOTS = 4;

type MutableInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };

const copyInput = (to: MutableInput, from: PlayerInput): void => {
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

export interface NetSimHostOptions {
  balance: Balance;
  session: NetSession;
  /** Client clock in ms (tests inject one). */
  now?: () => number;
  /**
   * Story 2.7: whether the reversed-hit counter runs (dev builds, or the perf overlay on in a
   * release build). Default: always.
   */
  measureHits?: () => boolean;
  /** Story 4.1: the district (default `DOWNTOWN_MAP`, the server's; tests may pass `PLACEHOLDER_MAP`). */
  map?: DistrictMap;
  /**
   * Story 8.1 (AC 4, F7): false while the link is down (dropped, reconnecting, seat kept): no input
   * is sent or predicted then (nothing pressed offline happens late). Default: always up.
   */
  linkUp?: () => boolean;
}

/**
 * The networked host (Story 2.4). The server runs the World; this host keeps a mirror World that
 * is never stepped (all systems no-ops) and writes into it every frame from room state:
 *
 * - players added/removed as the schema's `players` map changes; position and facing from the
 *   interpolated snapshot at the render tick (`prevX = x`, so any `alpha` draws the same point);
 *   HP, status and loadout from the latest state (the HUD works unchanged);
 * - except the local survivor (Story 2.6): drawn from the `Predictor`, which applies each sent
 *   input at once and reconciles on every snapshot's `ackSeq`;
 * - the render tick is `AdaptiveDelay`'s clock (100–250 ms behind the estimate, from lateness; Story 8.9), one value per frame;
 * - waves from the latest state;
 * - projectiles (Story 2.7) are cosmetic only: my own shots spawn at once from the local fire
 *   clock (with the muzzle flash and sound as an immediate local `weapon.fired`), others' from the
 *   server's `weapon.fired` at the render tick. Hits, pushback and deaths come only from server
 *   events: the client never removes a zombie on its own;
 * - zombies (Story 2.5) from the horde stream: frames into a `HordeBuffer`, sampled at the same
 *   render tick as players, written into `world.zombies` by `mirrorZombies`. A `zombie.killed`
 *   hides its net id when the render tick reaches it (the death FX plays in the same frame).
 *
 * Inputs: one binary input (`BYTES.INPUT`, Story 8.11) per 50 ms step with seq + 1, edge flags latched until a step takes
 * them, at most 5 steps per frame (the backlog after a hidden tab is dropped, never burst).
 * Events (`drainEvents`, Story 2.7 routing): 1. my local cosmetic events (shots, swings);
 * 2. my own server weapon-state events (reload, swap) on arrival, so my reload sound isn't late;
 * 3. every other server event once the render tick reaches its tick. My own server
 * `weapon.fired` / `melee.swung` are dropped: the local ones already played.
 *
 * On the TV (Story 16.4) nobody is "me": each phone's survivor is played from its forwarded inputs (`TvSurvivor`) and
 * treated like the local one above; what the server says still decides every hit.
 */
/** Story 5.18: refusals waiting for their next patch (≥ the placements one client has in flight: 6). */
const REFUSAL_RING = 8;

export class NetSimHost implements SimHost {
  readonly world: World;
  readonly localPlayerId: string;
  readonly online = true;
  /** Story 5.4: the cones (my predicted one, the others' from events + the patch fallback). */
  readonly flames = new FlameCues();
  private readonly patchFlame = (s: PlayerStateView, id: string): void => {
    const ammo = s.active === 1 ? s.ammo1 : s.ammo0;
    this.flames.patch(id, ammo, s.status === "alive");
  };
  /** Positions are written already interpolated: alpha never matters. */
  readonly alpha = 0;
  readonly stats: SimStepStats = { lastUpdateSteps: 0, stepMs: new Float64Array(MAX_CATCHUP_STEPS), totalSteps: 0 };
  /** Story 12.2 review L6: scratch for the pad point (no allocation per patch). */
  private readonly padAt = { x: 0, y: 0 };
  /** The local survivor's prediction (Story 2.6); it keeps the sent inputs for replay. */
  readonly predictor: Predictor;
  /** Story 6.5: the boss's last two server positions (`bossRenderPos` draws it at the render tick). */
  readonly bossTrack: BossTrack = createBossTrack();
  readonly netStats: NetStats = {
    rttMs: 0,
    delayMs: 0,
    targetMs: 0,
    lateP95Ms: 0,
    rate: 1,
    freezes: 0,
    queued: 0,
    corrections: 0,
    snaps: 0,
    maxErrorM: 0,
    unackedInputs: 0,
    apparentHits: 0,
    confirmed: 0,
    reversed: 0,
  };
  /** Story 2.7: the local fire clock, the cosmetic projectiles and the reversed-hit counter. */
  readonly fireClock: LocalFireClock;
  readonly cosmetics: CosmeticProjectiles;
  readonly hits = new ReversedHits();
  private readonly measureHits: () => boolean;
  /** Whether the counter ran last frame: turning it on again starts from a clean slate. */
  private measuring = false;
  /** My own server `weapon.fired` seen, and how many of them were drawn as unpredicted. */
  private serverOwnShots = 0;
  private unpredictedShots = 0;
  /**
   * Predicted shots the server never fired (dry shots on skipped seqs, shots refused while downed),
   * counted once their seqs are acked, so they don't blind the safety net for good (re-review LOW-A).
   */
  private forgivenShots = 0;
  private readonly localSlot: number;
  /** Me as a `Shooter`. */
  private readonly own: Shooter;
  /** Story 16.4: the TV's survivors by slot (empty on a phone). */
  readonly tvSurvivors: readonly TvSurvivor[];
  private readonly forwarded: MutableInput = { ...NEUTRAL_INPUT };
  private readonly eventRing: number;
  private readonly aimDir = { x: 1, y: 0 };
  /** Story 6.4 (F4): the aim-assist fog filter's shooter (my predicted position, my gear). */
  private readonly aimShooter = { x: 0, y: 0, gear: 0 };
  private readonly localFired: FiredEvent[] = [];
  private readonly localSwung: SwungEvent[] = [];
  /** Story 5.5: my instant launches (id 0: the server's echo replaces them in the view). */
  private readonly localLaunched: LaunchedEvent[] = [];
  private readonly lobOut = createLobTarget();
  private localNext = 0;
  private readonly immediate: SimEvent[] = [];
  private readonly arrival: SimEvent[] = [];
  private readonly delay = new AdaptiveDelay();

  private readonly session: NetSession;
  private readonly now: () => number;
  private readonly clock = new ServerClock();
  private readonly snapshots = new SnapshotRing();
  private readonly queue = new EventQueue();
  /** Story 5.5: `tick` is set to each flush's tick before decoding (grenade landing ticks). */
  private readonly ctx: { balance: Balance; tick: number };
  private readonly offs: (() => void)[] = [];
  private readonly onState = (state: RunStateView): void => this.receiveState(state);
  /**
   * Horde stream (Story 2.5); `hordeStats` counts frames, decode errors and (Story 8.10) keyframes for
   * the 2.10 overlay. The session decodes the stream from the join (8.10 D4) and hands it full frames.
   */
  private readonly horde = new HordeBuffer();
  readonly hordeStats: HordeDecoder;
  private readonly hordeSample = new HordeSample();

  private accumulatorS = 0;
  /** Story 16.2: time since the TV's last report, and its bytes (reused). */
  private reportS = 0;
  private readonly reportBytes = new Uint8Array(SCREEN_REPORT_BYTES);
  /** Story 8.9: my step rate from the server's queue depth. */
  private readonly pacing = new StepPacing();
  /** Story 8.9: freeze episodes (render tick past the newest horde frame) and whether one is on. */
  private freezes = 0;
  private frozen = false;
  private input: PlayerInput = NEUTRAL_INPUT;
  private latchedSwap = false;
  private latchedConsumable = false;
  /** Re-review M: the tap frame's throw-encoded aim, sent (fire off) on the step that takes the flag (LocalSimHost). */
  private latchedThrowAimX = 0;
  private latchedThrowAimY = 0;
  /** Re-review L: the tap frame's own fire (off for a throwable, kept for a medkit). */
  private latchedTapFire = false;
  private seq = 0;
  private readonly sendBuf: MutableInput = { ...NEUTRAL_INPUT };
  /** Story 15.7: `heldStep`'s copy of it. */
  private readonly heldBuf: MutableInput = { ...NEUTRAL_INPUT };
  /** Story 8.11: `sendBuf` on the wire (`encodeInput`), reused every step. */
  private readonly sendBytes = new Uint8Array(INPUT_BYTES);
  private drained: SimEvent[] = [];
  /** Server tick of each event drained from the queue this frame (review L1; reused). */
  private readonly drainedTicks: number[] = [];
  private renderTickNow = Number.NaN;
  private readonly power = new PowerMirror(); // Story 15.6
  /** Story 6.5: `clock.estimateTick` this frame (the telegraph fill). */
  private serverTickNow = Number.NaN;
  private disposed = false;
  private readonly pose: SampledPose = { x: 0, y: 0, heading: 0, grab: "" };
  /** Story 2.9: reused `playerInfo` answer. */
  private readonly info: { slot: number; name: string; look: string } = { slot: 0, name: "", look: "" };
  private latest: RunStateView | null = null;
  /**
   * Story 3.4: `building.refused` answers, until the scene takes them. Story 5.18 (AC 8): a ring in
   * arrival order, each with the room state's tick when it came; one is handed on only once the
   * mirror World shows a newer patch, so every building the server accepted before it is drawn
   * (the scene matches its pending boxes in that order: refusals carry no request id).
   */
  private readonly refusals: (PlaceError | null)[] = new Array<PlaceError | null>(REFUSAL_RING).fill(null);
  private readonly refusalTicks = new Float64Array(REFUSAL_RING);
  private refusalHead = 0;
  private refusalCount = 0;
  /** Story 5.18 (review L1): refusals the full ring had to drop. */
  placeRefusalsDropped = 0;
  /** Story 3.7: the latest `building.repair_refused`, until the scene takes it. */
  private repairRefusal: RepairError | null = null;
  /** Story 5.9: the last upgrade refusal, until the scene takes it. */
  private upgradeRefusal: UpgradeError | null = null;
  /** Story 5.20: the last sell refusal, until the scene takes it. */
  private sellRefusal: SellError | null = null;
  /** Story 5.22: move refusals until the scene takes them (oldest first; a few at most). */
  private readonly moveRefusals: MoveRefusal[] = [];
  // Story 8.1 (AC 1): a held teammate (`heldUntilTick > 0`) has no body on the map: out of the mirror
  // World like on the server (no ring, no arrow, no aim-assist target); it comes back when the hold ends.
  // Story 8.2 (J4): a WAITING teammate (a late joiner watching a wave) has no body either: it is not in the server World.
  private readonly dropMissing = (_p: PlayerState, id: string): void => {
    if (this.screen && id === this.localPlayerId) return; // Story 16.2: the TV's stand-in
    const s = this.latest?.players.get(id);
    if (!s || ((s.heldUntilTick > 0 || s.waiting === true) && id !== this.localPlayerId)) removePlayer(this.world, id);
  };
  private readonly addMissing = (p: PlayerStateView, id: string): void => {
    if ((p.heldUntilTick > 0 || p.waiting === true) && id !== this.localPlayerId) return;
    if (!this.world.players.has(id)) addPlayer(this.world, id, p.x, p.y);
  };
  private readonly writePlayer = (p: PlayerState): void => this.applyPlayer(p);
  // Story 2.8: downed fields from state; the reviver is found from the mirrored positions.
  private readonly reviveTicksTotal: number;
  private readonly writeReviver = (p: PlayerState): void => {
    p.reviverId = p.status === "downed" && p.reviveTicks > 0 ? (findReviver(this.world, p)?.id ?? null) : null;
  };

  /** Story 5.6 review M1: an acid puddle's life (s); older splashes in a drained backlog are dropped. */
  private readonly puddleS: number;

  /** Story 8.1: the link is up (see `NetSimHostOptions.linkUp`). */
  private readonly linkUp: () => boolean;

  constructor(opts: NetSimHostOptions) {
    // Story 8.9 (D7): an accepted horde frame is a clock and lateness sample too.
    this.hordeStats = new HordeDecoder(this.horde, opts.session.hordeStream, () => {
      if (!this.disposed) this.sampleClock(this.now(), this.horde.latestTick);
    });
    this.session = opts.session;
    this.linkUp = opts.linkUp ?? (() => true);
    this.localPlayerId = opts.session.playerId;
    this.flames.predictLocal(this.localPlayerId); // Story 5.4
    this.now = opts.now ?? (() => performance.now());
    // Story 4.1: the mirror and the Predictor use the server's map (same bundled data; the join sends `mapVersion`).
    this.world = createWorld({ balance: opts.balance, seed: 0, map: opts.map ?? DOWNTOWN_MAP, systems: NO_SYSTEMS, loot: { off: true } });
    this.ctx = { balance: opts.balance, tick: 0 };
    this.puddleS = acidSpitOf(opts.balance)?.puddleS ?? 0; // Story 5.6 review M1
    this.predictor = new Predictor(opts.balance, this.world.map, this.localPlayerId);
    this.measureHits = opts.measureHits ?? (() => true);
    this.localSlot = playerSlotOf(this.localPlayerId);
    this.fireClock = new LocalFireClock(opts.balance);
    this.own = { id: this.localPlayerId, predictor: this.predictor, fireClock: this.fireClock };
    this.tvSurvivors = Array.from(
      { length: this.screen ? TV_SLOTS : 0 },
      (_, slot) => new TvSurvivor(opts.balance, this.world.map, `p${slot}`, opts.balance.controls.tv, (tick, e) => this.queue.push(tick, e)),
    );
    for (const s of this.tvSurvivors) this.flames.predictLocal(s.id);
    this.eventRing = this.screen ? TV_EVENT_RING : LOCAL_EVENT_RING;
    this.cosmetics = new CosmeticProjectiles(this.world, this.localPlayerId, (netId) => this.onApparentHit(netId));
    for (let i = 0; i < this.eventRing; i++) {
      const id = this.localPlayerId;
      this.localFired.push({ type: "weapon.fired", playerId: id, weapon: "", x: 0, y: 0, dirX: 1, dirY: 0 });
      this.localSwung.push({ type: "melee.swung", playerId: id, weapon: "", x: 0, y: 0, dirX: 1, dirY: 0, arcDeg: 0, rangeM: 0 });
      this.localLaunched.push({ type: "grenade.launched", playerId: id, grenadeId: 0, x: 0, y: 0, tx: 0, ty: 0, landTick: 0, flightTicks: 1, seq: 0 });
    }
    this.reviveTicksTotal = ticksFor(opts.balance.player.reviveS);
    const room = opts.session.room;
    // Batches that came while the scene was not built yet (hidden tab at Start) arrive first.
    this.offs.push(opts.session.onEvents((m) => this.receiveEvents(m)));
    this.offs.push(opts.session.onHorde(this.hordeStats)); // Story 8.10: decoded frames
    this.offs.push(
      opts.session.onBuildingRefused((reason) => this.queueRefusal(reason)),
    );
    this.offs.push(opts.session.onShopAnswer((a) => this.shopAnswers.push(a)));
    this.offs.push(
      opts.session.onRepairRefused((reason) => {
        this.repairRefusal = reason;
      }),
    );
    this.offs.push(
      opts.session.onUpgradeRefused((reason) => {
        this.upgradeRefusal = reason;
      }),
    );
    this.offs.push(
      opts.session.onSellRefused((reason) => {
        this.sellRefusal = reason;
      }),
    );
    this.offs.push(
      opts.session.onMoveRefused((r) => {
        if (this.moveRefusals.length < MOVE_REFUSALS_MAX) this.moveRefusals.push(r);
      }),
    );
    if (this.screen) this.offs.push(room.onMessage(BYTES.INPUT_FORWARDED, (b: Uint8Array) => this.receiveForwarded(b))); // Story 16.4
    room.onStateChange(this.onState);
    // The start patch (phase "wave", spawn positions) may already have arrived.
    if (room.state?.players && room.state.phase !== "lobby") this.takeSnapshot(room.state);
  }

  /** Story 2.9: slot and name from the room's schema copy (the slot from the id until it arrives). */
  /** Story 8.1 RR1-M1: teammates on hold, by slot (preallocated; valid until the next call). */
  private readonly heldSlots: number[] = [];
  private readonly collectHeld = (p: PlayerStateView, id: string): void => {
    if (p.heldUntilTick > 0 && id !== this.localPlayerId) this.heldSlots.push(p.slot);
  };
  heldSeatSlots(): readonly number[] {
    this.heldSlots.length = 0;
    this.session.room.state?.players?.forEach(this.collectHeld);
    return this.heldSlots;
  }

  playerInfo(id: string): PlayerInfo {
    const s = this.session.room.state?.players?.get(id);
    const slot = s?.slot ?? playerSlotOf(id);
    this.info.slot = slot === NET_NONE ? 0 : slot;
    this.info.name = s?.name ?? "";
    // Story 7.9 (L2): my own survivor too is drawn from the server's canonical code, never from my cached look.
    this.info.look = s?.look ?? "";
    return this.info;
  }

  /** Latest RTT the server measured for this client (2.10 overlay); the session answers the pings. */
  get rttMs(): number {
    return this.session.rttMs;
  }

  /** Story 2.10: the test scenario the server runs for this room ("" = a normal game). */
  get scenario(): string {
    return this.session.room.state?.scenario ?? "";
  }

  /**
   * Story 4.4: the server's run seed (room state `runSeed`, 0 before the first patch). The mirror
   * World keeps seed 0: it never draws from a stream.
   */
  get runSeed(): number {
    return this.session.room.state?.runSeed ?? 0;
  }

  /**
   * Story 4.9 review (late join): the mirror World carries the server's decay stage (the first patch
   * with it was applied), so the city can bake once, straight at the right stage.
   */
  get decaySynced(): boolean {
    const st = this.session.room.state?.decayStage ?? 0;
    return st >= 1 && this.world.decay.stage === st;
  }

  /** Story 16.2: this is the TV's host: no player of the room, it watches as an out player does and reports the tick it draws. */
  get screen(): boolean {
    return this.session.screen;
  }

  /** Story 8.2 (J4, AC 4): I am a late joiner watching this wave (`waitingView`): no body, no input, the camera spectates. */
  get waiting(): boolean {
    if (this.screen) return true;
    const state = this.session.room.state;
    return waitingView(state?.players?.get(this.localPlayerId), state?.phase).waiting;
  }

  /** Story 8.2: the waiting line ("Wave in progress, …", or "Joining…" while a build-phase join loads; "" when not waiting). */
  get waitingLine(): string {
    const state = this.session.room.state;
    return waitingView(state?.players?.get(this.localPlayerId), state?.phase).line;
  }

  /** Story 8.3 (H1): the room's host slot (−1 before the first state) and mine, for "You are now the host". */
  get hostSlot(): number {
    return this.session.room.state?.hostSlot ?? -1;
  }

  get mySlot(): number {
    return this.session.slot;
  }

  /** Story 2.10: this device holds the room's host slot. */
  get isHost(): boolean {
    const state = this.session.room.state;
    return state !== undefined && state !== null && state.hostSlot === this.session.slot;
  }

  /** The (fractional) tick others are drawn at: server estimate − adaptive delay. NaN before the first snapshot. */
  /** Story 6.5 (F3): the estimated server tick of this frame (NaN before the clock is ready). */
  get serverTick(): number {
    return this.serverTickNow;
  }

  /** Story 6.5: the boss at the render tick, between its last two patches. */
  bossDrawPos(out: { x: number; y: number }): void {
    if (Number.isNaN(this.renderTickNow)) {
      out.x = this.world.boss.x;
      out.y = this.world.boss.y;
      return;
    }
    bossRenderPos(this.bossTrack, this.renderTickNow);
    out.x = bossDrawAt.x;
    out.y = bossDrawAt.y;
  }

  get renderTick(): number {
    return this.renderTickNow;
  }

  /** Inputs sent so far (= the last seq). */
  get sentSeq(): number {
    return this.seq;
  }

  update(frameDtS: number): void {
    const t0 = this.now();
    this.stats.lastUpdateSteps = 0;
    if (this.disposed) return;
    this.rebaseAfterGap(t0);
    // Story 2.6: ONE render tick per frame, read by players, events and the horde (2.5) alike.
    // Story 8.9: both clocks are monotonic; the render clock stretches 0.9–1.1× toward its delay.
    // Story 8.1 RR1-N4: while the World is frozen (nobody connected, the 3-2-1) both clocks hold still.
    if (!this.wasFrozen) {
      this.serverTickNow = this.clock.ready ? this.clock.estimateTick(t0) : Number.NaN;
      this.renderTickNow = this.clock.ready ? this.delay.advance(t0, this.serverTickNow, this.horde.latestTick) : Number.NaN;
    }
    this.countFreeze();
    // Story 2.7: the horde first, so my shots this frame assist toward and stop at what is drawn.
    this.applyHorde(this.renderTickNow);
    if (this.world.run.phase === "wave" && this.smartTurretStands()) this.cosmetics.ensureGrid(); // Story 14.6: its camera or dish looks for zombies before a shot flies
    this.cosmetics.update(frameDtS);
    if (frameDtS > 0) this.stepInputs(frameDtS);
    this.predictor.frame(frameDtS);
    this.applyState();
    const measure = this.measureHits();
    if (measure && !this.measuring) this.hits.reset(); // nothing pending from before it was off
    this.measuring = measure;
    if (measure) this.hits.update(t0);
    this.updateNetStats();
    this.stats.stepMs[0] = this.now() - t0;
  }

  clearEdges(): void {
    this.latchedSwap = false;
    this.latchedConsumable = false;
  }

  setLocalInput(input: PlayerInput): void {
    this.input = input;
    if (input.swap) this.latchedSwap = true;
    if (input.consumable) {
      this.latchedConsumable = true;
      this.latchedThrowAimX = input.aimX;
      this.latchedThrowAimY = input.aimY;
      this.latchedTapFire = input.fire;
    }
  }

  /** Story 3.1: `build.set_ready` (the server ignores it outside a build); the flag comes back in the state. */
  setBuildReady(ready: boolean): void {
    if (!this.disposed) this.session.room.send(C2S.BUILD_SET_READY, { ready });
  }

  /** Story 10.12: one `admin.cheat` (the server checks admin itself and ignores anyone else; no reply). */
  sendAdminCheat(cheat: AdminCheat): void {
    if (!this.disposed) this.session.room.send(C2S.ADMIN_CHEAT, cheat);
  }

  /** Story 6.11: `evac.vote` (the server ignores it outside the vote); my `vote` comes back in the state. */
  castVote(choice: EvacChoice): void {
    if (!this.disposed) this.session.room.send(C2S.EVAC_VOTE, { choice });
  }

  /** Story 3.4: `building.place`; the building comes back in the state, a refusal as `building.refused`. */
  placeBuilding(req: PlaceRequest): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_PLACE, { type: req.type, gx: req.gx, gy: req.gy, rot: req.rot });
  }

  /** Story 5.18: the oldest refusal once the mirror World holds a patch newer than the one it came after (AC 8), else null. */
  takePlaceRefusal(): PlaceError | null {
    if (this.refusalCount === 0 || !(this.world.tick > (this.refusalTicks[this.refusalHead] as number))) return null;
    const r = this.refusals[this.refusalHead] ?? null;
    this.refusals[this.refusalHead] = null;
    this.refusalHead = (this.refusalHead + 1) % REFUSAL_RING;
    this.refusalCount--;
    return r;
  }

  private queueRefusal(reason: PlaceError): void {
    if (this.disposed) return;
    if (this.refusalCount === REFUSAL_RING) {
      // full (≤ 4 sends/s make this a broken link): the oldest goes; its box times out instead
      this.refusalHead = (this.refusalHead + 1) % REFUSAL_RING;
      this.refusalCount--;
      this.placeRefusalsDropped++;
    }
    const i = (this.refusalHead + this.refusalCount) % REFUSAL_RING;
    this.refusals[i] = reason;
    this.refusalTicks[i] = this.session.room.state?.tick ?? 0;
    this.refusalCount++;
  }

  /** Story 3.7: `building.repair`; HP and wallet come back in the state, a refusal as `building.repair_refused`. */
  repairBuilding(id: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_REPAIR, { id });
  }

  /** Story 5.9: `building.upgrade`; the new type, HP and wallet come back in the state, a refusal as `building.upgrade_refused`. */
  upgradeBuilding(id: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_UPGRADE, { id });
  }

  takeUpgradeRefusal(): UpgradeError | null {
    const r = this.upgradeRefusal;
    this.upgradeRefusal = null;
    return r;
  }

  /** Story 5.20: `building.sell`; the removal and refund come back in the state, a refusal as `building.sell_refused`. */
  sellBuilding(id: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_SELL, { id });
  }

  takeSellRefusal(): SellError | null {
    const r = this.sellRefusal;
    this.sellRefusal = null;
    return r;
  }

  /** Story 5.22: `building.move`; the new spot comes back in the state, a refusal as `building.move_refused`. */
  moveBuilding(req: MoveRequest, seq: number): void {
    if (!this.disposed) this.session.room.send(C2S.BUILDING_MOVE, { id: req.id, gx: req.gx, gy: req.gy, rot: req.rot, seq });
  }

  takeMoveRefusal(): MoveRefusal | null {
    return this.moveRefusals.shift() ?? null;
  }

  /** Story 5.24: reused (the SDK encodes synchronously; the dev throttle clones). */
  private readonly ghostMsg = { type: "", gx: 0, gy: 0, rot: 0 };

  /** Story 5.24: `building.ghost` (paced by the scene's `GhostSender`); relayed to the others, never answered. */
  sendGhost(type: string, gx: number, gy: number, rot: number): void {
    if (this.disposed) return;
    const m = this.ghostMsg;
    m.type = type;
    m.gx = gx;
    m.gy = gy;
    m.rot = rot;
    this.session.room.send(C2S.BUILDING_GHOST, m);
  }

  /** Story 5.24: the inbox's store (listened since the join). */
  get teammateGhosts(): TeammateGhosts {
    return this.session.inbox.ghosts;
  }

  /** Story 8.7: the one `ping.send` payload, reused. */
  private readonly pingMsg: { kind: PingKind } = { kind: "help" };

  /** Story 8.7 (AC 4): `ping.send { kind }` — only the kind (P1); nothing while disposed or while the link is down. */
  sendPing(kind: number): void {
    const k = PING_KINDS[kind];
    if (this.disposed || k === undefined || !this.linkUp()) return;
    this.pingMsg.kind = k;
    this.session.room.send(C2S.PING_SEND, this.pingMsg);
  }

  /** Story 8.7 review L2: the room's World is frozen now (8.1: nobody connected, or the 3-2-1): no ping button. */
  get roomFrozen(): boolean {
    return this.session.room.state?.frozen === true;
  }

  /** Story 8.7: the inbox's ping model (listened since the join). */
  get pings(): PingModel {
    return this.session.inbox.pings;
  }

  takeRepairRefusal(): RepairError | null {
    const r = this.repairRefusal;
    this.repairRefusal = null;
    return r;
  }

  /** Story 3.3: answers of `shop.buy`, oldest first (a tap sends one at a time: at most a few). */
  private readonly shopAnswers: ShopAnswer[] = [];

  /**
   * Story 5.13: `shop.buy` for card `card` of my latest offer (its build and rev); the server
   * decides, answers this client and sends the new offer; the state brings wallet and loadout.
   */
  buyCard(card: number, item: string, slot: 0 | 1 | null): void {
    const o = this.session.latestOffer();
    if (this.disposed || !o) return;
    this.session.room.send(C2S.SHOP_BUY, slot === null ? { build: o.build, rev: o.rev, card, item } : { build: o.build, rev: o.rev, card, item, slot });
  }

  /** Story 5.13: `shop.reroll` of my latest offer; the new offer (or a refusal) comes back. */
  reroll(): void {
    const o = this.session.latestOffer();
    if (this.disposed || !o) return;
    this.session.room.send(C2S.SHOP_REROLL, { build: o.build, rev: o.rev });
  }

  /** Story 5.13: the latest `shop.offered` (kept by the session's inbox from the join). */
  shopOffer(): ShopOfferView | null {
    return this.session.latestOffer();
  }

  /** Story 5.1: `shop.upgrade`; the server decides and answers this client; the state brings the level and wallet. */
  upgradeWeapon(weapon: string): void {
    if (this.disposed) return;
    this.session.room.send(C2S.SHOP_UPGRADE, { weapon });
  }

  /** Story 5.11: `shop.buy_item`; the server decides and answers this client; the state brings gear, max HP and wallet. */
  buyItem(item: string): void {
    if (this.disposed) return;
    this.session.room.send(C2S.SHOP_BUY_ITEM, { item });
  }

  takeShopAnswer(): ShopAnswer | null {
    return this.shopAnswers.shift() ?? null;
  }

  drainEvents(): readonly SimEvent[] {
    const out = this.drained;
    out.length = 0;
    for (let i = 0; i < this.immediate.length; i++) out.push(this.immediate[i] as SimEvent);
    this.immediate.length = 0;
    for (let i = 0; i < this.arrival.length; i++) out.push(this.arrival[i] as SimEvent);
    this.arrival.length = 0;
    const from = out.length;
    const ticks = this.drainedTicks;
    ticks.length = 0;
    if (!Number.isNaN(this.renderTickNow)) this.queue.drain(this.renderTickNow, out, ticks);
    // Others' shots fly from their server muzzle, in step with the interpolated shooter. Review L1:
    // shots older than the render tick − STALE_COSMETIC_TICKS (a drained backlog) are dropped.
    const staleBefore = this.renderTickNow - STALE_COSMETIC_TICKS;
    let w = from;
    for (let i = from; i < out.length; i++) {
      const e = out[i] as SimEvent;
      const stale = (ticks[i - from] as number) < staleBefore;
      if (e.type === "weapon.fired") {
        if (stale) continue;
        this.cosmetics.spawn(e.playerId, e.weapon, e.x, e.y, e.dirX, e.dirY, e.seq ?? -1); // Story 5.3: a pellet gun's seq
      } else if (e.type === "turret.fired") {
        if (stale) {
          this.turretAim(e, ticks[i - from] as number);
          continue;
        }
        this.turretShot(e, ticks[i - from] as number);
      } else if (e.type === "spitter.spat" || e.type === "acid.splashed") {
        // Story 5.6 review M1: a woken tab's backlog. A stale glob is dropped (it landed long ago); a
        // puddle is back-dated by its age (`ageS`: AcidFx starts it that much earlier, no sound) and
        // dropped once older than its life, so the client shows exactly the server's live puddles.
        const ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
        if (e.type === "spitter.spat" && stale) continue;
        if (e.type === "acid.splashed" && ageS >= this.puddleS) continue;
        e.ageS = ageS;
      } else if (
        e.type === "boss.warning" ||
        e.type === "boss.arrived" ||
        e.type === "boss.telegraph" ||
        e.type === "boss.slammed" ||
        e.type === "boss.target_changed" ||
        e.type === "boss.crashed" ||
        e.type === "boss.thrown_impact" ||
        e.type === "boss.enraged" ||
        e.type === "boss.killed"
      ) {
        // Story 6.5 (brief 14): a woken tab's backlog plays no late banner or sound (the telegraph draws from its own ticks).
        // Stories 6.6 / 6.7: the crash, the impact, the roar and the death too (EVAC INBOUND still shows once: bossCue).
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "molotov.ignited") {
        // Story 5.12: back-dated by its age (MolotovFires starts it that much earlier and drops one
        // older than its life): a woken tab shows exactly the server's live zones, no ghost fire.
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "grenade.launched" || e.type === "explosion.happened") {
        // Story 5.5: its age (a woken tab's backlog): a round starts that far into its flight (one
        // long landed is dropped by the view's lost timer), a stale blast shows nothing (no double
        // or ghost blasts on wake: the build start in the same backlog clears the rounds).
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "zombie.brute_spawned") {
        // Story 5.7 (Beat the rule 9): its age, so a woken tab's backlog neither roars nor shows the banner late.
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "building.placed" || e.type === "building.upgraded" || e.type === "building.repaired" || e.type === "building.destroyed") {
        // Story 5.23 (AC 6): its age, so a woken tab's backlog plays no thunk, haptic or dust; Story 14.6: nor a turret's old upgrade, repair or wreck.
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "event.triggered" || e.type === "event.phase_changed") {
        // Story 6.8 (brief 14): its age, so a woken tab's backlog shows no late banner or sound (the marker follows the room state).
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "loot.dropped" || e.type === "loot.found") {
        // Story 7.12 (brief 14): its age, so a woken tab's backlog shows no late "Bag found!" nor drop sound (the bag follows the room record).
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "consumable.used" || e.type === "melee.swung") {
        // Story 9.10c review L1: its age, so a woken tab's backlog plays no teammate's late throw nor restamps their saw rev.
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "money.earned" || e.type === "fire.doused" || e.type === "molotov.doused" || e.type === "molotov.burning" || e.type === "screamer.warned" || e.type === "screamer.screamed" || e.type === "zombie.shot_blocked" || e.type === "looter.stole" || e.type === "looter.escaped" || e.type === "looter.returned" || e.type === "machine.off" || e.type === "machine.on" || e.type === "chained.swept") {
        // Stories 14.3 / 14.4: its age, so a woken tab's backlog shows no late cue or spark (the warning and the speed-up are state), nor a late bounty sound; Story 15.3: nor old notes and amounts of a Looter; Story 15.5: and fires die, or have burnt, that much longer; Story 15.6: nor a machine's old flash; Story 15.8: nor an old hit of the line.
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      } else if (e.type === "bloater.burst" || e.type === "bloater.swell_started") {
        // Story 5.8: its age: BloaterFx back-dates a burst's cloud (and drops one older than gasS: no
        // ghost cloud after a woken tab), GameScene plays no burst sound for a stale one.
        e.ageS = Math.max(0, this.renderTickNow - (ticks[i - from] as number)) * TICK_DT_S;
      }
      out[w++] = e;
    }
    out.length = w;
    return out;
  }

  /**
   * Story 3.6: a turret's shot at the render tick. Only the id and heading came over the wire: the
   * muzzle is put at the mirror building (centre + aim × `muzzleM`), the building's aim is turned
   * (the view draws it; never synced per tick) and a cosmetic projectile flies. A building the
   * mirror doesn't have (removed meanwhile) leaves x/y NaN and draws nothing.
   */
  /** Review L1: a stale turret shot only turns the mirror turret (no projectile, no FX). */
  private turretAim(e: Extract<SimEvent, { type: "turret.fired" }>, tick: number): Building | undefined {
    const b = buildingById(this.world, e.buildingId);
    if (!b) return undefined;
    b.aimX = e.dirX;
    b.aimY = e.dirY;
    if (e.newTarget) b.targetTick = tick; // Story 14.6: a Smart turret chose a new target (compare with `renderTick`)
    return b;
  }

  private turretShot(e: Extract<SimEvent, { type: "turret.fired" }>, tick: number): void {
    const b = this.turretAim(e, tick);
    const t = b ? turretStats(this.world.balance, b.type) : undefined;
    if (!b || !t) return;
    e.x = buildingCentreX(b) + e.dirX * t.muzzleM;
    e.y = buildingCentreY(b) + e.dirY * t.muzzleM;
    this.cosmetics.spawnShot(b.id, b.type, e.x, e.y, e.dirX, e.dirY, t.projectileSpeedMps, t.projectileRangeM);
  }

  /** Stops listening and leaves the room (the online run ends with the scene). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.session.room.onStateChange.remove(this.onState);
    this.queue.clear();
    this.horde.clear();
    this.cosmetics.clear();
    this.drained.length = 0;
    this.immediate.length = 0;
    this.arrival.length = 0;
    this.session.leave();
  }

  /** One input per 50 ms step, like LocalSimHost; at most 5 per frame, the rest dropped. */
  private stepInputs(frameDtS: number): void {
    if (this.screen) {
      if (this.linkUp()) this.reportDrawn(frameDtS);
      for (const s of this.tvSurvivors) {
        s.frame(frameDtS, this.playForwarded);
        if (s.idle) this.flames.setLocal(false, "", 1, 0, s.id); // no input keeps the cone lit
      }
      return;
    }
    // Story 8.2 (J4): a waiting late joiner sends nothing (the server has no body for it), like an offline step.
    // Story 12.2 (AC 3): nothing is sent during the extraction (the server ignores player input then).
    if (!this.linkUp() || this.waiting || this.session.room.state?.phase === "extract") {
      // Story 8.1 (F7): offline steps are never sent or predicted (and never sent late as a burst).
      this.accumulatorS = 0;
      this.latchedSwap = false;
      this.latchedConsumable = false;
      return;
    }
    // Story 8.9 (D5): 0.9× while the server holds a backlog of my inputs; never faster than 1×.
    this.accumulatorS += frameDtS * this.pacing.frame();
    let steps = 0;
    const room = this.session.room;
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
      // Story 2.12: the tick the horde is drawn at this frame; the server tests this input's shots there.
      // Story 15.7: never past the newest state I have: a hold's start and end are known before my view gets there.
      buf.viewTick = viewTickOf(Math.min(this.renderTickNow, this.snapshots.latestTick));
      this.latchedSwap = false; // consumed by exactly one step
      this.latchedConsumable = false;
      // Story 8.11 (AC 3): the binary input (18 bytes since 8.13); `buf` is rounded to what the server decodes (1/127 stick steps)
      // BEFORE the predictor and the fire clock see it, so the predicted and the server's moves use the same values.
      // Story 8.13: + the newest server tick received (a patch or a horde frame): the server times its line to me with it.
      // Re-review M1b-R1: + my clock as it is sent (the server times the upload with it).
      encodeInput(buf, this.sendBytes, Math.max(this.snapshots.latestTick, this.horde.latestTick), this.now());
      decodeInput(this.sendBytes, buf);
      room.sendBytes(BYTES.INPUT, this.sendBytes); // copied synchronously: the bytes can be reused
      // Story 2.6: my survivor moves now, not a round trip later. Story 5.2: with the weapon state the
      // server's movement sees on this seq (the fire clock's, from the seq before: the Chainsaw slow).
      this.predictor.applyLocal(buf, this.fireClock.moveWeapon, this.fireClock.moveSwapping);
      // Story 2.7: my weapon fires now too (cosmetic; the server fires its own shot from this input).
      const attacked = this.fireClock.step(this.heldStep(buf, this.predictor), room.state?.players?.get(this.localPlayerId));
      if (attacked) this.localAttack(this.own, buf.isMouse, buf.seq);
      // Story 5.4: my cone shows at once (2.7), from the fire clock's fuel prediction.
      const a = this.fireClock.attack;
      this.flames.setLocal(attacked && a.flame, a.weapon, a.dirX, a.dirY);
      this.accumulatorS -= TICK_DT_S;
      steps++;
    }
    this.stats.lastUpdateSteps = steps;
    this.stats.totalSteps += steps;
    if (this.accumulatorS >= TICK_DT_S) this.accumulatorS %= TICK_DT_S; // hidden tab: never burst
  }

  /** Story 15.7: in a Grabber's arms my weapon aims as the server's does (inside the fan), and a swap tap does nothing. */
  private heldStep(buf: PlayerInput, predictor: Predictor): PlayerInput {
    const me = predictor.me;
    const g = grabStatsOf(this.world.balance);
    if (!me || !g || !isGrabbed(me)) return buf;
    copyInput(this.heldBuf, buf);
    clampGrabAim(me, buf.aimX, buf.aimY, g);
    this.heldBuf.aimX = grabAim.x;
    this.heldBuf.aimY = grabAim.y;
    this.heldBuf.swap = false;
    return this.heldBuf;
  }

  /** Story 16.4: a phone's input reached the TV. While the World stands still, and as the helicopter takes them out, the server throws it away, and so does the TV. */
  private receiveForwarded(bytes: Uint8Array): void {
    if (this.disposed) return;
    const slot = decodeForwardedInput(bytes, this.forwarded);
    const state = this.session.room.state;
    if (state?.frozen === true || state?.phase === "extract") return;
    this.tvSurvivors[slot]?.push(this.forwarded);
  }

  /** Story 16.4: one input of a phone's survivor, played as `stepInputs` plays mine. */
  private readonly playForwarded = (s: TvSurvivor, input: PlayerInput, quiet: boolean): void => {
    s.predictor.applyLocal(input, s.fireClock.moveWeapon, s.fireClock.moveSwapping);
    const attacked = s.fireClock.step(this.heldStep(input, s.predictor), s.gate ?? undefined);
    if (attacked && !quiet) this.localAttack(s, input.isMouse, input.seq);
    const a = s.fireClock.attack;
    this.flames.setLocal(attacked && a.flame, a.weapon, a.dirX, a.dirY, s.id);
  };

  /** Story 16.4: the survivor the TV plays in this slot, or null (a phone, an empty seat, nothing known yet). */
  private playedAt(slot: number | undefined): TvSurvivor | null {
    const s = slot === undefined ? undefined : this.tvSurvivors[slot];
    return s?.ready ? s : null;
  }

  /**
   * Story 16.2: the mirror's own "player" on a TV: out (never drawn, nobody's target), where the watched survivor is, so
   * the camera stays there when nobody stands. The camera follows the lowest standing slot, as an out player's does.
   */
  private standIn(): void {
    const tv = this.world.players.get(this.localPlayerId) ?? addPlayer(this.world, this.localPlayerId, this.world.map.widthM / 2, this.world.map.heightM / 2);
    tv.status = "out";
    const watched = spectateTarget(this.world, this.localPlayerId);
    if (!watched) return;
    tv.x = watched.x;
    tv.y = watched.y;
  }

  /** Story 16.2: `BYTES.SCREEN_REPORT`, once per 50 ms step: the tick the TV draws, and the line's ack (Story 8.13). */
  private reportDrawn(frameDtS: number): void {
    this.reportS += frameDtS;
    if (this.reportS < TICK_DT_S) return;
    this.reportS %= TICK_DT_S; // after a hidden tab: one, never a burst
    const newest = Math.max(this.snapshots.latestTick, this.horde.latestTick);
    encodeScreenReport(viewTickOf(Math.min(this.renderTickNow, this.snapshots.latestTick)), newest, this.now(), this.reportBytes);
    this.session.room.sendBytes(BYTES.SCREEN_REPORT, this.reportBytes); // copied synchronously
  }

  /** Writes the latest room state (and the interpolated poses) into the mirror World. */
  private applyState(): void {
    const state = this.session.room.state;
    if (!state?.players || state.phase === "lobby") return; // a throttled room may still show the lobby
    this.latest = state;
    this.world.players.forEach(this.dropMissing);
    state.players.forEach(this.addMissing);
    if (this.screen) this.standIn();
    this.world.players.forEach(this.writePlayer);
    this.world.players.forEach(this.writeReviver);
    this.world.teamWiped = state.phase === "results";
    this.latest = null;
    // Story 3.1: the run state machine's phase and build timer (the mirror never steps it).
    this.world.run.phase = state.phase;
    this.world.run.buildTicksLeft = state.buildTicksLeft;
    // Story 6.11 / 6.12: the vote's ticks, the ending and endless (server truth; the Results come from the room state).
    this.world.run.voteTicksLeft = state.voteTicksLeft ?? 0;
    this.world.run.ending = state.phase === "results" ? endingOf(state.resultEnding) : "none";
    this.world.run.endless = state.endless === true;
    // Story 12.2: the extraction's lift-off (the helicopter's fly-out is a pure function of it).
    this.world.extract.liftedAtTick = state.liftedAtTick ?? -1;
    this.world.extract.started = state.phase === "extract" || (state.phase === "results" && this.world.extract.liftedAtTick >= 0);
    // Review L6: the rest of 12.3's timeline online (the pad is map data, the same point the server walks to).
    const ex = this.world.extract;
    ex.startTick = state.extractStartTick ?? -1;
    ex.ticks = ex.startTick >= 0 ? Math.max(0, state.tick - ex.startTick) : 0;
    ex.cut = state.extractCut === true;
    if (ex.started) {
      evacPadPoint(this.world.map, this.padAt);
      ex.padX = this.padAt.x;
      ex.padY = this.padAt.y;
    }
    this.world.tick = state.tick;
    this.world.waves.number = state.wave;
    this.world.waves.remaining = state.remaining;
    mirrorBuildings(state.buildings, this.world); // Story 3.4: drawn, and the placement preview's check
    this.power.apply(state.buildings, this.world, state.tick, this.renderTickNow); // Story 15.6: which machines are off, at the render tick
    mirrorDecay(this.world, state.decayStage, state.decayVariants, state.decayFiresOut); // Story 4.5: drawn, the preview's check, cosmetic shots
    // Story 6.3 (F1): the server's light state as is (no fade, no local guess); `?? ` for an older server.
    this.world.lights.blackoutPct = state.blackoutPct ?? 0;
    this.world.lights.halfDark = state.halfDark === true;
    // Story 6.5: the Behemoth (server truth) and its last two positions (drawn at the render tick).
    mirrorBoss(this.world, state.boss);
    if (state.boss) trackBoss(this.bossTrack, state.boss.x, state.boss.y, state.tick);
    mirrorSpecialEvent(this.world, state); // Story 6.8: the active event (EventView reads one source in solo and online)
    mirrorObjective(this.world, state.objective); // Story 14.5
    mirrorLootBag(this.world, state); // Story 7.12: the bag (LootBagView reads one source in solo and online)
  }

  /**
   * My local attack on this step (Story 2.7): from the predicted position (where the server will
   * fire from for this input), an immediate event for the muzzle flash or swing and sound, and for
   * guns a cosmetic projectile. Touch aim bends with `assistAim` on the mirror's drawn zombies;
   * spread is the seq's roll (`seqSpreadRoll`, Story 2.12), the server's too.
   */
  private localAttack(who: Shooter, isMouse: boolean, seq: number): void {
    if (this.immediate.length >= this.eventRing) return; // not drained for a while: skip the cosmetics
    const a = who.fireClock.attack;
    const balance = this.world.balance;
    const stats = balance.weapons[a.weapon];
    if (!stats || stats.kind === "flame") return; // Story 5.4: a flame has no shot (its cone is the flame cues')
    const px = who.predictor.x;
    const py = who.predictor.y;
    const k = this.localNext;
    this.localNext = (k + 1) % this.eventRing;
    if (stats.kind === "melee") {
      const e = this.localSwung[k] as SwungEvent;
      e.playerId = who.id;
      e.weapon = a.weapon;
      e.x = px;
      e.y = py;
      e.dirX = a.dirX;
      e.dirY = a.dirY;
      e.arcDeg = stats.arcDeg;
      e.rangeM = stats.rangeM;
      this.immediate.push(e);
      return;
    }
    const offset = balance.player.radiusM + MUZZLE_OFFSET_M;
    const mx = px + a.dirX * offset;
    const my = py + a.dirY * offset;
    if (stats.kind === "launcher") {
      // Story 5.5 (2.7): my round flies now, to the landing point the sim's own rule gives from my
      // predicted position on the mirror's cover; the server's `grenade.launched` replaces it.
      const fired = this.localFired[k] as FiredEvent;
      fired.playerId = who.id;
      fired.weapon = a.weapon;
      fired.x = mx;
      fired.y = my;
      fired.dirX = a.dirX;
      fired.dirY = a.dirY;
      this.immediate.push(fired);
      const t = lobTarget(this.world, stats, px, py, balance.player.radiusM, a.dirX, a.dirY, a.aimLen, this.lobOut);
      const l = this.localLaunched[k] as LaunchedEvent;
      l.playerId = who.id;
      l.x = t.x0;
      l.y = t.y0;
      l.tx = t.x;
      l.ty = t.y;
      l.flightTicks = lobFlightTicks(stats, t.distM);
      l.landTick = Number.NaN;
      l.seq = seq & 0xffff; // review L1: the server echo of this shot carries the same seq
      l.ageS = 0;
      this.immediate.push(l);
      return;
    }
    const dir = this.aimDir;
    dir.x = a.dirX;
    dir.y = a.dirY;
    if (!isMouse) {
      this.cosmetics.ensureGrid();
      // Story 6.4 (F4): the same fog filter as the server (my own beam along the aim, from my centre).
      const me = this.world.players.get(who.id);
      this.aimShooter.x = px;
      this.aimShooter.y = py;
      this.aimShooter.gear = me ? me.gear : 0;
      assistAim(this.world, mx, my, a.dirX, a.dirY, stats.rangeM, dir, null, this.aimShooter);
    }
    // Story 2.12: the seq's roll, the one the server (with lag compensation) gives its shot too.
    // Story 5.3: a pellet gun's centre aim has no roll (its fan does: `cosmetics.spawn` with the seq).
    if (stats.spreadDeg > 0 && stats.pellets === 1) rotateBySeqSpread(dir.x, dir.y, who.id, seq, stats.spreadDeg, dir);
    const e = this.localFired[k] as FiredEvent;
    e.playerId = who.id;
    e.weapon = a.weapon;
    e.x = mx;
    e.y = my;
    e.dirX = dir.x;
    e.dirY = dir.y;
    this.immediate.push(e);
    this.cosmetics.spawn(who.id, a.weapon, mx, my, dir.x, dir.y, seq & 0xffff);
  }

  /** Expectation window of an apparent hit: RTT + render delay + slack (Story 2.7). */
  private hitWindowMs(): number {
    return this.session.rttMs + this.delay.delayMs + REVERSED_HIT_SLACK_MS;
  }

  /**
   * How long a server hit that beat my bullet to the drawn zombie waits for it: one-way delay +
   * render delay + slack (the drawn zombie is that far behind), so it can't confirm a later shot.
   */
  private earlyHitWindowMs(): number {
    return this.session.rttMs / 2 + this.delay.delayMs + EARLY_HIT_SLACK_MS;
  }

  private onApparentHit(netId: number): void {
    if (this.measuring) this.hits.apparent(netId, this.now(), this.hitWindowMs());
  }

  /** True for a gun (melee hits have no cosmetic bullet to confirm). */
  private isGunIndex(weaponIndex: number | undefined): boolean {
    const id = weaponIds(this.world.balance)[weaponIndex ?? -1];
    return id !== undefined && this.world.balance.weapons[id]?.kind === "gun";
  }

  private updateNetStats(): void {
    const n = this.netStats;
    const s = this.predictor.stats;
    n.rttMs = this.session.rttMs;
    n.delayMs = this.delay.delayMs;
    n.targetMs = this.delay.targetMs;
    n.lateP95Ms = this.delay.lateP95Ms;
    n.rate = this.delay.rate;
    n.freezes = this.freezes;
    n.queued = this.pacing.queued;
    n.corrections = s.corrections;
    n.snaps = s.snaps;
    n.maxErrorM = s.maxErrorM;
    n.unackedInputs = s.unackedInputs;
    n.apparentHits = this.hits.counts.apparentHits;
    n.confirmed = this.hits.counts.confirmed;
    n.reversed = this.hits.counts.reversed;
  }

  private smartTurretStands(): boolean {
    const list = this.world.buildings.list;
    for (let i = 0; i < list.length; i++) if (turretStats(this.world.balance, (list[i] as Building).type)?.smart) return true;
    return false;
  }

  /** Story 2.5: the horde at one render tick (Story 2.6's adaptive delay passes its own) into the mirror. */
  private applyHorde(renderTick: number): void {
    if (Number.isNaN(renderTick)) return;
    this.horde.sample(renderTick, this.hordeSample);
    mirrorZombies(this.hordeSample, this.world);
    this.cosmetics.zombiesMoved();
  }

  private applyPlayer(p: PlayerState): void {
    const s = this.session.room.state.players.get(p.id);
    if (!s) return;
    // Story 12.2: the server walks my survivor during the extraction (no input is sent): drawn like the others, and
    // still on Results after it (review L8: the predictor still holds where the walk began; the camera stays at the pad).
    const phase = this.session.room.state.phase;
    const extracted = phase === "extract" || (phase === "results" && (this.session.room.state.liftedAtTick ?? -1) >= 0);
    const played = this.playedAt(s.slot); // Story 16.4
    if (p.id === this.localPlayerId && this.predictor.ready && !extracted) this.writePredicted(p, this.predictor, this.accumulatorS / TICK_DT_S);
    else if (played && !extracted) this.writePredicted(p, played.predictor, played.alpha);
    else this.writeInterpolated(p, s);
    if (s.boarded === true) this.world.extract.boarded.add(p.id); // Story 12.2: aboard (not drawn)
    else this.world.extract.boarded.delete(p.id);
    p.hp = s.hp;
    p.maxHp = s.maxHp;
    p.gear = s.gear; // Story 5.11: HUD icons, shop "Owned", the reviver's kit (the predictor has its own copy)
    p.protectTicks = s.protectTicks; // Story 8.1 (D3): the renderer blinks a spawn-protected body
    p.unlocks = (s.unlocks ?? 0) >>> 0; // Story 7.4: the build bar and consumables read the local mask
    p.trainHp = s.trainHp ?? 0; // Story 7.5: Results' Training column; the predicted reload reads trainReload
    p.trainDmg = s.trainDmg ?? 0;
    p.trainMoney = s.trainMoney ?? 0;
    p.trainReload = s.trainReload ?? 0;
    p.consumable = consumableAt(this.world.balance, s.consumable); // Story 5.12: the slot is server truth (never predicted)
    p.consumableCount = p.consumable === null ? 0 : s.consumableCount;
    p.status = s.status;
    // Story 8.2 (J4): while I wait (not in the server World) my mirror body is "out": not drawn, the camera spectates.
    if (s.waiting === true) p.status = "out";
    p.buildReady = s.buildReady;
    p.vote = s.vote ?? 0; // Story 6.11
    p.slowTicksLeft = s.slowTicks; // Story 3.9: the slowed look (the predictor has its own copy)
    p.slowPct = s.slowPct;
    p.knockTicks = s.knockTicks; // Story 5.7: mirrored for the look (the predictor has its own copy)
    p.knockDx = s.knockDx;
    p.knockDy = s.knockDy;
    p.knockStepMm = s.knockStepMm;
    this.applyDowned(p, s);
    // Story 3.2: money is server truth (schema), never predicted.
    p.wallet = s.wallet;
    p.earned = s.earned;
    const lo = p.loadout;
    lo.active = s.active === 1 ? 1 : 0;
    lo.swapTicks = s.swapTicks;
    lo.slots[0] = this.syncSlot(lo.slots[0], s.weapon0, s.ammo0, s.reloadTicks0, s.level0) ?? lo.slots[0];
    lo.slots[1] = this.syncSlot(lo.slots[1], s.weapon1, s.ammo1, s.reloadTicks1, s.level1);
    if (p.id === this.localPlayerId) this.predictAmmo(lo.slots[0], s, 0).predictAmmo(lo.slots[1], s, 1);
  }

  /**
   * Story 2.7 review: my HUD ammo and reload bar follow the local fire clock (the server's lag an
   * RTT behind the instant muzzle flashes).
   */
  private predictAmmo(slot: WeaponSlot | null, s: PlayerStateView, i: 0 | 1): this {
    const kind = slot ? this.world.balance.weapons[slot.weapon]?.kind : undefined;
    if (slot && (kind === "gun" || kind === "launcher" || kind === "flame")) { // Story 5.4: my fuel follows the fire clock too
      slot.ammo = Math.max(0, this.fireClock.predictedAmmo(s, i));
      slot.reloadTicks = this.fireClock.predictedReloadTicks(s, i);
    }
    return this;
  }

  /** Story 2.6: the local survivor at its predicted, smoothed position (alpha = step fraction). */
  private writePredicted(p: PlayerState, predictor: Predictor, alpha: number): void {
    p.x = p.prevX = predictor.renderX(alpha);
    p.y = p.prevY = predictor.renderY(alpha);
    p.facingX = predictor.facingX;
    p.facingY = predictor.facingY;
    const grab = predictor.me?.grabWire ?? ""; // Story 15.7: my hold as I play it
    if (p.grabWire !== grab) readGrab(p, grab);
  }

  /** Others: the interpolated snapshot at the render tick (the latest state before the first). */
  private writeInterpolated(p: PlayerState, s: PlayerStateView): void {
    const pose = this.pose;
    if (Number.isNaN(this.renderTickNow) || !this.snapshots.sample(s.slot, this.renderTickNow, pose)) {
      pose.x = s.x;
      pose.y = s.y;
      pose.heading = s.heading;
      pose.grab = s.grab ?? "";
    }
    if (p.grabWire !== pose.grab) readGrab(p, pose.grab); // Story 15.7
    p.x = pose.x;
    p.y = pose.y;
    p.prevX = pose.x;
    p.prevY = pose.y;
    const a = headingToRad(pose.heading);
    p.facingX = Math.cos(a);
    p.facingY = Math.sin(a);
  }

  /** Story 2.8: countdown and revive progress (0–255 → ticks) from the latest state. */
  private applyDowned(p: PlayerState, s: PlayerStateView): void {
    p.downedTicksLeft = s.downedTicksLeft;
    // Story 5.11 review L2: progress is of the server's synced need (fastest kit in reach), never re-derived here.
    p.reviveNeedTicks = s.reviveNeed;
    p.reviveTicks = Math.round((s.reviveProgress / 255) * (s.reviveNeed > 0 ? s.reviveNeed : this.reviveTicksTotal));
  }

  /** Reuses the slot object unless the weapon changed ("" = empty). */
  private syncSlot(slot: WeaponSlot | null, weapon: string, ammo: number, reloadTicks: number, level: number): WeaponSlot | null {
    if (weapon === "" || !this.world.balance.weapons[weapon]) return null;
    const out = slot && slot.weapon === weapon ? slot : createSlot(this.world.balance, weapon);
    out.ammo = ammo;
    out.reloadTicks = reloadTicks;
    out.level = level > 0 ? level : 1; // Story 5.1: server truth (0 only for an empty slot); HUD and shop read it
    return out;
  }

  private receiveState(state: RunStateView): void {
    if (this.disposed || !state?.players) return;
    if (state.phase === "lobby") return; // a throttled room delivers the lobby's last patches late
    if (this.snapshots.size > 0 && state.tick <= this.snapshots.latestTick) return; // nothing new this patch
    const now = this.now();
    this.takeSnapshot(state);
    this.sampleClock(now, state.tick); // arrival after the dev throttle, if on
  }

  /** Story 8.1 review M3: the last frame's `state.frozen` and link status (edges re-base the clocks). */
  private wasFrozen = false;
  private wasExtracting = false;
  private wasLinkUp = true;

  /**
   * Story 8.1 review M3: when a freeze ends or the same room reconnects (the link was down), the server
   * clock starts again from the newest tick. RR1-N4: during a freeze both clocks hold still (`update`),
   * so the render clock moves on from where it stood (nothing drawn steps back); after a reconnect —
   * the phone may have missed a whole freeze, its estimate ran on — the render clock starts again too,
   * while the reconnecting panel covers the picture. Normal play keeps 8.9's forward-only rules.
   */
  private rebaseAfterGap(now: number): void {
    const state = this.session.room.state;
    const frozen = state?.frozen === true;
    const up = this.linkUp();
    const lifted = this.wasFrozen && !frozen;
    const back = !this.wasLinkUp && up;
    if (lifted || back) {
      this.clock.rebase();
      // RR1-N4: a freeze held the render clock, so it moves on from where it stands (no step back as the overlay
      // lifts); a reconnect (the reconnecting panel covered the picture) starts it again from the newest tick.
      this.delay.rebase(lifted && !back);
      if (state && state.tick > 0) this.sampleClock(now, state.tick);
    }
    const extracting = state?.phase === "extract";
    if (frozen !== this.wasFrozen || back || (extracting && !this.wasExtracting)) for (const s of this.tvSurvivors) s.dropInputs(); // Story 16.4: the server does too
    this.wasFrozen = frozen;
    this.wasExtracting = extracting;
    this.wasLinkUp = up;
  }

  /** Story 8.9: patches and horde frames feed the server clock and the delay's lateness. */
  private sampleClock(now: number, tick: number): void {
    this.clock.sample(now, tick);
    this.delay.sample(now, tick, this.clock.rawOffsetMs);
  }

  /** Story 8.9 (F1): one freeze per episode of the render tick past the newest horde frame. */
  private countFreeze(): void {
    const newest = this.horde.latestTick;
    const frozen = newest >= 0 && this.renderTickNow > newest;
    if (frozen && !this.frozen) this.freezes++;
    this.frozen = frozen;
  }

  /** Others go into the interpolation ring; my own player reconciles the prediction (Story 2.6). */
  private takeSnapshot(state: RunStateView): void {
    this.snapshots.push(state);
    state.players.forEach(this.patchFlame); // Story 5.4: the lost-flame_stopped fallback (fuel stopped falling)
    // Story 3.4: the buildings of this very patch, before the replay (the server moved me with them).
    this.predictor.syncBuildings(state.buildings);
    this.predictor.syncDecay(state.decayStage, state.decayVariants, state.decayFiresOut); // Story 4.5: the same patch's map
    this.predictor.syncObjective(state.objective); // Story 14.5
    this.predictor.syncBoss(state.boss); // Story 6.5 (DD6): the boss's body for the push-out
    if (this.screen) this.patchSurvivors(state);
    const me = state.players.get(this.localPlayerId);
    if (!me) return;
    this.pacing.onPatch(me.inputQueued ?? 0); // Story 8.9 (D5, D6): the server's count of my queued inputs
    this.predictor.reconcile(me.ackSeq, me.x, me.y, me.status, me.slowTicks, me.slowPct, me.knockTicks, me.knockDx, me.knockDy, me.knockStepMm, me.gear, me.grab);
    // Events go out at the tick, patches later on one socket: every server shot for seqs ≤ ack is
    // already counted. Local shots there beyond them were never fired by the server.
    this.fireClock.ack(me.ackSeq);
    const missing = this.fireClock.shotsAcked + this.unpredictedShots - this.serverOwnShots - this.forgivenShots;
    if (missing > 0) this.forgivenShots += missing;
  }

  /** Story 16.4: this patch for every survivor the TV plays; a seat without a body starts over. */
  private patchSurvivors(state: RunStateView): void {
    for (const s of this.tvSurvivors) {
      const p = state.players.get(s.id);
      if (!p || p.heldUntilTick > 0 || p.waiting === true || p.status === "out") {
        s.reset();
        continue;
      }
      s.predictor.syncBuildings(state.buildings);
      s.predictor.syncDecay(state.decayStage, state.decayVariants, state.decayFiresOut);
      s.predictor.syncObjective(state.objective);
      s.predictor.syncBoss(state.boss);
      s.patch(p);
    }
  }

  private receiveEvents(m: SimEventsFlushed): void {
    if (this.disposed || !m || !Array.isArray(m.events) || typeof m.tick !== "number") return;
    this.ctx.tick = m.tick; // Story 5.5: a round's landing tick is relative to its flush
    const measure = this.measuring;
    const now = measure ? this.now() : 0;
    for (const t of m.events) {
      if (!Array.isArray(t)) continue;
      const kind = t[0];
      // Story 2.7, on arrival: my own server hits confirm my apparent ones (full net id, index 1).
      if (measure && kind === NET_EVENT_KIND.ZOMBIE_HIT && typeof t[1] === "number" && this.isMine(t[7]) && this.isGunIndex(t[6])) {
        this.hits.serverHit(t[1], now, this.earlyHitWindowMs());
      } else if (measure && kind === NET_EVENT_KIND.ZOMBIE_KILLED && typeof t[1] === "number") {
        this.hits.serverKilled(t[1]);
      }
      // My own shot and swing already played locally. Safety net: a server shot beyond every shot
      // my fire clock made was not predicted, so it is drawn (at the render tick, like others').
      const played = this.playedAt(t[1]); // Story 16.4: on the TV every survivor's did
      if (kind === NET_EVENT_KIND.MELEE_SWUNG && (played || this.isMine(t[1]))) continue;
      if (kind === NET_EVENT_KIND.WEAPON_FIRED && this.isMine(t[1])) {
        this.serverOwnShots++;
        if (this.serverOwnShots + this.forgivenShots <= this.fireClock.shotsFired + this.unpredictedShots) continue;
        this.unpredictedShots++;
      }
      const e = decodeNetEvent(t, this.ctx);
      if (!e) continue;
      if (played && kind === NET_EVENT_KIND.WEAPON_FIRED) {
        played.serverShot(m.tick, e); // it may well come before the TV plays that input
        continue;
      }
      if (this.isOwnWeaponState(kind, t[1])) {
        if (this.arrival.length < ARRIVAL_EVENTS_MAX) this.arrival.push(e); // my reload sound on time
        continue;
      }
      this.queue.push(m.tick, e);
      // Story 2.5: the full net id (tuple index 1) hides that zombie at the same render tick.
      if (kind === NET_EVENT_KIND.ZOMBIE_KILLED && typeof t[1] === "number") this.horde.killAt(m.tick, t[1]);
    }
  }

  private isMine(slot: number | undefined): boolean {
    return slot !== undefined && slot !== NET_NONE && slot === this.localSlot;
  }

  private isOwnWeaponState(kind: number | undefined, slot: number | undefined): boolean {
    const K = NET_EVENT_KIND;
    return (
      (kind === K.WEAPON_RELOAD_STARTED || kind === K.WEAPON_RELOADED || kind === K.WEAPON_SWAP_STARTED || kind === K.WEAPON_SWAPPED) &&
      (this.isMine(slot) || this.playedAt(slot) !== null)
    );
  }
}
