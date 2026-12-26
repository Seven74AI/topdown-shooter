import { packAtlas, type FrameSpec } from "./atlasLayout";
import { ctx, withLootCanvas } from "./lootObjects";
import { groupShadow, renderGroup, type Group } from "./objectiveKit";
import { LIGHT_DIR } from "./palette";
import { NIGHT_DARKEN } from "./raisedLook";
import type { Make, SheetPicture, SheetSpec } from "./sheetBake";
import { TURRET_BOXES, TURRET_PX_PER_M, type PicBox } from "./turretBoxes";
import { STACK, layerGroups, partGlow, partGroups, type Hurt, type LayerId, type LookId, type PartId } from "./turretDraw";

/**
 * Story 14.6: the turrets' sheets. Small ones, so only what is in play is baked (`turretBake.ts`): per basic look the whole turret,
 * its two steps of damage and what an upgrade adds (bracket, cable); per smart part the whole one and its two steps of damage. The
 * foot is one picture; everything that turns has one per angle, lit there. Pure (no Phaser, no DOM): the worker, the main thread
 * and the tests share it.
 */
export const TURRET_ANGLES = 24;
export const TURRET_SHEET_MAX_PX = 1024;
export type TurretSheetCode = "a0" | "a1" | "a2" | "as" | "b0" | "b1" | "b2" | "bs" | "c0" | "c1" | "c2" | "d0" | "d1" | "d2";
export const TURRET_SHEETS: readonly TurretSheetCode[] = ["a0", "a1", "a2", "as", "b0", "b1", "b2", "bs", "c0", "c1", "c2", "d0", "d1", "d2"];
const BY_LOOK = [["a0", "a1", "a2"], ["b0", "b1", "b2"]] as const;
const BY_PART = [["c0", "c1", "c2"], ["d0", "d1", "d2"]] as const;
export const lookSheet = (look: LookId, hurt: Hurt): TurretSheetCode => BY_LOOK[look][hurt];
export const smartSheet = (look: LookId): TurretSheetCode => (look === 0 ? "as" : "bs");
export const partSheet = (part: PartId, hurt: Hurt): TurretSheetCode => BY_PART[part][hurt];

type SheetLayer = LayerId | "part" | "glow" | "halves";
/** What lies on each sheet. `halves`: the broken foot, left and right of its jagged break. A scratched part keeps the whole one's light. */
export function sheetLayers(code: TurretSheetCode): readonly SheetLayer[] {
  if (code[1] === "s") return ["arm", "cable"];
  if (code[0] === "c" || code[0] === "d") return code[1] === "1" ? ["part"] : ["part", "glow"];
  return code[1] === "0" ? ["base", "mount", "gun"] : code[1] === "1" ? ["base", "mount"] : ["base", "mount", "halves"];
}
const COUNT: Readonly<Record<SheetLayer, number>> = { base: 1, gun: TURRET_ANGLES, mount: TURRET_ANGLES, arm: TURRET_ANGLES, cable: TURRET_ANGLES, part: TURRET_ANGLES, glow: 1, halves: 2 };

