import {
  AREA_KIND,
  TICK_DT_S,
  clearAreas,
  coneScaleAt,
  createAreaPool,
  molotovConeAt,
  molotovTicksAt,
  replaced,
  sdConeFull,
  spawnArea,
  type AreaPool,
  type Balance,
  type MolotovConeShape,
  type LiveMolotov,
  type SimEvent,
} from "@topdown/shared";
import { coldStatsOf } from "./coldAir";
import { MOLOTOV_FADE_S } from "./molotovArt";

/**
 * Story 5.12: the client's copy of the molotov fire zones (M-A: the fire is drawn exactly where it
 * burns). Fed by events in both modes — online the server's (`molotov.ignited`, `build.started`),
 * solo the local World's, through the same `drainEvents` path:
 *
 * - `molotov.ignited` starts a zone for its `durationS`, back-dated by the event's `ageS` (a woken
 *   tab's backlog: one older than its life is never drawn — no ghost fire);
 * - the cap rule is the server's own (`spawnArea` with `maxLiveMolotovZones`: a 9th replaces the
 *   oldest), applied to the same events in the same order, so the client holds the server's zones;
 * - `build.started` clears every zone (the server does at every build start).
 *
 * Story 9.18 (MO-R): a zone is the sim's teardrop. Its direction and clip come from the event (the sim's
 * own quantised vector and centimetre clip: B2, to the bit); an event without them (a payload from before
 * 9.18) falls back to the throw's start remembered from its `grenade.launched` (the 5.12 launch ring), else
 * +x, with no clip. `k` is the growth scale at the frame's time (`coneScaleAt` on the zone's age in ticks:
 * the sim's at every tick boundary), and the light (centroid + radius, AC 14) follows it. Zones that end
 * (their life over, or replaced at the cap) are copied to `ended` for the view's scorch marks; a build
 * start ends none (it clears the scorches too). Phaser-free, no allocation per event or frame.
 */
export interface MolotovZoneDraw {
  x: number;
  y: number;
  /** The server zone id (u16). */
  id: number;
  item: number;
  startS: number;
  endS: number;
  /** It fades over its last this many s (`MOLOTOV_FADE_S`; put out: all that is left). */
  fadeS: number;
  /** The throw's unit direction and its angle (rad). */
  dirX: number;
  dirY: number;
  dir: number;
  /** The cut along the throw (m from the impact). */
  clipM: number;
  /** The item's teardrop (null: not a molotov in this balance; never listed). */
  cone: MolotovConeShape | null;
  /** The growth scale at the last `update` (0 < k ≤ 1). */
  k: number;
  /** The darkness light (AC 14): a disc at the drawn zone's centroid, radius half its length (m). */
  lightX: number;
  lightY: number;
  lightR: number;
}

/** Recent throws remembered for their direction when an event carries none (more than ever fly at once). */
const LAUNCH_RING = 64;

/** looks.html `molEnv`: the fire fades over its last 0.6 s (an art constant: `molotovArt.ts`). */
export { MOLOTOV_FADE_S };

/** The full-size centroid table's column width and row step (m; once per cone shape). */
const CENTROID_STEP_M = 0.05;

const blank = (): MolotovZoneDraw => ({ x: 0, y: 0, id: -1, item: 0, startS: 0, endS: 0, fadeS: MOLOTOV_FADE_S, dirX: 1, dirY: 0, dir: 0, clipM: 0, cone: null, k: 1, lightX: 0, lightY: 0, lightR: 0 });

function copyZone(src: Readonly<MolotovZoneDraw>, dst: MolotovZoneDraw): void {
  dst.x = src.x;
  dst.y = src.y;
  dst.id = src.id;
  dst.item = src.item;
  dst.startS = src.startS;
  dst.endS = src.endS;
  dst.fadeS = src.fadeS;
  dst.dirX = src.dirX;
  dst.dirY = src.dirY;
  dst.dir = src.dir;
  dst.clipM = src.clipM;
  dst.cone = src.cone;
  dst.k = src.k;
  dst.lightX = src.lightX;
  dst.lightY = src.lightY;
  dst.lightR = src.lightR;
}

