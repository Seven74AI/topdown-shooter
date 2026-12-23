import type { Balance } from "../../config/balance";
import { FLOW_CELL_M } from "../../config/constants";
import { createWorld, type World } from "../../core/world";
import { inMainRegion, verticesOutsideMainRegion } from "../../buildings/pathOpen";
import { bossEntryOpen } from "../../boss/behemoth";
import { applyDecayStage } from "../../decay/applyDecayStage";
import { gameplayDecayMasks } from "../../decay/decayState";
import { teamSpawnPoint } from "../../player/spawn";
import { isSpawnBuried } from "../../waves/spawnPick";
import { flowCellAt, type NavGrid } from "../../zombies/flowField";
import { mapCollisionCells } from "../collisionCells";
import { MAP_STAGE_COUNT, type DistrictMap, type MapBox, type StampedeLane } from "../districtMap";
import { mutationApplies } from "../obstacles";

/**
 * Story 11.2: is this city fair? Each check is its own function over one `CityCase` (the World at one
 * stage × variant mask) or over the map alone; `checkCity` runs them over every distinct obstacle layout
 * a run can have. Server and tests only: a phone builds the accepted city without checking it.
 */
export const CITY_CHECKS = ["A", "B", "C", "D", "E", "F", "G", "anchors"] as const;
export type CityCheck = (typeof CITY_CHECKS)[number];

/** Check C: the open start area is this far each way from the map centre. */
export const START_AREA_HALF_M = 4;
/** Check D: no square this wide without cover. */
export const COVER_SQUARE_M = 15;
/** Check E: a passage this wide or narrower between two walls is a choke point; how many a city needs. */
export const CHOKE_MAX_M = 5;
export const CHOKE_MIN = 2;
/** Check G. */
export const STREET_MIN_M = 3;
/** Anchors: clear width and depth of each Behemoth entry, distances of event spots, the pad's westmost x. */
export const ENTRY_CLEAR_M = 4;
export const SPOT_CLEAR_M = 1;
/** The narrowest gap a stampede lane may have (a Runner is under 1 m wide). */
export const LANE_GAP_M = 1.5;
/**
 * The helicopter must cross the east edge ≥ 1 s before its 4 s fly-out ends (`heliPose.ts`: it eases in
 * over 4 s, 6 m past the edge at the end). `HeliView.test.ts` checks this x against the real path.
 */
export const PAD_MIN_X_M = 29;

const gapToBox = (x: number, y: number, b: MapBox): number => {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dy = Math.max(b.minY - y, 0, y - b.maxY);
  return dx * dx + dy * dy;
};
const hits = (b: MapBox, x0: number, y0: number, x1: number, y1: number): boolean => b.minX < x1 && b.maxX > x0 && b.minY < y1 && b.maxY > y0;

/** A: nothing is ever sealed off (Story 12.1's grid, anchored at the pad). */
export const checkSealed = (w: World): boolean => verticesOutsideMainRegion(w) === 0;

/** B: every open spawn stands in the region the players stand in. */
export function checkSpawnsReach(w: World): boolean {
  const { spawnPoints } = w.map;
  for (let i = 0; i < spawnPoints.length; i++) {
    const s = spawnPoints[i] as { x: number; y: number; minStage: number };
    if (s.minStage > w.decay.stage || isSpawnBuried(w, i)) continue;
    const vx = Math.round(s.x / FLOW_CELL_M);
    const vy = Math.round(s.y / FLOW_CELL_M);
    let ok = false;
    for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1 && !ok; dx++) ok = inMainRegion(w, vx + dx, vy + dy);
    if (!ok) return false;
  }
  return true;
}

/** C: the start area holds nothing at any stage (no box, spawn or fire), and every start spot is in it. */
export function checkStartArea(map: DistrictMap, balance: Balance): boolean {
  const cx = map.widthM / 2;
  const cy = map.heightM / 2;
  const h = START_AREA_HALF_M;
  const inside = (b: MapBox, grow = 0): boolean => hits(b, cx - h - grow, cy - h - grow, cx + h + grow, cy + h + grow);
  if (map.solids.some((b) => inside(b)) || map.cover.some((b) => inside(b))) return false;
  for (const d of map.decay) {
    if ((d.action === "add" || d.action === "block") && inside(d)) return false;
    if (d.action === "ignite") {
      const r = d.radiusM > 0 ? d.radiusM : balance.decay.fire.radiusM;
      const x = (d.minX + d.maxX) / 2;
      const y = (d.minY + d.maxY) / 2;
      if (inside({ name: "", minX: x - r, maxX: x + r, minY: y - r, maxY: y + r })) return false;
    }
  }
  const clear = balance.buildings.spawnClearM;
  if (map.spawnPoints.some((s) => inside({ name: "", minX: s.x, maxX: s.x, minY: s.y, maxY: s.y }, clear))) return false;
  return balance.player.spawnOffsetM + balance.player.radiusM <= h;
}

