import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { DECAY_STAGE_LINES, EVENT_KICKER, bannerParts, lootParts, newBannerParts, stageKicker } from "./bannerPlate";
import { LOOT_FOUND_MINE } from "../render/lootBagCue";
import { BRUTE_BANNER } from "../render/bruteCue";

/** Story 9.7c (M1 Plate banner): the centre message's lines. */
describe("bannerPlate (Story 9.7c, M1)", () => {
  const out = newBannerParts();

  it("a decay stage: kicker STAGE n OF 5, the stage name, its line; stacked on Wave N cleared, that leads the kicker", () => {
    expect(bannerParts("Panic", stageKicker(2, 5), DECAY_STAGE_LINES[1] as string, out)).toEqual({ kicker: "STAGE 2 OF 5", title: "PANIC", sub: "Cars pull into the road · police lines", event: false });
    expect(bannerParts("Wave 2 cleared\nPanic", `Wave 2 cleared · ${stageKicker(2, 5)}`, DECAY_STAGE_LINES[1] as string, out)).toMatchObject({ kicker: "WAVE 2 CLEARED · STAGE 2 OF 5", title: "PANIC" });
  });

  it("an event: kicker EVENT, the title before the first ' · ', the rest as its line (capitalised); event = the amber foot line", () => {
    const b = loadBalance().events.banners;
    expect(bannerParts(b.car_alarm as string, EVENT_KICKER, "", out)).toEqual({ kicker: "EVENT", title: "CAR ALARM", sub: "Shoot it to set it off", event: true });
    expect(bannerParts(b.stampede as string, EVENT_KICKER, "", out)).toEqual({ kicker: "EVENT", title: "STAMPEDE!", sub: "", event: true });
    expect(bannerParts(b.survivor_saved as string, EVENT_KICKER, "", out)).toMatchObject({ title: "SURVIVOR SAVED", sub: "+100" });
  });

  it("no kicker: one line is the title as it stands (review L1: only events split at ' · ', a name may hold one)", () => {
    expect(bannerParts("Wave 3", "", "", out)).toEqual({ kicker: "", title: "WAVE 3", sub: "", event: false });
    expect(bannerParts("Ana · Bo is down!", "", "", out)).toEqual({ kicker: "", title: "ANA · BO IS DOWN!", sub: "", event: false });
  });

  it("review L2: a stacked Brute or teammate-down banner stays the title, the first banner its kicker; other two-line banners are title + line (capitalised, N1)", () => {
    expect(bannerParts(`Wave 3\n${BRUTE_BANNER}`, "", "", out)).toEqual({ kicker: "WAVE 3", title: "BRUTE!", sub: "", event: false });
    expect(bannerParts("Wave 2 cleared\nBo is down!", "", "", out)).toEqual({ kicker: "WAVE 2 CLEARED", title: "BO IS DOWN!", sub: "", event: false });
    expect(bannerParts("Enraged!\nfaster, shorter gaps", "", "", out)).toMatchObject({ kicker: "", title: "ENRAGED!", sub: "Faster, shorter gaps" });
    // the decay stage's stacking keeps its kicker form
    expect(bannerParts("Wave 2 cleared\nPanic", `Wave 2 cleared · ${stageKicker(2, 5)}`, DECAY_STAGE_LINES[1] as string, out)).toMatchObject({ kicker: "WAVE 2 CLEARED · STAGE 2 OF 5", title: "PANIC" });
  });

  it("a line per decay stage, one per stage name", () => {
    expect(DECAY_STAGE_LINES.length).toBe(loadBalance().decay.stageNames.length);
    for (const l of DECAY_STAGE_LINES) expect(l.length).toBeGreaterThan(0);
  });

  it("the loot line: BAG FOUND · YOU (mine) / · {name}", () => {
    expect(lootParts(LOOT_FOUND_MINE, LOOT_FOUND_MINE)).toEqual(["BAG FOUND", " · YOU"]);
    expect(lootParts("Ana found a bag!", LOOT_FOUND_MINE)).toEqual(["BAG FOUND", " · Ana"]);
  });
});
