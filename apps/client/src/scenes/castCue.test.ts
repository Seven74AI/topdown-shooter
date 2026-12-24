import { afterEach, describe, expect, it } from "vitest";
import { ZOMBIE_TYPES, isCastType, loadBalance, type World, type ZombieTypeId } from "@topdown/shared";
import { SCREAMER_PICS, RIOT_PICS } from "../render/city/newZombieFrames";
import { ACT_AT_MS, ACT_KEYS, CARD_HOLD_MS, CARD_IN_MS, CARD_OUT_MS, CARD_WAIT_MS, CAST_CARD_TEXT, CastCue, cardBlocked, cardFrame, cardLines, cardShown, cardTextMax, cardTimeLeft, layoutCard } from "./castCue";
import { layoutHpBar, layoutMoneyLine, reportHpGearBelow, statusLineRect, type HudRect } from "./hudTopLayout";
import { TwistCue, bannerShowing } from "./twistCue";

const SCREAMER = ZOMBIE_TYPES.indexOf("screamer") + 1;
const RIOT = ZOMBIE_TYPES.indexOf("riot") + 1;
const world = (phase: string, number: number, coming: number, twist = 0): World => ({ twists: { current: twist }, cast: { coming }, run: { phase }, waves: { number } }) as unknown as World;
const ALL_MS = CARD_IN_MS + CARD_HOLD_MS + CARD_OUT_MS;
const STEP = 16;

/** Runs the cue frame by frame; returns the ms it was drawn in [from, to). */
function run(c: CastCue, w: World, from: number, to: number, blocked: (now: number) => boolean = () => false): number {
  let ms = 0;
  for (let now = from; now < to; now += STEP) {
    c.update(w, blocked(now), now);
    if (c.visible) ms += STEP;
  }
  return ms;
}

