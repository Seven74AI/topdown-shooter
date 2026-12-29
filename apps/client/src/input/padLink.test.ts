import { describe, expect, it } from "vitest";
import { padLink, padLostNote, padNotice, type PadLink } from "./padLink";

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
  it("review M3: lost while no run is on screen (the shop is open) is not swallowed: the menu opens when the shop closes", () => {
    const s = fresh();
    expect(padLink(s, true, true, false, "closed")).toBe("none"); // shop open
    expect(padLink(s, true, true, false, "closed")).toBe("none");
    expect(s.lost).toBe(false);
    expect(padLink(s, true, true, true, "closed")).toBe("open"); // the shop closed, still gone
    expect(padLink(s, true, true, true, "open")).toBe("none");
    expect(padLink(s, true, false, true, "open")).toBe("close");
  });
  it("review M3: lost and back while no run is on screen: nothing ever opens", () => {
    const s = fresh();
    expect(padLink(s, true, true, false, "closed")).toBe("none");
    expect(padLink(s, true, false, false, "closed")).toBe("none");
    expect(padLink(s, true, false, true, "closed")).toBe("none");
    expect(s).toEqual(fresh());
  });
  it("re-review L-e: the note shows while my controller is gone, also when the menu was already open; not once it is back or was never mine", () => {
    const s = fresh();
    expect(padLink(s, true, true, true, "open")).toBe("none"); // died under the open menu
    expect(padLostNote(s)).toBe(true);
    expect(padLink(s, true, false, true, "open")).toBe("none"); // back: the menu stays (not ours to close), the note goes
    expect(padLostNote(s)).toBe(false);
    padLink(s, true, true, true, "closed"); // the disconnect opened it
    expect(padLostNote(s)).toBe(true);
    const shop = fresh();
    padLink(shop, true, true, false, "closed"); // no run on screen yet
    expect(padLostNote(shop)).toBe(false);
  });
  it("review L1: the notice store tells its listeners only on a change", () => {
    const seen: boolean[] = [];
    const off = padNotice.subscribe((on) => seen.push(on));
    padNotice.set(true);
    padNotice.set(true);
    expect(padNotice.get()).toBe(true);
    padNotice.set(false);
    off();
    padNotice.set(true);
    padNotice.set(false);
    expect(seen).toEqual([true, false]);
  });
});
