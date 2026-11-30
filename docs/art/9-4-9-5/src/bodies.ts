/**
 * Stories 9.4 + 9.5 proposal: the zombies' attack, death and gore pictures, made from the game's OWN drawings.
 *
 * Every new picture is a cut-out of the game's drawing (`commonzArt.ts › drawWalker2 / drawRunner2 / drawCrawler2`,
 * `spriteArt.ts › drawZombie` for the Spitter P4 and the Brute BR1–BR5, `bloaterArt.ts › drawBloater`): the body is
 * drawn several times, each time clipped to one part (head, left arm, right arm, the trunk) and moved as that part
 * moves. So a severed arm IS that zombie's arm, with its own sleeve, cuff, hand and stains (skill §6: "detail lives in
 * the part's own frame"), and a falling body keeps every detail of the approved look. The only new drawing is what the
 * standing top-down picture never shows: the legs of a body lying down (in the look's own trousers) and the cut faces
 * (meat, fat, bone) where a part came off. Then the whole composed picture goes through the game's 9.13 relight
 * (`charactersFrames.ts › charBakeSteps`, the same call the bake worker makes), so the parts and the new pieces are lit
 * as ONE picture, with today's grey see-through outline (the relight copies the drawing's dark outline unlit).
 *
 * Coordinates: each type's own reference units (the art's metres, facing +y; the Spitter's are × 1/1.7), like the art.
 */
import { drawCrawler2, drawRunner2, drawWalker2 } from "../../../../apps/client/src/render/city/commonzArt";
import { drawZombie, CHAR_EXTENT_R } from "../../../../apps/client/src/render/city/spriteArt";
import { drawBloater } from "../../../../apps/client/src/render/city/bloaterArt";
import { artKit, setArtPixel } from "../../../../apps/client/src/render/city/bruteArt";
import { CHAR_PX_PER_R, charBakeSteps } from "../../../../apps/client/src/render/city/charactersFrames";
import { make, run } from "../../photoreal-5/src/kit";

export type ZT = "walker" | "runner" | "crawler" | "spitter" | "brute" | "bloater";
export const TYPES: readonly ZT[] = ["walker", "runner", "crawler", "spitter", "brute", "bloater"];
export const VARIANTS: Readonly<Record<ZT, number>> = { walker: 4, runner: 2, crawler: 2, spitter: 2, brute: 5, bloater: 5 };
export const LOOK_NAMES: Readonly<Record<ZT, readonly string[]>> = {
  walker: ["W1 shirt", "W2 hoodie", "W3 flannel", "W4 jacket"],
  runner: ["R1 race 1042", "R2 race 217"],
  crawler: ["C1", "C2"],
  spitter: ["P4 a", "P4 b"],
  brute: ["BR1 riot cop", "BR2 site worker", "BR3 butcher", "BR4 bodybuilder", "BR5 prisoner"],
  bloater: ["BL1 office", "BL2 hazmat", "BL3 sewer", "BL4 tourist", "BL5 gas sacs"],
};
/** Collision radius (m, zombies.json). */
export const RADIUS_M: Readonly<Record<ZT, number>> = { walker: 0.35, runner: 0.35, crawler: 0.35, spitter: 0.35, brute: 0.6, bloater: 0.5 };

type G = CanvasRenderingContext2D;
type Pt = [number, number];
const { shade, blobPath, fillP, strokeP, part, clothTex, skinTex, drawLimb, E } = artKit;

