/**
 * Story 17.7 (B3): is the phone's keyboard up? No browser says so directly; the visible page gets shorter when it is.
 * The tallest height seen for the current width is the page without a keyboard (a turned phone starts again); the
 * keyboard counts as open while the height is at least `px` under that. Pure: fed by `visualViewport`'s resize event.
 */
export class KeyboardWatch {
  open = false;
  private width = -1;
  private tallest = 0;

  constructor(private readonly px: number) {}

  /** The visible page's size now. Returns true when `open` changed. */
  size(width: number, height: number): boolean {
    if (!(width > 0) || !(height > 0)) return false;
    if (Math.abs(width - this.width) > 1) {
      this.width = width;
      this.tallest = height;
    } else if (height > this.tallest) this.tallest = height;
    const open = this.tallest - height >= this.px;
    if (open === this.open) return false;
    this.open = open;
    return true;
  }
}

/** What the watch needs from `window.visualViewport` (absent in old browsers: the keyboard is then never seen, NR-2). */
export interface ViewportLike {
  readonly width: number;
  readonly height: number;
  addEventListener(type: "resize", fn: () => void): void;
  removeEventListener(type: "resize", fn: () => void): void;
}
