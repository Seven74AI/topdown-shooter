/** Which device drives the survivor: the touch sticks, keyboard + mouse, or a controller (Story 17.1). */
export type InputSource = "touch" | "mouse" | "pad";

/** Something the player did that may hand control to another device. */
export type SourceEvent = "touchDown" | "key" | "mouseButton" | "mouseMove" | "pad";

/** Mouse movement must exceed this (canvas px) to take over: jitter and synthetic moves don't count. */
export const MOUSE_SWITCH_PX = 4;

/**
 * The most recent meaningful event chooses the source (Story 1.10, AC 3). A touch-down is always
 * meaningful; for keyboard and mouse, a key press, a mouse button, or a mouse move of more than
 * MOUSE_SWITCH_PX (`movePx`: distance from where the mouse was when another device took over) is.
 * Story 17.1 (decision B4): a controller's button press, or a stick leaving its dead zone, is ("pad").
 */
export function selectSource(current: InputSource, event: SourceEvent, movePx = 0): InputSource {
  switch (event) {
    case "touchDown":
      return "touch";
    case "key":
    case "mouseButton":
      return "mouse";
    case "mouseMove":
      return movePx > MOUSE_SWITCH_PX ? "mouse" : current;
    case "pad":
      return "pad";
  }
}
