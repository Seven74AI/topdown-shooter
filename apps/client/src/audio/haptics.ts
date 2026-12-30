import type { RumblePad } from "../input/gamepads";
import { getSettings } from "../settings/settings";

/** What `vibrate` needs from the browser (tests pass a fake). */
export interface VibrateTarget {
  vibrate?: (pattern: number | readonly number[]) => boolean;
}

/**
 * Story 5.23 (AC 5, D9): one haptic, if the player's `haptics` setting is on and the browser can
 * vibrate (Android Chrome; nothing on iOS Safari or desktops). Every haptic in the game has a visual
 * twin, so a phone that can't vibrate misses nothing. Returns whether it asked the browser.
 */
export function vibrate(pattern: number | readonly number[], target: VibrateTarget | undefined = globalThis.navigator as VibrateTarget | undefined): boolean {
  if (!getSettings().haptics) return false;
  // Story 17.1 (B8): the same buzz in the controller's hands. Story 17.7 (B4): then not in the phone too (a phone with
  // a controller paired sits in a clip or on a table); the phone buzzes only when the controller could not be asked.
  if (rumbleSource !== null && rumble(patternMs(pattern))) return false;
  const fn = target?.vibrate;
  if (typeof fn !== "function") return false;
  try {
    fn.call(target, pattern as number | number[]);
    return true;
  } catch {
    return false; // a blocked / unsupported call (no user gesture yet): nothing
  }
}

/** The controller to rumble (null = none: my input is not a controller) and its motors' strength (`balance.controls.pad`). */
let rumbleSource: (() => RumblePad | null) | null = null;
let rumbleStrong = 0;
let rumbleWeak = 0;

/** Story 17.1: the Game scene names the controller that is my input (a getter: the browser hands out a new object per read); null on shutdown. */
export function setRumblePad(source: (() => RumblePad | null) | null, strong = 0, weak = 0): void {
  rumbleSource = source;
  rumbleStrong = strong;
  rumbleWeak = weak;
}

/** The whole length of a vibration pattern (buzz, pause, buzz …), ms. */
function patternMs(pattern: number | readonly number[]): number {
  if (typeof pattern === "number") return pattern;
  let ms = 0;
  for (let i = 0; i < pattern.length; i++) ms += pattern[i] as number;
  return ms;
}

const swallow = (): void => {};

/**
 * Story 17.1 (AC 4, B8): one rumble of `ms` in the controller that is my input, if the player's Vibration setting is on.
 * A no-op without a controller, on a controller or browser with no motor support, or when the browser refuses (NR-2).
 * Returns whether it asked the controller.
 */
export function rumble(ms: number, pad: RumblePad | null | undefined = rumbleSource?.()): boolean {
  if (!getSettings().haptics || !pad || !(ms > 0)) return false;
  try {
    const act = pad.vibrationActuator;
    if (act && typeof act.playEffect === "function") {
      const done = act.playEffect("dual-rumble", { startDelay: 0, duration: ms, weakMagnitude: rumbleWeak, strongMagnitude: rumbleStrong });
      if (done && typeof (done as Promise<unknown>).catch === "function") (done as Promise<unknown>).catch(swallow);
      return true;
    }
    const old = pad.hapticActuators?.[0];
    if (old && typeof old.pulse === "function") {
      const done = old.pulse(rumbleStrong, ms);
      if (done && typeof (done as Promise<unknown>).catch === "function") (done as Promise<unknown>).catch(swallow);
      return true;
    }
  } catch {
    // a refused call: nothing
  }
  return false;
}