/** One picture on its sheet. The turret's (or the part's) middle lies at (`ox`, `oy`) of it, as a share of its size: its origin. */
export interface TurretPic {
  readonly frame: string;
  readonly shade: null;
  readonly ox: number;
  readonly oy: number;
}
export interface TurretSheetSpec extends SheetSpec<TurretSheetCode> {
  readonly pics: ReadonlyMap<string, TurretPic>;
  /** The same pictures by layer and angle. */
  readonly layers: Readonly<Partial<Record<SheetLayer, readonly TurretPic[]>>>;
}
const boxesOf = (code: TurretSheetCode, layer: SheetLayer): readonly PicBox[] => TURRET_BOXES[code]?.[layer] ?? [];
const specs = new Map<TurretSheetCode, TurretSheetSpec>();
export function turretSheetSpec(code: TurretSheetCode): TurretSheetSpec {
  const had = specs.get(code);
  if (had) return had;
  const key = `turret_${code}`;
  const list: FrameSpec[] = [];
  const pics = new Map<string, TurretPic>();
  const layers: Partial<Record<SheetLayer, TurretPic[]>> = {};
  for (const layer of sheetLayers(code)) {
    layers[layer] = boxesOf(code, layer).map((b, i) => {
      const frame = `${key}_${layer}${i}`;
      const pic: TurretPic = { frame, shade: null, ox: -b[0] / b[2], oy: -b[1] / b[3] };
      list.push({ name: frame, w: b[2], h: b[3] });
      pics.set(`${layer}${i}`, pic);
      return pic;
    });
  }
  const layout = packAtlas(list, TURRET_SHEET_MAX_PX);
  const spec: TurretSheetSpec = { key, code, w: layout.width, h: layout.height, frames: new Map(layout.frames.map((f) => [f.name, f])), pics, layers };
  specs.set(code, spec);
  return spec;
}
export const turretPictureNames = (code: TurretSheetCode): string[] => sheetLayers(code).flatMap((l) => Array.from({ length: COUNT[l] }, (_, i) => `${l}${i}`));

/* ------------------------------------------------------------------ one picture */

