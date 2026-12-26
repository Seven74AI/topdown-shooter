import type * as Phaser from "phaser";
import { BOSS_ATTACK, BOSS_STATE } from "@topdown/shared";
import { ensureBossTextures } from "../render/city/bossAtlas";
import { BOSS_HUD, HUD_FRAMES, HUD_RED, ensureHudWarnTextures, hudFlicker, hudFrameCssSize, type HudPlate } from "../render/city/hudWarnArt";
import { bossMarker, type BossMarker } from "../render/bossMarker";
import { BOSS_BAR_NAME_CSS_PX } from "../ui/sizes";
import { BOSS_BAR_NOTCH, bossBarHidden, layoutBossBanner, layoutBossBar, type BossBarLayout } from "./bossBar";
import type { HudModel } from "./hudModel";
import { markShare, type EdgePlacer } from "../render/split/edgeMarks";
import type { LayoutView } from "../render/split/screenLayout";
import { fxAtlasReady, fxTextureKey } from "../render/fx/fxAtlases";
import { bwFrame, type BwFrame } from "../render/bossWarnFx";
import { BOSS_FX_FAMILY, BW_FRAME, P1_BAR, displayLevel } from "../render/bossWarnLook";
import { guardTextures } from "../render/city/canvasTexture";
import { MARKER_MARGIN_CSS_PX, PANEL_SCALE, PLATE_GAP_CSS_PX, newDangerPlace, placeDangerPanel } from "./dangerPanel";
import type { HudRect } from "./hudTopLayout";

/**
 * Story 6.5 (D9, F1; AC 13): the HUD's boss parts — the boss bar (top centre: "THE BEHEMOTH", the HP
 * fill, a gold notch at 50 %, red when enraged: 6.7 sets the flag) and the boss's warning display (asset
 * fixes round 5, P1: `hudWarnArt.ts`): the THE BEHEMOTH banner during its warning; while the boss (or the
 * warning's entry point) is off screen, the DANGER panel at the screen edge with chevrons marching toward
 * it, and during a telegraph the coming attack's plate (SLAM / CHARGE / THROW) inward of the panel; all
 * with the display flicker. Objects are made once; the bar is redrawn only when its HP step (0.5 %),
 * colour or layout changes.
 */
const BAR_BG = 0x101012;
const BAR_FILL = 0xb8161c;
const BAR_FILL_ENRAGED = 0xff3a2a;
const NOTCH = 0xf2c14e;
/** Story 6.6 (D6): the bar flashes amber while it is stunned (amber = something you can use: hit it now). */
const BAR_FILL_STUN = 0xffb52e;
const STUN_FLASH_HZ = 4;

/** The banner stays this long after the warning ends (the boss walks in under it). */
const BANNER_HOLD_MS = 1500;
/** How long the HUD's text banner shows (HudScene `BANNER_SHOW_MS`): the warning banner waits for it (e.g. "Wave 10"). */
const TEXT_BANNER_MS = 1500;
/** The marker margin, the panel scale, the chevrons' room and the plate gap live in `dangerPanel.ts` (Story 9.7d R1 / D4). */

const PLATES: Readonly<Record<number, HudPlate>> = { [BOSS_ATTACK.SLAM]: "slam", [BOSS_ATTACK.CHARGE]: "charge", [BOSS_ATTACK.THROW]: "throw" };

export class BossHud {
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly name: Phaser.GameObjects.Text;
  private readonly panel: Phaser.GameObjects.Image;
  private readonly plate: Phaser.GameObjects.Image;
  private readonly banner: Phaser.GameObjects.Image;
  private readonly chevrons: Phaser.GameObjects.Graphics;
  private readonly layout: BossBarLayout = { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 };
  private readonly marker: BossMarker = { visible: false, x: 0, y: 0, angle: 0, pulse: false, icon: 0 };
  private readonly place = newDangerPlace();
  /** Story 9.7d R2: the arrival banner's rect while it shows (its own copy: the bar re-uses `layout`). */
  private readonly arrival: HudRect = { x: 0, y: 0, w: 0, h: 0 };
  /** (layoutBossBanner's scratch for the bar it lays out under) */
  private readonly arrivalBar: BossBarLayout = { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 };

