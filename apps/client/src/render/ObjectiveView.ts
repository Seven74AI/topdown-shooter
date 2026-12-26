import { EVENT_ATLAS, EVENT_FRAMES } from "./city/eventArt";
import type { EdgeMarks } from "./split/edgeMarks";
import type * as Phaser from "phaser";
import { ensureObjectiveArt, objectiveArtReady, pumpObjectiveArt, requestObjectiveArt } from "./city/objectiveBake";
import { guardTextures } from "./city/canvasTexture";
import {
  AMBER_HEX, ARC_SEGS, FX_ARC_BAND, FX_ARC_SEG, FX_ARROW, FX_DISC, FX_HALO, FX_PULSE, FX_TIP, FX_TIP_ARC, FX_WASH, LAMPW_HEX, MARKER_AMBER, MARKER_WHITE, OBJECTIVE_FX, PIN, PULSE_R, RING_BANDS, WHITE_HEX,
  dashFrame, dashSpan, dashStart, ensureObjectiveFx, fxPlace, type MarkerIcon, type RingBand,
} from "./city/objectiveFx";
import { objectiveSheetSpec } from "./city/objectiveFrames";
import { MAX_OPS, OpList, opsOf, overPeople, type Op } from "./city/objectiveParts";
import { LIGHT_DIR, nightAt } from "./city/palette";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { FIRE_STRENGTH, TINT_FIRE, TINT_FLOOD, type DarknessPlan } from "./darkness/darknessPlan";
import { placeEventArrow, type EventArrowPlace, type Insets, type ScreenRect } from "./eventArrow";
import { fxLow, glowK } from "./fx/fxQuality";
import { LightList, MAX_LIGHTS, POOLS, lampLights, poolLights, type Light } from "./objectiveLights";
import { ObjectiveClock, PIN_Y, c01, lerp, newObjectiveLook, newParts, objectiveLook, partsAt, type ObjectiveCode, type ObjectiveLook, type ObjectiveSeen } from "./objectivePlan";

/**
 * Story 14.5: the side objective on screen, as the approved plan draws it (`docs/art/14-5`): the light it throws on the ground, the
 * shared hold ring, the prop put together from its parts, its lamps, and the marker over it or at the screen's edge. The rules'
 * state comes in as an `ObjectiveShown`; everything drawn follows from it (`objectivePlan.ts`, `objectiveParts.ts`,
 * `objectiveLights.ts`). Sprites are pooled and nothing is allocated per frame.
 *
 * Depths: the light, the ring, the prop and its lamps lie on the ground, over blood and puddles and under every building,
 * zombie and survivor; the radio case's aerial hangs above them all. In a blackout the ring moves above the dark (as the
 * helicopter pad's) and the prop's lamps cut it (`addLights`); the marker is always above it, as the events'.
 */
const POOL_DEPTH = 2.96;
const RING_DEPTH = 2.962;
const BODY_DEPTH = 2.964;
const LAMP_DEPTH = 2.966;
/** Over survivors (10), what they carry and who stands on a wall (10.45); under fog, embers and the dark. */
const OVER_DEPTH = 10.5;
const GIFT_DEPTH = 10.49;
const GIFT_DARK_DEPTH = ABOVE_DARK.teammate + 0.002;
/** A shadow's way for every metre its part is carried up (the drawing kit's). */
const SHADOW_K = 0.36;
/** The night street's level at the plan's own stage (2, full night): the props take the street's other stages in proportion. */
const NIGHT_TINT = [180, 186, 200] as const;
/** The prop is not drawn when its middle is farther than this outside the view (m). */
const VIEW_MARGIN_M = 5.5;
/** The marker keeps this far inside the view (m), and its tip this much more from the top edge (its disc is above it). */
const PIN_EDGE_M = 0.65;
const PIN_TOP_M = 0.75;
/** Half the marker's disc with its arc, and the gap kept between its tip and the HUD below it. */
const PIN_HALF_M = 0.52;
const PIN_CLEAR_M = 0.1;
/** The edge marker's reach (m): its arrow's tip. */
export const EDGE_REACH_M = 0.78;
/** The ammo truck's flash on a weapon: how far ahead of the survivor, its radius (m) and strength. */
const GIFT_AHEAD_M = 0.4;
const GIFT_R_M = 0.9;
const GIFT_A = 0.95;
const MAX_GIFTS = 4;
const LATE_FADE_S = 0.4;
/** In the dark the blinking lamp opens it this much less than the work lamps. */
const DARK_IDLE_K = 0.75;

