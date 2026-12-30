import { routePointer, type ButtonRect, type PointerRoute } from "./routePointer";

/**
 * Registry of HUD buttons and which pointer is holding which button. The HUD asks it first on every
 * pointer-down; only touches it does not claim reach the sticks.
 */
export class HudButtons {
  private readonly rects: ButtonRect[] = [];
  private readonly handlers = new Map<string, () => void>();
  private readonly held = new Map<number, string>();

  /** Adds or updates a button; `onPress` runs once per press (on pointer-down). */
  set(rect: ButtonRect, onPress: () => void): void {
    const i = this.rects.findIndex((r) => r.id === rect.id);
    if (i >= 0) this.rects[i] = rect;
    else this.rects.push(rect);
    this.handlers.set(rect.id, onPress);
  }

  setVisible(id: string, visible: boolean): void {
    for (let i = 0; i < this.rects.length; i++) {
      const r = this.rects[i] as ButtonRect;
      if (r.id === id) r.visible = visible;
    }
  }

  /** Story 9.7d R3: how many buttons there are, and the i-th (for layouts that keep clear of them; no allocation). */
  get count(): number {
    return this.rects.length;
  }

  at(i: number): Readonly<ButtonRect> {
    return this.rects[i] as ButtonRect;
  }

  get(id: string): ButtonRect | undefined {
    return this.rects.find((b) => b.id === id);
  }

  /** Routes a new pointer. If it lands on a button, presses it and holds the pointer. */
  pointerDown(pointerId: number, x: number, y: number, screenWidth: number): PointerRoute {
    const route = routePointer(x, y, this.rects, screenWidth);
    if (route.kind === "button") {
      this.held.set(pointerId, route.id);
      this.handlers.get(route.id)?.();
    }
    return route;
  }

  /** Story 17.2: presses a shown button without a pointer (the controller's A on the ringed button). False = not shown. */
  press(id: string): boolean {
    const r = this.get(id);
    if (!r || !r.visible) return false;
    this.handlers.get(id)?.();
    return true;
  }

  /** Story 5.21: the button a pointer at (x, y) would press (without pressing it), or null. */
  hit(x: number, y: number, screenWidth: number): string | null {
    const route = routePointer(x, y, this.rects, screenWidth);
    return route.kind === "button" ? route.id : null;
  }

  /**
   * Story 5.21 (AC 7): holds a pointer without pressing anything (Ready yielded to the building under
   * it): its moves and lift never reach the sticks, like a button's.
   */
  claim(pointerId: number): void {
    this.held.set(pointerId, "");
  }

  /** True if this pointer is holding a button (its moves and lift must not reach the sticks). */
  owns(pointerId: number): boolean {
    return this.held.has(pointerId);
  }

  pointerUp(pointerId: number): void {
    this.held.delete(pointerId);
  }

  reset(): void {
    this.held.clear();
  }
}
