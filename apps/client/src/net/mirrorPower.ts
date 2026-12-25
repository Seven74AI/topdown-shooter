import { buildingById, updateLightState, type BuildingStateView, type MachineOff, type ReadonlyMapView, type World } from "@topdown/shared";

/**
 * Story 15.6: which machines a Lineman switched off, from the room state into the drawn World (`Building.off`: set or null,
 * no clock: the server counts). The horde and the events are drawn a little late (the render tick), the room state is not: a
 * change waits for the render tick to reach the state it came with, so a turret goes dark when the drawn Lineman gets there, with
 * its flash. A building seen for the first time (a late join, a return) is as the server says at once, and so is everything
 * while there is no render tick yet.
 */
const OFF: MachineOff = Object.freeze({ ticks: 0, by: -1, gen: 0, x: 0, y: 0 });

interface Seen {
  /** What the World shows. */
  shown: boolean;
  /** What the server said last, in the state of `tick`. */
  said: boolean;
  tick: number;
  gen: number;
}

export class PowerMirror {
  private readonly seen = new Map<number, Seen>();
  private gen = 0;
  private world: World | null = null;
  private tick = 0;
  private renderTick = Number.NaN;

  /** After `mirrorBuildings`, each frame. `stateTick`: the tick of the room state; `renderTick`: the tick that is drawn (NaN: none yet). */
  apply(buildings: ReadonlyMapView<BuildingStateView> | undefined, world: World, stateTick: number, renderTick: number): void {
    this.world = world;
    this.tick = stateTick;
    this.renderTick = renderTick;
    this.gen++;
    buildings?.forEach(this.visit);
    this.world = null;
    if (this.seen.size > world.buildings.list.length) for (const [id, s] of this.seen) if (s.gen !== this.gen) this.seen.delete(id);
    updateLightState(world); // one compare when nothing changed
  }

  private readonly visit = (b: BuildingStateView, key: string): void => {
    const id = Number(key);
    const off = b.off === true;
    let s = this.seen.get(id);
    if (!s) {
      s = { shown: false, said: off, tick: Number.NEGATIVE_INFINITY, gen: this.gen };
      this.seen.set(id, s);
    }
    s.gen = this.gen;
    if (s.said !== off) {
      this.show(id, s, s.said); // a change that still waits comes first, never lost
      s.said = off;
      s.tick = this.tick;
    }
    if (s.shown !== s.said && !(this.renderTick < s.tick)) this.show(id, s, s.said);
  };

  private show(id: number, s: Seen, off: boolean): void {
    if (s.shown === off) return;
    s.shown = off;
    const world = this.world as World;
    const b = buildingById(world, id);
    if (!b) return;
    b.off = off ? OFF : null;
    world.buildings.powerVersion++;
  }
}
