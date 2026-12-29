import { describe, expect, it } from "vitest";
import { padLink, type PadLink } from "./padLink";

/** Story 17.1 (AC 3, B7): a controller that disconnects mid-run opens the menu; it resumes when it is back. */
const fresh = (): PadLink => ({ lost: false, openedMenu: false });

describe("padLink", () => {
  it("lost mid-run with the menu closed → open, once; back → close", () => {
    const s = fresh();
    expect(padLink(s, true, false, true, "closed")).toBe("none");
    expect(padLink(s, true, true, true, "closed")).toBe("open");
    expect(padLink(s, true, true, true, "open")).toBe("none"); // still gone: nothing more
    expect(padLink(s, true, true, true, "open")).toBe("none");
    expect(padLink(s, true, false, true, "open")).toBe("close");
    expect(padLink(s, true, false, true, "closed")).toBe("none");
    expect(s).toEqual(fresh());
  });
  it("the menu was already open when it went away: not ours to close when it is back", () => {
    const s = fresh();
    expect(padLink(s, true, true, true, "open")).toBe("none");
    expect(padLink(s, true, false, true, "open")).toBe("none");
  });
  it("the player went on into Settings or Leave game: left alone", () => {
    for (const page of ["settings", "confirmLeave", "players", "report"]) {
      const s = fresh();
      padLink(s, true, true, true, "closed");
      expect(padLink(s, true, false, true, page)).toBe("none");
    }
  });
  it("the player closed the menu while it was gone (mouse on Resume, then the pad's index still lost): no close later", () => {
    const s = fresh();
    padLink(s, true, true, true, "closed");
    padLink(s, true, true, true, "open");
    expect(padLink(s, true, true, true, "closed")).toBe("none"); // closed by hand, still lost: stays closed
    expect(padLink(s, true, false, true, "closed")).toBe("none");
    expect(padLink(s, true, false, true, "open")).toBe("none"); // a menu opened later is not ours
  });
  it("the player took the mouse or the keyboard meanwhile (the controller is no longer my input): the menu stays", () => {
    const s = fresh();
    padLink(s, true, true, true, "closed");
    expect(padLink(s, false, false, true, "open")).toBe("none");
    expect(s.lost).toBe(false);
  });
  it("not in a run (lobby, Results, game over): nothing opens, and it is still remembered as lost", () => {
    const s = fresh();
    expect(padLink(s, true, true, false, "closed")).toBe("none");
    expect(padLink(s, true, false, false, "closed")).toBe("none");
  });
  it("lost again after coming back opens again", () => {
    const s = fresh();
    padLink(s, true, true, true, "closed");
    padLink(s, true, false, true, "open");
    expect(padLink(s, true, true, true, "closed")).toBe("open");
  });
});
