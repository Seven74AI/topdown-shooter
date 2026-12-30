import { loadBalance } from "@topdown/shared";
import { FocusScope } from "../input/focusScope";
import { NAV_NONE, NavRepeat, padNavDir, type NavConfig } from "../input/focusNav";
import { GamepadReader, MAX_PADS, PAD, browserGamepads, type GamepadLike, type PadConfig, type PadFamily, type PadState } from "../input/gamepads";
import { MOUSE_SWITCH_PX } from "../input/selectSource";
import { DomFocusHost, controlKind, sendEscape, type DomControlKind } from "./domFocus";
import { safeArea } from "../display";
import { hintsWidth, pickHintsPlace, type HintsPlace } from "./hintsPlace";
import { padHintItems } from "./padHintItems";
import { KeyboardWatch, type ViewportLike } from "./phoneKeyboard";

/** Story 17.7 (B3): the mark on a text field that must be tapped to be typed in (the CSS draws the "TAP TO TYPE" tag). */
export const PAD_TAP_ATTR = "data-pad-tap";

/**
 * Story 17.2: the controller in the menus. One driver for the whole overlay on a computer: it reads the controllers
 * (its own `GamepadReader`: the Game scene's router keeps its own latches for the fight and the build phase), runs ONE
 * `FocusScope` over the dialog on top, and tells the screens whether the controller is the input (the ring, the prompt
 * strip, the family's button names).
 *
 * - The controller takes over on a button press or a stick leaving its dead zone, as in a fight (17.1-B4); that first
 *   press only shows the ring. The mouse (a move over 4 px, a button, the wheel), a key outside a text field or a
 *   touch on the play area (anything outside the overlay) hands the menus back: the ring hides, the focus stays where
 *   it was. A touch on a menu does NOT (Story 17.7: a controller paired to a phone): the tapped button acts, the ring
 *   and the strip stay.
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
  /** B is held back: a text field of the layer holds typed text that B would throw away (the strip then shows no B). */
  readonly backHeld?: boolean;
  /** Story 17.7 (B3): the ring is on a text field of a touch device whose keyboard is not up: "tap to type". */
  readonly tapToType?: boolean;
  /** Story 17.7 (B6, re-review M1b): the strip's corner ("" = bottom left; `ui/hintsPlace.ts`). */
  readonly hintsPlace?: HintsPlace;
}

type Listener = (s: PadMenuState) => void;

