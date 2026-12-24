import { AMBER_HEX, FX_COIL_AMBER, FX_COIL_WHITE, FX_HALO, FX_LAMP_AMBER, FX_LAMP_LAMPW, FX_LAMP_WHITE, FX_PANELS, LAMPW_HEX, LAMP_R } from "./city/objectiveFx";
import { COIL, DX, DY, MARKS } from "./city/objectiveDraw";
import { HELD_U, c01, lerp, type ObjectiveCode, type ObjectiveLook, type ObjectiveParts } from "./objectivePlan";

/**
 * Story 14.5: a side objective's light, as sprites: the halos it throws on the ground (`poolLights`, under the ring) and its lamps
 * and bloom (`lampLights`, over the prop), all additive, with the approved plan's places, sizes and strengths
 * (`docs/art/14-5/src/{takes,generators}.ts › pool, glow`; `models.ts › drawPool, drawGlow`). Pure; nothing allocated per frame.
 */
export interface Light {
  frame: string;
  x: number;
  y: number;
  /** Scale of the frame (1 = the size it was drawn at), across and down. */
  sx: number;
  sy: number;
  tint: number;
  alpha: number;
  /** Above survivors and zombies (the lamp on the radio case's aerial). */
  over: boolean;
}
export const MAX_LIGHTS = 20;
export class LightList {
  n = 0;
  readonly lights: readonly Light[] = Array.from({ length: MAX_LIGHTS }, () => ({ frame: "", x: 0, y: 0, sx: 1, sy: 1, tint: 0xffffff, alpha: 0, over: false }));
  add(frame: string, x: number, y: number, alpha: number, scale = 1, tint = 0xffffff): Light | null {
    if (alpha <= 0.004 || this.n >= MAX_LIGHTS) return null;
    const l = this.lights[this.n++] as Light;
    l.frame = frame;
    l.x = x;
    l.y = y;
    l.sx = l.sy = scale;
    l.tint = tint;
    l.alpha = Math.min(1, alpha);
    l.over = false;
    return l;
  }
}

/** x, y, radius (m), strength. */
type Halo = readonly [number, number, number, number];
/** The light on the ground: idle, being held, done. */
export const POOLS: Readonly<Record<ObjectiveCode, readonly [readonly Halo[], readonly Halo[], readonly Halo[]]>> = {
  "GN-E": [[[-1.96, -0.8, 1.6, 0.2]], [[-0.4, 0, 2.9, 0.36]], [[-0.2, 0, 3.3, 0.55]]],
  "AT-A": [[[0.98, -1.2, 1.1, 0.22], [0.98, 1.2, 1.1, 0.22]], [[0.98, -1.3, 1.5, 0.35], [-3.4, -0.9, 1, 0.35], [0.98, 1.3, 1.5, 0.35], [-3.4, 0.9, 1, 0.35]], [[-1.6, 0, 2.6, 0.4]]],
  "AT-B": [[[1.7, -0.9, 1.3, 0.2]], [[1.7, 0, 2.2, 0.4], [-2.6, 0, 1.6, 0.4]], [[-2.7, 0, 1.9, 0.6]]],
  "RD-A": [[[0.9, -0.2, 1.1, 0.2]], [[0.2, 0.1, 2, 0.42]], [[0.1, 0.8, 2.5, 0.42]]],
  "RD-B": [[[-0.8, 0.2, 1.1, 0.2]], [[-0.5, 0.1, 2, 0.42]], MARKS.map(([x, y]) => [x, y, 1.1, 0.5] as const)],
};
/** The plan's page draws the light on the ground at this strength. */
const POOL_K = 0.8;
/** The bloom of the finished props. */
const DONE_HALOS: Readonly<Record<ObjectiveCode, readonly Halo[]>> = {
  "GN-E": [[-0.3, 0, 2.2, 0.2]],
  "AT-A": [[-0.9, 0, 2, 0.42], [-2.3, 0, 1.4, 0.25]],
  "AT-B": [[-2.6, 0.05, 1.5, 0.5]],
  "RD-A": [[0, 1.3, 1.5, 0.28]],
  "RD-B": [],
};
const halos = (l: LightList, list: readonly Halo[], k: number, tint: number): void => {
  for (let i = 0; i < list.length; i++) {
    const [x, y, r, a] = list[i] as Halo;
    l.add(FX_HALO, x, y, a * k, r, tint);
  }
};
const lampAt = (l: LightList, frame: string, x: number, y: number, r: number, k: number): Light | null => l.add(frame, x, y, k, r / LAMP_R);
/** How far the held light has grown from the idle one. */
const grownAt = (c: ObjectiveCode, u: number): number => (c === "GN-E" || c === "AT-B" ? c01(u / HELD_U[c]) : c01(0.4 + (0.6 * u) / HELD_U[c]));

