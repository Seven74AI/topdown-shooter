import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { feedbackAssetIdSchema } from "@topdown/shared/feedback";
import { describe, expect, it } from "vitest";

/**
 * Story 10.13 B9 = c: every menu screen listed in `apps/client/src/feedback/menus.ts` has its screenshot (and every
 * screenshot is listed), so a new screen can't ship without a picture. Not a pixel diff: re-shoot with
 * `npm run feedback:menus` when screens change. (The list is read as text: the module uses Vite's import.meta.glob.)
 */
const FEEDBACK = join(process.cwd(), "apps/client/src/feedback");
const DIR = join(FEEDBACK, "menus");
const ids = [...readFileSync(join(FEEDBACK, "menus.ts"), "utf8").matchAll(/\{ id: "([^"]+)", title: "[^"]+" \}/g)].map((m) => m[1] as string);

describe("Story 10.13 B9: the menu screenshots", () => {
  it("one .webp per listed screen, none extra; ids unique and valid answer keys; total under 1.5 MB", () => {
    expect(ids.length).toBeGreaterThanOrEqual(15); // liveness: the list was read (21 at the time of writing)
    const files = readdirSync(DIR).filter((f) => !f.startsWith("."));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !files.includes(`${id}.webp`))).toEqual([]); // a screen without a picture: npm run feedback:menus
    expect(files.filter((f) => !ids.includes(f.replace(/\.webp$/, "")))).toEqual([]);
    for (const id of ids) expect(feedbackAssetIdSchema.safeParse(`menus/${id}`).success, id).toBe(true);
    const bytes = files.reduce((n, f) => n + statSync(join(DIR, f)).size, 0);
    expect(bytes).toBeGreaterThan(ids.length * 2000); // real pictures, not empty files
    expect(bytes).toBeLessThan(1.5 * 1024 * 1024);
  });

  it("the screenshots are imported only by the feedback page (never the game's entry)", () => {
    const users = ["main.ts", "menus.ts"].filter((f) => readFileSync(join(FEEDBACK, f), "utf8").includes("menus"));
    expect(users).toEqual(["main.ts", "menus.ts"]);
    const game = readFileSync(join(process.cwd(), "apps/client/src/main.ts"), "utf8");
    expect(game).not.toMatch(/feedback/);
  });
});
