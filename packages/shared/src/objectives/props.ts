import type { ObjectivesStats } from "../config/balanceSchema";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { OBJECTIVE_KINDS, OBJECTIVE_STATE, type ObjectiveKind, type ObjectiveState } from "./objectiveState";

/** Story 14.5: what the balance says about the run's prop, for the rules and for whoever draws it. */

export type PropBox = readonly [number, number, number, number];
export interface PropLook {
  /** The art's code (`docs/art/14-5`: GN-E, AT-A, AT-B, RD-A, RD-B). */
  readonly id: string;
  readonly body: PropBox;
  readonly opens?: PropBox | undefined;
}

type Cfg = World["balance"]["objectives"];

/** The prop's kind, or null (none, or a newer server's). */
export function objectiveKind(o: Readonly<ObjectiveState>): ObjectiveKind | null {
  return OBJECTIVE_KINDS[o.kind] ?? null;
}

export function looksOf(cfg: Cfg | ObjectivesStats, kind: ObjectiveKind): readonly PropLook[] {
  return cfg[kind].looks as readonly PropLook[];
}

/** The run's look (its first one for an index this build doesn't know), or null without an objective. */
export function objectiveLook(world: Readonly<World>): PropLook | null {
  const kind = objectiveKind(world.objective);
  if (kind === null) return null;
  const looks = looksOf(world.balance.objectives, kind);
  return looks[world.objective.look] ?? looks[0] ?? null;
}

/** It stands in the street (any state but NONE). */
export function objectiveStands(world: Readonly<World>): boolean {
  return world.objective.state !== OBJECTIVE_STATE.NONE;
}

/** Ticks of holding it needs (0 without one). */
export function objectiveHoldTicks(world: Readonly<World>): number {
  const kind = objectiveKind(world.objective);
  return kind === null ? 0 : ticksFor(world.balance.objectives[kind].holdS);
}

/** Ticks since its state began. */
export function objectiveStateTicks(world: Readonly<World>): number {
  return Math.max(0, world.tick - world.objective.stateTick);
}

/** It can be held now (the ring counts): not while it fades in, finishes, stands done or leaves. */
export function objectiveUsable(world: Readonly<World>): boolean {
  const o = world.objective;
  if (o.state === OBJECTIVE_STATE.WAITING) return objectiveStateTicks(world) >= ticksFor(world.balance.objectives.appearS);
  return o.state === OBJECTIVE_STATE.HELD || o.state === OBJECTIVE_STATE.PAUSED;
}

/** (x, y) is in the ring. */
export function inObjectiveRing(world: Readonly<World>, x: number, y: number): boolean {
  const o = world.objective;
  const r = world.balance.objectives.ringM;
  return (x - o.x) * (x - o.x) + (y - o.y) * (y - o.y) <= r * r;
}

/** Distance² from (x, y) to a box of the prop standing at (px, py). */
export function propBoxDistance2(b: PropBox, px: number, py: number, x: number, y: number): number {
  const dx = Math.max(px + b[0] - x, 0, x - px - b[2]);
  const dy = Math.max(py + b[1] - y, 0, y - py - b[3]);
  return dx * dx + dy * dy;
}

/** The circle (x, y, r) touches the prop (all of its boxes, also those not solid yet) or the radio's landing place. */
export function nearObjective(world: Readonly<World>, x: number, y: number, r: number): boolean {
  const look = objectiveLook(world);
  const o = world.objective;
  if (look !== null && objectiveStands(world)) {
    if (propBoxDistance2(look.body, o.x, o.y, x, y) < r * r) return true;
    if (look.opens && propBoxDistance2(look.opens, o.x, o.y, x, y) < r * r) return true;
  }
  if (!landingPlace(world)) return false;
  return (x - landing.x) * (x - landing.x) + (y - landing.y) * (y - landing.y) < r * r;
}

export const boxNear = (b: PropBox, px: number, py: number, m: number, minX: number, minY: number, maxX: number, maxY: number): boolean =>
  minX < px + b[2] + m && maxX > px + b[0] - m && minY < py + b[3] + m && maxY > py + b[1] - m;

/** J6: the footprint is within `buildClearM` of the prop, or of the radio's landing place. */
export function objectiveBlocksBuilding(world: Readonly<World>, minX: number, minY: number, maxX: number, maxY: number): boolean {
  const o = world.objective;
  if (o.state === OBJECTIVE_STATE.NONE && o.drop.phase === 0) return false;
  const m = world.balance.objectives.buildClearM;
  const look = objectiveLook(world);
  if (look !== null && o.state !== OBJECTIVE_STATE.NONE && o.state !== OBJECTIVE_STATE.LEAVING) {
    if (boxNear(look.body, o.x, o.y, m, minX, minY, maxX, maxY)) return true;
    if (look.opens && boxNear(look.opens, o.x, o.y, m, minX, minY, maxX, maxY)) return true;
  }
  if (!landingPlace(world)) return false;
  return minX < landing.x + m && maxX > landing.x - m && minY < landing.y + m && maxY > landing.y - m;
}

const landing = { x: 0, y: 0 };
/** The radio's landing place into `landing`: while the radio stands (and isn't leaving) or its crate is there. */
function landingPlace(world: Readonly<World>): boolean {
  const o = world.objective;
  if (o.drop.phase !== 0) {
    landing.x = o.drop.x;
    landing.y = o.drop.y;
    return true;
  }
  if (objectiveKind(o) !== "radio" || o.state === OBJECTIVE_STATE.NONE || o.state === OBJECTIVE_STATE.LEAVING) return false;
  const at = world.balance.objectives.radio.dropAt;
  landing.x = o.x + at[0];
  landing.y = o.y + at[1];
  return true;
}
