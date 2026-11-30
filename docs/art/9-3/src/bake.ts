/**
 * Story 9.3 proposal: the pictures and how the page composes them, the way the game would.
 *
 * - "Now": the game's own bake (Story 9.13): `requestBodyRelight` per look (pack / nopack body, relit), the relit gun
 *   frames of `charactersAtlas.ts`, through the texture shim (no Phaser). Composed like `PlayerView.update`.
 * - Takes: every layer relit with the game's own `relightCharSteps` (ss 2 at 34 px per radius, exactly 9.13's
 *   settings), so the page shows what the game would show, and the bake times on the page are real.
 */
import { captured, fakeScene, frameCanvas } from "../../photoreal-5/src/textureShim";
import { make, run } from "../../photoreal-5/src/kit";
import { ensureAtlases } from "../../../../apps/client/src/render/city/spriteAtlas";
import { ensureCharacterSheets, gunSheetOf, picPixels, pumpCharacters, requestBodyRelight } from "../../../../apps/client/src/render/city/charactersAtlas";
import { relightCharSteps } from "../../../../apps/client/src/render/city/charRelight";
import { resolveLook, type ResolvedLook } from "../../../../apps/client/src/render/city/survivorLook";
import { SURVIVOR_LAYERS } from "../../../../apps/client/src/render/city/survivorLayers";
import { SURV_ANIM, SURV_SAW_ANIM, breath, glowPulse, sway } from "../../../../apps/client/src/render/charAnim";
import { decodeLook, catalogueParts, type SurvivorLook } from "@topdown/shared";
import {
  DOWN_HEAD,
  DOWN_KEYS,
  DOWN_KEYS_B,
  FAMILY_OF,
  HEAD_C,
  drawArms,
  drawBackPiece,
  drawDownArms,
  drawDownedBody,
  drawHeadLayer,
  drawItem,
  drawShoe,
  drawTorso,
  drawWeapon,
  weaponZ,
  zOf,
  type Z,
  handAt,
  type Elem,
  type Family,
  type Item,
  type Key,
} from "./model";
import { STEP_M, familyKeys, type PoseNow } from "./plan";

export const PXR = 34;
export const SS = 2;
export const N = Math.ceil(2 * 2.7 * PXR); // LOOK_FRAME_SIDE: 184
const C = N / 2;

/* ---------------- the four looks ---------------- */
export interface LookDef {
  readonly id: string;
  readonly name: string;
  readonly why: string;
  readonly look: SurvivorLook;
}
const L = (top: string, head: string, hair: string, pack: string, skin: string, t: string, h: string, a: string): SurvivorLook => ({ top, head, hair, pack, skin, colours: { top: t, hair: h, accent: a } }) as SurvivorLook;
export const LOOKS: readonly LookDef[] = [
  { id: "L1", name: "Default", why: "the default survivor (jacket, cap, backpack, skin 1)", look: L("jacket", "cap", "short", "backpack", "1", "#3c5670", "#231f1c", "#1f2326") },
  { id: "L2", name: "Bulkiest", why: "the bulkiest outfit: camo (widest top, its tail), riot helmet, golf bag, skin 5", look: L("camo", "riot", "short", "golf", "5", "#3c5670", "#231f1c", "#1f2326") },
  { id: "L3", name: "Head layer", why: "the propeller cap (an animated head layer), puffer (thick sleeves), planks, skin 8", look: L("puffer", "prop", "curly", "planks", "8", "#c4652a", "#6b4a32", "#d9b23a") },
  { id: "L4", name: "Tracksuit", why: "the tracksuit (striped sleeves), viking helmet (tall, leaning), duffel bag, skin 2", look: L("track", "viking", "mohawk", "duffel", "2", "#e2dccf", "#231f1c", "#7a3f7a") },
];
const DRAWABLE = catalogueParts();
const resolved = new Map<string, ResolvedLook>();
export function lookOf(i: number, stage = 1): ResolvedLook {
  const k = `${i}/${stage}`;
  let r = resolved.get(k);
  if (!r) {
    const d = LOOKS[i] as LookDef;
    r = resolveLook(decodeLook(d.look, DRAWABLE).look.top ? d.look : d.look, stage);
    resolved.set(k, r);
  }
  return r;
}

