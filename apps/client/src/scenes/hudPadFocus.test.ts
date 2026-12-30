import { describe, expect, it } from "vitest";
import { HudButtons } from "../input/HudButtons";
import { NAV_DOWN, NAV_LEFT, NAV_NONE, NAV_RIGHT } from "../input/focusNav";
import { HudPadFocus } from "./hudPadFocus";

/** A 2 × 2 panel of tiles, a Close button under it, and the action bar's row. */
function hudButtons() {
  const buttons = new HudButtons();
  const presses: string[] = [];
  const add = (id: string, x: number, y: number, visible = true) => buttons.set({ id, x, y, w: 60, h: 60, visible }, () => presses.push(id));
  add("ptile0", 0, 0);
  add("ptile1", 70, 0);
  add("ptile2", 0, 70);
  add("ptile3", 70, 70, false);
  add("build", 70, 140);
  add("move", 300, 0);
  add("repair", 370, 0);
  add("sell", 440, 0);
  return { buttons, presses };
}
const PANEL = ["ptile0", "ptile1", "ptile2", "ptile3", "build"];
const ACTION = ["move", "repair", "sell"];

describe("Story 17.2: the controller's ring on the HUD (HudPadFocus)", () => {
  it("no group: no ring, nothing pressed", () => {
    const { buttons, presses } = hudButtons();
    const f = new HudPadFocus(buttons);
    f.frame("", [], "", NAV_RIGHT, true);
    expect(f.ringOn).toBe(false);
    expect(presses).toEqual([]);
  });

  it("starts on the group's first button, moves over the shown ones only and presses the ringed one", () => {
    const { buttons, presses } = hudButtons();
    const f = new HudPadFocus(buttons);
    f.frame("panel", PANEL, "ptile0", NAV_NONE, false);
    expect(f.scope.current).toBe("ptile0");
    expect(f.ringOn).toBe(true);
    expect(f.ring).toEqual({ x: 0, y: 0, w: 60, h: 60 });
    f.frame("panel", PANEL, "ptile0", NAV_RIGHT, false);
    expect(f.scope.current).toBe("ptile1");
    f.frame("panel", PANEL, "ptile0", NAV_DOWN, false); // ptile3 (straight below) is hidden: the nearest shown one below
    expect(f.scope.current).toBe("ptile2");
    f.frame("panel", PANEL, "ptile0", NAV_DOWN, false);
    expect(f.scope.current).toBe("build");
    f.frame("panel", PANEL, "ptile0", NAV_LEFT, false); // nothing to the left of Close's far edge but the tile above-left: stays in the row below it
    f.frame("panel", PANEL, "ptile0", NAV_NONE, true);
    expect(presses.length).toBe(1);
    expect(PANEL).toContain(presses[0]);
    expect(presses[0]).not.toBe("ptile3");
  });

  it("keeps to its group; the tiles remember their place, the action bar starts on its first button", () => {
    const { buttons } = hudButtons();
    const f = new HudPadFocus(buttons);
    f.frame("panel", PANEL, "ptile0", NAV_NONE, false);
    f.frame("panel", PANEL, "ptile0", NAV_RIGHT, false);
    f.frame("panel", PANEL, "ptile0", NAV_RIGHT, false); // nothing further right in the panel
    expect(f.scope.current).toBe("ptile1");
    f.frame("action", ACTION, "", NAV_NONE, false);
    expect(f.scope.current).toBe("move");
    f.frame("action", ACTION, "", NAV_RIGHT, false);
    expect(f.scope.current).toBe("repair");
    f.frame("", [], "", NAV_NONE, false);
    expect(f.ringOn).toBe(false);
    f.frame("panel", PANEL, "ptile0", NAV_NONE, false);
    expect(f.scope.current).toBe("ptile1");
    f.frame("action", ACTION, "", NAV_NONE, false);
    expect(f.scope.current).toBe("move"); // the action bar opened again (another building): from its first button
  });

  it("review M2: the action bar never opens on the Sell of a moment ago, and another building restarts it on its first action", () => {
    const { buttons, presses } = hudButtons();
    const f = new HudPadFocus(buttons);
    const bar = (nav: number, press: boolean, id: number): void => f.frame("action", ACTION, "", nav, press, true, id);
    bar(NAV_NONE, false, 7);
    bar(NAV_RIGHT, false, 7);
    bar(NAV_RIGHT, false, 7);
    expect(f.scope.current).toBe("sell");
    bar(NAV_NONE, true, 7); // A: sold
    expect(presses).toEqual(["sell"]);
    f.frame("", [], "", NAV_NONE, false); // the bar closes with the building
    bar(NAV_NONE, false, 9); // ▼ on another building
    expect(f.scope.current).toBe("move");
    bar(NAV_NONE, true, 9);
    expect(presses).toEqual(["sell", "move"]); // A is the safe first action, not a second Sell
    // ▼ again with the bar still open: the next building in reach
    bar(NAV_RIGHT, false, 9);
    bar(NAV_RIGHT, false, 9);
    expect(f.scope.current).toBe("sell");
    bar(NAV_NONE, false, 11);
    expect(f.scope.current).toBe("move");
    // the same building, redrawn frames: the ring stays
    bar(NAV_RIGHT, false, 11);
    bar(NAV_NONE, false, 11);
    expect(f.scope.current).toBe("repair");
  });

  it("a ringed button that hides hands the ring to the nearest shown one; a hidden button is never pressed", () => {
    const { buttons, presses } = hudButtons();
    const f = new HudPadFocus(buttons);
    f.frame("action", ACTION, "", NAV_NONE, false);
    f.frame("action", ACTION, "", NAV_RIGHT, false);
    buttons.setVisible("repair", false);
    f.frame("action", ACTION, "", NAV_NONE, true);
    expect(f.scope.current === "move" || f.scope.current === "sell").toBe(true);
    expect(presses).not.toContain("repair");
    expect(buttons.press("repair")).toBe(false);
  });
});
