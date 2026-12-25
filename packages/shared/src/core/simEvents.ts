import type { ObjectiveKind } from "../objectives/objectiveState";
import type { EventKind, EventOutcome } from "../events/eventState";

/**
 * Why money was earned (Story 3.2). Append only: the index goes on the wire (`net/netEvents.ts`).
 * Story 4.5 appends "refund" (then a building a decay stage destroyed: 50 % back; Story 12.4: decay never refunds, so today only selling and take-back, 5.20, pay it).
 */
export const MONEY_REASONS = ["kill", "assist", "revive", "wave", "refund", "boss", "event", "bounty", "returned"] as const; // Story 6.7: + "boss"; 6.10: + "event"; 14.1: + "bounty"; 15.3: + "returned" (append only: the wire sends the index)
export type MoneyReason = (typeof MONEY_REASONS)[number];

/**
 * Story 12.1 / 12.4: why the DECAY system destroyed a building (`building.destroyed.cause`; absent for
 * every other loss: zombies, the Behemoth, blasts). `collapse` = under new cover, `fire` = a fire lit at
 * the build start, `cleared` = within one player body of new cover (12.1 AC 6). The owner's toast reads
 * it. Append only: the wire sends the index + 1 (0 / absent = none).
 */
export const BUILDING_LOSS_CAUSES = ["collapse", "fire", "cleared"] as const;
export type BuildingLossCause = (typeof BUILDING_LOSS_CAUSES)[number];

/**
 * `player.damaged.sourceZombieId` below 0: not a zombie's bite. Story 4.8: -1 = a fire pulse (the
 * client's burn cue); Story 5.9: -2 = a blast (mines; 5.5/5.8/5.12 reuse it: no burn cue);
 * Story 5.6: -3 = acid (Spitter spit and puddles: its own hurt cue). All travel as is on the wire.
 */
export const DAMAGE_SOURCE_FIRE = -1;
export const DAMAGE_SOURCE_EXPLOSION = -2;
export const DAMAGE_SOURCE_ACID = -3;

/**
 * Story 5.4: what hurt a player (`player.damaged.tag`). Append only: the index goes on the wire.
 * The friendly-fire rule (`combat/damage.ts › damagePlayerBy`) reads it: a PLAYER's `bullet` and
 * `melee` never hurt players; their `fire` and `explosion` deal `combat.json › friendlyFire.pct`.
 * `zombie` = bites (and other zombie-caused damage), `acid` = Spitter spit and puddles (5.6).
 */
export const DAMAGE_TAGS = ["zombie", "bullet", "melee", "fire", "explosion", "acid", "boss"] as const; // Story 6.5: + "boss" (append only: the wire sends the index)
export type DamageTag = (typeof DAMAGE_TAGS)[number];

/** Story 15.5: a molotov fire as a phone needs it that wasn't there when it was lit: `molotov.ignited`, its age and what it has left. */
export interface LiveMolotov {
  readonly zoneId: number;
  readonly item: number;
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly clipM: number;
  readonly ageTicks: number;
  readonly leftTicks: number;
}

/**
 * Every event the simulation can emit (architecture › Event System).
 * Naming: domain.past_tense in snake case. Each story adds its own variants.
 */