export const ICON_OF: Readonly<Record<ObjectiveCode, MarkerIcon>> = { "GN-E": "lamp", "AT-A": "rounds", "AT-B": "rounds", "RD-A": "aerial", "RD-B": "aerial" };

/** One side objective as the scene sees it this frame. */
export interface ObjectiveShown extends ObjectiveSeen {
  /** Changes with every new objective. */
  readonly id: number;
  readonly code: ObjectiveCode;
  readonly x: number;
  readonly y: number;
  /** How long the job takes: one dash each second. */
  readonly holdS: number;
}
/** The camera and the screen, as the event markers take them (m; px; px per CSS px). */
export interface ObjectiveCam {
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  sw: number;
  sh: number;
  k: number;
  insets: Insets;
}
/** A survivor whose weapon may flash. */
export interface GiftTaker {
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
}

type Img = Phaser.GameObjects.Image;
const ADD = 1; // Phaser.BlendModes.ADD
const hexNum = (s: string): number => parseInt(s.slice(1), 16);
const PIN_AMBER = hexNum(MARKER_AMBER);
const PIN_WHITE = hexNum(MARKER_WHITE);
const dimmed = (c: number, k: number): number => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);

/** The props' tint at a decay stage: the street's own light there against the plan's stage. */
export function objectiveTint(stage: number): number {
  const at = nightAt(stage).ambient.split(",").map(Number);
  const ref = nightAt(2).ambient.split(",").map(Number);
  // the square root: lamps, moon and the props' own light keep part of it, as they do on the cars
  const c = NIGHT_TINT.map((v, i) => Math.min(255, Math.round(v * Math.sqrt((at[i] as number) / (ref[i] as number)))));
  return ((c[0] as number) << 16) | ((c[1] as number) << 8) | (c[2] as number);
}

/** One layer of sprites round the prop's middle, faded as one picture. */
class Sheet {
  readonly root: Phaser.GameObjects.Container;
  readonly imgs: Img[] = [];
  private used = 0;
  private shown = 0;
  private fade: { active: boolean; colorMatrix: { set(m: number[]): unknown } } | null = null;
  private readonly matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
    private readonly key: string,
    private readonly blend: number,
    private readonly asOne: boolean,
  ) {
    this.root = scene.add.container(0, 0).setDepth(depth).setVisible(false);
  }
  begin(): void {
    this.used = 0;
  }
  next(key = this.key): Img {
    let i = this.imgs[this.used];
    if (!i) {
      i = this.scene.add.image(0, 0, key);
      if (this.blend) i.setBlendMode(this.blend);
      this.root.add(i);
      this.imgs.push(i);
    }
    this.used++;
    if (this.used > this.shown) {
      i.setVisible(true);
      this.shown = this.used;
    }
    return i;
  }
  /** Hides what this frame didn't use; the whole layer at `alpha`. */
  end(x: number, y: number, alpha: number): void {
    for (let i = this.used; i < this.shown; i++) (this.imgs[i] as Img).setVisible(false);
    this.shown = this.used;
    const on = this.used > 0 && alpha > 0.004;
    this.root.setVisible(on);
    if (!on) return;
    this.root.setPosition(x, y);
    if (!this.asOne) {
      this.root.setAlpha(alpha);
      return;
    }
    // parts lie over each other: fading each one alone would show the lower ones through the upper ones
    if (alpha < 1 && !this.fade) {
      this.root.enableFilters();
      this.fade = (this.root.filters?.internal.addColorMatrix() as unknown as Sheet["fade"]) ?? null;
    }
    if (this.fade) {
      this.fade.active = alpha < 1;
      this.matrix[18] = alpha;
      if (alpha < 1) this.fade.colorMatrix.set(this.matrix);
      this.root.setAlpha(1);
    } else this.root.setAlpha(alpha);
  }
  hide(): void {
    this.root.setVisible(false);
  }
}

