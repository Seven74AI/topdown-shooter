import { describe, expect, it } from "vitest";
import { KB_CHAIR, makeTvChairStore, seatName } from "./tvChairStore";

class Mem {
  readonly map = new Map<string, string>();
  getItem = (k: string): string | null => this.map.get(k) ?? null;
  setItem = (k: string, v: string): void => void this.map.set(k, v);
  removeItem = (k: string): void => void this.map.delete(k);
}
const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };

describe("Story 17.3 (NR-1): what the TV page remembers about its seats", () => {
  it("each chair has its own guest token, the same after a reload", () => {
    const local = new Mem();
    const a = makeTvChairStore(() => local, () => new Mem());
    const tokens = [0, 1, 2, 3, KB_CHAIR].map((c) => a.token(c));
    expect(new Set(tokens).size).toBe(5);
    for (const t of tokens) expect(t).toMatch(/^[0-9a-f]{32}$/);
    expect(a.token(2)).toBe(tokens[2]);
    const b = makeTvChairStore(() => local, () => new Mem()); // the page again
    expect([0, 1, 2, 3, KB_CHAIR].map((c) => b.token(c))).toEqual(tokens);
  });
  it("the server's copy of a token replaces the chair's; anything else is ignored", () => {
    const local = new Mem();
    const s = makeTvChairStore(() => local, () => new Mem());
    const mine = s.token(1);
    s.setToken(1, "not a token");
    s.setToken(9, "ab".repeat(16));
    expect(s.token(1)).toBe(mine);
    s.setToken(1, "ab".repeat(16));
    expect(s.token(1)).toBe("ab".repeat(16));
    expect(makeTvChairStore(() => local, () => new Mem()).token(1)).toBe("ab".repeat(16));
    expect(s.token(0)).not.toBe(s.token(1));
  });
  it("storage that is off or throws: tokens live for this page, and nothing is thrown", () => {
    for (const store of [null, broken]) {
      const s = makeTvChairStore(() => store, () => store);
      const t = s.token(0);
      expect(t).toMatch(/^[0-9a-f]{32}$/);
      expect(s.token(0)).toBe(t);
      s.saveSeats({ roomId: "ABCD", seats: [{ chair: 0, pad: 0 }] });
      expect(s.loadSeats()).toBeNull();
      s.clearSeats();
    }
  });
  it("this tab's seats come back after a reload, and only a well-formed list does", () => {
    const session = new Mem();
    const s = makeTvChairStore(() => new Mem(), () => session);
    expect(s.loadSeats()).toBeNull();
    const [key] = (s.saveSeats({ roomId: "ABCD", seats: [{ chair: 0, pad: 2 }, { chair: KB_CHAIR, pad: -1 }] }), [...session.map.keys()]);
    expect(s.loadSeats()).toEqual({ roomId: "ABCD", seats: [{ chair: 0, pad: 2 }, { chair: KB_CHAIR, pad: -1 }] });
    for (const bad of ["{", '{"roomId":"x","seats":[]}', '{"roomId":"ABCD","seats":[{"chair":7,"pad":0}]}', '{"roomId":"ABCD","seats":[{"chair":1,"pad":0},{"chair":1,"pad":1}]}', '{"roomId":"ABCD","seats":[{"chair":1,"pad":4}]}', '{"roomId":"ABCD","seats":[1,2,3,4,5]}']) {
      session.map.set(key!, bad);
      expect(s.loadSeats()).toBeNull();
    }
    s.saveSeats({ roomId: "ABCD", seats: [] });
    s.clearSeats();
    expect(session.map.size).toBe(0);
  });
  it("the seats' names", () => {
    expect([0, 3, KB_CHAIR].map(seatName)).toEqual(["Player 1", "Player 4", "Keyboard"]);
  });
});
