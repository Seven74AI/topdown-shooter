/**
 * Story 9.13: the characters' relit frames (take 4's look) and one frame's bake (`charBakeSteps`). Pure: no Phaser,
 * no DOM (canvases from `make`), so the bake worker (`charactersBakeWorker.ts`) imports it. `charactersAtlas.ts`
 * owns the sheets, the kept cache and the worker.
 *
 * Sheets (B13): one texture per look (type + variant: every walk phase, windup and swell stage of that look, plus its
 * glow, sheen and vein pictures), so a picture landing re-uploads only a small sheet; each gun frame has its own.
 * Frame names: the walk loop `zombie_<walker|runner|crawler|screamer|riot>_<v>_w<0..9>`; the other zombies and the guns keep their
 * atlas names (`zombie_spitter_windup_a`, `survivorgun_shotgun_a` …) on their sheet; a primary frame's layers add
 * `_glow`, `_sheen<k>`, `_vein<k>`.
 */
import type { ZombieTypeId } from "@topdown/shared";
import { frameName, variantLetter, type FrameSpec } from "./atlasLayout";
import { drawBloater } from "./bloaterArt";
import { VEIN_STEPS, prepareBloaterFx, type BloaterFxData } from "./charBloaterFx";
import { SHEEN_STEPS, relightCharSteps, sheenSide, sheenStrip } from "./charRelight";
import { drawCrawler2, drawRunner2, drawWalker2 } from "./commonzArt";
import type { MakeCanvas } from "./relight";
import { freeCanvas } from "./canvasRecycle";
import { CHAR_EXTENT_R, drawSurvivorBody, drawSurvivorGun, drawZombie } from "./spriteArt";
import type { ResolvedLook } from "./survivorLook";
import { WEAPON_ART, WEAPON_BACK_ART, drawChainsawRunning } from "./weaponArt";
import { drawPose } from "./zombieAnimArt";
import { ANIM_FRAMES, animFrame, animSheetFor } from "./zombieAnimFrames";
import { walkCrop, walkPxPerR, BODY_SHEET, NEW_ZOMBIE_LOOKS, SLEEPER_PICS, isNewZombie, type Crop, type NewZombieType, type SleeperPic } from "./newZombieFrames";
import { drawFirefighter } from "./firefighterArt";
import { OWNER_LOOK, drawChained } from "./chainedArt";
import { drawDog } from "./chainedDogArt";
import { drawGrabber } from "./grabberArt";
import { drawLineman } from "./linemanArt";
import { drawLooter } from "./looterArt";
import { drawRiot } from "./riotArt";
import { drawScreamer } from "./screamerArt";
import { drawSleeper } from "./sleeperArt";
import { drawStalker } from "./stalkerArt";

/** Frame px per collision radius (`spriteAtlas.ts › CHAR_RX`; repeated: this module must not pull in Phaser). */
export const CHAR_PX_PER_R = 34;
/**
 * B3: the source is drawn at `CHAR_SS` × the output (68 px per radius: the page's output density), so the creases,
 * weave and mottle have the page's size in the frame. The page draws at 136 and outputs 68; at the game's 34 px per
 * radius ss 2 keeps every detail the frame can show (a frame px is 2 page px) at a quarter of ss 4's bake time.
 */
export const CHAR_SS = 2;
/** Walk loop pictures per look (take 4 `LOOP_FRAMES`: crossfaded, so 10 drawings read as smooth motion). */
export const LOOP_FRAMES = 10;
/** The loop types (the new commonz designs; Stories 14.3 / 14.4: the Screamer and the Riot zombie; Stories 15.2 to 15.6: the Sleeper, the Looter, the Stalker, the Firefighter, the Lineman). */
export const LOOP_TYPES = ["walker", "runner", "crawler", "screamer", "riot", "sleeper", "looter", "stalker", "firefighter", "lineman", "grabber", "chained", "chained_dog"] as const;
export type LoopType = (typeof LOOP_TYPES)[number];
export const isLoopType = (t: ZombieTypeId): t is LoopType => (LOOP_TYPES as readonly ZombieTypeId[]).includes(t);

/** Variants per zombie type (`spriteAtlas.ts › ZOMBIE_VARIANTS`). */
const VARIANTS: Readonly<Record<ZombieTypeId, number>> = { walker: 4, runner: 2, crawler: 2, spitter: 2, brute: 5, bloater: 5, ...NEW_ZOMBIE_LOOKS };
const SWELL_STAGES = 3;

