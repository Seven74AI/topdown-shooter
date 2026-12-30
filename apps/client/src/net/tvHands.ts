import { GHOST_TIMEOUT_MS, MAX_PLAYERS } from "@topdown/shared";

/** Story 16.7 / 17.4: what a seat holds, as the TV shows it (`typeIdx` −1 = nothing). */
export interface TvHand {
  typeIdx: number;
  gx: number;
  gy: number;
  rot: number;
  look: number;
  /** The building this player stands by or moves (0 = none). */
  id: number;
  /** When it arrived (the store's clock, ms). */
  atMs: number;
}

/** The latest hand per slot (Story 17.6: only the TV's own seats, shown locally). Drawn only, never part of the World. */
export class TvHands {
  private readonly hands: readonly TvHand[];

  /** Whose Place was refused since the scene last asked (bit = slot; Story 16.6). */
  private refused = 0;

  constructor(private readonly now: () => number = () => performance.now()) {
    this.hands = Array.from({ length: MAX_PLAYERS }, () => ({ typeIdx: -1, gx: 0, gy: 0, rot: 0, look: 0, id: 0, atMs: Number.NEGATIVE_INFINITY }));
  }

  /**
   * Story 17.4: a seat at the TV's own computer: its hand is shown by the TV itself, every frame it holds something or
   * stands by a building (no round trip). `typeIdx` −1 with `id` 0: nothing.
   */
  show(slot: number, typeIdx: number, gx: number, gy: number, rot: number, look: number, id: number): void {
    const h = this.hands[slot];
    if (!h) return;
    h.typeIdx = typeIdx;
    h.gx = gx;
    h.gy = gy;
    h.rot = rot;
    h.look = look;
    h.id = id;
    h.atMs = this.now();
  }

  /** Story 17.4: a local seat's Place was refused (the buzz, once). */
  refuse(slot: number): void {
    if (slot >= 0 && slot < this.hands.length) this.refused |= 1 << slot;
  }

  takeRefused(): number {
    const r = this.refused;
    this.refused = 0;
    return r;
  }

  /** This slot's hand, or null: never heard, empty, or silent for `GHOST_TIMEOUT_MS`. */
  live(slot: number): Readonly<TvHand> | null {
    const h = this.hands[slot];
    if (!h || (h.typeIdx < 0 && h.id === 0)) return null;
    return this.now() - h.atMs <= GHOST_TIMEOUT_MS ? h : null;
  }

  clearSlot(slot: number): void {
    const h = this.hands[slot];
    if (!h) return;
    h.typeIdx = -1;
    h.id = 0;
  }

  clearAll(): void {
    for (let i = 0; i < this.hands.length; i++) this.clearSlot(i);
  }
}