/** Cells covered by the World's solids, as a summed-area table ((cols + 1) × (rows + 1)). */
function solidSums(w: World): { sum: Int32Array; cols: number; rows: number } {
  const nav = w.pathing.nav;
  const cells = mapCollisionCells({ widthM: w.map.widthM, heightM: w.map.heightM, solids: w.obstacles.solids }, FLOW_CELL_M);
  const { cols, rows } = nav;
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let y = 0; y < rows; y++) {
    let line = 0;
    for (let x = 0; x < cols; x++) {
      line += cells[y * cols + x] as number;
      sum[(y + 1) * (cols + 1) + x + 1] = (sum[y * (cols + 1) + x + 1] as number) + line;
    }
  }
  return { sum, cols, rows };
}

/** D: every 15 × 15 m square holds some cover (a wall, a car, a barrier…). */
export function checkCover(w: World): boolean {
  const { sum, cols, rows } = solidSums(w);
  const n = COVER_SQUARE_M / FLOW_CELL_M;
  const W = cols + 1;
  for (let y = 0; y + n <= rows; y++) {
    for (let x = 0; x + n <= cols; x++) {
      const s = (sum[(y + n) * W + x + n] as number) - (sum[y * W + x + n] as number) - (sum[(y + n) * W + x] as number) + (sum[y * W + x] as number);
      if (s === 0) return false;
    }
  }
  return true;
}

/** The free runs between two buildings (or a building and the map edge excluded) in the map's own walls. */
function passages(map: DistrictMap, maxM: number): { count: number; narrowestM: number } {
  const walls = map.solids.filter((s) => s.building === true);
  const cells = mapCollisionCells({ widthM: map.widthM, heightM: map.heightM, solids: walls }, FLOW_CELL_M);
  const cols = map.widthM / FLOW_CELL_M;
  const rows = map.heightM / FLOW_CELL_M;
  const max = maxM / FLOW_CELL_M;
  const narrow = new Uint8Array(cols * rows);
  let narrowest = Infinity;
  const scan = (outer: number, inner: number, at: (o: number, i: number) => number): void => {
    for (let o = 0; o < outer; o++) {
      let from = -1; // first free cell after a wall; −1: the run began at the map edge
      for (let i = 0; i < inner; i++) {
        if (cells[at(o, i)] !== 1) continue;
        if (from >= 0 && i > from) {
          narrowest = Math.min(narrowest, i - from);
          if (i - from <= max) for (let k = from; k < i; k++) narrow[at(o, k)] = 1;
        }
        from = i + 1;
      }
    }
  };
  scan(rows, cols, (o, i) => o * cols + i);
  scan(cols, rows, (o, i) => i * cols + o);
  let count = 0;
  const stack: number[] = [];
  for (let c = 0; c < narrow.length; c++) {
    if (narrow[c] !== 1) continue;
    let size = 0;
    stack.push(c);
    narrow[c] = 2;
    while (stack.length > 0) {
      const k = stack.pop() as number;
      size++;
      const x = k % cols;
      for (const n of [x > 0 ? k - 1 : -1, x < cols - 1 ? k + 1 : -1, k - cols, k + cols]) {
        if (n < 0 || n >= narrow.length || narrow[n] !== 1) continue;
        narrow[n] = 2;
        stack.push(n);
      }
    }
    if (size >= max) count++;
  }
  return { count, narrowestM: narrowest * FLOW_CELL_M };
}

/** E: at least two choke points (separate passages ≤ 5 m wide between buildings). */
export const checkChokes = (map: DistrictMap): boolean => passages(map, CHOKE_MAX_M).count >= CHOKE_MIN;

/** G: no street between two buildings is under 3 m wide. */
export const checkStreetWidth = (map: DistrictMap): boolean => passages(map, CHOKE_MAX_M).narrowestM >= STREET_MIN_M;