export class ObjectiveView {
  /** Story 16.5 (a TV): this frame's marks go here, and nothing is drawn at the edge; null: today's edge arrow. */
  marks: EdgeMarks | null = null;
  private readonly pool: Sheet;
  private readonly ring: Sheet;
  private readonly body: Sheet;
  private readonly lamps: Sheet;
  private readonly over: Sheet;
  private readonly overLamp: Sheet;
  private readonly marker: Phaser.GameObjects.Container;
  private readonly pulse: Img;
  private readonly tip: Img;
  private readonly arrow: Img;
  private readonly band: Img;
  private readonly segs: Img[] = [];
  private readonly disc: Img;
  private readonly gifts: Img[] = [];
  private readonly clock = new ObjectiveClock();
  private readonly look: ObjectiveLook = newObjectiveLook();
  private readonly parts = newParts();
  private readonly ops = new OpList();
  private readonly lights = new LightList();
  private readonly edgeAt: EventArrowPlace = { x: 0, y: 0, angle: 0, side: 0 };
  private readonly pinAt = { x: 0, y: 0 };
  private readonly pinAvoid: ScreenRect[] = [];
  private onEdge = false;
  private id = -1;
  private code: ObjectiveCode | null = null;
  private x = 0;
  private y = 0;
  private tint = 0xffffff;
  private tintStage = -1;
  private readonly dashes = new Map<number, Readonly<Record<RingBand, string>>>();
  private frameNo = 0;
  private holdS = 0;
  /** The pictures came after the prop did (a slow phone, a late join): it fades in then, its lamps with it, not at once. */
  private late = 0;

  /** `holdS`: how long each objective takes (one dash a second); `ringM`: how far the hold reaches (both the rules' numbers). */
  constructor(
    scene: Phaser.Scene,
    holdS: readonly number[],
    private readonly ringM: number,
  ) {
    guardTextures("ensureObjectiveFx", () => ensureObjectiveFx(scene, holdS, ringM));
    guardTextures("ensureObjectiveArt", () => ensureObjectiveArt(scene));
    for (const n of holdS) this.dashes.set(n, Object.fromEntries(RING_BANDS.map((b) => [b, dashFrame(n, b)])) as Record<RingBand, string>);
    const asOne = !fxLow();
    this.pool = new Sheet(scene, POOL_DEPTH, OBJECTIVE_FX, ADD, false);
    this.ring = new Sheet(scene, RING_DEPTH, OBJECTIVE_FX, 0, false);
    this.body = new Sheet(scene, BODY_DEPTH, OBJECTIVE_FX, 0, asOne);
    this.lamps = new Sheet(scene, LAMP_DEPTH, OBJECTIVE_FX, ADD, false);
    this.over = new Sheet(scene, OVER_DEPTH, OBJECTIVE_FX, 0, asOne);
    this.overLamp = new Sheet(scene, OVER_DEPTH + 0.001, OBJECTIVE_FX, ADD, false);
    this.marker = scene.add.container(0, 0).setDepth(ABOVE_DARK.marker).setVisible(false);
    const img = (frame: string): Img => {
      const i = scene.add.image(0, 0, OBJECTIVE_FX, frame);
      stand(i, frame);
      this.marker.add(i);
      return i;
    };
    this.pulse = img(FX_PULSE[0] as string);
    this.tip = img(FX_TIP);
    this.arrow = img(FX_ARROW);
    this.band = img(FX_ARC_BAND);
    for (let i = 0; i < ARC_SEGS; i++) this.segs.push(img(FX_ARC_SEG).setRotation((i / ARC_SEGS) * Math.PI * 2));
    this.disc = img(FX_DISC.lamp[0]);
    for (let i = 0; i < MAX_GIFTS; i++) {
      const g = scene.add.image(0, 0, OBJECTIVE_FX, FX_HALO).setBlendMode(ADD).setTint(LAMPW_HEX).setDepth(GIFT_DEPTH).setVisible(false);
      stand(g, FX_HALO, GIFT_R_M, GIFT_R_M);
      this.gifts.push(g);
    }
  }

