import * as Phaser from "phaser";
import type { DistrictMap } from "@topdown/shared";
import { ABOVE_DARK, aboveDarkness } from "./darkness/aboveDark";
import {
  ATLAS_HELI,
  CONE_H_PX,
  CONE_W_PX,
  HELI_BEACON,
  HELI_BEACON_AT_M,
  HELI_BEACON_GLOW_M,
  HELI_BEAM,
  HELI_BODY,
  HELI_BODY_M,
  HELI_CONE,
  HELI_NOSE_LIGHT_M,
  HELI_PAD,
  HELI_PX_PER_M,
  HELI_ROTOR,
  HELI_ROTOR_M,
  HELI_SHADOW,
  HELI_SHADOW_PAD_M,
  PAD_FRAME_PX,
  PAD_RING_PX,
  ensureHeliAtlas,
} from "./city/heliArt";
import { DESCEND_S, EXTRACT_FLY_S, HELI_LIGHT, ROTOR_RAD_S, bodyPointX, bodyPointY, evacPadOf, flyOutDxM, heliFacing, heliLight, heliPose, type HeliFacing, type HeliLight, type HeliPhase, type HeliPose } from "./heliPose";
import { guardTextures } from "./city/canvasTexture";

/**
 * Story 9.2 (Q9): the pad ring and the helicopter's ground shadow are markers on the ground, under every body: at
 * street level (under the zombies 4.5+ and survivors 10, just under the rain 1.45), and in a blackout in their own slot
 * just under the survivors above the darkness (`ABOVE_DARK.pad`).
 */
export const PAD_DEPTH = 1.42;
export const SHADOW_DEPTH = 1.43;
export const DARK_SHADOW_DZ = 0.0005;
/** The ground shadow (the page's numbers): offset along the light (0.55, 0.83) by 0.35 m + 0.55 × height, alpha
 * max(0.15, 0.5 − 0.02 × height), the bank slides it 0.8 m per rad to the inside of the turn (the
 * page's math, whose note says "outside"); height = (scale − 1) × 12 m. */
const SHADOW = { baseM: 0.35, perHeightM: 0.55, lx: 0.55, ly: 0.83, alpha: 0.5, alphaPerM: 0.02, alphaMin: 0.15, bankSlideM: 0.8, heightPerScale: 12 } as const;
/** The bank narrows the body across: cos(bank × 2.2) (the page). */
const BANK_NARROW = 2.2;
/** The beam cone's far half-width as a share of the pool radius (its near end is `CONE_NEAR` of that: the frame's shape). */
const CONE_FAR_K = 0.55;

/**
 * Story 6.11 (AC 9, D5): the evacuation helicopter. Visual only — no collision, nothing under it is touched. On
 * `run.vote_opened` it descends onto the pad over `DESCEND_S`, rotor spinning; on Stay it lifts straight off over
 * `LIFT_S`, on Extract it flies out east (Story 12.2; the dawn plays over it). One image per part, made once (no
 * per-frame allocation).
 *
 * Story 9.2 (HE-A, Q5, Q7–Q10): the Guard Little Bird faces where it goes (`heliFacing`: settles 200° → 180° on the
 * descent, turns right onto the exit track at an Extract lift-off); the body, the beacon and the searchlight's source
 * turn with it. The searchlight comes from the nose pod (`heliLight`: ±40° sweep every 2 s when flying, LS-A's steady
 * pool on the boarding area on the pad, off in the fly-out), joined to the nose by a faint beam in the rain. Layers,
 * bottom to top: pad ring, ground shadow (under the people), then above the darkness the pool and beam (they light the
 * people), the body (over the crew in its door), the rotor, the beacon.
 *
 * The pad centre is map data: the `evac_pad` point of the map's `events` layer, else the map centre.
 */
export class HeliView {
  private readonly pad: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Image;
  private readonly cone: Phaser.GameObjects.Image;
  private readonly body: Phaser.GameObjects.Image;
  private readonly rotor: Phaser.GameObjects.Image;
  private readonly beacon: Phaser.GameObjects.Image;
  private readonly at: { x: number; y: number };
  private openedAtS = -1;
  private leftAtS = -1;
  private extract = false;
  /** Story 12.2: the fly-out's length (s, `evac.flyOutS`) and east run (m, to past the map edge). */
  private flyS = EXTRACT_FLY_S;
  private readonly flyDxM: number;
  private readonly pose: HeliPose = { phase: "gone", dx: 0, dy: 0, scale: 1, alpha: 0 };
  private readonly facing: HeliFacing = { yaw: Math.PI, rate: 0, bank: 0 };
  private readonly light: HeliLight = { on: false, x: 0, y: 0, r: 0, a: 0 };
  /** Story 9.2 (Q5): rain falls (the beam shows in it). */
  wet = false;
  /** Story 12.3: where it was last drawn (m; kept once it has flown off) — the camera director follows it. */
  drawnX: number;
  drawnY: number;

