import type { SimEvent } from "@topdown/shared";

/**
 * Story 5.4 (AC 6/7): who is flaming right now, for the cones the client draws. Phaser-free.
 *
 * - Remote flamers (and every flamer solo): `weapon.flame_started` / `weapon.flame_stopped` (burst
 *   edges, never one per tick); the cone points along the flamer's drawn heading.
 * - Lost or late events never leave a cone on forever (brief line 14): online, `patch` is fed the
 *   flamer's synced fuel (`ammo`) on every state patch; when it has not fallen for
 *   `FLAME_STALE_PATCHES` patches in a row, or the flamer is not alive, the cone is off.
 * - My own cone online (2.7: instant): `setLocal` from the local fire clock each step; the
 *   server's events about me are ignored then (they arrive an RTT late). Story 16.4: so is every phone's survivor on
 *   the TV, which plays their inputs itself (`predictLocal` once per survivor).
 *
 * Fixed per-slot records ("p0"–"p3" and solo's "local"): no allocation after construction.
 */
export const FLAME_STALE_PATCHES = 3;

interface Rec {
  id: string;
  on: boolean;
  weapon: string;
  lastAmmo: number;
  stale: number;
  alive: boolean;
}

const MAX_FLAMERS = 8;

interface Predicted {
  id: string;
  on: boolean;
  weapon: string;
  readonly dir: { x: number; y: number };
}
const NOBODY = { dir: { x: 1, y: 0 } };

export class FlameCues {
  private readonly recs: Rec[] = [];
  /** Online: whose cones `setLocal` drives (their events are ignored): me, or on the TV every survivor. Solo: nobody. */
  private readonly predicted: Predicted[] = [];

  constructor() {
    for (let i = 0; i < MAX_FLAMERS; i++) this.recs.push({ id: "", on: false, weapon: "", lastAmmo: -1, stale: 0, alive: true });
  }

  /** Online: this survivor's cone comes from a fire clock here (`setLocal`), not from the server's events. */
  predictLocal(id: string): void {
    if (!this.ownOf(id)) this.predicted.push({ id, on: false, weapon: "", dir: { x: 1, y: 0 } });
  }

  private ownOf(id: string): Predicted | null {
    for (const p of this.predicted) if (p.id === id) return p;
    return null;
  }

  /** My aim (the first one's). */
  get localDir(): Readonly<{ x: number; y: number }> {
    return (this.predicted[0] ?? NOBODY).dir;
  }

  /** The aim of a cone played here, or null (it follows the drawn heading). */
  dirOf(id: string): Readonly<{ x: number; y: number }> | null {
    return this.ownOf(id)?.dir ?? null;
  }

  private rec(id: string, create: boolean): Rec | null {
    let free: Rec | null = null;
    for (const r of this.recs) {
      if (r.id === id) return r;
      if (r.id === "" && !free) free = r;
    }
    if (!create || !free) return null;
    free.id = id;
    free.on = false;
    free.lastAmmo = -1;
    free.stale = 0;
    free.alive = true;
    return free;
  }

  /** One drained sim event. */
  handle(e: SimEvent): void {
    if (e.type !== "weapon.flame_started" && e.type !== "weapon.flame_stopped") return;
    if (this.ownOf(e.playerId)) return;
    const r = this.rec(e.playerId, true);
    if (!r) return;
    if (e.type === "weapon.flame_started") {
      r.on = true;
      r.weapon = e.weapon;
    } else r.on = false;
  }

  /** Online, per state patch: the flamer's synced fuel of the active slot and whether it stands. */
  patch(id: string, ammo: number, alive: boolean): void {
    if (this.ownOf(id)) return;
    const r = this.rec(id, true);
    if (!r) return;
    r.stale = r.lastAmmo >= 0 && ammo < r.lastAmmo ? 0 : r.stale + 1;
    r.lastAmmo = ammo;
    r.alive = alive;
  }

  /** The predicted flame of `id` (default: the first one, me) on this step (online). */
  setLocal(on: boolean, weapon: string, dirX: number, dirY: number, id?: string): void {
    const p = id === undefined ? this.predicted[0] : this.ownOf(id);
    if (!p) return;
    p.on = on;
    if (on) {
      p.weapon = weapon;
      p.dir.x = dirX;
      p.dir.y = dirY;
    }
  }

  /** The weapon `id` is flaming with now, or "" (off). */
  flaming(id: string): string {
    const own = this.ownOf(id);
    if (own) return own.on ? own.weapon : "";
    const r = this.rec(id, false);
    if (!r || !r.on || !r.alive) return "";
    // a patch-fed record: fuel stopped falling for 3 patches → the stop event was lost or is late
    if (r.lastAmmo >= 0 && r.stale >= FLAME_STALE_PATCHES) return "";
    return r.weapon;
  }

  /** A player left: forget them. */
  drop(id: string): void {
    const r = this.rec(id, false);
    if (r) r.id = "";
  }

  clear(): void {
    for (const r of this.recs) r.id = "";
    for (const p of this.predicted) p.on = false;
  }
}