/** Where each part of a type sits in its reference drawing (measured on a grid render of the game's art). */
interface Rig {
  /** Reference units per collision radius ÷ … : px per unit = r / refR × scale. */
  refR: number;
  scale: number;
  /** The reference's centre (drawn at the frame centre). */
  cy: number;
  /** The trunk, as an ellipse [cx, cy, rx, ry]: arms are cut where they leave it. */
  trunk: [number, number, number, number];
  /** The head (circle [cx, cy, r]). */
  head: [number, number, number];
  /** The right arm's box [x0, y0, x1, y1] (x > 0; the left arm is mirrored). */
  arm: [number, number, number, number];
  /** Shoulder pivot (right side). */
  shoulder: Pt;
  /** Shoulder line (the trunk stretches backward from it when the body tips over). */
  yS: number;
  /** Back edge of the trunk (the hips when lying). */
  yB: number;
  /** Lying legs: hip half-spacing, length, thigh / shin widths (null: none drawn, e.g. the Crawler). */
  legs: { hip: number; len: number; w: [number, number, number] } | null;
  /** Where a waist cut crosses the trunk (a fraction from shoulders to back). */
  waist: number;
}
export const RIG: Readonly<Record<ZT, Rig>> = {
  walker: { refR: 0.35, scale: 1, cy: 0, trunk: [0, -0.06, 0.275, 0.15], head: [0, 0.12, 0.112], arm: [0.1, 0.0, 0.42, 0.62], shoulder: [0.21, 0.06], yS: 0.08, yB: -0.2, legs: { hip: 0.1, len: 0.56, w: [0.15, 0.125, 0.1] }, waist: 0.55 },
  runner: { refR: 0.35, scale: 1, cy: 0, trunk: [0, -0.02, 0.225, 0.125], head: [0, 0.13, 0.108], arm: [0.12, -0.26, 0.42, 0.5], shoulder: [0.2, 0.04], yS: 0.1, yB: -0.14, legs: { hip: 0.085, len: 0.56, w: [0.13, 0.105, 0.085] }, waist: 0.55 },
  crawler: { refR: 0.35, scale: 1, cy: 0, trunk: [0, -0.06, 0.205, 0.175], head: [0, 0.14, 0.108], arm: [0.12, 0.02, 0.46, 0.62], shoulder: [0.17, 0.06], yS: 0.11, yB: -0.23, legs: null, waist: 0.6 },
  spitter: { refR: 0.35, scale: 1.7, cy: 0.02, trunk: [0, 0.005, 0.14, 0.17], head: [0, 0.225, 0.062], arm: [0.1, 0.09, 0.33, 0.4], shoulder: [0.11, 0.12], yS: 0.17, yB: -0.17, legs: null, waist: 0.55 },
  brute: { refR: 0.6, scale: 1, cy: 0, trunk: [0, -0.13, 0.58, 0.33], head: [0, 0.235, 0.2], arm: [0.28, -0.05, 0.86, 0.9], shoulder: [0.43, 0.07], yS: 0.17, yB: -0.43, legs: { hip: 0.22, len: 0.72, w: [0.3, 0.25, 0.2] }, waist: 0.55 },
  bloater: { refR: 0.5, scale: 1, cy: 0, trunk: [0, -0.02, 0.56, 0.5], head: [0, 0.3, 0.12], arm: [0.45, -0.1, 0.9, 0.6], shoulder: [0.5, 0.15], yS: 0.3, yB: -0.5, legs: null, waist: 0.5 },
};

/** The trousers and shoes of each look (the standing top-down picture never shows the legs; picked from each look's identity). */
const LEGS: Readonly<Record<ZT, readonly { pants: string; shoe: string; bare?: string; stain?: string }[]>> = {
  walker: [
    { pants: "#343b49", shoe: "#2a2622", stain: "70,20,15" }, // W1 shirt: jeans
    { pants: "#47474b", shoe: "#3b3936", stain: "60,25,15" }, // W2 hoodie: joggers
    { pants: "#4b4031", shoe: "#3a2a1c", stain: "60,20,15" }, // W3 flannel: work trousers, boots
    { pants: "#2f3036", shoe: "#1d1c1c", stain: "65,25,18" }, // W4 jacket: slacks
  ],
  runner: [
    { pants: "#222428", shoe: "#6f7270", bare: "#a69a84", stain: "60,10,8" }, // race shorts, bare legs, worn trainers
    { pants: "#262326", shoe: "#5f6461", bare: "#a39886", stain: "55,10,10" },
  ],
  crawler: [],
  spitter: [],
  brute: [
    { pants: "#272d39", shoe: "#121316", stain: "70,20,15" }, // BR1 riot trousers, boots
    { pants: "#3b4250", shoe: "#4a3a26", stain: "90,20,12" }, // BR2 work jeans, tan boots
    { pants: "#4a4440", shoe: "#2a2520", stain: "84,12,9" }, // BR3 butcher's trousers
    { pants: "#55585a", shoe: "#2c2c2e", stain: "60,20,15" }, // BR4 sweatpants
    { pants: "#a8552a", shoe: "#2a2724", stain: "70,20,12" }, // BR5 prison jumpsuit
  ],
  bloater: [],
};

/** The blood palette (9.16 › fxKitCore BLOOD: deep / mid / thin) and the cut's own colours (dark: never emissive). */
export const BLOOD = { deep: "#340906", mid: "#56120b", thin: "#702214" };
const MEAT = "#46140f";
const FAT = "#6f6450";
const BONE = "#c9c2ad";

