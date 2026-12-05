import type * as Phaser from "phaser";
import { ABOVE_DARK, aboveDarkness } from "./darkness/aboveDark";
import { DARK_SHADOW_DZ, SHADOW_DEPTH } from "./HeliView";
import { createCrewPose, crewPose, type CrewPose } from "./crewPose";
import { ATLAS_CREW, CREW_ARM, CREW_ARM_ORIGIN_PX, CREW_BODY, CREW_PX, CREW_PX_PER_R, CREW_R_M, ensureCrewAtlas, pumpCrewRelight } from "./city/crewArt";
import { guardTextures } from "./city/canvasTexture";

/** The arm's shoulder from the body centre (m; the placeholder's 0.3 × 0.8 east, the page's 0.02 north). */
const SHOULDER_DX = CREW_R_M * 0.8;
const SHOULDER_DY = -0.02;
/** The contact shadow (the page): down-right, 0.32 × 0.24 m, 35 % black. */
const SHADOW = { dx: 0.1, dy: 0.13, rx: 0.32, ry: 0.24, a: 0.35 } as const;

/**
 * Story 12.3 (AC 8): the helicopter crew member; each frame only moves, rotates and fades its sprites (no redraw, no
 * allocation). Under the helicopter's body in depth, so it disappears into the door when it climbs back.
 *
 * Story 9.2 (CR-A): the Guard crew chief in the survivors' take-4 style (`crewArt.ts`: two sprites, the body and the
 * waving arm, relit in slices on the main thread while the run plays; the plain drawing until then) with a soft
 * contact shadow. Poses and timing unchanged (`crewPose.ts`).
 */
export class CrewView {
  private readonly shadow: Phaser.GameObjects.Graphics;
  private readonly body: Phaser.GameObjects.Image;
  private readonly arm: Phaser.GameObjects.Image;
  private readonly pose: CrewPose = createCrewPose();
  private relighting = true;

  constructor(scene: Phaser.Scene, private readonly padX: number, private readonly padY: number) {
    guardTextures("ensureCrewAtlas", () => ensureCrewAtlas(scene));
    const side = (CREW_PX / CREW_PX_PER_R) * CREW_R_M;
    // review L1 (Q9): the contact shadow lies on the ground, under the people (with the heli's shadow)
    this.shadow = scene.add.graphics().setDepth(SHADOW_DEPTH).setVisible(false);
    this.shadow.fillStyle(0x000000, SHADOW.a).fillEllipse(SHADOW.dx, SHADOW.dy, SHADOW.rx * 2, SHADOW.ry * 2);
    this.arm = aboveDarkness(scene.add.image(0, 0, ATLAS_CREW, CREW_ARM).setOrigin(CREW_ARM_ORIGIN_PX / CREW_PX, 0.5).setDisplaySize(side, side), "pickup").setVisible(false);
    this.body = aboveDarkness(scene.add.image(0, 0, ATLAS_CREW, CREW_BODY).setDisplaySize(side, side), "pickup").setVisible(false);
  }

  /** Story 9.2 review L1: in a blackout the shadow moves above the darkness, still under the survivors. */
  setAboveDark(on: boolean): void {
    this.shadow.setDepth(on ? ABOVE_DARK.pad + DARK_SHADOW_DZ : SHADOW_DEPTH);
  }

  /** See `crewPose` for the inputs. */
  update(outS: number, aboardS: number, pullS: number): void {
    if (this.relighting) this.relighting = pumpCrewRelight(); // ≤ 4 ms a frame until both pictures are relit
    const p = crewPose(outS, aboardS, pullS, this.pose);
    if (this.body.visible !== p.visible) {
      this.body.setVisible(p.visible);
      this.arm.setVisible(p.visible);
      this.shadow.setVisible(p.visible);
    }
    if (!p.visible) return;
    const x = this.padX + p.dx;
    const y = this.padY + p.dy;
    this.shadow.setPosition(x, y).setAlpha(p.alpha);
    this.body.setPosition(x, y).setAlpha(p.alpha);
    this.arm.setPosition(x + SHOULDER_DX, y + SHOULDER_DY).setRotation(p.armRad).setAlpha(p.alpha);
  }

  get visible(): boolean {
    return this.pose.visible;
  }

  destroy(): void {
    this.shadow.destroy();
    this.body.destroy();
    this.arm.destroy();
  }
}
