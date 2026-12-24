/** Story 15.3 test helpers: an open street with one Looter where asked, and what the kills round it would have paid. */
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { applyZombieDamage } from "../combat/damage";
import type { SimEvent } from "../core/simEvents";
import type { Systems } from "../core/systems";
import { createWorld, step, type World } from "../core/world";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import type { DistrictMap } from "../map/districtMap";
import { addPlayer, type PlayerState } from "../player/player";
import { bagTotal } from "./looter";
import { spawnZombie } from "./zombiePool";
import type { ZombieTypeId } from "./zombieTypes";

export const balance = loadBalance();
export const S = balance.zombies.types.looter!.steal!;

export interface Rig {
  w: World;
  ev: SimEvent[];
  /** The Looter. */
  id: number;
  players: PlayerState[];
}

/** Players at `at` (p0, p1, …) and a Looter at (x, y). `systems` on top of a World without waves. */
export function looterAt(x: number, y: number, at: [number, number][], systems: Partial<Systems> = {}, map: DistrictMap = PLACEHOLDER_MAP): Rig {
  const w = createWorld({ balance, seed: 1, map, systems: { waves: () => {}, ...systems } });
  w.run.phase = "wave";
  const players = at.map(([px, py], i) => {
    const p = addPlayer(w, `p${i}`, px, py);
    p.hp = 1e9;
    p.wallet = 0;
    return p;
  });
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  const id = spawnZombie(w, "looter", x, y, true);
  return { w, ev, id, players };
}

export const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};

/** A zombie of `type` at (x, y), hurt by `helpers` and killed by `killer` before the next step. */
export function killAt(w: World, type: ZombieTypeId, x: number, y: number, killer: string | null, helpers: string[] = [], buildingId = 0): number {
  const z = spawnZombie(w, type, x, y);
  w.zombies.hp[z] = 1000;
  for (const h of helpers) applyZombieDamage(w, z, 1, 0, 0, 0, h, "pistol");
  applyZombieDamage(w, z, 1e6, 0, 0, 0, killer, "pistol", buildingId);
  return z;
}

export const of = <T extends SimEvent["type"]>(ev: readonly SimEvent[], type: T): Extract<SimEvent, { type: T }>[] => ev.filter((e) => e.type === type) as Extract<SimEvent, { type: T }>[];

/** Everyone's wallet, held ones too, and what every living Looter carries. */
export function allMoney(w: World): number {
  let sum = 0;
  for (const p of w.players.values()) sum += p.wallet;
  for (const h of w.heldPlayers.values()) sum += h.player.wallet;
  for (let i = 0; i < w.zombies.aliveCount; i++) sum += bagTotal(w, w.zombies.aliveIds[i] as number);
  return sum;
}
