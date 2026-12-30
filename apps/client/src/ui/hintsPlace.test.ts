import { describe, expect, it } from "vitest";
import { hintsWidth, pickHintsPlace } from "./hintsPlace";
import { padHintItems } from "./padHintItems";

/** Story 17.7 (re-review M1b): the strip's corner. An iPhone 13 on its side: 664 × 390, notch sides 47, home bar 21. */
const VW = 664;
const VH = 390;
const SAFE = { top: 0, right: 47, bottom: 21, left: 47 };
const W = 290;
const H = 31;
const pick = (boxes: number[][], ringed = -1) => pickHintsPlace(boxes.flat(), boxes.length, ringed, VW, VH, SAFE, W, H);

const MID = [250, 150, 400, 200];
const BOTTOM_LEFT = [60, 330, 200, 370];
const TOP_RIGHT = [560, 10, 610, 50]; // the shop's Close
const TOP_LEFT = [47, 8, 91, 52]; // Settings' Back
const BOTTOM_RIGHT = [500, 330, 610, 370];

describe("Story 17.7: the prompt strip's corner (bottom left, top right, top left, bottom right)", () => {
  it("nothing in the corners: bottom left", () => {
    expect(pick([])).toBe("");
    expect(pick([MID])).toBe("");
  });

  it("a control at the bottom left (ringed or not) sends it to the top right", () => {
    expect(pick([BOTTOM_LEFT, MID], 1)).toBe("tr");
    expect(pick([BOTTOM_LEFT, MID], 0)).toBe("tr");
  });

  it("re-review M1b: bottom left and top right both taken (the shop's cards and its Close): top left; with Settings' Back there too: bottom right", () => {
    expect(pick([BOTTOM_LEFT, TOP_RIGHT])).toBe("tl");
    expect(pick([BOTTOM_LEFT, TOP_RIGHT, TOP_LEFT])).toBe("br");
  });

  it("every corner taken: the first corner that leaves the ringed control free", () => {
    const all = [BOTTOM_LEFT, TOP_RIGHT, TOP_LEFT, BOTTOM_RIGHT];
    expect(pick(all, 0)).toBe("tr");
    expect(pick(all, 1)).toBe("");
    expect(pick(all, -1)).toBe("");
  });

  it("the same screen gives the same corner wherever the ring is (no flicker along a row)", () => {
    const row = [
      [60, 330, 200, 370],
      [210, 330, 350, 370],
      [360, 330, 500, 370],
    ];
    expect([0, 1, 2].map((i) => pick(row, i))).toEqual(["tr", "tr", "tr"]);
  });

  it("the room round the strip counts: a control just beside the box is covered, one further is not", () => {
    // bottom left box: x < 47 + 10 + 290 + 10 = 357, y > 390 − 21 − 8 − 31 − 10 = 320
    expect(pick([[356, 321, 400, 360]])).toBe("tr");
    expect(pick([[357, 321, 400, 360]])).toBe("");
    expect(pick([[100, 280, 200, 320]])).toBe("");
  });

  it("the width worked out for each line is what Chromium draws or a little more (measured on an iPhone 13 page)", () => {
    const line = (kind: "button" | "switch" | "range" | "text", family: "xbox" | "playstation") => hintsWidth(padHintItems({ active: true, layer: true, family, kind, backHeld: false, tapToType: kind === "text" }));
    for (const family of ["xbox", "playstation"] as const) {
      for (const [kind, drawn] of [["button", 166], ["switch", 263.1], ["range", 180.5], ["text", 203.3]] as const) {
        expect(line(kind, family)).toBeGreaterThanOrEqual(drawn);
        expect(line(kind, family)).toBeLessThan(drawn + 50);
      }
    }
  });
});
