/**
 * Story 17.1: the ONE module that reads controllers (the browser's Gamepad API). Pure: no DOM types, no settings, no
 * Phaser. It reads up to `MAX_PADS` controllers at once and keeps each one's input apart (`states[i]`, i = the
 * browser's `Gamepad.index`), so Story 17.3 can give each TV seat its own; on a computer the `InputRouter` follows the
 * one that was used last. Nothing is allocated per poll: the states are made once, and a controller's name is parsed
 * only when it changes.
 *
 * Only controllers the browser reports with the **standard** layout are read (decision 17.1-B1): Xbox and PlayStation
 * pads are, in Chrome, Edge and Safari; a guessed layout would press the wrong buttons.
 */

/** How many controllers are read at once (the browser's own limit is 4). */
export const MAX_PADS = 4;

/** The prompt family: A B X Y names, or the PlayStation names (decision 17.1-B2). */
export type PadFamily = "xbox" | "playstation";

/** The standard layout's button indices (w3c "Standard Gamepad"), named the Xbox way. */
export const PAD = Object.freeze({
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  back: 8,
  start: 9,
  ls: 10,
  rs: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const);
export type PadButton = (typeof PAD)[keyof typeof PAD];

/** The standard layout has 16 buttons (a 17th, the logo button, is not used). */
const BUTTONS = 16;

/** What `audio/haptics.ts › rumble` needs of a browser `Gamepad` (Chrome, Edge, Safari: `vibrationActuator`; older Firefox: `hapticActuators`). */
export interface RumblePad {
  readonly vibrationActuator?: { playEffect?: (type: string, params: { startDelay: number; duration: number; weakMagnitude: number; strongMagnitude: number }) => unknown } | null | undefined;
  readonly hapticActuators?: ArrayLike<{ pulse?: (value: number, durationMs: number) => unknown } | null | undefined> | null | undefined;
}

/** What the reader needs of a browser `GamepadButton` / `Gamepad` (tests pass fakes). */
export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value: number;
}
export interface GamepadLike extends RumblePad {
  readonly id: string;
  readonly index: number;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: ArrayLike<number>;
  readonly buttons: ArrayLike<GamepadButtonLike>;
}

/** `balance.controls.pad`'s reading numbers (fractions of a full tilt / travel). */
export interface PadConfig {
  readonly moveDeadZone: number;
  readonly aimDeadZone: number;
  readonly fireThreshold: number;
  readonly triggerHold: number;
}

/** One controller's input, refreshed by `GamepadReader.poll`. */
export class PadState {
  /** Plugged in, standard layout, seen at the last poll. False = every value below is neutral. */
  connected = false;
  /** The browser's name for it (kept after a disconnect, with the family, so the prompts don't flip). */
  id = "";
  family: PadFamily = "xbox";
  /** The browser's object from the last poll (rumble goes through it), or null. */
  raw: GamepadLike | null = null;
  /** Left stick with the dead zone applied: length 0 inside it, rising to 1 at the rim (+y down). */
  moveX = 0;
  moveY = 0;
  moveMag = 0;
  /** Right stick: a unit direction, or (0, 0) under the aim dead zone. */
  aimX = 0;
  aimY = 0;
  /** Right stick's raw tilt (0–1). */
  aimTilt = 0;
  /** Right stick at or past the fire threshold (pick FR A: tilting it aims and fires). */
  fire = false;
  /** Buttons held now (bit i = standard button i; the triggers count from `triggerHold`). */
  held = 0;
  /** Buttons pressed since they were last taken (`GamepadReader.take`): one bit per press, never repeated while held. */
  pressed = 0;
  /** Buttons released at the last poll (this poll only). */
  released = 0;
  /** This poll saw a new button press or a stick leaving its dead zone: the player is using this controller. */
  activity = false;
  /** @internal last poll's "stick is out of its dead zone" flags (activity edges). */
  moveOut = false;
  aimOut = false;

  /** Everything neutral (a disconnect: no input is left behind). Name and family are kept. */
  reset(): void {
    this.raw = null;
    this.moveX = this.moveY = this.moveMag = 0;
    this.aimX = this.aimY = this.aimTilt = 0;
    this.fire = false;
    this.held = this.pressed = this.released = 0;
    this.activity = false;
    this.moveOut = this.aimOut = false;
  }
}

