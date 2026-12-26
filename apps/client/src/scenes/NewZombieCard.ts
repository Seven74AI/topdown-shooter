import type * as Phaser from "phaser";
import type { ZombieTypeId } from "@topdown/shared";
import { addGeneratedTexture, guardTextures } from "../render/city/canvasTexture";
import { charReady, loopReady, needSheet, walkFrames, zombieSheet } from "../render/city/charactersAtlas";
import { FRAME_PX, H1, HUD_PLATES, PlateView, SLICE_PLATE } from "../render/city/hudPlates";
import { NEW_ZOMBIE_DRAW_R_M, NEW_ZOMBIE_EXTENT_R, isNewZombie, type NewZombieType } from "../render/city/newZombieFrames";
import { ANIM_FRAMES, animFrame, animSheetOf } from "../render/city/zombieAnimFrames";
import { ACT_KEYS, CARD_BAY, CARD_H, CARD_TEXT_X, CARD_WALK_FRAMES, CAST_CARD_TEXT, cardFootW, cardFrame, cardLines, cardShown, cardTextMax, cardTimeLeft, cardWalkFrame, layoutCard } from "./castCue";
import type { HudModel } from "./hudModel";
import { hudLive, type HudInsets, type HudRect } from "./hudTopLayout";

/** Over the plates, the names and the markers; under the buttons (1000 up), which never overlap it. */
const DEPTH = 890;
const GROUND = "hud_card_ground";
/** The picture's window (CSS px): inside the plate's edge, left. Its texture is drawn at twice that. */
const WIN_X = 4;
const WIN_W = CARD_BAY - 4;
const WIN_H = CARD_H - 8;
const GROUND_SS = 2;
/** The zombie's size (CSS px per metre) and how far under the middle it stands; the shield needs room ahead. */
const PPM: Readonly<Record<NewZombieType, number>> = { screamer: 80, riot: 78, sleeper: 80, looter: 72, stalker: 66, firefighter: 66, lineman: 62, grabber: 47, chained: 80, chained_dog: 66 };
const DY: Readonly<Record<NewZombieType, number>> = { screamer: 6, riot: -5, sleeper: 4, looter: -4, stalker: -3, firefighter: 0, lineman: -4, grabber: -19, chained: 4, chained_dog: 0 };
const SHADOW_X_M = 0.045;
const SHADOW_Y_M = 0.065;
const SHADOW_ALPHA = 0.5;
const SLIDE_PX = 14;
const LINE_STEP = 17;
const RED = 0xe0402e;
const SUB = "#d5dade";

/** One picture of the act: where it is baked. */
interface ActPic {
  readonly frame: string;
  readonly ext: number;
}
/** What the window shows of one zombie: the names, built once per card (no string per frame). */
interface Pics {
  readonly type: NewZombieType;
  readonly sheet: string;
  readonly walk: readonly string[];
  readonly actSheet: string;
  readonly acts: readonly ActPic[];
}
function picsOf(type: ZombieTypeId): Pics | null {
  const walk = isNewZombie(type) ? walkFrames(type, 0) : null;
  if (!isNewZombie(type) || !walk) return null;
  const acts = (ACT_KEYS[type] ?? []).map((key) => ({ frame: animFrame(type, 0, key), ext: ANIM_FRAMES[type].find((p) => p.key === key)?.ext ?? NEW_ZOMBIE_EXTENT_R[type] }));
  return { type, sheet: zombieSheet(type, 0), walk, actSheet: animSheetOf(type, 0), acts };
}

/** Lit asphalt behind the zombie (`card.js › ground`). */
function paintGround(g: CanvasRenderingContext2D): void {
  const w = WIN_W;
  const h = WIN_H;
  g.save();
  g.scale(GROUND_SS, GROUND_SS);
  g.fillStyle = "#2b3035";
  g.fillRect(0, 0, w, h);
  let s = 7;
  const r = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < (w * h) / 26; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(150,158,164,0.13)" : "rgba(0,0,0,0.2)";
    g.fillRect(r() * w, r() * h, 1.2, 1.2);
  }
  const l = g.createRadialGradient(w * 0.36, h * 0.3, 4, w * 0.5, h * 0.5, w * 0.78);
  l.addColorStop(0, "rgba(205,216,226,0.34)");
  l.addColorStop(1, "rgba(0,0,0,0.5)");
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/**
 * Story 15.1 (AC 5; designer pick CD-A field plate, MV-B moving picture): the new zombie's card. The HUD's plate with a
 * window on the zombie, its name, what it does and how to beat it, and a red line running out over its 6 s. What and when:
 * `castCue.ts`. The picture is the game's own (the first look's sheets); until they are baked the window shows the ground.
 * Objects are made once per scene; it is laid out on a change only, and nothing is allocated while it stands.
 */
