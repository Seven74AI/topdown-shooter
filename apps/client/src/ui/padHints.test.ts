import { describe, expect, it } from "vitest";
import { padHintItems, PAD_HINT_TEXT } from "./PadHints";
import { BUILD_PROMPTS, buildPrompt } from "../input/padPrompts";

describe("Story 17.2: the prompts follow the controller's family", () => {
  it("the strip shows nothing unless the controller is the input and a screen is up", () => {
    expect(padHintItems({ active: false, family: "xbox", layer: true, kind: "button" })).toEqual([]);
    expect(padHintItems({ active: true, family: "xbox", layer: false, kind: "" })).toEqual([]);
  });

  it("A Select · B Back, or the PlayStation names", () => {
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "button" })).toEqual([["A", PAD_HINT_TEXT.select], ["B", PAD_HINT_TEXT.back]]);
    expect(padHintItems({ active: true, family: "playstation", layer: true, kind: "button" })).toEqual([["✕", PAD_HINT_TEXT.select], ["○", PAD_HINT_TEXT.back]]);
  });

  it("a slider says ◀ ▶ Change, a switch both, a text field 'Type on the keyboard'", () => {
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "range" })[0]).toEqual(["◀ ▶", PAD_HINT_TEXT.change]);
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "switch" }).map((i) => i[0])).toEqual(["◀ ▶", "A", "B"]);
    expect(padHintItems({ active: true, family: "playstation", layer: true, kind: "text" })).toEqual([["", PAD_HINT_TEXT.type], ["○", PAD_HINT_TEXT.back]]);
  });

  it("the build buttons' prompts: Epic 17's map in both families", () => {
    const of = (family: "xbox" | "playstation") => Object.fromEntries(BUILD_PROMPTS.map((p, i) => [p.id, buildPrompt(family, i)]));
    expect(of("xbox")).toEqual({ confirm: "A", cancel: "B", rotate: "X", undo: "Y", ready: "A", build: "◀ ▶", shopchip: "▲", move: "X", repairClose: "B" });
    expect(of("playstation")).toEqual({ confirm: "✕", cancel: "○", rotate: "□", undo: "△", ready: "✕", build: "◀ ▶", shopchip: "▲", move: "□", repairClose: "○" });
  });

  it("re-review L10: while typed text holds B back the strip does not say Back", () => {
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "text", backHeld: true })).toEqual([["", PAD_HINT_TEXT.type]]);
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "button", backHeld: true })).toEqual([["A", PAD_HINT_TEXT.select]]);
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "button", backHeld: false })).toHaveLength(2);
  });

  it("Story 17.7 (B3): on a phone whose keyboard is not up a text field says 'Tap the field to type'", () => {
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "text", tapToType: true })).toEqual([["", PAD_HINT_TEXT.tap], ["B", PAD_HINT_TEXT.back]]);
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "text", tapToType: false })[0]).toEqual(["", PAD_HINT_TEXT.type]);
    expect(padHintItems({ active: true, family: "xbox", layer: true, kind: "button", tapToType: true })[0]).toEqual(["A", PAD_HINT_TEXT.select]); // only a text field says it
  });
});
