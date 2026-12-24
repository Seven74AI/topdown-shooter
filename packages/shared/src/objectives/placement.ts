import type { Building } from "../buildings/buildings";
import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import type { World } from "../core/world";
import { stageForWave } from "../decay/decayState";
import { centre, teamCentre } from "../events/common";
import type { CoverObject, MapBox, StampedeLane } from "../map/districtMap";
import { createObstacles } from "../map/obstacles";
import type { ObjectiveKind } from "./objectiveState";
import { boxNear, propBoxDistance2, type PropBox, type PropLook } from "./props";

/**
 * Story 14.5 (J1, J2): where the prop stands. Every place on the 0.5 m lattice along both sides of the left-to-right
 * avenue (the stampede lanes that run east or west, grown to the avenue's edges) where:
 *
 * - its middle is `wallM` (4 m) from the avenue's edge and `mapEdgeM` from the map's ends;
 * - the ring is open street: no wall, car, pile, building (traps too) or burning fire in it, at the decay stage of every
 *   wave the prop will still stand in (so no later stage puts anything there);
 * - `passM` (6 m) of street beside the prop is free of walls and cars: the Behemoth's room;
 * - no zombie comes out of the ground within `spawnClearM` of its boxes.
 *
 * When player buildings leave no such place, they may stand in the ring, but not within `buildClearM` of the prop or of the
 * Radio's landing place: what players may build round it once it is there (J6).
 *
 * With the metre round it that J6 keeps free of buildings, there is always a way round the prop: it can't close a path or
 * shut anybody in. Among those places: one at least `minFromTeamM` from the team's middle, drawn from the seed; when all
 * are nearer, the farthest (as the supply drop does). False: no place now. Runs once per tried wave; allocates.
 */
export function placeObjective(world: World, kind: ObjectiveKind, look: PropLook, wave: number, out: { x: number; y: number }): boolean {
  const last = lastWaveOf(world, kind, wave);
  const loose = world.balance.objectives.place.looseRingMaps.includes(world.map.name);
  let spots: { x: number; y: number }[] = [];
  for (let i = 0; i < (loose ? RING_RULES.length : 2) && spots.length === 0; i++) spots = objectiveSpots(world, kind, look, last, RING_RULES[i]);
  if (spots.length === 0 || !teamCentre(world)) return false;
  const min2 = world.balance.objectives.place.minFromTeamM ** 2;
  const d2 = (s: { x: number; y: number }): number => (s.x - centre.x) ** 2 + (s.y - centre.y) ** 2;
  const far = spots.filter((s) => d2(s) >= min2);
  const pick =
    far.length > 0
      ? (far[createRng(streamSeed(world.seed, `objective_place:${wave}`)).int(0, far.length - 1)] as { x: number; y: number })
      : spots.reduce((a, b) => (d2(b) > d2(a) ? b : a));
  out.x = pick.x;
  out.y = pick.y;
  return true;
}

/**
 * The last wave whose decay stage the prop can meet: the one after the last wave it stands in (G1, T4, R3). A stage comes with
 * the break before its wave, while a prop may still be held there (J9), or be leaving (review MEDIUM-2).
 */
export function lastWaveOf(world: Readonly<World>, kind: ObjectiveKind, wave: number): number {
  return 1 + (kind === "generator" ? world.balance.objectives.generator.lightsWave : kind === "radio" ? wave + 1 : wave);
}

/**
 * What may stand in the ring, tried in this order: nothing; player buildings; also cars and the like; also the map's walls.
 * The last two only on `place.looseRingMaps` (designer 2026-12-24, "A"), and only where at least `minStandShare` of the ring
 * round the prop can be stood in. Whatever the rule, `buildClearM` round the prop's boxes and round the Radio's landing place
 * stays free: a survivor fits through, so the prop never closes a path; and so does the Behemoth's `passM`.
 */
export const RING_RULES = ["open", "buildings", "cars", "walls"] as const;
export type RingRule = (typeof RING_RULES)[number];

