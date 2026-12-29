import { NAV_LEFT, NAV_NONE, NAV_RIGHT, nearestFocus, nextFocus, type NavDir, type NavRect } from "./focusNav";

/**
 * Story 17.2: what a focus needs from the screen it runs on. Two hosts exist: the DOM menus (`ui/domFocus.ts`: the
 * dialog on top and its buttons, fields, sliders) and the HUD's build controls (`scenes/hudPadFocus.ts`: the Build
 * panel's tiles, the action bar). `T` is a control (an element, a HUD button).
 */
export interface FocusHost<T> {
  /** The layer on top now: a name that stays the same while that screen or panel is up; "" = nothing to focus. */
  layer(): string;
  /** Fills `out` with the top layer's controls that can take the focus now (shown, enabled); returns how many. */
  collect(out: T[]): number;
  /** The control's box. */
  rect(item: T, out: NavRect): void;
  /** A name that finds the control again after the screen was redrawn ("" = none: found by place). */
  key(item: T): string;
  /** Still on screen and usable (cheap: asked every frame). */
  alive(item: T): boolean;
  /** The control a new layer starts on (several: the first wins; none: the layer's first control). */
  isDefault(item: T): boolean;
  /** Shows (`on`) or hides the focus ring on a control. */
  mark(item: T, on: boolean): void;
  /** A / ✕: press it. */
  activate(item: T): void;
  /** ◀ ▶ on a slider, a switch or a list of choices: true = it took the press (the focus does not move). */
  adjust(item: T, dir: -1 | 1): boolean;
  /** B / ○: the layer's way back (its Back, Cancel or Close). */
  back(): void;
}

/** One frame of a controller for a focus: a move (already through `NavRepeat`; −1 none), A and B (once per press). */
export interface NavInput {
  dir: number;
  confirm: boolean;
  back: boolean;
}

interface Remembered {
  key: string;
  rect: NavRect;
}

/** How many layers a scope remembers its place on (the oldest is dropped). */
const MEMORY = 24;

/**
 * Story 17.2: ONE focus — the control the controller is on — inside one host, driven by one controller.
 *
 * - The focus moves by spatial navigation (`nextFocus`); ◀ ▶ first go to a slider, switch or choice list (`adjust`).
 * - It is kept when the screen is redrawn: the same control (by `key`), else the one nearest to where it was.
 * - The layers under the one on top remember their place: when a panel closes, the layer under it gets its focus
 *   back. A layer that was closed starts fresh when it opens again (a confirm step always starts on its safe button).
 * - `padIndex` binds the scope to one controller (the browser's index); −1 = whichever was used last (a computer with
 *   one player). Story 17.4 runs up to four scopes at once on the TV, one per seat, each on its own host (its own
 *   panel) with its own controller: a scope keeps no global state, and shows its ring through its host only.
 */
export class FocusScope<T> {
  /** The control the focus is on, or null (no layer, or a layer with nothing to press). */
  current: T | null = null;
  /** The ring is shown (the controller is the input here). */
  shown = false;
  private layerKey = "";
  private currentKey = "";
  private readonly lastRect: NavRect = { x: 0, y: 0, w: 0, h: 0 };
  private hasRect = false;
  private readonly memory = new Map<string, Remembered>();
  private readonly items: T[] = [];
  private readonly rects: NavRect[] = [];
  private count = 0;

  /**
   * `forgetWhenEmpty` (the menus): with no layer left every place is forgotten, so a menu opened again later starts on
   * its own first control. False (the HUD's build tiles): the ring comes back on the tile it was on.
   */
  constructor(
    readonly host: FocusHost<T>,
    public padIndex = -1,
    private readonly forgetWhenEmpty = true,
  ) {}

  /** The layer the scope is on ("" = none). */
  get layer(): string {
    return this.layerKey;
  }

  /** Shows or hides the ring (the controller took over, or the mouse did). The focus itself stays where it is. */
  setShown(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    if (this.current !== null) this.host.mark(this.current, on);
  }

  /**
   * Once per frame, before `frame` (cheap while nothing changed): follows the layer on top and keeps the focus on a
   * living control. Returns whether there is a layer (the scope then takes the controller's menu buttons).
   */
  sync(): boolean {
    const layer = this.host.layer();
    if (layer !== this.layerKey) {
      this.remember();
      this.setCurrent(null);
      this.layerKey = layer;
      this.hasRect = false;
      if (layer === "") {
        if (this.forgetWhenEmpty) this.memory.clear();
        return false;
      }
      this.collect();
      const m = this.memory.get(layer);
      if (m) {
        // back on a layer that was under: what was opened over it is forgotten (opened again, it starts fresh)
        let after = false;
        for (const k of this.memory.keys()) {
          if (after) this.memory.delete(k);
          else if (k === layer) after = true;
        }
      }
      this.setCurrent(m ? this.find(m.key, m.rect) : this.first());
      return true;
    }
    if (layer === "") return false;
    if (this.current !== null && this.host.alive(this.current)) return true;
    // redrawn (or the layer had nothing to press until now): the same control, else the nearest to where it was
    this.collect();
    if (this.count === 0) {
      this.setCurrent(null);
      return true;
    }
    this.setCurrent(this.hasRect ? this.find(this.currentKey, this.lastRect) : this.first());
    return true;
  }

