import type Phaser from "phaser";
import { ZOMBIE_STATE, ZOMBIE_TYPES, type World } from "@topdown/shared";

/** The look (designer pick "BM-C + dollar sign", 2026-12-24): four gold target corners round the body and a "$" plate above. */
const GOLD = 0xffc83d;
const GAP_M = 0.55;
const CORNER_M = 0.5;
/** The plate over the body (m). */
const PLATE_W_M = 0.84;
const PLATE_H_M = 0.8;
const SIGN_PX = 64;

/** Story 14.1: the mark on a Bounty wave's Brute. Drawn once, then only moved; fog and a fallen Brute hide it. */
export class BountyMarkView {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly sign: Phaser.GameObjects.Text;
  private drawnR = 0;

  constructor(scene: Phaser.Scene, depth: number) {
    this.g = scene.add.graphics().setDepth(depth).setVisible(false);
    this.sign = scene.add
      .text(0, 0, "$", { fontFamily: 'Oswald, "Arial Narrow", Impact, sans-serif', fontStyle: "bold", fontSize: `${SIGN_PX}px`, color: "#ffc83d" })
      .setOrigin(0.5)
      .setScale((PLATE_H_M * 0.78) / SIGN_PX)
      .setDepth(depth)
      .setVisible(false);
  }

  /** `visibility`: the fog's 0…1 at a place on my screen. */
  update(world: Readonly<World>, alpha: number, visibility: (x: number, y: number) => number): void {
    const id = world.twists.bountyId;
    const z = world.zombies;
    if (id < 0 || id >= z.capacity || z.state[id] === ZOMBIE_STATE.FREE) {
      if (this.g.visible) {
        this.g.setVisible(false);
        this.sign.setVisible(false);
      }
      return;
    }
    const x = (z.prevX[id] as number) + ((z.x[id] as number) - (z.prevX[id] as number)) * alpha;
    const y = (z.prevY[id] as number) + ((z.y[id] as number) - (z.prevY[id] as number)) * alpha;
    const v = visibility(x, y);
    this.draw((world.balance.zombies.types[ZOMBIE_TYPES[z.type[id] as number] as "brute"]?.radiusM ?? 0.6) + GAP_M);
    this.g.setPosition(x, y).setAlpha(v).setVisible(v > 0);
    this.sign.setPosition(x, y - this.drawnR - 0.12 - PLATE_H_M / 2).setAlpha(v).setVisible(v > 0);
  }

  private draw(r: number): void {
    if (r === this.drawnR) return;
    this.drawnR = r;
    const g = this.g.clear();
    // dark under gold, so the corners read on a lit street too
    for (let pass = 0; pass < 2; pass++) {
      g.lineStyle(pass === 0 ? 0.24 : 0.13, pass === 0 ? 0x000000 : GOLD, pass === 0 ? 0.55 : 1);
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
          g.beginPath().moveTo(sx * r, sy * (r - CORNER_M)).lineTo(sx * r, sy * r).lineTo(sx * (r - CORNER_M), sy * r).strokePath();
        }
      }
    }
    const top = -r - 0.12 - PLATE_H_M;
    g.fillStyle(0x14171c, 0.92).fillRoundedRect(-PLATE_W_M / 2, top, PLATE_W_M, PLATE_H_M, 0.14);
    g.lineStyle(0.07, GOLD, 1).strokeRoundedRect(-PLATE_W_M / 2, top, PLATE_W_M, PLATE_H_M, 0.14);
  }

  destroy(): void {
    this.g.destroy();
    this.sign.destroy();
  }
}
