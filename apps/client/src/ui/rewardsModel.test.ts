import { describe, expect, it } from "vitest";
import { PROGRESSION, type RunRewards } from "@topdown/shared";
import { RESULTS_ORDER, REWARD_GROUPS, REWARDS_TEXT, RW_BTN_H, RW_BTN_W, RW_CUE_H, RW_MAX_W, RW_REPORT_W, RW_TEXT_PX, layoutResults, rewardsView, scrollCue, type Box } from "./rewardsModel";

/** Story 7.2 (AC 5, brief 26, R9): the Run rewards panel's content and the Results layout. */
const msg = (over: Partial<RunRewards> = {}): RunRewards => ({
  runId: "0f1e2d3c-4b5a-4968-8776-655443322110",
  seed: 2207,
  status: "saved",
  lines: { waves: 90, boss: 50, extract: 100, endless: 0, endlessBoss: 0 },
  waveCount: 9,
  endlessWaveCount: 0,
  rookie: false,
  total: 240,
  newTotal: 1240,
  ...over,
});

describe("Story 7.2: rewardsView", () => {
  it("saved: +N headline, the breakdown rows in order (zero lines hidden, waves always), the account total", () => {
    const v = rewardsView(msg(), true, 2207);
    expect(v.state).toBe("saved");
    expect(v.headline).toBe("+240");
    expect(v.lines.map((l) => [l.label, l.amount])).toEqual([
      ["Waves 9 × 10", 90],
      ["Behemoth", 50],
      ["Extract", 100],
    ]);
    expect(v.lines.find((l) => l.key === "extract")?.frac).toBe(1);
    expect(v.total).toBe("1,240");
    expect(v.rookie).toBe(false);
    expect(v.status).toBe("");
  });

  it("Story 14.2: the level's bonus is its own line, apart from the Rookie bonus; new levels never say 'coming soon'", () => {
    const v = rewardsView(msg({ difficulty: 1, levelBonus: 120, rookie: true, total: 720, newDistricts: [{ id: "level:hard", name: "Hard" }, { id: "level:nightmare", name: "Nightmare" }] }), true, 2207);
    expect(v.lines.at(-1)).toMatchObject({ key: "level", label: "Hard bonus", amount: 120 });
    expect(v.rookieAmount).toBe("+360");
    expect(v.unlocks.map((u) => [u.text, u.sub])).toEqual([["Unlocked: Hard", ""], ["Unlocked: Nightmare", ""]]);
  });

  it("review L3 (B9): a saved run with 0 waves still lists the Waves line (Waves 0 × 10, +0)", () => {
    const v = rewardsView(msg({ lines: { waves: 0, boss: 0, extract: 0, endless: 0, endlessBoss: 0 }, waveCount: 0, total: 0 }), true, 2207);
    expect(v.lines.map((l) => [l.label, l.amount])).toEqual([["Waves 0 × 10", 0]]);
    expect(v.headline).toBe("+0");
  });

  it("review L4 (B5): a seat that banked on a Leave and came back reads 'Banked when you left (wave N)'; otherwise no note", () => {
    expect(rewardsView(msg({ ending: "quit", leftWave: 4 }), true, 2207).note).toBe("Banked when you left (wave 4)");
    expect(rewardsView(msg({ ending: "quit", leftWave: 1 }), true, 2207).note).toBe("Banked when you left (wave 1)"); // N-R1
    expect(rewardsView(msg({ ending: "quit", leftWave: 0 }), true, 2207).note).toBe("Banked when you left (before wave 1)"); // N-R2
    expect(rewardsView(msg({ ending: "extracted", leftWave: 0 }), true, 2207).note).toBe("");
    expect(rewardsView(msg(), true, 2207).note).toBe(""); // an older server without the fields
  });

  it("S5: the rookie badge shows when the server says so; the lines stay unscaled", () => {
    const v = rewardsView(msg({ rookie: true, total: 480 }), true, 2207);
    expect(v.rookie).toBe(true);
    expect(v.headline).toBe("+480");
    expect(v.lines[0]?.amount).toBe(90);
  });

  it("endless lines appear on an extract with endless waves", () => {
    const v = rewardsView(msg({ lines: { waves: 100, boss: 50, extract: 100, endless: 60, endlessBoss: 50 }, waveCount: 10, endlessWaveCount: 3 }), true, 2207);
    expect(v.lines.map((l) => l.label)).toEqual(["Waves 10 × 10", "Behemoth", "Extract", "Endless 3×20", "Endless boss"]);
  });

  it("states: Saving… (nothing yet, or another run's seed), Couldn't save, Not saved, Practice", () => {
    expect(rewardsView(null, true, 2207)).toMatchObject({ state: "saving", status: REWARDS_TEXT.saving });
    expect(rewardsView(msg({ seed: 99 }), true, 2207)).toMatchObject({ state: "saving" });
    expect(rewardsView(msg({ status: "failed" }), true, 2207)).toMatchObject({ state: "failed", status: "Couldn't save this run", lines: [] });
    expect(rewardsView(msg({ status: "not_saved" }), true, 2207)).toMatchObject({ state: "not_saved", status: "Not saved (playing offline from your progress)" });
    expect(rewardsView(msg(), false, 2207)).toMatchObject({ state: "practice", status: "Practice runs don't earn rewards" });
  });

  it("S7 / D1: practice solo never shows Supplies, even if a message is in the store", () => {
    expect(rewardsView(msg(), false, 2207).headline).toBe("");
  });

  it("brief 26: the row groups are in the fixed order supplies, items, unlocks, nudge", () => {
    expect(REWARD_GROUPS).toEqual(["supplies", "items", "unlocks", "nudge"]);
    expect(rewardsView(null, true, 1).groups).toEqual(REWARD_GROUPS);
  });
});

