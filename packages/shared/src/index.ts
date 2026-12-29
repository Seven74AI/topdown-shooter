export {
  BUILD_GRID_M,
  FLOW_CELL_M,
  GAME_TITLE,
  GRID_CELL_M,
  INPUT_QUEUE_TARGET,
  JET_FLAME_SHARE,
  MUZZLE_OFFSET_M,
  TORCH_CONE_DEG,
  PROJECTILE_POOL_CAPACITY,
  REWIND_MAX_TICKS,
  TICK_DT_S,
  TICK_RATE_HZ,
  VIEW_HEIGHT_M,
  VIEW_WIDTH_M,
  ZOMBIE_POOL_CAPACITY,
  ZOMBIE_SLOT_HOLD_TICKS,
  ZOMBIE_HISTORY_TICKS,
} from "./config/constants";
export { err, ok, type Result } from "./core/result";
export { createRng, createRngFromState, type Rng, type RngState } from "./core/rng";
export { EventBus, type EventHandler } from "./core/eventBus";
export { DAMAGE_SOURCE_ACID, DAMAGE_SOURCE_EXPLOSION, DAMAGE_SOURCE_FIRE, DAMAGE_TAGS, MONEY_REASONS, type DamageTag, type MoneyReason, type SimEvent, type SimEventType } from "./core/simEvents";
export { canonicalJson, fnv1a32 } from "./core/hash";
export {
  BalanceError,
  bundledBalanceFiles,
  loadBalance,
  withOverrides,
  type Balance,
  type BalanceOverride,
  type RawBalanceFiles,
} from "./config/balance";
export {
  MAX_DEV_ZOMBIE_DAMAGE_SCALE,
  devBalanceOverrides,
  loadDevBalance,
  parseDevScale,
  parseDevShopAll,
  parseDevWallet,
  MAX_DEV_STARTING_WALLET,
  type DevBalanceOptions,
} from "./config/devBalance";
export {
  ANIMATED_LAYERS,
  COSMETIC_COLOURS,
  COSMETIC_SLOTS,
  COSMETICS,
  CosmeticsError,
  DEFAULT_LOOK,
  LOOK_CODE_MAX,
  STARTER_PARTS,
  cosmeticPart,
  layerSpinRevPerS,
  loadCosmetics,
  starterParts,
  type AnimatedLayerId,
  type CosmeticColour,
  type CosmeticColours,
  type CosmeticPart,
  type Cosmetics,
  type CosmeticSlot,
  type SurvivorLook,
} from "./config/cosmetics";
export { LOOK_CODE_VERSION, catalogueParts, decodeLook, encodeLook, ownedParts, partKey, type DecodedLook } from "./cosmetics/lookCode";
// Story 7.1: meta progression data (starter pool; 7.2–7.7 add Supplies, unlocks, Training, districts).
export { MAX_UNLOCKS, PROGRESSION, ProgressionError, UNLOCK_CATEGORIES, TRAINING_BOOSTS, findTrainingBoost, findUnlock, loadProgression, trainingSpent, progressionSchema, starterPool, unlockList, type Progression, type Training, type TrainingBoost, type TrainingBoostId, type Unlock, type UnlockCategory } from "./config/progression";
// Story 7.3: the pool, the unlock mask (7.4) and the "Good next pick".
export { ALL_UNLOCKED, NO_UNLOCK, STARTER_ONLY, goodNextPick, inPool, inPoolOnly, itemCategories, itemNeedBits, ownedPerCategory, poolOf, unlockIndexOf, unlockMask } from "./meta/pool";
export { NO_TRAINING, boostValue, clampLevel, damageMul, levelOf, levelsFromProgress, reloadTicksFor, trainedMaxHp, trainedReloadS, trainedStartMoney, trainingCost, type TrainingLevels } from "./meta/training";
// Story 7.2: the Supplies a run pays and the run record they come from.
export { runSupplies, suppliesEnding, type RunRecord, type RunSupplies, type SuppliesConfig, type SuppliesEnding, type SuppliesLines } from "./meta/supplies";
export type { BuildingTypeStats, TurretStats, TrapStats, MineStats, BearTrapStats, LightStats, HealStats, GunStats, LauncherStats, MeleeStats, FlameStats, CombatStats, WeaponStats, ZombieTypeStats } from "./config/balanceSchema";
export { NO_SYSTEMS, PREDICTION_SYSTEMS, SYSTEM_ORDER, type SystemFn, type SystemName, type Systems } from "./core/systems";
export { isGodFor } from "./core/god"; // Story 10.12
export { createWorld, setInput, step, type CreateWorldOptions, type World, type WorldDebug } from "./core/world";
export { snapshotWorld, worldDigest, type WorldSnapshot } from "./core/worldSnapshot";
export {
  STREAM_NAMES,
  buildPhaseIndex,
  createSeedStreams,
  parseRunSeed,
  shopStream,
  shopStreamKey,
  streamSeed,
  type SeedStreams,
  type ShopStream,
  type StreamName,
} from "./core/seedStreams";
export { INPUT_ACK_MASK, INPUT_BYTES, INPUT_FORMAT, INPUT_STICK_STEPS, NEUTRAL_INPUT, VIEW_TICK_SCALE, ackTickFrom, decodeInput, decodeInputAck, decodeInputSendMs, encodeInput, playerInputSchema, quantizeInput, viewTickOfInput, type PlayerInput } from "./net/input";
export { FORWARDED_INPUT_BYTES, SCREEN_REPORT_BYTES, SCREEN_REPORT_FORMAT, decodeForwardedInput, decodeScreenReport, encodeForwardedInput, encodeScreenReport, type ScreenReport } from "./net/screen"; // Story 16.2
export { SCREEN_NAME, type ScreenJoined } from "./net/messages"; // Story 16.2
export { PLACEHOLDER_MAP, type DistrictBounds, type DistrictMap, type SpawnPoint } from "./map/placeholderMap";
export {
  COVER_KINDS,
  COVER_STOPS_SHOTS,
  DECAY_ACTIONS,
  MAP_STAGE_COUNT,
  MAX_DECAY_VARIANTS,
  MAX_DECAY_FIRES,
  SPAWN_KINDS,
  type CoverKind,
  type CoverObject,
  type DecayAction,
  type DecayMutation,
  type DecayVariant,
  type HazardZone,
  type MapBox,
  type MapSpawn,
  type SpawnJitterAxis,
  type SpawnKind,
  type VisualProp,
} from "./map/districtMap";
export { SPAWN_SIDE, SPAWN_SIDE_NAMES, SPAWN_STATE, isSpawnBuried, spawnPointStates, spawnSide, type SpawnState } from "./waves/spawnPick";
export { MAP_LAYERS, MAP_STAGE_GROUPS, MapError, loadTiledMap } from "./map/loadTiledMap";
export { fillCollisionCells, mapCollisionCells } from "./map/collisionCells";
export { FIRST_DECAY_STAGE, currentDecayStage } from "./map/decayStage";
export { createObstacles, fillObstacles, isRubble, mutationApplies, RUBBLE_PREFIX, rubblePiles, type ObstacleState } from "./map/obstacles";
// Story 4.5: the decay stage engine.
export { createDecayState, fireRecordOf, gameplayVariantMask, gameplayDecayMasks, legalDecayMasks, pickDecayVariants, stageForWave, type DecayState, type FireRecord } from "./decay/decayState";
export { applyDecayStage } from "./decay/applyDecayStage";
// Story 5.10: the derived light-source list; med station healing.
export {
  createLightState,
  darknessAlpha,
  isBlackout,
  lightRadiusOf,
  lightsOf,
  refreshBlackout,
  setForcedBlackout,
  updateLightState,
  type LightKind,
  type LightSource,
  type LightState,
} from "./decay/lightState";
// Story 6.3: the blackout flashlight cone (6.4's fog uses it too).
export { flashlightOf, inFlashlightCone, type FlashlightCone } from "./player/flashlight";
export { healsSomeoneNow, inHealReach, updateMedStations } from "./buildings/medStation";
// Story 4.8: car fires.
export { circleInFire, fireExpiry, firePulse, firePulseDamage, lightNewFires, segmentHitsFire, updateFires } from "./decay/fire";
export { changeDecayStage, clearStageSeals, decayFinish, decayMutate, destroyBlockedBuildings, moveOutOfNewFires, relocateBodies, relocated, stageForComingWave, stageSealsCleared, stageSealsUnresolved } from "./decay/decaySystem";
export { bulletBlockT, bulletLineClear, meleeLineClear, segmentBoxEntryT, shotBlockT, shotLineClear } from "./combat/cover";
export { DOWNTOWN_MAP } from "./map/downtown";
export { CITY_GENERATOR_VERSION, CITY_SEED_COUNT, RANDOM_CITY, cityStreets, generateCity, type CityStreet } from "./map/gen/generateCity"; // Epic 11
export { CITY_CODE_LENGTH, cityCode, cityCodeOf, cityProbe, parseCityCode, randomDistrict, type ParsedCityCode } from "./map/gen/cityCode";
export { CITY_CHECKS, PAD_MIN_X_M, checkCity, cityCases, type CityCheck } from "./map/gen/checkCity";
export { CITY_MAX_TRIES, buildCheckedCity, buildCheckedCitySteps, pickCity, pickCitySteps, type PickedCity } from "./map/gen/pickCity";
export { SHOPFRONT_KIND, shopfrontsOf, type Shopfront, type ShopfrontFace } from "./map/shopfronts";
export { addPlayer, removePlayer, type PlayerInit, type PlayerState, type PlayerStatus } from "./player/player";
export { teamSpawnPoint } from "./player/spawn";
export { checkTeamWipe, downPlayer, findReviver, placeNextToTeammate, returnOutPlayers, updateDowned } from "./player/downed";
export { buildStartIndex, holdPlayer, isHeld, releaseHeldPlayer, restoreSeat, returnPlayer } from "./player/hold"; // Story 8.1
export { spectateTarget } from "./player/spectate";
export { playerSpeed, slowPlayer, tickSlow } from "./player/slow";
export { KNOCK_DIR_SCALE, knockPlayer, stepKnock } from "./player/knockback"; // Story 5.7
export { MAX_WAVE_MIX, parseWaveMix } from "./waves/waveMix";
export { headingToRad, lerpHeading, quantizeHeading } from "./net/heading";
export {
  NET_EVENT_KIND,
  NET_NONE,
  decodeNetEvent,
  encodeNetEvent,
  playerIdOfSlot,
  playerSlotOf,
  zombieSlotOfNetId,
  type NetEvent,
  type NetEventContext,
  type NetEventKind,
  type SimEventsFlushed,
} from "./net/netEvents";
export { movePlayers, updatePlayers } from "./player/movement";
export { ZOMBIE_STATE, ZOMBIE_TYPES, isFleeingState, isFrozenState, isLyingState, isRushState, isScreamState, isSwellState, isWindupState, type ZombieTypeId } from "./zombies/zombieTypes";
export { isZombieAlive, killZombie, spawnZombie, zombieTypeOf, type ZombiePool } from "./zombies/zombiePool";
export { SPAWN_CLEAR_M, spawnInView, spawnRing, type ViewRect } from "./zombies/spawnRing";
export { BRUTE_LOOKS, announceSpawn, bruteLookIndex } from "./zombies/brute"; // Story 5.7
export {
  BLOATER_BLAST_WEAPON,
  BLOATER_LOOKS,
  BLOATER_SWELL_WEAPON,
  blastTrace,
  bloaterLookIndex,
  bloaterStats,
  circleInGas,
  clearBlasts,
  createBlastQueue,
  explodesOf,
  processBlasts,
  resetBloaterStats,
  updateGas,
  type BlastQueue,
} from "./zombies/bloater"; // Story 5.8
export { isRushing, screamElapsedTicks, screamerStats, setScreamElapsedTicks } from "./zombies/screamer"; // Story 14.3
export { shieldStats, shieldStops, wayRoundShield } from "./zombies/shield"; // Story 14.4
export { createSpatialGrid, queryRadius, queryRect, rebuildGrid, type SpatialGrid } from "./core/spatialGrid";
export {
  HORDE_BACKPRESSURE_BYTES,
  HORDE_LINE_BASE_WINDOW_S,
  HORDE_LINE_CLOCK_JUMP_MS,
  HORDE_LINE_CONFIRM_MS,
  HORDE_LINE_MAX_GAP_MS,
  HORDE_LINE_RESUME_MS,
  HORDE_LINE_SIGNAL_STALE_MS,
  HORDE_LINE_SKIP_MS,
  HORDE_LINE_TREND_MAX,
  HORDE_LINE_TREND_SPAN_MS,
  HORDE_CHG_FAR,
  HORDE_CHG_HEADING,
  HORDE_CHG_MASK,
  HORDE_CHG_POS_FULL,
  HORDE_CHG_POS_SMALL,
  HORDE_CHG_POS_TINY,
  HORDE_CHG_TYPE_STATE,
  HORDE_DELTA_HEADER_BYTES,
  HORDE_HEADER_BYTES,
  HORDE_HEADING_TOLERANCE,
  HORDE_KEY_INTERVAL_TICKS,
  HORDE_KIND_DELTA,
  HORDE_KIND_KEY,
  HORDE_FAR_RULE_RADIUS_M,
  HORDE_NEAR_M,
  HORDE_SMALL_MOVE_CM,
  HORDE_TINY_MOVE_MAX_CM,
  HORDE_TINY_MOVE_MIN_CM,
  HORDE_MAX_FRAME_BYTES,
  HORDE_MAX_RECORDS,
  HORDE_MISSING_TICKS,
  HORDE_RECORD_BYTES,
  HORDE_VIEW_MARGIN_M,
  MAX_POS_CM,
  POS_SCALE,
  hordeFrameBytes,
  hordeFrameKind,
  hordeFrameTick,
  isHordeFrameValid,
  packTypeState,
  quantizePos,
  readHordeFrame,
  stateOfTypeState,
  burningOfTypeState,
  wireState,
  MAX_WIRE_ZOMBIE_STATE,
  MAX_WIRE_ZOMBIE_TYPE,
  boostedOfTypeState,
  FROZEN_RUSH_BIT,
  SCREAM_RUSH_BIT,
  isScreamClockTypeState,
  wireType,
  typeOfTypeState,
  writeHordeHeader,
  writeHordeRecord,
  writeHordeRecordCm,
  zombieGenerationOfNetId,
  zombieNetId,
  type HordeSink,
} from "./net/hordeFormat";
export { HordeStreamDecoder, isFarRefreshTick } from "./net/hordeStream";
export { inRect, viewRect, type Rect } from "./net/interest";
export { activeSlot, createLoadout, createSlot, flameSlotOnly, flameWeapons, setLoadout, validLevel, type Loadout, type WeaponSlot } from "./combat/loadout";
export { fuelTicksOf, hasMagazine, isFlame, isGun, isLauncher, isMelee, magazineOf, playerWeaponDamage, reloadSecondsFor, upgradePrice, usesAmmo, weaponDamage, weaponIds, weaponStats, type WeaponId } from "./combat/weapons";
// Story 5.4: flames, ignites and the friendly-fire rule
export { FLAME_SLOTS, NO_FLAME_SLOT, flameStats, flameTick, resetFlameClocks, updateIgnites } from "./combat/flame";
export { damagePlayerBy, friendlyFireStats } from "./combat/damage";
export type { ProjectilePool } from "./combat/projectilePool";
// Story 2.7: cosmetic projectiles in the client mirror, the shared cooldown rule, the swept test.
export {
  MAX_PIERCE,
  freeProjectile,
  projectileHasHit,
  recordProjectileHit,
  spawnProjectile,
  type ProjectileSpawn,
} from "./combat/projectilePool";
export { COOLDOWN_EPS_S, cooldownIdle, cooldownReady, cooldownTickEnd, cooldownTickStart } from "./combat/cooldown";
export { skippedInputWeaponTick } from "./combat/firing";
// Story 2.12: rewound hit testing (lag compensation).
export {
  recordZombieHistory,
  rewindTicksFor,
  rewoundView,
  setZombieHistoryEnabled,
  type ZombieHistory,
  type ZombieView,
} from "./combat/rewind";
export { pelletDirection, rotateBySeqSpread, seqPelletRoll, seqSpreadRoll } from "./combat/spread";
export { segmentCircleT } from "./math/sweep";
export { rotate } from "./math/vec";
export { maxZombieRadius, zombieTypeIndex } from "./zombies/zombieTypes";
export { applyKnockback, applyZombieDamage } from "./combat/damage";
export { ticksFor } from "./core/time";
export { assistAim } from "./combat/aimAssist";
export { swingMelee } from "./combat/melee";
export { circleOverlapsSector } from "./math/sector";
export {
  applyFixedCounts,
  endlessBrutes,
  isEndlessNumber,
  spawnJitterFor,
  spawnReachM,
  jitteredSpawn,
  updateWaves,
  waveHpMult,
  waveMixOf,
  waveSize,
  waveTypeCounts,
  type WaveState,
} from "./waves/waveDirector";
export {
  castVote,
  countsInVote,
  countVotes,
  endRun,
  endWave,
  isEvacWave,
  openEvacVote,
  resolveEvacVote,
  RUN_ENDINGS,
  setBuildReady,
  skipWave,
  startBuild,
  startExtract,
  startWave,
  updateRun,
  VOTE_EXTRACT,
  VOTE_NONE,
  VOTE_STAY,
  voteOutcome,
  type EvacChoice,
  type RunEnding,
  type RunState,
} from "./run/runStateMachine";
export { EXTRACT_PROTECT_TICKS, evacPadPoint, extractTestHooks, type ExtractState } from "./run/extract";
export { endlessEventCandidates, isEndlessEventWave, pickEndlessEvent, scheduleEndlessEvent } from "./run/endlessEvents";
export {
  BYTES,
  NET_PROTOCOL_VERSION,
  C2S,
  MAX_PLAYERS,
  MIN_PLAYERS_TO_START,
  RUN_ROOM_NAME,
  S2C,
  guestTokenSchema,
  joinOptionsSchema,
  lobbySetReadySchema,
  lobbySetLookSchema, // Story 7.10 (D3)
  type LobbySetLook,
  lobbyCitySchema, // Story 11.7
  lobbyResumeSchema, // Story 16.8
  lobbyDistrictSchema,
  lobbyDifficultySchema, // Story 7.7
  type LobbyCityRefused, type LobbyDistrictReset, type LobbyResumeRefused,
  netPongSchema,
  playerNameSchema,
  runStartSchema,
  lobbyReturnSchema,
  runLeaveSchema,
  runRewardsSchema,
  runStartedSchema,
  type RunStarted,
  type RunRewards,
  type RunRewardsStatus,
  buildSetReadySchema,
  evacVoteSchema,
  buildingPlaceSchema,
  buildingRepairSchema,
  buildingUpgradeSchema,
  buildingSellSchema,
  buildingMoveSchema,
  buildingGhostSchema,
  buildingHandSchema,
  HAND_LOOK,
  HAND_REFUSED_ID,
  HAND_MIN_INTERVAL_MS,
  GHOST_MIN_INTERVAL_MS,
  GHOST_KEEPALIVE_MS,
  GHOST_TIMEOUT_MS,
  shopBuySchema,
  shopRerollSchema,
  type ShopReroll,
  type ShopOffered,
  shopBuyItemSchema,
  type ShopBuyItem,
  type ShopBoughtItem,
  type ShopRefusedItem,
  shopUpgradeSchema,
  type ShopUpgrade,
  type ShopUpgraded,
  type ShopUpgradeRefused,
  type ShopBuy,
  type ShopBought,
  type ShopRefused,
  type BuildSetReady,
  type BuildingPlace,
  type BuildingRefused,
  type BuildingRepair,
  type BuildingRepairRefused,
  type BuildingUpgrade,
  type BuildingUpgradeRefused,
  type BuildingSell,
  type BuildingSellRefused,
  type BuildingMove,
  type BuildingMoveRefused,
  type BuildingGhost,
  type BuildingGhosted,
  type BuildingHand,
  type BuildingHandShown,
  // Story 8.7 (pings)
  PING_KINDS,
  PING_LABELS,
  PING_SHOW_MS,
  PING_COOLDOWN_MS,
  pingSendSchema,
  type PingKind,
  type PingSend,
  type PingShown,
  type C2SType,
  type JoinOptions,
  type JoinRefusal,
  type LobbySetReady,
  type NetPinged,
  type NetPong,
  type ParsedJoinOptions,
  type PlayerLeft,
  type PlayerLeftReason,
  type RunJoined,
  type RunPhase,
  type S2CType,
} from "./net/messages";
// Story 7.1: the account HTTP API (guest session, session ticket).
export {
  ACCOUNT_SESSION_PATH,
  ACCOUNT_TRAINING_PATH,
  ACCOUNT_UNLOCK_PATH,
  ACCOUNT_LOOK_PATH, // Story 7.10
  LOOK_SAVE_MAX_BODY_BYTES,
  lookSaveRequestSchema,
  lookSaveResponseSchema,
  type LookSaveRequest,
  type LookSaveResponse,
  GUEST_COOKIE,
  accountSessionRequestSchema,
  accountSessionResponseSchema,
  progressViewSchema,
  sessionTicketSchema,
  unlockRequestSchema,
  unlockResponseSchema,
  // Story 7.6: upgrade, log in, forgot password, log out
  ACCOUNT_UPGRADE_PATH,
  ACCOUNT_LOGIN_PATH,
  ACCOUNT_RECOVER_PATH,
  ACCOUNT_LOGOUT_PATH,
  ACCOUNT_ERRORS,
  USERNAME_RE,
  PASSWORD_MIN,
  PASSWORD_MAX,
  RECOVERY_ALPHABET,
  RECOVERY_CODE_LENGTH,
  usernameSchema,
  passwordSchema,
  normaliseRecoveryCode,
  isCommonPassword,
  formatRecoveryCode,
  isCompleteRecoveryCode,
  upgradeRequestSchema,
  loginRequestSchema,
  recoverRequestSchema,
  logoutRequestSchema,
  upgradeResponseSchema,
  deviceSessionResponseSchema,
  recoverResponseSchema,
  type AccountErrorCode,
  type UpgradeRequest,
  type LoginRequest,
  type RecoverRequest,
  type UpgradeResponse,
  type DeviceSessionResponse,
  type RecoverResponse,
  trainRequestSchema,
  trainResponseSchema,
  type TrainRequest,
  type TrainResponse,
  type AccountSessionRequest,
  type AccountSessionResponse,
  type ProgressView,
  type UnlockRequest,
  type UnlockResponse,
  // Story 10.1: settings sync and Delete my progress
  ACCOUNT_SETTINGS_PATH,
  ACCOUNT_DELETE_PATH,
  settingsSaveRequestSchema,
  settingsSaveResponseSchema,
  deleteRequestSchema,
  deleteResponseSchema,
  type SettingsSaveRequest,
  type SettingsSaveResponse,
  type DeleteRequest,
  type DeleteResponse,
} from "./net/account";
// Story 17.5a: sign in on the TV with your phone (link tickets, play-only seat sessions, guest claims).
export * from "./net/tvLink";
// Story 10.1: the player settings (one schema for the store, the sync body and progress.settings).
export {
  playerSettingsSchema,
  incomingSettingsSchema,
  PLAYER_SETTINGS_DEFAULTS,
  RAIN_LEVEL_K,
  GLOW_LEVEL_K,
  RESOLUTION_DPR,
  BATTERY_SAVER_FPS,
  SETTINGS_MAX_BODY_BYTES,
  parseStoredSettings,
  type PlayerSettings,
  type StoredPlayerSettings,
  type PlayerSettingKey,
} from "./config/playerSettings";
export { canStart, startBlocker, type ReadyFlag, type StartBlocker } from "./net/lobbyRules";
export { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, isRoomCode, normalizeRoomCode } from "./net/roomCode";
export {
  BOSS_STATE_FIELDS,
  OBJECTIVE_STATE_FIELDS,
  CAST_STATE_FIELDS,
  type ObjectiveStateView,
  type CastStateView,
  type BossStateView,
  BUILDING_STATE_FIELDS,
  PLAYER_STATE_FIELDS,
  RUN_STATE_FIELDS,
  type BuildingStateView,
  type PlayerStateView,
  type ReadonlyMapView,
  type RunStateView,
} from "./net/stateView";
export { BYTE_RATE_RING_S, ByteRate, KB_BYTES, attachByteCounters, messageBytes, type CountedRoomLike, type MessageSocketLike } from "./net/byteRate";
export { NET150_START_WAVE, TEST_SCENARIOS, applyTestScenario, isTestScenario, type TestScenario } from "./net/testScenarios";
export {
  botConfigOf,
  botInput,
  botViewFromWorld,
  createBotView,
  type BotConfig,
  type BotMate,
  type BotSelf,
  type BotView,
  type BotZombie,
} from "./bots/botPolicy";
export {
  botBuildPhase,
  botPlaceCandidate,
  botPlaceTries,
  botShopNext,
  botUpgradeFrom,
  buildingCountsAs,
  botCardIndex,
  BOT_LIST_DONE,
  botGearPrice,
  botOwnsGear,
  botWeaponSlot,
  UPGRADE_ENTRY_PREFIX,
  upgradeEntryWeapon,
  createBotShopResult,
  type BotShopResult,
  type BotShopSelf,
} from "./bots/botShop";
export { formatRunLine, runHeadless, type HeadlessRunLog, type HeadlessRunOptions, type HeadlessWaveLog } from "./bots/headlessRun";
// Story 4.4: headless replay (seed + input log).
export {
  applyCommand,
  createHeadlessWorld,
  createInputLog,
  replayRun,
  type BuildCommand,
  type InputLog,
  type ReplayCommand,
  type ReplayOptions,
} from "./replay/inputLog";
// Story 3.2: personal wallets and rewards.
export {
  MAX_DAMAGERS,
  clearDamagers,
  earn,
  payKill,
  refundMoney,
  recordDamager,
  spendMoney,
  updateEconomy,
  type EconomyState,
  type SpendError,
} from "./economy/economy";
// Story 3.4: buildings (placement, collision).
export {
  addBuildingAt,
  buildingById,
  buildingStats,
  buildingTypeIds,
  createBuildingState,
  cornerForCentre,
  footprint,
  footprintBlocked,
  blockReason,
  createBlockReason,
  footprintH,
  footprintW,
  ownedCount,
  placeBuilding,
  placementError,
  removeBuilding,
  relocateBuilding,
  damageBuilding,
  type Box,
  type BlockCause,
  type BlockReason,
  type Building,
  type BuildingRotation,
  type BuildingSpec,
  type BuildingState,
  type PlaceError,
  type PlaceRequest,
} from "./buildings/buildings";
export {
  PUSH_ESCAPED,
  PUSH_MOVED,
  PUSH_NONE,
  PUSH_STUCK,
  circleHitsBuilding,
  circleOverlapsBox,
  pushOutOfBuildings,
  pushed,
  distanceToBox,
  segmentHitsBox,
  segmentHitsBuildings,
  type PushResult,
} from "./buildings/collision";
// Story 3.5: flow-field pathfinding.
export {
  FLOW_UNREACHED,
  advanceFlowField,
  createFlowField,
  createNavGrid,
  setNavWalls,
  setNavFires,
  flowCellAt,
  flowEdgePinch,
  flowFieldMaxAgeTicks,
  flowSharedMaxAgeTicks,
  fillFlankPenalty,
  inFlankCone,
  flowNextCell,
  flowRefreshTicks,
  flowStepBuilding,
  rasterizeBuildings,
  rebuildFlowFieldNow,
  updatePathing,
  flowNearestReachedCell,
  isWideType,
  wideBodyAlive,
  type FlowField,
  type NavGrid,
  type PathingState,
  type ZombieProgress,
} from "./zombies/flowField";
export { updateBuildings } from "./buildings/buildingSystem";
// Story 3.6: auto-turrets.
export { buildingCentreX, buildingCentreY, nearestZombieInRange, turretStats, updateTurrets } from "./buildings/turret";
export { BOSS_TARGET, NO_TARGET, SMART_PRIORITY, beginSmartTurrets, smartPriority, smartTarget } from "./buildings/smartTurret"; // Story 14.6 (the view asks it too: whom would it choose now)
export { leadAim } from "./buildings/turretAim";
// Story 3.7: repairs.
export { REPAIR_ERRORS, buildingAtPoint, isDamaged, repairBuilding, repairCost, repairError, type RepairError, type Repaired } from "./buildings/repair";
// Story 5.9: walls vs floor, upgrades, spike traps, mines, the shared blast.
export { setBuildingType, resetBuildSpend } from "./buildings/buildings";
export { MOVE_ERRORS, moveBuilding, moveError, type MoveError, type MoveRequest } from "./buildings/move"; // Story 5.22
export { BUILDING_LOSS_CAUSES, type BuildingLossCause } from "./core/simEvents"; // Story 12.1 / 12.4
export { sealedPocket, sealsPath } from "./buildings/pathOpen"; // Story 12.1
export { GHOST_VIEW_MARGIN_M, ghostError, type GhostError, type GhostRequest } from "./buildings/ghost"; // Story 5.24
export { SELL_ERRORS, sellBuilding, sellError, sellRefund, sellRefundFor, type SellError, type Sold } from "./buildings/sell"; // Story 5.20
export { UPGRADE_ERRORS, upgradeBuilding, upgradeError, upgradeStep, type UpgradeError, type Upgraded } from "./buildings/upgrade";
export { trapCounters, updateTraps } from "./buildings/trap";
export { mineCounters, updateMines } from "./buildings/mine";
export { BEAR_TRAP_STATE } from "./buildings/buildings";
export { bearTrapCounters, resetBearTrapCounters, updateBearTraps, catchOnBearTraps, resetBearTraps, holdTicksFor, bearTrapPlateRadius } from "./buildings/bearTrap"; // Story 5.14
export {
  clearGrenades,
  createGrenadePool,
  createLobTarget,
  grenadeCounters,
  launchGrenade,
  lobAimLength,
  lobFlightTicks,
  lobTarget,
  updateGrenades,
  throwConsumable,
  type GrenadePool,
  type LobFlight,
  type LobRange,
  type LobTarget,
} from "./combat/grenades";
// Story 5.12: consumables (slot, shop, use, molotov fire zones).
export {
  CONSUMABLE_NONE,
  aimMemoryTicks,
  allConsumables,
  buyConsumable,
  consumableAt,
  consumableCooldownTicks,
  consumableIds,
  consumableIndex,
  consumableStats,
  consumableStatsAt,
  isConsumable,
  molotovTicksAt,
  molotovConeAt,
  shopConsumables,
  throwStatsAt,
  throwStatsOf,
  type BoughtConsumable,
  type ConsumableId,
  type ConsumableKind,
  type ShopConsumable,
  type ThrowStats,
} from "./economy/consumables";
export { consumableCounters, createThrowAim, launcherRangeInHand, rememberAim, throwAimLength, throwDirection, throwVariant, tryUseConsumable, useConsumables, type ThrowAim } from "./combat/consumables";
export { clearMolotovZones, createMolotovZones, igniteMolotov, liveMolotovs, molotovStats, molotovZoneAt, type MolotovZones } from "./hazards/molotov";
export { clipConeOutline, coneClipCm, coneDirX, coneDirY, coneEaseOut, coneHeading, coneOutline, coneScaleAt, molotovConeShape, sdConeFull, sdMolotovZone, type MolotovConeConfig, type MolotovConeShape } from "./hazards/molotovCone";
export { type ConsumableItemStats } from "./config/balanceSchema";
export { stalkerStats } from "./zombies/stalker"; // Story 15.4
export { isMachine, type MachineOff } from "./buildings/buildings"; // Story 15.6
export { drainOf, drainerNear, noteDrain } from "./zombies/lineman"; // Story 15.6
export { coldOf, coldOnWay, firefighterStats, inColdAir, noteCold } from "./zombies/firefighter"; // Story 15.5
export type { ColdStats } from "./config/balanceSchema";
export type { LiveMolotov } from "./core/simEvents";
export { putOutFires } from "./decay/applyDecayStage";
export { BAG_SEATS, bagTotal, looterStats, stealOf, startRun, type LooterState } from "./zombies/looter"; // Story 15.3
export { LYING_SPOTS, layDown, lyingDistance, lyingHitT, lyingShotT, rebuildZombieGrid, sleepOf, sleeperStats } from "./zombies/sleeper"; // Story 15.2
export { EXPLOSION_KINDS, blastResult, createExplosionSpec, explode, explosionCounters, type ExplosionKind, type ExplosionSpec } from "./combat/explosion";
export { boxBlocked, findBoxFreeSpot, findFreeSpotNear, spotBlocked } from "./player/freeSpot";
export { owns, shopBuildings, titleCase, weaponName, type ShopBuilding, type ShopError } from "./economy/shop";
// Story 5.13: the roguelike card shop.
export {
  buyCard,
  cardCatalog,
  cardItem,
  cardPool,
  cardPrice,
  drawAllOffers,
  drawOffer,
  offerFor,
  ownsCardItem,
  parseDevShopCards,
  readOffer,
  reroll,
  rerollPrice,
  slotOf,
  snapshotShop,
  type CardBought,
  type CardItem,
  type CardKind,
  type Rerolled,
  type ShopOfferView,
} from "./economy/shopCards";
export { MAX_CARDS, NO_CARD, NO_LENDER, createShopOffers, type ShopOffers } from "./economy/shopOffers";
// Story 5.1: weapon upgrades I–IV (damage helper `weaponDamage` is exported with the weapons above).
export { buyItem, type BoughtItem } from "./economy/shop";
export {
  allGear,
  armorBonus,
  armorTier,
  buyGear,
  effectiveMaxHp,
  gearBit,
  gearIds,
  ownsGear,
  reviveTicksFor,
  shopGear,
  speedBonusPct,
  type BoughtGear,
  type GearId,
  type ShopGear,
} from "./economy/gear";
export { romanLevel, shopUpgrades, upgradePriceTable, upgradeWeapon, type ShopUpgradeRow, type WeaponUpgradeError, type WeaponUpgraded } from "./economy/shop";
// Story 5.6: Spitters, spits and acid puddles.
export { acidSpit, acidSpitOf, circleInAcid, clearAcid, spawnSpit, spitStats, spitterStep, updateAcid, updateSpits } from "./zombies/spit";
export { createSpitPool, type SpitPool } from "./zombies/spitPool";
export { AREA_KIND, circleInArea, clearAreas, createAreaPool, replaced, spawnArea, type AreaPool } from "./hazards/areaPool";
export { type SpitStats } from "./config/balanceSchema";
// Story 6.5: the Behemoth
export {
  BOSS_ATTACK,
  BOSS_STATE,
  THREAT_BUCKETS,
  bossActive,
  bossBodyOn,
  bossMaxHp,
  createBossState,
  endlessBossHpMult,
  isBossWave,
  pushPlayerOutOfBoss,
  resetBoss,
  BOSS_THROW_SRC,
  rewoundBossPos,
  snapshotBoss,
  type BossAttack,
  type BossAttackKind,
  type BossState,
  type BossStateId,
} from "./boss/bossState";
export { BEHEMOTH_LOOKS, behemothLookIndex, bossEntry, bossEntryOpen, bossPending, pickBossAttack, pickBossEntry, startBossWarning, updateBoss } from "./boss/behemoth";
export { applyBossDamage, bossCircleHitBySegment, bossDamageStats, bossInArc, bossInCircle, zombieUnderBoss, zombiesUnderBoss } from "./boss/bossDamage";
export { bossGapTicks, bossStats, bossTicks, inSlamZone, recoverTicks, startBossAttack, telegraphTicks, windupTicks } from "./boss/telegraph";
export { chargeHitsPoint, sweepChargeLane } from "./boss/charge";
export { pickThrowTarget, throwSource } from "./boss/throw";
export { killBoss } from "./boss/death";
export { checkEnrage, crawlerDropSpot } from "./boss/enrage";
export { bossSlotOf, clearBossThreatSlot, pickBossTarget, recordBossThreat, threatOf } from "./boss/target";
export { maxAliveNow } from "./waves/waveDirector";
export { chargeKnockStepMm, knockPlayerBy, knockPlayerDir, knockStepMmOf } from "./player/knockback";
export { type BossStats } from "./config/balanceSchema";
// Story 6.1: the "start at wave N" dev switch (DEV_START_WAVE / ?startwave=).
export { applyStartWave, MAX_START_WAVE, parseStartWave } from "./run/devStartWave";
// Story 6.2 (Ruins) / 6.4 (Collapse): look picks and the fog / power-out rules (shared, pure).
export { RUINS_LOOKS, RUINS_LOOK_GUTTED, RUINS_LOOK_GROUP, isEndlessWave, lookPick, ruinsLookAt, type RuinsLook } from "./decay/ruinsLook";
export {
  COLLAPSE_STYLES,
  COLLAPSE_STYLE_GROUP,
  collapseStyleAt,
  createFogBeam,
  createFogRadii,
  fogBeamsOn,
  fogRadiiOf,
  fogVisibility,
  isPowerOut,
  type CollapseStyle,
  type FogBeam,
  type FogRadii,
} from "./decay/collapse";
// Story 6.8: special events (framework, car alarm, stampede)
export {
  EVENT_KINDS,
  EVENT_KIND_NONE_WIRE,
  EVENT_NONE,
  EVENT_OUTCOMES,
  EVENT_PHASE,
  createSpecialEventState,
  eventActive,
  eventKindIndex,
  snapshotSpecial,
  type ActiveEvent,
  type EventKind,
  type EventOutcome,
  type SpecialEventState,
} from "./events/eventState";
export { endSpecialEvent, eventHoldsWave, forceEvent, specialShotTarget, triggerPointReached, updateSpecialEvents } from "./events/specialEvents";
export { armEndlessEvent, eventFits, scheduleRunEvents } from "./events/schedule";
export { alarmCandidates, isAlarmCandidate } from "./events/carAlarm";
export { laneAlong, laneCentreDistance, laneLength, laneOpen, stampedeRunnersAlive } from "./events/stampede";
export { parseDevEvents } from "./events/devEvents";
// Stories 6.9 + 6.10: gas leak, supply drop, power failure, survivor
export { NPC_STATE, type GasLeakState, type SupplyDropState, type SurvivorState } from "./events/eventState";
export { GAS_LEAK_WEAPON, gasLeakZone, gasTankArmed } from "./events/gasLeak";
export { pickCrateSpot } from "./events/supplyDrop";
export { powerFailureWave } from "./events/powerFailure";
export { damageSurvivor, survivorFits, survivorTarget } from "./events/survivor";
export { crateOutcome, crateRefusal, giveCrateWeapon, type CrateOutcome } from "./economy/shop";
export { EVENT_SPOT_KINDS, LANE_DIRS, type EventSpot, type EventSpotKind, type BossEntry, type LaneDir, type StampedeLane } from "./map/districtMap";

