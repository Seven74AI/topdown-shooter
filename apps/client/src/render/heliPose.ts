import { evacPadPoint, type DistrictMap } from "@topdown/shared";

/** Story 6.11 (AC 9): the helicopter's pose over time, pure (no Phaser): `HeliView` draws it. */
/** The descent (= `waves.json › evac.descendS`: the sim boards nobody before it ends; a test keeps them equal). */
export const DESCEND_S = 2;
export const LIFT_S = 2;
/** Story 6.11's Extract climb (4 s). Story 12.2: the fly-out is `evac.flyOutS` long (`heliPose`'s `flyS`), toward the east edge. */
export const EXTRACT_FLY_S = 4;
/** The rotor's spin (rad/s; the look page's 14). */
export const ROTOR_RAD_S = 14;
/**
 * Searchlight sweep frequency (Hz) and its pool radius (m). Story 9.2 (Q7): one sweep every 2 s as the name says
 * (`sin(2π × 0.5 × t)`); Story 6.11 used it as rad/s (one sweep every 12.6 s).
 */
export const BEAM_SWEEP_HZ = 0.5;
export const BEAM_R_M = 3.2;
/** Extract climb: +9 m east, −11 m north, × 1.7 bigger (closer to the camera), as the dawn card draws it. */
const EXTRACT_DX_M = 9;
const EXTRACT_DY_M = -11;
const EXTRACT_GROW = 0.7;
/** Descent: starts this much bigger (high above) and fades in. */
const DESCEND_GROW = 0.8;

export type HeliPhase = "gone" | "descending" | "landed" | "lifting" | "extracting";

export interface HeliPose {
  phase: HeliPhase;
  /** Offset from the pad centre (m), scale (1 = on the pad) and alpha. */
  dx: number;
  dy: number;
  scale: number;
  alpha: number;
}

const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/**
 * Pure: the helicopter at `nowS` given when the vote opened and when (and how) it left (−1 = not yet).
 * The descent always starts at `openedAtS`; a phone that wakes late sees it landed (no replay).
 * Story 12.2: an Extract leaves at the lift-off (`run.lifted` / `liftedAtTick`) and flies out over `flyS` s,
 * `flyDxM` m east (to past the map's east edge), climbing north a little and growing (closer to the camera).
 */
export function heliPose(nowS: number, openedAtS: number, leftAtS: number, extract: boolean, out: HeliPose, flyS = EXTRACT_FLY_S, flyDxM = EXTRACT_DX_M): HeliPose {
  out.dx = 0;
  out.dy = 0;
  out.scale = 1;
  out.alpha = 1;
  if (openedAtS < 0) {
    out.phase = "gone";
    out.alpha = 0;
    return out;
  }
  if (leftAtS >= 0 && nowS >= leftAtS) {
    const t = nowS - leftAtS;
    const len = extract ? flyS : LIFT_S;
    if (t >= len) {
      out.phase = "gone";
      out.alpha = 0;
      return out;
    }
    const u = smooth(t / len);
    if (extract) {
      out.phase = "extracting";
      out.dx = flyDxM * u;
      out.dy = EXTRACT_DY_M * u;
      out.scale = 1 + EXTRACT_GROW * u;
      out.alpha = 1 - Math.max(0, (u - 0.6) / 0.4);
    } else {
      out.phase = "lifting";
      out.scale = 1 + DESCEND_GROW * u;
      out.alpha = 1 - u;
    }
    return out;
  }
  const t = nowS - openedAtS;
  if (t < DESCEND_S) {
    const u = smooth(t / DESCEND_S);
    out.phase = "descending";
    out.scale = 1 + DESCEND_GROW * (1 - u);
    out.alpha = Math.min(1, u * 2);
    return out;
  }
  out.phase = "landed";
  return out;
}

/** The pad centre: the map's `evac_pad` event spot (6.8's `events` layer), else the map centre. */
export function evacPadOf(map: Readonly<DistrictMap>): { x: number; y: number } {
  return evacPadPoint(map, { x: 0, y: 0 }); // Story 12.2: the same point the sim walks the survivors to
}

/** Story 12.2: the fly-out's east run, from the pad to this far past the map's east edge (the body is off screen). */
export const FLY_OUT_PAST_EDGE_M = 6;
export const flyOutDxM = (map: Readonly<DistrictMap>, padX: number): number => Math.max(EXTRACT_DX_M, map.widthM - padX + FLY_OUT_PAST_EDGE_M);


/**
 * Story 9.2 (Q8, Q10, LS-A, from the approved page `docs/art/9-2/src/heli.ts › YAW`, `LS_NUM`): the helicopter faces
 * where it goes and its searchlight comes from the pod under the nose. 12.2's path and timing are `heliPose`'s, unchanged.
 * - heading (screen angle of the nose; π = west, the pad heading: the door faces south): the descent settles 200° →
 *   180°; an Extract lift-off turns right (through north, away from the door side) onto the exit track
 *   atan2(EXTRACT_DY_M, flyDx) over `turnS`, then flies nose first; a Stay lift-off keeps 180°;
 * - bank into the turn: `bankK` s per rad/s of yaw rate, ≤ `bankMaxDeg`.
 */
