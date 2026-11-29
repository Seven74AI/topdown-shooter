import { describe, expect, it } from "vitest";
import { lobbyMainAction } from "./LobbyScreen";

describe("Story 9.7g (designer G1): the lobby's one amber action", () => {
  it("READY while not ready, for the host and a guest alike (even if Start could start)", () => {
    expect(lobbyMainAction(false, true, false)).toBe("ready");
    expect(lobbyMainAction(false, true, true)).toBe("ready");
    expect(lobbyMainAction(false, false, false)).toBe("ready");
  });
  it("once ready: the host's Start when it can start, else nothing amber", () => {
    expect(lobbyMainAction(true, true, true)).toBe("start");
    expect(lobbyMainAction(true, true, false)).toBeNull();
    expect(lobbyMainAction(true, false, false)).toBeNull();
    expect(lobbyMainAction(true, false, true)).toBeNull();
  });
});