const seen: { cells: Uint8Array; stack: Int32Array } = { cells: new Uint8Array(0), stack: new Int32Array(0) };
/** Marks the free cells of `nav` joined to (x, y) (4 ways) in `seen.cells`; returns how many. */
function flood(nav: NavGrid, x: number, y: number): number {
  if (seen.cells.length !== nav.cells) {
    seen.cells = new Uint8Array(nav.cells);
    seen.stack = new Int32Array(nav.cells);
  }
  const { cells, stack } = seen;
  cells.fill(0);
  const c0 = flowCellAt(nav, x, y);
  if (nav.wallAt[c0] !== 0) return 0;
  let top = 0;
  let n = 0;
  stack[top++] = c0;
  cells[c0] = 1;
  const visit = (k: number): void => {
    if (cells[k] !== 0 || nav.wallAt[k] !== 0) return;
    cells[k] = 1;
    stack[top++] = k;
  };
  while (top > 0) {
    const k = stack[--top] as number;
    n++;
    const cx = k % nav.cols;
    if (cx > 0) visit(k - 1);
    if (cx < nav.cols - 1) visit(k + 1);
    if (k >= nav.cols) visit(k - nav.cols);
    if (k < nav.cells - nav.cols) visit(k + nav.cols);
  }
  return n;
}

/** F: the zombies' own grid has no free cell cut off and no slot a body can't pass (nowhere to get stuck). */
export function checkNoTraps(w: World): boolean {
  const nav = w.pathing.nav;
  let free = 0;
  for (let c = 0; c < nav.cells; c++) {
    if (nav.wallAt[c] === 0) free++;
    if (nav.closedE[c] !== 0 || nav.closedS[c] !== 0) return false;
  }
  return flood(nav, w.map.widthM / 2, w.map.heightM / 2) === free;
}

/** Anchors, the parts that don't change with decay: how many of each, where the pad is, the lanes. */
export function checkAnchorPlan(map: DistrictMap): boolean {
  const pads = map.eventSpots.filter((s) => s.kind === "evac_pad");
  const pad = pads[0];
  if (pads.length !== 1 || !pad || pad.x < PAD_MIN_X_M) return false;
  if (Math.abs(pad.x - map.widthM / 2) > START_AREA_HALF_M || Math.abs(pad.y - map.heightM / 2) > START_AREA_HALF_M) return false;
  if (map.bossEntries.length !== 4 || map.stampedeLanes.length < 2) return false;
  if (map.hazards.filter((h) => h.kind === "gas_leak").length !== 1) return false;
  return (["crate", "survivor", "safe"] as const).every((k) => map.eventSpots.some((s) => s.kind === k));
}

/** Whether a pack can run the whole lane: at every half metre of its length some part of its width is `LANE_GAP_M` wide open. */
function laneOpen(l: StampedeLane, solids: readonly MapBox[]): boolean {
  const alongX = l.maxX - l.minX >= l.maxY - l.minY;
  const [a0, a1, c0, c1] = alongX ? [l.minX, l.maxX, l.minY, l.maxY] : [l.minY, l.maxY, l.minX, l.maxX];
  for (let a = a0; a + 0.5 <= a1; a += 0.5) {
    let open = false;
    for (let c = c0; c + LANE_GAP_M <= c1 && !open; c += 0.25) open = !solids.some((b) => (alongX ? hits(b, a, c, a + 0.5, c + LANE_GAP_M) : hits(b, c, a, c + LANE_GAP_M, a + 0.5)));
    if (!open) return false;
  }
  return true;
}

