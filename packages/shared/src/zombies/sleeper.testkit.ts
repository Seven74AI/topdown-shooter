/** Story 15.2 test helpers: a World whose streets hold Sleepers at exactly the places asked for. */
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { createWorld, setInput, step, type World } from "../core/world";
import { addBuildingAt, type Building } from "../buildings/buildings";
import { setLoadout } from "../combat/loadout";
import type { WeaponId } from "../combat/weapons";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { layDown } from "./sleeper";

export const balance = loadBalance();

/** Bodies at these places ([x, y, rot]), all of them Sleepers unless `bodies`. `still`: zombies don't move or wake. */
export function lyingAt(places: [number, number, number][], opts: { still?: boolean; bodies?: boolean } = {}): { w: World; ev: SimEvent[]; ids: number[]; laid: number } {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {}, ...(opts.still ? { zombies: () => {} } : {}) } });
  const b = w.bodies;
  b.placed = true;
  b.count = places.length;
  places.forEach(([x, y, rot], i) => {
    b.x[i] = x;
    b.y[i] = y;
    b.rot[i] = rot;
  });
  b.mask = (1 << places.length) - 1;
  const laid = opts.bodies ? 0 : layDown(w, 1, places.length);
  const alive = Array.from(w.zombies.aliveIds.subarray(0, w.zombies.aliveCount));
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, ev, laid, ids: places.map(([x, y]) => alive.find((id) => w.zombies.x[id] === Math.fround(x) && w.zombies.y[id] === Math.fround(y)) ?? -1) };
}

export function playerAt(w: World, x: number, y: number, weapon: WeaponId = "pistol", id = "p0"): PlayerState {
  const p = addPlayer(w, id, x, y);
  p.x = p.prevX = x;
  p.y = p.prevY = y;
  p.hp = 1e9;
  setLoadout(balance, p.loadout, [weapon, null]);
  return p;
}

export const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};

export const buildAt = (w: World, type: string, x: number, y: number): Building =>
  addBuildingAt(w, { id: w.buildings.nextId, type, ownerId: "p0", gx: Math.round(x / BUILD_GRID_M), gy: Math.round(y / BUILD_GRID_M), rot: 0, hp: balance.buildings.types[type]?.hp ?? 1 }) as Building;

/** One trigger pull to the right (one tick). */
export function shootRight(w: World, p: PlayerState, seq: number, viewTick?: number): void {
  const s = p.loadout.slots[0];
  if (s) {
    s.cooldownS = 0;
    s.ammo = 5;
    s.reloadTicks = 0;
  }
  setInput(w, p.id, { ...NEUTRAL_INPUT, seq, aimX: 1, aimY: 0, fire: true, isMouse: true, ...(viewTick === undefined ? {} : { viewTick }) });
  step(w, TICK_DT_S);
  setInput(w, p.id, { ...NEUTRAL_INPUT, seq: seq + 1 });
}
