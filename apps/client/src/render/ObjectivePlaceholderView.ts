import type Phaser from "phaser";
import { DROP_PHASE, OBJECTIVE_STATE, objectiveHoldTicks, objectiveLook, objectiveUsable, type World } from "@topdown/shared";
import { dashedCircle } from "./dashes";

/**
 * Story 14.5: a PLAIN stand-in for the side objective until its art lands (the drawings, the pin and the edge arrow are the
 * art session's): the boxes that are, or will be, solid, the ring with its progress, and the Radio's crate. One Graphics,
 * redrawn while something stands. No textures.
 */
const WAIT = 0xffb347;
const LIT = 0xfff4dc;
const CRATE_M = 1;

export class ObjectivePlaceholderView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, depth: number) {
    this.g = scene.add.graphics().setDepth(depth).setVisible(false);
  }

  update(world: Readonly<World>): void {
    const o = world.objective;
    const look = o.state === OBJECTIVE_STATE.NONE ? null : objectiveLook(world);
    const crate = o.drop.phase !== DROP_PHASE.NONE;
    if (look === null && !crate) {
      if (this.g.visible) this.g.setVisible(false);
      return;
    }
    const g = this.g.clear().setVisible(true);
    if (look !== null) {
      const done = o.state >= OBJECTIVE_STATE.FINISHING;
      const color = done ? LIT : WAIT;
      const alpha = o.state === OBJECTIVE_STATE.LEAVING ? 0.3 : 1;
      this.box(o.x, o.y, look.body, color, alpha);
      if (look.opens && o.openTick >= 0) this.box(o.x, o.y, look.opens, color, alpha);
      if (objectiveUsable(world)) {
        const r = world.balance.objectives.ringM;
        g.lineStyle(0.08, color, 0.4);
        dashedCircle(g, o.x, o.y, r, 0.5);
        g.strokePath();
        const part = o.progress / objectiveHoldTicks(world);
        if (part > 0) g.lineStyle(0.14, color, 1).beginPath().arc(o.x, o.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part, false).strokePath();
      }
    }
    if (crate) {
      const d = o.drop;
      g.lineStyle(0.1, LIT, 1);
      if (d.phase === DROP_PHASE.LANDED) g.strokeRect(d.x - CRATE_M / 2, d.y - CRATE_M / 2, CRATE_M, CRATE_M);
      else g.strokeCircle(d.x, d.y, CRATE_M / 2);
    }
  }

  private box(x: number, y: number, b: readonly [number, number, number, number], color: number, alpha: number): void {
    this.g.fillStyle(0x14171c, 0.85 * alpha).fillRect(x + b[0], y + b[1], b[2] - b[0], b[3] - b[1]);
    this.g.lineStyle(0.1, color, alpha).strokeRect(x + b[0], y + b[1], b[2] - b[0], b[3] - b[1]);
  }

  destroy(): void {
    this.g.destroy();
  }
}