  /** The look is known already, though it isn't there yet: its pictures are baked ahead. */
  prepare(code: string): void {
    if (code in ICON_OF) requestObjectiveArt(code as ObjectiveCode);
  }

  /**
   * One frame. `s`: the objective (null: none); `stage`: the decay stage; `dark`: a blackout is on; `avoid`: the HUD's and the other
   * arrows' rects (px) the edge marker keeps off; `line`: the status line's rect, which only the marker over the prop keeps off.
   */
  update(s: ObjectiveShown | null, dtS: number, cam: Readonly<ObjectiveCam>, stage: number, dark: boolean, avoid: readonly ScreenRect[], line: ScreenRect | null = null): void {
    pumpObjectiveArt(this.frameNo++);
    if (!s) {
      this.hide();
      return;
    }
    if (s.id !== this.id) {
      this.id = s.id;
      this.code = s.code;
      this.clock.reset(s.code === "AT-A" || s.code === "AT-B");
      this.edgeAt.side = 0;
      requestObjectiveArt(s.code);
      this.late = objectiveArtReady(s.code) ? 1 : 0;
    }
    if (this.late < 1 && objectiveArtReady(s.code)) this.late = s.ageS < 1 ? 1 : Math.min(1, this.late + dtS / LATE_FADE_S);
    this.x = s.x;
    this.y = s.y;
    if (stage !== this.tintStage) {
      this.tintStage = stage;
      this.tint = objectiveTint(stage);
    }
    const l = objectiveLook(this.look, this.clock.update(s, dtS));
    partsAt(this.parts, l.u, l.v);
    const m = VIEW_MARGIN_M;
    const inView = s.x > cam.vx - m && s.x < cam.vx + cam.vw + m && s.y > cam.vy - m && s.y < cam.vy + cam.vh + m;
    if (inView) {
      this.ring.root.setDepth(dark ? ABOVE_DARK.pad : RING_DEPTH);
      this.drawLights(s.code, l);
      this.drawRing(s.holdS, l);
      this.drawParts(s.code, l);
    } else this.hideProp();
    this.placeMarker(s, l, cam, avoid, line);
  }

  /** In a blackout: the lamps open the dark round the prop, amber, then the streetlights' warm white. */
  addLights(plan: DarknessPlan): void {
    const l = this.look;
    if (this.id < 0 || !this.code) return;
    const [idle, held, done] = POOLS[this.code];
    const a = l.alpha * this.late * FIRE_STRENGTH;
    this.discs(plan, held, l.work * a, TINT_FIRE);
    this.discs(plan, idle, l.beacon * (1 - l.work) * DARK_IDLE_K * a, TINT_FIRE);
    this.discs(plan, done, l.white * a, TINT_FLOOD);
    if (this.code === "RD-B") this.discs(plan, DARK_CASE, l.white * a, TINT_FLOOD); // its lamps stand away from the radio, whose screen is lit too
  }
  private discs(plan: DarknessPlan, list: readonly (readonly [number, number, number, number])[], strength: number, tint: number): void {
    if (strength < 0.05) return;
    for (let i = 0; i < list.length; i++) {
      const h = list[i] as readonly [number, number, number, number];
      plan.addDisc(this.x + h[0], this.y + h[1], h[2], strength, tint);
    }
  }

