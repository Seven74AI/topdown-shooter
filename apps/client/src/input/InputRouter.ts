import { loadBalance, type LobRange, type PlayerInput } from "@topdown/shared";
import { GamepadReader, PAD, stickQuadrant, type GamepadLike, type PadConfig, type PadFamily, type PadState } from "./gamepads";
import { applyLobLength, mouseLobDistance, touchLobDistance } from "./lobAim";
import { KeyboardMouse } from "./KeyboardMouse";
import { keyAction } from "./keyMap";
import { selectSource, type InputSource, type SourceEvent } from "./selectSource";
import { getSettings } from "../settings/settings";
import type { TouchSticks } from "./TouchSticks";

export type MutablePlayerInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };

/** Phaser `pointer.button` value for the primary (left) mouse button. */
const LEFT_BUTTON = 0;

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
 * Owns the input sources (touch sticks, keyboard + mouse, and since Story 17.1 a controller) and builds the one
 * PlayerInput per frame from whichever was used last (Story 1.10). No Phaser, no DOM: the HUD scene feeds it
 * pointer events (tagged with `pointer.wasTouch`), the DOM layer feeds it keys, the game scene polls the
 * controllers (`pollPads`) and converts the cursor to world space. A mouse pointer never creates a touch stick.
 */
export class InputRouter {
  source: InputSource = "touch";
  readonly kbm = new KeyboardMouse();
  /** Last mouse position in canvas px (NaN until the mouse is seen). */
  cursorX = Number.NaN;
  cursorY = Number.NaN;
  /** Where the mouse was when touch took over; it must move > MOUSE_SWITCH_PX from here to switch back. */
  private anchorX = Number.NaN;
  private anchorY = Number.NaN;
  /** Story 5.23 (D12): mouse moves seen so far (the scene's cursor follow starts once it changes after a pick / Place). */
  mouseMoves = 0;
  /** Called on every source change (cursor style). */
  onSourceChange: ((source: InputSource) => void) | null = null;

  /** Story 17.1: every controller's input (`pads.states[i]`); this router follows `padIndex`. */
  readonly pads: GamepadReader;
  /** The controller that was used last (the browser's index), −1 until one is. */
  padIndex = -1;
  /** Story 17.1 (B5): this frame's ping controls from the controller (filled by `build`). */
  readonly padPing: PadPing = { pressed: false, held: false, released: false, dir: -1 };
  /**
   * Review M1: the ping chips are open on screen (the scene sets it each frame before `build`). Only then does LT / L2
   * take the right stick away from aiming; where no chips can open (solo, downed, the cooldown) LT changes nothing.
   */
  pingChipsOpen = false;
  /** B5: the right stick does not fire while LT holds the chips open, and after it until the stick is back under the fire threshold. */
  private padAimLock = false;
  private padPingDir = -1;
  /** Review H1: the right stick was under the fire threshold once since LT went down (a stick already tilted picks nothing). */
  private padPingArmed = false;
  /** The last aim the controller gave (kept while the ping chips have the stick). */
  private padAimX = 0;
  private padAimY = 0;
  private readonly padFire: number;

  constructor(
    readonly sticks: TouchSticks,
    padCfg: PadConfig = loadBalance().controls.pad,
  ) {
    this.pads = new GamepadReader(padCfg);
    this.padFire = padCfg.fireThreshold;
  }

  get isMouse(): boolean {
    return this.source === "mouse";
  }

  /** Story 17.1: the controller is my input. */
  get isPad(): boolean {
    return this.source === "pad";
  }

  /** The followed controller's state, or null before any controller was used. */
  get pad(): PadState | null {
    return this.padIndex >= 0 ? (this.pads.states[this.padIndex] as PadState) : null;
  }

  /** The prompt family while the controller is my input, else "" (the HUD shows prompts only then). */
  get padFamily(): PadFamily | "" {
    const p = this.pad;
    return this.source === "pad" && p ? p.family : "";
  }

  /** Story 17.1 (AC 3): the controller is my input and it is gone (unplugged, battery, out of range). */
  get padLost(): boolean {
    const p = this.pad;
    return this.source === "pad" && p !== null && !p.connected;
  }

  /**
   * Story 17.1: reads the browser's controllers (`browserGamepads()`), once per frame before `build`. A controller that
   * was just used (a button press, a stick pushed to the fire threshold) becomes my input (decision B4, review M2).
   */
  pollPads(list: ArrayLike<GamepadLike | null | undefined> | null | undefined, focused = true): void {
    this.pads.poll(list, !focused); // review L6: not focused = every controller reads as untouched
    const i = this.pads.activeIndex(this.padIndex);
    if (i < 0) return;
    if (i !== this.padIndex) {
      this.padIndex = i;
      this.padAimLock = false;
      this.padPingDir = -1;
      this.padPingArmed = false;
      this.pads.keepNewPresses(i); // review L2: what was pressed on it before I followed it does nothing now
    }
    this.apply("pad");
  }

