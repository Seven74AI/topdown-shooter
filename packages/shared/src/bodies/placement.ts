import type { Balance } from "../config/balance";
import { FLOW_CELL_M } from "../config/constants";
import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import { fireRecordOf } from "../decay/decayState";
import { teamSpawnPoint } from "../player/spawn";
import { mapCollisionCells } from "../map/collisionCells";
import type { DistrictMap, MapBox } from "../map/districtMap";
import { BODY_LOOKS, type BodyState } from "./bodies";

/**
 * Story 15.2: where the still bodies lie. A spot is open ground that no decay stage ever covers, whatever variants the run
 * draws: `clearM` from every wall, car, rubble pile and police line the map can hold and from the edge of every fire, and
 * `spawnClearM` from where zombies come out and `startClearM` from where each player starts. It is on the biggest connected piece of the wide nav grid (boxes grown by
 * `zombies.json › pathing.wideInflateM`), so a Sleeper that gets up there can walk to the team. The variants are left out
 * on purpose: the places then follow from the map and the seed alone, and a phone needs nothing sent.
 */

/** A map's spots don't depend on the seed: worked out once per map (and per balance, for tests that change it). */
const spotsOf = new WeakMap<DistrictMap, { balance: Balance; spots: Float64Array }>();

/** Every wall, car and pile the map can hold at any stage. */
function everySolid(map: DistrictMap): MapBox[] {
  return [...map.solids, ...map.cover, ...map.decay.filter((m) => m.action === "add" || m.action === "block")];
}

const distance2 = (b: Readonly<MapBox>, x: number, y: number): number => Math.max(b.minX - x, 0, x - b.maxX) ** 2 + Math.max(b.minY - y, 0, y - b.maxY) ** 2;

/** 1 per cell of the biggest connected piece of the free cells. */
function mainPiece(wall: Uint8Array, cols: number): Uint8Array {
  const piece = new Int32Array(wall.length);
  const queue = new Int32Array(wall.length);
  let best = 0;
  let bestSize = 0;
  let id = 0;
  for (let start = 0; start < wall.length; start++) {
    if (wall[start] === 1 || piece[start] !== 0) continue;
    piece[start] = ++id;
    queue[0] = start;
    let n = 1;
    for (let k = 0; k < n; k++) {
      const c = queue[k] as number;
      const cx = c % cols;
      for (const d of [cx > 0 ? -1 : 0, cx < cols - 1 ? 1 : 0, -cols, cols]) {
        const to = c + d;
        if (d === 0 || to < 0 || to >= wall.length || wall[to] === 1 || piece[to] !== 0) continue;
        piece[to] = id;
        queue[n++] = to;
      }
    }
    if (n > bestSize) [best, bestSize] = [id, n];
  }
  return Uint8Array.from(piece, (p) => (p === best && best > 0 ? 1 : 0));
}

/** Every spot of the map, as x, y pairs in map order (the middles of the nav cells). */
export function bodySpots(map: DistrictMap, balance: Balance): Float64Array {
  const cfg = balance.waves.bodies;
  const known = spotsOf.get(map);
  if (known?.balance === balance) return known.spots;
  const solids = everySolid(map);
  const fires = map.decay.filter((m) => m.action === "ignite").map((m, i) => fireRecordOf(m, i, balance.decay.fire.radiusM));
  const starts = [0, 1, 2, 3].map((slot) => teamSpawnPoint({ map, balance }, slot, { x: 0, y: 0 }));
  const cols = Math.max(1, Math.ceil(map.widthM / FLOW_CELL_M));
  const main = mainPiece(mapCollisionCells({ widthM: map.widthM, heightM: map.heightM, solids }, FLOW_CELL_M, balance.zombies.pathing.wideInflateM), cols);
  const out: number[] = [];
  for (let c = 0; c < main.length; c++) {
    if (main[c] !== 1) continue;
    const x = ((c % cols) + 0.5) * FLOW_CELL_M;
    const y = (Math.floor(c / cols) + 0.5) * FLOW_CELL_M;
    if (x < cfg.clearM || y < cfg.clearM || x > map.widthM - cfg.clearM || y > map.heightM - cfg.clearM) continue;
    if (solids.some((b) => distance2(b, x, y) < cfg.clearM ** 2)) continue;
    if (fires.some((f) => (f.x - x) ** 2 + (f.y - y) ** 2 < (f.radiusM + cfg.clearM) ** 2)) continue;
    if (map.spawnPoints.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < cfg.spawnClearM ** 2)) continue;
    if (starts.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < cfg.startClearM ** 2)) continue;
    out.push(x, y);
  }
  const spots = Float64Array.from(out);
  spotsOf.set(map, { balance, spots });
  return spots;
}

/**
 * The run's places into `out`: `bodies.count` spots at least `apartM` from each other, drawn from the run's own `bodies`
 * stream (no other stream moves), each with a direction and a look. Returns how many the map had room for.
 */
export function placeBodies(map: DistrictMap, balance: Balance, seed: number, out: Pick<BodyState, "x" | "y" | "rot" | "look">): number {
  const { count, apartM } = balance.waves.bodies;
  const spots = bodySpots(map, balance);
  const order = Uint32Array.from({ length: spots.length / 2 }, (_, i) => i);
  const rng = createRng(streamSeed(seed, "bodies"));
  let n = 0;
  for (let left = order.length; left > 0 && n < count; left--) {
    const k = rng.int(0, left - 1);
    const i = order[k] as number;
    order[k] = order[left - 1] as number;
    const x = spots[i * 2] as number;
    const y = spots[i * 2 + 1] as number;
    let free = true;
    for (let j = 0; j < n && free; j++) free = ((out.x[j] as number) - x) ** 2 + ((out.y[j] as number) - y) ** 2 >= apartM * apartM;
    if (!free) continue;
    out.x[n] = x;
    out.y[n] = y;
    out.rot[n] = rng.range(-Math.PI, Math.PI);
    out.look[n] = rng.int(0, BODY_LOOKS - 1);
    n++;
  }
  return n;
}
