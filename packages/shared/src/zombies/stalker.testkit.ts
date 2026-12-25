/** Story 15.4 test helpers: an open street with one Stalker where asked, and players who look where told. */
import { loadBalance, type Balance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { setLoadout } from "../combat/loadout";
import type { WeaponId } from "../combat/weapons";
import type { SimEvent } from "../core/simEvents";
import type { Systems } from "../core/systems";
import { createWorld, setInput, step, type World } from "../core/world";
import type { DistrictMap } from "../map/districtMap";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { DEG_TO_RAD } from "../math/vec";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { spawnZombie } from "./zombiePool";
import { isFrozenState, type ZombieTypeId } from "./zombieTypes";

export const balance = loadBalance();
export const T = balance.zombies.types.stalker!;
export const S = T.stalk!;

export interface Rig {
  w: World;
  ev: SimEvent[];
  id: number;
  players: PlayerState[];
}

/** Players at `at` ([x, y, aim in degrees]: 0 = east, 90 = south) and a zombie of `type` at (x, y). */
export function stalkerAt(x: number, y: number, at: [number, number, number][], opts: { type?: ZombieTypeId; systems?: Partial<Systems>; map?: DistrictMap; balance?: Balance } = {}): Rig {
  const w = createWorld({ balance: opts.balance ?? balance, seed: 1, map: opts.map ?? PLACEHOLDER_MAP, systems: { waves: () => {}, ...opts.systems } });
  w.run.phase = "wave";
  const players = at.map(([px, py, deg], i) => {
    const p = playerAt(w, px, py, "pistol", `p${i}`);
    face(p, deg);
    return p;
  });
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, ev, id: spawnZombie(w, opts.type ?? "stalker", x, y, true), players };
}

export function playerAt(w: World, x: number, y: number, weapon: WeaponId = "pistol", id = "p0"): PlayerState {
  const p = addPlayer(w, id, x, y);
  p.x = p.prevX = x;
  p.y = p.prevY = y;
  p.hp = p.maxHp = 1e9;
  setLoadout(balance, p.loadout, [weapon, null]);
  return p;
}

/** The player looks `deg` degrees from east (they keep looking there: no input changes it). */
export function face(p: PlayerState, deg: number): void {
  p.facingX = Math.cos(deg * DEG_TO_RAD);
  p.facingY = Math.sin(deg * DEG_TO_RAD);
}

export const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};
export const place = (w: World, id: number, x: number, y: number): void => {
  w.zombies.x[id] = w.zombies.prevX[id] = x;
  w.zombies.y[id] = w.zombies.prevY[id] = y;
};
export const spot = (w: World, id: number): [number, number] => [w.zombies.x[id] as number, w.zombies.y[id] as number];
export const frozen = (w: World, id: number): boolean => isFrozenState(w.zombies.state[id] as number);

/** An input that walks (mx, my) and aims `deg`. */
export function input(w: World, p: PlayerState, seq: number, mx: number, my: number, deg: number, fire = false): void {
  setInput(w, p.id, { ...NEUTRAL_INPUT, seq, moveX: mx, moveY: my, aimX: Math.cos(deg * DEG_TO_RAD), aimY: Math.sin(deg * DEG_TO_RAD), fire, isMouse: true });
}