  private apply(event: SourceEvent, movePx = 0): void {
    const next = selectSource(this.source, event, movePx);
    if (next === this.source) return;
    this.source = next;
    if (next === "mouse") {
      this.sticks.reset(); // a resting thumb must not keep steering once the mouse took over
    } else {
      this.kbm.leftButton = false;
      this.anchorX = this.cursorX;
      this.anchorY = this.cursorY;
      if (next === "pad") this.sticks.reset(); // Story 17.1: nor once the controller did
    }
    this.onSourceChange?.(next);
  }

  /** `onButton`: the HUD buttons claimed this pointer (it presses the button; no stick, no fire). */
  pointerDown(pointerId: number, x: number, y: number, wasTouch: boolean, button: number, onButton: boolean, screenWidth: number): void {
    if (wasTouch) {
      this.apply("touchDown");
      if (!onButton) this.sticks.pointerDown(pointerId, x, y, screenWidth);
      return;
    }
    this.cursorX = x;
    this.cursorY = y;
    this.apply("mouseButton");
    if (!onButton && button === LEFT_BUTTON) this.kbm.leftButton = true;
  }

  /** `ownedByButton`: the pointer is holding a HUD button (touch moves then never reach the sticks). */
  pointerMove(pointerId: number, x: number, y: number, wasTouch: boolean, ownedByButton: boolean, leftDown = false): void {
    if (wasTouch) {
      if (!ownedByButton) this.sticks.pointerMove(pointerId, x, y);
      return;
    }
    if (x !== this.cursorX || y !== this.cursorY) this.mouseMoves++;
    this.cursorX = x;
    this.cursorY = y;
    if (this.source === "mouse") return;
    if (Number.isNaN(this.anchorX)) {
      this.anchorX = x; // first sighting of the mouse: measure movement from here
      this.anchorY = y;
      return;
    }
    const dx = x - this.anchorX;
    const dy = y - this.anchorY;
    this.apply("mouseMove", Math.sqrt(dx * dx + dy * dy));
    // Back in mouse mode with the button physically held: keep firing (the cached flag was cleared).
    if (this.isMouse) this.kbm.leftButton = leftDown;
  }

  /** `leftStillDown`: for a mouse, whether the left button is still held after this release. */
  pointerUp(pointerId: number, wasTouch: boolean, leftStillDown: boolean): void {
    if (wasTouch) {
      this.sticks.pointerUp(pointerId);
      return;
    }
    if (!leftStillDown) this.kbm.leftButton = false;
  }

  /** Returns true if the key is bound (the caller prevents the browser default). Story 5.23: `key` = the layout's letter. */
  keyDown(code: string, repeat = false, key?: string): boolean {
    const handled = this.kbm.keyDown(code, repeat, key);
    // Esc (the in-run menu, Story 2.11) is not play: it never switches a touch player to the mouse.
    if (handled && !repeat && keyAction(code) !== "menu") this.apply("key");
    return handled;
  }

  keyUp(code: string): boolean {
    return this.kbm.keyUp(code);
  }

  /** True once per menu press: Esc (Story 2.11), or Start / Options on the followed controller (Story 17.1). */
  takeMenu(): boolean {
    const key = this.kbm.takeMenu();
    const start = this.padIndex >= 0 && this.pads.take(this.padIndex, PAD.start);
    return key || start;
  }

  /** Review L2: drops every press not yet taken on any controller (Story 17.2 calls it when the screen changes). */
  dropPadPresses(): void {
    this.pads.clearAllPressed();
  }

  /** Story 5.15: holding a building starts: the aim stick and the mouse button let go; movement (stick, keys) is kept. */
  releaseAim(): void {
    this.kbm.leftButton = false;
    this.sticks.releaseAim();
  }

  /** Window blur / tab hidden: release every key, the mouse button and the sticks. */
  releaseAll(): void {
    this.kbm.releaseAll();
    this.sticks.reset();
  }

