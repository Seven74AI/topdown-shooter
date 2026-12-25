import { OBJECTIVE_KINDS } from "../objectives/objectiveState";
import type { Balance } from "../config/balance";
import { weaponIds, type WeaponId } from "../combat/weapons";
import { BUILDING_LOSS_CAUSES, DAMAGE_TAGS, MONEY_REASONS, type DamageTag, type LiveMolotov, type SimEvent } from "../core/simEvents";
import { MAX_PLAYERS } from "./messages";
import { headingToRad, quantizeHeading } from "./heading";
import { zombieGenerationOfNetId } from "./hordeFormat";
import { coneDirX, coneDirY } from "../hazards/molotovCone";
import { buildingTypeIds } from "../buildings/buildings";
import { EXPLOSION_KINDS } from "../combat/explosion";
import { EVENT_KINDS, EVENT_OUTCOMES } from "../events/eventState";

/**
 * Sim events on the wire (Story 2.4). Each forwarded event is a short tuple `[kind, …fields]`
 * (msgpack keeps small ints in 1–3 bytes), sent in one `sim.events_flushed` message per tick:
 *
 * - players as their slot (255 = none), zombies as the net id `slot | generation << 8` (the
 *   Story 2.5 horde id), weapons as `weaponIds(balance)` indices;
 * - positions in integer centimetres, directions as `quantizeHeading`, damage in integer tenths,
 *   durations in integer milliseconds.
 *
 * Each story that adds a SimEvent adds its kind here, with a round-trip test.
 */
export const NET_EVENT_KIND = {
  ZOMBIE_KILLED: 1,
  ZOMBIE_HIT: 2,
  WEAPON_FIRED: 3,
  WEAPON_RELOAD_STARTED: 4,
  WEAPON_RELOADED: 5,
  WEAPON_SWAP_STARTED: 6,
  WEAPON_SWAPPED: 7,
  MELEE_SWUNG: 8,
  PLAYER_DAMAGED: 9,
  // 10 was PLAYER_DIED (removed in Story 2.8): never reuse a kind number.
  WAVE_STARTED: 11,
  WAVE_ENDED: 12,
  WAVE_RUSH_STARTED: 13,
  PLAYER_DOWNED: 14,
  PLAYER_REVIVED: 15,
  PLAYER_OUT: 16,
  PLAYER_RETURNED: 17,
  TEAM_WIPED: 18,
  MONEY_EARNED: 19,
  BUILD_STARTED: 20, // Story 3.1
  BUILDING_PLACED: 21, // Story 3.4
  BUILDING_DESTROYED: 22, // Story 3.5; Stories 12.1 / 12.4: an optional 8th field, the decay-loss cause (index + 1)
  TURRET_FIRED: 23, // Story 3.6
  BUILDING_REPAIRED: 24, // Story 3.7
  // 25 was RUN_HELD_OUT (Story 3.10; replaced by Story 6.11's vote): never reuse a kind number.
  DECAY_STAGE_CHANGED: 26, // Story 4.5
  // Story 5.9 (next free numbers at merge; never reuse):
  BUILDING_UPGRADED: 27,
  MINE_EXPLODED: 28,
  SPITTER_SPAT: 29, // Story 5.6 (renumbered at the 5.9 merge; never reuse)
  ACID_SPLASHED: 30, // Story 5.6
  WEAPON_UPGRADED: 31, // Story 5.1 (renumber at merge if taken; never reuse)
  BRUTE_SPAWNED: 32, // Story 5.7 (31 is 5.1's WEAPON_UPGRADED; renumber at merge if taken, never reuse)
  // Story 5.8 (next free numbers when built; 5.4/5.5 are built in parallel: renumber at merge if taken, never reuse)
  BLOATER_SWELL_STARTED: 33,
  BLOATER_BURST: 34,
  // Story 5.5 (renumbered after 5.8's at the merge; never reuse):
  GRENADE_LAUNCHED: 35,
  EXPLOSION_HAPPENED: 36,
  FLAME_STARTED: 37, // Story 5.4 (27–32 taken, 33/34 = 5.8 Bloaters, 35/36 = 5.5 Grenade Launcher; never reuse)
  FLAME_STOPPED: 38, // Story 5.4
  // Story 5.12 (next free numbers when built; 5.10 is built in parallel: renumber at merge if taken, never reuse)
  CONSUMABLE_USED: 39,
  MOLOTOV_IGNITED: 40,
  BEAR_TRAP_SNAPPED: 41, // Story 5.14 (39/40 are Story 5.12's consumable.used / molotov.ignited; never reuse)
  BUILDING_SOLD: 42, // Story 5.20 (39/40 = 5.12, 41 = 5.14; renumber at merge if taken, never reuse)
  BUILDING_MOVED: 43, // Story 5.22 (in 5.21; renumber at merge if 5.23 took 43, never reuse)
  // Story 6.5 (next free numbers when built; 6.8–6.11 add theirs: renumber at merge if taken, never reuse)
  BOSS_WARNING: 44,
  BOSS_ARRIVED: 45,
  BOSS_TELEGRAPH: 46,
  BOSS_SLAMMED: 47,
  BOSS_TARGET_CHANGED: 48,
  BOSS_HIT: 49,
  // Stories 6.6 + 6.7 (next free numbers when built; 6.8–6.11 add theirs: renumber at merge if taken, never reuse)
  BOSS_CRASHED: 50,
  BOSS_THROWN_IMPACT: 51,
  BOSS_ENRAGED: 52,
  BOSS_CRAWLER_DROPPED: 53,
  BOSS_KILLED: 54,
  // Story 6.8 (55–64 are 6.8's; 50–54 are 6.6's boss kinds; never reuse)
  EVENT_TRIGGERED: 55,
  EVENT_PHASE_CHANGED: 56,
  EVENT_ENDED: 57,
  EVENT_SKIPPED: 58,
  // Stories 6.11 + 6.12 (kinds 65–74 reserved; 55–64 are 6.8's; never reuse)
  RUN_VOTE_OPENED: 65,
  RUN_VOTE_RESOLVED: 66,
  RUN_EXTRACTED: 67,
  // Story 12.2 (68–71, in 6.11's reserved 65–74; never reuse)
  PLAYER_BOARDED: 68,
  RUN_EXTRACT_CUT: 69,
  RUN_LIFTED: 70,
  RUN_EXTRACT_DONE: 71,
  // Stories 6.9 + 6.10 (75–84 are theirs; never reuse)
  WEAPON_CRATE_TAKEN: 75,
  // Story 7.12 (130–139 are 7.12's, Epic 7 brief 27; never reuse)
  LOOT_DROPPED: 130,
  LOOT_FOUND: 131,
  LOOT_EXPIRED: 132,
  // Stories 14.3 + 14.4 (140–149 are Epic 14's; never reuse)
  SCREAMER_WARNED: 140,
  SCREAMER_SCREAMED: 141,
  ZOMBIE_SHOT_BLOCKED: 142,
  // Story 14.5 (150–159 are its; never reuse)
  OBJECTIVE_CHANGED: 150,
  OBJECTIVE_DROP: 151,
  // Story 15.3 (160–164 are its; never reuse)
  LOOTER_STOLE: 160,
  LOOTER_ESCAPED: 161,
  LOOTER_RETURNED: 162,
  // Story 15.5 (170–174 are its; never reuse)
  FIRE_DOUSED: 170,
  MOLOTOV_DOUSED: 171,
  MOLOTOV_BURNING: 172,
  // Story 15.6 (175–179 are its; never reuse)
  MACHINE_OFF: 175,
  MACHINE_ON: 176,
  // Story 15.8 (185–189 are its; never reuse)
  CHAINED_SWEPT: 185,
} as const;
export type NetEventKind = (typeof NET_EVENT_KIND)[keyof typeof NET_EVENT_KIND];