  /** One frame of the controller (after `sync`). Returns true when something was pressed or moved. */
  frame(input: Readonly<NavInput>): boolean {
    if (this.layerKey === "") return false;
    let acted = false;
    if (input.dir !== NAV_NONE) {
      this.move(input.dir as NavDir);
      acted = true;
    }
    if (input.confirm && this.current !== null && this.host.alive(this.current)) {
      this.host.activate(this.current);
      acted = true;
    }
    if (input.back) {
      this.host.back();
      acted = true;
    }
    return acted;
  }

  /** Moves the focus one step (◀ ▶ go to the control first: a slider, a switch). */
  move(dir: NavDir): void {
    this.collect();
    if (this.count === 0) return this.setCurrent(null);
    let from = this.current === null ? -1 : this.items.indexOf(this.current);
    if (from < 0) {
      // nothing focused yet (or it went): the first press lands on a control, it does not jump past one
      this.setCurrent(this.hasRect ? this.find(this.currentKey, this.lastRect) : this.first());
      return;
    }
    if ((dir === NAV_LEFT || dir === NAV_RIGHT) && this.host.adjust(this.items[from] as T, dir === NAV_RIGHT ? 1 : -1)) return;
    from = nextFocus(this.rects, this.count, from, dir);
    if (from >= 0) this.setCurrent(this.items[from] as T);
  }

  /** Puts the focus on a control of the layer (a host may ask: the Build panel opens on its quick tile). */
  focus(item: T): void {
    this.setCurrent(item);
  }

  /** Forgets every layer's place (a new run, a new seat), or one layer's (it then opens on its first control). */
  forget(layer?: string): void {
    if (layer === undefined) this.memory.clear();
    else this.memory.delete(layer);
  }

  /** The layer on top starts again on its first control (what it acts on changed: another building's action bar). */
  restart(): void {
    if (this.layerKey === "") return;
    this.collect();
    this.setCurrent(this.first());
  }

  private collect(): void {
    this.items.length = 0;
    this.count = this.host.collect(this.items);
    while (this.rects.length < this.count) this.rects.push({ x: 0, y: 0, w: 0, h: 0 });
    for (let i = 0; i < this.count; i++) this.host.rect(this.items[i] as T, this.rects[i] as NavRect);
  }

  private first(): T | null {
    for (let i = 0; i < this.count; i++) if (this.host.isDefault(this.items[i] as T)) return this.items[i] as T;
    return this.count > 0 ? (this.items[0] as T) : null;
  }

  /**
   * The control named `key` (several: the nearest to `rect`); when that one is gone, the layer's default control if it
   * marks one (a redrawn panel's own first choice), else the nearest to `rect`.
   */
  private find(key: string, rect: Readonly<NavRect>): T | null {
    if (this.count === 0) return null;
    let best = -1;
    let bestD = Number.POSITIVE_INFINITY;
    if (key !== "") {
      const tx = rect.x + rect.w / 2;
      const ty = rect.y + rect.h / 2;
      for (let i = 0; i < this.count; i++) {
        if (this.host.key(this.items[i] as T) !== key) continue;
        const r = this.rects[i] as NavRect;
        const dx = r.x + r.w / 2 - tx;
        const dy = r.y + r.h / 2 - ty;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    if (best < 0) {
      for (let i = 0; i < this.count; i++) if (this.host.isDefault(this.items[i] as T)) return this.items[i] as T;
      best = nearestFocus(this.rects, this.count, rect);
    }
    return best >= 0 ? (this.items[best] as T) : null;
  }

  private setCurrent(item: T | null): void {
    const old = this.current;
    if (old !== item) {
      if (old !== null && this.shown) this.host.mark(old, false);
      this.current = item;
      if (item !== null && this.shown) this.host.mark(item, true);
    }
    if (item !== null) {
      this.currentKey = this.host.key(item);
      this.host.rect(item, this.lastRect);
      this.hasRect = true;
    }
  }

  private remember(): void {
    if (this.layerKey === "" || !this.hasRect) return;
    // the place is read again while the control still stands (a layer that scrolled since the last move)
    if (this.current !== null && this.host.alive(this.current)) this.host.rect(this.current, this.lastRect);
    const m = this.memory.get(this.layerKey);
    if (m) {
      m.key = this.currentKey;
      m.rect.x = this.lastRect.x;
      m.rect.y = this.lastRect.y;
      m.rect.w = this.lastRect.w;
      m.rect.h = this.lastRect.h;
      // newest last
      this.memory.delete(this.layerKey);
      this.memory.set(this.layerKey, m);
      return;
    }
    if (this.memory.size >= MEMORY) {
      const oldest = this.memory.keys().next();
      if (!oldest.done) this.memory.delete(oldest.value);
    }
    this.memory.set(this.layerKey, { key: this.currentKey, rect: { x: this.lastRect.x, y: this.lastRect.y, w: this.lastRect.w, h: this.lastRect.h } });
  }
}
