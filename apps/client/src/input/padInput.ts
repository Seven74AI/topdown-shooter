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
 * holds the ping chips open the right stick picks a ping instead (decision B5) and keeps the last aim.
 */
export class PadInput {
  readonly ping: PadPing = { pressed: false, held: false, released: false, dir: -1 };
  /**
   * Story 17.1 review M1: the ping chips are open on screen (the owner sets it each frame before `sticks`). Only then
   * does LT / L2 take the right stick away from aiming; where no chips can open, LT changes nothing.
   */
  chipsOpen = false;
  /** B5: the right stick does not fire while LT holds the chips open, and after it until the stick is back under the fire threshold. */
  private aimLock = false;
  private pingDir = -1;
  /** Review H1: the right stick was under the fire threshold once since LT went down (a stick already tilted picks nothing). */
  private pingArmed = false;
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
    this.pingArmed = false;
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
    if (ping.pressed) this.pingArmed = false;
    if (ping.held) {
      // review H1: with pick FR A the stick is tilted all fight long, so a push picks only after the stick was back
      // under the fire threshold once since LT went down (the chips show first)
      const q = stickQuadrant(p);
      if (q < 0) this.pingArmed = true;
      if (this.pingArmed && q !== this.pingDir) {
        this.pingDir = q;
        ping.dir = q;
      }
    } else {
      this.pingDir = -1;
      this.pingArmed = false;
    }
    // review M1: the stick belongs to the chips only while they are really open; then no firing until it is back under the threshold
    if (ping.held && this.chipsOpen) this.aimLock = true;
    else if (this.aimLock && !p.fire) this.aimLock = false;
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