/** Each step of damage a little darker. */
const WEAR = 0.06;
const JAG: readonly (readonly [number, number])[] = [[0.03, -1.2], [0.03, -0.32], [-0.05, -0.2], [0.05, -0.06], [-0.04, 0.1], [0.04, 0.24], [-0.02, 0.36], [-0.02, 1.2]];
function groupsOf(code: TurretSheetCode, layer: SheetLayer, i: number): readonly Group[] {
  const a = (i / TURRET_ANGLES) * Math.PI * 2;
  const h = (code[1] === "s" ? 0 : Number(code[1])) as Hurt;
  if (layer === "part") return partGroups(code[0] === "c" ? 0 : 1, a, h);
  const look = code[0] === "a" ? 0 : 1;
  return layerGroups(look, layer === "halves" ? "base" : (layer as LayerId), layer === "base" || layer === "halves" ? 0 : a, h);
}
const splitName = (name: string): readonly [SheetLayer, number] => {
  const m = /^([a-z]+)(\d+)$/.exec(name) as RegExpExecArray;
  return [m[1] as SheetLayer, Number(m[2])];
};
/** Bakes picture `name` of sheet `code`, the size of its frame, in short steps. `box`: another frame (the tests measure with a big one). */
export function* turretPictureSteps(code: TurretSheetCode, name: string, make: Make, done?: (c: HTMLCanvasElement) => void, box?: PicBox): Generator<void, SheetPicture, void> {
  const [layer, i] = splitName(name);
  const b = box ?? boxesOf(code, layer)[i];
  if (!b) throw new Error(`no picture ${code} ${name}`);
  const px = TURRET_PX_PER_M;
  const pic = make(b[2], b[3]);
  const g = ctx(pic);
  g.save();
  g.translate(-b[0], -b[1]);
  g.scale(px, px);
  if (layer === "glow") {
    g.globalCompositeOperation = "lighter";
    partGlow(g, code[0] === "c" ? 0 : 1, code[1] === "2");
    g.restore();
    return { pic, shade: null };
  }
  // a hair less: the renderer rounds its size up
  const hair = 1e-6;
  const at = [b[0] / px, b[1] / px, (b[0] + b[2]) / px - hair, (b[1] + b[3]) / px - hair] as const;
  for (const d of groupsOf(code, layer, i)) {
    withLootCanvas(make, () => groupShadow(g, d, b[2], b[3], -b[0], -b[1], px), done);
    yield;
    const it = renderGroup({ ...d, box: at }, px);
    for (;;) {
      const r = withLootCanvas(make, () => it.next(), done); // the renderer's canvas maker is set only while it runs
      if (r.done) {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(r.value, 0, 0);
        g.restore();
        done?.(r.value);
        break;
      }
      yield;
    }
  }
  if (layer === "halves") {
    const q = i === 0 ? -1 : 1;
    g.globalCompositeOperation = "destination-in";
    g.beginPath();
    g.moveTo(q * 1.2, -1.2);
    for (const [x, y] of JAG) g.lineTo(x, y);
    g.lineTo(q * 1.2, 1.2);
    g.closePath();
    g.fill();
  }
  // the street's night level, as every building has it
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(14,18,30,${NIGHT_DARKEN * 0.8 + (code[1] === "s" ? 0 : Number(code[1])) * WEAR})`;
  g.fillRect(0, 0, b[2], b[3]);
  g.restore();
  return { pic, shade: null };
}

/* ------------------------------------------------------------------ the plain turret */

/**
 * What stands there until a turret's sheet is baked (a turret is solid: it must never be invisible): the same shapes at one angle,
 * turned by the view, as dark as the baked ones and with their dark edges and grooves, so that the change to the real one hardly
 * shows. What turns has no light side: the light would turn with it. Drawn on the main thread, about 2 ms, once.
 */
export const PLAIN_KEY = "turret_plain";
const PLAIN_PX = 72;
const PLAIN_CELL = 120;
export const PLAIN_W = PLAIN_CELL * 4;
export const PLAIN_H = PLAIN_CELL * 2;
export const PLAIN_SCALE = 1 / PLAIN_PX;
export const plainFrame = (row: number, col: 0 | 1 | 2 | 3): string => `turret_plain_${"ab"[row] as string}${col}`;
/** Per row (look, or part): the foot, what turns, bracket and cable, the smart part. */
export function plainFrames(): { readonly name: string; readonly x: number; readonly y: number; readonly s: number }[] {
  return [0, 1].flatMap((row) => ([0, 1, 2, 3] as const).map((col) => ({ name: plainFrame(row, col), x: col * PLAIN_CELL, y: row * PLAIN_CELL, s: PLAIN_CELL })));
}
/** Matched by eye and by measure to the baked pictures (`docs/art/fix-turret/compare.mts`). */
const PLAIN_LOOK = {
  dark: "rgba(4,5,8,0.8)", groove: "rgba(6,8,12,0.75)", night: "rgba(8,12,21,0.57)", bowl: "rgba(4,5,8,0.2)",
  edge: [[-0.016, -0.014], [0.016, 0.014]], fall: [[LIGHT_DIR.x * 0.03, LIGHT_DIR.y * 0.03]],
} as const;
export function paintPlain(g: CanvasRenderingContext2D): void {
  const L = PLAIN_LOOK;
  for (const r of [0, 1] as const) for (const c of [0, 1, 2, 3] as const) {
    const groups = c === 3 ? partGroups(r, 0, 0) : STACK[r].filter((l) => (c === 0 ? l === "base" : c === 1 ? l === "gun" || l === "mount" : l === "arm" || l === "cable")).flatMap((l) => layerGroups(r, l, 0, 0));
    g.save();
    g.beginPath();
    g.rect(c * PLAIN_CELL, r * PLAIN_CELL, PLAIN_CELL, PLAIN_CELL);
    g.clip();
    g.translate((c + 0.5) * PLAIN_CELL, (r + 0.5) * PLAIN_CELL);
    g.scale(PLAIN_PX, PLAIN_PX);
    for (const d of groups) {
      // a dark edge, then the group's parts. The foot never turns: its edge is a shadow, where the light sends it
      g.fillStyle = g.strokeStyle = L.dark;
      for (const [x, y] of c === 0 ? L.fall : L.edge) {
        g.save();
        g.translate(x, y);
        for (const p of d.parts) p.shape(g);
        g.restore();
      }
      for (const p of d.parts) {
        g.fillStyle = g.strokeStyle = p.col;
        p.shape(g);
      }
      if (d.engrave) {
        g.fillStyle = g.strokeStyle = L.groove;
        d.engrave(g);
      }
    }
    if (r === 1 && c === 3) { // the dish is a bowl: the light doesn't reach into it
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = L.bowl;
      g.fillRect(-1, -1, 2, 2);
    }
    g.restore();
  }
  g.save();
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = L.night;
  g.fillRect(0, 0, PLAIN_W, PLAIN_H);
  g.restore();
}