describe("Story 15.1: when the new zombie's card shows", () => {
  it("once per arrival, 0.6 s after the phase starts, for 6 s; not again in the wave; the next zombie gets its own", () => {
    const c = new CastCue();
    run(c, world("wave", 3, 0), 0, 1000);
    const build = world("build", 3, SCREAMER);
    expect(run(c, build, 1000, 1000 + CARD_WAIT_MS - STEP)).toBe(0);
    c.update(build, false, 1000 + CARD_WAIT_MS);
    expect([c.type, c.wave, c.visible]).toEqual(["screamer", 4, true]);
    const ms = run(c, build, 1000 + CARD_WAIT_MS + STEP, 20_000);
    expect(Math.abs(ms - ALL_MS)).toBeLessThan(3 * STEP);
    expect(run(c, world("wave", 4, SCREAMER), 20_000, 40_000)).toBe(0);
    expect(run(c, world("build", 4, 0), 40_000, 50_000)).toBe(0);
    expect(run(c, world("build", 6, RIOT), 50_000, 70_000)).toBeGreaterThan(CARD_HOLD_MS);
    expect(c.wave).toBe(7);
  });

  it("after the 'Wave cleared' and the twist's banners, never with one", () => {
    const c = new CastCue();
    const t = new TwistCue();
    const m = { bannerText: "", bannerAtMs: 0, bannerShowMs: 0 };
    const w = world("build", 3, SCREAMER, 1);
    const order: string[] = [];
    const say = (s: string) => order.at(-1) !== s && order.push(s);
    for (let now = 1000; now < 12_000; now += STEP) {
      if (m.bannerText === "" && now >= 1200) Object.assign(m, { bannerText: "Wave 3 cleared", bannerAtMs: now }); // online: later than the state
      const k = t.update(w, bannerShowing(m, now, 1500), now);
      if (k) Object.assign(m, { bannerText: k, bannerAtMs: now, bannerShowMs: 2500 });
      const banner = bannerShowing(m, now, 1500);
      c.update(w, banner, now);
      expect(c.visible && banner).toBe(false);
      if (banner) say(m.bannerText);
      else if (c.visible) say("card");
    }
    expect(order).toEqual(["Wave 3 cleared", "fog", "card"]);
  });

  it("everyone Ready at once, a late join, a resumed run: it shows in the arrival wave", () => {
    const c = new CastCue();
    run(c, world("build", 3, SCREAMER), 0, 300);
    expect(run(c, world("wave", 4, SCREAMER), 300, 12_000, (now) => now < 2000)).toBeGreaterThan(CARD_HOLD_MS);
    expect(c.wave).toBe(4);
    const late = new CastCue();
    expect(run(late, world("wave", 7, RIOT), 90_000, 100_000)).toBeGreaterThan(CARD_HOLD_MS);
  });

  it("gives way to a banner, the shop or the menu and then goes on: everyone gets all of its 6 s", () => {
    const c = new CastCue();
    const ms = run(c, world("build", 3, SCREAMER), 0, 20_000, (now) => now > 2000 && now < 7000);
    expect(Math.abs(ms - ALL_MS)).toBeLessThan(3 * STEP);
    // Ready in the middle of it: the rest shows in the wave, after "Wave 4"
    const d = new CastCue();
    const a = run(d, world("build", 3, SCREAMER), 0, 3000);
    const b = run(d, world("wave", 4, SCREAMER), 3000, 20_000, (now) => now < 4500);
    expect(a).toBeGreaterThan(2000);
    expect(Math.abs(a + b - ALL_MS)).toBeLessThan(4 * STEP);
  });

  it("an app switch or a hidden tab doesn't use the card up: one long frame counts 0.1 s", () => {
    const c = new CastCue();
    const build = world("build", 3, SCREAMER);
    run(c, build, 0, 1200);
    const age = c.ageMs;
    expect(c.visible).toBe(true);
    c.update(build, false, 9200);
    expect(c.visible).toBe(true);
    expect(c.ageMs - age).toBe(100);
  });

  it("waits under a banner, the menu, the shop and the Build panel", () => {
    const shut = { buildPanelOpen: false };
    expect([cardBlocked(shut, false, false, false), cardBlocked(shut, true, false, false), cardBlocked(shut, false, true, false), cardBlocked(shut, false, false, true), cardBlocked({ buildPanelOpen: true }, false, false, false)]).toEqual([false, true, true, true, true]);
  });

  it("a tap while it slides in turns it round where it is: no jump to full", () => {
    const c = new CastCue();
    const build = world("build", 3, SCREAMER);
    run(c, build, 0, 720);
    const before = cardShown(c.ageMs);
    expect(before).toBeGreaterThan(0.2);
    expect(before).toBeLessThan(0.9);
    c.close();
    expect(cardShown(c.ageMs)).toBeCloseTo(before, 5);
    c.update(build, false, 736);
    expect(cardShown(c.ageMs)).toBeLessThan(before);
  });

  it("a banner while it slides out ends it: a closed card doesn't come back for the rest of its slide", () => {
    const c = new CastCue();
    const build = world("build", 3, SCREAMER);
    run(c, build, 0, 2000);
    c.close();
    c.update(build, false, 2016);
    expect(c.visible).toBe(true);
    c.update(build, true, 2032);
    expect(run(c, build, 2048, 10_000)).toBe(0);
  });

  it("a banner in the very frame of the tap ends it too (Story 15.2 T0)", () => {
    const c = new CastCue();
    const build = world("build", 3, SCREAMER);
    run(c, build, 0, 2000);
    expect(c.visible).toBe(true);
    c.close();
    c.update(build, true, 2016);
    expect(c.type).toBeNull();
    expect(run(c, build, 2032, 10_000)).toBe(0);
  });

  it("a tap closes it (it slides out), and it stays away; it goes with its wave; a new scene starts clean", () => {
    const c = new CastCue();
    const build = world("build", 3, SCREAMER);
    run(c, build, 0, 2000);
    expect(c.visible).toBe(true);
    c.close();
    expect(run(c, build, 2000, 12_000)).toBeLessThanOrEqual(CARD_OUT_MS + 2 * STEP);
    c.close(); // none: nothing happens
    expect(run(c, world("wave", 4, SCREAMER), 12_000, 20_000)).toBe(0);
    c.reset();
    run(c, world("wave", 4, SCREAMER), 0, 2000);
    expect(c.visible).toBe(true);
    c.update(world("build", 4, 0), false, 2016);
    expect(c.visible).toBe(false);
    c.reset();
    run(c, world("wave", 9, SCREAMER), 0, 2000);
    c.update(world("vote", 9, SCREAMER), false, 2016);
    expect(c.visible).toBe(false);
  });
});