export function poolLights(l: LightList, c: ObjectiveCode, s: Readonly<ObjectiveLook>): LightList {
  l.n = 0;
  const [idle, held, done] = POOLS[c];
  const grown = grownAt(c, s.u);
  halos(l, idle, s.beacon * (1 - s.work * grown) * POOL_K, AMBER_HEX);
  halos(l, held, s.work * grown * POOL_K, AMBER_HEX);
  halos(l, done, s.white * POOL_K, LAMPW_HEX);
  return l;
}
export function lampLights(l: LightList, c: ObjectiveCode, P: Readonly<ObjectiveParts>, s: Readonly<ObjectiveLook>): LightList {
  l.n = 0;
  const { beacon, work, white, u } = s;
  if (c === "GN-E") {
    lampAt(l, FX_LAMP_AMBER, -1.96, -0.78, 0.08, beacon);
    for (let i = 0; i < 3; i++) l.add(FX_COIL_AMBER, COIL[i] as number, 0, work * (P.coils[i] as number));
    for (let i = 0; i < 3; i++) l.add(FX_COIL_WHITE, COIL[i] as number, 0, white);
  } else if (c === "AT-A") {
    for (let k = -1; k <= 1; k += 2) {
      lampAt(l, FX_LAMP_AMBER, 0.98, k * 0.86, lerp(0.075, 0.085, work), beacon);
      lampAt(l, FX_LAMP_AMBER, -3.32, k * 0.95, 0.06, work);
      lampAt(l, FX_LAMP_LAMPW, 0.7, k * 0.5, 0.07, white); // the bed's load lamps, on the cab's back
    }
    l.add(FX_HALO, -2.3, 0, 0.3 * work * c01(u / HELD_U[c]), 1.5, AMBER_HEX);
  } else if (c === "AT-B") {
    l.add(FX_PANELS.policeBar[0], 1.7, -0.52, beacon);
    l.add(FX_PANELS.policeBar[0], 1.7, 0.52, work);
    l.add(FX_HALO, -2.4, 0, 0.35 * work * P.doors, 1.1, AMBER_HEX);
    l.add(FX_PANELS.policeBed[0], -2, 0, white);
  } else if (c === "RD-A") {
    lampAt(l, FX_LAMP_AMBER, DX, DY, lerp(0.055, 0.075, work), beacon);
    l.add(FX_PANELS.setDim[0], -0.22, -0.24, 0.22 * work * (1 - P.dish)); // the bar takes its place, it doesn't add to it
    if (P.dish > 0) {
      // the set's bar: as long as the dish has turned
      const bar = l.add(FX_PANELS.setBar[0], -0.36 + 0.14 * P.dish, -0.24, work);
      if (bar) bar.sx = P.dish;
    }
    lampAt(l, FX_LAMP_AMBER, 0.31, -0.36, 0.07, work);
    l.add(FX_PANELS.setDone[0], -0.22, -0.24, white);
    lampAt(l, FX_LAMP_LAMPW, 0.31, -0.36, 0.07, white);
  } else {
    lampAt(l, FX_LAMP_AMBER, -0.5, 0, lerp(0.055, 0.07, work), beacon);
    l.add(FX_PANELS.caseOn[0], -0.97, 0.01, work);
    for (let i = 0; i < 4; i++) {
      const [x, y] = MARKS[i] as readonly [number, number];
      lampAt(l, FX_LAMP_AMBER, x, y, 0.1, work * c01((P.lamps[i] as number) * 8 - 7));
      lampAt(l, FX_LAMP_WHITE, x, y, 0.1, white);
    }
    l.add(FX_PANELS.caseDone[0], -0.97, 0.01, white);
    const mast = lampAt(l, FX_LAMP_AMBER, 0.86, 0.1, 0.065, work * P.swing);
    if (mast) mast.over = true;
  }
  halos(l, DONE_HALOS[c], white, LAMPW_HEX);
  return l;
}