/** One encoded event: `[kind, …fields]`, all integers. */
export type NetEvent = readonly number[];

/** `sim.events_flushed` payload: the events of one server tick, in emit order. */
export interface SimEventsFlushed {
  tick: number;
  events: NetEvent[];
}

/** Story 15.5: numbers per fire in `molotov.burning`. */
const BURNING_FIELDS = 8;

/** "No player" / "no zombie" on the wire. */
export const NET_NONE = 255;

export interface NetEventContext {
  readonly balance: Balance;
  /** Encode only: the net id of a zombie pool slot (`slot | generation << 8`). */
  readonly zombieNetId?: (zombieId: number) => number;
  /**
   * Decode only (Story 5.5): the tick of the `sim.events_flushed` being decoded (the server's
   * `world.tick` after the step, i.e. emit tick + 1): `grenade.launched` rebuilds its absolute
   * landing tick from it. Absent = 0.
   */
  tick?: number;
}

const PLAYER_IDS: readonly string[] = Array.from({ length: MAX_PLAYERS }, (_, i) => `p${i}`);

/** `"p0"`–`"p3"` → 0–3; anything else → NET_NONE. */
export function playerSlotOf(playerId: string | null): number {
  if (playerId === null || playerId.length !== 2 || playerId.charCodeAt(0) !== 112 /* p */) return NET_NONE;
  const slot = playerId.charCodeAt(1) - 48;
  return slot >= 0 && slot < MAX_PLAYERS ? slot : NET_NONE;
}

/** 0–3 → `"p0"`–`"p3"` (no allocation); NET_NONE → null. */
export function playerIdOfSlot(slot: number): string | null {
  return PLAYER_IDS[slot] ?? null;
}

/** The pool slot of a net id (the index the client mirror uses). */
export const zombieSlotOfNetId = (netId: number): number => netId & 0xff;

const cm = (m: number): number => Math.round(m * 100);
const tenths = (v: number): number => Math.round(v * 10);

function weaponIndex(balance: Balance, id: WeaponId): number {
  const i = weaponIds(balance).indexOf(id);
  return i < 0 ? NET_NONE : i;
}
const weaponOf = (balance: Balance, i: number): WeaponId => weaponIds(balance)[i] ?? "";

const zid = (ctx: NetEventContext, zombieId: number): number => (ctx.zombieNetId ? ctx.zombieNetId(zombieId) : zombieId);