  /** The ammo truck's gift: a warm flash on every survivor's weapon. Call `giftsBegin`, `gift` for each one alive, `giftsEnd`. */
  giftsBegin(): void {
    this.nGifts = 0;
  }
  gift(p: GiftTaker, dark: boolean): void {
    const a = this.id >= 0 ? this.look.gift * GIFT_A : 0;
    if (a <= 0.004 || this.nGifts >= MAX_GIFTS) return;
    const n = Math.hypot(p.facingX, p.facingY) || 1;
    (this.gifts[this.nGifts++] as Img)
      .setPosition(p.x + (p.facingX / n) * GIFT_AHEAD_M, p.y + (p.facingY / n) * GIFT_AHEAD_M)
      .setDepth(dark ? GIFT_DARK_DEPTH : GIFT_DEPTH)
      .setAlpha(a)
      .setVisible(true);
  }
  giftsEnd(): void {
    for (let i = this.nGifts; i < MAX_GIFTS; i++) (this.gifts[i] as Img).setVisible(false);
  }
  private nGifts = 0;

  /** The edge marker as placed this frame (screen px), for the other arrows to keep off it; null: not at the edge. */
  edgeArrowAt(): Readonly<EventArrowPlace> | null {
    return this.onEdge ? this.edgeAt : null;
  }
  /** What is drawn now (tests, stills). */
  get shownLook(): Readonly<ObjectiveLook> {
    return this.look;
  }

  private hide(): void {
    if (this.id < 0) return;
    this.id = -1;
    this.code = null;
    this.look.gift = 0;
    this.hideProp();
    this.marker.setVisible(false);
    this.onEdge = false;
  }
  private hideProp(): void {
    this.pool.hide();
    this.ring.hide();
    this.body.hide();
    this.lamps.hide();
    this.over.hide();
    this.overLamp.hide();
  }

  private drawLights(c: ObjectiveCode, l: ObjectiveLook): void {
    const k = glowK();
    this.pool.begin();
    this.putLights(poolLights(this.lights, c, l), this.pool, this.pool, k);
    this.pool.end(this.x, this.y, l.alpha * this.late);
    this.lamps.begin();
    this.overLamp.begin();
    // the "glow" setting dims the bloom; a lamp still says whether it is on
    this.putLights(lampLights(this.lights, c, this.parts, l), this.lamps, this.overLamp, k);
    this.lamps.end(this.x, this.y, l.alpha * this.late);
    this.overLamp.end(this.x, this.y, l.alpha * this.late);
  }
  private putLights(list: LightList, under: Sheet, over: Sheet, k: number): void {
    for (let i = 0; i < list.n && i < MAX_LIGHTS; i++) {
      const o = list.lights[i] as Light;
      const img = (o.over ? over : under).next().setFrame(o.frame);
      stand(img, o.frame, o.sx, o.sy);
      img.setPosition(o.x, o.y).setTint(o.tint).setAlpha(o.alpha * (o.frame === FX_HALO ? k : 0.5 + 0.5 * k));
    }
  }