/** PlayStation controllers by name: Sony's USB vendor id (054c) or the names browsers give them. */
const PLAYSTATION = /054c|dualsense|dualshock|playstation|ps[345]\b|sony|^wireless controller/i;

/** The prompt family of a controller's browser name (decision 17.1-B2: everything not Sony gets A B X Y). */
export function padFamily(id: string): PadFamily {
  return PLAYSTATION.test(id) ? "playstation" : "xbox";
}

/** Whether the reader takes this controller (decision 17.1-B1). */
export function padUsable(pad: GamepadLike | null | undefined): pad is GamepadLike {
  return pad !== null && pad !== undefined && pad.connected && pad.mapping === "standard" && pad.index >= 0 && pad.index < MAX_PADS;
}

const axis = (axes: ArrayLike<number>, i: number): number => {
  const v = axes[i];
  return typeof v === "number" && v === v ? v : 0; // a missing axis or NaN reads as centred
};

export class GamepadReader {
  /** One state per browser index, made once. */
  readonly states: readonly PadState[] = Object.freeze(Array.from({ length: MAX_PADS }, () => new PadState()));
  /** How many are connected after the last poll. */
  count = 0;

  constructor(private cfg: PadConfig) {}

  setConfig(cfg: PadConfig): void {
    this.cfg = cfg;
  }

  /**
   * Reads every controller of the browser's list (`navigator.getGamepads()`; null = no Gamepad API: all disconnected).
   * A slot that is missing, unplugged or not standard becomes neutral and `connected = false`.
   */
  poll(list: ArrayLike<GamepadLike | null | undefined> | null | undefined): void {
    let seen = 0;
    const n = list ? list.length : 0;
    for (let i = 0; i < n; i++) {
      const pad = (list as ArrayLike<GamepadLike | null | undefined>)[i];
      if (!padUsable(pad)) continue;
      const bit = 1 << pad.index;
      if (seen & bit) continue; // one state per index
      seen |= bit;
      this.read(this.states[pad.index] as PadState, pad);
    }
    let count = 0;
    for (let i = 0; i < MAX_PADS; i++) {
      const st = this.states[i] as PadState;
      if (seen & (1 << i)) count++;
      else if (st.connected) {
        st.connected = false;
        st.reset();
      }
    }
    this.count = count;
  }

  private read(st: PadState, pad: GamepadLike): void {
    const c = this.cfg;
    if (!st.connected || pad.id !== st.id) {
      // newly plugged in (or another controller took this index): its name is parsed once
      st.reset();
      st.connected = true;
      st.id = pad.id;
      st.family = padFamily(pad.id);
      st.held = this.heldBits(pad);
      st.raw = pad;
      this.sticks(st, pad);
      st.moveOut = st.moveMag > 0;
      st.aimOut = st.aimTilt >= c.aimDeadZone;
      // a button already down when it appears is how browsers reveal a controller: that is the player using it
      // (it takes over), but the button itself does nothing: `pressed` stays empty until its next press
      st.activity = st.held !== 0 || st.moveOut || st.aimOut;
      return;
    }
    st.raw = pad;
    const held = this.heldBits(pad);
    const down = held & ~st.held;
    st.released = st.held & ~held;
    st.pressed |= down;
    st.held = held;
    this.sticks(st, pad);
    const moveOut = st.moveMag > 0;
    const aimOut = st.aimTilt >= c.aimDeadZone;
    st.activity = down !== 0 || (moveOut && !st.moveOut) || (aimOut && !st.aimOut);
    st.moveOut = moveOut;
    st.aimOut = aimOut;
  }

  private heldBits(pad: GamepadLike): number {
    const b = pad.buttons;
    const n = Math.min(b.length, BUTTONS);
    const hold = this.cfg.triggerHold;
    let bits = 0;
    for (let i = 0; i < n; i++) {
      const btn = b[i];
      if (!btn) continue;
      // the two triggers are analogue: held from `triggerHold` of their travel (a pad that only says "pressed" counts too)
      const on = i === PAD.lt || i === PAD.rt ? btn.value >= hold || (btn.pressed && !(btn.value > 0)) : btn.pressed;
      if (on) bits |= 1 << i;
    }
    return bits;
  }

