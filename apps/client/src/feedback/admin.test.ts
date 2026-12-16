import type { FeedbackRow } from "@topdown/shared/feedback";
import { describe, expect, it } from "vitest";
import { friendsOf, sectionOf, toCsv, totals } from "./admin";

/** Story 10.13: the admin view's totals and CSV. */
const row = (assetId: string, verdict: "keep" | "rework", username: string, comment = "", at = "2026-12-16T10:00:00.000Z"): FeedbackRow => ({ assetId, verdict, comment, name: username.toUpperCase(), username, createdAt: at, updatedAt: at });
const ROWS = [
  row("zombies/walker_a", "rework", "mina", "arms"),
  row("zombies/walker_a", "rework", "theo"),
  row("zombies/walker_a", "keep", "zoe", "fine", "2026-12-16T12:00:00.000Z"),
  row("behemoth/walk", "keep", "mina"),
  row("sounds/boss_roar", "rework", "theo", "louder"),
  row("old/gone_asset", "keep", "zoe"),
];
const titles = new Map([["zombies/walker_a", "Walker A"], ["behemoth/walk", "Behemoth: walk"], ["sounds/boss_roar", "Behemoth: roar"]]);

describe("Story 10.13: admin totals", () => {
  it("counts Rework and Keep per asset, worst first (then fewest Keep), comments with rework first; unknown ids by their id", () => {
    const t = totals(ROWS, titles, { friend: "", section: "" });
    expect(t.map((x) => [x.assetId, x.title, x.rework, x.keep])).toEqual([
      ["zombies/walker_a", "Walker A", 2, 1],
      ["sounds/boss_roar", "Behemoth: roar", 1, 0],
      ["behemoth/walk", "Behemoth: walk", 0, 1],
      ["old/gone_asset", "old/gone_asset", 0, 1],
    ]);
    expect(t[0]!.comments.map((c) => [c.name, c.verdict, c.text])).toEqual([["MINA", "rework", "arms"], ["ZOE", "keep", "fine"]]);
    expect(t[3]!.section).toBe("other");
  });

  it("filters by friend and by section", () => {
    expect(totals(ROWS, titles, { friend: "theo", section: "" }).map((x) => x.assetId)).toEqual(["sounds/boss_roar", "zombies/walker_a"]); // 1 Rework each: by title
    expect(totals(ROWS, titles, { friend: "", section: "zombies" }).map((x) => [x.assetId, x.rework])).toEqual([["zombies/walker_a", 2]]);
    expect(totals(ROWS, titles, { friend: "mina", section: "sounds" })).toEqual([]);
  });

  it("lists the friends with their answer counts; sectionOf", () => {
    expect(friendsOf(ROWS)).toEqual([{ username: "mina", name: "MINA", answers: 2 }, { username: "theo", name: "THEO", answers: 2 }, { username: "zoe", name: "ZOE", answers: 2 }]);
    expect([sectionOf("music/wave"), sectionOf("nope/x")]).toEqual(["music", "other"]);
  });

  it("CSV: quoted, quotes doubled, a formula-looking comment defused", () => {
    const csv = toCsv([row("zombies/walker_a", "rework", "mina", '=HYPERLINK("x") "hi"')], titles);
    expect(csv.split("\r\n")[1]).toBe(`"zombies/walker_a","Walker A","rework","MINA","mina","2026-12-16T10:00:00.000Z","'=HYPERLINK(""x"") ""hi"""`);
  });
});