  /** Story 9.7d R2: the P1 arrival banner's rect (canvas px) while it shows, else null (the loot line goes under it). */
  get arrivalBanner(): Readonly<HudRect> | null {
    return this.banner.visible ? this.arrival : null;
  }
  /** What the bar was last drawn for (numbers: no string per frame). */
  private shownStep = -1;
  private shownEnraged = false;
  private shownFlash = false;
  private shownAlpha = -1;
  private shownW = -1;
  private shownK = -1;
  private shownInsets = -1;
  /** When the banner may hide (the scene clock, ms): extended while the warning lasts. */
  private bannerUntilMs = -1;
  /** Story 9.21 (P1-G): the plates rendered as a screen (the `boss` FX atlas, decided once per run), else null: today's. */
  private readonly screen: Readonly<Record<HudPlate, BwFrame>> | null;
  /** P1-G: the thin red time bar under the attack plate (ADD). */
  private readonly timeBar: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {
    guardTextures("ensureBossTextures", () => ensureBossTextures(scene));
    this.bar = scene.add.graphics().setDepth(900).setVisible(false);
    this.name = scene.add
      .text(0, 0, "THE BEHEMOTH", { fontFamily: "Oswald, Impact, system-ui, sans-serif", fontSize: "11px", color: "#ffffff", fontStyle: "bold" })
      .setOrigin(0.5, 0)
      .setStroke("#000000", 3)
      .setDepth(901)
      .setVisible(false);
    guardTextures("ensureHudWarnTextures", () => ensureHudWarnTextures(scene));
    this.panel = scene.add.image(0, 0, BOSS_HUD, HUD_FRAMES.danger).setDepth(902).setVisible(false);
    this.plate = scene.add.image(0, 0, BOSS_HUD, HUD_FRAMES.slam).setDepth(903).setVisible(false);
    this.banner = scene.add.image(0, 0, BOSS_HUD, HUD_FRAMES.banner).setDepth(904).setVisible(false);
    this.chevrons = scene.add.graphics().setDepth(902).setVisible(false);
    this.timeBar = scene.add.graphics().setDepth(903).setBlendMode(1).setVisible(false); // Phaser.BlendModes.ADD
    this.screen = fxAtlasReady(scene, BOSS_FX_FAMILY) ? screenFrames() : null;
    if (this.screen) {
      const key = fxTextureKey(BOSS_FX_FAMILY);
      this.panel.setTexture(key, this.screen.danger.name);
      this.plate.setTexture(key, this.screen.slam.name);
      this.banner.setTexture(key, this.screen.banner.name);
    }
  }

  /** Shows plate `p` on `img` at w × h px (the frame with its glow pad): the screen frame (cropped: its page size and origin) or today's. */
  private show(img: Phaser.GameObjects.Image, p: HudPlate, w: number, h: number): Phaser.GameObjects.Image {
    const f = this.screen?.[p];
    if (!f) {
      if (img.frame.name !== HUD_FRAMES[p]) img.setFrame(HUD_FRAMES[p]);
      return img.setDisplaySize(w, h);
    }
    if (img.frame.name !== f.name) img.setFrame(f.name);
    return img.setOrigin(f.cx, f.cy).setScale(w / f.sw, h / f.sh);
  }