/** One part's move (reference units, radians, scale). */
export interface PartT {
  dx?: number;
  dy?: number;
  rot?: number;
  s?: number;
  /** Stretch along the part's own length (arms straightening). */
  len?: number;
  hide?: boolean;
}
/** A pose: the game's base picture, then each part moved, the trunk tipped, legs shown, cuts made. */
export interface Pose {
  /** Base picture: walk phase (loop types), windup (Spitter, Brute), swell (Bloater 0–1). */
  ph?: number;
  windup?: boolean;
  swell?: number;
  /** Whole body: offset, turn, scale. */
  dx?: number;
  dy?: number;
  rot?: number;
  s?: number;
  /** Trunk stretch backward from the shoulder line (1 standing … ~2.1 lying flat). */
  tip?: number;
  /** Lying legs shown 0–1. */
  legs?: number;
  /** Legs splay (radians each side). */
  splay?: number;
  head?: PartT;
  armL?: PartT;
  armR?: PartT;
  /** Cuts: the stump faces drawn on the body. */
  cut?: { neck?: boolean; armL?: boolean; armR?: boolean; waist?: number };
  /** Draw only one piece (a gore piece picture): its cut face is drawn on it. */
  only?: "head" | "armL" | "armR" | "upper" | "lower" | "chunk" | "shield" | "skin";
  /** BR1: the riot shield slid off the back by this far (m); 0 = on. */
  shield?: number;
  /** The head hangs lower than the shoulders (slumped on its knees, curled): the trunk covers it (drawn under the trunk). */
  headUnder?: boolean;
  /** Mouth / acid of the Spitter (1 = the game's own; 0 = dead and dark). */
  acid?: number;
  /** Highlight one element in the inspector (cyan): "head", "armL", "armR", "trunk", "legs", "cuts". */
  hl?: string | null;
  seed?: number;
}

function drawBase(g: G, type: ZT, r: number, v: number, p: Pose): void {
  switch (type) {
    case "walker":
      return drawWalker2(g, r, v, p.ph ?? 0);
    case "runner":
      return drawRunner2(g, r, v, p.ph ?? 0);
    case "crawler":
      return drawCrawler2(g, r, v, p.ph ?? 0);
    case "spitter":
      return drawZombie(g, "spitter", r, v, p.windup === true);
    case "brute":
      return drawZombie(g, "brute", r, v, p.windup === true);
    case "bloater":
      return drawBloater(g, r, v, p.swell ?? 0);
  }
}

/** Into the type's reference frame (facing +y) from the game's frame (r px = radius, facing +x). */
function toRef(g: G, type: ZT, r: number): number {
  const R = RIG[type];
  const ppm = (r / R.refR) * R.scale;
  g.rotate(-Math.PI / 2);
  g.scale(ppm, ppm);
  g.translate(0, -R.cy);
  return ppm;
}
function fromRef(g: G, type: ZT, ppm: number): void {
  g.translate(0, RIG[type].cy);
  g.scale(1 / ppm, 1 / ppm);
  g.rotate(Math.PI / 2);
}
function applyT(g: G, t: PartT | undefined, px: number, py: number): void {
  if (!t) return;
  g.translate(px + (t.dx ?? 0), py + (t.dy ?? 0));
  if (t.rot) g.rotate(t.rot);
  const s = t.s ?? 1;
  if (s !== 1 || (t.len ?? 1) !== 1) g.scale(s, s * (t.len ?? 1));
  g.translate(-px, -py);
}
const BIG = 4;
/** A clip that keeps everything except the ellipse / circle (nonzero winding: big box CW + shape CCW). */
function clipOut(g: G, shape: (g: G) => void): void {
  g.beginPath();
  g.rect(-BIG, -BIG, 2 * BIG, 2 * BIG);
  shape(g);
  g.clip("nonzero");
}
const ellCCW = (e: readonly number[], k = 1) => (g: G): void => {
  g.moveTo((e[0] as number) + (e[2] as number) * k, e[1] as number);
  g.ellipse(e[0] as number, e[1] as number, (e[2] as number) * k, (e[3] ?? e[2]) as number * k, 0, 0, -Math.PI * 2, true);
};
const rectCCW = (x0: number, y0: number, x1: number, y1: number) => (g: G): void => {
  g.moveTo(x0, y0);
  g.lineTo(x0, y1);
  g.lineTo(x1, y1);
  g.lineTo(x1, y0);
  g.closePath();
};

/** The arm box of side s (+1 right, −1 left). */
function armBox(R: Rig, s: number): [number, number, number, number] {
  const [x0, y0, x1, y1] = R.arm;
  return s > 0 ? [x0, y0, x1, y1] : [-x1, y0, -x0, y1];
}

/**
 * A cut face (stump or piece end): ragged skin / cloth edge, the meat, a rim of fat and the bone. Drawn flat; the
 * relight makes it a volume. `ang` turns its long axis; `bone` is the bone's size (0: none, e.g. a belly).
 */