  private sticks(st: PadState, pad: GamepadLike): void {
    const c = this.cfg;
    const a = pad.axes;
    // left stick: the touch stick's rule (`stick.ts`): zero under the dead zone, then 0 → 1 to the rim
    const lx = axis(a, 0);
    const ly = axis(a, 1);
    const ld = Math.sqrt(lx * lx + ly * ly);
    const lm = ld > 1 ? 1 : ld;
    if (ld === 0 || lm < c.moveDeadZone) {
      st.moveX = st.moveY = st.moveMag = 0;
    } else {
      const scaled = c.moveDeadZone >= 1 ? 1 : (lm - c.moveDeadZone) / (1 - c.moveDeadZone);
      st.moveX = (lx / ld) * scaled;
      st.moveY = (ly / ld) * scaled;
      st.moveMag = scaled;
    }
    // right stick: no aim under the aim dead zone, a direction above it, fire from the threshold (17.1-B3)
    const rx = axis(a, 2);
    const ry = axis(a, 3);
    const rd = Math.sqrt(rx * rx + ry * ry);
    const tilt = rd > 1 ? 1 : rd;
    st.aimTilt = tilt;
    if (rd === 0 || tilt < c.aimDeadZone) {
      st.aimX = st.aimY = 0;
      st.fire = false;
    } else {
      st.aimX = rx / rd;
      st.aimY = ry / rd;
      st.fire = tilt >= c.fireThreshold;
    }
  }

  /** True once per press of `button` on controller `i` (clears the latch), like the keyboard's `takeSwap`. */
  take(i: number, button: PadButton): boolean {
    const st = this.states[i];
    if (!st) return false;
    const bit = 1 << button;
    if (!(st.pressed & bit)) return false;
    st.pressed &= ~bit;
    return true;
  }

  /** Whether `button` is held on controller `i` now. */
  isHeld(i: number, button: PadButton): boolean {
    const st = this.states[i];
    return st !== undefined && (st.held & (1 << button)) !== 0;
  }

  /** Whether `button` was let go on controller `i` at the last poll. */
  wasReleased(i: number, button: PadButton): boolean {
    const st = this.states[i];
    return st !== undefined && (st.released & (1 << button)) !== 0;
  }

  /** Drops every pending press of controller `i` (a menu opened: nothing pressed before it acts after it). */
  clearPressed(i: number): void {
    const st = this.states[i];
    if (st) st.pressed = 0;
  }

  /** The lowest-numbered controller that showed activity at the last poll, `prefer` first; −1 = none. */
  activeIndex(prefer = -1): number {
    if (prefer >= 0 && prefer < MAX_PADS && (this.states[prefer] as PadState).activity) return prefer;
    for (let i = 0; i < MAX_PADS; i++) if ((this.states[i] as PadState).activity) return i;
    return -1;
  }
}

/**
 * The right stick as a four-way pick (the ping chips, decision 17.1-B5): 0 up, 1 right, 2 down, 3 left; −1 while it
 * is under the fire threshold.
 */
export function stickQuadrant(st: Readonly<PadState>): number {
  if (!st.fire) return -1;
  if (Math.abs(st.aimY) >= Math.abs(st.aimX)) return st.aimY < 0 ? 0 : 2;
  return st.aimX > 0 ? 1 : 3;
}

/** What `browserGamepads` needs of `navigator`. */
export interface GamepadSource {
  getGamepads?: () => ArrayLike<GamepadLike | null>;
}

/**
 * The browser's controllers, or null where there is no Gamepad API or the page may not use it (NR-2: a no-op fallback;
 * an embedded page without the `gamepad` permission throws).
 */
export function browserGamepads(nav: GamepadSource | undefined = globalThis.navigator as GamepadSource | undefined): ArrayLike<GamepadLike | null> | null {
  if (!nav || typeof nav.getGamepads !== "function") return null;
  try {
    return nav.getGamepads();
  } catch {
    return null;
  }
}

/** Whether a usable controller is plugged in (the Settings panel shows its Vibration row then). */
export function anyPadConnected(list: ArrayLike<GamepadLike | null | undefined> | null): boolean {
  if (!list) return false;
  for (let i = 0; i < list.length; i++) if (padUsable(list[i])) return true;
  return false;
}