/* ---------------- relit layers ---------------- */
export interface Pic {
  readonly plain: HTMLCanvasElement;
  readonly base: HTMLCanvasElement;
  readonly glow: HTMLCanvasElement | null;
  /** The drawing's bounding box in the output (px), for the sheet numbers. */
  readonly bbox: { w: number; h: number };
  readonly ms: number;
}
export const timing = { relights: 0, ms: 0, byKind: new Map<string, number[]>() };
function bboxOf(c: HTMLCanvasElement): { w: number; h: number } {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width;
  let y0 = c.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if ((d[(y * c.width + x) * 4 + 3] as number) > 8) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x1 < 0 ? { w: 0, h: 0 } : { w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
let seedN = 0;
function relit(kind: string, draw: (g: CanvasRenderingContext2D, r: number) => void, seed = 900 + (seedN++ % 9) * 7): Pic {
  const plain = make(N, N);
  const pg = plain.getContext("2d")!;
  pg.translate(C, C);
  draw(pg, PXR);
  const src = make(N * SS, N * SS);
  const sg = src.getContext("2d", { willReadFrequently: true })!;
  sg.translate(C * SS, C * SS);
  draw(sg, PXR * SS);
  const t0 = performance.now();
  const lit = run(relightCharSteps(src, N, SS, PXR * SS, seed, make));
  const ms = performance.now() - t0;
  timing.relights++;
  timing.ms += ms;
  const arr = timing.byKind.get(kind) ?? [];
  arr.push(ms);
  timing.byKind.set(kind, arr);
  return { plain, base: lit.base, glow: lit.glow, bbox: bboxOf(plain), ms };
}

const pics = new Map<string, Pic>();
/** Bake on first use (cached). `stage` 1 unless the night stills ask for 3 / 5. */
export function pic(id: string, kind: string, draw: (g: CanvasRenderingContext2D, r: number) => void): Pic {
  let p = pics.get(id);
  if (!p) {
    p = relit(kind, draw);
    pics.set(id, p);
  }
  return p;
}
export const hasPic = (id: string): boolean => pics.has(id);
export const torsoPic = (li: number, pack: boolean, st = 1): Pic => pic(`torso/${li}/${st}/${pack}`, "torso", (g, r) => drawTorso(g, r, lookOf(li, st), pack));
export const headPic = (li: number, st = 1): Pic => pic(`head/${li}/${st}`, "head", (g, r) => drawHeadLayer(g, r, lookOf(li, st)));
export const armsPic = (li: number, fam: Family, take: "A" | "B", key: Key, st = 1, z?: Z): Pic =>
  pic(`arms/${li}/${st}/${fam}/${take}/${key.id}/${z ?? "all"}`, "arms", (g, r) => drawArms(g, r, lookOf(li, st), key, undefined, z ? [z] : undefined, fam));
/** The arms pictures of one key, split by z group (what the game would bake: one picture per group present). */
export function armsPics(li: number, fam: Family, take: "A" | "B", key: Key, st = 1): Pic[] {
  const zs = new Set<Z>([zOf(fam, key, "L"), zOf(fam, key, "R")]);
  return [...zs].map((z) => armsPic(li, fam, take, key, st, z));
}
export const downBodyPic = (li: number, v: "A" | "B", st = 1): Pic => pic(`downbody/${li}/${st}/${v}`, "downed body", (g, r) => drawDownedBody(g, r, lookOf(li, st), v));
export const downArmsPic = (li: number, v: "A" | "B", key: Key, st = 1): Pic => pic(`downarms/${li}/${st}/${v}/${key.id}`, "arms", (g, r) => drawDownArms(g, r, lookOf(li, st), key, v));
export const weaponPic = (w: string, o: { running?: boolean; noCan?: boolean; wa?: "A" | "B" } = {}): Pic =>
  pic(`weapon/${w}/${o.running ? 1 : 0}/${o.noCan ? 1 : 0}/${o.wa ?? "A"}`, "weapon (shared)", (g, r) => drawWeapon(g, r, w, o));
export const backPic = (w: string): Pic => pic(`back/${w}`, "back piece (shared)", (g, r) => drawBackPiece(g, r, w));
export const itemPic = (it: Item): Pic => pic(`item/${it}`, "item (shared)", (g, r) => drawItem(g, r, it));
export const shoePic = (): Pic => pic("shoe", "shoe (shared)", (g, r) => drawShoe(g, r));
/** The propeller layer (its own small texture in the game: `survivorlayer_propeller_a`), plain. */
let prop: HTMLCanvasElement | null = null;
export function propPic(): HTMLCanvasElement {
  if (!prop) {
    const L2 = SURVIVOR_LAYERS.propeller;
    const s = Math.ceil(2 * L2.extentR * PXR);
    prop = make(s, s);
    const g = prop.getContext("2d")!;
    g.translate(s / 2, s / 2);
    L2.draw(g, PXR);
  }
  return prop;
}

/* ---------------- Now: the game's own bake ---------------- */
let nowBooted = false;
const nowBodies = new Map<string, { pack: HTMLCanvasElement; nopack: HTMLCanvasElement }>();
const nowGuns = new Map<string, { base: HTMLCanvasElement; glow: HTMLCanvasElement | null }>();
export function bootNow(): void {
  if (nowBooted) return;
  nowBooted = true;
  ensureAtlases(fakeScene);
  ensureCharacterSheets(fakeScene, { worker: false });
  for (let i = 0; i < 2000 && pumpCharacters(Infinity, Infinity); i++);
}
export function nowBody(li: number, st = 1): { pack: HTMLCanvasElement; nopack: HTMLCanvasElement } {
  bootNow();
  const k = `${li}/${st}`;
  let b = nowBodies.get(k);
  if (!b) {
    let got: { pack: HTMLCanvasElement; nopack: HTMLCanvasElement } | null = null;
    requestBodyRelight(`page_${k}`, lookOf(li, st), (d) => {
      const mk = (p: typeof d.pack): HTMLCanvasElement => {
        const c = make(N, N);
        c.getContext("2d")!.putImageData(picPixels(p, N, N), 0, 0);
        return c;
      };
      got = { pack: mk(d.pack), nopack: mk(d.nopack) };
    });
    for (let i = 0; i < 400 && !got; i++) pumpCharacters(Infinity, Infinity);
    b = got ?? { pack: make(N, N), nopack: make(N, N) };
    nowBodies.set(k, b);
  }
  return b;
}
export function nowGun(w: string, running = false): { base: HTMLCanvasElement; glow: HTMLCanvasElement | null } {
  bootNow();
  const name = running && w === "chainsaw" ? "survivorgun_chainsaw_b" : captured.get(gunSheetOf(`survivorgun_${w}_a`)) ? `survivorgun_${w}_a` : "survivorgun_plain_a";
  let g = nowGuns.get(name);
  if (!g) {
    const sheet = gunSheetOf(name);
    let glow: HTMLCanvasElement | null = null;
    try {
      glow = frameCanvas(sheet, `${name}_glow`);
    } catch {
      glow = null;
    }
    g = { base: frameCanvas(sheet, name), glow };
    nowGuns.set(name, g);
  }
  return g;
}

/* ---------------- composing a survivor (the game's sprites, on a canvas) ---------------- */
export interface Opts {
  /** Canvas px per radius. */
  readonly pxr: number;
  readonly li: number;
  readonly weapon: string;
  readonly take: "A" | "B" | "Now";
  readonly stage?: number;
  /** WA option for the four weapons without held art. */
  readonly wa?: "A" | "B";
  /** WK-B shoes. */
  readonly feet?: boolean;
  /** Plain (un-relit) pictures (inspector / fallback). */
  readonly plain?: boolean;
  /** Inspector: draw this element in flat cyan, the rest greyed. */
  readonly hl?: Elem | null;
  /** Downed: the variant; status. */
  readonly status?: "alive" | "downed";
  readonly downV?: "A" | "B";
  /** Time (s) for breathing / glow / propeller. */
  readonly t: number;
  readonly sawRunning?: boolean;
  /** SL-B: the second weapon on the back. */
  readonly sling?: string | null;
}
const sprite = (g: CanvasRenderingContext2D, img: HTMLCanvasElement, s: number, add = false, a = 1): void => {
  if (a <= 0) return;
  g.globalAlpha = a;
  g.globalCompositeOperation = add ? "lighter" : "source-over";
  g.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
};
const tintCache = new Map<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
/** A picture multiplied by a colour (Phaser's MULTIPLY tint) or flat-filled (inspector). */
export function tinted(img: HTMLCanvasElement, col: string, flat = false): HTMLCanvasElement {
  let m = tintCache.get(img);
  if (!m) {
    m = new Map();
    tintCache.set(img, m);
  }
  const k = `${col}/${flat}`;
  let c = m.get(k);
  if (!c) {
    c = make(img.width, img.height);
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = flat ? "source-in" : "multiply";
    g.fillStyle = col;
    g.fillRect(0, 0, c.width, c.height);
    if (!flat) {
      g.globalCompositeOperation = "destination-in";
      g.drawImage(img, 0, 0);
    }
    m.set(k, c);
  }
  return c;
}
const HL_ON = "#3ff0ff";
const HL_OFF = "#4a4f57";
/** The picture to draw for element `el` under the inspector. */
function view(p: Pic, el: Elem, o: Opts): HTMLCanvasElement {
  if (o.hl) return tinted(p.plain, el === o.hl ? HL_ON : HL_OFF, true);
  return o.plain ? p.plain : p.base;
}
/** For a layer holding several elements (the arms: arm L/R, hands): a filtered plain drawing. */
const elemPics = new Map<string, HTMLCanvasElement>();
function armsView(li: number, st: number, fam: Family | "down", take: string, key: Key, o: Opts, v: "A" | "B", z?: Z): HTMLCanvasElement | null {
  if (!o.hl) return null;
  const zs = z ? [z] : undefined;
  const k = `${li}/${st}/${fam}/${take}/${key.id}/${o.hl}/${z ?? "all"}`;
  let c = elemPics.get(k);
  if (!c) {
    const all = make(N, N);
    const ag = all.getContext("2d")!;
    ag.translate(C, C);
    if (fam === "down") drawDownArms(ag, PXR, lookOf(li, st), key, v);
    else drawArms(ag, PXR, lookOf(li, st), key, undefined, zs, fam);
    const one = make(N, N);
    const og = one.getContext("2d")!;
    og.translate(C, C);
    if (o.hl === "armL" || o.hl === "armR" || o.hl === "handL" || o.hl === "handR" || o.hl === "item") {
      if (fam === "down") drawDownArms(og, PXR, lookOf(li, st), key, v, o.hl);
      else drawArms(og, PXR, lookOf(li, st), key, o.hl, zs, fam);
    }
    c = make(N, N);
    const g = c.getContext("2d")!;
    g.drawImage(tinted(all, HL_OFF, true), 0, 0);
    g.drawImage(tinted(one, HL_ON, true), 0, 0);
    elemPics.set(k, c);
  }
  return c;
}
const TAU = Math.PI * 2;

/**
 * Draws one survivor centred at (x, y) facing `face` (rad), in pose `p` (null = the hold of Now). The order is the
 * proposed sprite order: shoes, back piece, weapon, torso, arms, head, head layer, glows.
 */
export function drawSurvivor(g: CanvasRenderingContext2D, x: number, y: number, face: number, p: PoseNow | null, o: Opts): void {
  const s = o.pxr / PXR;
  const st = o.stage ?? 1;
  const look = lookOf(o.li, st);
  const isFt = o.weapon === "flamethrower";
  g.save();
  g.translate(x, y);
  if (o.take === "Now") {
    const running = o.sawRunning === true && o.weapon === "chainsaw" && o.status !== "downed";
    const anim = running ? SURV_SAW_ANIM : SURV_ANIM;
    const br = breath(anim, o.t);
    let jx = 0;
    if (anim.shake) jx = (Math.sin(o.t * 517) * 0.5) * (anim.shake / 68) * o.pxr;
    g.translate(jx, jx * 0.6);
    g.rotate(face + sway(anim, o.t));
    g.scale(br, 1 + (br - 1) * 0.6);
    const body = nowBody(o.li, st);
    const gun = nowGun(o.weapon, running);
    const down = o.status === "downed";
    const tint = (c: HTMLCanvasElement): HTMLCanvasElement => (down ? tinted(c, "#6a6e74") : c);
    sprite(g, tint(gun.base), s);
    sprite(g, tint(isFt ? body.nopack : body.pack), s);
    if (look.head === "prop") {
      const L2 = SURVIVOR_LAYERS.propeller;
      g.save();
      g.translate(L2.anchorR[0] * o.pxr, L2.anchorR[1] * o.pxr);
      g.rotate(o.t * 2 * TAU);
      sprite(g, tint(propPic()), s);
      g.restore();
    }
    if (!down && gun.glow) sprite(g, gun.glow, s, true, glowPulse(anim, o.t));
    g.restore();
    return;
  }
  const take = o.take;
  const fam = FAMILY_OF[o.weapon] as Family;
  const anim = p?.running ? SURV_SAW_ANIM : SURV_ANIM;
  const br = breath(anim, o.t);
  const down = o.status === "downed";
  let jx = 0;
  if (p?.running) jx = Math.sin(o.t * 517) * 0.5 * (1.2 / 68) * o.pxr;
  g.translate(jx, jx * 0.6);
  g.rotate(face + sway(anim, o.t) * (p?.walkM != null ? 0.3 : 1));
  g.scale(br, 1 + (br - 1) * 0.6);
  const R = o.pxr;
  if (down && p) {
    const v = o.downV ?? "A";
    // the weapon on the ground at the right hand, turned
    const wp = weaponPic(o.weapon, { wa: o.wa });
    g.save();
    g.translate(R * (v === "A" ? -0.2 : -0.4), R * 1.15);
    g.rotate(1.75);
    g.translate(-R * 0.9, 0);
    sprite(g, view(wp, "weapon", o), s);
    g.restore();
    const body = downBodyPic(o.li, v, st);
    sprite(g, view(body, "torso", o), s);
    g.save();
    g.translate(R * (DOWN_HEAD[v].x + HEAD_C[0]), 0);
    g.rotate(p.hd);
    g.translate(-R * HEAD_C[0], 0);
    sprite(g, view(headPic(o.li, st), "head", o), s);
    if (look.head === "prop") {
      const L2 = SURVIVOR_LAYERS.propeller;
      g.translate(L2.anchorR[0] * R, L2.anchorR[1] * R);
      g.rotate(o.t * 2 * TAU);
      sprite(g, o.hl ? tinted(propPic(), o.hl === "head" ? HL_ON : HL_OFF, true) : propPic(), s);
    }
    g.restore();
    // the arms last: the wound hand lies on the body, the raised arm is the highest thing (over the head)
    {
      const hv = armsView(o.li, st, "down", v, p.a, o, v);
      const ap = downArmsPic(o.li, v, p.a, st);
      sprite(g, hv ?? (o.plain ? ap.plain : ap.base), s);
    }
    if (p.b && p.mix > 0) {
      const hv = armsView(o.li, st, "down", v, p.b, o, v);
      const ap = downArmsPic(o.li, v, p.b, st);
      sprite(g, hv ?? (o.plain ? ap.plain : ap.base), s, false, p.mix);
    }
    g.restore();
    return;
  }
  if (!p) {
    g.restore();
    return;
  }
  // walking: shoulders roll with the steps; WK-B shoes step under the torso
  let roll = 0;
  let bob = 1;
  if (p.walkM != null) {
    const ph = (p.walkM / (2 * STEP_M)) * TAU;
    roll = 0.05 * Math.sin(ph);
    bob = 1 + 0.01 * Math.abs(Math.sin(ph));
    if (o.feet) {
      const sh = shoePic();
      // the feet step toward where the body goes (facing check: strafing steps sideways, the body faces the aim)
      const d = p.walkDir;
      for (const side of [-1, 1]) {
        const st2 = 0.42 * Math.sin(ph) * side;
        g.save();
        g.translate(R * st2 * Math.cos(d), R * (side * 0.24 + st2 * Math.sin(d)));
        g.rotate(d * 0.5);
        sprite(g, view(sh, "feet", o), s);
        g.restore();
      }
    }
  }
  const kick = p.kick;
  // z (dead-city-model §6 step 6): the leading key decides the order this frame
  const lead = !p.b || p.mix < 0.5 ? p.a : p.b;
  const other = !p.b ? null : lead === p.a ? p.b : p.a;
  const oa = !p.b ? 0 : p.mix < 0.5 ? 2 * p.mix : 2 * (1 - p.mix);
  const wz = weaponZ(fam, lead);
  const torsoAt = (fn: () => void): void => {
    g.save();
    g.translate(R * p.lean, 0);
    g.rotate(p.tw + roll);
    fn();
    g.restore();
  };
  const torsoPart = (part: "pack" | "top"): void => {
    // the torso picture (pack + top), or its two halves when something goes between them (SL-B)
    const look2 = look;
    const withPack = !isFt;
    if (part === "pack" && (!o.sling || !withPack)) return;
    const tp = part === "top" && !o.sling ? torsoPic(o.li, withPack, st) : pic(`torso-${part}/${o.li}/${st}`, "torso half", (gg, r) => drawTorso(gg, r, look2, part === "pack" ? withPack : false, part === "pack" ? "pack" : "torso"));
    if (o.hl) {
      const el: Elem = part === "pack" ? "pack" : o.sling ? "torso" : "torso";
      if (part === "top" && !o.sling && (o.hl === "pack" || o.hl === "torso")) {
        sprite(g, tinted(tp.plain, HL_OFF, true), s);
        const one = pic(`torso-only/${o.li}/${st}/${o.hl}/${withPack}`, "inspector", (gg, r) => drawTorso(gg, r, look2, withPack, o.hl as Elem));
        sprite(g, tinted(one.plain, HL_ON, true), s);
      } else sprite(g, tinted(tp.plain, o.hl === el ? HL_ON : HL_OFF, true), s);
    } else sprite(g, o.plain ? tp.plain : tp.base, s);
  };
  const drawTorsoAll = (): void => {
    // back piece (flamethrower tanks): with the torso, under its top
    torsoAt(() => {
      if (isFt) sprite(g, view(backPic("flamethrower"), "back", o), s);
      torsoPart("pack");
      if (o.sling) {
        // SL-B: over the pack, under the top
        g.save();
        g.translate(-R * 0.62, 0);
        g.rotate(-2.45);
        g.translate(-R * 1.1, 0);
        sprite(g, view(weaponPic(o.sling, { wa: o.wa }), "weapon", o), s * 0.92);
        g.restore();
      }
      torsoPart("top");
    });
  };
  const wpic = weaponPic(o.weapon, { running: p.running, noCan: p.noCan, wa: o.wa });
  const drawWeaponNow = (): void => {
    g.save();
    g.translate(R * (p.w.x - kick), R * p.w.y);
    g.rotate(p.w.a);
    sprite(g, view(wpic, "weapon", o), s);
    g.restore();
  };
  const drawItemNow = (): void => {
    if (!p.item) return;
    const ha = handAt(p.a, p.a.L);
    const hb = p.b ? handAt(p.b, p.b.L) : ha;
    const hand = [ha[0] + (hb[0] - ha[0]) * p.mix, ha[1] + (hb[1] - ha[1]) * p.mix];
    g.save();
    g.translate(R * (hand[0] - kick), R * hand[1]);
    g.rotate(-0.4);
    const ip = itemPic(p.item);
    sprite(g, o.hl ? tinted(ip.plain, o.hl === "item" ? HL_ON : HL_OFF, true) : o.plain ? ip.plain : ip.base, s);
    g.restore();
  };
  /** The arms of one z group (baked pictures, dissolved between keys), moved with the kick; the item under its hand. */
  const drawArmsZ = (z: Z): void => {
    if (zOf(fam, lead, "L") === z) drawItemNow();
    g.save();
    g.translate(-R * kick, 0);
    for (const [k, a] of [[lead, 1], [other, Math.min(1, oa)]] as [Key | null, number][]) {
      if (!k || a <= 0.001) continue;
      if (zOf(fam, k, "L") !== z && zOf(fam, k, "R") !== z) continue;
      const hv = armsView(o.li, st, fam, take, k, o, "A", z);
      const ap = armsPic(o.li, fam, take, k, st, z);
      sprite(g, hv ?? (o.plain ? ap.plain : ap.base), s, false, a);
    }
    g.restore();
  };
  if (wz === "over") {
    // shoulder weapons: torso, arms holding from below, the weapon, arms wrapping over it, arms over all
    drawTorsoAll();
    drawArmsZ("under");
    drawWeaponNow();
    drawArmsZ("over");
    drawArmsZ("top");
  } else {
    // hip weapons: the chest overhangs the weapon and the hands on it
    drawArmsZ("under");
    drawWeaponNow();
    drawArmsZ("over");
    drawTorsoAll();
    drawArmsZ("top");
  }
  // head: its own picture, turned round its centre
  g.save();
  g.translate(R * (HEAD_C[0] + p.lean + p.hx), 0);
  g.rotate(p.hd);
  g.scale(bob, bob);
  g.translate(-R * HEAD_C[0], 0);
  sprite(g, view(headPic(o.li, st), "head", o), s);
  if (look.head === "prop") {
    const L2 = SURVIVOR_LAYERS.propeller;
    g.translate(L2.anchorR[0] * R, L2.anchorR[1] * R);
    g.rotate(o.t * 2 * TAU);
    sprite(g, o.hl ? tinted(propPic(), o.hl === "head" ? HL_ON : HL_OFF, true) : propPic(), s);
  }
  g.restore();
  // the weapon's glow (pilot flames), additive, like today
  if (!o.hl && !o.plain && wpic.glow) {
    g.save();
    g.translate(R * (p.w.x - kick), R * p.w.y);
    g.rotate(p.w.a);
    sprite(g, wpic.glow, s, true, glowPulse(anim, o.t));
    g.restore();
  }
  g.restore();
}

/** Every picture a look needs for a family (A and B), the downed set, and the shared pictures: the bake list. */
export function lookPictures(li: number, fam: Family, take: "A" | "B"): Pic[] {
  const out: Pic[] = [torsoPic(li, true), torsoPic(li, false), headPic(li)];
  for (const k of familyKeys(fam, take)) out.push(...armsPics(li, fam, take, k));
  return out;
}
export function downPictures(li: number, v: "A" | "B"): Pic[] {
  return [downBodyPic(li, v), ...(v === "A" ? DOWN_KEYS : DOWN_KEYS_B).map((k) => downArmsPic(li, v, k))];
}
