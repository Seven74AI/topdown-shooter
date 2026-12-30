import { describe, expect, it } from "vitest";
import { KeyboardWatch } from "./phoneKeyboard";

describe("Story 17.7 (B3): is the phone's keyboard up?", () => {
  it("open while the visible page is at least the threshold shorter than it was; closed when it is back", () => {
    const k = new KeyboardWatch(100);
    expect(k.size(844, 390)).toBe(false);
    expect(k.open).toBe(false);
    expect(k.size(844, 341)).toBe(false); // the browser's bars (49 px): not a keyboard
    expect(k.size(844, 180)).toBe(true);
    expect(k.open).toBe(true);
    expect(k.size(844, 185)).toBe(false);
    expect(k.size(844, 390)).toBe(true);
    expect(k.open).toBe(false);
  });

  it("a page first seen with the keyboard up learns its full height when the keyboard goes", () => {
    const k = new KeyboardWatch(100);
    k.size(844, 180);
    expect(k.open).toBe(false);
    k.size(844, 390);
    expect(k.open).toBe(false);
    k.size(844, 180);
    expect(k.open).toBe(true);
  });

  it("a turned phone starts again: the shorter landscape page is not a keyboard", () => {
    const k = new KeyboardWatch(100);
    k.size(390, 844);
    expect(k.size(844, 390)).toBe(false);
    expect(k.open).toBe(false);
    k.size(844, 150);
    expect(k.open).toBe(true);
    k.size(390, 844); // turned back with the keyboard up: a new start
    expect(k.open).toBe(false);
  });

  it("sizes that make no sense change nothing", () => {
    const k = new KeyboardWatch(100);
    k.size(844, 390);
    expect(k.size(0, 0)).toBe(false);
    expect(k.size(Number.NaN, 100)).toBe(false);
    expect(k.open).toBe(false);
  });
});