export { CLOSE_SEAT_KEPT, CLOSE_TAKEN_OVER, RECONNECT, SeatRecovery, Watchdog, configureReconnection, shouldRescueReload, type RecoveryDeps, type RecoveryJoin, type ReconnectionLike } from "./net/reconnect"; // Story 8.1
// Story 7.12: the surprise loot bag (plan, bag, dev switch)
export { emptyLootPlan, lootKillIndex, makeLootPlan, pickLootVariant, type LootPlan } from "./loot/lootPlan";
export { LOOT_BAG, createLootState, forceLootPlan, lootSpot, lootTaker, parseDevLoot, snapshotLoot, updateLootBag, type LootBagStateCode, type LootState } from "./loot/lootBag";
// Stories 7.10 / 7.11 / 7.12: milestone data and the loot parts list
export { MILESTONES, MILESTONE_IDS, MilestonesError, loadMilestones, lootPartKeys, milestonePartKey, type Milestone, type MilestoneId, type MilestoneRule } from "./config/milestones";
export { countMilestoneEvent, hadWave, waveBit } from "./meta/milestoneRecord"; // Story 7.11
export { DEFAULT_DISTRICT, districtIndex, districtList, districtName, districtsUnlockedBy, openMask, pickRefusal, type PickRefusal } from "./meta/districts"; // Story 7.7

