import { schema, t, type SchemaType } from "@colyseus/schema";
import type {
  BOSS_STATE_FIELDS,
  OBJECTIVE_STATE_FIELDS,
  CAST_STATE_FIELDS,
  BossStateView,
  ObjectiveStateView,
  CastStateView,
  BUILDING_STATE_FIELDS,
  BuildingStateView,
  PLAYER_STATE_FIELDS,
  PlayerStateView,
  PlayerStatus,
  RUN_STATE_FIELDS,
  RunPhase,
  RunStateView,
} from "@topdown/shared";

/**
 * Room state synced to clients (Story 2.1). Stories 2.3, 2.4 and 2.8 extend it; the field names
 * are final (Story 3.1 adds `buildReady` and `buildTicksLeft`). Uses the schema 5 builder API (no decorators). Map keys are player ids `p0`–`p3`.
 */
const playerFields = {
  slot: t.uint8(),
  name: t.string(),
  /** Lobby Ready (Story 2.3); Story 2.8 resets it when the room returns to the lobby. */
  ready: t.boolean().default(false),
  // The fight (Story 2.4), written by `syncState` once per tick.
  /** Metres (float32 ≈ 2 µm at 48 m). */
  x: t.float32().default(0),
  y: t.float32().default(0),
  /** Facing, `quantizeHeading`. */
  heading: t.uint8().default(0),
  /** `Math.ceil` of the World's HP. */
  hp: t.uint16().default(0),
  maxHp: t.uint16().default(0),
  status: t.string<PlayerStatus>().default("alive"),
  /** Seq of the last input applied (Story 2.6 reconciles from it). */
  ackSeq: t.uint32().default(0),
  active: t.uint8().default(0),
  /** Weapon id per slot; "" = empty slot. */
  weapon0: t.string().default(""),
  weapon1: t.string().default(""),
  ammo0: t.uint16().default(0),
  ammo1: t.uint16().default(0),
  reloadTicks0: t.uint16().default(0),
  reloadTicks1: t.uint16().default(0),
  swapTicks: t.uint8().default(0),
  // Story 5.1: each slot's upgrade level (1–4; 0 = empty slot). Changes only on an upgrade or a buy.
  level0: t.uint8().default(0),
  level1: t.uint8().default(0),
  // Story 2.8: downed, revive and the Results screen.
  /** Ticks until a downed player is out (0 when not downed). */
  downedTicksLeft: t.uint16().default(0),
  /** Revive progress, 0–255 = 0–100 %. */
  reviveProgress: t.uint8().default(0),
  /** Zombies killed this run. */
  kills: t.uint16().default(0),
  /** Story 3.1: Ready in the current build phase. */
  buildReady: t.boolean().default(false),
  // Story 3.2: the personal wallet. Only the server's economy system changes it.
  /** Spendable currency. */
  wallet: t.uint32().default(0),
  /** Everything earned this run (never reduced by spending). */
  earned: t.uint32().default(0),
  // Story 3.9: the bite slow, for the client's prediction (`movePlayers` on both sides).
  /** Movement ticks left at reduced speed (≤ 200: `biteSlowS` ≤ 10). */
  slowTicks: t.uint8().default(0),
  /** Speed reduction in integer percent while slowed (≤ 90). */
  slowPct: t.uint8().default(0),
  // Story 5.7: a Brute's knockback, for the client's prediction (`movePlayers` on both sides).
  /** Movement ticks left in the knock (≤ 50: `knockbackS` ≤ 2.5). */
  knockTicks: t.uint8().default(0),
  /** The knock's unit direction × 127 (`player/knockback.ts`). */
  knockDx: t.int8().default(0),
  knockDy: t.int8().default(0),
  /** Its distance per tick in millimetres (1.5 m / 4 ticks = 375). */
  knockStepMm: t.uint16().default(0),
  // Story 5.11: owned gear (bit i = the i-th `gear.json` item). Changes only on a purchase. Appended last.
  gear: t.uint8().default(0),
  // Story 5.11 review L2: ticks the current revive needs (fastest kit in reach; 0 = no revive): the ring's denominator.
  reviveNeed: t.uint8().default(0),
  // Story 5.12: the quick-use slot — the consumable's `consumables.json` index (255 = empty) and the count. On a purchase / use only.
  consumable: t.uint8().default(255),
  consumableCount: t.uint8().default(0),
  // Story 6.11: the evacuation vote (0 none, 1 extract, 2 stay), on change only (F2). Appended last.
  vote: t.uint8().default(0),
  // Story 8.9: my inputs queued on the server when the last tick started (my client slows its steps above 2). Room-only, on change only. Appended last.
  inputQueued: t.uint8().default(0),
  // Story 8.1: 0 = connected, else the World tick the 120 s hold runs out (on change only: a drop / return).
  heldUntilTick: t.uint32().default(0),
  // Story 8.1 (D3): spawn-protection ticks left (40 → 0 once after a mid-wave return; 0 otherwise).
  protectTicks: t.uint8().default(0),
  // Story 7.9: the survivor look code (canonical, decoded in checkAuth), set once at join with `name`; never per tick,
  // kept on a lobby return and by a held seat. Appended last.
  look: t.string().default(""),
  // Story 7.4 (AC 1): the unlock mask, set once at run start (≈ 0 B/s). Appended last.
  unlocks: t.uint32().default(0),
  // Story 7.5 (AC 5): Training levels 0..5, set once at run start (≈ 0 B/s). Appended last.
  trainHp: t.uint8().default(0),
  trainDmg: t.uint8().default(0),
  trainMoney: t.uint8().default(0),
  trainReload: t.uint8().default(0),
  // Story 8.2 (J4): a late joiner watching a wave (or the vote) until the next build start; not in the World. Appended last.
  waiting: t.boolean().default(false),
  // PR #9 review L1: the seat's id (`playerId#generation`), set at join / return; Results match a teammate's find on it.
  seat: t.string().default(""),
  // Story 12.2: in the helicopter (the body is not drawn); on change only (a boarding). Appended last.
  boarded: t.boolean().default(false),
  // Story 15.7: a Grabber's hold, as one text (this schema has few of its 63 fields left); on change only. Appended last.
  grab: t.string().default(""),
  // Story 16.8: this person's number in this room (ids and seats move with a saved game opened in the lobby); set at join. Appended last.
  who: t.uint16().default(0),
};
export const PlayerState = schema(playerFields, "PlayerState");
export type PlayerState = SchemaType<typeof PlayerState>;

