import {
  FROZEN_RUSH_BIT,
  SCREAM_RUSH_BIT,
  ZOMBIE_STATE,
  boostedOfTypeState,
  burningOfTypeState,
  headingToRad,
  isFrozenState,
  isGrabberBusyState,
  isScreamClockTypeState,
  noteCold,
  noteDrain,
  setScreamElapsedTicks,
  stateOfTypeState,
  typeOfTypeState,
  zombieGenerationOfNetId,
  zombieSlotOfNetId,
  type World,
} from "@topdown/shared";
import type { HordeSample } from "./hordeBuffer";

/**
 * Writes the sampled horde into the mirror World's zombie pool (Story 2.5), so `ZombieView` and
 * `GameScene`'s rush markers read it unchanged: per slot `x = prevX`, `y = prevY` (already
 * interpolated: any alpha draws the same point), type, state, generation and heading (Story 5.4:
 * and the horde record's burning bit as `igniteTicks` 1/0, read only by `ZombieView`); `aliveIds`,
 * `alivePos` and `aliveCount` rebuilt; slots not shown get `alivePos = −1` and `state = FREE`.
 * Only typed arrays are written: nothing is allocated.
 */
export function mirrorZombies(sample: HordeSample, world: World): void {
  const pool = world.zombies;
  for (let i = 0; i < pool.aliveCount; i++) {
    const id = pool.aliveIds[i] as number;
    pool.alivePos[id] = -1;
    pool.state[id] = ZOMBIE_STATE.FREE;
  }
  pool.aliveCount = 0;
  pool.coldCount = 0;
  pool.drainCount = 0;
  world.waves.rushing = false; // Story 14.3: the mirror uses it only for `isRushing` of a screaming Screamer (Story 15.4: and a frozen Stalker) or (15.7) a busy Grabber, set below
  for (let k = 0; k < sample.count; k++) {
    const netId = sample.netId[k] as number;
    const slot = zombieSlotOfNetId(netId);
    if (slot >= pool.capacity || (pool.alivePos[slot] as number) >= 0) continue; // a slot is drawn once
    const x = sample.x[k] as number;
    const y = sample.y[k] as number;
    const ts = sample.typeState[k] as number;
    pool.x[slot] = x;
    pool.prevX[slot] = x;
    pool.y[slot] = y;
    pool.prevY[slot] = y;
    pool.type[slot] = typeOfTypeState(ts);
    pool.state[slot] = stateOfTypeState(ts);
    pool.igniteTicks[slot] = burningOfTypeState(ts) ? 1 : 0; // Story 5.4: client-only burning flag (never feeds a sim)
    pool.boostTicks[slot] = boostedOfTypeState(ts) ? 1 : 0; // Story 14.3: client-only "sped up" flag, the same way
    pool.generation[slot] = zombieGenerationOfNetId(netId);
    pool.alivePos[slot] = pool.aliveCount;
    pool.aliveIds[pool.aliveCount++] = slot;
    if (isFrozenState(pool.state[slot] as number)) {
      pool.waveZombie[slot] = (ts & FROZEN_RUSH_BIT) !== 0 ? 1 : 0; // Story 15.4: one of the last ones
      if (pool.waveZombie[slot] === 1) world.waves.rushing = true;
    }
    noteCold(world, slot); // Story 15.5: where the drawn flames end
    noteDrain(world, slot); // Story 15.6: which Lineman feeds
    if (isScreamClockTypeState(ts)) {
      const clock = sample.heading[k] as number;
      const screams = pool.state[slot] === ZOMBIE_STATE.SCREAM;
      const rushes = screams && (clock & SCREAM_RUSH_BIT) !== 0;
      pool.waveZombie[slot] = rushes ? 1 : 0;
      if (rushes) world.waves.rushing = true;
      setScreamElapsedTicks(world, slot, screams ? clock & ~SCREAM_RUSH_BIT : clock); // Story 14.3: read with `screamElapsedTicks`; the heading stays the last one
      continue;
    }
    if (isGrabberBusyState(pool.state[slot] as number)) {
      // Story 15.7: it hurries nowhere: the bit says that it is one of the wave's last (read with `isRushing`, as a scream's)
      pool.boostTicks[slot] = 0;
      pool.waveZombie[slot] = boostedOfTypeState(ts) ? 1 : 0;
      if (boostedOfTypeState(ts)) world.waves.rushing = true;
    }
    pool.heading[slot] = sample.heading[k] as number;
    pool.facing[slot] = headingToRad(pool.heading[slot] as number); // Story 14.4: a shield streams its facing as the heading
  }
}
