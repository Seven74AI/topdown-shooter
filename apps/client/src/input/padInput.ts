import type { LobRange, PlayerInput } from "@topdown/shared";
import { PAD, stickQuadrant, type GamepadReader, type PadState } from "./gamepads";
import { applyLobLength, touchLobDistance } from "./lobAim";
import { getSettings } from "../settings/settings";

type MutablePlayerInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };

/** Story 17.1 (decision B5): the controller's ping controls of one frame (`pingFrame` reads them; reused, no allocation). */
export interface PadPing {
  /** LT / L2 went down this frame: the chips open. */
  pressed: boolean;
  /** LT / L2 is held: the chips stay open. */
  held: boolean;
  /** LT / L2 was let go this frame: the chips close. */
  released: boolean;
  /** The right stick was pushed a new way while LT is held: chip 0–3 (▲ ▶ ▼ ◀), once per push; −1 = none. */
  dir: number;
}

/**
 * Story 17.1's controller rule for ONE controller, with the little it remembers between frames (Story 17.3 took it out
 * of `InputRouter` so each TV seat has its own). The same rules as the touch sticks (pick FR A): the left stick walks
 * (dead zone, then 0 → full speed; "Always full speed" as on touch), the right stick aims and, from the fire threshold,
 * fires; a lob's distance grows from the threshold to the rim; aim assist rides the same "no assist" bit. While LT / L2
 * is held the right stick picks a ping instead (decision B5) and keeps the last aim.
 */
export class PadInput {
  readonly ping: PadPing = { pressed: false, held: false, released: false, dir: -1 };
  /** B5: the right stick does not fire while LT is held, and after it until the stick is back under the fire threshold. */
  private aimLock = false;
  private pingDir = -1;
  /** The last aim the controller gave (kept while the ping chips have the stick). */
  private aimX = 0;
  private aimY = 0;

  constructor(
    private readonly pads: GamepadReader,
    private readonly fireThreshold: number,
  ) {}

  /** Another controller, or the same one back: nothing is carried over. */
  reset(): void {
    this.aimLock = false;
    this.pingDir = -1;
  }

  /** RB / R1 (swap) and LB / L1 (consumable) of controller `index`, once per press: sets the two edge flags it finds. */
  edges(index: number, out: MutablePlayerInput): void {
    if (this.pads.take(index, PAD.rb)) out.swap = true;
    if (this.pads.take(index, PAD.lb)) out.consumable = true;
  }

  /** Move, aim, fire and the "no assist" bit of controller `index` into `out`; `throwing`: this input carries a throw (no fire). */
  sticks(index: number, out: MutablePlayerInput, lob: Readonly<LobRange> | null, throwing: boolean): MutablePlayerInput {
    const p = this.pads.states[index] as PadState;
    const ping = this.ping;
    ping.held = p.connected && this.pads.isHeld(index, PAD.lt);
    ping.pressed = this.pads.take(index, PAD.lt);
    ping.released = this.pads.wasReleased(index, PAD.lt);
    ping.dir = -1;
    if (ping.held) {
      this.aimLock = true;
      const q = stickQuadrant(p);
      if (q !== this.pingDir) {
        this.pingDir = q;
        ping.dir = q;
      }
    } else {
      this.pingDir = -1;
      if (this.aimLock && !p.fire) this.aimLock = false;
    }
    if (getSettings().alwaysFullSpeed === true && p.moveMag > 0) {
      out.moveX = p.moveX / p.moveMag;
      out.moveY = p.moveY / p.moveMag;
    } else {
      out.moveX = p.moveX;
      out.moveY = p.moveY;
    }
    if (this.aimLock) {
      out.aimX = this.aimX;
      out.aimY = this.aimY;
      if (lob) applyLobLength(out, lob, touchLobDistance(lob, 0, this.fireThreshold)); // a throw from LB still carries its range
      out.fire = false;
    } else {
      this.aimX = out.aimX = p.aimX;
      this.aimY = out.aimY = p.aimY;
      if (lob) applyLobLength(out, lob, touchLobDistance(lob, p.aimTilt, this.fireThreshold));
      out.fire = p.fire && !throwing;
    }
    out.isMouse = !getSettings().aimAssist;
    return out;
  }
}