/** Every place it can stand from now to the stage of wave `lastWave`, by one ring rule. */
export function objectiveSpots(world: Readonly<World>, kind: ObjectiveKind, look: PropLook, lastWave: number, ring: RingRule = "open"): { x: number; y: number }[] {
  const cfg = world.balance.objectives;
  const place = cfg.place;
  const ring2 = cfg.ringM * cfg.ringM - 1e-9;
  const boxes = solidsUntil(world, lastWave);
  const rule = RING_RULES.indexOf(ring);
  const m = cfg.buildClearM;
  const list = world.buildings.list as readonly Building[];
  const parts: readonly PropBox[] = look.opens ? [look.body, look.opens] : [look.body];
  const [dropX, dropY] = cfg.radio.dropAt;
  const x0 = Math.min(...parts.map((b) => b[0]));
  const x1 = Math.max(...parts.map((b) => b[2]));
  const y0 = Math.min(...parts.map((b) => b[1]));
  const y1 = Math.max(...parts.map((b) => b[3]));
  const near = (b: Pick<MapBox, "minX" | "minY" | "maxX" | "maxY">, x: number, y: number): boolean => propBoxDistance2([b.minX, b.minY, b.maxX, b.maxY], 0, 0, x, y) < ring2;
  const clear: readonly PropBox[] = kind === "radio" ? [...parts, [dropX, dropY, dropX, dropY]] : parts;
  /** In the metre round the prop, or round the Radio's landing place. */
  const tooNear = (b: Pick<MapBox, "minX" | "minY" | "maxX" | "maxY">, x: number, y: number): boolean => clear.some((p) => boxNear(p, x, y, m, b.minX, b.minY, b.maxX, b.maxY));
  const fires = world.decay.fireSlots.filter((f) => f.stage <= stageAt(world, lastWave));
  const out: { x: number; y: number }[] = [];
  const seen = new Set<string>();
  for (const lane of world.map.stampedeLanes as readonly StampedeLane[]) {
    if (lane.dir !== "e" && lane.dir !== "w") continue;
    const top = lane.minY - place.laneEdgeM;
    const bottom = lane.maxY + place.laneEdgeM;
    // the two rows `wallM` from the avenue's edges; a loose ring may reach over the sidewalk: every row that keeps the prop on the road
    const rows: number[] = [];
    if (rule < 2) rows.push(top + place.wallM, bottom - place.wallM);
    else for (let j = Math.ceil((lane.minY - y0) / place.stepM); j * place.stepM + y1 <= lane.maxY; j++) rows.push(j * place.stepM);
    for (const y of rows) {
      // the Behemoth's room: on the side with more street
      const passY0 = y + (y0 + y1) / 2 <= (top + bottom) / 2 ? y + y1 : y + y0 - place.passM;
      if (rule >= 2 && (passY0 < top || passY0 + place.passM > bottom)) continue;
      const from = Math.max(lane.minX, place.mapEdgeM);
      const to = Math.min(lane.maxX, world.map.widthM - place.mapEdgeM);
      for (let i = Math.ceil(from / place.stepM); i * place.stepM <= to; i++) {
        const x = i * place.stepM;
        if (seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        if (boxes.some((b) => (rule < ("kind" in b ? 2 : 3) ? near(b, x, y) : tooNear(b, x, y)) || (b.minX < x + x1 && b.maxX > x + x0 && b.minY < passY0 + place.passM && b.maxY > passY0))) continue;
        if (list.some((b) => (rule === 0 ? near(b, x, y) : tooNear(b, x, y)))) continue;
        if (fires.some((f) => (f.x - x) ** 2 + (f.y - y) ** 2 < (cfg.ringM + f.radiusM) ** 2)) continue;
        if (world.map.spawnPoints.some((p) => parts.some((b) => propBoxDistance2(b, x, y, p.x, p.y) < place.spawnClearM ** 2))) continue;
        if (rule >= 2 && standShare(world, parts, boxes, x, y) < place.minStandShare) continue;
        out.push({ x, y });
      }
    }
  }
  return out;
}

/** How much of the ring round the prop's own boxes a survivor can stand in (0 to 1), on the placement's lattice. */
export function standShare(world: Readonly<World>, parts: readonly PropBox[], boxes: readonly Pick<MapBox, "minX" | "minY" | "maxX" | "maxY">[], x: number, y: number): number {
  const { ringM, place } = world.balance.objectives;
  const r = world.balance.player.radiusM;
  let all = 0;
  let free = 0;
  for (let i = -Math.floor(ringM / place.stepM); i * place.stepM <= ringM; i++) {
    for (let j = -Math.floor(ringM / place.stepM); j * place.stepM <= ringM; j++) {
      const dx = i * place.stepM;
      const dy = j * place.stepM;
      if (dx * dx + dy * dy > ringM * ringM || parts.some((p) => propBoxDistance2(p, 0, 0, dx, dy) < r * r)) continue;
      all++;
      const hit = (b: Pick<MapBox, "minX" | "minY" | "maxX" | "maxY">): boolean => propBoxDistance2([b.minX, b.minY, b.maxX, b.maxY], 0, 0, x + dx, y + dy) < r * r;
      if (!boxes.some(hit) && !world.buildings.list.some((b) => (b as Building).solid && hit(b as Building))) free++;
    }
  }
  return all > 0 ? free / all : 0;
}

const stageAt = (world: Readonly<World>, wave: number): number => Math.max(world.decay.stage, stageForWave(world.balance, wave, world.debug.decayStageByWave));

/** Every wall and car of the stages from now to `lastWave`'s, with the run's own variants (duplicates are harmless). */
function solidsUntil(world: Readonly<World>, lastWave: number): readonly (MapBox | CoverObject)[] {
  const out: (MapBox | CoverObject)[] = [...world.obstacles.walls, ...world.obstacles.cover];
  for (let stage = world.decay.stage + 1; stage <= stageAt(world, lastWave); stage++) out.push(...createObstacles(world.map, stage, world.decay.variants).solids);
  return out;
}