export class MolotovFires {
  private readonly pool: AreaPool;
  /** Per slot: the draw record (only `active` ones are listed in `live`). */
  private readonly slots: MolotovZoneDraw[];
  /** The live zones in slot order (rebuilt on a change only). */
  readonly live: MolotovZoneDraw[] = [];
  /** Zones that ended since the last `takeEnded` (their last drawn state; the view's scorch marks). */
  private readonly endedRing: MolotovZoneDraw[];
  private endedN = 0;
  /** Bumped on every change of the live set. */
  version = 0;
  /** Bumped on every build-start clear (the view drops its scorch marks). */
  clears = 0;
  private born = 0;
  private readonly launchTx = new Int32Array(LAUNCH_RING);
  private readonly launchTy = new Int32Array(LAUNCH_RING);
  private readonly launchX = new Float64Array(LAUNCH_RING);
  private readonly launchY = new Float64Array(LAUNCH_RING);
  private readonly launchOn = new Uint8Array(LAUNCH_RING);
  private launchNext = 0;
  /** Story 15.5: a fire that is put out has this long left (s). */
  private readonly dieS: number;

  constructor(
    private readonly balance: Balance,
    readonly capacity = balance.consumables.maxLiveMolotovZones,
  ) {
    this.pool = createAreaPool(capacity);
    this.dieS = coldStatsOf(balance)?.dieS ?? MOLOTOV_FADE_S;
    this.slots = Array.from({ length: capacity }, blank);
    this.endedRing = Array.from({ length: capacity * 2 }, blank);
  }

  handle(e: SimEvent, nowS: number): boolean {
    if (e.type === "grenade.launched" && (e.item ?? 0) > 0) {
      const k = this.launchNext;
      this.launchNext = (k + 1) % LAUNCH_RING;
      this.launchTx[k] = Math.round(e.tx * 100);
      this.launchTy[k] = Math.round(e.ty * 100);
      this.launchX[k] = e.x;
      this.launchY[k] = e.y;
      this.launchOn[k] = 1;
      return false;
    }
    if (e.type === "build.started") {
      this.clear();
      return false;
    }
    if (e.type === "molotov.doused") {
      for (const z of this.live) {
        if (z.id !== e.zoneId) continue;
        const endS = nowS - (e.ageS ?? 0) + this.dieS;
        if (endS >= z.endS) continue;
        z.endS = endS;
        z.fadeS = this.dieS;
      }
      return false;
    }
    if (e.type === "molotov.burning") {
      this.burning(e.zones, nowS - (e.ageS ?? 0), nowS);
      return true;
    }
    if (e.type !== "molotov.ignited") return false;
    for (const z of this.live) if (z.id === e.zoneId) return false; // Story 15.5: `molotov.burning` told it already
    const cone = molotovConeAt(this.balance, e.item);
    if (!cone) return false;
    const t = molotovTicksAt(this.balance, e.item);
    const durS = t.durationTicks * TICK_DT_S;
    const startS = nowS - (e.ageS ?? 0);
    // The cap rule on the same events in the same order (an expired zone is freed first in `update`).
    this.update(nowS);
    const slot = spawnArea(this.pool, this.capacity, AREA_KIND.FIRE, e.zoneId, e.x, e.y, cone.boundU + cone.boundR, Math.max(1, t.durationTicks), this.born++);
    if (slot < 0) return false;
    const z = this.slots[slot] as MolotovZoneDraw;
    if (replaced.id >= 0 && z.id >= 0) this.pushEnded(z); // the oldest, replaced at the cap: it burnt, it leaves its mark
    z.x = e.x;
    z.y = e.y;
    z.id = e.zoneId;
    z.item = e.item;
    z.cone = cone;
    z.startS = startS;
    z.endS = startS + durS;
    z.fadeS = MOLOTOV_FADE_S;
    if (e.dirX !== undefined && e.dirY !== undefined) {
      z.dirX = e.dirX;
      z.dirY = e.dirY;
      z.clipM = e.clipM ?? cone.reachEndM;
    } else {
      // AC 11 fallback (an older payload): the throw's start from its launch, else +x; no clip.
      z.dirX = 1;
      z.dirY = 0;
      const cx = Math.round(e.x * 100);
      const cy = Math.round(e.y * 100);
      for (let k = 0; k < LAUNCH_RING; k++) {
        if (this.launchOn[k] !== 1 || this.launchTx[k] !== cx || this.launchTy[k] !== cy) continue;
        const dx = e.x - (this.launchX[k] as number);
        const dy = e.y - (this.launchY[k] as number);
        const l = Math.hypot(dx, dy);
        if (l > 0) {
          z.dirX = dx / l;
          z.dirY = dy / l;
        }
        this.launchOn[k] = 0;
        break;
      }
      z.clipM = cone.reachEndM;
    }
    z.dir = Math.atan2(z.dirY, z.dirX);
    if (nowS >= z.endS) {
      this.pool.active[slot] = 0; // older than its life (a woken tab): never drawn
      this.pool.count--;
      z.id = -1;
    } else this.place(z, nowS);
    this.relist();
    return true;
  }