  constructor(scene: Phaser.Scene, map: Readonly<DistrictMap>, padRadiusM: number) {
    guardTextures("ensureHeliAtlas", () => ensureHeliAtlas(scene));
    this.at = evacPadOf(map);
    this.flyDxM = flyOutDxM(map, this.at.x);
    this.drawnX = this.at.x;
    this.drawnY = this.at.y;
    const padSide = (padRadiusM * PAD_FRAME_PX) / PAD_RING_PX;
    this.pad = scene.add.image(this.at.x, this.at.y, ATLAS_HELI, HELI_PAD).setDisplaySize(padSide, padSide).setAlpha(0.55).setDepth(PAD_DEPTH).setVisible(false);
    const k = 1 / HELI_PX_PER_M;
    const sx0 = HELI_BODY_M.x0 - HELI_SHADOW_PAD_M;
    const sy0 = HELI_BODY_M.y0 - HELI_SHADOW_PAD_M;
    this.shadow = scene.add
      .image(0, 0, ATLAS_HELI, HELI_SHADOW)
      .setOrigin(-sx0 / (HELI_BODY_M.x1 - sx0 + HELI_SHADOW_PAD_M), -sy0 / (HELI_BODY_M.y1 - sy0 + HELI_SHADOW_PAD_M))
      .setScale(k)
      .setDepth(SHADOW_DEPTH)
      .setVisible(false);
    // ADD: the pool lights what's under it (no hot core: the frame is flat); the cone is the beam in the rain
    this.beam = aboveDarkness(scene.add.image(0, 0, ATLAS_HELI, HELI_BEAM).setBlendMode(Phaser.BlendModes.ADD).setVisible(false), "marker");
    this.cone = aboveDarkness(scene.add.image(0, 0, ATLAS_HELI, HELI_CONE).setOrigin(0, 0.5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false), "marker");
    this.body = aboveDarkness(
      scene.add
        .image(this.at.x, this.at.y, ATLAS_HELI, HELI_BODY)
        .setOrigin(-HELI_BODY_M.x0 / (HELI_BODY_M.x1 - HELI_BODY_M.x0), -HELI_BODY_M.y0 / (HELI_BODY_M.y1 - HELI_BODY_M.y0))
        .setScale(k)
        .setVisible(false),
      "marker",
    );
    this.rotor = aboveDarkness(scene.add.image(this.at.x, this.at.y, ATLAS_HELI, HELI_ROTOR).setDisplaySize(HELI_ROTOR_M * 2, HELI_ROTOR_M * 2).setVisible(false), "marker");
    this.beacon = aboveDarkness(scene.add.image(0, 0, ATLAS_HELI, HELI_BEACON).setBlendMode(Phaser.BlendModes.ADD).setVisible(false), "marker");
  }

  /** Story 9.2 (Q9): in a blackout the pad ring and the shadow move above the darkness (still under the survivors). */
  setAboveDark(on: boolean): void {
    this.pad.setDepth(on ? ABOVE_DARK.pad : PAD_DEPTH);
    this.shadow.setDepth(on ? ABOVE_DARK.pad + DARK_SHADOW_DZ : SHADOW_DEPTH);
  }

  /** The vote opened at `nowS` (seconds of the scene's clock; `ageS` = how long ago the server opened it). */
  opened(nowS: number, ageS = 0): void {
    this.openedAtS = nowS - Math.max(0, ageS);
    this.leftAtS = -1;
  }

  /** The vote resolved on Stay: lift off. Story 12.2: an Extract leaves at the lift-off (`flyS`: the fly-out's length). */
  left(nowS: number, extract: boolean, flyS = EXTRACT_FLY_S): void {
    if (this.openedAtS < 0) return;
    this.leftAtS = nowS;
    this.extract = extract;
    this.flyS = flyS;
  }

  /** Story 12.2: it already left (a lift-off seen, or a woken phone: `left` with the server's lift-off time). */
  get hasLeft(): boolean {
    return this.leftAtS >= 0;
  }

  /** A new run or Back to lobby: nothing on the pad. */
  reset(): void {
    this.openedAtS = -1;
    this.leftAtS = -1;
  }