export type G = CanvasRenderingContext2D;
/** One relit frame of the character sheets. */
export interface CharArt {
  readonly frame: string;
  readonly sheet: string;
  readonly extent: number;
  /** take 4's row seed (`900 + row × 7`), so the texture noise matches the approved page. */
  readonly seed: number;
  readonly draw: (g: G, r: number) => void;
  /** A primary frame also gets the glow, sheen (and a Bloater's veins and sacs); a loop's phases 1–9 don't (page: phase-0 glow and gloss). */
  readonly primary: boolean;
  /** Its drawing has glowing details (acid, pilot flames): a glow frame is kept for it (a test checks the bake agrees). */
  readonly glows?: boolean;
  /** Story 15.6: what glows on it swings (a Lineman's bare cable ends): the one glow of a walk would hang in the air beside it. Drawn in every picture, no layer. */
  readonly swings?: boolean;
  readonly bloater?: { readonly look: number; readonly s: number; readonly seed: number };
  /** The walk loop's first picture: also baked plain first (B10: the new design shows before its relit picture lands). */
  readonly plainFirst?: boolean;
  /** Story 9.4: the picture's density (px per radius; default `CHAR_PX_PER_R`): the death pictures bake at half. */
  readonly pxPerR?: number;
  /** Choice 27 B: only this part of the square is kept (the texture's frame is trimmed: a view that needs its px reads `realWidth`). */
  readonly crop?: Crop;
  /** Story 15.2: a picture of this cast zombie, baked only when the run needs it (`charactersAtlas.requestCast`). */
  readonly cast?: NewZombieType;
}
/** Story 9.4: a frame's side in px at its own density. */
export const artSide = (a: Pick<CharArt, "extent" | "pxPerR">): number => Math.ceil(2 * a.extent * (a.pxPerR ?? CHAR_PX_PER_R));
/** The kept part of a square picture, in its px. */
export interface ArtBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
/** What of frame `a` lies in the sheet: all of it, or its `crop` rounded out to even px (so that a sheen, at half the size, is cut at the same place). */
export function artBox(a: Pick<CharArt, "extent" | "pxPerR" | "crop">): ArtBox {
  const n = artSide(a);
  const c = a.crop;
  if (!c) return { x: 0, y: 0, w: n, h: n };
  const p = a.pxPerR ?? CHAR_PX_PER_R;
  const lo = (r: number): number => Math.max(0, 2 * Math.floor((n / 2 + r * p) / 2));
  const hi = (r: number): number => Math.min(n, 2 * Math.ceil((n / 2 + r * p) / 2));
  const x = lo(c.x0);
  const y = lo(c.y0);
  return { x, y, w: hi(c.x1) - x, h: hi(c.y1) - y };
}
/** The same of its sheen pictures (`sheenSide`). */
export function sheenBox(a: Pick<CharArt, "extent" | "pxPerR" | "crop">): ArtBox {
  const h = sheenSide(artSide(a));
  if (!a.crop) return { x: 0, y: 0, w: h, h };
  const b = artBox(a);
  return { x: b.x / 2, y: b.y / 2, w: Math.min(h - b.x / 2, b.w / 2), h: Math.min(h - b.y / 2, b.h / 2) };
}

export const walkFrame = (type: LoopType, v: number, k: number): string => `${frameName("zombie", type, variantLetter(v))}_w${k}`;
export const sheetOf = (type: ZombieTypeId, v: number): string => `chars_${type}_${variantLetter(v)}`;
/** A Bloater look's vein pictures live on their own sheet (the biggest part: a landing re-uploads less). */
export const veinSheetOf = (v: number): string => `chars_bloaterveins_${variantLetter(v)}`;
const GUN_SHEETS = new Map<string, string>();
/** The sheet of a gun frame (memoised: the player view asks every frame). */
export function gunSheetOf(gunFrame: string): string {
  let s = GUN_SHEETS.get(gunFrame);
  if (s === undefined) {
    s = `chars_${gunFrame}`;
    GUN_SHEETS.set(gunFrame, s);
  }
  return s;
}
export const glowFrame = (frame: string): string => `${frame}_glow`;
export const sheenFrame = (frame: string, k: number): string => `${frame}_sheen${k}`;
export const veinFrame = (frame: string, k: number): string => `${frame}_vein${k}`;