/** Inspector switch: paint the cut faces cyan (set per drawing). */
const HL = { cuts: false };
function cutFace(g: G, x: number, y: number, rx: number, ry: number, ang: number, seed: number, edge: string, bone = 0.3, spine = false): void {
  if (HL.cuts) {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    fillP(g, (q) => blobPath(q, 0, 0, rx, ry, seed, 0.28, 30), "rgba(0,240,255,0.95)");
    g.restore();
    return;
  }
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  part(g, (q) => blobPath(q, 0, 0, rx, ry, seed, 0.28, 30), { base: shade(edge, -0.25), lit: "radial", box: [-rx, -ry, rx, ry], hi: 0.15, lo: 0.4, line: 1.1 });
  part(g, (q) => blobPath(q, 0, 0, rx * 0.84, ry * 0.8, seed + 1, 0.22, 30), { base: FAT, lit: "radial", box: [-rx, -ry, rx, ry], hi: 0.2, lo: 0.3, line: 0 });
  part(g, (q) => blobPath(q, 0, 0, rx * 0.72, ry * 0.66, seed + 2, 0.3, 30), { base: MEAT, lit: "radial", box: [-rx, -ry, rx, ry], hi: 0.25, lo: 0.45, tex: skinTex(seed + 3, 0.2), line: 0 });
  fillP(g, (q) => blobPath(q, rx * 0.1, 0, rx * 0.5, ry * 0.42, seed + 4, 0.4, 24), "rgba(52,9,6,0.55)");
  if (bone > 0) {
    if (spine) {
      part(g, (q) => E(q, 0, -ry * 0.25, rx * 0.22, ry * 0.3), { base: BONE, lit: "radial", box: [-rx * 0.3, -ry, rx * 0.3, ry], hi: 0.3, lo: 0.35, line: 0.8 });
      fillP(g, (q) => E(q, 0, -ry * 0.25, rx * 0.08, ry * 0.1), "#3a2a20");
    } else part(g, (q) => E(q, rx * 0.05, 0, rx * bone, ry * bone * 1.1), { base: BONE, lit: "radial", box: [-rx * 0.4, -ry * 0.4, rx * 0.4, ry * 0.4], hi: 0.35, lo: 0.3, line: 0.8 });
  }
  g.restore();
}

/** The legs of a body lying face down: hips at y = hipY, feet toward −y; trousers in the look's cloth, worn shoes. */
function legs(g: G, type: ZT, v: number, hipY: number, k: number, splay: number, seed: number, cutHips: boolean, P: number): void {
  const R = RIG[type];
  const L = R.legs;
  const col = LEGS[type][v % Math.max(1, LEGS[type].length)];
  if (!L || !col || k <= 0.01) return;
  const len = L.len * k;
  for (const s of [-1, 1]) {
    const a = s * (0.1 + splay);
    const hx = s * L.hip;
    const kx = hx + Math.sin(a) * len * 0.5;
    const ky = hipY - Math.cos(a) * len * 0.5;
    const fx = hx + Math.sin(a * 1.15) * len;
    const fy = hipY - Math.cos(a * 1.15) * len;
    if (col.bare) {
      // race shorts to mid-thigh, bare legs below
      drawLimb(g, [kx, ky, fx, fy], [L.w[1], L.w[2]], col.bare, seed + 3 + s, { tex: skinTex(seed + 3 + s, 1.2), knobs: false });
      drawLimb(g, [hx, hipY, (hx + kx) / 2 + (kx - hx) * 0.1, (hipY + ky) / 2 + (ky - hipY) * 0.1], [L.w[0], L.w[0] * 0.95], col.pants, seed + s, { tex: clothTex(seed + s, col.stain), knobs: false, hi: 0.2 });
    } else drawLimb(g, [hx, hipY, kx, ky, fx, fy], L.w, col.pants, seed + s, { tex: clothTex(seed + s, col.stain), knobs: false, hi: 0.2 });
    // the shoe, sole up (face down: the soles and heels face the camera)
    const sw = L.w[2] * 0.62;
    part(g, (q) => E(q, fx + Math.sin(a) * sw * 0.6, fy - Math.cos(a) * sw * 0.9, sw, sw * 1.55, a), { base: col.shoe, lit: "radial", box: [fx - sw, fy - sw * 2.5, fx + sw, fy + sw], hi: 0.3, lo: 0.45, rim: 0.3, line: 1.1 });
    strokeP(g, (q) => {
      q.moveTo(fx - sw * 0.6, fy - sw * 0.6);
      q.lineTo(fx + sw * 0.6, fy - sw * 0.6);
    }, "rgba(0,0,0,0.3)", 1.2 * P);
  }
  if (cutHips) cutFace(g, 0, hipY + 0.02, L.hip + L.w[0] * 0.55, L.w[0] * 0.55, 0, seed + 40, col.pants, 0.3, true);
}

/** A loose lump of meat and cloth (explosive kills): the look's cloth colour wrapped round torn meat. */
function chunk(g: G, cloth: string, seed: number, s: number): void {
  part(g, (q) => blobPath(q, 0, 0, s, s * 0.75, seed, 0.35, 30), { base: shade(cloth, -0.1), lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.5, tex: clothTex(seed, "60,15,10"), line: 1.1 });
  cutFace(g, s * 0.15, 0, s * 0.7, s * 0.55, 0.4, seed + 5, cloth, 0.22);
}

