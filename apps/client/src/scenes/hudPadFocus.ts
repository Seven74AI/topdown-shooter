import type { HudButtons } from "../input/HudButtons";
import { FocusScope, type FocusHost } from "../input/focusScope";
import { NAV_NONE, type NavRect } from "../input/focusNav";

/**
 * Story 17.2: the HUD's side of the focus system (`input/focusScope.ts`): the same focus as the menus', over the HUD's
 * button registry. A "group" is the set of HUD buttons the ring can be on (the Build panel's tiles, the action bar);
 * only the buttons shown now count. A press runs the button's own handler, exactly as a tap does.
 */
export class HudPadFocus implements FocusHost<string> {
  readonly scope = new FocusScope<string>(this, -1, false);
  private group = "";
  private ids: readonly string[] = [];
  private fallback = "";
  /** The ringed button's box this frame (canvas px), valid while `ringOn`. */
  readonly ring: NavRect = { x: 0, y: 0, w: 0, h: 0 };
  ringOn = false;
  private readonly input = { dir: NAV_NONE, confirm: false, back: false };
  private subject = 0;

  constructor(private readonly buttons: HudButtons) {}

  /**
   * One frame. `group` "" = no ring; `ids` = the group's buttons; `first` = where a group starts when it has no
   * remembered place and that button is shown. `nav` = a move (−1 none), `press` = A. `forget` = this group keeps no
   * place (the action bar: it always opens on its first, safe action, never on the Sell of a moment ago); `subject` =
   * what the group acts on (the selected building): when it changes the group starts again on its first button.
   */
  frame(group: string, ids: readonly string[], first: string, nav: number, press: boolean, forget = false, subject = 0): void {
    const was = this.group;
    this.group = group;
    this.ids = ids;
    this.fallback = first;
    const scope = this.scope;
    if (forget) scope.forget(group); // before the scope looks: an opening group finds no place to come back to
    const up = scope.sync();
    if (forget && group === was && subject !== this.subject) scope.restart();
    this.subject = subject;
    scope.setShown(up);
    if (up) {
      this.input.dir = nav;
      this.input.confirm = press;
      scope.frame(this.input);
    }
    const cur = scope.current;
    const r = cur !== null && up ? this.buttons.get(cur) : undefined;
    this.ringOn = r !== undefined && r.visible;
    if (r && this.ringOn) {
      this.ring.x = r.x;
      this.ring.y = r.y;
      this.ring.w = r.w;
      this.ring.h = r.h;
    }
  }

  layer(): string {
    return this.group;
  }

  collect(out: string[]): number {
    for (let i = 0; i < this.ids.length; i++) {
      const id = this.ids[i] as string;
      const r = this.buttons.get(id);
      if (r && r.visible && r.w > 0 && r.h > 0) out.push(id);
    }
    return out.length;
  }

  rect(item: string, out: NavRect): void {
    const r = this.buttons.get(item);
    out.x = r ? r.x : 0;
    out.y = r ? r.y : 0;
    out.w = r ? r.w : 0;
    out.h = r ? r.h : 0;
  }

  key(item: string): string {
    return item;
  }

  alive(item: string): boolean {
    const r = this.buttons.get(item);
    return r !== undefined && r.visible && this.ids.includes(item);
  }

  isDefault(item: string): boolean {
    return item === this.fallback;
  }

  mark(): void {
    // the ring is drawn by the HUD scene from `ring` / `ringOn`
  }

  activate(item: string): void {
    this.buttons.press(item);
  }

  adjust(): boolean {
    return false;
  }

  back(): void {
    // B is the scene's (it closes the panel or the action bar)
  }
}
