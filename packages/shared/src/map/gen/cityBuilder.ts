import type { CoverKind, CoverObject, DecayMutation, DecayVariant, EventSpot, EventSpotKind, HazardZone, LaneDir, MapBox, MapSpawn, SpawnKind, StampedeLane, VisualProp } from "../districtMap";
import { START_AREA, overlap, type Rect } from "./streetPlan";

/**
 * Story 11.1: collects a generated city's objects (inputs in half metres, outputs in metres) and knows
 * every box that can exist at any stage with any variant, so later steps can keep spawns, event spots
 * and the start area clear of all of them.
 */
export const m = (u: number): number => u / 2;

/** Half-metre gap below which nothing may stand from a spawn point (`buildings.spawnClearM` 2 m, plus a little). */
const APPEAR_CLEAR = 4.1;
/** A spawned body's reach along its jitter axis (1 m jitter + 0.35 m) and across it (a Brute, 0.6 m), half metres. */
const REACH_ALONG = 2.8;
const REACH_ACROSS = 1.19; // a hair under a window's 1.2 off its wall
/** Fire zone radius (`decay.json › fire.radiusM` 2 m), half metres. */
export const FIRE_R = 4;

export const dist2ToRect = (x: number, y: number, r: Rect): number => {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dy = Math.max(r.y0 - y, 0, y - r.y1);
  return dx * dx + dy * dy;
};

export class CityBuilder {
  readonly solids: MapBox[] = [];
  readonly cover: CoverObject[] = [];
  readonly decay: DecayMutation[] = [];
  readonly decayVariants: DecayVariant[] = [];
  readonly hazards: HazardZone[] = [];
  readonly spawnPoints: MapSpawn[] = [];
  readonly eventSpots: EventSpot[] = [];
  readonly stampedeLanes: StampedeLane[] = [];
  readonly stages: VisualProp[][] = [[], [], [], [], []];
  /** Boxes that stand at stage 1. */
  readonly standing: Rect[] = [];
  /** Boxes a later stage can add. */
  readonly appearing: Rect[] = [];
  /** Fire centres (half metres). */
  readonly fires: { x: number; y: number }[] = [];

  private box(name: string, r: Rect): MapBox {
    return { name, minX: m(r.x0), minY: m(r.y0), maxX: m(r.x1), maxY: m(r.y1) };
  }

  solid(name: string, r: Rect, building = false): void {
    this.solids.push(building ? { ...this.box(name, r), building: true } : this.box(name, r));
    this.standing.push(r);
  }

  addCover(name: string, r: Rect, kind: CoverKind, minStage = 1): void {
    this.cover.push({ ...this.box(name, r), kind, minStage });
    (minStage === 1 ? this.standing : this.appearing).push(r);
  }

  private variant(name: string, group: string, pick: number, stage: number): number {
    const i = this.decayVariants.findIndex((v) => v.name === name);
    if (i >= 0) return i;
    this.decayVariants.push({ name, group, pick, stage });
    return this.decayVariants.length - 1;
  }

  mutate(o: { name: string; stage: number; action: DecayMutation["action"]; r: Rect; kind?: CoverKind; target?: string; group?: string; variant?: string; pick?: number }): void {
    const variant = o.variant !== undefined && o.group !== undefined ? this.variant(o.variant, o.group, o.pick ?? 1, o.stage) : -1;
    this.decay.push({ ...this.box(o.name, o.r), stage: o.stage, action: o.action, kind: o.kind ?? "", target: o.target ?? "", radiusM: 0, variant });
    if (o.action === "add" || o.action === "block") this.appearing.push(o.r);
    if (o.action === "ignite") this.fires.push({ x: (o.r.x0 + o.r.x1) / 2, y: (o.r.y0 + o.r.y1) / 2 });
  }

  hazard(name: string, r: Rect, kind: string, minStage: number): void {
    this.hazards.push({ ...this.box(name, r), kind, minStage });
  }

  prop(stage: number, name: string, r: Rect, kind: string, layer = `stage${stage}_props`): void {
    this.stages[stage - 1]?.push({ ...this.box(name, r), kind, layer });
  }

  lane(name: string, r: Rect, dir: LaneDir): void {
    this.stampedeLanes.push({ ...this.box(name, r), dir, minStage: 1, maxStage: 5 });
  }

  /** `x`, `y` in metres here: windows sit 0.6 m off their wall, off the lattice. */
  spawn(name: string, x: number, y: number, kind: SpawnKind, minStage: number, jitterAxis: "x" | "y"): void {
    this.spawnPoints.push({ name, x, y, minStage, kind, jitterAxis });
  }

  spot(name: string, kind: EventSpotKind, x: number, y: number): void {
    this.eventSpots.push({ name, kind, x: m(x), y: m(y), minStage: 1 });
  }

  /** The box (at any stage) leaves the start area alone, with a body's room round it. */
  clearOfStart(r: Rect, margin = 2): boolean {
    return !overlap(r, { x0: START_AREA.x0 - margin, y0: START_AREA.y0 - margin, x1: START_AREA.x1 + margin, y1: START_AREA.y1 + margin });
  }

  /** A spawn at (x, y) half metres: its jitter area is free and nothing appears within `spawnClearM` of it. */
  spawnFits(x: number, y: number, axis: "x" | "y"): boolean {
    const ax = axis === "x" ? REACH_ALONG : REACH_ACROSS;
    const ay = axis === "x" ? REACH_ACROSS : REACH_ALONG;
    const area: Rect = { x0: x - ax, y0: y - ay, x1: x + ax, y1: y + ay };
    for (const b of this.standing) if (overlap(area, b)) return false;
    for (const b of this.appearing) if (dist2ToRect(x, y, b) < APPEAR_CLEAR * APPEAR_CLEAR) return false;
    const f = FIRE_R + REACH_ALONG + 0.6;
    for (const c of this.fires) if ((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < f * f) return false;
    return true;
  }

  /** An event spot at (x, y) half metres: ≥ 1.25 m from every box, off every fire, ≥ 1.5 m from every spawn. */
  spotFits(x: number, y: number): boolean {
    for (const list of [this.standing, this.appearing]) for (const b of list) if (dist2ToRect(x, y, b) < 2.5 * 2.5) return false;
    for (const c of this.fires) if ((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < (FIRE_R + 2) * (FIRE_R + 2)) return false;
    for (const s of this.spawnPoints) if ((s.x * 2 - x) * (s.x * 2 - x) + (s.y * 2 - y) * (s.y * 2 - y) < 9) return false;
    return true;
  }
}