/** take 4 `ROWS` index → seed. */
const rowSeed = (row: number): number => 900 + row * 7;
/** Rows of take 4's page: survivors 0–8, walkers 9–12, runners 13–14, crawlers 15–16, spitters 17–20, brutes 21–30, bloaters 31–50. */
const ROW = { walker: 9, runner: 13, crawler: 15, spitter: 17, brute: 21, bloater: 31 } as const;
/** The seed the approved plan's pictures of Stories 14.3 / 14.4 were relit with. */
const NEW_ZOMBIE_SEED = rowSeed(1);
/** The seeds the picked page relit SL-B and SL-C with (GR-B and GR-C the same two). */
const SLEEPER_SEEDS = [4013, 4026] as const;
/** And LO-A, LO-B, LO-C; FF-A, FF-B, FF-C and LM-D, LM-H, LM-I the same three; both of RP-A, RP-B, RP-C and of DG-A, DG-B, DG-C. */
const LOOTER_SEEDS = [4000, 4013, 4026] as const;
/** And ST-A, ST-B. */
const STALKER_SEEDS = [4000, 4013] as const;
const newZombieSeed = (type: NewZombieType, v: number): number => (type === "chained" ? (LOOTER_SEEDS[v < OWNER_LOOK ? v >> 1 : v - OWNER_LOOK] as number) : type === "chained_dog" ? (LOOTER_SEEDS[v] as number) : type === "sleeper" || type === "grabber" ? (SLEEPER_SEEDS[v] as number) : type === "looter" || type === "firefighter" || type === "lineman" ? (LOOTER_SEEDS[v] as number) : type === "stalker" ? (STALKER_SEEDS[v] as number) : NEW_ZOMBIE_SEED);
/** A loop look's seed (its attack and death pictures share it). */
const loopSeed = (type: LoopType, v: number): number => (isNewZombie(type) ? newZombieSeed(type, v) : rowSeed(ROW[type] + v));
const LOOP_DRAW: Readonly<Record<LoopType, (g: G, r: number, v: number, ph: number) => void>> = { walker: drawWalker2, runner: drawRunner2, crawler: drawCrawler2, screamer: (g, r, v, ph) => drawScreamer(g, r, v, "walk", ph), riot: (g, r, v, ph) => drawRiot(g, r, v, "walk", ph), sleeper: (g, r, v, ph) => drawSleeper(g, r, v, "walk", ph), looter: (g, r, v, ph) => drawLooter(g, r, v, "sneak", ph), stalker: (g, r, v, ph) => drawStalker(g, r, v, "run", ph), firefighter: (g, r, v, ph) => drawFirefighter(g, r, v, "walk", ph), lineman: (g, r, v, ph) => drawLineman(g, r, v, "walk", ph), grabber: (g, r, v, ph) => drawGrabber(g, r, v, "walk", ph), chained: (g, r, v, ph) => drawChained(g, r, v, "walk", ph), chained_dog: (g, r, v, ph) => drawDog(g, r, v, "walk", ph) };

/** Gun frames (`spriteAtlas.ts › SURVIVOR_GUN_*`), with take 4's survivor row of their weapon. */
const GUN_ROW_WEAPONS = ["shotgun", "assault_rifle", "fire_axe", "chainsaw", "grenade_launcher", "flamethrower", "gas_torch"];
export const GUN_PLAIN = frameName("survivorgun", "plain", "a");
export const GUN_CHAINSAW_RUNNING = frameName("survivorgun", "chainsaw", "b");
export const gunFrameOf = (weapon: string): string => frameName("survivorgun", weapon, "a");

