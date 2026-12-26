import type { BossStateView, BuildingStateView, CastStateView, ObjectiveStateView, PlayerStateView, RunPhase, RunStateView } from "@topdown/shared";
import { BYTES, NEUTRAL_INPUT, decodeInput, type PlayerInput } from "@topdown/shared";
import type { NetRoomLike } from "./session";

/** Test helpers (Story 2.4): a plain room state and a fake room behind `NetRoomLike`. */
export type FakePlayer = { -readonly [K in keyof PlayerStateView]: PlayerStateView[K] };

export function fakePlayer(slot: number, over: Partial<FakePlayer> = {}): FakePlayer {
  return {
    slot,
    name: `P${slot}`,
    ready: true,
    x: 0,
    y: 0,
    heading: 0,
    hp: 100,
    maxHp: 100,
    status: "alive",
    ackSeq: 0,
    active: 0,
    weapon0: "pistol",
    weapon1: "",
    ammo0: 12,
    ammo1: 0,
    reloadTicks0: 0,
    reloadTicks1: 0,
    swapTicks: 0,
    level0: 1, // Story 5.1
    level1: 0,
    downedTicksLeft: 0,
    reviveProgress: 0,
    kills: 0,
    buildReady: false,
    wallet: 100,
    earned: 0,
    slowTicks: 0,
    grab: "",
    slowPct: 0,
    knockTicks: 0, // Story 5.7
    knockDx: 0,
    knockDy: 0,
    knockStepMm: 0,
    gear: 0, // Story 5.11
    reviveNeed: 0,
    consumable: 255, // Story 5.12
    consumableCount: 0,
    vote: 0, // Story 6.11
    inputQueued: 0, // Story 8.9
    heldUntilTick: 0, // Story 8.1
    protectTicks: 0,
    look: "", // Story 7.9
    unlocks: 0xffffffff, // Story 7.4: every unlock (like a test World)
    trainHp: 0, // Story 7.5
    trainDmg: 0,
    trainMoney: 0,
    trainReload: 0,
    waiting: false, // Story 8.2
    seat: "", // PR #9 review L1
    who: 0, // Story 16.8
    boarded: false, // Story 12.2
    ...over,
  };
}

export type FakeBuilding = { -readonly [K in keyof BuildingStateView]: BuildingStateView[K] };

export interface FakeState {
  phase: RunPhase;
  hostSlot: number;
  players: Map<string, FakePlayer>;
  /** Story 3.4: by building id (as a string). */
  buildings: Map<string, FakeBuilding>;
  tick: number;
  wave: number;
  remaining: number;
  aliveCount: number;
  resultWave: number;
  resultEnding: string;
  buildTicksLeft: number;
  scenario: string;
  /** Story 4.4. */
  runSeed: number;
  /** Story 4.5. */
  decayStage: number;
  decayVariants: number;
  /** Story 4.8. */
  decayFiresOut: number;
  /** Story 6.3. */
  blackoutPct: number;
  halfDark: boolean;
  /** Story 6.8: the active special event. */
  eventKind: number;
  twist: number;
  bountyZombie: number;
  eventPhase: number;
  eventStartTick: number;
  eventPhaseTick: number;
  eventX: number;
  eventY: number;
  eventLane: number;
  voteTicksLeft: number;
  endless: boolean;
  /** Story 6.5: the boss record. */
  boss: FakeBoss;
  /** Story 14.5. */
  objective: { -readonly [K in keyof ObjectiveStateView]: ObjectiveStateView[K] };
  /** Story 15.1. */
  cast: { -readonly [K in keyof CastStateView]: CastStateView[K] };
  /** Story 6.9: the crate. */
  crateWeapon: number;
  crateClaimSlot: number;
  crateClaimTicks: number;
  /** Story 6.10: the survivor NPC and its flag. */
  npcX: number;
  npcY: number;
  npcHp: number;
  npcState: number;
  npcLook: number;
  npcLeaderSlot: number;
  safeX: number;
  safeY: number;
  frozen: boolean; // Story 8.1
  resumeIn: number;
  /** Story 7.12: the loot bag record. */
  lootBagState: number;
  lootBagX: number;
  lootBagY: number;
  lootBagUntilTick: number;
  lootBagVariant: number;
  /** Story 7.7. */
  district: string;
  leftSeats: string; // Story 8.3
  districtsOpen: number;
  difficulty: number; // Story 14.2
  difficultyOpen: number;
  /** Story 11.7. */
  cityCode: string;
  citySeed: number;
  cityVersion: number;
  /** Story 12.2: the extraction's lift-off tick (−1 = none). */
  liftedAtTick: number;
  extractStartTick: number;
  extractCut: boolean;
}

export type FakeBoss = { -readonly [K in keyof BossStateView]: BossStateView[K] };

/** Story 6.5: a boss record with every field at the schema default (state NONE). */
export function fakeBoss(over: Partial<FakeBoss> = {}): FakeBoss {
  return { state: 0, x: 0, y: 0, heading: 0, hp: 0, maxHp: 0, number: 0, look: 0, target: 255, enraged: false, atkId: 0, atkKind: 0, atkStart: 0, atkHit: 0, atkX: 0, atkY: 0, atkR: 0, atkEndX: 0, atkEndY: 0, atkCrash: false, atkSrc: 0, atkSrcX: 0, atkSrcY: 0, ...over };
}