/**
 * Story 3.4: one placed building (map key: its id as a string). Every field but `hp` is written once
 * when it is placed; `hp` only when it changes (Stories 3.5, 3.7): an idle building costs no bytes.
 */
const buildingFields = {
  type: t.string().default(""),
  owner: t.string().default(""),
  gx: t.uint8().default(0),
  gy: t.uint8().default(0),
  rot: t.uint8().default(0),
  hp: t.uint16().default(0),
  /** Story 5.14: a bear trap's jaws (0 armed, 1 holding, 2 sprung), written on change only; 0 for other types. */
  trap: t.uint8().default(0),
  /** Story 15.6: a Lineman switched this machine off, written on change only; false for every other type. */
  off: t.boolean().default(false),
};
export const BuildingState = schema(buildingFields, "BuildingState");
export type BuildingState = SchemaType<typeof BuildingState>;

/**
 * Story 6.5: the Behemoth's record (one nested schema; brief line 11). `syncState` writes each field
 * on change only: position + heading while it walks, hp on hits, the attack fields once per attack.
 */
const bossFields = {
  state: t.uint8().default(0),
  x: t.float32().default(0),
  y: t.float32().default(0),
  heading: t.uint8().default(0),
  hp: t.uint32().default(0),
  maxHp: t.uint32().default(0),
  number: t.uint8().default(0),
  look: t.uint8().default(0),
  /** The target's player slot (255 = none). */
  target: t.uint8().default(255),
  enraged: t.boolean().default(false),
  atkId: t.uint16().default(0),
  atkKind: t.uint8().default(0),
  atkStart: t.uint32().default(0),
  atkHit: t.uint32().default(0),
  atkX: t.float32().default(0),
  atkY: t.float32().default(0),
  atkR: t.float32().default(0),
  // Story 6.6: the charge lane's stop point + CRASH flag, the throw's chunk source (visual).
  atkEndX: t.float32().default(0),
  atkEndY: t.float32().default(0),
  atkCrash: t.boolean().default(false),
  atkSrc: t.uint8().default(0),
  atkSrcX: t.float32().default(0),
  atkSrcY: t.float32().default(0),
};
export const BossState = schema(bossFields, "BossState");
export type BossState = SchemaType<typeof BossState>;

/** Story 14.5: the side objective (one nested schema); `syncState` writes each field on change only. */
const objectiveFields = {
  kind: t.uint8().default(255),
  look: t.uint8().default(0),
  state: t.uint8().default(0),
  stateTick: t.uint32().default(0),
  x: t.uint16().default(0),
  y: t.uint16().default(0),
  progress: t.uint16().default(0),
  solid: t.uint8().default(0),
  openTick: t.int32().default(-1),
  dropPhase: t.uint8().default(0),
  dropPhaseTick: t.uint32().default(0),
  dropX: t.uint16().default(0),
  dropY: t.uint16().default(0),
  dropWeapon: t.uint8().default(255),
  dropClaimSlot: t.uint8().default(255),
  dropClaimTicks: t.uint8().default(0),
};
export const ObjectiveState = schema(objectiveFields, "ObjectiveState");
export type ObjectiveState = SchemaType<typeof ObjectiveState>;

