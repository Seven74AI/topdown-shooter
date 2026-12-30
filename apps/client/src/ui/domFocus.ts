import type { FocusHost } from "../input/focusScope";
import type { NavRect } from "../input/focusNav";

/**
 * Story 17.2: the menus' side of the focus system (`input/focusScope.ts`): which dialog is on top inside a container,
 * what can take the focus in it, the ring, and what A, B and ◀ ▶ do to a button, a switch, a slider, a text field.
 *
 * Every screen of the overlay is a `role="dialog"` / `"alertdialog"` element, so no screen needs code of its own. A
 * screen can add:
 * - `data-pad-back` on its Back / Cancel / Close button: B / ○ presses it (none: B sends Esc, which closes the shop
 *   and the in-run menu);
 * - `data-pad-default` on the control a controller starts on (none: the `autofocus` one, else the first);
 * - `data-pad-focus` on something that is pressed but is not a button (the dawn's "tap to skip");
 * - `data-pad-layer` on a full-screen layer that is not a dialog (the dawn);
 * - `data-pad-float` on a notice outside every dialog whose buttons must stay reachable (the graphics banner).
 *
 * A host works inside ONE container: the whole overlay on a computer; Story 17.4 gives each TV seat its own panel
 * element (and `domFocus: false`: four players cannot share the page's one keyboard focus).
 */
/**
 * The ring's mark on the focused control: an attribute, not a class (a screen that redraws a control rewrites its
 * `class`, and the ring must survive that). Its value is the control's kind: the hint strip and the CSS can tell a
 * slider from a button.
 */
export const PAD_RING_ATTR = "data-pad-ring";

const DIALOGS = '[role="dialog"], [role="alertdialog"], [data-pad-layer]';
// not the browser's own colour picker: it opens a system window no controller can drive (the editor's swatches are buttons)
const FOCUSABLE = 'button, a[href], input:not([type="color"]):not([type="hidden"]), select, textarea, [role="button"], [tabindex], [data-pad-focus]';
const TEXT_TYPES = new Set(["text", "password", "email", "search", "tel", "url", "number", ""]);

export type DomControlKind = "button" | "text" | "range" | "select" | "switch";

/** What kind of control an element is for the controller. */
export function controlKind(el: Element): DomControlKind {
  const tag = el.tagName;
  if (tag === "TEXTAREA") return "text";
  if (tag === "SELECT") return "select";
  if (tag === "INPUT") {
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (type === "range") return "range";
    if (TEXT_TYPES.has(type)) return "text";
    return "button";
  }
  if (el.getAttribute("role") === "switch") return "switch";
  return "button";
}

function usable(el: Element): boolean {
  const h = el as HTMLElement & { disabled?: boolean };
  if (!h.isConnected || h.disabled === true) return false;
  if (h.getAttribute("aria-disabled") === "true" || h.getAttribute("tabindex") === "-1") return false;
  if (h.closest('[inert], [aria-hidden="true"]')) return false;
  if (typeof h.checkVisibility === "function") return h.checkVisibility({ visibilityProperty: true });
  return h.offsetWidth > 0 || h.offsetHeight > 0;
}

function shown(el: Element): boolean {
  const h = el as HTMLElement;
  if (!h.isConnected || h.closest("[inert]")) return false;
  if (typeof h.checkVisibility === "function") return h.checkVisibility({ visibilityProperty: true });
  return h.offsetWidth > 0 || h.offsetHeight > 0;
}

/** The dialog on top inside `root`: the last one shown, in document order (a card inside or after a screen wins; a screen under an `inert` is skipped). */
export function topDialog(root: ParentNode): HTMLElement | null {
  const all = root.querySelectorAll(DIALOGS);
  for (let i = all.length - 1; i >= 0; i--) {
    const el = all[i] as HTMLElement;
    if (shown(el)) return el;
  }
  return null;
}

/** A dialog's name: stays the same while that screen is up, differs between a menu and its confirm step. */
export function layerName(dialog: Element): string {
  const testId = dialog.getAttribute("data-testid") ?? "";
  const labelled = dialog.getAttribute("aria-labelledby");
  const label = labelled ? (dialog.ownerDocument.getElementById(labelled)?.textContent ?? "") : (dialog.getAttribute("aria-label") ?? dialog.getAttribute("data-pad-layer") ?? "");
  return `${testId}|${labelled ?? ""}|${label.trim().slice(0, 60)}`;
}

