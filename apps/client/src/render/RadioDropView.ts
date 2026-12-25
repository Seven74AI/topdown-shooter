import type { EdgeMarks } from "./split/edgeMarks";
import type * as Phaser from "phaser";
import { DROP_PHASE, EVENT_KINDS, EVENT_PHASE, type World } from "@topdown/shared";
import { EVENT_ATLAS, EVENT_FRAMES, PIN_H, PIN_TIP_Y, PIN_W } from "./city/eventArt";
import { aboveDarkness } from "./darkness/aboveDark";
import { EventPickupsView } from "./EventPickupsView";
import { EVENT_ARROW_CSS_PX } from "./EventView";
import { EVENT_ARROW_DISC_FRAC, EVENT_ARROW_TIP_FRAC, EVENT_ARROW_TIP_OFFSET, placeEventArrow, type EventArrowPlace, type Insets, type ScreenRect } from "./eventArrow";
import { createEventMarkerLook, eventMarkerLook } from "./eventMarkers";

/**
 * Story 14.5 (R1): the Radio's supply crate. It IS a supply drop, so it looks like one: the same flare, smoke, chute, crate, claim
 * ring, white pin and edge arrow (`EventPickupsView`, `eventMarkers.ts`), read from the objective's own record. The wave's special
 * event keeps its own view, so both can be on screen. Made when the first flare burns (most runs have none).
 */
const PIN_M = 1.3;
const RING_M = 1.1;
const SUPPLY = EVENT_KINDS.indexOf("supply_drop");

export class RadioDropView {
  /** Story 16.5 (a TV): this frame's marks go here, and nothing is drawn at the edge; null: today's edge arrow. */
  marks: EdgeMarks | null = null;
  private readonly active: World["special"]["active"];
  private readonly asEvent: World;
  private readonly look = createEventMarkerLook();
  private readonly at: EventArrowPlace = { x: 0, y: 0, angle: 0, side: 0 };
  private pickups: EventPickupsView | null = null;
  private pin: Phaser.GameObjects.Image | null = null;
  private ring: Phaser.GameObjects.Image | null = null;
  private arrow: Phaser.GameObjects.Image | null = null;
  private tip: Phaser.GameObjects.Image | null = null;
  private clockS = 0;
  private onEdge = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: Readonly<World>,
  ) {
    this.active = { ...world.special.active };
    // the same World, whose special event is the radio's drop
    this.asEvent = Object.create(world, { special: { value: { ...world.special, active: this.active, supplyDrop: world.objective.drop } } }) as World;
  }

  update(dtS: number, serverTick: number, vx: number, vy: number, vw: number, vh: number, sw: number, sh: number, k: number, insets: Insets, avoid: readonly ScreenRect[]): void {
    const d = this.world.objective.drop;
    const on = d.phase !== DROP_PHASE.NONE;
    this.onEdge = false;
    if (!on && !this.pickups) return;
    if (!this.pickups) this.make();
    const { pickups, pin, ring, arrow, tip } = this as unknown as Record<"pin" | "ring" | "arrow" | "tip", Phaser.GameObjects.Image> & { pickups: EventPickupsView };
    this.clockS += dtS;
    const a = this.active;
    a.kind = on ? SUPPLY : -1;
    a.phase = d.phase === DROP_PHASE.FLARE ? EVENT_PHASE.FLARE : EVENT_PHASE.LANDED;
    a.phaseTick = d.phaseTick;
    a.x = d.x;
    a.y = d.y;
    const look = eventMarkerLook(this.asEvent, Number.isFinite(serverTick) ? serverTick : this.world.tick, vx, vy, vw, vh, 0, this.look);
    const ppm = this.marks ? this.marks.ppm : vw > 0 ? sw / vw : 1;
    const px = EVENT_ARROW_CSS_PX * k;
    const disc = (px * EVENT_ARROW_DISC_FRAC) / ppm;
    pickups.update(dtS, look, this.clockS, disc);
    pin.setVisible(on);
    ring.setVisible(on && look.pulse);
    if (on) {
      const bob = Math.sin(this.clockS * 4) * 0.06;
      pin.setPosition(look.x, look.y + bob);
      const u = (this.clockS * 0.9) % 1;
      if (look.pulse) ring.setPosition(look.x, look.y).setDisplaySize(RING_M * (0.4 + u * 1.6), RING_M * (0.4 + u * 1.6)).setAlpha(0.6 * (1 - u));
      if (this.marks) this.marks.add(look.x, look.y, EVENT_ATLAS, EVENT_FRAMES.arrowGun, EVENT_ATLAS, EVENT_FRAMES.arrowTipWhite);
      else this.onEdge = placeEventArrow((look.x - vx) * ppm, (look.y - vy) * ppm, sw, sh, insets, k, px, avoid, this.at);
    } else this.at.side = 0;
    arrow.setVisible(this.onEdge);
    tip.setVisible(this.onEdge);
    if (!this.onEdge) return;
    const x = vx + this.at.x / ppm;
    const y = vy + this.at.y / ppm;
    arrow.setDisplaySize(disc, disc).setPosition(x, y);
    tip
      .setDisplaySize(disc * EVENT_ARROW_TIP_FRAC, disc * EVENT_ARROW_TIP_FRAC)
      .setPosition(x + Math.cos(this.at.angle) * disc * EVENT_ARROW_TIP_OFFSET, y + Math.sin(this.at.angle) * disc * EVENT_ARROW_TIP_OFFSET)
      .setRotation(this.at.angle);
  }

  /** The edge arrow as placed this frame (null: not shown): the other arrows keep off it. */
  edgeArrowAt(): Readonly<EventArrowPlace> | null {
    return this.onEdge ? this.at : null;
  }

  private make(): void {
    const s = this.scene;
    this.pickups = new EventPickupsView(s, this.asEvent);
    this.ring = aboveDarkness(s.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.ring).setVisible(false), "marker");
    this.pin = aboveDarkness(s.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.pinGun).setDisplaySize((PIN_M * PIN_W) / PIN_H, PIN_M).setOrigin(0.5, PIN_TIP_Y / PIN_H).setVisible(false), "marker");
    this.arrow = aboveDarkness(s.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.arrowGun).setVisible(false), "marker");
    this.tip = aboveDarkness(s.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.arrowTipWhite).setVisible(false), "marker");
  }
}