/** Main cloth colour per look (for pieces, chunks and caps). */
export function clothOf(type: ZT, v: number): string {
  const T: Record<ZT, readonly string[]> = {
    walker: ["#4d5566", "#5c4a38", "#3e4a38", "#665b4b"],
    runner: ["#7a3028", "#682f33"],
    crawler: ["#323a2d", "#41342f"],
    spitter: ["#7f806c", "#7a7466"],
    brute: ["#272d39", "#aab634", "#86756f", "#7b7f6b", "#a8552a"],
    bloater: ["#c9c6b8", "#c8b23a", "#4a5a3c", "#d0a080", "#7a8a5a"],
  };
  const a = T[type];
  return a[v % a.length] as string;
}
export function skinOf(type: ZT, v: number): string {
  const T: Record<ZT, readonly string[]> = { walker: ["#7d8877", "#808a78", "#78836f", "#858c7a"], runner: ["#a69a84", "#a39886"], crawler: ["#626b5c", "#5f6659"], spitter: ["#7f806c", "#7a7466"], brute: ["#77806f", "#79826f", "#86756f", "#7b7f6b", "#7a7f6c"], bloater: ["#8a9078", "#8a9078", "#8a9078", "#8a9078", "#8a9078"] };
  const a = T[type];
  return a[v % a.length] as string;
}

/** Inspector tint: paint the element cyan (source-atop) so its place is checked. */
function hlPaint(g: G, on: boolean): void {
  if (!on) return;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(0,240,255,0.85)";
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

/**
 * Draws pose `p` of look `v` of `type` in the game's frame convention (centred, facing +x, `r` px = radius). Order
 * follows the game's own layering: legs (under), arms (under the trunk, the designer's round-B rule), trunk, head.
 */
export function drawPose(g: G, type: ZT, r: number, v: number, p: Pose): void {
  const R = RIG[type];
  if (type === "bloater") return drawBloaterPose(g, r, v, p);
  drawPoseInner(g, type, r, v, p);
  if (p.acid === 0) killAcid(g);
}

/**
 * The Spitter dead: its acid is spent. Every saturated acid-green pixel of the drawing (mouth, pustules, drips: hue
 * 70–140, the relight's emissive band) turns a dark, matte olive, so nothing on a dead Spitter glows or reads as the
 * AC-N acid zone. A pass over the plain drawing before the relight (the bake's own canvas).
 */
function killAcid(g: G): void {
  const c = g.canvas;
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] as number;
    const gg = d[i + 1] as number;
    const b = d[i + 2] as number;
    const mx = Math.max(r, gg, b);
    const mn = Math.min(r, gg, b);
    if (mx < 60 || mx - mn < 40 || gg !== mx) continue;
    const h = ((b - r) / (mx - mn)) * 60 + 120;
    if (h < 70 || h > 140) continue;
    const k = 0.42;
    d[i] = Math.round(48 + (r - 48) * 0.15);
    d[i + 1] = Math.round(gg * k * 0.6 + 26);
    d[i + 2] = Math.round(26 + b * 0.1);
  }
  g.putImageData(img, 0, 0);
}

