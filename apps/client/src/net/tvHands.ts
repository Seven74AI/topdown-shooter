import { GHOST_KEEPALIVE_MS, GHOST_TIMEOUT_MS, HAND_LOOK, HAND_MIN_INTERVAL_MS, HAND_REFUSED_ID, MAX_PLAYERS } from "@topdown/shared";

/** Story 16.7: what a controller holds, as the TV last heard it (`typeIdx` −1 = nothing). */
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

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** The latest `building.hand_shown` per slot. Drawn only, never part of the World. No allocation per message. */
export class TvHands {
  private readonly hands: readonly TvHand[];

  /** Whose Place was refused since the scene last asked (bit = slot; Story 16.6). */
  private refused = 0;

  constructor(private readonly now: () => number = () => performance.now()) {
    this.hands = Array.from({ length: MAX_PLAYERS }, () => ({ typeIdx: -1, gx: 0, gy: 0, rot: 0, look: 0, id: 0, atMs: Number.NEGATIVE_INFINITY }));
  }

  /** `[slot, typeIdx, gx, gy, rot, look, id]`; anything else is ignored. */
  receive(m: unknown): void {
    if (!Array.isArray(m) || m.length !== 7) return;
    const [slot, typeIdx, gx, gy, rot, look, id] = m as unknown[];
    if (!isInt(slot, 0, MAX_PLAYERS - 1) || !isInt(typeIdx, -1, 255) || !isInt(gx, 0, 255) || !isInt(gy, 0, 255) || !isInt(rot, 0, 3) || !isInt(look, 0, 2) || !isInt(id, 0, 65535)) return;
    const h = this.hands[slot] as TvHand;
    h.typeIdx = typeIdx;
    h.gx = gx;
    h.gy = gy;
    h.rot = rot;
    h.look = look;
    if (id === HAND_REFUSED_ID) this.refused |= 1 << slot;
    else h.id = id;
    h.atMs = this.now();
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

/** Cells remembered: more than a second of changes at the send rate. */
const TRAIL = 32;

/**
 * Story 16.7: when a controller sends `building.hand` (a change at the input rate, an unchanged hand as a keepalive, one
 * empty hand at the end), and which cell the TV shows meanwhile: `shownAt` gives the newest cell sent at least `lagMs`
 * ago. That is the one a Place means: the player looks at the TV.
 */
export class HandSender {
  /** What to send after `step` returned true (reused). */
  readonly out = { type: "", gx: 0, gy: 0, rot: 0, look: HAND_LOOK.ok as number, id: 0 };
  private lastMs = Number.NEGATIVE_INFINITY;
  private readonly trail = Array.from({ length: TRAIL }, () => ({ gx: 0, gy: 0, rot: 0, atMs: 0 }));
  private head = 0;
  private count = 0;
  /** Which pick or chained spot the trail belongs to. */
  private hold = -1;

  /** Story 16.6: my Place was refused: the next hand says so, once. */
  refuse(): void {
    this.refusal = true;
  }
  private refusal = false;

  /** `hold` names the pick (and the Place) this cell belongs to: cells of an older one are never placed. */
  step(nowMs: number, build: boolean, type: string, gx: number, gy: number, rot: number, look: number, id: number, hold: number): boolean {
    const o = this.out;
    if (!build) {
      o.type = "";
      o.gx = o.gy = o.rot = o.look = o.id = 0;
      this.count = 0;
      this.refusal = false;
      return false;
    }
    if (type === "") gx = gy = rot = look = 0;
    if (hold !== this.hold || type === "") {
      this.hold = hold;
      this.count = 0;
    }
    if (this.refusal) id = HAND_REFUSED_ID;
    const cell = o.type !== type || o.gx !== gx || o.gy !== gy || o.rot !== rot;
    const changed = cell || o.look !== look || o.id !== id;
    const since = nowMs - this.lastMs;
    if (since < HAND_MIN_INTERVAL_MS || (!changed && ((type === "" && id === 0) || since < GHOST_KEEPALIVE_MS))) return false;
    o.type = type;
    o.gx = gx;
    o.gy = gy;
    o.rot = rot;
    o.look = look;
    o.id = id;
    this.lastMs = nowMs;
    this.refusal = false;
    if (type !== "" && (cell || this.count === 0)) {
      const t = this.trail[this.head] as (typeof this.trail)[number];
      t.gx = gx;
      t.gy = gy;
      t.rot = rot;
      t.atMs = nowMs;
      this.head = (this.head + 1) % TRAIL;
      this.count = Math.min(TRAIL, this.count + 1);
    }
    return true;
  }

  /** The cell on the TV now, for a picture `lagMs` old; null: this hold's first cell isn't on it yet. (A longer lag than the trail: the oldest kept.) */
  shownAt(nowMs: number, lagMs: number): Readonly<{ gx: number; gy: number; rot: number }> | null {
    for (let i = 1; i <= this.count; i++) {
      const t = this.trail[(this.head - i + TRAIL) % TRAIL] as (typeof this.trail)[number];
      if (t.atMs <= nowMs - lagMs || i === TRAIL) return t;
    }
    return null;
  }
}
