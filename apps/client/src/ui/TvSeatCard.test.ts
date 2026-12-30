import { describe, expect, it } from "vitest";
import type { CardView, ClaimView } from "../net/tvSeatCard";
import { cardHint, claimLine, listWindow, QR_MODULE_PX, qrModulePx, spacedCode, timeLeft, tvLinkAddress } from "./TvSeatCard";

const card = (over: Partial<CardView>): CardView => ({ mode: "scan", items: [], focus: 0, title: "", link: "", code: "", expiresAtMs: 0, ranOut: false, back: false, note: "", ...over });
const claim = (over: Partial<ClaimView>): ClaimView => ({ state: "show", link: "", code: "", expiresAtMs: 0, name: "", total: 0, ...over });

describe("Story 17.5b: the TV seat card's words and sizes", () => {
  it("a QR module is a whole number of screen pixels: 6 at 1080p, 4 at 720p on a card; 4 and 3 on a claim; never under 3", () => {
    expect(QR_MODULE_PX).toEqual({ card: 6, claim: 4 });
    expect(qrModulePx("card", 1)).toBe(6);
    expect(qrModulePx("card", 720 / 1080)).toBe(4);
    expect(qrModulePx("card", 2)).toBe(12); // a 4K TV
    expect(qrModulePx("claim", 1)).toBe(4);
    expect(qrModulePx("claim", 720 / 1080)).toBe(3);
    expect(qrModulePx("card", 0.3)).toBe(3);
    for (const unit of [0.4, 0.667, 0.75, 1, 1.333, 2]) expect(Number.isInteger(qrModulePx("card", unit))).toBe(true);
  });

  it("the code is shown in two halves, the time as m:ss, the address without its scheme", () => {
    expect(spacedCode("123456")).toBe("123 456");
    expect(spacedCode("")).toBe("");
    expect(timeLeft(120_000, 0)).toBe("2:00");
    expect(timeLeft(120_000, 18_400)).toBe("1:42");
    expect(timeLeft(120_000, 119_999)).toBe("0:01");
    expect(timeLeft(120_000, 500_000)).toBe("0:00");
    expect(tvLinkAddress("https://hordes.sevend.io/tv-link/")).toBe("hordes.sevend.io/tv-link");
    expect(tvLinkAddress("capacitor://localhost/tv-link/")).toBe("localhost/tv-link");
  });

  it("the buttons under a card are in the controller's own words, and say what B does there", () => {
    expect(cardHint(card({}), "xbox")).toBe("B: play as guest");
    expect(cardHint(card({}), "playstation")).toBe("○: play as guest");
    expect(cardHint(card({}), "kb")).toBe("Backspace: play as guest");
    expect(cardHint(card({ back: true }), "xbox")).toBe("B: back");
    expect(cardHint(card({ ranOut: true }), "playstation")).toBe("✕: new code · ○: play as guest");
    expect(cardHint(card({ mode: "list" }), "xbox")).toBe("A: pick · X: forget · B: close");
    expect(cardHint(card({ mode: "confirm" }), "playstation")).toBe("✕: pick · ○: keep");
    expect(cardHint(card({ mode: "busy" }), "xbox")).toBe("");
  });

  it("a long list shows five lines around the focus", () => {
    expect(listWindow(3, 2)).toEqual({ from: 0, to: 3 });
    expect(listWindow(10, 0)).toEqual({ from: 0, to: 5 });
    expect(listWindow(10, 4)).toEqual({ from: 2, to: 7 });
    expect(listWindow(10, 9)).toEqual({ from: 5, to: 10 }); // "Guest", the last line, where the list opens
  });

  it("a claim says who it was saved to", () => {
    expect(claimLine(claim({ state: "saved", name: "nora" }))).toBe("Saved to nora");
    expect(claimLine(claim({ state: "out" }))).toBe("Code ran out");
  });
});
