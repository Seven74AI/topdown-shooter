import type { Rng } from "../../core/rng";
import type { CityBuilder } from "./cityBuilder";
import { rectH, rectW, type Rect } from "./streetPlan";

/** Side of a block. */
export type Side = "n" | "e" | "s" | "w";

/**
 * Story 11.4: a landmark recipe builds a landmark on any block that `fits`, with its own stage events.
 * `back` = the side its main building stands against (away from the street it opens to).
 */
export interface LandmarkRecipe {
  readonly name: string;
  readonly fits: (lot: Rect, back: Side) => boolean;
  readonly build: (b: CityBuilder, rng: Rng, lot: Rect, back: Side) => void;
}

/** Smallest lot (half metres): 10 m along the kiosk's wall, 12 m away from it (a 4 m kiosk + 8 m of forecourt). */
const MIN_LEN = 20;
const MIN_DEPTH = 24;
const lotLen = (r: Rect, back: Side): number => (back === "n" || back === "s" ? rectW(r) : rectH(r));
const lotDepth = (r: Rect, back: Side): number => (back === "n" || back === "s" ? rectH(r) : rectW(r));

/**
 * The gas station: a kiosk against the back, 2–4 pumps under a canopy in the middle of the forecourt,
 * and a `gas_leak` zone from stage 2 whose centre (where Story 6.9 puts the tank) is free of pumps.
 */
export const GAS_STATION: LandmarkRecipe = {
  name: "gas_station",
  fits: (lot, back) => lotLen(lot, back) >= MIN_LEN && lotDepth(lot, back) >= MIN_DEPTH,
  build(b, rng, lot, back) {
    const alongX = back === "n" || back === "s";
    const len = lotLen(lot, back);
    const depth = lotDepth(lot, back);
    /** (a: along the back wall, d: away from it) → map. */
    const at = (a0: number, d0: number, a1: number, d1: number): Rect => {
      const near = back === "n" || back === "w";
      const e0 = near ? d0 : depth - d1;
      const e1 = near ? d1 : depth - d0;
      return alongX ? { x0: lot.x0 + a0, y0: lot.y0 + e0, x1: lot.x0 + a1, y1: lot.y0 + e1 } : { x0: lot.x0 + e0, y0: lot.y0 + a0, x1: lot.x0 + e1, y1: lot.y0 + a1 };
    };
    const kd = depth < 28 ? 8 : rng.int(8, 10);
    const kl = rng.int(12, 16);
    const left = rng.int(0, 1) === 0;
    b.solid("gas_kiosk", left ? at(0, 0, kl, kd) : at(len - kl, 0, len, kd), true);
    const ca = len >> 1;
    const cd = kd + ((depth - kd) >> 1);
    const pumps = rng.int(2, 4);
    // Columns along the wall: one for 2 pumps, two for 3–4. Rows 1.5 m either side of the tank spot.
    const cols = pumps === 2 ? [0] : [-6, 6];
    let n = 0;
    for (const c of cols)
      for (const row of [-5, 3]) {
        if (n >= pumps) continue;
        b.solid(`gas_pump_${"abcd"[n] as string}`, at(ca + c - 2, cd + row, ca + c + 2, cd + row + 2));
        n++;
      }
    const half = pumps === 2 ? 6 : 10;
    b.prop(1, "gas_forecourt", lot, "forecourt", "stage1_ground");
    b.prop(1, "gas_canopy", at(ca - half, cd - 7, ca + half, cd + 7), "canopy", "stage1_ground");
    b.hazard("gas_leak_zone", at(ca - half, cd - 7, ca + half, cd + 7), "gas_leak", 2);
  },
};