const press = (el: HTMLElement, type: string): void => {
  const Ctor = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
  el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, button: 0 }));
};

export interface DomFocusOptions {
  /**
   * Text fields get the page's keyboard focus when the ring lands on them, so they are typed on the keyboard (true on a
   * computer). False where several players share the page (Story 17.4).
   */
  domFocus?: boolean;
  /** B with no `data-pad-back` in the layer (default: send Esc to the page). */
  onBack?: () => void;
}

export class DomFocusHost implements FocusHost<HTMLElement> {
  private readonly domFocus: boolean;
  private readonly onBack: (() => void) | undefined;
  /** The dialog `layer()` found last (reused by `collect` in the same frame). */
  private dialog: HTMLElement | null = null;
  /** What each text field of the layer held when the layer opened, or when A last pressed one of its buttons (review L1). */
  private readonly textWas = new WeakMap<HTMLElement, string>();
  private textDialog: HTMLElement | null = null;
  private hasTexts = false;

  constructor(
    private readonly root: () => ParentNode | null,
    options: DomFocusOptions = {},
  ) {
    this.domFocus = options.domFocus !== false;
    this.onBack = options.onBack;
  }

  layer(): string {
    const root = this.root();
    this.dialog = root ? topDialog(root) : null;
    if (this.dialog !== this.textDialog) {
      this.textDialog = this.dialog;
      this.noteTexts();
    }
    return this.dialog ? layerName(this.dialog) : "";
  }

