import { describe, expect, it } from "vitest";
import type { TvSeatView } from "../net/tvSeats";
import { rowStatus, seatWords, startLine } from "./TvScreen";

const seat = (o: Partial<TvSeatView>): TvSeatView => ({ chair: 0, pad: 0, slot: 0, family: "xbox", state: "in", panel: null, ring: "", line: "", hint: "", money: -1, ...o }) as TvSeatView;

/** Story 17.3: the TV lobby speaks each controller's own words. */
describe("the TV lobby's words", () => {
  it("a seat's buttons by controller family, and the keyboard's keys", () => {
    expect(seatWords("xbox")).toEqual({ a: "A", b: "B", start: "MENU", y: "Y" });
    expect(seatWords("playstation")).toEqual({ a: "✕", b: "○", start: "OPTIONS", y: "△" });
    expect(seatWords("kb")).toEqual({ a: "Enter", b: "Backspace", start: "Space", y: "Z" });
  });
  it("a player's row", () => {
    expect(rowStatus(false, seat({}))).toBe("A: ready");
    expect(rowStatus(false, seat({ family: "playstation" }))).toBe("✕: ready");
    expect(rowStatus(false, seat({ family: "kb" }))).toBe("Enter: ready");
    expect(rowStatus(true, seat({}))).toBe("✓ Ready");
    expect(rowStatus(true, seat({ state: "lost" }))).toBe("Reconnect controller");
    expect(rowStatus(false, undefined)).toBe("Not ready"); // a phone that joined by code
    expect(rowStatus(true, undefined)).toBe("✓ Ready");
  });
  it("the line under the players", () => {
    expect(startLine(false, 0, undefined)).toBe("");
    expect(startLine(false, 2, seat({}))).toBe("Everyone readies, then the host starts");
    expect(startLine(true, 2, seat({}))).toBe("MENU: start the game");
    expect(startLine(true, 2, seat({ family: "playstation" }))).toBe("OPTIONS: start the game");
    expect(startLine(true, 1, seat({ family: "kb" }))).toBe("Space: start the game");
    expect(startLine(true, 1, undefined)).toBe("The host can start"); // the host is a phone
  });
});
