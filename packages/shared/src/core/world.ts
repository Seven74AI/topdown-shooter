import { createObjectiveState, type ObjectiveState } from "../objectives/objectiveState";
import type { Balance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import type { PlayerInput } from "../net/input";
import { PLACEHOLDER_MAP, type DistrictMap } from "../map/placeholderMap";
import { createWaveState, type WaveState } from "../waves/waveDirector";
import { createRunState, type RunState } from "../run/runStateMachine";
import type { PlayerState } from "../player/player";
import { GRID_CELL_M, PROJECTILE_POOL_CAPACITY, ZOMBIE_POOL_CAPACITY } from "../config/constants";
import { createProjectilePool, type ProjectilePool } from "../combat/projectilePool";
import { createZombiePool, type ZombiePool } from "../zombies/zombiePool";
import type { ZombieTypeId } from "../zombies/zombieTypes";
import { createSpatialGrid, type SpatialGrid } from "./spatialGrid";
import { EventBus } from "./eventBus";
import { createEconomyState, type EconomyState } from "../economy/economy";
import { createBuildingState, type BuildingState } from "../buildings/buildings";
import { createPathingState, updatePathing, type PathingState } from "../zombies/flowField";
import { createObstacles, type ObstacleState } from "../map/obstacles";
import { createTwistState, type TwistState } from "../twists/twistState";
import { createCastState, type CastState } from "../waves/cast";
import { createChainedState, type ChainedState } from "../zombies/chained";
import { createLooterState, type LooterState } from "../zombies/looter";
import { createBodyState, type BodyState } from "../bodies/bodies";
import { FIRST_DECAY_STAGE } from "../map/decayStage";
import { createDecayState, pickDecayVariants, type DecayState } from "../decay/decayState";
import { createSeedStreams, type SeedStreams } from "./seedStreams";
import { createRewoundView, createZombieHistory, recordZombieHistory, type RewoundView, type ZombieHistory } from "../combat/rewind";
import { DEFAULT_SYSTEMS, SYSTEM_ORDER, type Systems } from "./systems";
import { createSpitPool, type SpitPool } from "../zombies/spitPool";
import { createAreaPool, type AreaPool } from "../hazards/areaPool";
import { createGrenadePool, type GrenadePool } from "../combat/grenades";
import { createBlastQueue, type BlastQueue } from "../zombies/bloater";
import { createMolotovZones, type MolotovZones } from "../hazards/molotov";
import { createLightState, type LightState } from "../decay/lightState";
import { createShopOffers, type ShopOffers } from "../economy/shopOffers";
import { createSpecialEventState, type SpecialEventState } from "../events/eventState";
import { createBossState, recordBossHistory, type BossState } from "../boss/bossState";
import { createLootState, type LootState } from "../loot/lootBag";
import { makeLootPlan } from "../loot/lootPlan";
import { createExtractState, extractInputs, type ExtractState } from "../run/extract";

/** The whole simulation state. A plain object so it can be snapshotted (Story 8.4). */
export interface World {
  /** Ticks stepped so far. */
  tick: number;
  readonly balance: Balance;
  /** Run seed (uint32). */
  readonly seed: number;
  /**
   * Story 4.4: the run's named random streams (`core/seedStreams.ts`), all derived from `seed`. The
   * only randomness of the simulation: draw from the stream the choice belongs to.
   */
  readonly streams: SeedStreams;
  readonly events: EventBus;
  /** Latest input per player id, set by `setInput()`. */
  readonly pendingInputs: Map<string, PlayerInput>;
  /** Inputs applied this tick (copied by the input system). */
  readonly inputs: Map<string, PlayerInput>;
  /** `seq` of the input last applied per player (edge flags fire once per seq). */
  readonly lastAppliedSeq: Map<string, number>;
  /**
   * The district (Story 4.1): bounds, spawn points, static collision boxes, cover, hazards. Frozen
   * shared data; the game's hosts pass `DOWNTOWN_MAP`, tests default to the open `PLACEHOLDER_MAP`.
   */
  readonly map: DistrictMap;
  /**
   * Story 4.2: the obstacles active at the current decay stage (`map/obstacles.ts`): map collision
   * boxes + active cover for bodies and the nav grid, map boxes + cars/bus for shots. Every
   * collision and shot test reads these lists, never `map.solids` / `map.cover` directly.
   */
  readonly obstacles: ObstacleState;
  /**
   * Story 4.5: the decay stage, the run's variation choices (picked once at creation from
   * `streams.decay`) and the fire records (`decay/decayState.ts`). Changed only by `applyDecayStage`.
   */
  readonly decay: DecayState;
  /** Players by id (Epic 1: one player, "local"). */
  readonly players: Map<string, PlayerState>;
  /**
   * Story 8.1: players on hold (dropped or quiet, `player/hold.ts`), by id. Out of the World: no
   * system's `players` loop sees them (not a target, not hurt, not in the wipe check); only the pay
   * path (`earn`, F5) finds them. `returnPlayer` puts them back exactly as held. In `snapshotWorld`.
   */
  readonly heldPlayers: Map<string, HeldPlayer>;
  /** Zombie storage (struct-of-arrays pool). */
  readonly zombies: ZombiePool;
  /** Spatial hash grid over zombies, rebuilt each tick by the zombie system. */
  readonly zombieGrid: SpatialGrid;
  /** Projectiles in flight (struct-of-arrays pool). */
  readonly projectiles: ProjectilePool;
  /** Wave director state. */
  readonly waves: WaveState;
  /** Story 3.1: the run's phase and build timer (`run/runStateMachine.ts`); starts in "lobby". */
  readonly run: RunState;
  /** Debug switches (Story 1.11). Set only by dev cheats and the fixed `?stress` scenario. */
  readonly debug: WorldDebug;
  /** Story 2.8: no player was standing; `team.wiped` was emitted (once). The run is over. */
  teamWiped: boolean;
  /** Story 3.2: who damaged each zombie (assist credit). Wallets live on the players. */
  readonly economy: EconomyState;
  /**
   * Story 3.4: placed buildings (`buildings/buildings.ts`), sorted by id; they block players and
   * zombies (`buildings/collision.ts`). The client's mirror and prediction Worlds copy them from schema.
   */
  readonly buildings: BuildingState;
  /**
   * Story 3.5: the 0.5 m nav grid and the zombies' flow field (`zombies/flowField.ts`), advanced by
   * the `buildings` system on server and solo. Derived from players and buildings; never synced.
   */
  readonly pathing: PathingState;
  /**
   * Story 2.12: zombie positions of the last ticks for rewound hit tests (`combat/rewind.ts`),
   * recorded at the end of `step()` only when enabled (the server with lag compensation; never solo).
   */
  readonly zombieHistory: ZombieHistory;
  /** Story 2.12: scratch for the rewound zombie view (not simulation state; never snapshotted). */
  readonly rewoundView: RewoundView;
  /** Story 5.6: Spitter globs in flight (pool sized by `zombies.json › spitCaps.maxLiveSpits`). */
  readonly spits: SpitPool;
  /** Story 5.6 (D5): ground damage areas — acid puddles (pool sized by `spitCaps.maxLivePuddles`). */
  readonly areas: AreaPool;
  /**
   * Story 5.4: the flame slot table — slot `s` (0–3) → the id of the player holding it (null: free).
   * A player's flame slot indexes the per-(body, flamer) flame clocks and a zombie's igniter
   * (`combat/flame.ts`); assigned in `addPlayer` (the wire slot when it is free), freed in `removePlayer`.
   */
  readonly flameSlots: (string | null)[];
  /** Story 5.5: lobbed rounds in flight (pool sized by `combat.json › explosion.maxLiveRounds`). */
  readonly grenades: GrenadePool;
  /** Story 5.8: queued Bloater blasts (chain links wait a tick; ring of `zombies.json › blasts.queueCapacity`). */
  readonly blasts: BlastQueue;
  /** Story 5.8: Bloater gas clouds (an area pool of kind GAS, `blasts.maxGasClouds`). */
  readonly gas: AreaPool;
  /** Story 5.12: molotov fire zones (an area pool of kind FIRE, `consumables.json › maxLiveMolotovZones`). */
  readonly molotovs: MolotovZones;
  /**
   * Story 5.10: the light sources (floodlights + burning fires, `decay/lightState.ts`). DERIVED on
   * every copy from the buildings and `decay.fires` (never synced, never snapshotted).
   */
  readonly lights: LightState;
  /**
   * Story 5.13: every player slot's stored card offer (`economy/shopCards.ts`), drawn at each build
   * start from `streams.shop`; changed only by a buy (sold) or a paid reroll. In `snapshotWorld`.
   */
  readonly shop: ShopOffers;
  /**
   * Story 6.5: the Behemoth's record (`boss/bossState.ts`): server truth, in `snapshotWorld`. Server
   * and solo run `updateBoss`; the client's mirror copies it from the room state (the Predictor reads
   * its body for the push-out, D1).
   */
  readonly boss: BossState;
  /**
   * Story 6.8: the special events (`events/eventState.ts`): the run's schedule, the active event and
   * its records. Server truth, in `snapshotWorld`; server and solo run `updateSpecialEvents`, the
   * client's mirror copies the active event from the room state.
   */
  readonly special: SpecialEventState;
  /** Story 14.1: the run's wave twists (`twists/twists.ts`); the client's mirror has only `current` and `bountyId`. */
  readonly twists: TwistState;
  /** Story 15.1: the run's special zombies (`waves/cast.ts`); the client's mirror has only `coming`. */
  readonly cast: CastState;
  /** Story 15.8: the Chained: who is tied to whom, and their line of the last ticks (`zombies/chained.ts`). */
  chained: ChainedState;
  /** Story 15.3: the running Looter's seconds and bag, for the clients (`zombies/looter.ts`). */
  readonly looter: LooterState;
  /** Story 15.2: the still bodies in the streets (`bodies/bodies.ts`); only the mask is synced, every host works out the places. */
  readonly bodies: BodyState;
  /** Story 14.5: the run's side objective (synced to clients; drawn and run by the server and solo). */
  readonly objective: ObjectiveState;
  /**
   * Story 7.12: the surprise loot bag (`loot/lootBag.ts`): the run's plan (from the salted `loot`
   * stream, made in `createWorld`; never on the wire), the kill count and the bag. Server truth, in
   * `snapshotWorld`; the client's mirror copies the bag from the room's `lootBag*` record.
   */
  readonly loot: LootState;
  /** Story 12.2: the extraction (walk, boarding, lift-off, fly-out; `run/extract.ts`). Never saved. */
  readonly extract: ExtractState;
  /**
   * Story 10.12 (Q4 B, B6): the player ids an admin's online God mode protects (only their own survivor). Not saved, not
   * in the digest: a resume or a restart starts without it. `world.debug.godMode` still spares everyone (solo, bots, ?stress).
   */
  readonly godPlayers: Set<string>;
  // Later stories add their state here (players 1.3, zombies 1.4, projectiles 1.5, waves 1.7 …).
}

/** Story 8.1: a held player and when the hold began (to replay a build start they missed on return). */
export interface HeldPlayer {
  readonly player: PlayerState;
  /** Review H1: `buildStartIndex` at the hold (a build start was missed iff it grew). */
  readonly buildIdx: number;
  /** World tick of the hold (review M1 / B15: a hold shorter than `returnMinHoldTicks` returns in place, unprotected). */
  readonly atTick: number;
}

export interface WorldDebug {
  /** The player takes no damage (contact damage is skipped). */
  godMode: boolean;
  /**
   * Story 3.9 dev hook, kept by Story 3.10 as an override: wave zombies cycle through these types
   * (`?wavemix=` solo, `DEV_WAVE_MIX` on the server) instead of the wave's `waves.json › mix`.
   * null = the real composition.
   */
  waveMix: readonly ZombieTypeId[] | null;
  /**
   * Story 4.5 dev override (server `DEV_DECAY_STAGES=2,3`, dev only): the stage per wave instead of
   * `decay.json › stageByWave`. null = the real table. (Story 4.2's `decayStage` override is gone:
   * the solo cheat now changes the real stage through the DecaySystem.)
   */
  decayStageByWave: readonly number[] | null;
  /**
   * Story 5.13 dev override (server `DEV_SHOP_CARDS=flamethrower,revive_kit`, solo `?shopcards=`; dev
   * builds only): the build-start offer of every build starts with these items (the rest from the
   * stream). null = the real draw.
   */
  shopCards: readonly string[] | null;
  /**
   * Story 6.5 dev override (server `DEV_BOSS_WAVES=3`, solo `?bosswave=3`; dev builds only): the
   * Behemoth's waves instead of `boss.json › bossWaves`. null = the real list.
   */
  bossWaves: readonly number[] | null;
  /** Story 6.5 dev (`?bosshp=`, tests only): the boss's HP × this. 1 = real. */
  bossHpScale: number;
  /**
   * Story 6.8 dev override (server `DEV_EVENTS=car_alarm@3,stampede@4`, solo `?events=`; dev builds
   * only): the run's schedule instead of the `events` stream's draw (each at `startFractionMin`).
   * null = the real draw.
   */
  events: readonly { readonly kind: string; readonly wave: number }[] | null;
  /**
   * Story 14.5 dev override (server `DEV_OBJECTIVE=truck:1@4`, solo `?objective=`; dev builds only): the run's side
   * objective instead of its own draw: prop, look index and wave, special event or not. null = the real draw.
   */
  objective: { readonly kind: string; readonly look: number; readonly wave: number } | null;
  /**
   * Story 15.1 dev override (server `DEV_CAST=riot@2,screamer@3`, solo `?cast=`; dev builds only): the run's special
   * zombies and their first waves instead of the draw (`waves/cast.ts › parseDevCast`). null = the real draw.
   */
  cast: readonly { readonly type: ZombieTypeId; readonly wave: number }[] | null;
}

export interface CreateWorldOptions {
  balance: Balance;
  seed: number;
  /** District; defaults to the open test street (`PLACEHOLDER_MAP`). The game passes `DOWNTOWN_MAP`. */
  map?: DistrictMap;
  /** Tests only: replace systems by name. */
  systems?: Partial<Systems>;
  /**
   * Story 7.12: the loot plan. `salt` = the server's secret u32 (D3; default 0: tests, replays);
   * `prevVariant` = the look of this server's previous bag (7-UI-6: never twice in a row; −1 none);
   * `off` = no plan (offline practice, D2; the client's mirror and prediction Worlds). Default: a plan, salt 0.
   */
  loot?: { readonly salt?: number; readonly prevVariant?: number; readonly off?: boolean };
}

/** Systems are kept outside the World so snapshots and deep-equal checks never see functions. */
const worldSystems = new WeakMap<World, Systems>();

const DT_TOLERANCE = 1e-9;

export function createWorld(opts: CreateWorldOptions): World {
  const seed = opts.seed >>> 0;
  const map = opts.map ?? PLACEHOLDER_MAP;
  // Story 4.5 DecayTimeline: the run's variation candidates, picked once from the `decay` stream.
  const lootSalt = (opts.loot?.salt ?? 0) >>> 0;
  const streams = createSeedStreams(seed, lootSalt);
  const decay = createDecayState(pickDecayVariants(map, streams.decay), map, opts.balance.decay.fire.radiusM);
  // Story 4.2: a new World is at the first decay stage.
  const obstacles = createObstacles(map, FIRST_DECAY_STAGE, decay.variants);
  const world: World = {
    tick: 0,
    balance: opts.balance,
    seed,
    streams,
    events: new EventBus(),
    pendingInputs: new Map(),
    inputs: new Map(),
    lastAppliedSeq: new Map(),
    map,
    obstacles,
    decay,
    players: new Map(),
    heldPlayers: new Map(), // Story 8.1
    zombies: createZombiePool(ZOMBIE_POOL_CAPACITY),
    zombieGrid: createSpatialGrid(map, GRID_CELL_M, ZOMBIE_POOL_CAPACITY),
    projectiles: createProjectilePool(PROJECTILE_POOL_CAPACITY),
    waves: createWaveState(),
    run: createRunState(),
    debug: { godMode: false, waveMix: null, decayStageByWave: null, shopCards: null, bossWaves: null, bossHpScale: 1, events: null, objective: null, cast: null },
    teamWiped: false,
    economy: createEconomyState(ZOMBIE_POOL_CAPACITY),
    buildings: createBuildingState(),
    // 3.5 review L5: Worlds whose buildings system never runs (client mirror, prediction) get a placeholder.
    // Story 4.2: the nav grid walls off the map boxes and the active cover.
    pathing: createPathingState({ widthM: map.widthM, heightM: map.heightM, solids: obstacles.solids }, ZOMBIE_POOL_CAPACITY, (opts.systems?.buildings ?? DEFAULT_SYSTEMS.buildings) === DEFAULT_SYSTEMS.buildings, opts.balance.zombies.pathing.wideInflateM, opts.balance.boss.pathing.inflateM),
    zombieHistory: createZombieHistory(),
    rewoundView: createRewoundView(map),
    spits: createSpitPool(opts.balance.zombies.spitCaps.maxLiveSpits), // Story 5.6
    areas: createAreaPool(opts.balance.zombies.spitCaps.maxLivePuddles),
    flameSlots: [null, null, null, null], // Story 5.4 (FLAME_SLOTS = MAX_PLAYERS)
    grenades: createGrenadePool(opts.balance.combat.explosion.maxLiveRounds), // Story 5.5
    blasts: createBlastQueue(opts.balance.zombies.blasts.queueCapacity), // Story 5.8
    gas: createAreaPool(opts.balance.zombies.blasts.maxGasClouds),
    molotovs: createMolotovZones(opts.balance.consumables.maxLiveMolotovZones), // Story 5.12
    lights: createLightState(), // Story 5.10 (derived)
    shop: createShopOffers(), // Story 5.13
    boss: createBossState(), // Story 6.5
    special: createSpecialEventState(), // Story 6.8
    twists: createTwistState(), // Story 14.1
    cast: createCastState(), // Story 15.1
    chained: createChainedState(), // Story 15.8
    looter: createLooterState(), // Story 15.3
    bodies: createBodyState(), // Story 15.2
    objective: createObjectiveState(), // Story 14.5
    loot: createLootState(), // Story 7.12
    extract: createExtractState(), // Story 12.2
    godPlayers: new Set(), // Story 10.12 (B6)
  };
  world.loot.salt = lootSalt;
  if (opts.loot?.off !== true) makeLootPlan(streams.loot, opts.balance, opts.loot?.prevVariant ?? -1, world.loot.plan);
  worldSystems.set(world, { ...DEFAULT_SYSTEMS, ...opts.systems });
  return world;
}

/** Stores a player's latest input; it applies from the next `step()`. */
export function setInput(world: World, playerId: string, input: PlayerInput): void {
  world.pendingInputs.set(playerId, input);
}

/** Advances the World by one fixed step. `dtS` must equal TICK_DT_S. */
export function step(world: World, dtS: number): void {
  if (Math.abs(dtS - TICK_DT_S) > DT_TOLERANCE) {
    throw new Error(`step: dtS must be ${TICK_DT_S} (fixed step), got ${dtS}`);
  }
  const systems = worldSystems.get(world);
  if (!systems) throw new Error("step: world was not created by createWorld()");
  if (world.run.phase === "extract") {
    // Story 12.2 (AC 3–5, 9, 10): the extraction. No player input (the autopilot writes the inputs), no fire, building,
    // hazard, decay or loot system (nothing hurts and nothing is killed); the players walk, the horde moves after the
    // lift-off (its flow fields advance), the run slot boards, lifts off and ends the run.
    extractInputs(world);
    systems.player(world, dtS);
    if (world.extract.liftedAtTick >= 0) {
      updatePathing(world);
      systems.zombies(world, dtS);
    }
    systems.waves(world, dtS);
    systems.economy(world, dtS);
  } else if (world.run.phase === "vote") {
    // Story 6.11 (F5, D4): nothing acts during the evacuation vote — no zombie, fire, hazard, timer
    // (downed countdown included), building or player move/shot; only the inputs, the run (the
    // vote's countdown) and the economy (it only pays this tick's pending events, e.g. a wave bonus
    // whose `wave.ended` was emitted between steps by the dev skip). Decided once per tick: the tick
    // the vote opens runs every system.
    systems.input(world, dtS);
    systems.waves(world, dtS);
    systems.economy(world, dtS);
  } else {
    for (const name of SYSTEM_ORDER) systems[name](world, dtS);
  }
  world.tick += 1;
  recordZombieHistory(world); // Story 2.12: row `world.tick` = what this tick's horde frame shows
  recordBossHistory(world); // Story 6.5 (D3): the boss's row of the same tick
  world.events.flush(); // always last: events of this tick are delivered once, in order
}