/** Encodes an event for the wire, or `null` for events that are not forwarded (`test.ping`). */
export function encodeNetEvent(e: SimEvent, ctx: NetEventContext): NetEvent | null {
  const b = ctx.balance;
  const K = NET_EVENT_KIND;
  switch (e.type) {
    case "zombie.killed":
      // Story 3.6: a turret's kill appends its building id (index 6); its weapon (a building type) is NET_NONE.
      return e.buildingId !== undefined
        ? [K.ZOMBIE_KILLED, zid(ctx, e.zombieId), playerSlotOf(e.killerId), cm(e.x), cm(e.y), weaponIndex(b, e.weapon), e.buildingId]
        : [K.ZOMBIE_KILLED, zid(ctx, e.zombieId), playerSlotOf(e.killerId), cm(e.x), cm(e.y), weaponIndex(b, e.weapon)];
    case "zombie.hit":
      return [
        K.ZOMBIE_HIT,
        zid(ctx, e.zombieId),
        cm(e.x),
        cm(e.y),
        quantizeHeading(e.dirX, e.dirY),
        tenths(e.damage),
        weaponIndex(b, e.weapon),
        playerSlotOf(e.sourceId), // Story 2.7 (appended: index 7)
      ];
    case "weapon.fired":
      // Story 5.3: a pellet gun's shot appends its 16-bit input seq (index 6): remote clients rebuild the fan from it.
      return e.seq !== undefined
        ? [K.WEAPON_FIRED, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), cm(e.x), cm(e.y), quantizeHeading(e.dirX, e.dirY), e.seq & 0xffff]
        : [K.WEAPON_FIRED, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), cm(e.x), cm(e.y), quantizeHeading(e.dirX, e.dirY)];
    case "weapon.reload_started":
      return [K.WEAPON_RELOAD_STARTED, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), Math.round(e.reloadS * 1000)];
    case "weapon.reloaded":
      return [K.WEAPON_RELOADED, playerSlotOf(e.playerId), weaponIndex(b, e.weapon)];
    case "weapon.swap_started":
      return [K.WEAPON_SWAP_STARTED, playerSlotOf(e.playerId)];
    case "weapon.swapped":
      return [K.WEAPON_SWAPPED, playerSlotOf(e.playerId), e.active, weaponIndex(b, e.weapon)];
    case "melee.swung":
      // Arc and range come from the weapon's balance on decode (melee.ts emits exactly those).
      // Story 5.2: a quiet weapon's (Chainsaw) swing appends its hit count (index 6).
      return e.hits !== undefined
        ? [K.MELEE_SWUNG, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), cm(e.x), cm(e.y), quantizeHeading(e.dirX, e.dirY), Math.min(255, e.hits)]
        : [K.MELEE_SWUNG, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), cm(e.x), cm(e.y), quantizeHeading(e.dirX, e.dirY)];
    case "player.damaged": {
      // Story 5.9: a negative source (fire -1, blast -2) travels as is. Story 5.4: the tag
      // (`DAMAGE_TAGS` index, index 4) and the source player's slot (friendly fire, index 5) are
      // appended only when they say more than the source does (a player's fire or blast): bites,
      // car fire, acid and owner-less blasts keep their 4-field tuple (0 added bytes).
      const src = e.sourceZombieId < 0 ? e.sourceZombieId : zid(ctx, e.sourceZombieId);
      if (e.sourcePlayerId === null && e.tag === legacyTag(e.sourceZombieId)) return [K.PLAYER_DAMAGED, playerSlotOf(e.playerId), tenths(e.amount), src];
      return [K.PLAYER_DAMAGED, playerSlotOf(e.playerId), tenths(e.amount), src, DAMAGE_TAGS.indexOf(e.tag), playerSlotOf(e.sourcePlayerId)];
    }
    case "player.downed":
      return [K.PLAYER_DOWNED, playerSlotOf(e.playerId)];
    case "player.revived":
      return [K.PLAYER_REVIVED, playerSlotOf(e.playerId), playerSlotOf(e.reviverId)];
    case "player.out":
      return [K.PLAYER_OUT, playerSlotOf(e.playerId)];
    case "player.returned":
      return [K.PLAYER_RETURNED, playerSlotOf(e.playerId), cm(e.x), cm(e.y)];
    case "team.wiped":
      return [K.TEAM_WIPED, e.wave];
    case "run.vote_opened":
      return [K.RUN_VOTE_OPENED, e.wave, e.ticks];
    case "run.vote_resolved":
      return [K.RUN_VOTE_RESOLVED, e.choice === "stay" ? 1 : 0, e.extract, e.stay, e.silent];
    case "run.extracted":
      return [K.RUN_EXTRACTED, e.wave, e.endless ? 1 : 0];
    case "player.boarded":
      return [K.PLAYER_BOARDED, playerSlotOf(e.playerId)];
    case "run.extract_cut":
      return [K.RUN_EXTRACT_CUT];
    case "run.lifted":
      return [K.RUN_LIFTED, e.tick];
    case "run.extract_done":
      return [K.RUN_EXTRACT_DONE, e.wave];
    case "wave.started":
      return [K.WAVE_STARTED, e.number, e.size];
    case "wave.ended":
      return [K.WAVE_ENDED, e.number];
    case "wave.rush_started":
      return [K.WAVE_RUSH_STARTED, e.count];
    case "money.earned":
      // Story 3.2: the HUD's "+N" (the wallet itself comes from schema).
      return [K.MONEY_EARNED, playerSlotOf(e.playerId), e.amount, MONEY_REASONS.indexOf(e.reason)];
    case "build.started":
      return [K.BUILD_STARTED, e.wave];
    case "building.placed": {
      // Story 3.4: the type as its `buildingTypeIds` index (the building itself comes from schema).
      const t = buildingTypeIds(b).indexOf(e.buildingType);
      return [K.BUILDING_PLACED, e.buildingId, t < 0 ? NET_NONE : t, playerSlotOf(e.ownerId), e.gx, e.gy, e.rot];
    }
    case "building.destroyed": {
      // Story 3.5: for the debris FX (the removal itself comes from schema, on the same patch).
      const t = buildingTypeIds(b).indexOf(e.buildingType);
      // Story 12.1 / 12.4: a decay loss appends its cause (index + 1) for the owner's toast; others stay 7 long.
      if (e.cause !== undefined) return [K.BUILDING_DESTROYED, e.buildingId, t < 0 ? NET_NONE : t, playerSlotOf(e.ownerId), e.gx, e.gy, e.rot, BUILDING_LOSS_CAUSES.indexOf(e.cause) + 1];
      return [K.BUILDING_DESTROYED, e.buildingId, t < 0 ? NET_NONE : t, playerSlotOf(e.ownerId), e.gx, e.gy, e.rot];
    }
    case "turret.fired":
      // Story 3.6: id + heading only; the client puts the muzzle at its building (`muzzleM` from the centre).
      // Story 14.6: a Smart turret's first shot at a new target appends a 1.
      if (e.newTarget) return [K.TURRET_FIRED, e.buildingId, quantizeHeading(e.dirX, e.dirY), 1];
      return [K.TURRET_FIRED, e.buildingId, quantizeHeading(e.dirX, e.dirY)];
    case "building.repaired":
      // Story 3.7: FX only (HP and wallet come from schema).
      return [K.BUILDING_REPAIRED, e.buildingId, playerSlotOf(e.playerId), e.cost, cm(e.x), cm(e.y)];
    case "decay.stage_changed":
      // Story 4.5: the banner (the map itself follows the room state's decayStage / decayVariants).
      return [K.DECAY_STAGE_CHANGED, e.stage, e.from];
    case "building.upgraded": {
      // Story 5.9: FX + toast (the new type, HP and wallet come from schema).
      const t = buildingTypeIds(b).indexOf(e.toType);
      return [K.BUILDING_UPGRADED, e.buildingId, playerSlotOf(e.playerId), e.cost, t < 0 ? NET_NONE : t, cm(e.x), cm(e.y)];
    }
    case "building.sold": {
      // Story 5.20: the lift-and-fade and "+$N" (the removal and wallet come from schema).
      const t = buildingTypeIds(b).indexOf(e.buildingType);
      return [K.BUILDING_SOLD, e.buildingId, playerSlotOf(e.ownerId), e.refund, cm(e.x), cm(e.y), t < 0 ? NET_NONE : t, e.rot];
    }
    case "building.moved": {
      // Story 5.22: FX (the new spot itself comes from schema, on the same patch).
      const t = buildingTypeIds(b).indexOf(e.buildingType);
      return [K.BUILDING_MOVED, e.buildingId, playerSlotOf(e.ownerId), e.gx, e.gy, e.rot, t < 0 ? NET_NONE : t];
    }
    case "mine.exploded":
      // Story 5.9: the blast FX (the removal comes from schema; hits and kills are their own events).
      return [K.MINE_EXPLODED, e.buildingId, cm(e.x), cm(e.y)];
    case "bear_trap.snapped":
      // Story 5.14: the clang + snap FX (closed/open and the held zombie come from schema state).
      return [K.BEAR_TRAP_SNAPPED, e.buildingId, cm(e.x), cm(e.y)];
    case "spitter.spat":
      // Story 5.6: the glob's flight (cosmetic on the client; damage is server truth).
      return [K.SPITTER_SPAT, zid(ctx, e.zombieId), e.spitId, cm(e.x), cm(e.y), cm(e.toX), cm(e.toY)];
    case "acid.splashed":
      return [K.ACID_SPLASHED, e.puddleId, cm(e.x), cm(e.y), playerSlotOf(e.hitPlayerId)];
    case "zombie.brute_spawned":
      // Story 5.7: the roar and (first only) the banner; the Brute itself comes in the horde stream.
      return [K.BRUTE_SPAWNED, zid(ctx, e.zombieId), cm(e.x), cm(e.y), e.first ? 1 : 0];
    case "weapon.crate_taken": // Story 6.9
      return [K.WEAPON_CRATE_TAKEN, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), e.slot, e.level];
    case "weapon.upgraded":
      // Story 5.1: one per upgrade (the level itself comes from schema level0/level1).
      return [K.WEAPON_UPGRADED, playerSlotOf(e.playerId), weaponIndex(b, e.weapon), e.slot, e.level];
    case "grenade.launched":
      // Story 5.5: the round's flight (cosmetic on the client); the landing tick as ticks from the launch (u8).
      // Story 5.12: a thrown consumable appends its item (index + 1, index 9); a launcher round adds 0 bytes.
      return e.item !== undefined && e.item > 0
        ? [K.GRENADE_LAUNCHED, playerSlotOf(e.playerId), e.grenadeId & 0xff, cm(e.x), cm(e.y), cm(e.tx), cm(e.ty), Math.min(255, Math.max(0, e.flightTicks)), e.seq & 0xffff, e.item & 0xff]
        : [K.GRENADE_LAUNCHED, playerSlotOf(e.playerId), e.grenadeId & 0xff, cm(e.x), cm(e.y), cm(e.tx), cm(e.ty), Math.min(255, Math.max(0, e.flightTicks)), e.seq & 0xffff]; // review L1: the shot's seq (index 8)
    case "explosion.happened":
      // Story 5.5: the visual (hits, kills and player damage are their own events); the round's id appended (index 6).
      return [K.EXPLOSION_HAPPENED, e.kind, cm(e.x), cm(e.y), cm(e.radiusM), playerSlotOf(e.sourcePlayerId), e.grenadeId & 0xff];
    case "bloater.swell_started":
      // Story 5.8: the swell cue and the fuse ring (the swell itself is the streamed SWELL state).
      return [K.BLOATER_SWELL_STARTED, zid(ctx, e.zombieId), cm(e.x), cm(e.y)];
    case "bloater.burst":
      // Story 5.8: the burst FX and the gas cloud (no cloud state on the wire; hits and kills are their own events).
      return [K.BLOATER_BURST, cm(e.x), cm(e.y), e.chain ? 1 : 0];
    case "weapon.flame_started":
      // Story 5.4: the burst's first tick (the cone's direction is the flamer's synced heading).
      return [K.FLAME_STARTED, playerSlotOf(e.playerId), weaponIndex(b, e.weapon)];
    case "weapon.flame_stopped":
      return [K.FLAME_STOPPED, playerSlotOf(e.playerId)];
    case "consumable.used":
      // Story 5.12: HUD + sound only (the count comes from schema; a throw's flight is its grenade.launched).
      return [K.CONSUMABLE_USED, playerSlotOf(e.playerId), e.item & 0xff];
    case "molotov.ignited":
      // Story 5.12: the zone (shape and lifetime from balance; no zone state on the wire). Story 9.18: the
      // throw's u8 heading (index 6) and the clip along it in cm (index 7); the sim's values are already
      // quantised (B2), so the decoded zone is the sim's to the bit.
      return e.dirX === undefined || e.dirY === undefined || e.clipM === undefined
        ? [K.MOLOTOV_IGNITED, e.zoneId & 0xffff, e.item & 0xff, cm(e.x), cm(e.y), playerSlotOf(e.playerId)]
        : [K.MOLOTOV_IGNITED, e.zoneId & 0xffff, e.item & 0xff, cm(e.x), cm(e.y), playerSlotOf(e.playerId), quantizeHeading(e.dirX, e.dirY), Math.max(0, Math.min(0xffff, Math.round(e.clipM * 100)))];
    // Story 6.5: ticks absolute (the client draws a telegraph from the server's start tick, F3).
    case "boss.warning":
      return [K.BOSS_WARNING, cm(e.x), cm(e.y), e.hitTick];
    case "boss.arrived":
      return [K.BOSS_ARRIVED, cm(e.x), cm(e.y), e.maxHp, e.look & 0xff];
    case "boss.telegraph":
      return [K.BOSS_TELEGRAPH, e.attackId & 0xffff, e.kind & 0xff, e.startTick, e.hitTick, cm(e.cx), cm(e.cy), cm(e.radiusM), cm(e.endX), cm(e.endY), e.crash ? 1 : 0, e.src & 0xff, cm(e.srcX), cm(e.srcY)];
    case "boss.slammed":
      return [K.BOSS_SLAMMED, e.attackId & 0xffff, cm(e.x), cm(e.y)];
    case "boss.target_changed":
      return [K.BOSS_TARGET_CHANGED, playerSlotOf(e.playerId)];
    case "boss.hit":
      return [K.BOSS_HIT, tenths(e.amount), weaponIndex(b, e.weapon), playerSlotOf(e.sourceId)];
    case "boss.crashed":
      return [K.BOSS_CRASHED, e.attackId & 0xffff, cm(e.x), cm(e.y)];
    case "boss.thrown_impact":
      return [K.BOSS_THROWN_IMPACT, e.attackId & 0xffff, cm(e.x), cm(e.y)];
    case "boss.enraged":
      return [K.BOSS_ENRAGED, cm(e.x), cm(e.y)];
    case "boss.crawler_dropped":
      return [K.BOSS_CRAWLER_DROPPED, cm(e.x), cm(e.y)];
    case "boss.killed":
      return [K.BOSS_KILLED, playerSlotOf(e.killerId), weaponIndex(b, e.weapon), cm(e.x), cm(e.y), e.number & 0xff];
    // Story 6.8: kinds and outcomes as indices; ticks absolute (the client draws countdowns from the server's ticks).
    case "event.triggered":
      return [K.EVENT_TRIGGERED, EVENT_KINDS.indexOf(e.kind), e.wave, cm(e.x), cm(e.y), e.startTick, e.phase, e.lane < 0 ? NET_NONE : e.lane];
    case "event.phase_changed":
      return [K.EVENT_PHASE_CHANGED, EVENT_KINDS.indexOf(e.kind), e.phase, e.tick, playerSlotOf(e.playerId)];
    case "event.ended":
      return [K.EVENT_ENDED, EVENT_KINDS.indexOf(e.kind), EVENT_OUTCOMES.indexOf(e.outcome)];
    case "event.skipped":
      return [K.EVENT_SKIPPED, EVENT_KINDS.indexOf(e.kind), e.wave];
    // Story 7.12: global (everyone sees the same bag, B4); the until tick absolute (the client hides it there).
    case "loot.dropped":
      return [K.LOOT_DROPPED, cm(e.x), cm(e.y), e.untilTick, e.variant & 0xff];
    case "loot.found":
      return [K.LOOT_FOUND, playerSlotOf(e.playerId), e.wave & 0xff];
    case "loot.expired":
      return [K.LOOT_EXPIRED];
    // Story 14.3: the warning is also the streamed WINDUP state, the speed-up each zombie's streamed bit.
    case "screamer.warned":
      return [K.SCREAMER_WARNED, zid(ctx, e.zombieId), cm(e.x), cm(e.y)];
    case "screamer.screamed":
      return [K.SCREAMER_SCREAMED, zid(ctx, e.zombieId), cm(e.x), cm(e.y), e.boosted & 0xff];
    // Story 15.3: where to draw it; who gets what back comes with the `money.earned` events.
    case "looter.stole":
      return [K.LOOTER_STOLE, zid(ctx, e.zombieId), cm(e.x), cm(e.y), e.amount & 0xff];
    case "looter.escaped":
      return [K.LOOTER_ESCAPED, zid(ctx, e.zombieId), cm(e.x), cm(e.y), e.amount & 0xff];
    case "looter.returned":
      return [K.LOOTER_RETURNED, zid(ctx, e.zombieId), cm(e.x), cm(e.y), e.amount & 0xff];
    // Story 15.5: a phone knows the place of both; `molotov.burning` goes to one phone (`RunRoom.ts`), `BURNING_FIELDS` numbers a fire.
    case "fire.doused":
      return [K.FIRE_DOUSED, e.index];
    case "molotov.doused":
      return [K.MOLOTOV_DOUSED, e.zoneId & 0xffff];
    case "molotov.burning":
      return [K.MOLOTOV_BURNING, ...e.zones.flatMap((z) => [z.zoneId & 0xffff, z.item & 0xff, cm(z.x), cm(z.y), quantizeHeading(z.dirX, z.dirY), cm(z.clipM), z.ageTicks, z.leftTicks])];
    // Story 15.6: the flash between a machine and its Lineman.
    case "machine.off":
      return [K.MACHINE_OFF, e.buildingId, zid(ctx, e.zombieId), cm(e.x), cm(e.y)];
    case "machine.on":
      return [K.MACHINE_ON, e.buildingId, cm(e.x), cm(e.y)];
    // Story 15.8: the hit's sound and the line's bend (the knock itself is in the player's record).
    case "chained.swept":
      return [K.CHAINED_SWEPT, playerSlotOf(e.playerId), cm(e.x), cm(e.y), quantizeHeading(e.dirX, e.dirY)];
    case "zombie.shot_blocked": // Story 14.4
      return [K.ZOMBIE_SHOT_BLOCKED, zid(ctx, e.zombieId), cm(e.x), cm(e.y), quantizeHeading(e.dirX, e.dirY), weaponIndex(b, e.weapon), playerSlotOf(e.sourceId)];
    case "objective.changed": // Story 14.5: global: everybody sees the prop and its marker
      return [K.OBJECTIVE_CHANGED, OBJECTIVE_KINDS.indexOf(e.kind), e.look, e.state, cm(e.x), cm(e.y)];
    case "objective.drop":
      return [K.OBJECTIVE_DROP, e.phase, cm(e.x), cm(e.y), playerSlotOf(e.playerId)];
    case "test.ping":
      return null;
  }
}