function drawPoseInner(g: G, type: ZT, r: number, v: number, p: Pose): void {
  const R = RIG[type];
  HL.cuts = p.hl === "cuts";
  g.save();
  const ppm = toRef(g, type, r);
  const P = 1 / ppm;
  setArtPixel(P);
  // whole-body move
  g.translate(p.dx ?? 0, p.dy ?? 0);
  if (p.rot) g.rotate(p.rot);
  if ((p.s ?? 1) !== 1) g.scale(p.s ?? 1, p.s ?? 1);
  const tip = p.tip ?? 1;
  const hipY = R.yS - (R.yS - R.yB) * tip;
  const cut = p.cut ?? {};
  const waist = cut.waist;
  const seed = p.seed ?? 7;
  const only = p.only;
  const layer = (name: string, draw: () => void): void => {
    // the inspector: draw each element into its own layer so it can be painted cyan
    if (p.hl === name) {
      const m = g.getTransform();
      const c2 = make(g.canvas.width, g.canvas.height);
      const g2 = c2.getContext("2d")!;
      g2.setTransform(m);
      const keep = (g as unknown as { __g?: G }).__g;
      void keep;
      drawInto(g2, draw);
      g2.setTransform(1, 0, 0, 1, 0, 0);
      hlPaint(g2, true);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(c2, 0, 0);
      g.restore();
    } else draw();
  };
  // `drawInto` swaps the target context for one element (the inspector)
  let tg: G = g;
  const drawInto = (g2: G, fn: () => void): void => {
    const prev = tg;
    tg = g2;
    fn();
    tg = prev;
  };
  /** Draws the game's picture clipped by `clip` (in reference units, after the part's move `t` about `pv`). */
  const piece = (clip: (q: G) => void, t: PartT | undefined, pv: Pt, extra?: () => void): void => {
    const q = tg;
    q.save();
    applyT(q, t, pv[0], pv[1]);
    clip(q);
    fromRef(q, type, ppm);
    drawBase(q, type, r, v, p);
    toRef(q, type, r);
    setArtPixel(P);
    q.restore();
    if (extra) {
      q.save();
      applyT(q, t, pv[0], pv[1]);
      extra();
      q.restore();
    }
  };
  const showArm = (s: number): boolean => {
    const t = s > 0 ? p.armR : p.armL;
    if (only) return only === (s > 0 ? "armR" : "armL") || only === "upper";
    return !(t?.hide) && !(s > 0 ? cut.armR : cut.armL);
  };
  const showHead = only ? only === "head" || only === "upper" : !p.head?.hide && !cut.neck;
  const showTrunk = !only || only === "upper" || only === "lower";
  // trunk transform: tipped backward from the shoulder line (stretch about yS)
  const trunkT = (q: G): void => {
    q.translate(0, R.yS);
    q.scale(1, tip);
    q.translate(0, -R.yS);
  };
  const wY = R.yS - (R.yS - R.yB) * (waist ?? R.waist);
  const sep = only === "lower" ? 0 : 0;
  void sep;

  /** BR1's shield: on the back (slides toward the side as the body tips) or on the ground beside it (flat, untipped). */
  const drawShield = (ground: boolean): void => {
    const q = tg;
    const k = p.shield ?? 0;
    q.save();
    if (ground) {
      q.translate(-0.55 - k * 0.25, -0.05 - (R.yS - R.yB) * (tip - 1) * 0.5);
      q.rotate(0.45 + k * 0.3);
    } else {
      q.translate(-k * 0.45, -k * 0.15);
      q.rotate(k * 0.4);
      trunkT(q);
    }
    piece((qq) => {
      qq.save();
      qq.translate(0.02, 0);
      qq.rotate(-0.08);
      qq.beginPath();
      qq.rect(-0.31, -0.35, 0.62, 0.48);
      qq.restore();
      qq.clip();
    }, undefined, [0, 0]);
    q.restore();
  };
  const drawHead = (): void => {
    if (!showHead) return;
    const [hx, hy, hr] = R.head;
    const t = only === "upper" ? undefined : p.head;
    layer("head", () =>
      piece(
        (q) => {
          q.beginPath();
          q.arc(hx, hy, hr, 0, Math.PI * 2);
          q.clip();
        },
        t,
        [hx, hy - hr * 0.6],
        only === "head" ? () => cutFace(tg, hx, hy - hr * 0.55, hr * 0.6, hr * 0.42, 0, seed + 41, skinOf(type, v), 0.35, true) : undefined,
      ),
    );
  };
  // 1. legs (a lying body) — part of the lower half
  if ((p.legs ?? 0) > 0 && (!only || only === "lower")) {
    layer("legs", () => {
      const q = tg;
      q.save();
      if (waist !== undefined && !only) q.translate(0, 0); // the lower half stays where the body stood
      legs(q, type, v, hipY + 0.03, p.legs ?? 0, p.splay ?? 0, seed + 60, false, P);
      q.restore();
    });
  }
  // 1b. the shield once it lies on the ground (under the arms and the trunk)
  if (type === "brute" && v === 0 && (p.shield ?? 0) >= 0.6 && !only) layer("shield", () => drawShield(true));
  // 2. arms (under the trunk)
  for (const s of [-1, 1]) {
    if (!showArm(s)) continue;
    const b = armBox(R, s);
    const sh: Pt = [s * R.shoulder[0], R.shoulder[1]];
    const t = only === "upper" ? undefined : s > 0 ? p.armR : p.armL;
    layer(s > 0 ? "armR" : "armL", () =>
      piece(
        (q) => {
          q.beginPath();
          q.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
          q.clip();
          clipOut(q, ellCCW(R.trunk, 0.97));
          clipOut(q, ellCCW([R.head[0], R.head[1], R.head[2], R.head[2]], 1));
        },
        t,
        sh,
        only === (s > 0 ? "armR" : "armL")
          ? () => cutFace(tg, sh[0] + s * 0.02, sh[1] + 0.03, (R.arm[2] - R.arm[0]) * 0.22, (R.arm[2] - R.arm[0]) * 0.16, s * 0.6, seed + 20 + s, type === "brute" && v === 0 ? "#272d39" : clothOf(type, v), 0.35)
          : undefined,
      ),
    );
  }
  // 2b. a head hanging lower than the shoulders goes under the trunk
  if (p.headUnder) drawHead();
  // 3. the trunk (everything but the arms and the head), tipped
  if (showTrunk) {
    layer("trunk", () => {
      const q = tg;
      q.save();
      const halves = waist !== undefined || only === "upper" || only === "lower";
      if (halves) {
        // keep only the half asked: the upper half is in front of the waist line (before the tip), the lower behind
        const yCut = R.yS - (R.yS - R.yB) * (waist ?? R.waist);
        void yCut;
      }
      q.save();
      trunkT(q);
      if (only === "upper") {
        q.beginPath();
        q.rect(-BIG, wY, 2 * BIG, BIG);
        q.clip();
      } else if (only === "lower") {
        q.beginPath();
        q.rect(-BIG, -BIG, 2 * BIG, BIG + wY);
        q.clip();
      }
      const pieceClip = (qq: G): void => {
        // nonzero: big CW, each arm box CCW, the trunk ellipse CW (arm boxes keep what lies over the trunk)
        qq.beginPath();
        qq.rect(-BIG, -BIG, 2 * BIG, 2 * BIG);
        for (const s of [-1, 1]) {
          const b = armBox(R, s);
          rectCCW(b[0], b[1], b[2], b[3])(qq);
        }
        const e = R.trunk;
        qq.moveTo(e[0] + e[2] * 0.97, e[1]);
        qq.ellipse(e[0], e[1], e[2] * 0.97, e[3] * 0.97, 0, 0, Math.PI * 2, false);
        qq.clip("nonzero");
        clipOut(qq, ellCCW([R.head[0], R.head[1], R.head[2], R.head[2]], 1));
      };
      piece(pieceClip, undefined, [0, 0]);
      q.restore();
      // BR1's riot shield slung across the back: in armour, the Brute sheds plates, not skin. While it is still on the
      // back it lies over the trunk; once it has slid off (≥ 0.6) it lies on the ground beside the body, under the arm.
      if (type === "brute" && v === 0 && (p.shield ?? 0) > 0) {
        q.save();
        trunkT(q);
        // the back under the shield: the navy uniform
        part(q, (qq) => {
          qq.save();
          qq.translate(0.02, 0);
          qq.rotate(-0.08);
          qq.rect(-0.3, -0.34, 0.6, 0.46);
          qq.restore();
        }, { base: "#20242c", lit: "radial", box: [-0.3, -0.34, 0.3, 0.12], hi: 0.3, lo: 0.5, tex: clothTex(611, "70,20,15"), line: 0.8 });
        q.restore();
        if ((p.shield ?? 0) < 0.6) layer("shield", () => drawShield(false));
      }
      // a hanging head: the shoulders roll forward over the back of it (the trunk's own cloth, or bare skin for the
      // Spitter's bare back), so the trunk covers what lies below it
      if (p.headUnder && !only) {
        const [hx, hy, hr] = R.head;
        const col = type === "spitter" ? skinOf(type, v) : type === "brute" && v === 0 ? "#20242c" : clothOf(type, v);
        const yy = hy - hr * 0.62;
        part(q, (qq) => blobPath(qq, hx, yy, hr * 1.2, hr * 0.42, seed + 77, 0.12, 36), { base: col, lit: "radial", box: [hx - hr * 1.2, yy - hr * 0.42, hx + hr * 1.2, yy + hr * 0.42], hi: 0.3, lo: 0.5, tex: type === "spitter" ? skinTex(seed + 78, 1) : clothTex(seed + 78, "60,20,15"), rim: 0.25, line: 1.1 });
      }
      // stump faces on the body
      if (!only) {
        for (const s of [-1, 1]) {
          if (!(s > 0 ? cut.armR : cut.armL)) continue;
          const w = (R.arm[2] - R.arm[0]) * 0.22;
          cutFace(q, s * (R.shoulder[0] + w * 0.25), R.shoulder[1] + 0.02, w, w * 0.75, s * 0.6, seed + 30 + s, clothOf(type, v), 0.35);
        }
      }
      if (cut.neck && !only) {
        const [hx, hy, hr] = R.head;
        cutFace(q, hx, hy - hr * 0.25, hr * 0.62, hr * 0.5, 0, seed + 40, skinOf(type, v), 0.35, true);
      }
      if (waist !== undefined || only === "upper" || only === "lower") {
        // the waist cut faces, at the tipped waist line
        const y = R.yS - (R.yS - wY) * tip;
        const w = R.trunk[2] * 0.85;
        if (!only || only === "upper") cutFace(q, 0, y + 0.012, w, Math.min(0.045, w * 0.2), 0, seed + 50, clothOf(type, v), 0.3, true);
        if (only === "lower") cutFace(q, 0, y - 0.012, w, Math.min(0.045, w * 0.2), Math.PI, seed + 51, clothOf(type, v), 0.3, true);
      }
      q.restore();
    });
  }
  // 4. the head (over the trunk: standing or lying, the head is the top of the body seen from above)
  if (!p.headUnder) drawHead();
  if (only === "chunk") chunk(g, clothOf(type, v), seed + 70, 0.09 * (R.refR / 0.35));
  if (only === "lower" && (p.legs ?? 0) <= 0 && R.legs) void 0;
  HL.cuts = false;
  g.restore();
  setArtPixel(1);
}

