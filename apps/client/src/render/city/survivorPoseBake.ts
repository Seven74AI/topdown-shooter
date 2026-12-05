/**
 * Story 9.3 (BK-A): one pose group's bake. A group is a player's base (torso with / without pack, head, the downed set),
 * one family's arms pictures, or the shared kit (weapons, items, tanks, shoe). Each picture is drawn at the characters'
 * density (34 px per radius, ss 2: exactly 9.13's `charBakeSteps`), relit, then CROPPED to its drawn box: it keeps its
 * pivot (the body centre / the weapon's frame origin) as an offset, so the view turns it round the right point. Pure:
 * no Phaser, no DOM (the bake worker runs it; the main-thread fallback too).
 */
import { freeCanvas } from "./canvasRecycle";
import { BODY_SEED, CHAR_PX_PER_R, charBakeSteps, frameSide, type G } from "./charactersFrames";
import { CHAR_EXTENT_R } from "./spriteArt";
import type { MakeCanvas } from "./relight";
import type { ResolvedLook } from "./survivorLook";
import { SHEEN_STEPS, sheenSide } from "./charRelight";
import {
  DOWN_KEY_IDS,
  FAMILIES,
  ITEMS,
  KEYS,
  KIT_GLOWS,
  KIT_SAW_RUNNING,
  KIT_SHOE,
  KIT_TANKS,
  KIT_TORCH_NOCAN,
  POSE_DOWN_BODY,
  POSE_HEAD,
  POSE_TORSO_NOPACK,
  POSE_TORSO_PACK,
  POSE_WEAPONS,
  armsName,
  downArmsName,
  kitItem,
  kitWeapon,
  zGroups,
  type Family,
  type PoseGroup,
} from "./survivorPose";
import { drawPoseArms, drawPoseDownedBody, drawPoseHead, drawPoseItem, drawPoseShoe, drawPoseTanks, drawPoseTorso, drawPoseWeapon } from "./survivorPoseArt";

export type PoseBakeGroup = PoseGroup | "kit";
/** One picture of a group to draw: its name, its drawing, and which layers it keeps. */
export interface PoseArt {
  readonly name: string;
  readonly draw: (g: G, r: number) => void;
  readonly sheen: boolean;
  readonly glow: boolean;
}
/** The pictures of a group (for `look`; the kit has none), in bake order. */
export function poseArts(group: PoseBakeGroup, look: ResolvedLook | null): PoseArt[] {
  const out: PoseArt[] = [];
  const add = (name: string, draw: (g: G, r: number) => void, sheen = false, glow = false): void => {
    out.push({ name, draw, sheen, glow });
  };
  if (group === "kit") {
    for (const w of POSE_WEAPONS) add(kitWeapon(w), (g, r) => drawPoseWeapon(g, r, w), true, KIT_GLOWS.has(kitWeapon(w)));
    add(KIT_SAW_RUNNING, (g, r) => drawPoseWeapon(g, r, "chainsaw", { running: true }), true);
    add(KIT_TORCH_NOCAN, (g, r) => drawPoseWeapon(g, r, "gas_torch", { noCan: true }), true, true);
    add(KIT_TANKS, (g, r) => drawPoseTanks(g, r), true);
    add(KIT_SHOE, (g, r) => drawPoseShoe(g, r));
    for (const it of ITEMS) add(kitItem(it), (g, r) => drawPoseItem(g, r, it));
    return out;
  }
  const L = look as ResolvedLook;
  if (group === "base") {
    add(POSE_TORSO_PACK, (g, r) => drawPoseTorso(g, r, L, true), true);
    add(POSE_TORSO_NOPACK, (g, r) => drawPoseTorso(g, r, L, false), true);
    add(POSE_HEAD, (g, r) => drawPoseHead(g, r, L));
    add(POSE_DOWN_BODY, (g, r) => drawPoseDownedBody(g, r, L));
    for (const id of DOWN_KEY_IDS) add(downArmsName(id), (g, r) => drawPoseArms(g, r, L, "down", id, null));
    return out;
  }
  const fam: Family = group;
  for (const key of KEYS[fam]) for (const z of zGroups(fam, key.id)) add(armsName(fam, key.id, z), (g, r) => drawPoseArms(g, r, L, fam, key.id, z));
  return out;
}
export const isPoseGroup = (g: string): g is PoseBakeGroup => g === "kit" || g === "base" || (FAMILIES as readonly string[]).includes(g);