function build(): CharArt[] {
  const out: CharArt[] = [];
  const loop = (type: LoopType): void => {
    for (let v = 0; v < VARIANTS[type]; v++) {
      const draw = LOOP_DRAW[type];
      for (let k = 0; k < LOOP_FRAMES; k++) {
        out.push({ frame: walkFrame(type, v, k), sheet: sheetOf(type, v), extent: CHAR_EXTENT_R[type], seed: loopSeed(type, v), ...(walkPxPerR(type) === undefined ? {} : { pxPerR: walkPxPerR(type) as number }), ...(walkCrop(type) ? { crop: walkCrop(type) as Crop } : {}), draw: (g, r) => draw(g, r, v, k / LOOP_FRAMES), primary: k === 0, ...(k === 0 ? { plainFirst: true } : {}), ...(type === "lineman" ? { swings: true } : {}), ...(isNewZombie(type) ? { cast: type } : {}) });
      }
    }
  };
  // Story 15.2: the still bodies lie in every street from the start (a plain picture first, like the walks)
  for (let v = 0; v < VARIANTS.sleeper; v++) {
    const f = SLEEPER_PICS[0] as SleeperPic;
    out.push({ frame: animFrame("sleeper", v, f.key), sheet: BODY_SHEET, extent: f.ext, pxPerR: f.pxPerR, seed: newZombieSeed("sleeper", v), draw: (g, r) => drawSleeper(g, r, v, f.pose), primary: false, plainFirst: true });
  }
  // B25 bake order: what the first build phase and wave 1 show first (walkers, the guns; the bodies jump the queue on
  // their own), then the types of later waves: runners, crawlers, spitters, brutes, bloaters
  loop("walker");
  const gun = (frame: string, row: number, draw: (g: G, r: number) => void): CharArt => ({ frame, sheet: gunSheetOf(frame), extent: CHAR_EXTENT_R.survivor, seed: rowSeed(row), draw, primary: true });
  out.push(gun(GUN_PLAIN, 0, (g, r) => drawSurvivorGun(g, r)));
  const flames = new Set(["flamethrower", "gas_torch"]);
  for (const [i, w] of GUN_ROW_WEAPONS.entries()) {
    const art = WEAPON_ART[w];
    if (art) out.push({ ...gun(gunFrameOf(w), 1 + i, (g, r) => drawSurvivorGun(g, r, (c, rr) => art(c, "held", rr), WEAPON_BACK_ART[w])), ...(flames.has(w) ? { glows: true } : {}) });
  }
  for (const w of Object.keys(WEAPON_ART)) {
    const art = WEAPON_ART[w];
    if (!GUN_ROW_WEAPONS.includes(w) && art) out.push(gun(gunFrameOf(w), 0, (g, r) => drawSurvivorGun(g, r, (c, rr) => art(c, "held", rr), WEAPON_BACK_ART[w])));
  }
  out.push(gun(GUN_CHAINSAW_RUNNING, 8, (g, r) => drawSurvivorGun(g, r, (c, rr) => drawChainsawRunning(c, "held", rr))));
  loop("runner");
  loop("crawler");
  for (let v = 0; v < VARIANTS.spitter; v++) {
    for (const wu of [false, true]) {
      const name = wu ? `${frameName("zombie", "spitter", "windup")}_${variantLetter(v)}` : frameName("zombie", "spitter", variantLetter(v));
      out.push({ frame: name, sheet: sheetOf("spitter", v), extent: CHAR_EXTENT_R.spitter, seed: rowSeed(ROW.spitter + v * 2 + (wu ? 1 : 0)), draw: (g, r) => drawZombie(g, "spitter", r, v, wu), primary: true, glows: true });
    }
  }
  for (let v = 0; v < VARIANTS.brute; v++) {
    for (const wu of [false, true]) {
      const name = wu ? `${frameName("zombie", "brute", "windup")}_${variantLetter(v)}` : frameName("zombie", "brute", variantLetter(v));
      out.push({ frame: name, sheet: sheetOf("brute", v), extent: CHAR_EXTENT_R.brute, seed: rowSeed(ROW.brute + v * 2 + (wu ? 1 : 0)), draw: (g, r) => drawZombie(g, "brute", r, v, wu), primary: true, ...(v === 1 ? { glows: true } : {}) }); // BR2's hi-vis orange reads as glowing on the page too
    }
  }
  for (let v = 0; v < VARIANTS.bloater; v++) {
    for (let st = 0; st <= SWELL_STAGES; st++) {
      const name = st === 0 ? frameName("zombie", "bloater", variantLetter(v)) : `${frameName("zombie", "bloater", `swell${st}`)}_${variantLetter(v)}`;
      const row = ROW.bloater + v * 4 + st;
      out.push({ frame: name, sheet: sheetOf("bloater", v), extent: CHAR_EXTENT_R.bloater, seed: rowSeed(row), draw: (g, r) => drawBloater(g, r, v, st / SWELL_STAGES), primary: true, bloater: { look: v, s: st / SWELL_STAGES, seed: 1300 + row * 17 } });
    }
  }
  // The cast zombies (Story 15.1): only the ones this run has, asked for once its cast is drawn
  loop("screamer");
  loop("riot");
  loop("sleeper");
  loop("looter");
  loop("stalker");
  loop("firefighter");
  loop("lineman");
  loop("grabber");
  loop("chained");
  loop("chained_dog");
  // Story 9.4: the attack and death pictures of every look, last (a strike or a fall shows only once its picture is
  // in: `charReady`); each look's on its own sheet. The seed is the look's own (its walk / plain row): the relit noise
  // matches the picture it animates.
  const lookSeed: Readonly<Record<ZombieTypeId, (v: number) => number>> = { walker: (v) => rowSeed(ROW.walker + v), runner: (v) => rowSeed(ROW.runner + v), crawler: (v) => rowSeed(ROW.crawler + v), spitter: (v) => rowSeed(ROW.spitter + v * 2), brute: (v) => rowSeed(ROW.brute + v * 2), bloater: (v) => rowSeed(ROW.bloater + v * 4), screamer: (v) => newZombieSeed("screamer", v), riot: (v) => newZombieSeed("riot", v), sleeper: (v) => newZombieSeed("sleeper", v), looter: (v) => newZombieSeed("looter", v), stalker: (v) => newZombieSeed("stalker", v), firefighter: (v) => newZombieSeed("firefighter", v), lineman: (v) => newZombieSeed("lineman", v), grabber: (v) => newZombieSeed("grabber", v), chained: (v) => newZombieSeed("chained", v), chained_dog: (v) => newZombieSeed("chained_dog", v) };
  for (const type of ["walker", "runner", "crawler", "spitter", "brute", "bloater", "screamer", "riot", "sleeper", "looter", "stalker", "firefighter", "lineman", "grabber", "chained", "chained_dog"] as const) {
    for (let v = 0; v < VARIANTS[type]; v++) {
      for (const f of ANIM_FRAMES[type]) {
        const sheet = animSheetFor(type, v, f.key);
        if (sheet === BODY_SHEET) continue; // above
        out.push({ frame: animFrame(type, v, f.key), sheet, extent: f.ext, pxPerR: f.pxPerR, ...(f.crop ? { crop: f.crop } : {}), seed: lookSeed[type](v), draw: (g, r) => drawPose(g, type, r, v, f.pose), primary: f.glows === true, ...(f.glows ? { glows: true } : {}), ...(isNewZombie(type) ? { cast: type } : {}) });
      }
    }
  }
  return out;
}