/**
 * The Bloater: it always bursts when it dies (the sim's `onZombieKilled` hook), so its "death" is the swell carried
 * past the last frame: the skin splits along the glowing veins (s 1 → rupture), and what is left is the empty skin
 * and clothes lying flat in the bile (`only: "skin"`).
 */
function drawBloaterPose(g: G, r: number, v: number, p: Pose): void {
  if (p.only === "skin") {
    // the burst skin: the body's own picture, flattened and torn open from the centre (the BX-G bile under it)
    g.save();
    g.scale(0.82, 1.05);
    g.save();
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = r * (1.05 + 0.25 * Math.sin(a * 5 + v) + 0.12 * Math.sin(a * 11));
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    // the torn hole in the middle
    const hr = r * 0.62;
    for (let i = 24; i >= 0; i--) {
      const a = (i / 24) * Math.PI * 2;
      const rr = hr * (1 + 0.35 * Math.sin(a * 7 + v * 2));
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 24) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.clip("nonzero");
    drawBloater(g, r, v, 0);
    g.restore();
    // inner skin showing at the torn edge, wet with bile
    g.save();
    g.rotate(-Math.PI / 2);
    const k = r / 0.5;
    g.scale(k, k);
    setArtPixel(1 / k);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + v;
      const x = Math.cos(a) * 0.33;
      const y = Math.sin(a) * 0.33;
      fillP(g, (q) => blobPath(q, x, y, 0.07, 0.04, 900 + i + v * 13, 0.4, 18, a), "rgba(60,58,30,0.75)");
    }
    fillP(g, (q) => blobPath(q, 0, 0, 0.3, 0.3, 950 + v, 0.35, 30), "rgba(52,9,6,0.55)");
    fillP(g, (q) => blobPath(q, 0.02, -0.02, 0.2, 0.18, 951 + v, 0.4, 30), "rgba(72,78,34,0.6)");
    g.restore();
    g.restore();
    setArtPixel(1);
    return;
  }
  drawBloater(g, r, v, p.swell ?? 0);
}