  /**
   * Fills `out` (reused, no allocation) for this frame. `hudSwap` is the swap button's edge;
   * origin and cursor are world meters (the survivor's interpolated position, the cursor through
   * the zoomed camera); they are only read in mouse mode. Story 5.5: `lob` = the launcher in hand
   * (null otherwise): the aim's length then carries the lob distance (FR-A; `lobAim.ts`), with
   * `bodyRadiusM` for the mouse's muzzle offset. Every other weapon keeps a unit aim. Story 5.12:
   * `lob` is the throwable consumable's range while no launcher is in hand (D11), and
   * `hudConsumable` the consumable button's edge (E on desktop is latched here); `throwLob` the
   * throwable in the slot: the flagged input encodes its range and drops `fire` (review L5).
   */
  build(out: MutablePlayerInput, hudSwap: boolean, originX: number, originY: number, cursorWorldX: number, cursorWorldY: number, lob: Readonly<LobRange> | null = null, bodyRadiusM = 0, hudConsumable = false, throwLob: Readonly<LobRange> | null = null): MutablePlayerInput {
    const keySwap = this.kbm.takeSwap();
    out.swap = hudSwap || keySwap; // edge flag: LocalSimHost latches it for one step
    const keyConsumable = this.kbm.takeConsumable();
    // Story 17.1: RB / R1 and LB / L1 on the followed controller, once per press (taken every frame, like the keys)
    const pi = this.padIndex;
    const padSwap = pi >= 0 && this.pads.take(pi, PAD.rb);
    const padConsumable = pi >= 0 && this.pads.take(pi, PAD.lb);
    if (padSwap) out.swap = true;
    out.consumable = hudConsumable || keyConsumable || padConsumable; // Story 5.12: edge flag, latched by the hosts for one step
    // Story 5.12 review L5: the input that carries a throw always encodes the THROW's own range (never
    // the launcher's: a swap in flight can't change how the server decodes it) and fires nothing.
    const throwing = out.consumable && throwLob !== null;
    if (throwing) lob = throwLob;
    if (this.source === "mouse") {
      const mv = this.kbm.moveVector();
      out.moveX = mv.x;
      out.moveY = mv.y;
      if (Number.isNaN(cursorWorldX) || Number.isNaN(cursorWorldY)) {
        out.aimX = 0;
        out.aimY = 0;
      } else {
        const aim = this.kbm.aimAt(originX, originY, cursorWorldX, cursorWorldY);
        out.aimX = aim.x;
        out.aimY = aim.y;
        if (lob) applyLobLength(out, lob, mouseLobDistance(originX, originY, cursorWorldX, cursorWorldY, bodyRadiusM));
      }
      out.fire = this.kbm.leftButton && !throwing;
      out.isMouse = true;
      return out;
    }
    if (this.source === "pad") return this.buildPad(out, lob, throwing);
    const mv = this.sticks.moveVector();
    out.moveX = mv.x;
    out.moveY = mv.y;
    const aim = this.sticks.aimVector();
    out.aimX = aim.x;
    out.aimY = aim.y;
    if (lob) applyLobLength(out, lob, touchLobDistance(lob, aim.deflection, this.sticks.aimDeadZoneFrac));
    out.fire = aim.fire && !throwing;
    // Story 10.1 (B6): aim assist off rides the input's "no assist" bit (FR4's mouse bit): the server and the client
    // mirror skip assist on it; nothing else reads it. No protocol change.
    out.isMouse = !getSettings().aimAssist;
    return out;
  }

  /**
   * Story 17.1: the controller's frame. The same rules as the touch sticks (pick FR A): the left stick walks (dead zone,
   * then 0 → full speed; "Always full speed" as on touch), the right stick aims and, from the fire threshold, fires; a
   * lob's distance grows from the threshold to the rim; aim assist rides the same "no assist" bit. While LT / L2 is
   * held the right stick picks a ping instead (decision B5) and keeps the last aim.
   */
  private buildPad(out: MutablePlayerInput, lob: Readonly<LobRange> | null, throwing: boolean): MutablePlayerInput {
    const p = this.pads.states[this.padIndex] as PadState;
    const ping = this.padPing;
    ping.held = p.connected && this.pads.isHeld(this.padIndex, PAD.lt);
    ping.pressed = this.pads.take(this.padIndex, PAD.lt);
    ping.released = this.pads.wasReleased(this.padIndex, PAD.lt);
    ping.dir = -1;
    if (ping.pressed) this.padPingArmed = false;
    if (ping.held) {
      // review H1: with pick FR A the stick is tilted all fight long, so a push picks only after the stick was back
      // under the fire threshold once since LT went down (the chips show first)
      const q = stickQuadrant(p);
      if (q < 0) this.padPingArmed = true;
      if (this.padPingArmed && q !== this.padPingDir) {
        this.padPingDir = q;
        ping.dir = q;
      }
    } else {
      this.padPingDir = -1;
      this.padPingArmed = false;
    }
    // review M1: the stick belongs to the chips only while they are really open; then no firing until it is back under the threshold
    if (ping.held && this.pingChipsOpen) this.padAimLock = true;
    else if (this.padAimLock && !p.fire) this.padAimLock = false;
    if (getSettings().alwaysFullSpeed === true && p.moveMag > 0) {
      out.moveX = p.moveX / p.moveMag;
      out.moveY = p.moveY / p.moveMag;
    } else {
      out.moveX = p.moveX;
      out.moveY = p.moveY;
    }
    if (this.padAimLock) {
      out.aimX = this.padAimX;
      out.aimY = this.padAimY;
      if (lob) applyLobLength(out, lob, touchLobDistance(lob, 0, this.padFire)); // a throw from LB still carries its range
      out.fire = false;
    } else {
      this.padAimX = out.aimX = p.aimX;
      this.padAimY = out.aimY = p.aimY;
      if (lob) applyLobLength(out, lob, touchLobDistance(lob, p.aimTilt, this.padFire));
      out.fire = p.fire && !throwing;
    }
    out.isMouse = !getSettings().aimAssist;
    return out;
  }
}