/** Anchors at one stage × mask: entries wide open and joined to the pad for a 4 m body; pad and spots clear. */
export function checkAnchors(w: World): boolean {
  const { map, balance } = w;
  const { solids } = w.obstacles;
  const half = ENTRY_CLEAR_M / 2;
  for (const e of map.bossEntries) {
    const x0 = Math.min(map.widthM - ENTRY_CLEAR_M, Math.max(0, e.x - half));
    const y0 = Math.min(map.heightM - ENTRY_CLEAR_M, Math.max(0, e.y - half));
    if (solids.some((b) => hits(b, x0, y0, x0 + ENTRY_CLEAR_M, y0 + ENTRY_CLEAR_M)) || !bossEntryOpen(w, e.x, e.y)) return false;
  }
  for (const l of map.stampedeLanes) if (w.decay.stage >= l.minStage && w.decay.stage <= l.maxStage && !laneOpen(l, solids)) return false;
  const boss = w.pathing.boss;
  const r = balance.boss.radiusM;
  flood(boss, map.widthM / 2, map.heightM / 2);
  for (const e of map.bossEntries) if (seen.cells[flowCellAt(boss, Math.min(map.widthM - r, Math.max(r, e.x)), Math.min(map.heightM - r, Math.max(r, e.y)))] !== 1) return false;
  for (const s of map.eventSpots) {
    if (s.minStage > w.decay.stage) continue;
    const clear = s.kind === "evac_pad" ? balance.waves.evac.padRadiusM : SPOT_CLEAR_M;
    if (solids.some((b) => gapToBox(s.x, s.y, b) < clear * clear)) return false;
    if (!inMainRegion(w, Math.round(s.x / FLOW_CELL_M), Math.round(s.y / FLOW_CELL_M))) return false;
    // Every fire that could burn, picked this run or not (so `cityCases` can skip masks that differ only in fires).
    for (const f of w.decay.fireSlots) if ((f.x - s.x) * (f.x - s.x) + (f.y - s.y) * (f.y - s.y) <= f.radiusM * f.radiusM) return false;
  }
  return true;
}

const teamAt = { x: 0, y: 0 };
/** The run's start spots lie inside area C (return after being out and late joins search from there or a teammate). */
export function checkTeamStart(w: World): boolean {
  for (let slot = 0; slot < 4; slot++) {
    teamSpawnPoint(w, slot, teamAt);
    if (Math.abs(teamAt.x - w.map.widthM / 2) > START_AREA_HALF_M || Math.abs(teamAt.y - w.map.heightM / 2) > START_AREA_HALF_M) return false;
  }
  return true;
}

/**
 * Every distinct (stage, mask) layout of `map`: stage 1, then each gameplay mask at each later stage,
 * without the ones whose obstacles and open spawns equal an earlier one's (fires never move a wall).
 */
export function cityCases(map: DistrictMap): { stage: number; mask: number }[] {
  const out = [{ stage: 1, mask: 0 }];
  const known = new Set<string>();
  const masks = gameplayDecayMasks(map);
  const opens = (stage: number): boolean => map.cover.some((c) => c.minStage === stage) || map.spawnPoints.some((s) => s.minStage === stage);
  let opened = 1;
  for (let stage = 2; stage <= MAP_STAGE_COUNT; stage++) {
    if (opens(stage)) opened = stage;
    for (const mask of masks) {
      let key = `${opened}:`;
      map.decay.forEach((d, i) => {
        if (d.action !== "look" && d.action !== "ignite" && mutationApplies(d, stage, mask)) key += `${i},`;
      });
      if (known.has(key)) continue;
      known.add(key);
      out.push({ stage, mask });
    }
  }
  return out;
}

/** The checks `map` fails (empty: the city is fair). Stops at the first failing layout of a check. */
export function checkCity(map: DistrictMap, balance: Balance): CityCheck[] {
  const steps = checkCitySteps(map, balance);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** The same check in pieces (one decay layout each, about 5–15 ms): the server lets its other rooms tick in between (11.7). */
export function* checkCitySteps(map: DistrictMap, balance: Balance): Generator<void, CityCheck[], void> {
  const failed = new Set<CityCheck>();
  const need = (c: CityCheck, ok: boolean): void => {
    if (!ok) failed.add(c);
  };
  need("C", checkStartArea(map, balance));
  need("E", checkChokes(map));
  need("G", checkStreetWidth(map));
  need("anchors", checkAnchorPlan(map));
  if (failed.size > 0) return [...failed];
  const w = createWorld({ balance, seed: 0, map, systems: { waves: () => {} } });
  need("C", checkTeamStart(w));
  for (const { stage, mask } of cityCases(map)) {
    applyDecayStage(w, stage, mask, 0);
    need("A", checkSealed(w));
    need("B", checkSpawnsReach(w));
    need("D", checkCover(w));
    need("F", checkNoTraps(w));
    need("anchors", checkAnchors(w));
    if (failed.size > 0) break;
    yield;
  }
  return CITY_CHECKS.filter((c) => failed.has(c));
}