  /** Once per HUD frame. `k` = device px per CSS px; insets in CSS px; `nowMs` the scene clock. */
  draw(m: HudModel, k: number, insets: { top: number; right: number; bottom: number; left: number }, nowMs: number, keep: readonly HudRect[] = [], keepCount = 0): void {
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    const t = nowMs / 1000;
    const fl = hudFlicker(t);
    // The arrival banner's timing (drawn below); on a short screen it takes the bar's place (review M2).
    if (m.bossState === BOSS_STATE.WARNING) this.bannerUntilMs = nowMs + BANNER_HOLD_MS;
    const textBanner = m.bannerText !== "" && nowMs - m.bannerAtMs < TEXT_BANNER_MS;
    const showBanner = nowMs < this.bannerUntilMs && m.bossState !== BOSS_STATE.NONE && !textBanner;
    const br = layoutBossBanner(w, h, insets.left, insets.top, insets.right, k, hudFrameCssSize("banner"), this.layout);
    // The bar.
    if (bossBarHidden(m.bossVisible, showBanner, br.overBar)) {
      if (this.bar.visible) {
        this.bar.setVisible(false);
        this.name.setVisible(false);
        this.shownStep = -1;
      }
    } else {
      const step = Math.round(Math.max(0, Math.min(1, m.bossHpFrac)) * 200);
      const ins = insets.top * 1e6 + insets.left * 1e3 + insets.right;
      const flash = m.bossStunned && Math.floor((nowMs / 1000) * STUN_FLASH_HZ * 2) % 2 === 0;
      const alpha = Math.round(Math.max(0, Math.min(1, m.bossBarAlpha)) * 20) / 20;
      if (alpha !== this.shownAlpha) {
        this.shownAlpha = alpha;
        this.bar.setAlpha(alpha);
        this.name.setAlpha(alpha);
      }
      if (step !== this.shownStep || m.bossEnraged !== this.shownEnraged || flash !== this.shownFlash || w !== this.shownW || k !== this.shownK || ins !== this.shownInsets) {
        this.shownStep = step;
        this.shownEnraged = m.bossEnraged;
        this.shownFlash = flash;
        this.shownW = w;
        this.shownK = k;
        this.shownInsets = ins;
        const l = layoutBossBar(w, insets.left, insets.top, insets.right, k, this.layout);
        const g = this.bar.clear();
        g.fillStyle(BAR_BG, 0.75).fillRect(l.x - 2 * k, l.barY - 2 * k, l.w + 4 * k, l.barH + 4 * k);
        g.fillStyle(flash ? BAR_FILL_STUN : m.bossEnraged ? BAR_FILL_ENRAGED : BAR_FILL, 1).fillRect(l.x, l.barY, (l.w * step) / 200, l.barH);
        g.fillStyle(NOTCH, 1).fillRect(l.x + l.w * BOSS_BAR_NOTCH - k, l.barY - 3 * k, 2 * k, l.barH + 6 * k);
        this.name.setText(m.bossName).setFontSize(Math.round(BOSS_BAR_NAME_CSS_PX * k)).setPosition(w / 2, l.y);
      }
      if (!this.bar.visible) {
        this.bar.setVisible(true);
        this.name.setVisible(true);
      }
    }
    // The arrival banner, during the warning.
    if (showBanner) {
      const r = layoutBossBanner(w, h, insets.left, insets.top, insets.right, k, hudFrameCssSize("banner"), this.arrivalBar);
      // Story 9.7d R2: its rect for the loot line (copied: layoutBossBanner returns its own object)
      this.arrival.x = r.x;
      this.arrival.y = r.y;
      this.arrival.w = r.w;
      this.arrival.h = r.h;
      this.show(this.banner, "banner", r.w, r.h)
        .setPosition(r.x + r.w / 2, r.y + r.h / 2)
        .setAlpha(fl * (0.85 + 0.15 * Math.sin(t * 6)))
        .setVisible(true);
    } else if (this.banner.visible) this.banner.setVisible(false);
    // The edge panel (screen px from the model's camera).
    const sx = (m.bossX - m.camX) * m.camZoom;
    const sy = (m.bossY - m.camY) * m.camZoom;
    const mk = bossMarker(m.bossState, m.bossAtkKind, sx, sy, w, h, MARKER_MARGIN_CSS_PX * k, this.marker);
    if (!mk.visible) {
      if (this.panel.visible) {
        this.panel.setVisible(false);
        this.plate.setVisible(false);
      }
      if (this.chevrons.visible) this.chevrons.clear().setVisible(false);
      if (this.timeBar.visible) this.timeBar.clear().setVisible(false);
      return;
    }
    // P1-G: steady during a warning, building 80 → 100 % (the flicker only while it walks)
    const lv = this.screen ? displayLevel(m.bossAtkProgress, fl) : fl;
    const ps = hudFrameCssSize("danger");
    const pw = ps.w * PANEL_SCALE * k;
    const ph = ps.h * PANEL_SCALE * k;
    // step in from the edge toward the centre so the chevrons fit on the boss's side, and keep the panel on screen
    // (review L5: inside the safe area); Story 9.7d R1: then inward past the HUD buttons at its height (`keep`)
    // review M1 (P1-G): the THROW plate stays through the flight, its bar filling to the impact (marker: TELEGRAPH only)
    const plate = PLATES[mk.icon !== 0 ? mk.icon : this.screen && m.bossAtkProgress >= 0 ? m.bossAtkKind : 0];
    const ls = plate === undefined ? null : hudFrameCssSize(plate);
    const lw = ls ? ls.w * PANEL_SCALE * k : 0;
    const lh = ls ? ls.h * PANEL_SCALE * k : 0;
    const timeBar = this.screen !== null && m.bossAtkProgress >= 0;
    // Story 9.7d D4: the attack plate and its time bar step past the buttons with the panel (`placeDangerPanel`)
    const place = placeDangerPanel(mk.x, mk.y, mk.angle, w, h, insets, k, pw, ph, keep, keepCount, this.place, lw, lh, timeBar ? (P1_BAR.gapCss + P1_BAR.hCss) * k : 0);
    const x = place.x;
    const y = place.y;
    this.show(this.panel, "danger", pw, ph).setPosition(x, y).setAlpha(lv).setVisible(true);
    const g = this.chevrons.clear();
    this.march(g, x, y, mk.angle, pw, ph, k, t, lv);
    g.setVisible(true);
    if (plate === undefined) {
      if (this.plate.visible) this.plate.setVisible(false);
      if (this.timeBar.visible) this.timeBar.clear().setVisible(false);
      return;
    }
    // the plate sits next to the panel on the side toward the screen centre (`placeAttackPlate`, laid out with the panel)
    const qx = place.plate.qx;
    const qy = place.plate.qy;
    const plv = this.screen ? displayLevel(m.bossAtkProgress, hudFlicker(t + 0.3)) : hudFlicker(t + 0.3);
    this.show(this.plate, plate, lw, lh).setPosition(qx, qy).setAlpha(plv).setVisible(true);
    // P1-G (B5): the time left, under the plate: a thin red bar filling to the hit on the plate's progress
    if (timeBar) {
      const bx = qx - lw / 2 + P1_BAR.insetCss * k;
      const bw = lw - 2 * P1_BAR.insetCss * k;
      const by = qy + lh / 2 + P1_BAR.gapCss * k;
      const bh = P1_BAR.hCss * k;
      const tb = this.timeBar.clear();
      tb.fillStyle(P1_BAR.trackColor, P1_BAR.trackA).fillRect(bx, by, bw, bh);
      tb.fillStyle(P1_BAR.color, plv).fillRect(bx, by, bw * Math.min(1, m.bossAtkProgress), bh);
      tb.setVisible(true);
    } else if (this.timeBar.visible) this.timeBar.clear().setVisible(false);
  }

