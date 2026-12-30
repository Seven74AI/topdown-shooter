import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { PadMenu, type PadMenuState } from "./padMenu";

/**
 * Story 17.7 (B1, B2): which touch hands the menus back. The unit project has no DOM: the overlay is a stand-in that
 * only knows what is inside it (the real screens are walked in `tools/checks/padPhoneDomLayout.test.ts`).
 */
const inside = { tagName: "BUTTON", getAttribute: () => null };
const outside = { tagName: "CANVAS", getAttribute: () => null };
const overlay = { contains: (n: unknown) => n === inside, querySelectorAll: () => [], querySelector: () => null } as unknown as ParentNode;

describe("Story 17.7: a touch on a menu does not hand control back, a touch on the play area does", () => {
  it("a finger on a menu changes nothing; a finger outside the overlay hands the menus back", () => {
    const m = new PadMenu(() => overlay, loadBalance().controls.pad);
    const seen: PadMenuState[] = [];
    m.subscribe((s) => seen.push(s));
    m.adopt(0);
    expect(m.isActive).toBe(true);
    m.touchDown(inside as unknown as EventTarget);
    expect(m.isActive).toBe(true);
    expect(seen).toHaveLength(0);
    m.touchDown(outside as unknown as EventTarget);
    expect(m.isActive).toBe(false);
  });

  it("with no overlay (or a touch on nothing) the touch hands back, as before", () => {
    const m = new PadMenu(() => null, loadBalance().controls.pad);
    m.adopt(0);
    m.touchDown(inside as unknown as EventTarget);
    expect(m.isActive).toBe(false);
    const n = new PadMenu(() => overlay, loadBalance().controls.pad);
    n.adopt(0);
    n.touchDown(null);
    expect(n.isActive).toBe(false);
  });

  it("B5: not blocked where the browser was never asked (no window: tests, no matchMedia)", () => {
    expect(new PadMenu(() => overlay, loadBalance().controls.pad).blocked).toBe(false);
  });

  it("the keyboard's threshold comes from the balance file", () => {
    expect(loadBalance().controls.pad.touch.keyboardPx).toBe(100);
  });
});