  private drawRing(holdS: number, l: ObjectiveLook): void {
    const f = this.dashes.get(holdS);
    this.holdS = holdS;
    this.ring.begin();
    if (l.ringA > 0.004 && f) {
      const col = l.flash > 0 ? LAMPW_HEX : AMBER_HEX;
      if (l.ringOn > 0) this.ringSprite(FX_WASH, 0, col, 0.13 * l.ringOn, 1);
      const lit = l.u * holdS;
      const step = (Math.PI * 2) / holdS;
      const from = -Math.PI / 2 + dashStart(this.ringM);
      for (let i = 0; i < holdS; i++) {
        const a = from + i * step;
        if (l.flash > 0) {
          this.ringSprite(f.thick, a, WHITE_HEX, 1, 1);
          this.ringSprite(f.flash, a, LAMPW_HEX, 0.24, 1);
          continue;
        }
        this.ringSprite(f.thin, a, AMBER_HEX, lerp(0.42, 0.3, l.ringOn), 1);
        const k = c01(lit - i);
        if (k > 0) {
          this.ringSprite(f.thick, a, AMBER_HEX, lerp(0.6, 0.95, l.ringOn), k);
          if (l.ringOn > 0) this.ringSprite(f.band, a, AMBER_HEX, 0.16 * l.ringOn, k);
        }
        if (l.next > 0 && i === Math.floor(lit)) this.ringSprite(f.thick, a, AMBER_HEX, 0.95 * l.next, 1);
      }
    }
    this.ring.end(this.x, this.y, l.ringA);
  }
  /** `k`: only the first part of the dash. */
  private ringSprite(frame: string, a: number, tint: number, alpha: number, k: number): void {
    const img = this.ring.next().setFrame(frame);
    stand(img, frame);
    img.setPosition(0, 0).setRotation(a).setTint(tint).setAlpha(alpha);
    if (k < 1) {
      const p = fxPlace(frame);
      img.setCrop(0, 0, img.width, (p.oy * p.h + this.ringM * Math.sin(dashSpan(this.holdS, this.ringM) * k)) * p.px);
    } else img.isCropped = false;
  }

  private drawParts(c: ObjectiveCode, l: ObjectiveLook): void {
    this.body.begin();
    this.over.begin();
    if (objectiveArtReady(c)) {
      const spec = objectiveSheetSpec(c);
      const list = opsOf(this.ops, c, l.u, this.parts, l.glass);
      for (let i = 0; i < list.n && i < MAX_OPS; i++) {
        const o = list.ops[i] as Op;
        const p = spec.pics.get(o.pic);
        if (!p) continue;
        const to = overPeople(c, o.el) ? this.over : this.body;
        if (p.shade && o.shadow) putOp(to.next(spec.key), spec.key, p.shade, p.shadeAt, o, true, 0xffffff);
        putOp(to.next(spec.key), spec.key, p.frame, p.at, o, false, this.tint);
      }
    }
    this.body.end(this.x, this.y, l.alpha * this.late);
    this.over.end(this.x, this.y, l.alpha * this.late);
  }

  private markEdge(marks: EdgeMarks, s: ObjectiveShown, l: ObjectiveLook, col: number, white: boolean): void {
    const frame = FX_DISC[ICON_OF[s.code]][white ? 1 : 0];
    const m = marks.add(s.x, s.y, this.disc.texture.key, frame, EVENT_ATLAS, EVENT_FRAMES.arrowTipWhite);
    m.disc.scale = fxPlace(frame).w / (2 * PIN.disc); // the frame has room round its disc
    m.tip.tint = col;
    m.alpha = l.pinA;
    m.arc = l.arc;
    m.arcRgb = dimmed(col, lerp(0.5, 1, l.dim));
  }