  /** Story 15.5: I joined or came back: these zones burned at `atS`, and no others. */
  private burning(zones: readonly LiveMolotov[], atS: number, nowS: number): void {
    clearAreas(this.pool);
    for (const z of this.slots) z.id = -1;
    for (const l of zones) {
      const cone = molotovConeAt(this.balance, l.item);
      const endS = atS + l.leftTicks * TICK_DT_S;
      if (!cone || endS <= nowS) continue;
      const slot = spawnArea(this.pool, this.capacity, AREA_KIND.FIRE, l.zoneId, l.x, l.y, cone.boundU + cone.boundR, Math.max(1, l.leftTicks), this.born++);
      if (slot < 0) continue;
      const z = this.slots[slot] as MolotovZoneDraw;
      z.x = l.x;
      z.y = l.y;
      z.id = l.zoneId;
      z.item = l.item;
      z.cone = cone;
      z.startS = atS - l.ageTicks * TICK_DT_S;
      z.endS = endS;
      z.fadeS = MOLOTOV_FADE_S;
      z.dirX = l.dirX;
      z.dirY = l.dirY;
      z.clipM = l.clipM;
      z.dir = Math.atan2(l.dirY, l.dirX);
      this.place(z, nowS);
    }
    this.relist();
  }

  /** Ends zones whose life is over and sets every live zone's growth and light at `nowS` (call every frame). */
  update(nowS: number): void {
    let changed = false;
    for (let i = 0; i < this.capacity; i++) {
      if (this.pool.active[i] !== 1) continue;
      const z = this.slots[i] as MolotovZoneDraw;
      if (nowS >= z.endS) {
        this.place(z, z.endS);
        this.pushEnded(z);
        this.pool.active[i] = 0;
        this.pool.count--;
        z.id = -1;
        changed = true;
      } else this.place(z, nowS);
    }
    if (changed) this.relist();
  }

  clear(): void {
    clearAreas(this.pool);
    for (const z of this.slots) z.id = -1;
    this.launchOn.fill(0);
    this.endedN = 0;
    this.clears++;
    this.relist();
  }

  /** The zones that ended since the last call (valid until the next `handle` / `update`); `out` gets them. */
  takeEnded(out: MolotovZoneDraw[]): number {
    const n = this.endedN;
    out.length = 0;
    for (let i = 0; i < n; i++) out.push(this.endedRing[i] as MolotovZoneDraw);
    this.endedN = 0;
    return n;
  }

  /** Live zone ids (tests: the client holds the server's zones). */
  ids(out: number[]): number[] {
    out.length = 0;
    for (const z of this.live) out.push(z.id);
    return out;
  }

