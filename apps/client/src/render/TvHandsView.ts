import type * as Phaser from "phaser";
import { HAND_LOOK, MAX_PLAYERS, buildingById, buildingStats, buildingTypeIds, footprint, type Box, type BuildingRotation, type World } from "@topdown/shared";
import type { TvHands } from "../net/tvHands";
import type { HudModel } from "../scenes/hudModel";
import { ABOVE_STANDING_DEPTH } from "./barricadeLook";
import { ghostLabel, glideGhost, hideGhostGlide, newGhostGlide } from "./ghostGlide";
import { PlacementPreview } from "./PlacementPreview";
import { SLOT_COLORS } from "./playerColors";

/** The outline of the building a player stands by or moves: each slot a little further out, so two on one show both. */
const MARK_LINE_M = 0.09;
const MARK_PAD_M = 0.12;
const MARK_STEP_M = 0.12;
/** The label's bottom edge above the footprint's top edge (m), as a teammate's ghost. */
const LABEL_LIFT_M = 0.25;

/**
 * Story 16.7: what every controller carries, on the TV: green or red as on a phone, framed in the player's colour, with
 * "Ana · Wood barricade" above it (the HUD's ghost labels), and an outline round the building a player stands by. It takes
 * `TeammateGhostView`'s place there. No allocation per frame.
 */
export class TvHandsView {
  private readonly hands = Array.from({ length: MAX_PLAYERS }, (_, slot) => ({
    color: SLOT_COLORS[slot] ?? 0xffffff,
    glide: newGhostGlide(),
    preview: null as PlacementPreview | null,
    mark: null as Phaser.GameObjects.Graphics | null,
    markId: 0,
    markVersion: -1,
    name: "",
    typeIdx: -1,
  }));
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  constructor(private readonly scene: Phaser.Scene) {}

  update(world: Readonly<World>, hands: TvHands, nameOf: (slot: number) => string, dtMs: number, m: HudModel): void {
    const build = world.run.phase === "build";
    const ids = buildingTypeIds(world.balance);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const v = this.hands[slot] as (typeof this.hands)[number];
      const h = build ? hands.live(slot) : null;
      this.markBuilding(world, v, slot, h?.id ?? 0);
      const type = h ? ids[h.typeIdx] : undefined;
      const stats = type !== undefined ? buildingStats(world.balance, type) : undefined;
      if (!h || !stats || type === undefined) {
        v.preview?.hide();
        hideGhostGlide(v.glide);
        m.ghostLabelShown[slot] = 0;
        continue;
      }
      const b = footprint(stats, h.gx, h.gy, h.rot, this.box);
      const x = (b.minX + b.maxX) / 2;
      const y = (b.minY + b.maxY) / 2;
      glideGhost(v.glide, h.typeIdx, h.rot, x, y, dtMs, world.balance.controls.tv.handGlideS * 1000);
      v.preview ??= new PlacementPreview(this.scene, v.color);
      v.preview.draw(world, type, h.gx, h.gy, h.rot as BuildingRotation, h.look === HAND_LOOK.ok, h.look === HAND_LOOK.resting);
      v.preview.shift(v.glide.x - x, v.glide.y - y);
      const name = nameOf(slot);
      if (v.name !== name || v.typeIdx !== h.typeIdx || m.ghostLabelText[slot] === "") {
        v.name = name;
        v.typeIdx = h.typeIdx;
        m.ghostLabelText[slot] = ghostLabel(name, stats.name);
      }
      m.ghostLabelAt[slot * 2] = v.glide.x;
      m.ghostLabelAt[slot * 2 + 1] = v.glide.y - (b.maxY - b.minY) / 2 - LABEL_LIFT_M;
      m.ghostLabelShown[slot] = 1;
    }
  }

  private markBuilding(world: Readonly<World>, v: (typeof this.hands)[number], slot: number, id: number): void {
    if (id === v.markId && world.buildings.version === v.markVersion) return;
    v.markId = id;
    v.markVersion = world.buildings.version;
    const b = id !== 0 ? buildingById(world, id) : undefined;
    if (!b) {
      v.mark?.clear().setVisible(false);
      return;
    }
    v.mark ??= this.scene.add.graphics().setDepth(ABOVE_STANDING_DEPTH);
    const p = MARK_PAD_M + slot * MARK_STEP_M;
    v.mark
      .clear()
      .lineStyle(MARK_LINE_M, v.color, 1)
      .strokeRect(b.minX - p, b.minY - p, b.maxX - b.minX + 2 * p, b.maxY - b.minY + 2 * p)
      .setVisible(true);
  }

  destroy(): void {
    for (const v of this.hands) {
      v.preview?.destroy();
      v.mark?.destroy();
    }
  }
}