  /** Chevrons marching out of a panel at (x, y) toward the boss. */
  private march(g: Phaser.GameObjects.Graphics, x: number, y: number, angle: number, pw: number, ph: number, k: number, t: number, alpha: number): void {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const edge = panelEdge(ca, sa, pw, ph, k);
    for (let i = 0; i < 3; i++) {
      const ph2 = (t * 2 + i / 3) % 1;
      const d = edge + (PLATE_GAP_CSS_PX + 6 + i * 9) * k;
      const cx = x + ca * d;
      const cy = y + sa * d;
      const a = 9 * k;
      g.lineStyle(3 * k, HUD_RED, (0.3 + 0.7 * (1 - Math.abs(ph2 - 0.5) * 2)) * alpha);
      // a ">" pointing along the angle: two strokes from the arms to the tip
      const tipX = cx + ca * 4 * k;
      const tipY = cy + sa * 4 * k;
      g.lineBetween(cx - ca * 4 * k - sa * a, cy - sa * 4 * k + ca * a, tipX, tipY);
      g.lineBetween(cx - ca * 4 * k + sa * a, cy - sa * 4 * k - ca * a, tipX, tipY);
    }
  }

  /** Story 16.6: the warning counts, and the banner holds a moment after it (on a TV before anything else is laid out). */
  arrivalShows(m: Readonly<HudModel>, nowMs: number): boolean {
    if (m.bossState === BOSS_STATE.WARNING) this.bannerUntilMs = nowMs + BANNER_HOLD_MS;
    return nowMs < this.bannerUntilMs && m.bossState !== BOSS_STATE.NONE;
  }