export function fakeState(players: FakePlayer[] = []): FakeState {
  return {
    phase: "wave",
    hostSlot: 0,
    players: new Map(players.map((p) => [`p${p.slot}`, p])),
    buildings: new Map(),
    tick: 0,
    wave: 0,
    remaining: 0,
    aliveCount: players.length,
    resultWave: 0,
    resultEnding: "",
    buildTicksLeft: 0,
    scenario: "",
    runSeed: 0,
    decayStage: 1,
    decayVariants: 0,
    decayFiresOut: 0,
    blackoutPct: 0,
    halfDark: false,
    eventKind: 255, // Story 6.8: none
    twist: 0, // Story 14.1
    bountyZombie: 65535,
    eventPhase: 0,
    eventStartTick: 0,
    eventPhaseTick: 0,
    eventX: 0,
    eventY: 0,
    eventLane: 255,
    voteTicksLeft: 0, // Story 6.11
    endless: false, // Story 6.12
    boss: fakeBoss(),
    objective: { kind: 255, look: 0, state: 0, stateTick: 0, x: 0, y: 0, progress: 0, solid: 0, openTick: -1, dropPhase: 0, dropPhaseTick: 0, dropX: 0, dropY: 0, dropWeapon: 255, dropClaimSlot: 255, dropClaimTicks: 0 },
    cast: { coming: 0, types: 0, bodies: 0, looterLeft: 0, looterBag: 0, pairKind: 0, pairA: 0, pairB: 0 }, // Story 15.1
    crateWeapon: 255, // Story 6.9: none
    crateClaimSlot: 255,
    crateClaimTicks: 0,
    npcX: 0, // Story 6.10
    npcY: 0,
    npcHp: 0,
    npcState: 0,
    npcLook: 0,
    npcLeaderSlot: 255,
    safeX: 0,
    safeY: 0,
    frozen: false, // Story 8.1
    resumeIn: 0,
    lootBagState: 0, // Story 7.12: none
    lootBagX: 0,
    lootBagY: 0,
    lootBagUntilTick: 0,
    lootBagVariant: 0,
    district: "downtown", // Story 7.7
    districtsOpen: 1,
    difficulty: 0, // Story 14.2
    difficultyOpen: 1,
    cityCode: "", // Story 11.7
    citySeed: 0,
    cityVersion: 0,
    leftSeats: "", // Story 8.3
    liftedAtTick: -1, // Story 12.2
    extractStartTick: -1,
    extractCut: false,
  };
}

export class FakeRoom implements NetRoomLike {
  readonly sent: { type: string; message: unknown }[] = [];
  readonly handlers = new Map<string | number, ((m: unknown) => void)[]>();
  readonly stateListeners = new Set<(s: RunStateView) => void>();
  left = 0;
  readonly onStateChange: NetRoomLike["onStateChange"];

  constructor(public state: FakeState = fakeState()) {
    const listeners = this.stateListeners;
    const fn = (cb: (s: RunStateView) => void): void => {
      listeners.add(cb);
    };
    fn.remove = (cb: (s: RunStateView) => void): void => {
      listeners.delete(cb);
    };
    this.onStateChange = fn;
  }

  send(type: string, message: unknown): void {
    this.sent.push({ type, message: structuredClone(message) }); // the SDK encodes at once
  }

  /**
   * Story 8.11: binary messages, copied (the SDK copies at once), kept in `sent` under `bytes:<type>` (so tests that
   * clear `sent` clear them too); `inputsSent()` decodes the inputs.
   */
  sendBytes(type: number, bytes: Uint8Array): void {
    this.sent.push({ type: `bytes:${type}`, message: bytes.slice() });
  }

  /** Story 8.11: every `BYTES.INPUT` sent so far, decoded like the server does (a bad one throws: tests must notice). */
  inputsSent(): PlayerInput[] {
    return this.sentOf(`bytes:${BYTES.INPUT}`).map((b) => {
      const out = { ...NEUTRAL_INPUT };
      if (!decodeInput(b as Uint8Array, out)) throw new Error("FakeRoom: an input the server would refuse");
      return out;
    });
  }

  onMessage<T>(type: string | number, cb: (m: T) => void): () => void {
    const list = this.handlers.get(type) ?? [];
    list.push(cb as (m: unknown) => void);
    this.handlers.set(type, list);
    return () => list.splice(list.indexOf(cb as (m: unknown) => void), 1);
  }

  leave(): void {
    this.left++;
  }

  /** The server sent `type` (a number: a binary message). */
  deliver(type: string | number, message: unknown): void {
    for (const h of this.handlers.get(type) ?? []) h(message);
  }

  /** A patch arrived: notify listeners. */
  patch(): void {
    for (const l of this.stateListeners) l(this.state);
  }

  sentOf(type: string): unknown[] {
    return this.sent.filter((s) => s.type === type).map((s) => s.message);
  }
}
