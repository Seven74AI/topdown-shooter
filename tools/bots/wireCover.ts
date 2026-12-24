import { ZOMBIE_TYPES, buildingStats, footprint, headingToRad, isWindupState, segmentBoxEntryT, stateOfTypeState, typeOfTypeState, wayRoundShield, type Balance, type BotView, type Box } from "@topdown/shared";

/**
 * Investigation cut-test-stall-2026-11-25 (docs/investigations/cut-test-stall-2026-11-25.md): the cover a
 * bot can know over the wire. Barricades stop bullets (designer 2026-11-23) but not Spitter acid, so a
 * Spitter holds its spot behind one forever; a bot that fires at the nearest zombie through it never
 * ends the wave. `tools/bots` sees every building in the room state, so it knows the barricade lines
 * (`bulletBlockT`'s building tier) and the shared policy can aim at a clear zombie or strafe (rule 2c).
 * Map walls and cars are not modelled here: they stop acid too (`shotLineClear`), so no Spitter stands
 * off behind one, and the policy's old aim-at-the-nearest behaviour is kept for them. NOT game code.
 */

/** A placed building as the room state carries it (`BuildingStateView`'s fields used here). */
export interface WireBuilding {
  readonly type: string;
  readonly gx: number;
  readonly gy: number;
  readonly rot: number;
}

/** Refills `out` with the footprints of the buildings that stop bullets; returns how many (boxes are reused). */
export function bulletBoxes(balance: Balance, buildings: Iterable<WireBuilding>, out: Box[]): number {
  let n = 0;
  for (const b of buildings) {
    const stats = buildingStats(balance, b.type);
    if (!stats?.stopsBullets) continue;
    const box = out[n] ?? (out[n] = { minX: 0, minY: 0, maxX: 0, maxY: 0 });
    footprint(stats, b.gx, b.gy, b.rot, box);
    n++;
  }
  return n;
}

/** No bullet-stopping building between (x0, y0) and (x1, y1) (`bulletBlockT`'s building tier). */
export function wireLineClear(boxes: readonly Box[], count: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  for (let i = 0; i < count; i++) {
    const b = boxes[i] as Box;
    if (Math.max(x0, x1) < b.minX || Math.min(x0, x1) > b.maxX || Math.max(y0, y1) < b.minY || Math.min(y0, y1) > b.maxY) continue;
    if (segmentBoxEntryT(x0, y0, dx, dy, b.minX, b.minY, b.maxX, b.maxY) >= 0) return false;
  }
  return true;
}

/** Stories 14.3 / 14.4: what the horde frame says about each zombie besides its place. */
export interface WireHorde {
  readonly xs: ArrayLike<number>;
  readonly ys: ArrayLike<number>;
  readonly headings: ArrayLike<number>;
  readonly typeStates: ArrayLike<number>;
}
export interface WireLooks {
  readonly balance: Balance;
  readonly horde: WireHorde;
  /** I hold a gun (a shield stops only bullets). */
  readonly gun: boolean;
}
const typeStats = (balance: Balance, ts: number) => balance.zombies.types[ZOMBIE_TYPES[typeOfTypeState(ts)] as string];

/** Story 14.3: record `i` is a warning Screamer. */
const wireWarns = (balance: Balance, h: WireHorde, i: number): boolean => isWindupState(stateOfTypeState(h.typeStates[i] as number)) && typeStats(balance, h.typeStates[i] as number)?.scream !== undefined;

/** Story 14.4: `wayRoundShield` for record `i` (0: no shield, or already past it). */
export function wireShieldSide(balance: Balance, h: WireHorde, i: number, px: number, py: number, marginDeg: number): number {
  const shield = typeStats(balance, h.typeStates[i] as number)?.shield;
  return shield ? wayRoundShield(shield.arcDeg, headingToRad(h.headings[i] as number), h.xs[i] as number, h.ys[i] as number, px, py, marginDeg) : 0;
}

/**
 * Fills `view.shotZombie` like `botViewFromWorld` does (the nearest zombie within my range with a clear
 * bullet line; any, for a launcher; with `looks`: a warning Screamer first, no shield held toward me) from the horde positions, and sets `knowsCover`. `view.self` must be filled.
 */
export function fillWireShot(view: BotView, xs: ArrayLike<number>, ys: ArrayLike<number>, count: number, boxes: readonly Box[], boxCount: number, looks: WireLooks | null = null): void {
  const me = view.self;
  view.knowsCover = true;
  view.shotZombie = null;
  const lobs = me.lobRangeM > 0;
  const range2 = me.rangeM * me.rangeM;
  let best = range2;
  for (let i = 0; i < count; i++) {
    const zx = xs[i] as number;
    const zy = ys[i] as number;
    const d2 = (zx - me.x) * (zx - me.x) + (zy - me.y) * (zy - me.y);
    if (d2 > range2) continue;
    const warns = looks !== null && wireWarns(looks.balance, looks.horde, i);
    const rank = warns ? -1 : d2;
    if (rank > best || (view.shotZombie !== null && rank === best)) continue;
    if (looks !== null && looks.gun && wireShieldSide(looks.balance, looks.horde, i, me.x, me.y, 0) !== 0) continue;
    if (!lobs && !wireLineClear(boxes, boxCount, me.x, me.y, zx, zy)) continue;
    best = rank;
    view.shot.x = zx;
    view.shot.y = zy;
    view.shot.distM = Math.sqrt(d2);
    view.shotZombie = view.shot;
  }
}