  /** Story 16.6: the attack that comes now (its sign), or none. */
  private attackOf(m: Readonly<HudModel>): HudPlate | undefined {
    const mk = bossMarker(m.bossState, m.bossAtkKind, -1, -1, 1, 1, 0, this.marker); // as if it were off the screen
    if (!mk.visible) return undefined;
    return PLATES[mk.icon !== 0 ? mk.icon : this.screen && m.bossAtkProgress >= 0 ? m.bossAtkKind : 0];
  }
  attackShows(m: Readonly<HudModel>): boolean {
    return this.attackOf(m) !== undefined;
  }

  /** Story 16.6: a TV's arrows to the boss; the sign's dark glass. */
  private arrows: Phaser.GameObjects.Graphics | null = null;
  private signBack: Phaser.GameObjects.Graphics | null = null;
  private readonly viewAt = { x: 0, y: 0, angle: 0 };

  /**
   * Story 16.6 (designer pick BO A): the fight's parts on a TV, each told once: the arrival banner at the top, the coming attack's
   * sign at the top right with its time bar, and a red arrow at the edge of every view that doesn't show the boss (they come and go
   * as the views part: `markShare`). `at` / `attack`: the places on the screen; `u`: px per 1/1080 of its height; `arrivalSee` /
   * `see`: how much of the banner / the sign is left over a survivor.
   */
  drawTv(m: HudModel, u: number, nowMs: number, at: Readonly<HudRect>, attack: Readonly<HudRect>, arrivalSee: number, see: number, placer: EdgePlacer, fullM: number): void {
    const t = nowMs / 1000;
    const pulse = Math.sin(t * 6);
    if (at.w > 0) {
      this.show(this.banner, "banner", at.w, at.h)
        .setPosition(at.x + at.w / 2, at.y + at.h / 2)
        .setAlpha((0.85 + 0.15 * pulse) * arrivalSee)
        .setVisible(true);
    } else if (this.banner.visible) this.banner.setVisible(false);

    const plate = this.attackOf(m);
    const back = (this.signBack ??= this.scene.add.graphics().setDepth(902));
    back.clear();
    this.timeBar.clear();
    const on = plate !== undefined && attack.w > 0;
    if (on) {
      const cx = attack.x + attack.w / 2;
      const cy = attack.y + attack.h / 2;
      back.fillStyle(0x0e0303, 0.94 * see).fillRect(attack.x + 20 * u, attack.y + 16 * u, attack.w - 40 * u, attack.h - 32 * u);
      this.show(this.plate, plate, attack.w, attack.h)
        .setPosition(cx, cy)
        .setAlpha((0.8 + 0.2 * Math.max(0, m.bossAtkProgress)) * see);
      if (m.bossAtkProgress >= 0) {
        this.timeBar.fillStyle(0x3c0000, 0.8 * see).fillRect(cx - 120 * u, cy + 34 * u, 240 * u, 8 * u);
        this.timeBar.fillStyle(TV_RED, see).fillRect(cx - 120 * u, cy + 34 * u, 240 * u * Math.min(1, m.bossAtkProgress), 8 * u);
      }
    }
    this.plate.setVisible(on);
    this.timeBar.setVisible(on);

    const g = (this.arrows ??= this.scene.add.graphics().setDepth(TV_ARROW_DEPTH));
    g.clear();
    const map = m.marks ? m.split : null;
    if (!map || !bossMarker(m.bossState, m.bossAtkKind, -1, -1, 1, 1, 0, this.marker).visible) return;
    const s = (on ? 34 : 25) * u;
    for (let i = 0; i < map.layout.count; i++) {
      if ((map.layout.views[i] as LayoutView).mask === 0) continue;
      const alpha = markShare(map, i, m.bossX, m.bossY, fullM);
      if (alpha <= 0.01 || !placer.place(map, i, m.bossX, m.bossY, 62 * u - s, s, s, this.viewAt)) continue;
      triangle(g, this.viewAt, s * 1.9, TV_RED, 0.16 * alpha);
      triangle(g, this.viewAt, s * 1.45, TV_RED, 0.3 * alpha);
      triangle(g, this.viewAt, s, TV_RED, alpha);
      g.lineStyle(2.4 * u, 0xffffff, alpha).strokeTriangle(TRI[0]!, TRI[1]!, TRI[2]!, TRI[3]!, TRI[4]!, TRI[5]!);
    }
  }
}