export const HELI_YAW = { approachDeg: 200, padDeg: 180, turnS: 1.4, bankK: 0.06, bankMaxDeg: 12 } as const;
/**
 * The searchlight (Q10, LS-A, Q5): flying, it sweeps ±`sweepDeg` round the heading, pool `reachM` out (r `BEAM_R_M`);
 * on the pad it eases (over the last `easeInS` of the descent) to a steady `doorR` pool on the boarding area outside the
 * door (`door` m from the hub, nose west), back to the sweep over `liftS` at lift-off; off in the Extract fly-out.
 * The pool's alpha (`poolA`, × 1.25 for the small pad pool) and the beam cone's near alpha (`coneA`, rain only).
 */
export const HELI_LIGHT = { sweepDeg: 40, reachM: 6, doorR: 1.5, door: { x: -0.4, y: 2.4 }, easeInS: 0.5, liftS: 0.5, poolA: 0.35, smallPoolK: 1.25, coneA: 0.07 } as const;

const D2R = Math.PI / 180;
const smD = (t: number): number => (t < 0 || t > 1 ? 0 : 6 * t * (1 - t));

export interface HeliFacing {
  /** The nose's screen angle (rad) and its rate (rad/s). */
  yaw: number;
  rate: number;
  /** Bank (rad, signed with the turn). */
  bank: number;
}

/** Pure: the heading at `nowS` (same inputs as `heliPose`; `flyDxM`: the fly-out's east run). */
export function heliFacing(nowS: number, openedAtS: number, leftAtS: number, extract: boolean, flyDxM: number, out: HeliFacing): HeliFacing {
  const pad = HELI_YAW.padDeg * D2R;
  out.yaw = pad;
  out.rate = 0;
  if (openedAtS >= 0 && (leftAtS < 0 || nowS < leftAtS)) {
    const t = nowS - openedAtS;
    if (t < DESCEND_S) {
      const a = HELI_YAW.approachDeg * D2R;
      out.yaw = a + (pad - a) * smooth(t / DESCEND_S);
      out.rate = ((pad - a) * smD(t / DESCEND_S)) / DESCEND_S;
    }
  } else if (openedAtS >= 0 && extract) {
    let target = Math.atan2(EXTRACT_DY_M, flyDxM);
    while (target < pad) target += Math.PI * 2; // turn right: increasing screen angle, via north
    const u = (nowS - leftAtS) / HELI_YAW.turnS;
    out.yaw = pad + (target - pad) * smooth(u);
    out.rate = ((target - pad) * smD(u)) / HELI_YAW.turnS;
  }
  const max = HELI_YAW.bankMaxDeg * D2R;
  out.bank = Math.max(-max, Math.min(max, out.rate * HELI_YAW.bankK));
  return out;
}

export interface HeliLight {
  on: boolean;
  /** The pool centre (m from the pad centre), its radius (m) and its alpha (0–1, before the body's alpha). */
  x: number;
  y: number;
  r: number;
  a: number;
}

/** Rotates (x, y) by `a`. */
const rotX = (x: number, y: number, a: number): number => x * Math.cos(a) - y * Math.sin(a);
const rotY = (x: number, y: number, a: number): number => x * Math.sin(a) + y * Math.cos(a);

/** Pure: the searchlight's pool at `nowS` for a pose and heading (offsets from the pad centre). */
export function heliLight(nowS: number, openedAtS: number, leftAtS: number, pose: Readonly<HeliPose>, yaw: number, out: HeliLight): HeliLight {
  out.on = pose.phase !== "gone" && pose.phase !== "extracting";
  const sweep = yaw + Math.sin(nowS * 2 * Math.PI * BEAM_SWEEP_HZ) * HELI_LIGHT.sweepDeg * D2R;
  const fx = pose.dx + Math.cos(sweep) * HELI_LIGHT.reachM;
  const fy = pose.dy + Math.sin(sweep) * HELI_LIGHT.reachM;
  // 0 flying … 1 settled on the pad (LS-A)
  let k = 0;
  if (openedAtS >= 0) {
    const t = nowS - openedAtS;
    if (leftAtS >= 0 && nowS >= leftAtS) k = 1 - smooth((nowS - leftAtS) / HELI_LIGHT.liftS);
    else if (t >= DESCEND_S - HELI_LIGHT.easeInS) k = smooth((t - (DESCEND_S - HELI_LIGHT.easeInS)) / HELI_LIGHT.easeInS);
  }
  const a = yaw - Math.PI;
  const dx = pose.dx + rotX(HELI_LIGHT.door.x, HELI_LIGHT.door.y, a);
  const dy = pose.dy + rotY(HELI_LIGHT.door.x, HELI_LIGHT.door.y, a);
  out.x = fx + (dx - fx) * k;
  out.y = fy + (dy - fy) * k;
  out.r = BEAM_R_M + (HELI_LIGHT.doorR - BEAM_R_M) * k;
  out.a = HELI_LIGHT.poolA * (out.r < 2.5 ? HELI_LIGHT.smallPoolK : 1);
  return out;
}

/** A point of the body (m from the hub, nose west) at heading `yaw` and scale: its offset from the hub. */
export function bodyPointX(x: number, y: number, yaw: number, scale: number): number {
  return rotX(x, y, yaw - Math.PI) * scale;
}
export function bodyPointY(x: number, y: number, yaw: number, scale: number): number {
  return rotY(x, y, yaw - Math.PI) * scale;
}
