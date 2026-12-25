import type * as Phaser from "phaser";
import { buildingCentreX, buildingCentreY, type Building, type World } from "@topdown/shared";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { SpritePool, cropOrigin } from "./fx/fxKit";
import type { PowerLook } from "./powerLook";
import { BADGE_M } from "./statusIconPlan";

export const NO_POWER = "fx_status_nopower_a";
export const OFF_ICON_M = Object.freeze({
  /** The picture's side: the status icons' badge, with its soft rim. */
  size: BADGE_M * 1.12,
  /**
   * Its middle over the machine's middle (choice 39): on the machine's own top edge, under half a metre, so that with machines
   * stacked 1 m apart it is always nearest to its own. A damaged turret's health bar stays free above it, a lamp's below it.
   */
  up: 0.48,
  /** It pops in from this size. */
  from: 0.6,
});
/** Players' machines near the two Linemen of a wave: more never show at once. */
const MAX_ICONS = 32;

/**
 * The designer, 2026-12-25 ("Add an icon above turret downed"; 36B, 37A): the crossed-out bolt over every turret and
 * floodlight a Lineman switched off, one of the status icons (their size, their depth: it reads in a blackout). When it
 * comes and goes is `PowerLook`'s, so it keeps step with the machine's own light. Picture: the `status` FX atlas, asked
 * for once a run; not there: no icon, the machine still goes dark. Nothing is made per frame.
 */
export class MachineOffIcons {
  private readonly pool: SpritePool | null = null;
  private readonly at = { x: 0.5, y: 0.5 };
  private readonly kw: number = 1;
  private readonly kh: number = 1;

  constructor(scene: Phaser.Scene) {
    const f = fxAtlasReady(scene, "status") ? fxFrame("status", NO_POWER) : null;
    if (!f) return;
    cropOrigin(f, this.at);
    this.kw = f.w / f.sw;
    this.kh = f.h / f.sh;
    this.pool = new SpritePool(scene, MAX_ICONS, fxTextureKey("status"), ABOVE_DARK.status, "normal");
  }

  draw(world: Readonly<World>, power: PowerLook, visibility: (x: number, y: number) => number): void {
    const pool = this.pool;
    if (!pool) return;
    pool.releaseAll();
    const list = world.buildings.list;
    for (let i = 0; i < list.length && pool.live < pool.cap; i++) {
      const b = list[i] as Building;
      const k = power.iconAlpha(b.id);
      if (k <= 0) continue;
      const x = buildingCentreX(b);
      const y = buildingCentreY(b);
      const a = k * visibility(x, y); // in the fog the machine doesn't show, nor does its icon
      if (a <= 0) continue;
      const size = OFF_ICON_M.size * (OFF_ICON_M.from + (1 - OFF_ICON_M.from) * power.iconPop(b.id));
      pool
        .take(NO_POWER)
        .setOrigin(this.at.x, this.at.y)
        .setPosition(x, y - OFF_ICON_M.up)
        .setDisplaySize(size * this.kw, size * this.kh)
        .setAlpha(a);
    }
  }

  destroy(): void {
    this.pool?.destroy();
  }
}