  /** The drawn envelope (0–1) of a zone at `nowS` (the last 0.6 s fade). */
  static envelope(z: Readonly<MolotovZoneDraw>, nowS: number): number {
    const left = z.endS - nowS;
    return left <= 0 ? 0 : left >= z.fadeS ? 1 : left / z.fadeS;
  }

  /** The growth scale of a zone at `nowS` (its age in ticks, fractional between ticks; the sim's at each tick). */
  static scaleAt(z: Readonly<MolotovZoneDraw>, nowS: number): number {
    return z.cone ? coneScaleAt(z.cone, Math.max(0, nowS - z.startS) / TICK_DT_S) : 1;
  }

  /**
   * The zone's growth and light at `nowS`. Review L (2026-11-28): the clip is fixed in metres while the shape grows,
   * so at scale k the drawn teardrop is the full-size one cut at clip / k, then scaled by k: the centroid is read for
   * THAT cut (an O(1) table per shape), and the half length is (min(reach, clip / k) + r0) / 2, both × k.
   */
  private place(z: MolotovZoneDraw, nowS: number): void {
    const k = MolotovFires.scaleAt(z, nowS);
    z.k = k;
    const c = z.cone;
    if (!c) return;
    const cut = Math.min(c.reachEndM, z.clipM / k);
    const cu = centroidAt(c, cut);
    z.lightX = z.x + z.dirX * cu * k;
    z.lightY = z.y + z.dirY * cu * k;
    z.lightR = Math.max(0.1, ((cut + c.r0) / 2) * k);
  }

  private pushEnded(z: Readonly<MolotovZoneDraw>): void {
    if (this.endedN >= this.endedRing.length) return; // more than two caps' worth in one frame: the oldest marks are skipped
    copyZone(z, this.endedRing[this.endedN++] as MolotovZoneDraw);
  }

  private relist(): void {
    this.live.length = 0;
    for (let i = 0; i < this.capacity; i++) if (this.pool.active[i] === 1) this.live.push(this.slots[i] as MolotovZoneDraw);
    this.version++;
  }
}

/**
 * AC 14: per cone shape (once, cached), the full-size teardrop's area by column along the throw, as prefix sums
 * (cells of CENTROID_STEP_M², counted and summed by u): the centroid of the shape cut at u ≤ cut is then
 * sumU[i] / count[i] for the cut's column, in O(1) with no allocation.
 */
interface CentroidTable {
  readonly u0: number;
  readonly count: Float64Array;
  readonly sumU: Float64Array;
}
const centroidTables = new WeakMap<MolotovConeShape, CentroidTable>();

function centroidTable(s: MolotovConeShape): CentroidTable {
  let t = centroidTables.get(s);
  if (t) return t;
  const u0 = -s.r0;
  const cols = Math.ceil((s.reachEndM - u0) / CENTROID_STEP_M) + 1;
  const count = new Float64Array(cols);
  const sumU = new Float64Array(cols);
  let n = 0;
  let su = 0;
  for (let i = 0; i < cols; i++) {
    const u = u0 + (i + 0.5) * CENTROID_STEP_M; // the column's middle
    for (let v = -s.r1 + CENTROID_STEP_M / 2; v < s.r1; v += CENTROID_STEP_M) {
      if (sdConeFull(s, u, v) < 0) {
        n++;
        su += u;
      }
    }
    count[i] = n;
    sumU[i] = su;
  }
  t = { u0, count, sumU };
  centroidTables.set(s, t);
  return t;
}

/** The centroid (m along the throw) of the full-size teardrop cut at u ≤ `cut` (≥ −r0: at least the first column). */
export function centroidAt(s: MolotovConeShape, cut: number): number {
  const t = centroidTable(s);
  const i = Math.max(0, Math.min(t.count.length - 1, Math.floor((cut - t.u0) / CENTROID_STEP_M) - 1));
  const n = t.count[i] as number;
  return n > 0 ? (t.sumU[i] as number) / n : 0;
}