/** Stories 15.1, 15.2: the run's cast and the mask of its still bodies (one nested schema: `RunState` is close to Colyseus's 63 fields); written on change only. */
const castFields = {
  coming: t.uint8().default(0),
  types: t.uint32().default(0), // Story 15.2
  bodies: t.uint16().default(0),
  looterLeft: t.uint8().default(0), // Story 15.3
  looterBag: t.uint8().default(0),
  pairA: t.uint16().default(0), // Story 15.8
  pairB: t.uint16().default(0),
  pairKind: t.uint8().default(0),
};
export const CastState = schema(castFields, "CastState");
export type CastState = SchemaType<typeof CastState>;

const runFields = {
  phase: t.string<RunPhase>().default("lobby"),
  hostSlot: t.uint8().default(0),
  players: t.map(PlayerState),
  /** Story 3.4: placed buildings by id. */
  buildings: t.map(BuildingState),
  /** World tick of the values in this patch (Story 2.4). */
  tick: t.uint32().default(0),
  wave: t.uint16().default(0),
  remaining: t.uint16().default(0),
  aliveCount: t.uint16().default(0),
  /** Story 2.8: the wave the team reached, set with phase "results". */
  resultWave: t.uint16().default(0),
  /** Story 6.11: how the run ended ("wiped" | "extracted" | "lost"), set with phase "results" ("" otherwise). Replaces 3.10's `resultHeldOut`. */
  resultEnding: t.string().default(""),
  /** Story 3.1: ticks left in the build phase (0 outside a build). */
  buildTicksLeft: t.uint16().default(0),
  /** Story 2.10: the test scenario this room runs ("" = a normal game); the overlay tags it. */
  scenario: t.string().default(""),
  /** Story 4.4: the run's seed (uint32; written once per run by `syncState`). Results and the overlay show it. */
  runSeed: t.uint32().default(0),
  /** Story 4.5: the decay stage (0 in the lobby); written by `syncState` only when it changes (a build start). */
  decayStage: t.uint8().default(0),
  /** Story 4.5: the run's chosen variation candidates (bitmask; once per run). */
  decayVariants: t.uint32().default(0),
  /** Story 4.8: bit i = the map's i-th ignite has burned out (on change only: a build start). */
  decayFiresOut: t.uint32().default(0),
  /** Story 6.3: the blackout level (0 = off; 1–100 = % light unlit ground keeps), on change only. */
  blackoutPct: t.uint8().default(0),
  /** Story 6.3: the darkness is drawn at half strength (6.4: build phases at stage 5), on change only. */
  halfDark: t.boolean().default(false),
  /** Story 6.5: the Behemoth (state NONE outside a boss fight). */
  boss: BossState,
  objective: ObjectiveState, // Story 14.5
  cast: CastState, // Story 15.1
  // Story 6.8 (brief 14): the active special event (late join / woken tab draws its marker from these).
  // Written by `syncState` on change only; never the schedule (D8). 6.9 / 6.10 append theirs.
  /** `EVENT_KINDS` index (255 = none). */
  eventKind: t.uint8().default(255),
  /** `EVENT_PHASE`. */
  eventPhase: t.uint8().default(0),
  eventStartTick: t.uint32().default(0),
  eventPhaseTick: t.uint32().default(0),
  /** The marker, in centimetres. */
  eventX: t.uint16().default(0),
  eventY: t.uint16().default(0),
  /** The stampede's lane (`map.stampedeLanes` index; 255 = none). */
  eventLane: t.uint8().default(255),
  /** Story 6.11: ticks left in the evacuation vote (0 outside one), synced every tick of a vote (40 B/s for 15 s). */
  voteTicksLeft: t.uint16().default(0),
  /** Story 6.12: the team chose Stay (endless), on change only. */
  endless: t.boolean().default(false),
  // Story 6.9: the supply crate (on change only): weapon index (255 none), the claimant's slot (255 none), its ticks.
  crateWeapon: t.uint8().default(255),
  crateClaimSlot: t.uint8().default(255),
  crateClaimTicks: t.uint8().default(0),
  // Story 6.10: the survivor NPC (cm, hp, `NPC_STATE`, look 0–2, leader slot 255 none) and its safe flag (cm).
  npcX: t.uint16().default(0),
  npcY: t.uint16().default(0),
  npcHp: t.uint8().default(0),
  npcState: t.uint8().default(0),
  npcLook: t.uint8().default(0),
  npcLeaderSlot: t.uint8().default(255),
  safeX: t.uint16().default(0),
  safeY: t.uint16().default(0),
  // Story 8.1 (F6, D5): nobody connected (or the 3-2-1 running): the World is not stepped; the count 3 → 2 → 1.
  frozen: t.boolean().default(false),
  resumeIn: t.uint8().default(0),
  // Story 7.12: the loot bag (one record, set on drop / pick-up / expiry only; never per tick, never the plan).
  /** `LOOT_BAG` (0 none, 1 out, 2 found, 3 gone). */
  lootBagState: t.uint8().default(0),
  /** Its centre (m) and the server tick it is gone at. */
  lootBagX: t.float32().default(0),
  lootBagY: t.float32().default(0),
  lootBagUntilTick: t.uint32().default(0),
  /** Its look (0–4: LB4–LB8). */
  lootBagVariant: t.uint8().default(0),
  // Story 7.7: the run's district (the host's pick in the lobby) and the districts anyone in the lobby has (bit i = list index).
  district: t.string().default("downtown"),
  districtsOpen: t.uint8().default(1),
  // Story 11.7: the host's typed city code ("" none; lobby), and the run's city (written at Start: every phone builds it itself).
  cityCode: t.string().default(""),
  twist: t.uint8().default(0), // Story 14.1
  bountyZombie: t.uint16().default(65535),
  citySeed: t.uint32().default(0),
  /** The city's generator version; 0 = not a Random city run. */
  cityVersion: t.uint8().default(0),
  // Story 8.3 (AC 11): the remembered seats as JSON [[playerId, name], …] ("" none), for the host's Players list. On change only.
  leftSeats: t.string().default(""),
  // Story 8.6 (E8-R1): a resumed run's lobby shows "Resuming · <district> · wave N" (0 = not a resume). On change only.
  resumeWave: t.uint16().default(0),
  // Story 12.2: the extraction's lift-off tick (−1 = still on the pad); the client's fly-out is a pure function of it. On change only.
  liftedAtTick: t.int32().default(-1),
  // Story 12.2 review L6: the extraction's start tick (−1 none) and its timeout cut (12.3's timeline online). On change only.
  extractStartTick: t.int32().default(-1),
  extractCut: t.boolean().default(false),
  // Story 14.2: the difficulty (the host's lobby pick, or a resumed save's) and the levels anyone in the lobby has opened. On change only.
  difficulty: t.uint8().default(0),
  difficultyOpen: t.uint8().default(1),
};
export const RunState = schema(runFields, "RunState");
export type RunState = SchemaType<typeof RunState>;

