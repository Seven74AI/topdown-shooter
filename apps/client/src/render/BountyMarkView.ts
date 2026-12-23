import type Phaser from "phaser";
import { ZOMBIE_STATE, ZOMBIE_TYPES, type World } from "@topdown/shared";

/** Placeholder look (the designer picks the mark from proposals): a gold ring on the ground and a gold pointer above. */
const GOLD = 0xffc83d;
const RING_GAP_M = 0.35;

/** Story 14.1: the mark on a Bounty wave's Brute. Drawn once, then only moved; fog and a fallen Brute hide it. */
export class BountyMarkView {
  private readonly g: Phaser.GameObjects.Graphics;
  private drawnR = 0;

  constructor(scene: Phaser.Scene, depth: number) {
    this.g = scene.add.graphics().setDepth(depth).setVisible(false);
  }

  /** `visibility`: the fog's 0…1 at a place on my screen. */
  update(world: Readonly<World>, alpha: number, visibility: (x: number, y: number) => number): void {
    const id = world.twists.bountyId;
    const z = world.zombies;
    if (id < 0 || id >= z.capacity || z.state[id] === ZOMBIE_STATE.FREE) {
      if (this.g.visible) this.g.setVisible(false);
      return;
    }
    const x = (z.prevX[id] as number) + ((z.x[id] as number) - (z.prevX[id] as number)) * alpha;
    const y = (z.prevY[id] as number) + ((z.y[id] as number) - (z.prevY[id] as number)) * alpha;
    const v = visibility(x, y);
    this.draw((world.balance.zombies.types[ZOMBIE_TYPES[z.type[id] as number] as "brute"]?.radiusM ?? 0.6) + RING_GAP_M);
    this.g.setPosition(x, y).setAlpha(v).setVisible(v > 0);
  }

  private draw(r: number): void {
    if (r === this.drawnR) return;
    this.drawnR = r;
    const g = this.g.clear();
    g.lineStyle(0.16, 0x000000, 0.55).strokeCircle(0, 0, r);
    g.lineStyle(0.09, GOLD, 1).strokeCircle(0, 0, r);
    const top = -r - 0.2;
    g.fillStyle(0x000000, 0.55).fillTriangle(-0.36, top - 0.5, 0.36, top - 0.5, 0, top + 0.06);
    g.fillStyle(GOLD, 1).fillTriangle(-0.26, top - 0.44, 0.26, top - 0.44, 0, top - 0.04);
  }

  destroy(): void {
    this.g.destroy();
  }
}