/* ------------------------------------------------------------------ baking (the game's relight) */

export interface Baked {
  /** The relit picture (the game's density: 34 px per radius). */
  c: HTMLCanvasElement;
  /** Its glow layer (only when asked: an alive Spitter's new strike frame keeps its glowing mouth and pustules). */
  glow?: HTMLCanvasElement | null;
  /** px per radius of `c`. */
  pxr: number;
  /** Opaque bounds (for the memory count): w × h px. */
  bw: number;
  bh: number;
}
const bakeCache = new Map<string, Baked>();
/** The game's own texture seed for a look (charactersFrames.ts › rowSeed(ROW[type] + …)): the relit noise matches the game's frame. */
export function gameSeed(type: ZT, v: number, p: Pose = {}): number {
  const row = { walker: 9 + v, runner: 13 + v, crawler: 15 + v, spitter: 17 + v * 2 + (p.windup ? 1 : 0), brute: 21 + v * 2 + (p.windup ? 1 : 0), bloater: 31 + v * 4 }[type];
  return 900 + row * 7;
}
export let bakedFrames = 0;
export let bakeMs = 0;

/** Bakes pose `p` relit like the game (charBakeSteps, ss 2). `extent` = frame half-size in radii. */
export function bakePose(key: string, type: ZT, v: number, p: Pose, extent = CHAR_EXTENT_R[type], relit = true, withGlow = false): Baked {
  const k = `${type}/${v}/${key}/${relit ? 1 : 0}`;
  const hit = bakeCache.get(k);
  if (hit) return hit;
  const t0 = performance.now();
  const seed = gameSeed(type, v, p);
  const draw = (g: G, r: number): void => drawPose(g, type, r, v, p);
  let c: HTMLCanvasElement;
  let glow: HTMLCanvasElement | null = null;
  if (relit) {
    const res = run(charBakeSteps(draw, extent, seed, withGlow, undefined, make));
    c = res.base;
    glow = withGlow ? res.glow : null;
  }
  else {
    const n = Math.ceil(2 * extent * CHAR_PX_PER_R);
    c = make(n, n);
    const g = c.getContext("2d")!;
    g.translate(n / 2, n / 2);
    draw(g, CHAR_PX_PER_R);
  }
  const [bw, bh] = opaqueBox(c);
  const b = { c, pxr: CHAR_PX_PER_R, bw, bh, glow };
  bakeCache.set(k, b);
  bakedFrames++;
  bakeMs += performance.now() - t0;
  return b;
}
function opaqueBox(c: HTMLCanvasElement): [number, number] {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width;
  let y0 = c.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if ((d[(y * c.width + x) * 4 + 3] as number) > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? [0, 0] : [x1 - x0 + 1, y1 - y0 + 1];
}