// Compile-time drift check: the client reads `room.state` through these plain views.
type Assert<T extends true> = T;
type Assignable<A, B> = [A] extends [B] ? true : false;
export type RunStateMatchesView = Assert<Assignable<RunState, RunStateView>>;
export type PlayerStateMatchesView = Assert<
  Assignable<PlayerState, PlayerStateView>
>;
export type BuildingStateMatchesView = Assert<Assignable<BuildingState, BuildingStateView>>;
// Retro A2: the schema's field names are exactly the shared key lists the client's full state copies
// (the `?lag` dev throttle) iterate. A schema field missing from them is a compile error here.
type SameKeys<A, B> = [keyof A] extends [keyof B]
  ? [keyof B] extends [keyof A]
    ? true
    : false
  : false;
export type PlayerFieldsMatchKeyList = Assert<
  SameKeys<typeof playerFields, typeof PLAYER_STATE_FIELDS>
>;
export type RunFieldsMatchKeyList = Assert<
  SameKeys<Omit<typeof runFields, "players" | "buildings" | "boss" | "objective" | "cast">, typeof RUN_STATE_FIELDS>
>;
export type BuildingFieldsMatchKeyList = Assert<SameKeys<typeof buildingFields, typeof BUILDING_STATE_FIELDS>>;
export type ObjectiveStateMatchesView = Assert<Assignable<ObjectiveState, ObjectiveStateView>>;
export type CastStateMatchesView = Assert<Assignable<CastState, CastStateView>>;
export type CastFieldsMatchKeyList = Assert<SameKeys<typeof castFields, typeof CAST_STATE_FIELDS>>;
export type BossStateMatchesView = Assert<Assignable<BossState, BossStateView>>;
export type ObjectiveFieldsMatchKeyList = Assert<SameKeys<typeof objectiveFields, typeof OBJECTIVE_STATE_FIELDS>>;
export type BossFieldsMatchKeyList = Assert<SameKeys<typeof bossFields, typeof BOSS_STATE_FIELDS>>;
