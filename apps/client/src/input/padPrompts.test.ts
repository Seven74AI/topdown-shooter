import { describe, expect, it } from "vitest";
import { PAD } from "./gamepads";
import { FIGHT_BUTTONS, PING_STICK_ARROWS, fightPrompt, padPrompt } from "./padPrompts";

/** Story 17.1 (AC 2, B6): the prompts follow the controller's family. */
describe("padPrompts", () => {
  it("the fight's four actions sit on Epic 17's buttons", () => {
    expect(FIGHT_BUTTONS).toEqual({ swap: PAD.rb, consumable: PAD.lb, ping: PAD.lt, menu: PAD.start });
  });
  it("Xbox names", () => {
    expect((["swap", "consumable", "ping", "menu"] as const).map((a) => fightPrompt("xbox", a))).toEqual(["RB", "LB", "LT", "MENU"]);
    expect([PAD.a, PAD.b, PAD.x, PAD.y].map((b) => padPrompt("xbox", b))).toEqual(["A", "B", "X", "Y"]);
  });
  it("PlayStation names", () => {
    expect((["swap", "consumable", "ping", "menu"] as const).map((a) => fightPrompt("playstation", a))).toEqual(["R1", "L1", "L2", "OPTIONS"]);
    expect([PAD.a, PAD.b, PAD.x, PAD.y].map((b) => padPrompt("playstation", b))).toEqual(["✕", "○", "□", "△"]);
  });
  it("every button of the standard layout has a name in both families", () => {
    for (const b of Object.values(PAD)) for (const f of ["xbox", "playstation"] as const) expect(padPrompt(f, b).length).toBeGreaterThan(0);
  });
  it("B5: the four ping chips' arrows, in chip order", () => {
    expect(PING_STICK_ARROWS).toEqual(["▲", "▶", "▼", "◀"]);
  });
});