  /** Remembers what the layer's text fields hold now. */
  private noteTexts(): void {
    const d = this.dialog;
    this.hasTexts = false;
    if (!d) return;
    const fields = d.querySelectorAll("input, textarea");
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i] as HTMLInputElement;
      if (controlKind(f) !== "text") continue;
      this.textWas.set(f, f.value);
      this.hasTexts = true;
    }
  }

  /** The button that opened a sheet (`data-pad-layer`) and closes it: it stands in the screen around the sheet. */
  private opener(): HTMLElement | null {
    const d = this.dialog;
    if (!d || !d.isConnected || !d.hasAttribute("data-pad-layer")) return null;
    return (d.parentElement?.closest(DIALOGS)?.querySelector('[data-pad-back][aria-expanded="true"]') as HTMLElement | null | undefined) ?? null;
  }

  /** A text field of the layer holds text typed since the layer opened (or since A last pressed a button there): B is held back. */
  typedText(): boolean {
    const d = this.dialog;
    if (!d || !d.isConnected || !this.hasTexts) return false; // a layer without text fields (the in-run menu, the shop) is not searched
    const fields = d.querySelectorAll("input, textarea");
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i] as HTMLInputElement;
      const was = this.textWas.get(f);
      if (was !== undefined && was !== f.value && usable(f)) return true;
    }
    return false;
  }

  collect(out: HTMLElement[]): number {
    const d = this.dialog;
    if (!d || !d.isConnected) return 0;
    const add = (list: NodeListOf<Element>): void => {
      for (let i = 0; i < list.length; i++) {
        const el = list[i] as HTMLElement;
        if (usable(el) && !out.includes(el)) out.push(el);
      }
    };
    add(d.querySelectorAll(FOCUSABLE));
    // a sheet's opener is part of its layer: the ring can go to it and A closes the sheet (the way out when B is held
    // back by typed text)
    const opener = this.opener();
    if (opener && usable(opener) && !out.includes(opener)) out.push(opener);
    // a dialog inside this one that is not shown is skipped by `usable`; one that IS shown would be the top dialog
    const root = this.root();
    if (root) {
      const floats = root.querySelectorAll("[data-pad-float]");
      for (let i = 0; i < floats.length; i++) add((floats[i] as Element).querySelectorAll(FOCUSABLE));
    }
    return out.length;
  }

  rect(item: HTMLElement, out: NavRect): void {
    const r = item.getBoundingClientRect();
    out.x = r.left;
    out.y = r.top;
    out.w = r.width;
    out.h = r.height;
  }

  key(item: HTMLElement): string {
    const id = item.getAttribute("data-testid") ?? item.id;
    if (id) return id;
    const label = item.getAttribute("aria-label") ?? item.getAttribute("name") ?? item.textContent ?? "";
    return `${item.tagName}:${label.trim().slice(0, 40)}`;
  }

  alive(item: HTMLElement): boolean {
    const d = this.dialog;
    if (!d || !usable(item)) return false;
    return d.contains(item) || item.closest("[data-pad-float]") !== null || item === this.opener();
  }

  /**
   * The text field of this dialog that has the page's keyboard focus, when that is not `current`: a screen that opens
   * puts the keyboard in its first field by itself, and the ring follows it (the ring and the typing never part).
   */
  typingIn(current: HTMLElement | null): HTMLElement | null {
    if (!this.domFocus) return null;
    const d = this.dialog;
    const a = d ? (d.ownerDocument.activeElement as HTMLElement | null) : null;
    if (!a || a === current || !d || !d.contains(a) || controlKind(a) !== "text" || !usable(a)) return null;
    const tag = a.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" ? a : null;
  }

  isDefault(item: HTMLElement): boolean {
    return item.hasAttribute("data-pad-default") || (item as HTMLElement & { autofocus?: boolean }).autofocus === true || item.hasAttribute("autofocus");
  }

  mark(item: HTMLElement, on: boolean): void {
    const kind = controlKind(item);
    if (on) item.setAttribute(PAD_RING_ATTR, kind);
    else item.removeAttribute(PAD_RING_ATTR);
    // a ring that is only hidden (the mouse moved) leaves the keyboard in its text field: typing goes on (review M4);
    // a ring that moves on takes the keyboard out of the field below
    if (!on) return;
    if (item.isConnected && typeof item.scrollIntoView === "function") item.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (!this.domFocus) return;
    if (kind === "text") item.focus({ preventScroll: true });
    else {
      // typing stops when the ring leaves a text field (also one the mouse had focused)
      const active = item.ownerDocument.activeElement as HTMLElement | null;
      if (active && active !== item && typeof active.blur === "function" && active !== item.ownerDocument.body) active.blur();
    }
  }

  activate(item: HTMLElement): void {
    const kind = controlKind(item);
    if (kind === "text") {
      if (this.domFocus) item.focus({ preventScroll: true });
      return;
    }
    if (kind === "range" || kind === "select") return; // ◀ ▶ change them
    // a tap: some buttons answer the press itself (the vote), the others the click
    press(item, "pointerdown");
    press(item, "pointerup");
    item.click();
    this.noteTexts(); // the button acted on what was typed (Save, Join): B is free again
  }

  adjust(item: HTMLElement, dir: -1 | 1): boolean {
    const kind = controlKind(item);
    if (kind === "range") {
      const input = item as HTMLInputElement;
      const before = input.value;
      if (dir > 0) input.stepUp();
      else input.stepDown();
      if (input.value !== before) input.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    if (kind === "select") {
      const sel = item as HTMLSelectElement;
      const n = sel.options.length;
      let i = sel.selectedIndex + dir;
      while (i >= 0 && i < n && (sel.options[i] as HTMLOptionElement).disabled) i += dir;
      if (i >= 0 && i < n) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      return true;
    }
    if (kind === "switch") {
      // ▶ on, ◀ off (A flips it)
      const on = item.getAttribute("aria-checked") === "true";
      if (on !== dir > 0) item.click();
      return true;
    }
    return false;
  }

  back(): void {
    const d = this.dialog;
    if (this.typedText()) return; // B never throws typed text away: leave with the screen's own Back button (review L1)
    let btn = d?.isConnected ? (d.querySelector("[data-pad-back]") as HTMLElement | null) : null;
    // a sheet (`data-pad-layer`) is closed by the button that opened it, which stands in the screen around it
    if (!btn) btn = this.opener();
    if (btn && usable(btn)) {
      btn.click();
      return;
    }
    if (btn) return; // the way back is greyed out right now (a request is on its way)
    if (this.onBack) this.onBack();
  }
}

/** B's fallback on a computer: Esc to the page (the shop and the in-run menu close on it; forms that listen for Esc go back). */
export function sendEscape(doc: Document = document): void {
  // from the body, never from a text field: the game's key handler leaves a text field's keys alone
  const target: EventTarget = doc.body ?? doc;
  for (const type of ["keydown", "keyup"]) target.dispatchEvent(new KeyboardEvent(type, { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
}