describe("Story 9.7f (RS1 team first, Story 9.7 AC 3): the Results layout at 568×320 … 1920×1080, with and without the 44/21 insets", () => {
  const SIZES = [
    [568, 320],
    [640, 360],
    [800, 360],
    [844, 390],
    [1920, 1080],
  ] as const;
  const INSETS = [
    { left: 44, right: 44, bottom: 21 },
    { left: 0, right: 0, bottom: 0 },
  ];
  const contains = (o: Box, i: Box) => i.x >= o.x - 1e-6 && i.y >= o.y - 1e-6 && i.x + i.w <= o.x + o.w + 1e-6 && i.y + i.h <= o.y + o.h + 1e-6;
  const overlaps = (a: Box, b: Box) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;

  for (const inset of INSETS) {
    for (const [w, h] of SIZES) {
      it(`${w}×${h}, insets ${inset.left}/${inset.bottom}: one plate inside the safe area; head, scroll and the foot inside it without overlap; buttons ≥ 44 px`, () => {
        const l = layoutResults(w, h, inset);
        const safe = { x: Math.max(8, inset.left), y: 8, w: w - Math.max(8, inset.left) - Math.max(8, inset.right), h: h - 8 - Math.max(8, inset.bottom) };
        expect(contains(safe, l.plate)).toBe(true);
        for (const b of [l.head, l.scroll, l.report, l.button]) expect(contains(l.plate, b)).toBe(true);
        const all = [l.head, l.scroll, l.report, l.button];
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i]!, all[j]!)).toBe(false);
        expect(l.head.y).toBeLessThan(l.scroll.y); // head → scroll → foot, top to bottom
        expect(l.scroll.y + l.scroll.h).toBeLessThanOrEqual(l.report.y);
        expect(l.report.x).toBeLessThan(l.button.x); // Report a problem left, the primary right
        for (const b of [l.report, l.button]) expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44);
        expect(l.button.w).toBe(RW_BTN_W);
        expect(l.report.w).toBe(RW_REPORT_W);
        expect(l.scroll.h).toBeGreaterThanOrEqual(RW_CUE_H + 120); // room for content above the cue strip
      });
    }
  }

  it("a fine width sweep (1 px, 568 → 1400) keeps every rule; the plate stays centred and capped at 720", () => {
    const INSET = { left: 44, right: 44, bottom: 21 };
    for (let w = 568; w <= 1400; w++) {
      const l = layoutResults(w, 320, INSET);
      expect(overlaps(l.report, l.button)).toBe(false);
      expect(l.plate.w).toBeLessThanOrEqual(RW_MAX_W + 1e-6);
      expect(Math.abs(l.plate.x - (w - (l.plate.x + l.plate.w)))).toBeLessThan(1e-6); // centred
    }
  });

  it("F2: text ≥ 14 px everywhere; the buttons are RW_BTN_H (44); the fixed order puts the team right after the header", () => {
    expect(Math.min(...Object.values(RW_TEXT_PX))).toBeGreaterThanOrEqual(14);
    expect(RW_BTN_H).toBe(44);
    expect(RESULTS_ORDER).toEqual(["outcome", "team", "rewards", "items", "seed", "report"]);
  });
});