export type SimEvent =
  | {
      type: "zombie.killed";
      zombieId: number;
      killerId: string | null;
      x: number;
      y: number;
      weapon: string;
      /** Story 3.6: set when a building (turret) killed it; `killerId` is then its owner. */
      buildingId?: number;
    }
  | {
      type: "zombie.hit";
      zombieId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      damage: number;
      weapon: string;
      /** Story 2.7: the player whose shot or swing it was (null: none). */
      sourceId: string | null;
      /** Story 3.6 review M2: the turret whose shot it was (server only, not on the wire: interest filtering). */
      buildingId?: number;
    }
  /** Story 5.3: `seq` (16-bit input seq) only for pellet guns: remote clients rebuild the fan from it. */
  | { type: "weapon.fired"; playerId: string; weapon: string; x: number; y: number; dirX: number; dirY: number; seq?: number }
  | { type: "weapon.reload_started"; playerId: string; weapon: string; reloadS: number }
  | { type: "weapon.reloaded"; playerId: string; weapon: string }
  | { type: "weapon.swap_started"; playerId: string }
  | { type: "weapon.swapped"; playerId: string; active: 0 | 1; weapon: string }
  /** Story 5.2: `hits` (zombies cut) only for a `quietHits` weapon (the Chainsaw), which sends no `zombie.hit` each. */
  | { type: "melee.swung"; playerId: string; weapon: string; x: number; y: number; dirX: number; dirY: number; arcDeg: number; rangeM: number; hits?: number; /** Story 9.10c review L1: client only (never on the wire): seconds since it happened, set by NetSimHost on drain. */ ageS?: number }
  /**
   * Story 5.4: `tag` = what hurt (`DAMAGE_TAGS`), `sourcePlayerId` = the player whose fire or blast
   * it was (friendly fire; null for zombies, car fire, acid). `sourceZombieId` keeps its 4.8/5.6/5.9
   * meaning (the biting zombie, or −1 fire / −2 blast / −3 acid).
   */
  | { type: "player.damaged"; playerId: string; amount: number; sourceZombieId: number; tag: DamageTag; sourcePlayerId: string | null }
  /** `inWave` (server bookkeeping, not on the wire): the phase was "wave" when it happened (review N1: a later system may flip it this tick). */
  | { type: "player.downed"; playerId: string; inWave?: boolean }
  | { type: "player.revived"; playerId: string; reviverId: string; inWave?: boolean }
  | { type: "player.out"; playerId: string }
  | { type: "player.returned"; playerId: string; x: number; y: number }
  | { type: "team.wiped"; wave: number }
  /** Story 6.11: the evacuation vote opened after clearing `wave`; it lasts `ticks` server ticks (F4). (Replaces 3.10's `run.held_out`.) */
  | { type: "run.vote_opened"; wave: number; ticks: number }
  /** Story 6.11: the vote's result (F3): the counts of the players in the run when it resolved. */
  | { type: "run.vote_resolved"; choice: "extract" | "stay"; extract: number; stay: number; silent: number }
  /** Story 6.11: the team extracted after clearing `wave` (`endless`: after Stay, 6.12: the DW2 dawn); Results follow the same tick. */
  | { type: "run.extracted"; wave: number; endless: boolean }
  /** Story 12.2: a survivor is in the helicopter (walked onto the pad, or boarded on their own: out, held, the timeout). */
  | { type: "player.boarded"; playerId: string }
  /** Story 15.8: the line between the two Chained moved over this standing player and knocks them along (dirX, dirY). */
  | { type: "chained.swept"; playerId: string; x: number; y: number; dirX: number; dirY: number; ageS?: number }
  /** Story 12.2: the walk timed out (`evac.walkTimeoutS`): everyone left on the ground was boarded at once (12.3 fades through black). */
  | { type: "run.extract_cut" }
  /** Story 12.2: everyone is aboard; the helicopter lifts off at server tick `tick` (= `extract.liftedAtTick`). */
  | { type: "run.lifted"; tick: number }
  /** Story 12.2: the fly-out is over: Results follow the same tick (`endRun`, ending "extracted"). */
  | { type: "run.extract_done"; wave: number }
  | { type: "wave.started"; number: number; size: number }
  | { type: "wave.ended"; number: number }
  | { type: "wave.rush_started"; count: number }
  /** Story 3.1: a build phase started; `wave` is the wave that comes after it. */
  | { type: "build.started"; wave: number }
  /** Story 3.2: the economy system paid `amount` into `playerId`'s wallet. */
  | { type: "money.earned"; playerId: string; amount: number; reason: MoneyReason; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 3.4: `ownerId` placed a building (min corner on lattice point gx, gy in 0.5 m units; rotation 0–3). */
  | { type: "building.placed"; buildingId: number; buildingType: string; ownerId: string; gx: number; gy: number; rot: number; /** Story 5.23: client only (never on the wire): seconds since it happened, set by NetSimHost on drain (a woken tab plays no feel). */ ageS?: number }
  /** Story 3.5: zombies broke a building (it is already removed; position for the debris FX). */
  | { type: "building.destroyed"; buildingId: number; buildingType: string; ownerId: string; gx: number; gy: number; rot: number; cause?: BuildingLossCause; /** Client only: seconds since it happened (a woken tab lays no old wreck). */ ageS?: number }
  /** Story 3.7: `playerId` repaired building `buildingId` to full HP for `cost`; (x, y) = its footprint's centre in metres. */
  | { type: "building.repaired"; buildingId: number; playerId: string; cost: number; x: number; y: number; /** Client only, as above. */ ageS?: number }
  /**
   * Story 3.6: turret `buildingId` fired a shot from its muzzle (x, y) along the unit (dirX, dirY).
   * On the wire only the id and heading travel; the client computes the muzzle from its building.
   */
  | { type: "turret.fired"; buildingId: number; x: number; y: number; dirX: number; dirY: number; /** Story 14.6: a Smart turret's first shot at a new target (absent otherwise, and always on a basic one). */ newTarget?: true }
  /**
   * Story 4.5: the build start moved the district to decay stage `stage` (from `from`); the map's
   * mutations, building refunds and push-outs are done and the flow fields rebuilt. The client
   * shows the stage's name as a banner (the map itself follows the room state).
   */
  | { type: "decay.stage_changed"; stage: number; from: number }
  /**
   * Story 5.9: `playerId` upgraded their building `buildingId` to `toType` for `cost` (the step
   * price); (x, y) = its footprint's centre. FX + HUD only (type, HP and wallet come from schema).
   */
  | { type: "building.upgraded"; buildingId: number; playerId: string; cost: number; toType: string; x: number; y: number; /** Client only, as above. */ ageS?: number }
  /**
   * Story 5.20: `ownerId` sold (or took back) building `buildingId` (its type and rotation, for the
   * lift-and-fade footprint) for `refund` (already removed and refunded); (x, y) = its footprint's centre in metres. FX only (removal and wallet come from schema).
   */
  | { type: "building.sold"; buildingId: number; buildingType: string; ownerId: string; rot: number; refund: number; x: number; y: number }
  /**
   * Story 5.22: `ownerId` moved building `buildingId` to lattice corner (gx, gy) at `rot` (already
   * applied: HP, tier and everything else kept). FX only online (the spot itself comes from schema).
   */
  | { type: "building.moved"; buildingId: number; buildingType: string; ownerId: string; gx: number; gy: number; rot: number }
  /** Story 5.9: mine `buildingId` went off at (x, y) (already removed; its hits/kills follow as events). */
  | { type: "mine.exploded"; buildingId: number; x: number; y: number }
  /** Story 5.14: a bear trap's jaws closed on a zombie (clang + snap FX; open/closed itself is schema state). */
  | { type: "bear_trap.snapped"; buildingId: number; x: number; y: number }
  /**
   * Story 5.6: Spitter `zombieId` released glob `spitId` from its mouth (x, y) toward (toX, toY), the
   * end of its flight (the target's position at release, or the range end). It flies straight at the
   * type's `spit.speedMps`; `acid.splashed` with the same id ends it.
   */
  | {
      type: "spitter.spat";
      zombieId: number;
      spitId: number;
      x: number;
      y: number;
      toX: number;
      toY: number;
      /** Review M1: client only (never on the wire): seconds since the server tick, set by NetSimHost on drain. */
      ageS?: number;
    }
  /**
   * Story 5.6: glob `puddleId` (= its `spitId`) ended at (x, y) — on a player (`hitPlayerId`), at a
   * car / bus / building face, or at its aim point — and left an acid puddle there (radius and
   * lifetime from balance).
   */
  | { type: "acid.splashed"; puddleId: number; x: number; y: number; hitPlayerId: string | null; /** Review M1: client only, as above. */ ageS?: number }
  /** Story 5.7: a Brute appeared (roar on every one; `first` = the run's first Brute: the "Brute!" banner). Sent to everyone. */
  | { type: "zombie.brute_spawned"; zombieId: number; x: number; y: number; first: boolean; /** Client only: seconds since it happened (a woken tab's backlog: no late banner). */ ageS?: number }
  /** Story 14.3: Screamer `zombieId` stopped at (x, y) and warns (its streamed WINDUP state); it screams `scream.windupS` later unless it dies. */
  | { type: "screamer.warned"; zombieId: number; x: number; y: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 14.3: it screams from now for `scream.screamS` (its streamed SCREAM state) at (x, y): `boosted` zombies round it were sped up (each one's streamed "sped up" bit). */
  | { type: "screamer.screamed"; zombieId: number; x: number; y: number; boosted: number; /** Client only: the generation its wire id carried (the slot may hold another by now). */ generation?: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.3: a Looter took `amount` dollars of the kill at (x, y) into its bag. */
  | { type: "looter.stole"; zombieId: number; x: number; y: number; amount: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.3: a Looter is gone from (x, y) with `amount` dollars. It didn't die: no `zombie.killed`. */
  | { type: "looter.escaped"; zombieId: number; x: number; y: number; amount: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.3: a Looter died at (x, y) with money: `amount` dollars go back, each player's own by the `money.earned` ("returned") that follow. */
  | { type: "looter.returned"; zombieId: number; x: number; y: number; amount: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.5: a Firefighter came near car fire `index` (`decay.fireSlots`): it goes out within `cold.dieS`, for good (then its bit in `decay.firesOut`). */
  | { type: "fire.doused"; index: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.5: a Firefighter came near a molotov fire: it has `cold.dieS` left. */
  | { type: "molotov.doused"; zoneId: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.5: every molotov fire that burns now, for one phone that joins or comes back (`hazards/molotov.ts › liveMolotovs`; the simulation never emits it). It replaces what the phone had. */
  | { type: "molotov.burning"; zones: readonly LiveMolotov[]; /** Client only: seconds since it was sent. */ ageS?: number }
  /** Story 15.6: Lineman `zombieId` at (x, y) switched machine `buildingId` off. That it is off is state (`Building.off`); this is the flash. */
  | { type: "machine.off"; buildingId: number; zombieId: number; x: number; y: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 15.6: machine `buildingId` works again; (x, y) = where the Lineman that held it is, or fell. */
  | { type: "machine.on"; buildingId: number; x: number; y: number; /** Client only: seconds since it happened. */ ageS?: number }
  /**
   * Story 14.4: a shield stopped a bullet: no damage, no `zombie.hit`. (x, y) = where it met the shield, (dirX, dirY) = the
   * bullet's direction; `sourceId` = the shooter (null for a turret's shot, with its `buildingId`, server only).
   */
  | { type: "zombie.shot_blocked"; zombieId: number; x: number; y: number; dirX: number; dirY: number; weapon: string; sourceId: string | null; buildingId?: number; /** Client only: the generation its wire id carried (the slot may hold another by now). */ generation?: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** Story 5.1: `playerId` upgraded the weapon in `slot` to `level` (2–maxLevel; build phase only). */
  | { type: "weapon.upgraded"; playerId: string; weapon: string; slot: 0 | 1; level: number }
  /** Story 6.9 (G6): `playerId` took the supply crate: `weapon` at `level` into `slot` (any phase; no money). */
  | { type: "weapon.crate_taken"; playerId: string; weapon: string; slot: 0 | 1; level: number }
  /**
   * Story 5.5: `playerId` lobbed round `grenadeId` (u8, wraps) from the muzzle (x, y); it bursts at
   * (tx, ty) — the aim point, or in front of the first car / bus / building on its track — on
   * server tick `landTick`. The client flies a cosmetic round from this (no per-tick state).
   */
  | { type: "grenade.launched"; playerId: string; grenadeId: number; x: number; y: number; tx: number; ty: number; landTick: number; /** landTick − the launch tick (the wire carries this, u8). */ flightTicks: number; /** Review L1: the 16-bit input seq of the shot (the shooter's client matches its instant copy by it). */ seq: number; /** Client only (never on the wire): seconds since the server tick, set by NetSimHost on drain. */ ageS?: number; /** Story 5.12: a thrown consumable (its index + 1); absent / 0 = a weapon's round. */ item?: number }
  /**
   * Story 5.5 (shared with 5.8, 5.9, 5.12): a blast of `radiusM` at (x, y) (`EXPLOSION_KINDS[kind]`),
   * set off by `sourcePlayerId` (null: no player, or one who left). Its hits, kills and player
   * damage follow as their own events; this is the visual. `grenadeId` = the round that burst (0: none).
   */
  | { type: "explosion.happened"; kind: number; x: number; y: number; radiusM: number; sourcePlayerId: string | null; grenadeId: number; /** Client only, as above. */ ageS?: number }
  /**
   * Story 5.8 (FR-A): Bloater `zombieId` touched a standing player and started its swell at (x, y):
   * it bursts exactly `explodes.swellS` later where it stands (the client's cue and fuse ring; the
   * swell is also the zombie's streamed SWELL state).
   */
  | { type: "bloater.swell_started"; zombieId: number; x: number; y: number; /** Client only: seconds since it happened. */ ageS?: number }
  /**
   * Story 5.8: a Bloater burst at (x, y) (its blast ran this tick; hits and kills are their own
   * events). The client draws the burst and the gas cloud (`gasRadiusM` for `gasS`) from it: no
   * cloud state goes on the wire. `chain` = it was killed by another blast (queued a tick).
   */
  | { type: "bloater.burst"; x: number; y: number; chain: boolean; /** Client only: seconds since it happened. */ ageS?: number }
  /**
   * Story 5.4: `playerId` started / stopped flaming (the first and last tick of a burst; never one
   * per tick). Remote clients draw the cone from the flamer's synced heading while it is on.
   */
  | { type: "weapon.flame_started"; playerId: string; weapon: string }
  | { type: "weapon.flame_stopped"; playerId: string }
  /**
   * Story 5.12: `playerId` used one consumable `item` (its `consumables.json` index): HUD and sound
   * only (the count comes from schema; a throw also sends `grenade.launched`).
   */
  | { type: "consumable.used"; playerId: string; item: number; /** Story 9.10c review L1: client only, as above. */ ageS?: number }
  /**
   * Story 5.12: a molotov (consumable `item`) lit fire zone `zoneId` (u16) at (x, y), thrown by
   * `playerId` (null: nobody / left). Shape and lifetime come from balance; the client draws the
   * zone from this (no zone state on the wire) and applies the same cap rule. Story 9.18: the throw's
   * unit direction (u8-heading quantised: B2) and the clip along it (m, whole cm); the sim always sets
   * them, a decoded payload from before 9.18 has none (the client then guesses, AC 7).
   */
  | {
      type: "molotov.ignited";
      zoneId: number;
      item: number;
      x: number;
      y: number;
      playerId: string | null;
      dirX?: number;
      dirY?: number;
      clipM?: number;
      /** Client only: seconds since it happened. */ ageS?: number;
    }
  // Story 6.5: the Behemoth (all global on the wire except boss.hit, local to its position).
  | { type: "boss.warning"; x: number; y: number; /** The tick it walks in (the warning's end). */ hitTick: number; /** Client only: seconds since it happened. */ ageS?: number }
  | { type: "boss.arrived"; x: number; y: number; maxHp: number; look: number; /** Client only. */ ageS?: number }
  | {
      type: "boss.telegraph";
      attackId: number;
      kind: number;
      startTick: number;
      hitTick: number;
      cx: number;
      cy: number;
      radiusM: number;
      /** Story 6.6, charge: where its centre stops (the lane's end, F1) and whether it crashes there (F2). Slam/throw: = cx, cy, false. */
      endX: number;
      endY: number;
      crash: boolean;
      /** Story 6.6, throw (D7, visual only): the chunk's source kind (`BOSS_THROW_SRC`) and spot. */
      src: number;
      srcX: number;
      srcY: number;
      /** Client only. */ ageS?: number;
    }
  | { type: "boss.slammed"; attackId: number; x: number; y: number; /** Client only. */ ageS?: number }
  | { type: "boss.target_changed"; playerId: string | null; /** Client only: seconds since it happened (review L5: no stale buzz). */ ageS?: number }
  | { type: "boss.hit"; amount: number; weapon: string; sourceId: string | null }
  // Story 6.6: a charge ended on hard cover (the 2 s stun starts) / a thrown chunk landed (crater).
  | { type: "boss.crashed"; attackId: number; x: number; y: number; /** Client only. */ ageS?: number }
  | { type: "boss.thrown_impact"; attackId: number; x: number; y: number; /** Client only. */ ageS?: number }
  // Story 6.7: the roar (global), a Crawler off its back (local), its death (global).
  | { type: "boss.enraged"; x: number; y: number; /** Client only. */ ageS?: number }
  | { type: "boss.crawler_dropped"; x: number; y: number }
  | { type: "boss.killed"; killerId: string | null; weapon: string; x: number; y: number; number: number; /** Client only. */ ageS?: number }
  // Story 6.8: the special events (global on the wire: team cues). `kind` = an `EVENT_KINDS` id.
  /** It started (banner + sound + marker on every phone, F1); `phase` its first phase, `lane` the stampede's lane (−1: none). */
  | { type: "event.triggered"; kind: EventKind; wave: number; x: number; y: number; startTick: number; phase: number; lane: number; /** Client only: seconds since it happened (a woken tab: no late banner). */ ageS?: number }
  /** Its phase changed on `tick` (armed → alarm with the shooter, or null for the timer; warning → running). */
  | { type: "event.phase_changed"; kind: EventKind; phase: number; tick: number; playerId: string | null; /** Client only. */ ageS?: number }
  | { type: "event.ended"; kind: EventKind; outcome: EventOutcome }
  /** A scheduled event could not start (F9 safety net) or its wave passed without it. */
  | { type: "event.skipped"; kind: EventKind; wave: number }
  // Story 7.12: the surprise loot bag (global on the wire: everyone sees the same bag, B4).
  /** The bag appeared at (x, y) (already moved out of solids); it is gone at server tick `untilTick`. `variant` = its look (LB4–LB8). */
  | { type: "loot.dropped"; x: number; y: number; untilTick: number; variant: number; /** Client only: seconds since it happened. */ ageS?: number }
  /** `playerId` took the bag (the bag dropped in `wave`); the server picks the item (T5). */
  | { type: "loot.found"; playerId: string; wave: number; /** Client only: seconds since it happened (a woken tab: no late toast). */ ageS?: number }
  /** Nobody took it: its 20 s ran out (or the run ended). */
  | { type: "loot.expired" }
  // Story 14.5: the side objective (global on the wire).
  /** Its state changed (`OBJECTIVE_STATE`; 0: gone). `look` = the index into its kind's looks. */
  | { type: "objective.changed"; kind: ObjectiveKind; look: number; state: number; x: number; y: number }
  /** The Radio's supply drop: `DROP_PHASE` (0: gone, taken by `playerId` when not null). */
  | { type: "objective.drop"; phase: number; x: number; y: number; playerId: string | null }
  | { type: "test.ping"; n: number }; // used by core tests only; remove once real events cover them

export type SimEventType = SimEvent["type"];