/** A baked picture, cropped: `ox`, `oy` = the pivot inside the crop (px). Sheen strip: `SHEEN_STEPS` pictures side by side. */
export interface PoseBaked<P> {
  readonly name: string;
  readonly ox: number;
  readonly oy: number;
  readonly base: P;
  readonly glow: P | null;
  readonly sheen: P | null;
  readonly w: number;
  readonly h: number;
  /** One sheen picture's size and pivot (px, at the sheen's half scale). */
  readonly sw: number;
  readonly sh: number;
  readonly sox: number;
  readonly soy: number;
}

/** The drawn box of a canvas (alpha > 0), grown by 1 px; null = empty. */
export function alphaBox(c: HTMLCanvasElement): { x: number; y: number; w: number; h: number } | null {
  const W = c.width;
  const H = c.height;
  const d = (c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D).getImageData(0, 0, W, H).data;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    for (let x = 0; x < W; x++) {
      if ((d[row + x * 4 + 3] as number) === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - 1);
  y0 = Math.max(0, y0 - 1);
  x1 = Math.min(W - 1, x1 + 1);
  y1 = Math.min(H - 1, y1 + 1);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function crop(src: HTMLCanvasElement, x: number, y: number, w: number, h: number, make: MakeCanvas): HTMLCanvasElement {
  const c = make(w, h);
  (c.getContext("2d") as CanvasRenderingContext2D).drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

/**
 * The bake of one group, resumable (yields work units like `charBakeSteps`). Canvases come from `make`; the caller
 * turns them into pixels (the worker) or keeps them (main-thread fallback).
 */
export function* poseGroupSteps(group: PoseBakeGroup, look: ResolvedLook | null, make: MakeCanvas): Generator<number, PoseBaked<HTMLCanvasElement>[], void> {
  const n = frameSide(CHAR_EXTENT_R.survivor);
  const out: PoseBaked<HTMLCanvasElement>[] = [];
  for (const a of poseArts(group, look)) {
    const r = yield* charBakeSteps(a.draw, CHAR_EXTENT_R.survivor, BODY_SEED, a.sheen, undefined, make);
    const bx = alphaBox(r.base) ?? { x: Math.floor(n / 2), y: Math.floor(n / 2), w: 1, h: 1 };
    const base = crop(r.base, bx.x, bx.y, bx.w, bx.h, make);
    const glow = a.glow && r.glow ? crop(r.glow, bx.x, bx.y, bx.w, bx.h, make) : null;
    let sheen: HTMLCanvasElement | null = null;
    let sw = 0;
    let sh = 0;
    let sox = 0;
    let soy = 0;
    if (a.sheen && r.sheen) {
      const side = sheenSide(n);
      const k = side / n;
      const sx = Math.floor(bx.x * k);
      const sy = Math.floor(bx.y * k);
      sw = Math.max(1, Math.min(side - sx, Math.ceil((bx.x + bx.w) * k) - sx));
      sh = Math.max(1, Math.min(side - sy, Math.ceil((bx.y + bx.h) * k) - sy));
      sox = n / 2 * k - sx;
      soy = n / 2 * k - sy;
      sheen = make(sw * SHEEN_STEPS, sh);
      const g = sheen.getContext("2d") as CanvasRenderingContext2D;
      for (let s = 0; s < SHEEN_STEPS; s++) g.drawImage(r.sheen, s * side + sx, sy, sw, sh, s * sw, 0, sw, sh);
    }
    freeCanvas(r.base);
    freeCanvas(r.glow);
    freeCanvas(r.sheen);
    out.push({ name: a.name, ox: n / 2 - bx.x, oy: n / 2 - bx.y, base, glow, sheen, w: bx.w, h: bx.h, sw, sh, sox, soy });
    yield bx.w * bx.h;
  }
  return out;
}
/** Picture density (px per radius) of the pose pictures: the view scales by radiusM / this. */
export const POSE_PX_PER_R = CHAR_PX_PER_R;
