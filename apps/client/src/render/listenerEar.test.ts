import { describe, expect, it } from "vitest";
import { earOnMySurvivor } from "./listenerEar";

describe("Story 9.10 review M2: the listener", () => {
  it("my survivor while alive or downed; the camera while out (spectating), aboard, or in the extraction shot", () => {
    expect(earOnMySurvivor("alive", false, false)).toBe(true);
    expect(earOnMySurvivor("downed", false, false)).toBe(true);
    expect(earOnMySurvivor("out", false, false)).toBe(false);
    expect(earOnMySurvivor("alive", true, false)).toBe(false);
    expect(earOnMySurvivor("alive", false, true)).toBe(false);
  });
});