const n = (t: NetEvent, i: number): number => t[i] ?? 0;

/** Story 5.4: the tag a tag-less `player.damaged` tuple implies (4.8 fire −1, 5.9 blast −2, 5.6 acid −3, else a bite). */
function legacyTag(src: number): DamageTag {
  return src === -1 ? "fire" : src === -2 ? "explosion" : src === -3 ? "acid" : "zombie";
}
const pid = (t: NetEvent, i: number): string => playerIdOfSlot(n(t, i)) ?? "";

/**
 * Rebuilds a SimEvent from a tuple. `playerId` becomes `"p" + slot`; `zombieId` becomes the pool
 * slot (`netId & 0xff`); the tuple keeps the full net id (index 1 for zombie events) for Story 2.7.
 * Returns `null` for an unknown kind (a newer server; never thrown on).
 */
export function decodeNetEvent(t: NetEvent, ctx: NetEventContext): SimEvent | null {
  const b = ctx.balance;
  const K = NET_EVENT_KIND;
  switch (t[0]) {
    case K.ZOMBIE_KILLED: {
      const killed: Extract<SimEvent, { type: "zombie.killed" }> = {
        type: "zombie.killed",
        zombieId: zombieSlotOfNetId(n(t, 1)),
        killerId: playerIdOfSlot(n(t, 2)),
        x: n(t, 3) / 100,
        y: n(t, 4) / 100,
        weapon: weaponOf(b, n(t, 5)),
      };
      if (t.length > 6) killed.buildingId = n(t, 6); // Story 3.6: a turret's kill
      return killed;
    }
    case K.ZOMBIE_HIT: {
      const a = headingToRad(n(t, 4));
      return {
        type: "zombie.hit",
        zombieId: zombieSlotOfNetId(n(t, 1)),
        x: n(t, 2) / 100,
        y: n(t, 3) / 100,
        dirX: Math.cos(a),
        dirY: Math.sin(a),
        damage: n(t, 5) / 10,
        weapon: weaponOf(b, n(t, 6)),
        // Story 2.7; a tuple without it (older server) has no source.
        sourceId: playerIdOfSlot(t[7] ?? NET_NONE),
      };
    }
    case K.WEAPON_FIRED: {
      const a = headingToRad(n(t, 5));
      const fired: Extract<SimEvent, { type: "weapon.fired" }> = {
        type: "weapon.fired",
        playerId: pid(t, 1),
        weapon: weaponOf(b, n(t, 2)),
        x: n(t, 3) / 100,
        y: n(t, 4) / 100,
        dirX: Math.cos(a),
        dirY: Math.sin(a),
      };
      if (t.length > 6) fired.seq = n(t, 6) & 0xffff; // Story 5.3: a pellet gun's seq
      return fired;
    }
    case K.WEAPON_RELOAD_STARTED:
      return { type: "weapon.reload_started", playerId: pid(t, 1), weapon: weaponOf(b, n(t, 2)), reloadS: n(t, 3) / 1000 };
    case K.WEAPON_RELOADED:
      return { type: "weapon.reloaded", playerId: pid(t, 1), weapon: weaponOf(b, n(t, 2)) };
    case K.WEAPON_SWAP_STARTED:
      return { type: "weapon.swap_started", playerId: pid(t, 1) };
    case K.WEAPON_SWAPPED:
      return { type: "weapon.swapped", playerId: pid(t, 1), active: n(t, 2) === 1 ? 1 : 0, weapon: weaponOf(b, n(t, 3)) };
    case K.MELEE_SWUNG: {
      const a = headingToRad(n(t, 5));
      const weapon = weaponOf(b, n(t, 2));
      const stats = b.weapons[weapon];
      const melee = stats?.kind === "melee" ? stats : null;
      const swung: Extract<SimEvent, { type: "melee.swung" }> = {
        type: "melee.swung",
        playerId: pid(t, 1),
        weapon,
        x: n(t, 3) / 100,
        y: n(t, 4) / 100,
        dirX: Math.cos(a),
        dirY: Math.sin(a),
        arcDeg: melee?.arcDeg ?? 0,
        rangeM: melee?.rangeM ?? 0,
      };
      if (t.length > 6) swung.hits = n(t, 6); // Story 5.2: a quiet weapon's hit count
      return swung;
    }
    case K.PLAYER_DAMAGED: {
      const src = n(t, 3);
      // Story 5.4: a tuple without the tag (older server) takes it from the source.
      const tag = t.length > 4 ? (DAMAGE_TAGS[n(t, 4)] ?? legacyTag(src)) : legacyTag(src);
      return {
        type: "player.damaged",
        playerId: pid(t, 1),
        amount: n(t, 2) / 10,
        sourceZombieId: src < 0 ? src : zombieSlotOfNetId(src),
        tag,
        sourcePlayerId: playerIdOfSlot(t[5] ?? NET_NONE),
      };
    }
    case K.SCREAMER_WARNED:
      return { type: "screamer.warned", zombieId: zombieSlotOfNetId(n(t, 1)), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.SCREAMER_SCREAMED:
      return { type: "screamer.screamed", zombieId: zombieSlotOfNetId(n(t, 1)), generation: zombieGenerationOfNetId(n(t, 1)), x: n(t, 2) / 100, y: n(t, 3) / 100, boosted: n(t, 4) };
    case K.LOOTER_STOLE:
    case K.LOOTER_ESCAPED:
    case K.LOOTER_RETURNED: {
      const type = t[0] === K.LOOTER_STOLE ? "looter.stole" : t[0] === K.LOOTER_ESCAPED ? "looter.escaped" : "looter.returned";
      return { type, zombieId: zombieSlotOfNetId(n(t, 1)), x: n(t, 2) / 100, y: n(t, 3) / 100, amount: n(t, 4) };
    }
    case K.FIRE_DOUSED:
      return { type: "fire.doused", index: n(t, 1) };
    case K.MOLOTOV_DOUSED:
      return { type: "molotov.doused", zoneId: n(t, 1) };
    case K.MOLOTOV_BURNING: {
      const zones: LiveMolotov[] = [];
      for (let i = 1; i + BURNING_FIELDS <= t.length; i += BURNING_FIELDS)
        zones.push({ zoneId: n(t, i), item: n(t, i + 1), x: n(t, i + 2) / 100, y: n(t, i + 3) / 100, dirX: coneDirX(n(t, i + 4)), dirY: coneDirY(n(t, i + 4)), clipM: n(t, i + 5) / 100, ageTicks: n(t, i + 6), leftTicks: n(t, i + 7) });
      return { type: "molotov.burning", zones };
    }
    case K.MACHINE_OFF:
      return { type: "machine.off", buildingId: n(t, 1), zombieId: zombieSlotOfNetId(n(t, 2)), x: n(t, 3) / 100, y: n(t, 4) / 100 };
    case K.MACHINE_ON:
      return { type: "machine.on", buildingId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.CHAINED_SWEPT: {
      const a = headingToRad(n(t, 4));
      return { type: "chained.swept", playerId: pid(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100, dirX: Math.cos(a), dirY: Math.sin(a) };
    }
    case K.ZOMBIE_SHOT_BLOCKED: {
      const a = headingToRad(n(t, 4));
      return { type: "zombie.shot_blocked", zombieId: zombieSlotOfNetId(n(t, 1)), generation: zombieGenerationOfNetId(n(t, 1)), x: n(t, 2) / 100, y: n(t, 3) / 100, dirX: Math.cos(a), dirY: Math.sin(a), weapon: weaponOf(b, n(t, 5)), sourceId: playerIdOfSlot(t[6] ?? NET_NONE) };
    }
    case K.FLAME_STARTED:
      return { type: "weapon.flame_started", playerId: pid(t, 1), weapon: weaponOf(b, n(t, 2)) };
    case K.FLAME_STOPPED:
      return { type: "weapon.flame_stopped", playerId: pid(t, 1) };
    case K.PLAYER_DOWNED:
      return { type: "player.downed", playerId: pid(t, 1) };
    case K.PLAYER_REVIVED:
      return { type: "player.revived", playerId: pid(t, 1), reviverId: pid(t, 2) };
    case K.PLAYER_OUT:
      return { type: "player.out", playerId: pid(t, 1) };
    case K.PLAYER_RETURNED:
      return { type: "player.returned", playerId: pid(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.TEAM_WIPED:
      return { type: "team.wiped", wave: n(t, 1) };
    case K.RUN_VOTE_OPENED:
      return { type: "run.vote_opened", wave: n(t, 1), ticks: n(t, 2) };
    case K.RUN_VOTE_RESOLVED:
      return { type: "run.vote_resolved", choice: n(t, 1) === 1 ? "stay" : "extract", extract: n(t, 2), stay: n(t, 3), silent: n(t, 4) };
    case K.RUN_EXTRACTED:
      return { type: "run.extracted", wave: n(t, 1), endless: n(t, 2) === 1 };
    case K.PLAYER_BOARDED:
      return { type: "player.boarded", playerId: pid(t, 1) };
    case K.RUN_EXTRACT_CUT:
      return { type: "run.extract_cut" };
    case K.RUN_LIFTED:
      return { type: "run.lifted", tick: n(t, 1) };
    case K.RUN_EXTRACT_DONE:
      return { type: "run.extract_done", wave: n(t, 1) };
    case K.WAVE_STARTED:
      return { type: "wave.started", number: n(t, 1), size: n(t, 2) };
    case K.WAVE_ENDED:
      return { type: "wave.ended", number: n(t, 1) };
    case K.WAVE_RUSH_STARTED:
      return { type: "wave.rush_started", count: n(t, 1) };
    case K.MONEY_EARNED: {
      const reason = MONEY_REASONS[n(t, 3)];
      return reason ? { type: "money.earned", playerId: pid(t, 1), amount: n(t, 2), reason } : null;
    }
    case K.BUILD_STARTED:
      return { type: "build.started", wave: n(t, 1) };
    case K.BUILDING_PLACED: {
      const buildingType = buildingTypeIds(b)[n(t, 2)];
      if (buildingType === undefined) return null;
      return { type: "building.placed", buildingId: n(t, 1), buildingType, ownerId: pid(t, 3), gx: n(t, 4), gy: n(t, 5), rot: n(t, 6) };
    }
    case K.BUILDING_DESTROYED: {
      const buildingType = buildingTypeIds(b)[n(t, 2)];
      if (buildingType === undefined) return null;
      const cause = BUILDING_LOSS_CAUSES[n(t, 7) - 1]; // Story 12.1 / 12.4: absent or 0 = not a decay loss
      if (cause !== undefined) return { type: "building.destroyed", buildingId: n(t, 1), buildingType, ownerId: pid(t, 3), gx: n(t, 4), gy: n(t, 5), rot: n(t, 6), cause };
      return { type: "building.destroyed", buildingId: n(t, 1), buildingType, ownerId: pid(t, 3), gx: n(t, 4), gy: n(t, 5), rot: n(t, 6) };
    }
    case K.TURRET_FIRED: {
      // The muzzle (x, y) is not on the wire: NaN until the client puts it at its building.
      const a = headingToRad(n(t, 2));
      const shot: SimEvent = { type: "turret.fired", buildingId: n(t, 1), x: Number.NaN, y: Number.NaN, dirX: Math.cos(a), dirY: Math.sin(a) };
      return n(t, 3) === 1 ? { ...shot, newTarget: true } : shot;
    }
    case K.BUILDING_REPAIRED:
      return { type: "building.repaired", buildingId: n(t, 1), playerId: pid(t, 2), cost: n(t, 3), x: n(t, 4) / 100, y: n(t, 5) / 100 };
    case K.DECAY_STAGE_CHANGED:
      return { type: "decay.stage_changed", stage: n(t, 1), from: n(t, 2) };
    case K.BUILDING_UPGRADED: {
      const toType = buildingTypeIds(b)[n(t, 4)];
      if (toType === undefined) return null;
      return { type: "building.upgraded", buildingId: n(t, 1), playerId: pid(t, 2), cost: n(t, 3), toType, x: n(t, 5) / 100, y: n(t, 6) / 100 };
    }
    case K.BUILDING_SOLD: {
      const buildingType = buildingTypeIds(b)[n(t, 6)];
      if (buildingType === undefined) return null;
      return { type: "building.sold", buildingId: n(t, 1), buildingType, ownerId: pid(t, 2), rot: n(t, 7), refund: n(t, 3), x: n(t, 4) / 100, y: n(t, 5) / 100 };
    }
    case K.BUILDING_MOVED: {
      const buildingType = buildingTypeIds(b)[n(t, 6)];
      if (buildingType === undefined) return null;
      return { type: "building.moved", buildingId: n(t, 1), buildingType, ownerId: pid(t, 2), gx: n(t, 3), gy: n(t, 4), rot: n(t, 5) };
    }
    case K.MINE_EXPLODED:
      return { type: "mine.exploded", buildingId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.BEAR_TRAP_SNAPPED:
      return { type: "bear_trap.snapped", buildingId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.SPITTER_SPAT:
      return { type: "spitter.spat", zombieId: zombieSlotOfNetId(n(t, 1)), spitId: n(t, 2), x: n(t, 3) / 100, y: n(t, 4) / 100, toX: n(t, 5) / 100, toY: n(t, 6) / 100 };
    case K.ACID_SPLASHED:
      return { type: "acid.splashed", puddleId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100, hitPlayerId: playerIdOfSlot(n(t, 4)) };
    case K.BRUTE_SPAWNED:
      return { type: "zombie.brute_spawned", zombieId: zombieSlotOfNetId(n(t, 1)), x: n(t, 2) / 100, y: n(t, 3) / 100, first: n(t, 4) === 1 };
    case K.WEAPON_CRATE_TAKEN:
      return { type: "weapon.crate_taken", playerId: pid(t, 1), weapon: weaponOf(b, n(t, 2)), slot: n(t, 3) === 1 ? 1 : 0, level: n(t, 4) };
    case K.WEAPON_UPGRADED:
      return { type: "weapon.upgraded", playerId: pid(t, 1), weapon: weaponOf(b, n(t, 2)), slot: n(t, 3) === 1 ? 1 : 0, level: n(t, 4) };
    case K.GRENADE_LAUNCHED: {
      const flightTicks = n(t, 7);
      const launched: Extract<SimEvent, { type: "grenade.launched" }> = {
        type: "grenade.launched",
        playerId: pid(t, 1),
        grenadeId: n(t, 2),
        x: n(t, 3) / 100,
        y: n(t, 4) / 100,
        tx: n(t, 5) / 100,
        ty: n(t, 6) / 100,
        landTick: (ctx.tick ?? 1) - 1 + flightTicks,
        flightTicks,
        seq: n(t, 8) & 0xffff,
      };
      if (t.length > 9 && n(t, 9) > 0) launched.item = n(t, 9); // Story 5.12: a thrown consumable
      return launched;
    }
    case K.CONSUMABLE_USED:
      return { type: "consumable.used", playerId: pid(t, 1), item: n(t, 2) };
    case K.MOLOTOV_IGNITED: {
      const lit: Extract<SimEvent, { type: "molotov.ignited" }> = { type: "molotov.ignited", zoneId: n(t, 1), item: n(t, 2), x: n(t, 3) / 100, y: n(t, 4) / 100, playerId: playerIdOfSlot(n(t, 5)) };
      if (t.length > 7) {
        // Story 9.18: the same formulas as the sim (hazards/molotovCone.ts), so the vectors match to the bit.
        const h = n(t, 6) & 0xff;
        lit.dirX = coneDirX(h);
        lit.dirY = coneDirY(h);
        lit.clipM = n(t, 7) / 100;
      }
      return lit;
    }
    case K.EXPLOSION_HAPPENED: {
      const kind = n(t, 1);
      if (kind >= EXPLOSION_KINDS.length) return null;
      return { type: "explosion.happened", kind, x: n(t, 2) / 100, y: n(t, 3) / 100, radiusM: n(t, 4) / 100, sourcePlayerId: playerIdOfSlot(n(t, 5)), grenadeId: n(t, 6) };
    }
    case K.BLOATER_SWELL_STARTED:
      return { type: "bloater.swell_started", zombieId: zombieSlotOfNetId(n(t, 1)), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.BLOATER_BURST:
      return { type: "bloater.burst", x: n(t, 1) / 100, y: n(t, 2) / 100, chain: n(t, 3) === 1 };
    case K.BOSS_WARNING:
      return { type: "boss.warning", x: n(t, 1) / 100, y: n(t, 2) / 100, hitTick: n(t, 3) };
    case K.BOSS_ARRIVED:
      return { type: "boss.arrived", x: n(t, 1) / 100, y: n(t, 2) / 100, maxHp: n(t, 3), look: n(t, 4) };
    case K.BOSS_TELEGRAPH:
      return {
        type: "boss.telegraph",
        attackId: n(t, 1),
        kind: n(t, 2),
        startTick: n(t, 3),
        hitTick: n(t, 4),
        cx: n(t, 5) / 100,
        cy: n(t, 6) / 100,
        radiusM: n(t, 7) / 100,
        endX: n(t, 8) / 100,
        endY: n(t, 9) / 100,
        crash: n(t, 10) === 1,
        src: n(t, 11),
        srcX: n(t, 12) / 100,
        srcY: n(t, 13) / 100,
      };
    case K.BOSS_SLAMMED:
      return { type: "boss.slammed", attackId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.BOSS_TARGET_CHANGED:
      return { type: "boss.target_changed", playerId: playerIdOfSlot(n(t, 1)) };
    case K.BOSS_HIT:
      return { type: "boss.hit", amount: n(t, 1) / 10, weapon: weaponOf(b, n(t, 2)), sourceId: playerIdOfSlot(n(t, 3)) };
    case K.BOSS_CRASHED:
      return { type: "boss.crashed", attackId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.BOSS_THROWN_IMPACT:
      return { type: "boss.thrown_impact", attackId: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100 };
    case K.BOSS_ENRAGED:
      return { type: "boss.enraged", x: n(t, 1) / 100, y: n(t, 2) / 100 };
    case K.BOSS_CRAWLER_DROPPED:
      return { type: "boss.crawler_dropped", x: n(t, 1) / 100, y: n(t, 2) / 100 };
    case K.BOSS_KILLED:
      return { type: "boss.killed", killerId: playerIdOfSlot(n(t, 1)), weapon: weaponOf(b, n(t, 2)), x: n(t, 3) / 100, y: n(t, 4) / 100, number: n(t, 5) };
    case K.EVENT_TRIGGERED: {
      const kind = EVENT_KINDS[n(t, 1)];
      if (kind === undefined) return null;
      const lane = n(t, 7);
      return { type: "event.triggered", kind, wave: n(t, 2), x: n(t, 3) / 100, y: n(t, 4) / 100, startTick: n(t, 5), phase: n(t, 6), lane: lane === NET_NONE ? -1 : lane };
    }
    case K.EVENT_PHASE_CHANGED: {
      const kind = EVENT_KINDS[n(t, 1)];
      if (kind === undefined) return null;
      return { type: "event.phase_changed", kind, phase: n(t, 2), tick: n(t, 3), playerId: playerIdOfSlot(n(t, 4)) };
    }
    case K.EVENT_ENDED: {
      const kind = EVENT_KINDS[n(t, 1)];
      const outcome = EVENT_OUTCOMES[n(t, 2)];
      if (kind === undefined || outcome === undefined) return null;
      return { type: "event.ended", kind, outcome };
    }
    case K.EVENT_SKIPPED: {
      const kind = EVENT_KINDS[n(t, 1)];
      if (kind === undefined) return null;
      return { type: "event.skipped", kind, wave: n(t, 2) };
    }
    case K.OBJECTIVE_CHANGED: { // Story 14.5
      const kind = OBJECTIVE_KINDS[n(t, 1)];
      return kind === undefined ? null : { type: "objective.changed", kind, look: n(t, 2), state: n(t, 3), x: n(t, 4) / 100, y: n(t, 5) / 100 };
    }
    case K.OBJECTIVE_DROP:
      return { type: "objective.drop", phase: n(t, 1), x: n(t, 2) / 100, y: n(t, 3) / 100, playerId: playerIdOfSlot(n(t, 4)) };
    case K.LOOT_DROPPED: // Story 7.12
      return { type: "loot.dropped", x: n(t, 1) / 100, y: n(t, 2) / 100, untilTick: n(t, 3), variant: n(t, 4) };
    case K.LOOT_FOUND: {
      const playerId = playerIdOfSlot(n(t, 1));
      return playerId === null ? null : { type: "loot.found", playerId, wave: n(t, 2) };
    }
    case K.LOOT_EXPIRED:
      return { type: "loot.expired" };
    default:
      return null;
  }
}