  private placeMarker(s: ObjectiveShown, l: ObjectiveLook, cam: Readonly<ObjectiveCam>, avoid: readonly ScreenRect[], line: ScreenRect | null): void {
    this.onEdge = false;
    this.marker.setVisible(l.pinA > 0.004);
    if (l.pinA <= 0.004) {
      this.edgeAt.side = 0;
      return;
    }
    const ppm = cam.vw > 0 ? cam.sw / cam.vw : 1;
    const edge = !this.marks && placeEventArrow((s.x - cam.vx) * ppm, (s.y - cam.vy) * ppm, cam.sw, cam.sh, cam.insets, cam.k, 2 * EDGE_REACH_M * ppm, avoid, this.edgeAt);
    this.onEdge = edge;
    const white = l.pinWhite > 0.5;
    const col = white ? PIN_WHITE : PIN_AMBER;
    let discY = 0;
    if (this.marks) this.markEdge(this.marks, s, l, col, white);
    if (edge) this.marker.setPosition(cam.vx + this.edgeAt.x / ppm, cam.vy + this.edgeAt.y / ppm);
    else if (this.marks) {
      this.marker.setPosition(s.x, s.y + PIN_Y[s.code]); // each view shows it or a mark at its own edge
      discY = -PIN.up;
    } else {
      // over the prop, but never out of the view: it slides along the edge while the prop is only partly in it
      const i = cam.insets;
      const c = cam.k / ppm;
      const x0 = cam.vx + i.left * c + PIN_EDGE_M;
      const x1 = cam.vx + cam.vw - i.right * c - PIN_EDGE_M;
      const y0 = cam.vy + i.top * c + PIN_EDGE_M + PIN_TOP_M;
      const y1 = cam.vy + cam.vh - i.bottom * c - PIN_EDGE_M;
const at = this.pinAt;
      at.x = Math.max(x0, Math.min(x1, s.x));
      at.y = Math.min(y1, Math.max(y0, s.y + PIN_Y[s.code]));
      const blocks = this.pinAvoid;
      blocks.length = 0;
      for (let i = 0; i < avoid.length; i++) blocks.push(avoid[i] as ScreenRect);
      if (line) blocks.push(line);
      clearOfHud(at, blocks, cam, ppm, x0, y0, x1, y1);
      this.marker.setPosition(at.x, at.y);
      discY = -PIN.up;
    }
    this.marker.setAlpha(l.pinA);
    const pulse = !edge && l.pulse >= 0;
    this.pulse.setVisible(pulse);
    if (pulse) {
      const r = 0.25 + 0.55 * l.pulse;
      let n = 0;
      while (n < PULSE_R.length - 1 && r > ((PULSE_R[n] as number) + (PULSE_R[n + 1] as number)) / 2) n++;
      const f = FX_PULSE[n] as string;
      stand(this.pulse.setFrame(f), f, r / (PULSE_R[n] as number), r / (PULSE_R[n] as number));
      this.pulse.setTint(col).setAlpha(0.6 * (1 - l.pulse));
    }
    const arc = l.arc >= 0;
    this.tip.setVisible(!edge);
    if (!edge) stand(this.tip.setFrame(arc ? FX_TIP_ARC : FX_TIP), arc ? FX_TIP_ARC : FX_TIP);
    this.tip.setTint(col);
    this.arrow.setVisible(edge).setTint(col);
    if (edge) this.arrow.setRotation(this.edgeAt.angle);
    this.disc.setFrame(FX_DISC[ICON_OF[s.code]][white ? 1 : 0]).setPosition(0, discY);
    this.band.setVisible(arc).setPosition(0, discY);
    const lit = l.arc * ARC_SEGS;
    const segCol = dimmed(col, lerp(0.5, 1, l.dim));
    for (let i = 0; i < ARC_SEGS; i++) {
      const seg = this.segs[i] as Img;
      const k = arc ? c01(lit - i) : 0;
      seg.setVisible(k > 0);
      if (k <= 0) continue;
      seg.setPosition(0, discY).setTint(segCol);
      const p = fxPlace(FX_ARC_SEG);
      if (k < 1) seg.setCrop(0, 0, (p.ox * p.w + (PIN.arc + PIN.arcW / 2) * Math.sin((k * Math.PI * 2) / ARC_SEGS)) * p.px, seg.height);
      else seg.isCropped = false;
    }
  }
}