export class NewZombieCard {
  private readonly plate: PlateView;
  private readonly ground: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly zombie: Phaser.GameObjects.Image;
  private readonly edge: Phaser.GameObjects.Graphics;
  private readonly texts: readonly [Phaser.GameObjects.Text, Phaser.GameObjects.Text, Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private readonly track: Phaser.GameObjects.Image;
  private readonly fill: Phaser.GameObjects.Image;
  private readonly at: HudRect = { x: 0, y: 0, w: 0, h: 0 };
  private shownType: ZombieTypeId | "" = "";
  private shownWave = -1;
  private shownStatus = -1;
  private shownW = -1;
  private shownK = -1;
  /** The HP plate it was laid out beside: its width and gear row change under a waiting card. */
  private shownHpW = -1;
  private shownGear = false;
  private pics: Pics | null = null;
  private shownPic = -2;
  private shownA = -1;
  /** Story 16.6: on a TV, its top edge (−1: a phone), and how much of it is left over a survivor. */
  private shownTop = -1;
  private see = 1;
  private on = false;

  constructor(scene: Phaser.Scene, text: (px: number, weight: string, color: string, spacing: number) => Phaser.GameObjects.Text) {
    guardTextures("NewZombieCard", () => {
      if (scene.textures.exists(GROUND) || typeof document === "undefined") return;
      const c = document.createElement("canvas");
      c.width = WIN_W * GROUND_SS;
      c.height = WIN_H * GROUND_SS;
      addGeneratedTexture(scene, GROUND, c, paintGround);
    });
    const image = (key: string, frame?: string) => scene.add.image(0, 0, key, frame).setDepth(DEPTH).setVisible(false);
    this.plate = new PlateView(scene, SLICE_PLATE, DEPTH);
    this.ground = image(GROUND).setOrigin(0, 0);
    this.shadow = image(HUD_PLATES, FRAME_PX);
    this.zombie = image(HUD_PLATES, FRAME_PX);
    this.edge = scene.add.graphics().setDepth(DEPTH).setVisible(false);
    const line = (px: number, weight: string, color: string, ls: number) => text(px, weight, color, ls).setOrigin(0, 0).setDepth(DEPTH).setVisible(false);
    this.texts = [line(13, "500", H1.label, 1.2), line(22, "600", H1.white, 2), line(15, "400", SUB, 0), line(15, "400", SUB, 0)];
    this.track = image(HUD_PLATES, FRAME_PX).setOrigin(0, 0).setTint(RED);
    this.fill = image(HUD_PLATES, FRAME_PX).setOrigin(0, 0).setTint(RED);
  }

  /** The card's rect (canvas px) while it shows, else null. */
  get rect(): Readonly<HudRect> | null {
    return this.on ? this.at : null;
  }

  /** A touch at (x, y) is on the card. */
  has(x: number, y: number): boolean {
    const r = this.at;
    return this.on && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  /** The screen, the text size or the font changed: laid out again on the next frame. */
  relayout(): void {
    this.shownWave = -1;
  }

  draw(m: Readonly<Pick<HudModel, "cardType" | "cardWave" | "cardAgeMs" | "statusText">>, k: number, width: number, insets: HudInsets, tvTop = -1, see = 1): void {
    const type = m.cardType;
    if (type === "") {
      if (this.on) this.show(false);
      return;
    }
    const status = m.statusText.length;
    const a = cardShown(m.cardAgeMs);
    if (type !== this.shownType || m.cardWave !== this.shownWave || status !== this.shownStatus || width !== this.shownW || k !== this.shownK || hudLive.hpPlateW !== this.shownHpW || hudLive.gearBelow !== this.shownGear || tvTop !== this.shownTop) {
      if (type !== this.shownType) this.pics = picsOf(type);
      this.shownHpW = hudLive.hpPlateW;
      this.shownGear = hudLive.gearBelow;
      this.shownType = type;
      this.shownWave = m.cardWave;
      this.shownStatus = status;
      this.shownW = width;
      this.shownK = k;
      this.shownTop = tvTop;
      this.layout(type, m.cardWave, k, width, insets, status, tvTop);
      this.shownA = -1;
    }
    if (!this.on) {
      this.show(true);
      this.shownA = -1;
    }
    if (a !== this.shownA || see !== this.see) {
      this.shownA = a;
      this.see = see;
      this.place(k, a);
    }
    const w = cardFootW(this.at.w / k) * k;
    this.fill.setDisplaySize(w * cardTimeLeft(m.cardAgeMs), 2 * k);
    this.picture(m.cardAgeMs, k);
  }

  private show(on: boolean): void {
    this.on = on;
    this.plate.setVisible(on);
    for (const o of [this.ground, this.edge, this.track, this.fill, ...this.texts]) o.setVisible(on);
    this.shownPic = -2;
    if (!on) {
      this.zombie.setVisible(false);
      this.shadow.setVisible(false);
    }
  }

  /** The words and the card's size. */
  private layout(type: ZombieTypeId, wave: number, k: number, width: number, insets: HudInsets, status: number, tvTop: number): void {
    const words = CAST_CARD_TEXT[type] ?? { name: "", line: "" };
    const [kicker, name, l1, l2] = this.texts;
    kicker.setText(`NEW ZOMBIE · WAVE ${wave}`);
    name.setText(words.name);
    const max = cardTextMax(width / k) * k;
    const [a, b] = cardLines(words.line, (s) => l1.setText(s).width <= max);
    l1.setText(a);
    l2.setText(b);
    layoutCard(width, insets, k, Math.max(l1.width, b === "" ? 0 : l2.width), status, this.at, tvTop);
    this.shownPic = -2;
  }

  /** Everything at opacity `a`, that much of its slide down done. */
  private place(k: number, shown: number): void {
    const { x, w, h } = this.at;
    const y = this.at.y + (shown - 1) * SLIDE_PX * k;
    const a = shown * this.see;
    this.plate.place(x, y, w, h, k).setAlpha(a);
    this.ground.setPosition(x + WIN_X * k, y + 4 * k).setDisplaySize(WIN_W * k, WIN_H * k).setAlpha(a);
    this.edge.clear().lineStyle(k, 0x000000, 0.6).strokeRect((WIN_X + 0.5) * k, 4.5 * k, (WIN_W - 1) * k, (WIN_H - 1) * k);
    this.edge.setPosition(x, y).setAlpha(a);
    const tx = x + CARD_TEXT_X * k;
    this.baseline(this.texts[0], tx, y + 18 * k, a);
    this.baseline(this.texts[1], tx, y + 41 * k, a);
    this.baseline(this.texts[2], tx, y + 60 * k, a);
    this.baseline(this.texts[3], tx, y + (60 + LINE_STEP) * k, a);
    this.track.setPosition(tx, y + h - 6 * k).setDisplaySize(cardFootW(w / k) * k, 2 * k).setAlpha(0.25 * a);
    this.fill.setPosition(tx, y + h - 6 * k).setAlpha(a);
    this.shownPic = -2;
  }

  private baseline(t: Phaser.GameObjects.Text, x: number, y: number, a: number): void {
    t.setPosition(x, y - t.getTextMetrics().ascent).setAlpha(a);
  }

  /**
   * The first look's picture `ageMs` in, walking down the screen, cut at the window. An act picture that still bakes: the walk
   * goes on. The walk itself still bakes (a run resumed just before the zombie's first wave): it stands, as in the street.
   */
  private picture(ageMs: number, k: number): void {
    const p = this.pics;
    if (!p) return;
    const walks = loopReady(p.type, 0);
    if (!walks) needSheet(p.sheet);
    if (!walks && !this.zombie.scene.textures.exists(p.sheet)) {
      this.zombie.setVisible(false);
      this.shadow.setVisible(false);
      this.shownPic = -2;
      return;
    }
    let f = walks ? cardFrame(p.type, ageMs) : 0;
    let act = f >= CARD_WALK_FRAMES ? p.acts[f - CARD_WALK_FRAMES] : undefined;
    if (f >= CARD_WALK_FRAMES && !(act && charReady(act.frame))) {
      act = undefined;
      f = cardWalkFrame(ageMs);
    }
    if (f === this.shownPic) return;
    this.shownPic = f;
    if (act) needSheet(p.actSheet);
    const sheet = act ? p.actSheet : p.sheet;
    const frame = act ? act.frame : (p.walk[f] as string);
    const ppm = PPM[p.type];
    const side = 2 * (act ? act.ext : NEW_ZOMBIE_EXTENT_R[p.type]) * NEW_ZOMBIE_DRAW_R_M[p.type] * ppm * k;
    const y0 = this.at.y + (this.shownA - 1) * SLIDE_PX * k + 4 * k;
    const x0 = this.at.x + WIN_X * k;
    const cx = this.at.x + (2 + CARD_BAY / 2) * k;
    const cy = y0 + (WIN_H / 2 + DY[p.type]) * k;
    this.cut(this.shadow, sheet, frame, side, cx + SHADOW_X_M * ppm * k, cy + SHADOW_Y_M * ppm * k, x0, y0, k);
    this.shadow.setTint(0x000000).setAlpha(SHADOW_ALPHA * this.shownA * this.see).setVisible(true);
    this.cut(this.zombie, sheet, frame, side, cx, cy, x0, y0, k);
    this.zombie.setAlpha(this.shownA * this.see).setVisible(true);
  }

  /** `img` with its middle at (cx, cy), turned to walk down the screen, only the part inside the window (x0, y0). */
  private cut(img: Phaser.GameObjects.Image, sheet: string, frame: string, side: number, cx: number, cy: number, x0: number, y0: number, k: number): void {
    img.setTexture(sheet, frame).setPosition(cx, cy).setRotation(Math.PI / 2).setDisplaySize(side, side);
    const n = img.frame.realWidth; // the whole square: `setCrop` counts in it, also when only a part lies in the sheet (a trimmed frame: the Grabber's walk)
    const s = n / side; // frame px per canvas px; the picture's own x runs down the screen, its y to the left
    const top = Math.max(0, (y0 - cy) * s + n / 2);
    const bottom = Math.min(n, (y0 + WIN_H * k - cy) * s + n / 2);
    const right = Math.max(0, (cx - (x0 + WIN_W * k)) * s + n / 2);
    const left = Math.min(n, (cx - x0) * s + n / 2);
    img.setCrop(top, right, Math.max(0, bottom - top), Math.max(0, left - right));
  }
}
