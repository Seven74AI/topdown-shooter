import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

describe("Story 11.1: the city generator's maths", () => {
  it("ESLint bans maths that engines may round differently in map/gen", async () => {
    const lint = new ESLint({ cwd: new URL("../../", import.meta.url).pathname });
    const [r] = await lint.lintText("export const a = Math.sqrt(2) + Math.sin(1) + Math.random() + Date.now() + 2 ** 0.5;\n", { filePath: "packages/shared/src/map/gen/probe.ts" });
    expect(r?.messages.map((x) => x.ruleId).sort()).toEqual([...Array(4).fill("no-restricted-properties"), "no-restricted-syntax"]);
  });
});