  /** Story 12.3: the scene-clock second it touched down (−1 = no vote opened); the crew steps out from then. */
  get landedAtS(): number {
    return this.openedAtS < 0 ? -1 : this.openedAtS + DESCEND_S;
  }

  /** Story 12.3: the fly-out's east run (m). */
  get flyOutDxM(): number {
    return this.flyDxM;
  }

  get phase(): HeliPhase {
    return this.pose.phase;
  }

  /** Story 9.2 (Q8): the nose's screen angle now (rad; π = west), for checks. */
  get yaw(): number {
    return this.facing.yaw;
  }

  update(nowS: number): void {
    const p = heliPose(nowS, this.openedAtS, this.leftAtS, this.extract, this.pose, this.flyS, this.flyDxM);
    const on = p.phase !== "gone";
    this.pad.setVisible(on && (p.phase === "descending" || p.phase === "landed"));
    this.shadow.setVisible(on);
    this.body.setVisible(on);
    this.rotor.setVisible(on);
    this.beacon.setVisible(on && Math.floor(nowS * 2) % 2 === 0);
    if (!on) {
      this.beam.setVisible(false);
      this.cone.setVisible(false);
      if (!this.hasLeft) {
        this.drawnX = this.at.x;
        this.drawnY = this.at.y;
      }
      return;
    }
    const f = heliFacing(nowS, this.openedAtS, this.leftAtS, this.extract, this.flyDxM, this.facing);
    const x = this.at.x + p.dx;
    const y = this.at.y + p.dy;
    this.drawnX = x;
    this.drawnY = y;
    const k = 1 / HELI_PX_PER_M;
    const rot = f.yaw - Math.PI;
    this.body
      .setPosition(x, y)
      .setScale(k * p.scale, k * p.scale * Math.cos(f.bank * BANK_NARROW))
      .setRotation(rot)
      .setAlpha(p.alpha);
    // the ground shadow: real size, down-right along the light, further, fainter the higher it is, slid by the bank
    const h = (p.scale - 1) * SHADOW.heightPerScale;
    const off = SHADOW.baseM + h * SHADOW.perHeightM;
    this.shadow
      .setPosition(x + off * SHADOW.lx - Math.sin(f.yaw) * f.bank * SHADOW.bankSlideM, y + off * SHADOW.ly + Math.cos(f.yaw) * f.bank * SHADOW.bankSlideM)
      .setRotation(rot)
      .setAlpha(p.alpha * Math.max(SHADOW.alphaMin, SHADOW.alpha - h * SHADOW.alphaPerM));
    this.rotor
      .setPosition(x, y)
      .setDisplaySize(HELI_ROTOR_M * 2 * p.scale, HELI_ROTOR_M * 2 * p.scale)
      .setRotation(nowS * ROTOR_RAD_S)
      .setAlpha(p.alpha);
    const gs = HELI_BEACON_GLOW_M * 2 * p.scale;
    this.beacon
      .setPosition(x + bodyPointX(HELI_BEACON_AT_M.x, HELI_BEACON_AT_M.y, f.yaw, p.scale), y + bodyPointY(HELI_BEACON_AT_M.x, HELI_BEACON_AT_M.y, f.yaw, p.scale))
      .setDisplaySize(gs, gs)
      .setAlpha(p.alpha);
    const l = heliLight(nowS, this.openedAtS, this.leftAtS, p, f.yaw, this.light);
    this.beam.setVisible(l.on);
    this.cone.setVisible(l.on && this.wet);
    if (!l.on) return;
    const bx = this.at.x + l.x;
    const by = this.at.y + l.y;
    this.beam
      .setPosition(bx, by)
      .setDisplaySize(l.r * 2, l.r * 2)
      .setAlpha(l.a * p.alpha);
    if (!this.wet) return;
    const nx = x + bodyPointX(HELI_NOSE_LIGHT_M.x, HELI_NOSE_LIGHT_M.y, f.yaw, p.scale);
    const ny = y + bodyPointY(HELI_NOSE_LIGHT_M.x, HELI_NOSE_LIGHT_M.y, f.yaw, p.scale);
    const len = Math.hypot(bx - nx, by - ny);
    // the cone frame's far end spans its full height: 2 × 0.55 × r across there
    this.cone
      .setPosition(nx, ny)
      .setRotation(Math.atan2(by - ny, bx - nx))
      .setScale(len / CONE_W_PX, (2 * CONE_FAR_K * l.r) / CONE_H_PX)
      .setAlpha(HELI_LIGHT.coneA * p.alpha);
  }

  destroy(): void {
    for (const o of [this.pad, this.shadow, this.beam, this.cone, this.body, this.rotor, this.beacon]) o.destroy();
  }
}