describe("Story 9.7f: the Rookie bonus line (F4), the item line split (7.13 L2), the scroll cue (F3)", () => {
  it("F4: the Rookie bonus line's amount = the run total minus the other lines (they add up to the headline); none without the bonus", () => {
    const v = rewardsView(msg({ rookie: true, total: 480 }), true, 2207);
    expect(v.rookieAmount).toBe("+240");
    expect(rewardsView(msg(), true, 2207).rookieAmount).toBe("");
    expect(rewardsView(msg({ rookie: true, total: 100 }), true, 2207).rookieAmount).toBe("+0"); // never negative
    expect(rewardsView(null, true, 2207).rookieAmount).toBe("");
  });

  it("review L1: the Rookie chip reads the balance's multiplier (no inline × 2)", () => {
    expect(rewardsView(msg({ rookie: true, total: 480 }), true, 2207).rookieX).toBe("× 2");
    const cfg = { ...PROGRESSION.supplies, rookieLift: { ...PROGRESSION.supplies.rookieLift, multiplier: 3 } };
    expect(rewardsView(msg({ rookie: true, total: 720 }), true, 2207, cfg).rookieX).toBe("× 3");
    expect(rewardsView(msg(), true, 2207).rookieX).toBe("");
  });

  it("7.13 L2 / review L2: kicker and name come from each row's parts (a ':' in a player name never splits it); text stays the whole line", () => {
    const base = msg();
    const v = rewardsView({ ...base, newItems: [{ key: "head:riot", name: "Riot helmet", reason: "first extraction" }], loot: { wave: 9, key: "pack:cat", name: "Cat in the backpack" }, teamLoot: { playerId: "p1", wave: 7, key: "pack:teddy", name: "Teddy bear" } }, true, 2207, undefined, () => "Bo: K");
    expect(v.items.map((i) => [i.kicker, i.name, i.text])).toEqual([
      ["New item", "Riot helmet", "New item: Riot helmet"],
      ["Found in wave 9", "Cat in the backpack", "Found in wave 9: Cat in the backpack"],
      ["Bo: K found", "Teddy bear", "Bo: K found: Teddy bear"],
    ]);
    // review N4: my own Collector row's name starts with a capital
    const mine = rewardsView({ ...base, loot: { wave: 4, key: null, name: "" } }, true, 2207).items[0];
    expect([mine?.kicker, mine?.name, mine?.text]).toEqual(["Collector", "You have every surprise item", "Collector: you have every surprise item"]);
    // review L3: a teammate's Collector row has a kicker too (it carries their slot colour)
    const bag = rewardsView({ ...base, teamLoot: { playerId: "p1", wave: 7, key: null, name: "" } }, true, 2207, undefined, () => "Ana").items[0];
    expect([bag?.kicker, bag?.name, bag?.text, bag?.slot]).toEqual(["Ana found", "The bag", "Ana found the bag", 1]);
    const lost = rewardsView({ ...base, status: "failed", loot: { wave: 6, key: "head:cone", name: "Traffic cone" } }, true, 2207).items[0];
    expect([lost?.kicker, lost?.name]).toEqual(["", "Couldn't save the bag's item"]);
  });

  it("F3: 'none' when it fits, 'more' while more is below, 'end' at the bottom", () => {
    expect(scrollCue(0, 200, 200)).toBe("none");
    expect(scrollCue(0, 200, 201)).toBe("none"); // a sub-pixel overflow is no scroll
    expect(scrollCue(0, 200, 400)).toBe("more");
    expect(scrollCue(190, 200, 400)).toBe("more");
    expect(scrollCue(200, 200, 400)).toBe("end");
    expect(scrollCue(198.5, 200, 400)).toBe("end");
  });
});

describe("Story 7.2 (AC 7): the vote line", () => {
  it("reads 'Extract now: +100 · Stay: +20 a wave, lost if you wipe' from progression.json", async () => {
    const { voteStakesLine } = await import("./EvacVote");
    expect(voteStakesLine()).toBe("Extract now: +100 · Stay: +20 a wave, lost if you wipe");
    expect(voteStakesLine({ extract: 7, perEndlessWave: 3 } as never)).toBe("Extract now: +7 · Stay: +3 a wave, lost if you wipe");
  });
});