/** How long after the last dialog closed the Game scene still drops the build buttons (an A that closed a menu must not place). */
const RELEASE_MS = 150;
/** A dialog that appears within this long of the controller's own A, B, Start or ▲ counts as opened by it (no A / B guard). */
const OWN_OPEN_MS = 600;
/** With no controller plugged in, the browser's list is read only this often (frames). */
const IDLE_POLL_FRAMES = 30;
/** Story 17.7 (B6): the strip's height before it was measured (CSS px). */
const HINTS_H = 31;
/** Review M1: words the strip must not sit on (marked in the screen's own markup). */
const PAD_CLEAR = "[data-pad-clear]";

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
  private readonly cfg: NavConfig & { openGuardMs: number };
  private readonly repeat = new NavRepeat();
  private readonly dirState = { dir: NAV_NONE };
  private readonly input = { dir: NAV_NONE, confirm: false, back: false };
  private readonly listeners = new Set<Listener>();
  private state: PadMenuState = { active: false, family: "xbox", layer: false, kind: "", backHeld: false, tapToType: false, hintsPlace: "" };
  private padIndex = -1;
  private active = false;
  private layerUp = false;
  private lastLayerMs = Number.NEGATIVE_INFINITY;
  private nowMs = 0;
  private frames = 0;
  /** The frame `poll` last ran in (`captured` looks again when asked in a later one: review L3). */
  private polledFrame = 0;
  /** When this controller last pressed something that may open a dialog (A / B in a menu, Start or ▲ in the run). */
  private ownActMs = Number.NEGATIVE_INFINITY;
  /** Until then A and B are dropped: a dialog appeared that this controller did not open (a vote, a notice). */
  private guardUntilMs = Number.NEGATIVE_INFINITY;
  private sendingKey = false;
  private mouseX = Number.NaN;
  private mouseY = Number.NaN;
  private stop: (() => void) | null = null;
  // Story 17.7: a controller paired to a phone
  private readonly root: () => ParentNode | null;
  private readonly keyboard: KeyboardWatch;
  /** The browser's "the main pointer is a finger" and "the page is upright" answers (made in `start`; null = unknown: no). */
  private coarse: { readonly matches: boolean } | null = null;
  private portrait: { readonly matches: boolean } | null = null;
  private rotateEl: HTMLElement | null = null;
  private wasBlocked = false;
  private view: { readonly innerWidth: number; readonly innerHeight: number } | null = null;
  /** The control the ring was on at the last `publish` (what follows is worked out only when it changes). */
  private lastCur: HTMLElement | null = null;
  /** The text field the player tapped (its tag is gone until the ring leaves it or the keyboard closes). */
  private tapped: HTMLElement | null = null;
  /** The field that carries the tag now. */
  private tagged: HTMLElement | null = null;
  private hintsPlace: HintsPlace = "";
  /** The strip's height as last measured (0 = never). */
  private hintsH = 0;
  /** The boxes of the screen's controls and marked lines (4 numbers each; reused). */
  private readonly hintsBoxes: number[] = [];
  /** The screen's controls, listed when the ring moves (review M1; reused). */
  private readonly hintsItems: HTMLElement[] = [];

  constructor(root: () => ParentNode | null, padCfg: PadConfig & { menu: NavConfig & { openGuardMs: number }; touch?: { keyboardPx: number } } = loadBalance().controls.pad) {
    this.reader = new GamepadReader(padCfg);
    this.cfg = padCfg.menu;
    this.root = root;
    this.keyboard = new KeyboardWatch(padCfg.touch?.keyboardPx ?? 100);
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
    if (this.polledFrame !== this.frames) {
      // no controller was known to this reader on the last frames (it then looks only now and then): look now
      this.polledFrame = this.frames;
      this.layerUp = this.scope.sync();
      if (this.layerUp) this.lastLayerMs = this.nowMs = typeof performance === "undefined" ? this.nowMs : performance.now();
    }
    return this.layerUp || this.nowMs - this.lastLayerMs < RELEASE_MS;
  }

  /** The controller is the menus' input. */
  get isActive(): boolean {
    return this.active;
  }

  /**
   * Story 17.7 (B5): the "rotate your phone" screen is up: the controller does nothing, in the menus and in the run
   * (touch is blocked there too). The media query is asked first; the screen's own size only while the page is upright
   * (the TV link screens hide it).
   */
  get blocked(): boolean {
    if (this.portrait === null || !this.portrait.matches) return false;
    let el = this.rotateEl;
    if (el === null || !el.isConnected) {
      const root = this.root();
      el = this.rotateEl = root ? (root.querySelector(".rotate-overlay") as HTMLElement | null) : null;
    }
    return el !== null && el.offsetWidth > 0;
  }

  /** One frame: `list` = the browser's controllers. */
  poll(list: ArrayLike<GamepadLike | null | undefined> | null | undefined, nowMs: number): void {
    this.nowMs = nowMs;
    this.polledFrame = this.frames;
    const r = this.reader;
    const blocked = this.blocked;
    r.poll(list, blocked);
    // review L1: the rotate screen just went: what is held now was held under it
    const unblocked = this.wasBlocked && !blocked;
    this.wasBlocked = blocked;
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
    const layerWas = scope.layer;
    this.layerUp = scope.sync();
    const changed = scope.layer !== layerWas;
    const opened = this.layerUp && changed;
    // the controller's own act (A, B, Start, ▲ → shop) answers for ONE change of the dialog on top: the menu it closes
    // or the panel it opens. A vote that appears right after that change is not its own (re-review L9).
    const own = nowMs - this.ownActMs <= OWN_OPEN_MS;
    if (changed) this.ownActMs = Number.NEGATIVE_INFINITY;
    if (this.layerUp) this.lastLayerMs = nowMs;
    scope.setShown(this.active && this.layerUp);
    if (this.active && this.layerUp) {
      const typing = this.host.typingIn(scope.current);
      if (typing) scope.focus(typing);
    }
    if (!this.active || !this.layerUp || tookOver || this.padIndex < 0) {
      // nothing a controller pressed before the menus were its own acts later (the first press only takes over)
      // Start in the run opens the in-run menu: that dialog is this controller's own (▲ and my shop: `ownOpen`)
      if (this.active && !this.layerUp && !tookOver && this.padIndex >= 0 && r.take(this.padIndex, PAD.start)) this.ownActMs = nowMs;
      for (let i = 0; i < MAX_PADS; i++) r.clearPressed(i);
      this.repeat.reset();
      // a direction held while taking over moves only after it was let go
      this.dirState.dir = tookOver && this.padIndex >= 0 ? padNavDir(r.states[this.padIndex] as PadState, NAV_NONE, this.cfg) : NAV_NONE;
      if (tookOver) this.repeat.step(this.dirState.dir, nowMs + 1e9, this.cfg); // held: swallowed until released
    } else {
      if (opened || unblocked) {
        // review M3: a dialog that appears takes nothing that was already going on. A direction held (walking with the
        // stick) moves the ring only after it was let go; and a dialog this controller did not open itself (a vote, a
        // notice) takes no A / B for `openGuardMs` (an A meant for the game casts no vote).
        this.repeat.reset();
        this.dirState.dir = padNavDir(r.states[this.padIndex] as PadState, NAV_NONE, this.cfg);
        this.repeat.step(this.dirState.dir, nowMs + 1e9, this.cfg);
        if (opened && !own) this.guardUntilMs = nowMs + this.cfg.openGuardMs;
      }
      if (nowMs < this.guardUntilMs) {
        // a press dropped by the guard starts it again: A pressed again and again never gets through (re-review L8)
        if (r.take(this.padIndex, PAD.a) || r.take(this.padIndex, PAD.b)) this.guardUntilMs = nowMs + this.cfg.openGuardMs;
        r.clearPressed(this.padIndex);
      }
      this.input.confirm = this.input.back = false;
      frameScope(scope, r, this.padIndex, this.repeat, this.dirState, nowMs, this.cfg, this.input);
      if (this.input.confirm || this.input.back) this.ownActMs = nowMs;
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

  /** The Game scene's word that the controller just opened a dialog itself (▲ where it opens my shop): no A / B guard on it. */
  ownOpen(): void {
    this.ownActMs = this.nowMs;
  }

  /** The mouse, a touch or the keyboard was used: the menus are theirs again. */
  pointerUsed(): void {
    if (!this.active) return;
    this.active = false;
    this.scope.setShown(false);
    this.publish();
  }

  /** Story 17.7 (B1, B2): a finger went down on `target`. On a menu it changes nothing; anywhere else the menus are touch's again. */
  touchDown(target: EventTarget | null): void {
    const root = this.root() as (ParentNode & { contains?(n: unknown): boolean }) | null;
    if (!root || typeof root.contains !== "function" || target === null || !root.contains(target)) return this.pointerUsed();
    // a tapped text field: its "tap to type" tag is answered (the browser opens the keyboard from this touch)
    const el = target as HTMLElement;
    if (typeof el.tagName === "string" && controlKind(el) === "text") this.tapped = el;
  }

  /**
   * Story 17.7 (B3, review L2, re-review L8): a real key that types (a character or Backspace) went down in `target`.
   * In the ringed text field it means a keyboard is there (a hardware one on a tablet): the "tap to type" tag is
   * answered. Shift, Tab and the arrows say nothing (some phones send the d-pad as arrow keys).
   */
  keyIn(target: EventTarget | null, key: string): void {
    if (key.length !== 1 && key !== "Backspace") return;
    if (target !== null && target === this.scope.current && controlKind(target as HTMLElement) === "text") this.tapped = target as HTMLElement;
  }

  /** Story 17.7 (B3): the visible page's size changed (the phone's keyboard came or went). */
  viewportSize(width: number, height: number): void {
    if (this.keyboard.size(width, height) && !this.keyboard.open) this.tapped = null; // closed: the next typing needs a tap again
  }

  /**
   * Story 17.7 (B6, review M1, re-review M1b): the strip's corner for the screen on top, worked out when the ring moves
   * (never per frame): the first corner that covers no control and no line marked `data-pad-clear` (`ui/hintsPlace.ts`).
   */
  private placeHints(cur: HTMLElement, family: PadFamily, kind: DomControlKind | ""): HintsPlace {
    const v = this.view;
    if (v === null || typeof cur.getBoundingClientRect !== "function") return "";
    const root = this.root();
    const strip = root ? (root.querySelector(".pad-hints") as HTMLElement | null) : null;
    if (strip) {
      const sr = strip.getBoundingClientRect();
      if (sr.height > 0) this.hintsH = sr.height;
    }
    const vw = v.innerWidth;
    const vh = v.innerHeight;
    const boxes = this.hintsBoxes;
    let n = 0;
    let ringed = -1;
    const doc = (cur.ownerDocument ?? null) as Document | null;
    // the list the ringed control scrolls in: what it hides of its rows is under nothing
    let clipTop = 0;
    let clipBottom = vh;
    let scroller: HTMLElement | null = null;
    for (let e = cur.parentElement; e !== null && e !== root; e = e.parentElement) {
      if (e.scrollHeight <= e.clientHeight + 1) continue;
      const flow = getComputedStyle(e).overflowY;
      if (flow !== "auto" && flow !== "scroll") continue;
      const cr = e.getBoundingClientRect();
      scroller = e;
      clipTop = Math.max(0, cr.top);
      clipBottom = Math.min(vh, cr.bottom);
      break;
    }
    const add = (el: HTMLElement): void => {
      const r = el.getBoundingClientRect();
      const inList = scroller !== null && scroller.contains(el);
      const top = Math.max(inList ? clipTop : 0, r.top);
      const bottom = Math.min(inList ? clipBottom : vh, r.bottom);
      // not drawn, or scrolled out of the page or of its list: under nothing
      if (r.width <= 0 || bottom <= top || r.right <= 0 || r.left >= vw) return;
      // under a pinned header (the middle of what shows of it is something else): hidden too
      if (doc !== null && typeof doc.elementFromPoint === "function") {
        const hit = doc.elementFromPoint((Math.max(0, r.left) + Math.min(vw, r.right)) / 2, (top + bottom) / 2);
        if (hit !== null && hit !== el && !el.contains(hit) && !hit.contains(el)) return;
      }
      if (el === cur) ringed = n;
      boxes[n * 4] = r.left;
      boxes[n * 4 + 1] = top;
      boxes[n * 4 + 2] = r.right;
      boxes[n * 4 + 3] = bottom;
      n++;
    };
    const list = this.hintsItems;
    list.length = 0;
    const count = this.host.collect(list);
    for (let i = 0; i < count; i++) add(list[i] as HTMLElement);
    list.length = 0;
    // a line of words that must stay readable (the start screen's TV address, a Settings row's label) counts like a control
    const keep = root ? root.querySelectorAll(PAD_CLEAR) : null;
    for (let i = 0; keep !== null && i < keep.length; i++) add(keep[i] as HTMLElement);
    // the strip's words for this control are not drawn yet: their width is worked out (a text field: its longer line)
    const w = hintsWidth(padHintItems({ active: true, layer: true, family, kind, backHeld: false, tapToType: kind === "text" }));
    return pickHintsPlace(boxes, n, ringed, vw, vh, safeArea(), w, this.hintsH > 0 ? this.hintsH : HINTS_H);
  }

  private publish(): void {
    const s = this.state;
    const cur = this.active && this.layerUp ? this.scope.current : null;
    const kind: DomControlKind | "" = cur ? controlKind(cur) : "";
    const family = this.padIndex >= 0 ? (this.reader.states[this.padIndex] as PadState).family : s.family;
    const backHeld = cur !== null && this.host.typedText();
    if (cur !== this.lastCur) {
      this.lastCur = cur;
      if (cur !== this.tapped) this.tapped = null;
      this.hintsPlace = cur !== null ? this.placeHints(cur, family, kind) : "";
    }
    const tapToType = cur !== null && kind === "text" && this.coarse !== null && this.coarse.matches && !this.keyboard.open && this.tapped !== cur;
    const tag = tapToType ? cur : null;
    if (tag !== this.tagged) {
      if (this.tagged) this.tagged.removeAttribute(PAD_TAP_ATTR);
      if (tag) tag.setAttribute(PAD_TAP_ATTR, "");
      this.tagged = tag;
    }
    const hintsPlace = this.hintsPlace;
    if (s.active === this.active && s.layer === this.layerUp && s.kind === kind && s.family === family && s.backHeld === backHeld && s.tapToType === tapToType && s.hintsPlace === hintsPlace) return;
    this.state = { active: this.active, family, layer: this.layerUp, kind, backHeld, tapToType, hintsPlace };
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
    // Story 17.7: what the browser says about the device (each is absent in some browser: then "no", NR-2)
    const mq = (q: string): { readonly matches: boolean } | null => {
      try {
        return typeof win.matchMedia === "function" ? win.matchMedia(q) : null;
      } catch {
        return null;
      }
    };
    this.coarse = mq("(pointer: coarse)");
    this.portrait = mq("(orientation: portrait)");
    this.view = win;
    const vv = (win as { visualViewport?: ViewportLike | null }).visualViewport ?? null;
    const onViewport = (): void => {
      if (vv) this.viewportSize(vv.width, vv.height);
    };
    if (vv && typeof vv.addEventListener === "function") {
      vv.addEventListener("resize", onViewport);
      onViewport();
    }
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
      if ((e as PointerEvent).pointerType === "touch") return; // Story 17.7: the touch-down decided (`touchDown`)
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
      if ((e as PointerEvent).pointerType === "touch") return this.touchDown(e.target);
      this.pointerUsed();
    };
    const onKey = (e: Event): void => {
      if (this.sendingKey || e.isTrusted === false) return;
      const t = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      // typing in the field the ring is on is the controller's flow (17.2: fields are typed on the keyboard)
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable === true)) return this.keyIn(e.target, String((e as KeyboardEvent).key ?? ""));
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
      if (vv && typeof vv.removeEventListener === "function") vv.removeEventListener("resize", onViewport);
      if (this.tagged) this.tagged.removeAttribute(PAD_TAP_ATTR);
      this.tagged = null;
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

/** Story 17.7 (B5): the "rotate your phone" screen is up: the Game scene reads the controllers as untouched. */
export const padMenuBlocked = (): boolean => shared !== null && shared.blocked;