/** B25: the first wave's set (walk loops of the Walkers and every gun frame): the bake reports when it is in. */
export const isWaveOneFrame = (frame: string): boolean => frame.startsWith("zombie_walker_") || frame.startsWith("survivorgun_");

let arts: readonly CharArt[] | null = null;
let byFrame: ReadonlyMap<string, CharArt> | null = null;
/** Every relit character frame, in bake order. */
export function charArts(): readonly CharArt[] {
  arts ??= build();
  return arts;
}
export function charArt(frame: string): CharArt | undefined {
  byFrame ??= new Map(charArts().map((a) => [a.frame, a]));
  return byFrame.get(frame);
}
/** Every sheet's texture key, in bake order. */
export function charSheets(): readonly string[] {
  const out = new Set<string>();
  for (const a of charArts()) {
    out.add(a.sheet);
    if (a.bloater) out.add(veinSheetOf(a.bloater.look));
  }
  return [...out];
}
export const frameSide = (extent: number): number => Math.ceil(2 * extent * CHAR_PX_PER_R);

/** A sheet's frame specs: each frame, and for a primary its glow, sheen steps (and a Bloater's vein steps). */
export function charSheetSpecs(sheet: string): FrameSpec[] {
  const out: FrameSpec[] = [];
  for (const a of charArts()) {
    const n = artSide(a);
    const { w, h } = artBox(a);
    if (a.bloater && veinSheetOf(a.bloater.look) === sheet) for (let k = 0; k < VEIN_STEPS; k++) out.push({ name: veinFrame(a.frame, k), w: n, h: n });
    if (a.sheet !== sheet) continue;
    out.push({ name: a.frame, w, h });
    if (!a.primary) continue;
    if (a.glows) out.push({ name: glowFrame(a.frame), w, h });
    const s = sheenBox(a);
    for (let k = 0; k < SHEEN_STEPS; k++) out.push({ name: sheenFrame(a.frame, k), w: s.w, h: s.h });
  }
  return out;
}

/** A frame's bake result (canvases of the frame's size; strips side by side). */
export interface CharBaked {
  readonly base: HTMLCanvasElement;
  readonly glow: HTMLCanvasElement | null;
  /** `SHEEN_STEPS` sheen pictures side by side (primary frames). */
  readonly sheen: HTMLCanvasElement | null;
  /** `VEIN_STEPS` vein pictures side by side (Bloaters). */
  readonly veins: HTMLCanvasElement | null;
  readonly bloater: BloaterFxData | null;
  /** The plain drawing only (B10's first picture of a new design), not relit. */
  readonly plain: boolean;
}