/** The finished radio case's screen in a blackout: x, y, radius (m), strength. */
const DARK_CASE: readonly (readonly [number, number, number, number])[] = [[-0.95, 0, 0.9, 0.4]];
const free = { x: 0, y: 0, d: 0 };
/** Is a marker with its tip at (x, y) m under one of these HUD blocks? */
function underHud(x: number, y: number, avoid: readonly ScreenRect[], cam: Readonly<ObjectiveCam>, ppm: number): boolean {
  for (let i = 0; i < avoid.length; i++) {
    const r = avoid[i] as ScreenRect;
    if (x > cam.vx + r.x / ppm - PIN_HALF_M && x < cam.vx + (r.x + r.w) / ppm + PIN_HALF_M && y > cam.vy + r.y / ppm - PIN_CLEAR_M && y < cam.vy + (r.y + r.h) / ppm + PIN_TOP_M + PIN_HALF_M) return true;
  }
  return false;
}
/** The marker over the prop moves out from under the HUD (the wave line, the HP block, the buttons) by the shortest straight way that stays in view. */
function clearOfHud(at: { x: number; y: number }, avoid: readonly ScreenRect[], cam: Readonly<ObjectiveCam>, ppm: number, x0: number, y0: number, x1: number, y1: number): void {
  if (!underHud(at.x, at.y, avoid, cam, ppm)) return;
  const e = 1e-6;
  free.d = Infinity;
  for (let i = 0; i < avoid.length; i++) {
    const r = avoid[i] as ScreenRect;
    for (let side = 0; side < 4; side++) {
      const x = side === 0 ? cam.vx + r.x / ppm - PIN_HALF_M - e : side === 1 ? cam.vx + (r.x + r.w) / ppm + PIN_HALF_M + e : at.x;
      const y = side === 2 ? cam.vy + r.y / ppm - PIN_CLEAR_M - e : side === 3 ? cam.vy + (r.y + r.h) / ppm + PIN_TOP_M + PIN_HALF_M + e : at.y;
      const d = Math.abs(x - at.x) + Math.abs(y - at.y);
      if (d >= free.d || x < x0 || x > x1 || y < y0 || y > y1 || underHud(x, y, avoid, cam, ppm)) continue;
      free.x = x;
      free.y = y;
      free.d = d;
    }
  }
  if (free.d === Infinity) return;
  at.x = free.x;
  at.y = free.y;
}

/** Puts a frame of the shared atlas on its zero point at its own size (× `sx`, `sy`). */
function stand(i: Img, frame: string, sx = 1, sy = sx): void {
  const p = fxPlace(frame);
  i.setOrigin(p.ox, p.oy).setScale(sx / p.px, sy / p.px);
}

/** One picture of the prop (or its shadow) where `o` puts it. `at`: its frame round the prop's middle (m). */
function putOp(i: Img, key: string, frame: string, at: readonly [number, number, number, number], o: Op, shade: boolean, tint: number): void {
  if (i.texture.key !== key) i.setTexture(key, frame);
  else i.setFrame(frame);
  const [ax, ay, w, h] = at;
  const high = shade ? o.lift * SHADOW_K : 0;
  let x = o.x + LIGHT_DIR.x * high;
  const y = o.y + LIGHT_DIR.y * high;
  let sx = o.sx;
  let px = o.px;
  const fit = shade && o.fit;
  if (fit) {
    sx = Math.max(0.02, (o.fb1 - o.fb0) / (o.fa1 - o.fa0));
    x = o.fb1 - o.fa1 * sx;
    px = 0;
  }
  i.setOrigin((px - ax) / w, (o.py - ay) / h)
    .setScale((sx * w) / i.width, (o.sy * h) / i.height)
    .setRotation(o.rot)
    .setPosition(x + px, y + o.py)
    .setTint(tint)
    .setAlpha(o.alpha);
  if (o.clip && !fit) {
    const kx = i.width / w;
    const ky = i.height / h;
    const x0 = Math.max(0, (o.cx0 - x - ax) * kx);
    const x1 = Math.min(i.width, (o.cx1 - x - ax) * kx);
    const y0 = o.clipY ? Math.max(0, (o.cy0 - y - ay) * ky) : 0;
    const y1 = o.clipY ? Math.min(i.height, (o.cy1 - y - ay) * ky) : i.height;
    i.setCrop(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
  } else i.isCropped = false;
}
