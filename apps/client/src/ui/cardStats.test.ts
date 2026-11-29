import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { cardStatLines } from "./cardStats";

describe("card stat lines (Story 5.13; Story 9.7e F6)", () => {
  it("the Tactical flashlight card reads its beam from gear.json (coneDeg / rangeM): no empty stat line (F6, pick A)", () => {
    const b = loadBalance();
    const g = b.gear.items.tactical_flashlight as { coneDeg?: number; rangeM?: number };
    expect(cardStatLines(b).tactical_flashlight).toBe(`${g.coneDeg}° beam · ${g.rangeM} m`);
    expect(cardStatLines(b).tactical_flashlight).toBe("80° beam · 12 m"); // today's balance
  });

  it("every card item has a stat line", () => {
    for (const [id, line] of Object.entries(cardStatLines(loadBalance()))) expect(line, id).not.toBe("");
  });
});
