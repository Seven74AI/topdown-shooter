import { PAD, type GamepadLike, type PadButton } from "./gamepads";

/** Story 17.1: a fake browser `Gamepad` for tests (mutable: set `axes`, press and release buttons, unplug). */
export class FakeGamepad implements GamepadLike {
  connected = true;
  mapping = "standard";
  readonly axes = [0, 0, 0, 0];
  readonly buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  /** What `rumble` asked for, newest last. */
  readonly effects: { type: string; duration: number; strongMagnitude: number; weakMagnitude: number }[] = [];
  vibrationActuator: GamepadLike["vibrationActuator"] = {
    playEffect: (type, p) => {
      this.effects.push({ type, duration: p.duration, strongMagnitude: p.strongMagnitude, weakMagnitude: p.weakMagnitude });
      return Promise.resolve("complete");
    },
  };

  constructor(
    readonly index = 0,
    public id = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)",
  ) {}

  press(b: PadButton, value = 1): this {
    const btn = this.buttons[b] as { pressed: boolean; value: number };
    btn.pressed = value > 0;
    btn.value = value;
    return this;
  }

  release(b: PadButton): this {
    return this.press(b, 0);
  }

  left(x: number, y: number): this {
    this.axes[0] = x;
    this.axes[1] = y;
    return this;
  }

  right(x: number, y: number): this {
    this.axes[2] = x;
    this.axes[3] = y;
    return this;
  }
}

export const DUALSENSE_ID = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)";
export { PAD };
