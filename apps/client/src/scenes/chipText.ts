/**
 * Story 5.19 (AC 7, D8): the item chip's text while holding, built only when one of its parts
 * changes (no string per frame): carrying "×{n} left" (Story 9.7b; it was "{name} · ${price} · ×{n} left"), pinned "↩ carry · {name}".
 */
export class ChipText {
  private name = "";
  private price = -1;
  private left = -1;
  private pinned = false;
  private short = false;
  private moving = false;
  private text = "";

  /** `short` (main-session decision, the 120 px short-screen chip): "↩ carry" / "×{n} left". */
  get(name: string, price: number, left: number, pinned: boolean, short = false, moving = false): string {
    if (name !== this.name || price !== this.price || left !== this.left || pinned !== this.pinned || short !== this.short || moving !== this.moving || this.text === "") {
      this.moving = moving;
      this.name = name;
      this.price = price;
      this.left = left;
      this.pinned = pinned;
      this.short = short;
      // Story 5.22 (AC 12): a building being moved is free and not a new one: "{name} · moving".
      // Story 9.7b (B1, designer 2026-11-29): carrying, the chip says only how many are left ("×6 left"): the title plate
      // above it already names the type and its price.
      if (short) this.text = pinned ? "↩ carry" : moving ? "Moving" : `×${left} left`;
      else this.text = pinned ? `↩ carry · ${name}` : moving ? `${name} · moving` : `×${left} left`;
    }
    return this.text;
  }
}

/**
 * Story 5.19 (AC 7): how many more of a type at `price` I can still place: the cap minus owned and
 * pending, and what the shown wallet (wallet − pending prices) covers; never below 0.
 */
export function chipLeft(cap: number, owned: number, pendingCount: number, shownWallet: number, price: number): number {
  const room = Math.max(0, cap - owned - pendingCount);
  if (!(price > 0)) return room;
  return Math.max(0, Math.min(room, Math.floor(shownWallet / price)));
}
