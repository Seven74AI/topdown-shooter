import { addBuildingAt, buildingStats, footprint, footprintBlocked, type Box, type BuildingRotation } from "../buildings/buildings";
import { circleOverlapsBox, segmentHitsBuildings } from "../buildings/collision";
import type { Balance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { createRng } from "../core/rng";
import { ticksFor } from "../core/time";
import { createWorld, step, type World } from "../core/world";
import { applyDecayStage } from "../decay/applyDecayStage";
import { pickCity } from "../map/gen/pickCity";
import type { MapBox } from "../map/districtMap";
import { spotBlocked } from "../player/freeSpot";
import { addPlayer } from "../player/player";
import { jitteredSpawn } from "../waves/waveDirector";
import { SPAWN_STATE, spawnPointStates } from "../waves/spawnPick";
import { linkPair, pairLinked } from "./chained";
import { spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, type ZombieTypeId } from "./zombieTypes";

/**
 * Story 15.8: does the pair ever get stuck? One pair (or, as the control, the same two untied) on a random city with a random
 * fort; the players stand still and can't be hurt. `plain`: a fort only; `trap`: one of the two starts in a bear trap's jaws; `shut`:
 * barricades all round one of them once it is on its way.
 */
export type StuckCase = "plain" | "trap" | "shut";
export interface StuckRow {
  seed: number;
  kind: StuckCase;
  tied: boolean;
  /** Seconds until one of them was at a player, and, in the last rush after that, until both had hit something or somebody there; −1: never. */
  reachS: number;
  bothS: number;
  /** The most they were ever apart. */
  farM: number;
  /** The first tick one stood in a wall, or null. */
  bad: string | null;
  at: string;
}

/** At a player: this near with nothing in between (the line passes 2 m beside them). */
const NEAR_M = 2.6;
const TOUCH_M = 1.6;
const LIMIT_S = 120;
const RUSH_LIMIT_S = 90;
const box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

export function stuckRun(balance: Balance, seed: number, kind: StuckCase, tied = true, log?: (m: string) => void, second: ZombieTypeId = seed % 2 === 0 ? "chained_dog" : "chained"): StuckRow {
  const rng = createRng(seed * 31 + 7);
  const map = pickCity(seed, balance).map;
  const world = createWorld({ balance, seed, map, systems: { waves: () => {} } });
  world.debug.godMode = true;
  world.run.phase = "wave";
  applyDecayStage(world, 1 + (seed % 5), world.decay.variants);
  const players = rng.int(1, 4);
  for (let k = 0; k < players; k++) {
    let x: number;
    let y: number;
    do {
      x = rng.range(1, map.widthM - 1);
      y = rng.range(1, map.heightM - 1);
    } while (spotBlocked(world, x, y, balance.player.radiusM, null));
    addPlayer(world, `p${k}`, x, y);
  }
  let nextId = 1;
  const place = (gx: number, gy: number, rot: BuildingRotation): boolean => {
    const s = buildingStats(balance, "wood_barricade")!;
    if (footprintBlocked(world, footprint(s, gx, gy, rot, box))) return false;
    addBuildingAt(world, { id: nextId++, type: "wood_barricade", ownerId: "p0", gx, gy, rot, hp: s.hp });
    return true;
  };
  // A fort: round the players and against the walls.
  const want = rng.int(0, 24);
  const list = [...world.players.values()];
  for (let tries = 0; tries < 600 && world.buildings.list.length < want; tries++) {
    const p = list[rng.int(0, list.length - 1)]!;
    const s = world.obstacles.solids[rng.int(0, world.obstacles.solids.length - 1)] as MapBox;
    const [cx, cy, r] = rng.int(0, 2) === 0 ? [(s.minX + s.maxX) / 2, (s.minY + s.maxY) / 2, (s.maxX - s.minX + s.maxY - s.minY) / 2] : [p.x, p.y, 3];
    place(Math.round((cx + rng.range(-r, r)) / BUILD_GRID_M), Math.round((cy + rng.range(-r, r)) / BUILD_GRID_M), rng.int(0, 3) as BuildingRotation);
  }
  const states = spawnPointStates(world, new Uint8Array(map.spawnPoints.length));
  const open = map.spawnPoints.filter((_, i) => states[i] !== SPAWN_STATE.CLOSED && states[i] !== SPAWN_STATE.BLOCKED);
  const sp = open[rng.int(0, open.length - 1)]!;
  const { radiusM, tie } = balance.zombies.types.chained!;
  const at = { x: 0, y: 0 };
  const j = rng.range(-1, 1);
  jitteredSpawn(world, sp, j, radiusM, at);
  const a = spawnZombie(world, "chained", at.x, at.y, true);
  jitteredSpawn(world, sp, j > 0 ? j - tie!.apartM : j + tie!.apartM, radiusM, at);
  const b = spawnZombie(world, second, at.x, at.y, true); // every second pair: an owner and a dog
  if (tied) linkPair(world, a, b);
  const z = world.zombies;
  z.hp[a] = z.hp[b] = 1e6; // a street fire on their way may not end the pair (city 1037)
  if (kind === "trap") z.holdTicks[a] = ticksFor(3);

  const row: StuckRow = { seed, kind, tied, reachS: -1, bothS: -1, farM: 0, bad: null, at: "" };
  const near = (id: number, m: number): boolean => list.some((p) => Math.hypot(p.x - z.x[id]!, p.y - z.y[id]!) <= m && !segmentHitsBuildings(world, z.x[id]!, z.y[id]!, p.x, p.y, 0));
  const inWall = (id: number): boolean => {
    for (const s of world.obstacles.solids) if (circleOverlapsBox(z.x[id]!, z.y[id]!, radiusM - 1e-4, s.minX, s.minY, s.maxX, s.maxY)) return true;
    for (const s of world.buildings.list) if (s.solid && circleOverlapsBox(z.x[id]!, z.y[id]!, radiusM - 1e-4, s.minX, s.minY, s.maxX, s.maxY)) return true;
    return false;
  };
  const hit = { a: false, b: false };
  let rushTick = -1;
  const end = ticksFor(LIMIT_S);
  for (let t = 0; t < end + ticksFor(RUSH_LIMIT_S); t++) {
    if (kind === "shut" && t === ticksFor(4)) {
      // All round it, wherever a barricade may go.
      const gx = Math.round(z.x[a]! / BUILD_GRID_M);
      const gy = Math.round(z.y[a]! / BUILD_GRID_M);
      for (let dx = -3; dx <= 2; dx++) for (let dy = -3; dy <= 2; dy++) if (Math.max(Math.abs(dx + 0.5), Math.abs(dy + 0.5)) === 2.5) for (const rot of [0, 1] as const) place(gx + dx, gy + dy, rot);
    }
    step(world, TICK_DT_S);
    if (log && t % 20 === 0) log(`${t / 20}s ${spot(world, a, b)} walls ${world.buildings.list.length}`);
    if (tied && !pairLinked(world)) throw new Error("the pair lost its link");
    row.farM = Math.max(row.farM, Math.hypot(z.x[a]! - z.x[b]!, z.y[a]! - z.y[b]!));
    if (row.bad === null && (inWall(a) || inWall(b))) row.bad = `tick ${t}: in a wall`;
    if (rushTick < 0) {
      if (near(a, NEAR_M) || near(b, NEAR_M)) {
        row.reachS = t / 20;
        rushTick = t;
        z.state[a] = z.state[b] = ZOMBIE_STATE.RUSH;
      } else if (t >= end) break;
    } else {
      hit.a ||= near(a, TOUCH_M);
      hit.b ||= near(b, TOUCH_M);
      if (hit.a && hit.b) {
        row.bothS = (t - rushTick) / 20;
        break;
      }
      if (t - rushTick > ticksFor(RUSH_LIMIT_S)) break;
    }
  }
  row.at = spot(world, a, b);
  return row;
}

function spot(world: World, a: number, b: number): string {
  const z = world.zombies;
  const c = world.chained;
  return `A ${z.x[a]!.toFixed(1)},${z.y[a]!.toFixed(1)} B ${z.x[b]!.toFixed(1)},${z.y[b]!.toFixed(1)} file ${c.file} lead ${c.lead} tied ${c.tiedTicks} players ${[...world.players.values()].map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}`;
}
