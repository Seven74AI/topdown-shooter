import { loadBalance } from "@topdown/shared";
import { FocusScope } from "../input/focusScope";
import { NAV_NONE, NavRepeat, padNavDir, type NavConfig } from "../input/focusNav";
import { GamepadReader, MAX_PADS, PAD, browserGamepads, type GamepadLike, type PadConfig, type PadFamily, type PadState } from "../input/gamepads";
import { MOUSE_SWITCH_PX } from "../input/selectSource";
import { DomFocusHost, controlKind, sendEscape, type DomControlKind } from "./domFocus";

/**
 * Story 17.2: the controller in the menus. One driver for the whole overlay on a computer: it reads the controllers
 * (its own `GamepadReader`: the Game scene's router keeps its own latches for the fight and the build phase), runs ONE
 * `FocusScope` over the dialog on top, and tells the screens whether the controller is the input (the ring, the prompt
 * strip, the family's button names).
 *
 * - The controller takes over on a button press or a stick leaving its dead zone, as in a fight (17.1-B4); that first
 *   press only shows the ring. The mouse (a move over 4 px, a button, the wheel), a touch or a key outside a text field
 *   hands the menus back: the ring hides, the focus stays where it was.
 * - While a dialog is up it `captured` the controller's menu buttons: the Game scene then drops A, B, X, Y and the
 *   d-pad (nothing is placed behind a menu) and my survivor stands still by the existing rules.
 * - Start / Options is not read here: in a run it is the Game scene's (it opens and closes the in-run menu).
 *
 * Story 17.4 makes one `FocusScope` + `DomFocusHost` per TV seat with `padIndex` = that seat's controller; `frameScope`
 * below is the per-scope step it can reuse.
 */
export interface PadMenuState {
  /** The controller is the menus' input (the ring and the prompts show). */
  readonly active: boolean;
  /** Its family, for the button names. */
  readonly family: PadFamily;
  /** A dialog is up (there is something to focus). */
  readonly layer: boolean;
  /** What the ring is on ("" = nothing): the hint strip's second line. */
  readonly kind: DomControlKind | "";
}

type Listener = (s: PadMenuState) => void;

/** How long after the last dialog closed the Game scene still drops the build buttons (an A that closed a menu must not place). */
const RELEASE_MS = 150;
/** With no controller plugged in, the browser's list is read only this often (frames). */
const IDLE_POLL_FRAMES = 30;

/** One frame of one scope for one controller: the direction (with repeat), A and B. Returns true when it acted. */
export function frameScope<T>(scope: FocusScope<T>, reader: GamepadReader, index: number, repeat: NavRepeat, dirState: { dir: number }, nowMs: number, cfg: NavConfig, input: { dir: number; confirm: boolean; back: boolean }): boolean {
  const st = reader.states[index] as PadState | undefined;
  if (!st || !st.connected) {
    repeat.reset();
    dirState.dir = NAV_NONE;
    return false;
  }
  dirState.dir = padNavDir(st, dirState.dir, cfg);
  input.dir = repeat.step(dirState.dir, nowMs, cfg);
  input.confirm = reader.take(index, PAD.a);
  input.back = reader.take(index, PAD.b);
  // the d-pad's own latches are not used here (the direction is read as held, for the repeat)
  return scope.frame(input);
}

export class PadMenu {
  readonly reader: GamepadReader;
  readonly scope: FocusScope<HTMLElement>;
  private readonly host: DomFocusHost;
  private readonly cfg: NavConfig;
  private readonly repeat = new NavRepeat();
  private readonly dirState = { dir: NAV_NONE };
  private readonly input = { dir: NAV_NONE, confirm: false, back: false };
  private readonly listeners = new Set<Listener>();
  private state: PadMenuState = { active: false, family: "xbox", layer: false, kind: "" };
  private padIndex = -1;
  private active = false;
  private layerUp = false;
  private lastLayerMs = Number.NEGATIVE_INFINITY;
  private nowMs = 0;
  private frames = 0;
  private sendingKey = false;
  private mouseX = Number.NaN;
  private mouseY = Number.NaN;
  private stop: (() => void) | null = null;

  constructor(root: () => ParentNode | null, padCfg: PadConfig & { menu: NavConfig } = loadBalance().controls.pad) {
    this.reader = new GamepadReader(padCfg);
    this.cfg = padCfg.menu;
    this.host = new DomFocusHost(root, {
      onBack: () => {
        this.sendingKey = true;
        try {
          sendEscape();
        } finally {
          this.sendingKey = false;
        }
      },
    });
    this.scope = new FocusScope(this.host);
  }