/** Draws `draw` centred in a new `side` px canvas at `pxPerR`. */
export function drawCentred(make: MakeCanvas, side: number, pxPerR: number, draw: (g: G, r: number) => void): HTMLCanvasElement {
  const c = make(side, side);
  const g = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  g.translate(side / 2, side / 2);
  draw(g, pxPerR);
  return c;
}

/**
 * One picture's bake, resumable: draws the source at `CHAR_SS`×, relights it (yields per band / row), then the glow,
 * the sheen strip and a Bloater's veins and sacs. `plain`: only the drawing at the frame's size (B10).
 */
export function* charBakeSteps(draw: (g: G, r: number) => void, extent: number, seed: number, primary: boolean, bloater: CharArt["bloater"], make: MakeCanvas, plain = false, pxPerR = CHAR_PX_PER_R): Generator<number, CharBaked, void> {
  const n = Math.ceil(2 * extent * pxPerR);
  if (plain) {
    const base = drawCentred(make, n, pxPerR, draw);
    yield n * n;
    return { base, glow: null, sheen: null, veins: null, bloater: null, plain: true };
  }
  const W = n * CHAR_SS;
  const src = drawCentred(make, W, pxPerR * CHAR_SS, draw);
  try {
    yield (W * W) >> 3;
    const lit = yield* relightCharSteps(src, n, CHAR_SS, pxPerR * CHAR_SS, seed, make);
    let veins: HTMLCanvasElement | null = null;
    let bfx: BloaterFxData | null = null;
    if (bloater) {
      const p = prepareBloaterFx(lit.base, lit.glow, bloater.look, bloater.s, bloater.seed, CHAR_PX_PER_R, CHAR_PX_PER_R / 68, make);
      veins = p.veins;
      bfx = p.fx;
      yield n * n * 4;
    }
    const sheen = primary ? sheenStrip(lit.gloss, n, make) : null;
    freeCanvas(lit.gloss);
    if (sheen) yield n * n;
    if (!primary) freeCanvas(lit.glow); // review L7: only primary frames keep a glow
    return { base: lit.base, glow: primary ? lit.glow : null, sheen, veins, bloater: bfx, plain: false };
  } finally {
    freeCanvas(src);
  }
}

/** Part `b` of each of the `steps` pictures side by side in `src`; `src` is freed. */
function cut(src: HTMLCanvasElement, b: ArtBox, make: MakeCanvas, steps = 1): HTMLCanvasElement {
  const c = make(b.w * steps, b.h);
  const g = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  const side = src.width / steps;
  for (let k = 0; k < steps; k++) g.drawImage(src, k * side + b.x, b.y, b.w, b.h, k * b.w, 0, b.w, b.h);
  freeCanvas(src);
  return c;
}
/** Choice 27 B: a picture with a `crop` is baked whole (the light is the same) and only that part is kept. */
function cropBaked(a: CharArt, r: CharBaked, make: MakeCanvas): CharBaked {
  if (!a.crop) return r;
  const b = artBox(a);
  return { ...r, base: cut(r.base, b, make), glow: r.glow && cut(r.glow, b, make), sheen: r.sheen && cut(r.sheen, sheenBox(a), make, SHEEN_STEPS) };
}

/** A frame's bake (`charArt(frame)`); `plain` for B10's first picture. */
export function* charFrameSteps(a: CharArt, make: MakeCanvas, plain = false): Generator<number, CharBaked, void> {
  const r = cropBaked(a, yield* charBakeSteps(a.draw, a.extent, a.seed, a.primary, a.bloater, make, plain, a.pxPerR ?? CHAR_PX_PER_R), make);
  if (!a.swings || !r.glow) return r;
  freeCanvas(r.glow);
  return { ...r, glow: null };
}

/** take 4's survivor row seed (the Pistol row: the body the page relit with the default gun). */
export const BODY_SEED = rowSeed(0);
/** A survivor body (Story 7.9's per-player picture, with or without the pack), relit; no glow layer (B14). */
export function* bodyBakeSteps(look: ResolvedLook, withPack: boolean, make: MakeCanvas): Generator<number, CharBaked, void> {
  const r = yield* charBakeSteps((g, rr) => drawSurvivorBody(g, rr, look, withPack, false), CHAR_EXTENT_R.survivor, BODY_SEED, true, undefined, make);
  freeCanvas(r.glow);
  return { ...r, glow: null };
}