// ── Stories 8.2 + 8.3 (join mid-run, host role, remove) ──
export { averageEarned, lateJoinWallet } from "./economy/lateJoin";
export { addLatePlayer } from "./player/lateJoin";
export { addBuildTime } from "./run/runStateMachine";
export { disownBuildings } from "./buildings/buildings";
export { hostRemoveSchema, type HostRemove, type PlayerRemoved } from "./net/messages";
export { CLOSE_REMOVED } from "./net/reconnect";

// ── Stories 8.4–8.6 (save and resume) ──
export { buildEndsThisTick } from "./run/runStateMachine";
export { CLOSE_RUN_SAVED } from "./net/reconnect";
export { runSaveQuitSchema, type RunSaveFailed, type RunSaved, type SavedRunSummary } from "./net/messages";
export { CHEAT_BUILDING_DAMAGE, CHEAT_LEAVE_COUNT, CHEAT_MONEY, CHEAT_RING_RADIUS_M, CHEAT_VIEW_H_M, CHEAT_VIEW_W_M, applyAdminCheat, clampSpawnCount, damageNearestBuilding, decayCheatAllowed, leaveLast, setDecayStageCheat } from "./debug/adminCheats"; // Story 10.12
export { CHEAT_BLACKOUT_LEVELS, CHEAT_SPAWN_MAX, CHEAT_SPAWN_MIN, adminCheatSchema, type AdminCheat, type AdminCheatKind } from "./net/messages"; // Story 10.12
export { toPlain, hydrate, clonePlain, type Plain } from "./save/plain";
export {
  DIGEST_EXCLUDED_KEYS,
  PLAYER_SAVE_PLAN,
  SAVE_MAX_BYTES,
  SAVE_SCHEMA_VERSION,
  SaveBlockedError,
  WORLD_SAVE_PLAN,
  captureRunSave,
  saveBlocker,
  saveDigest,
  type RunSave,
  type SaveMeta,
  type SavePhase,
  type SavedBan,
  type SavedSeat,
  type SavedWorld,
  type SeatMeta,
} from "./save/runSave";
export { SaveRestoreError, restoreRunSave, resumeSavedRun, type RestoreOptions, type Restored, type RestoredSeat } from "./save/restore";
export { SAVE_MIGRATIONS, migrateRunSave, type MigrateResult, type SaveMigration } from "./save/migrations";
export { playToBuild, type PlayedRun } from "./save/saveFixtures"; // tests and tools only (measurements, real-PG tests)
// Story 10.6: Report a problem (one HTTP route, protocol limits).
export {
  ACCOUNT_REPORT_PATH,
  cleanReportText,
  cutText,
  REPORT_CODE_ALPHABET,
  REPORT_CODE_LENGTH,
  REPORT_DAILY_MAX,
  REPORT_KEEP_DAYS,
  REPORT_LINE_MAX,
  REPORT_LINES_MAX,
  REPORT_MAX_BYTES,
  REPORT_NOTE_MAX,
  REPORT_NOTE_WARN,
  reportCodeSchema,
  reportDeviceSchema,
  reportPayloadSchema,
  reportRequestSchema,
  reportResponseSchema,
  type ReportDevice,
  type ReportPayload,
  type ReportRequest,
  type ReportResponse,
} from "./net/report";
// Story 10.13: the assets feedback page's protocol is NOT re-exported here: import it from "@topdown/shared/feedback"
// (its zod schemas are module-level calls Rollup can't drop, so through this index they would land in the game's chunk).
export { BOUNTY_NONE_WIRE, TWIST_KINDS, twistKindOf, twistOfWave, type TwistKind, type TwistState } from "./twists/twistState";
export { drawTwists, refreshTwist, waveTwist } from "./twists/twists";
export { BODY_LOOKS, MAX_BODIES, PLACE_NEAR_M, bodiesSeen, createBodyState, ensureBodies, fullMask, hasBody, placeAt, placeNear, refillBodies, setBody, type BodyState } from "./bodies/bodies"; // Story 15.2
export { bodySpots, placeBodies } from "./bodies/placement";
export { CAST_SLOTS, castAlive, castCount, castMask, castPictures, castTypeArriving, createCastState, drawCast, inCast, isCastType, parseDevCast, refreshCast, setCastMask, type CastState } from "./waves/cast";
// Story 14.5: the side objective
export { DROP_PHASE, OBJECTIVE_KINDS, OBJECTIVE_SOLID, OBJECTIVE_STATE, type ObjectiveDropState, type ObjectiveKind, type ObjectiveState } from "./objectives/objectiveState";
export { inObjectiveRing, nearObjective, objectiveBlocksBuilding, objectiveHoldTicks, objectiveKind, objectiveLook, objectiveStands, objectiveStateTicks, objectiveUsable, type PropBox, type PropLook } from "./objectives/props";
export { OBJECTIVE_BOX, OBJECTIVE_OPENS_BOX, applyObjectiveSolids } from "./objectives/objectiveSolids";
export { giveTruckLevels, objectiveRingHeld, objectiveWaveFree } from "./objectives/objective";
export { lastWaveOf, objectiveSpots, placeObjective } from "./objectives/placement";
export { parseDevObjective } from "./objectives/devObjective";
export { DIFFICULTIES, NIGHTMARE_KEY, difficultyMask, difficultyName, difficultyOf, difficultyRefusal, difficultyUnlocks, openDifficulty, type DifficultyRefusal } from "./meta/difficulty"; // Story 14.2
export { GRAB, clampGrabAim, grabAim, grabStatsOf, isGrabbed, offerGrab, readGrab, restartGrabLead } from "./player/grab"; // Story 15.7
export { grabOf, grabTarget, grabberStats } from "./zombies/grabber"; // Story 15.7
export { isGrabState, isGrabberBusyState } from "./zombies/zombieTypes"; // Story 15.7
export type { GrabStats } from "./config/balanceSchema"; // Story 15.7
export { PAIR_KIND, berserkStats, chainedStats, lineTight, linkPair, mirrorPair, pairKind, pairLinked, pairOnWire, partnerOf, tieStatsOf } from "./zombies/chained"; // Story 15.8
export { bulletMeets, dogStatsOf } from "./zombies/chainedDog";
export { nearestOnLine } from "./zombies/pairLine"; // Story 15.8
export { isBerserkState, saysRushing } from "./zombies/zombieTypes"; // Story 15.8
export type { TieStats } from "./config/balanceSchema"; // Story 15.8