  get(): PadMenuState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * A dialog is up, or was until a moment ago: the Game scene drops the controller's build buttons (A, B, X, Y, d-pad).
   * True whatever the input is (a mouse player's menu also blocks the build buttons).
   */
  get captured(): boolean {
    return this.layerUp || this.nowMs - this.lastLayerMs < RELEASE_MS;
  }

  /** The controller is the menus' input. */
  get isActive(): boolean {
    return this.active;
  }

  /** One frame: `list` = the browser's controllers. */
  poll(list: ArrayLike<GamepadLike | null | undefined> | null | undefined, nowMs: number): void {
    this.nowMs = nowMs;
    const r = this.reader;
    r.poll(list);
    const used = r.activeIndex(this.padIndex);
    let tookOver = false;
    if (used >= 0) {
      this.padIndex = used;
      if (!this.active) {
        this.active = true;
        tookOver = true;
      }
    }
    const scope = this.scope;
    this.layerUp = scope.sync();
    if (this.layerUp) this.lastLayerMs = nowMs;
    scope.setShown(this.active && this.layerUp);
    if (this.active && this.layerUp) {
      const typing = this.host.typingIn(scope.current);
      if (typing) scope.focus(typing);
    }
    if (!this.active || !this.layerUp || tookOver || this.padIndex < 0) {
      // nothing a controller pressed before the menus were its own acts later (the first press only takes over)
      for (let i = 0; i < MAX_PADS; i++) r.clearPressed(i);
      this.repeat.reset();
      // a direction held while taking over moves only after it was let go
      this.dirState.dir = tookOver && this.padIndex >= 0 ? padNavDir(r.states[this.padIndex] as PadState, NAV_NONE, this.cfg) : NAV_NONE;
      if (tookOver) this.repeat.step(this.dirState.dir, nowMs + 1e9, this.cfg); // held: swallowed until released
    } else {
      frameScope(scope, r, this.padIndex, this.repeat, this.dirState, nowMs, this.cfg, this.input);
      // every other controller's presses are dropped (one player on a computer)
      for (let i = 0; i < MAX_PADS; i++) if (i !== this.padIndex) r.clearPressed(i);
    }
    this.publish();
  }

  /**
   * The Game scene's word that controller `index` is my input in the run (it took over there with a stick or a fight
   * button): the menus are the controller's too, so the shop opened with ▲ has the ring at once.
   */
  adopt(index: number): void {
    if (this.active || index < 0 || index >= MAX_PADS) return;
    this.active = true;
    this.padIndex = index;
  }

  /** The mouse, a touch or the keyboard was used: the menus are theirs again. */
  pointerUsed(): void {
    if (!this.active) return;
    this.active = false;
    this.scope.setShown(false);
    this.publish();
  }

  private publish(): void {
    const s = this.state;
    const cur = this.active && this.layerUp ? this.scope.current : null;
    const kind: DomControlKind | "" = cur ? controlKind(cur) : "";
    const family = this.padIndex >= 0 ? (this.reader.states[this.padIndex] as PadState).family : s.family;
    if (s.active === this.active && s.layer === this.layerUp && s.kind === kind && s.family === family) return;
    this.state = { active: this.active, family, layer: this.layerUp, kind };
    for (const l of this.listeners) l(this.state);
  }

  /**
   * Starts reading (one animation-frame loop and the listeners that hand the menus back to the mouse, touch or
   * keyboard). No Gamepad API: nothing happens (NR-2). Returns the stop function.
   */
  start(win: Window = window): () => void {
    if (this.stop) return this.stop;
    let raf = 0;
    let connected = false;
    const tick = (): void => {
      raf = win.requestAnimationFrame(tick);
      this.frames++;
      // with no controller the browser's list is only looked at now and then (it makes a new array each time)
      if (!connected && this.reader.count === 0 && this.frames % IDLE_POLL_FRAMES !== 0) return;
      connected = false;
      this.poll(browserGamepads(win.navigator as never), win.performance.now());
    };
    const onPad = (): void => {
      connected = true;
    };
    const onMove = (e: Event): void => {
      const m = e as MouseEvent;
      if ((e as PointerEvent).pointerType === "touch") return this.pointerUsed();
      if (!this.active || Number.isNaN(this.mouseX)) {
        // measured from where the mouse was when the controller took over
        this.mouseX = m.clientX;
        this.mouseY = m.clientY;
        return;
      }
      const dx = m.clientX - this.mouseX;
      const dy = m.clientY - this.mouseY;
      if (dx * dx + dy * dy > MOUSE_SWITCH_PX * MOUSE_SWITCH_PX) {
        this.mouseX = m.clientX;
        this.mouseY = m.clientY;
        this.pointerUsed();
      }
    };
    const onDown = (e: Event): void => {
      if (e.isTrusted === false) return; // the controller's own press on a button
      this.pointerUsed();
    };
    const onKey = (e: Event): void => {
      if (this.sendingKey || e.isTrusted === false) return;
      const t = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      // typing in the field the ring is on is the controller's flow (17.2: fields are typed on the keyboard)
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable === true)) return;
      const k = (e as KeyboardEvent).key;
      if (k === "Shift" || k === "Control" || k === "Alt" || k === "Meta") return;
      this.pointerUsed();
    };
    win.addEventListener("gamepadconnected", onPad);
    win.addEventListener("pointermove", onMove, true);
    win.addEventListener("pointerdown", onDown, true);
    win.addEventListener("wheel", onDown, { capture: true, passive: true });
    win.addEventListener("keydown", onKey, true);
    raf = win.requestAnimationFrame(tick);
    this.stop = () => {
      win.cancelAnimationFrame(raf);
      win.removeEventListener("gamepadconnected", onPad);
      win.removeEventListener("pointermove", onMove, true);
      win.removeEventListener("pointerdown", onDown, true);
      win.removeEventListener("wheel", onDown, true);
      win.removeEventListener("keydown", onKey, true);
      this.scope.setShown(false);
      this.stop = null;
    };
    return this.stop;
  }
}

let shared: PadMenu | null = null;

/** The page's one menu driver (made on first use; `main.ts` starts it, not on the TV page: Story 17.3 / 17.4). */
export function padMenu(): PadMenu {
  if (!shared) shared = new PadMenu(() => (typeof document === "undefined" ? null : document.getElementById("ui")));
  return shared;
}

/** Whether a dialog has the controller's menu buttons (false before the driver exists: tests, the TV page). */
export const padMenuCaptured = (): boolean => shared !== null && shared.captured;