describe("Story 15.1: what it shows", () => {
  it("every zombie of the cast has its words and its three act pictures", () => {
    const b = loadBalance();
    const cast = ZOMBIE_TYPES.filter((_, i) => isCastType(b, i));
    expect(cast.length).toBeGreaterThan(0);
    for (const t of cast) expect([t, CAST_CARD_TEXT[t]?.name !== undefined, ACT_KEYS[t]?.length]).toEqual([t, true, 3]);
    for (const [t, pics] of [["screamer", SCREAMER_PICS], ["riot", RIOT_PICS]] as const) for (const k of ACT_KEYS[t] ?? []) expect(pics.map((p) => p.key as string)).toContain(k);
    expect(CAST_CARD_TEXT.screamer).toEqual({ name: "SCREAMER", line: "Its scream makes the horde run. Kill it first." });
    expect(CAST_CARD_TEXT.riot).toEqual({ name: "RIOT ZOMBIE", line: "Its shield stops bullets. Get round it." });
  });

  it("slides in over 0.25 s, holds, slides out; the red line runs out over the 6 s", () => {
    expect([0, CARD_IN_MS, CARD_IN_MS + CARD_HOLD_MS, ALL_MS].map(cardShown)).toEqual([0, 1, 1, 0]);
    expect(cardShown(CARD_IN_MS / 2)).toBeCloseTo(0.75, 5);
    expect([0, CARD_IN_MS, CARD_IN_MS + CARD_HOLD_MS / 2, ALL_MS].map(cardTimeLeft)).toEqual([1, 1, 0.5, 0]);
  });

  it("walks, does its act once from 1.8 s, walks on (`card.js`)", () => {
    const seen = (type: ZombieTypeId) => {
      const out: [number, number][] = [];
      for (let t = 0; t < ALL_MS; t += 10) {
        const f = cardFrame(type, t);
        if (f >= 10 && out.at(-1)?.[1] !== f) out.push([t, f]);
        if (f < 10 && (out.at(-1)?.[1] ?? 0) >= 10) out.push([t, -1]);
      }
      return out;
    };
    expect(seen("screamer")).toEqual([[ACT_AT_MS, 10], [2150, 11], [2700, 12], [3650, -1]]);
    expect(seen("riot")).toEqual([[1800, 10], [2200, 11], [2550, 12], [3350, -1]]);
    expect(new Set(Array.from({ length: 120 }, (_, i) => cardFrame("screamer", i * 14)))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  });

  it("breaks the line after its first sentence when both halves fit, else by words", () => {
    const L = "Its shield stops bullets. Get round it.";
    expect(cardLines(L, () => true)).toEqual(["Its shield stops bullets.", "Get round it."]); // as the picked page does
    expect(cardLines("Run.", () => true)).toEqual(["Run.", ""]);
    expect(cardLines(L, (s) => s.length <= 26)).toEqual(["Its shield stops bullets.", "Get round it."]);
    expect(cardLines("Two on one line. Kill both together.", (s) => s.length <= 18)).toEqual(["Two on one line.", "Kill both together."]);
    expect(cardLines("Aaaa bbbb cccc. Dd.", (s) => s.length <= 10)).toEqual(["Aaaa bbbb", "cccc. Dd."]);
  });
});

describe("Story 15.1: where it stands", () => {
  afterEach(() => reportHpGearBelow(false));
  const none = { left: 0, top: 0, right: 0, bottom: 0 };
  const rect = (): HudRect => ({ x: 0, y: 0, w: 0, h: 0 });
  const apart = (a: HudRect, b: HudRect) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h;

  it("the page's place: 46 px down on a wide screen, 55 on a narrow one, centred", () => {
    for (const k of [1, 2, 3]) {
      const a = layoutCard(844 * k, none, k, 170 * k, 0, rect());
      expect([a.x / k, a.y / k, a.w / k, a.h / k]).toEqual([(844 - 288) / 2, 46, 288, 88]);
      expect(layoutCard(568 * k, none, k, 170 * k, 0, rect()).y / k).toBeCloseTo(55, 5);
    }
  });

  it("clear of the HP plate (its gear row too), the money plate and the status line, inside the safe area", () => {
    for (const [w, h] of [[568, 320], [667, 375], [844, 390], [932, 430], [1280, 720]] as const) {
      for (const insets of [none, { left: 47, top: 0, right: 47, bottom: 21 }, { left: 59, top: 20, right: 0, bottom: 21 }]) {
        for (const gear of [false, true]) {
          for (const status of [0, 26]) {
            reportHpGearBelow(gear);
            const k = 2;
            const c = layoutCard(w * k, insets, k, cardTextMax(w) * k, status, rect());
            const at = `${w} ${JSON.stringify(insets)} ${gear} ${status}`;
            expect(apart(c, layoutHpBar(insets, k, rect())), `HP ${at}`).toBe(true);
            expect(apart(c, layoutMoneyLine(insets, k, rect())), `money ${at}`).toBe(true);
            if (status > 0) expect(apart(c, statusLineRect(w * k, insets, k, status, rect())), `status ${at}`).toBe(true);
            expect(c.x).toBeGreaterThanOrEqual(insets.left * k);
            expect(c.x + c.w).toBeLessThanOrEqual((w - insets.right) * k);
            expect(c.y + c.h, at).toBeLessThan((h * k * 2) / 3); // the action bar and the thumbs are lower
          }
        }
      }
    }
    // 568 wide with the gear row under the HP bar: pushed under that plate
    reportHpGearBelow(true);
    expect(layoutCard(568, none, 1, 170, 0, rect()).y).toBeCloseTo(79.2, 5);
  });
});
