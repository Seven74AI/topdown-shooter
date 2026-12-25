import type { Balance } from "../config/balance";

/** Zombie type index ↔ balance id. Order is fixed; append only (the index goes on the wire in Story 2.5). */
export const ZOMBIE_TYPES = ["walker", "crawler", "runner", "spitter", "brute", "bloater", "screamer", "riot", "sleeper", "looter", "stalker", "firefighter", "lineman"] as const; // Story 5.6: spitter = 3; Story 5.7: brute = 4; Story 5.8: bloater = 5; Stories 14.3 / 14.4: screamer = 6, riot = 7; Story 15.2: sleeper = 8; Story 15.3: looter = 9; Story 15.4: stalker = 10; Story 15.5: firefighter = 11; Story 15.6: lineman = 12. The wire holds 32 (`net/hordeFormat.ts`, Story 15.1)
export type ZombieTypeId = (typeof ZOMBIE_TYPES)[number];

/** Per-zombie behaviour state stored as a u8 in the pool. More states arrive later (flank, windup, rush…). */
export const ZOMBIE_STATE = {
  FREE: 0,
  CHASE: 1,
  /** One of the last zombies of a wave: marked on screen, heads straight for the nearest player (FR30). */
  RUSH: 2,
  /** Story 5.6: a Spitter rearing back before a spit (the telegraph; streamed in the horde record). Story 5.7: also a Brute's raised arms before a swing. Story 14.3: also a Screamer's warning before its scream. */
  WINDUP: 3,
  /** Story 5.6: a rushing Spitter (FR30, still marked) in its windup. */
  RUSH_WINDUP: 4,
  /**
   * Story 5.8: a Bloater swelling before it bursts (FR-A: stands still, never bites, always ends in
   * a blast; streamed in the horde record, so a client that missed the event still draws it). A
   * rushing Bloater that swells shows SWELL too (it no longer moves: its rush marker is moot).
   * Values stay ≤ 31 (the horde record's 5 state bits, Story 15.1; `MAX_WIRE_ZOMBIE_STATE`).
   */
  SWELL: 5,
  /**
   * Story 6.8 (DD6): a stampede Runner — runs straight along its lane, no target, no flanking, not a
   * wave zombie; hits each standing player it touches once (F7). Becomes CHASE (or RUSH) when it
   * converts (F8). Streamed in the horde record.
   */
  STAMPEDE: 6,
  /** Story 14.3: a Screamer's scream and the moment after it. */
  SCREAM: 7,
  /** Story 15.2: a Sleeper lying still, exactly like one of the bodies (`zombies/sleeper.ts`): nothing may show that it is there. */
  LYING: 8,
  /** Story 15.2: a Sleeper getting up (it stands and hits nothing). */
  RISING: 9,
  /** Story 15.3: a Looter running away with its bag (`zombies/looter.ts`): nothing calls, hurries or marks it any more. */
  FLEEING: 10,
  /** Story 15.3: a Looter putting money in its bag (a picture only: it goes on as in CHASE). */
  STEALING: 11,
  /** Story 15.4: a Stalker somebody watches (`zombies/stalker.ts`): it stands like a statue, nothing pushes it, it hits nothing. */
  FROZEN: 12,
  /** Story 15.4: the same with its hands up: a player was close when it froze. */
  FROZEN_NEAR: 13,
} as const;

/** Story 15.2: a Sleeper that still lies. Everything that looks at zombies passes it over; only the weapons' capsule test finds it. */
export function isLyingState(state: number): boolean {
  return state === ZOMBIE_STATE.LYING;
}

/** Story 15.4: a Stalker that stands frozen. */
export function isFrozenState(state: number): boolean {
  return state === ZOMBIE_STATE.FROZEN || state === ZOMBIE_STATE.FROZEN_NEAR;
}

/** Story 15.3: a Looter running away. Alarms, screams and the wave's last rush leave it alone. */
export function isFleeingState(state: number): boolean {
  return state === ZOMBIE_STATE.FLEEING;
}

/** Story 14.3: a Screamer screaming (it stands; the horde round it is already sped up). */
export function isScreamState(state: number): boolean {
  return state === ZOMBIE_STATE.SCREAM;
}

/** Story 5.8: a Bloater's swell (the telegraph: growing, glowing, the fuse ring). */
export function isSwellState(state: number): boolean {
  return state === ZOMBIE_STATE.SWELL;
}

/** Story 5.6: rushing (FR30), whether or not in a windup. Every "is it rushing" check uses this. */
export function isRushState(state: number): boolean {
  return state === ZOMBIE_STATE.RUSH || state === ZOMBIE_STATE.RUSH_WINDUP;
}

/** Story 5.6: a Spitter's windup (rushing or not): the glowing mouth on screen. */
export function isWindupState(state: number): boolean {
  return state === ZOMBIE_STATE.WINDUP || state === ZOMBIE_STATE.RUSH_WINDUP;
}

export function zombieTypeIndex(type: ZombieTypeId): number {
  return ZOMBIE_TYPES.indexOf(type);
}

const maxRadiusCache = new WeakMap<Balance, number>();

/** Largest zombie radius in balance (for query margins). Cached per Balance object. */
export function maxZombieRadius(balance: Balance): number {
  let r = maxRadiusCache.get(balance);
  if (r === undefined) {
    r = 0;
    for (const t of Object.values(balance.zombies.types)) r = Math.max(r, t.radiusM);
    maxRadiusCache.set(balance, r);
  }
  return r;
}
