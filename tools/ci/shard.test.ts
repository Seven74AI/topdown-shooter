import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { COST, isBrowserTest, split, splitBrowser } from "./shard.mjs";

/**
 * CI speed-up item 2 (designer 2026-11-25): the 4 test shards and the 2 browser shards together run exactly the files
 * `npm test` runs — none dropped, none twice — checked against vitest's OWN file list and its own CLI filter matching
 * (`vitest list`). The numbers are `.github/workflows/ci.yml`'s (the last case reads them there).
 */
const run = promisify(execFile);
const ROOT = resolve(__dirname, "..", "..");
const VITEST = join(ROOT, "node_modules", ".bin", "vitest");
const SHARD = join(ROOT, "tools", "ci", "shard.mjs");
const N = 4;
const BROWSER_N = 2;
const tmp = mkdtempSync(join(tmpdir(), "shard-test-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** `vitest list --filesOnly` with the given filters: [repo-relative file, project] pairs. */
async function vitestList(name: string, filters: readonly string[]): Promise<{ file: string; projectName?: string }[]> {
  const out = join(tmp, `${name}.json`);
  await run(VITEST, ["list", "--filesOnly", `--json=${out}`, ...filters], { cwd: ROOT, maxBuffer: 1 << 26 });
  return (JSON.parse(readFileSync(out, "utf8")) as { file: string; projectName?: string }[]).map((e) => ({ ...e, file: relative(ROOT, e.file) }));
}

describe("tools/ci/shard.mjs against vitest's own file list", () => {
  it("4 test shards + 2 browser shards: pairwise disjoint, union = every file, each shard's filters select exactly its files; browser tests only in the browser shards", async () => {
    const full = await vitestList("full", []);
    const all = full.map((e) => e.file);
    expect(all.length).toBeGreaterThan(400);
    // The unit / slow projects are disjoint: `npm test` runs no file twice.
    expect(new Set(all).size).toBe(all.length);

    const env = { ...process.env, SHARD_FILE_LIST: join(tmp, "full.json") };
    const list = async (args: string[]): Promise<string[]> => (await run(process.execPath, [SHARD, ...args], { cwd: ROOT, env })).stdout.trim().split("\n");
    const tests = await Promise.all(Array.from({ length: N }, (_, k) => list([String(k + 1), String(N)])));
    const browsers = await Promise.all(Array.from({ length: BROWSER_N }, (_, k) => list(["browser", String(k + 1), String(BROWSER_N)])));
    const shards = [...tests, ...browsers];
    const seen = new Map<string, number>();
    for (const s of shards) for (const f of s) seen.set(f, (seen.get(f) ?? 0) + 1);
    expect([...seen].filter(([, c]) => c !== 1)).toEqual([]);
    expect([...seen.keys()].sort()).toEqual([...all].sort());

    // vitest matches CLI filters by substring: what each shard's command line REALLY selects.
    const selected = await Promise.all(shards.map((s, k) => vitestList(`shard${k + 1}`, s)));
    selected.forEach((sel, k) => expect(sel.map((e) => e.file).sort(), `shard ${k + 1}`).toEqual([...(shards[k] as string[])].sort()));
    expect(selected.flat().length).toBe(all.length);

    // every browser test (by name, or because it loads playwright) is in a browser shard, and nothing else is
    const browserFiles = all.filter((f) => isBrowserTest(f)).sort();
    expect(browserFiles.filter((f) => /DomLayout\.test\.ts$/.test(f)).length).toBeGreaterThan(20);
    expect(browserFiles).toContain("tools/checks/voteHidesHud.test.ts"); // loads playwright, not named *DomLayout
    expect(browsers.flat().sort()).toEqual(browserFiles);
    expect(tests.flat().filter((f) => isBrowserTest(f))).toEqual([]);
    for (const b of browsers) expect(b.length).toBeGreaterThan(0);
  }, 120_000);

  it("the workflow runs these shards: `test` 1..4 of 4 and `browser` 1..2 of 2, and `gate` needs both", () => {
    const yml = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
    expect(yml).toContain(`node tools/ci/shard.mjs \${{ matrix.shard }} ${N} > shard-files.txt`);
    expect(yml).toContain(`node tools/ci/shard.mjs browser \${{ matrix.shard }} ${BROWSER_N} > shard-files.txt`);
    const matrices = [...yml.matchAll(/^ {8}shard: \[([\d, ]+)\]$/gm)].map((m) => m[1]);
    expect(matrices).toEqual(["1, 2, 3, 4", "1, 2"]);
    expect(yml).toMatch(/^ {4}needs: \[static, release, test, browser, postgres, docker\]$/m);
  });
});

describe("split()", () => {
  const NO_COST = { perFile: 0, browserSetup: 0 };

  it("browser tests: *DomLayout by name, or any test file that loads playwright", () => {
    expect(isBrowserTest("tools/checks/hubDomLayout.test.ts")).toBe(true);
    expect(isBrowserTest("tools/checks/hubLayoutCss.test.ts")).toBe(false);
    expect(isBrowserTest("tools/ci/shard.test.ts")).toBe(false);
  });

  it("setup costs: every file costs perFile; a browser test also costs browserSetup", () => {
    // 0 s files (import/collect not in the report) still spread out instead of piling onto one shard
    const zeros = ["a", "b", "c", "d"].map((x) => `${x}.test.ts`);
    expect(split(zeros, Object.fromEntries(zeros.map((f) => [f, 0])), 2).map((s) => s.length)).toEqual([2, 2]);
    // 4 + 5 s of setup beats the 8 s file: the two short browser tests share the other shard
    const t = { "x/aDomLayout.test.ts": 4, "x/bDomLayout.test.ts": 1, "x/cDomLayout.test.ts": 1 };
    expect(splitBrowser(Object.keys(t), t, 2, undefined, { ...COST, perFile: 0 })).toEqual([["x/aDomLayout.test.ts"], ["x/bDomLayout.test.ts", "x/cDomLayout.test.ts"]]);
    expect(splitBrowser(Object.keys(t), t, 2, undefined, NO_COST)).toEqual([["x/aDomLayout.test.ts"], ["x/bDomLayout.test.ts", "x/cDomLayout.test.ts"]]);
    expect(COST.browserSetup).toBeGreaterThan(0);
  });

  it("LPT: longest first onto the least-loaded shard", () => {
    const t = { "a.test.ts": 10, "b.test.ts": 7, "c.test.ts": 5, "d.test.ts": 4, "e.test.ts": 3 };
    expect(split(Object.keys(t), t, 2, undefined, NO_COST)).toEqual([
      ["a.test.ts", "d.test.ts"], // 10 + 4
      ["b.test.ts", "c.test.ts", "e.test.ts"], // 7 + 5 + 3
    ]);
  });

  it("files missing from timings go round-robin; timings for deleted files are ignored", () => {
    const shards = split(["a.test.ts", "n1.test.ts", "n2.test.ts", "n3.test.ts"], { "a.test.ts": 5, "gone.test.ts": 99 }, 3);
    expect(shards).toEqual([["a.test.ts", "n1.test.ts"], ["n2.test.ts"], ["n3.test.ts"]]);
    expect(shards.flat()).not.toContain("gone.test.ts");
  });

  it("browser tests are in no test shard: they have their own shards, balanced the same way; new ones go round-robin", () => {
    const t = { "x/hubDomLayout.test.ts": 20, "x/shopDomLayout.test.ts": 12, "x/padDomLayout.test.ts": 9, "a.test.ts": 15, "b.test.ts": 10 };
    const files = [...Object.keys(t), "x/new1DomLayout.test.ts", "x/new2DomLayout.test.ts", "x/new3DomLayout.test.ts"];
    expect(split(files, t, 2, undefined, NO_COST)).toEqual([["a.test.ts"], ["b.test.ts"]]);
    expect(splitBrowser(files, t, 2, undefined, NO_COST)).toEqual([
      ["x/hubDomLayout.test.ts", "x/new1DomLayout.test.ts", "x/new3DomLayout.test.ts"], // 20
      ["x/new2DomLayout.test.ts", "x/padDomLayout.test.ts", "x/shopDomLayout.test.ts"], // 12 + 9
    ]);
    // a file that loads playwright without the name (the CLI's isBrowserTest) goes with them
    expect(splitBrowser(["a.test.ts", "b.test.ts"], t, 1, (f) => f === "a.test.ts", NO_COST)).toEqual([["a.test.ts"]]);
    expect(split(["a.test.ts", "b.test.ts"], t, 1, (f) => f === "a.test.ts", NO_COST)).toEqual([["b.test.ts"]]);
  });

  it("a file whose path contains another file's path shares that file's shard (vitest filters by substring)", () => {
    const t = { "tools/x.test.ts": 1, "apps/c/src/tools/x.test.ts": 1, "big.test.ts": 50 };
    const shards = split(Object.keys(t), t, 3);
    const home = shards.findIndex((s) => s.includes("tools/x.test.ts"));
    expect(shards[home]).toContain("apps/c/src/tools/x.test.ts");
    expect(shards.flat().sort()).toEqual(Object.keys(t).sort());
  });
});
