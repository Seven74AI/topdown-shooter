import type { SavedRunSummary } from "@topdown/shared";
import { expect, it } from "vitest";
import { withOpened } from "./TvSaves";

it("Story 16.8: the run opened here stays on the host's list, so it can be opened again right after it was taken back", () => {
  const run = (id: string): SavedRunSummary => ({ id, district: "downtown", wave: 1, names: [], savedAt: "", expiresAt: "" });
  expect(withOpened([], run("a"))).toEqual([run("a")]);
  expect(withOpened([run("b"), run("a")], run("a"))).toEqual([run("b"), run("a")]);
  expect(withOpened([run("b")], null)).toEqual([run("b")]);
  expect([withOpened(undefined, run("a")), withOpened(null, run("a"))]).toEqual([undefined, null]);
});