const TV_RED = 0xff3b30;
/** With the other arrows, under the plates. */
const TV_ARROW_DEPTH = -998;
/** The arrow's corners (the page's): the tip `s` ahead, the foot 0.6 behind and 0.7 to each side. */
const TRI = [0, 0, 0, 0, 0, 0];
function triangle(g: Phaser.GameObjects.Graphics, at: Readonly<{ x: number; y: number; angle: number }>, s: number, rgb: number, alpha: number): void {
  const c = Math.cos(at.angle) * s;
  const d = Math.sin(at.angle) * s;
  TRI[0] = at.x + c;
  TRI[1] = at.y + d;
  TRI[2] = at.x - 0.6 * c - 0.7 * d;
  TRI[3] = at.y - 0.6 * d + 0.7 * c;
  TRI[4] = at.x - 0.6 * c + 0.7 * d;
  TRI[5] = at.y - 0.6 * d - 0.7 * c;
  g.fillStyle(rgb, alpha).fillTriangle(TRI[0], TRI[1], TRI[2], TRI[3], TRI[4], TRI[5]);
}

/** From a panel's middle to its rim along (ca, sa). */
function panelEdge(ca: number, sa: number, pw: number, ph: number, k: number): number {
  return Math.min(Math.abs(ca) > 1e-3 ? (pw / 2 - 10 * k) / Math.abs(ca) : Infinity, Math.abs(sa) > 1e-3 ? (ph / 2 - 10 * k) / Math.abs(sa) : Infinity);
}

/** P1-G: the plates' screen frames in the `boss` FX atlas (null when one is missing: today's plates). */
function screenFrames(): Record<HudPlate, BwFrame> | null {
  const out: Partial<Record<HudPlate, BwFrame>> = {};
  for (const p of Object.keys(BW_FRAME.plate) as HudPlate[]) {
    const f = bwFrame(BW_FRAME.plate[p]);
    if (!f) return null;
    out[p] = f;
  }
  return out as Record<HudPlate, BwFrame>;
}
