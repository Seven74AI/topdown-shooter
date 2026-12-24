import { describe, expect, it } from "vitest";
import { lobbyStore } from "../net/lobbyStore";
import { FakeRoom } from "../net/fakeRoom";
import { C2S, loadBalance } from "@topdown/shared";
import { DISTRICT_LOCKED_TEXT, DISTRICT_OPEN_TEXT, DISTRICT_SELECTED_TEXT, DISTRICT_SOON_TEXT, districtCards, districtResetText, levelButtons, levelResetText } from "./districtModel";
import { DISTRICT_SHEET_SLOTS, lobbyButtons, lobbyLayout } from "./lobbyLayout";

/** Story 7.7 (R2, R4, R5, R3; DP2): the lobby's district cards and sheet. */
describe("Story 7.7: district cards", () => {
  it("nobody has District 2: Downtown selected, District 2 locked with how to get it", () => {
    expect(districtCards("downtown", 0b101, true).map((c) => [c.id, c.state, c.line, c.pickable])).toEqual([
      ["downtown", "selected", DISTRICT_SELECTED_TEXT, false],
      ["district_2", "locked", DISTRICT_LOCKED_TEXT, false],
      ["random", "open", DISTRICT_OPEN_TEXT, true], // Story 11.7: never locked
    ]);
  });

  it("someone here has it: 'Unlocked · coming soon' in v1 (R5), never pickable — for the host or anyone", () => {
    for (const host of [true, false]) {
      const [, d2] = districtCards("downtown", 0b11, host);
      expect(d2).toMatchObject({ state: "soon", line: DISTRICT_SOON_TEXT, pickable: false });
    }
  });

  it("Story 14.2: the difficulty buttons say what a level changes or how to open it; only the host picks an open one", () => {
    const L = loadBalance().waves.difficulty;
    expect(levelButtons(0, 0b011, true, L).map((b) => [b.name, b.state, b.line, b.pickable])).toEqual([
      ["Normal", "selected", "Standard", false],
      ["Hard", "open", "+25% zombies · Supplies ×1.5", true],
      ["Nightmare", "locked", "Extract on Hard to unlock", false],
    ]);
    expect(levelButtons(0, 0b111, false, L).some((b) => b.pickable)).toBe(false);
    expect(levelResetText(2, 1)).toBe("Back to Hard: nobody here has Nightmare");
    const room = new FakeRoom();
    (lobbyStore as unknown as { room: unknown }).room = room;
    lobbyStore.pickDifficulty(1);
    expect(room.sent).toContainEqual({ type: C2S.LOBBY_DIFFICULTY, message: { level: 1 } });
    (lobbyStore as unknown as { room: unknown }).room = null;
  });

  it("R3's notice text", () => {
    expect(districtResetText("District 2")).toBe("Back to Downtown: nobody here has District 2");
  });

  it("the host's tap sends lobby.district { id }", () => {
    const room = new FakeRoom();
    (lobbyStore as unknown as { room: unknown }).room = room;
    lobbyStore.pickDistrict("downtown");
    expect(room.sent).toContainEqual({ type: C2S.LOBBY_DISTRICT, message: { id: "downtown" } });
    (lobbyStore as unknown as { room: unknown }).room = null;
  });

  it("R9: the sheet's cards sit inside the safe area, don't overlap, are ≥ 44 px; the district line is a ≥ 44 px tap target", () => {
    for (const [w, h] of [
      [568, 320],
      [640, 360],
      [800, 360],
      [844, 390],
    ] as const) {
      const inset = { left: 44, right: 44, top: 0, bottom: 21 };
      const L = lobbyLayout(w, h, inset);
      expect(L.sheet.cards).toHaveLength(DISTRICT_SHEET_SLOTS);
      for (const c of L.sheet.cards) {
        expect(c.x).toBeGreaterThanOrEqual(inset.left);
        expect(c.x + c.w).toBeLessThanOrEqual(w - inset.right);
        expect(c.y + c.h).toBeLessThanOrEqual(h - inset.bottom);
        expect(Math.min(c.w, c.h)).toBeGreaterThanOrEqual(44);
        expect(c.x).toBeGreaterThanOrEqual(L.sheet.panel.x);
        expect(c.x + c.w).toBeLessThanOrEqual(L.sheet.panel.x + L.sheet.panel.w);
      }
      for (let i = 1; i < L.sheet.cards.length; i++) expect(L.sheet.cards[i]!.x).toBeGreaterThanOrEqual(L.sheet.cards[i - 1]!.x + L.sheet.cards[i - 1]!.w);
      L.sheet.levels.forEach((b, i) => {
        const c = L.sheet.cards[i]!;
        expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44); // Story 14.2
        expect(b.y).toBeGreaterThanOrEqual(c.y + c.h);
        expect(b.y + b.h).toBeLessThanOrEqual(L.sheet.panel.y + L.sheet.panel.h);
      });
      expect(L.sheet.levels).toHaveLength(3);
      expect(lobbyButtons(L)).toContain(L.district);
      expect(L.district.h).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("Story 7.7 AC 7 (D2): the hub's Districts line", () => {
  it("unlocked · coming soon, or how to unlock it; nothing before progress is known", async () => {
    const { districtsLine } = await import("./hubModel");
    expect(districtsLine(null)).toBe("");
    expect(districtsLine({ supplies: 0, lifetimeSupplies: 0, unlocks: [] })).toBe("District 2: extract from Downtown to unlock");
    expect(districtsLine({ supplies: 0, lifetimeSupplies: 0, unlocks: [], districts: ["district_2"] })).toBe("District 2: unlocked · coming soon");
  });
});
