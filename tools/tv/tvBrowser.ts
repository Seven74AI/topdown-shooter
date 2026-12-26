/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.4: the real TV page in Chromium with four scripted phones on a real server: pictures of 1–4 views and the cost of
 * a frame with each, against one view of the same moment.
 *   npx tsx tools/tv/tvBrowser.ts <out folder> <stage 1–5> [diagonal|straight] [cost]
 */
import { downPlayer, spawnZombie } from "@topdown/shared";
import { loadavg } from "node:os";
import { SCENES, openTvStage } from "./tvStage";

const [out = "tv-shots", stageArg = "1", style = "diagonal", cost = ""] = process.argv.slice(2);
const stage = Number(stageArg);
const { page, browser, server, world, put, errors, kept } = await openTvStage(out, stage, style, stage === 5 && cost !== ""); // the darkest: every light stamped
// ends clear of walls: the server pushes them out by itself
for (const [x, y] of [[20, 15], [27, 17], [6, 9], [41, 22], [40, 8], [22, 26], [8, 26], [30, 10]] as const) world.zombies.hp[spawnZombie(world, "walker", x, y, true)] = 1e6;
if (cost !== "") for (let i = 0; i < 142; i++) world.zombies.hp[spawnZombie(world, "walker", 2 + ((i * 7.3) % 44), 2 + ((i * 4.7) % 28), true)] = 1e6; // the spike's 150
const results: Record<string, unknown> = {};
for (const [name, at] of Object.entries(SCENES)) {
  put(at);
  await page.waitForTimeout(2000);
  const views = await page.evaluate(() => (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count);
  await page.screenshot({ path: `${out}/${style}-stage${stage}-${name.replace(" ", "-")}.png` });
  const row: Record<string, unknown> = { views };
  if (cost !== "") {
    // cut: as the game draws it; boxes: the same without a cut; texture: each view drawn through a texture of its own (uncut: what
    // composing would cost before the cut). They take turns, frame by frame, so the machine's mood is the same for all.
    Object.assign(row, await page.evaluate(async (ways: string[]) => {
      const g = (globalThis as any).__game;
      const split = g.scene.getScene("Game").splitCams;
      const gl = g.renderer.gl;
      const px = new Uint8Array(4);
      const orig = g.scene.render;
      const js: Record<string, number[]> = {};
      const full: Record<string, number[]> = {};
      for (const w of ways) {
        js[w] = [];
        full[w] = [];
      }
      const as = (way: string) => {
        if (ways.length === 1) return;
        for (const s of split.steps) s.setVisible(way === "cut");
        for (const c of split.cams) c.forceComposite = way === "texture";
      };
      let n = 0;
      g.scene.render = function (r: unknown) {
        const way = ways[n++ % ways.length]!;
        as(way);
        const t = performance.now();
        orig.call(g.scene, r);
        const u = performance.now();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        js[way]!.push(u - t);
        full[way]!.push(performance.now() - t);
      };
      const t0 = performance.now();
      while (n < 30 * ways.length && performance.now() - t0 < 12000) await new Promise((r) => setTimeout(r, 50));
      delete g.scene.render;
      as("cut");
      const med = (a: number[]) => +(a.sort((x, y) => x - y)[a.length >> 1] ?? 0).toFixed(1);
      return Object.fromEntries(ways.map((w) => [w, { frames: js[w]!.length, drawMs: med(js[w]!), fullMs: med(full[w]!) }]));
    }, (views as number) > 1 ? ["cut", "boxes", "texture"] : ["one"]));
  }
  results[name] = row;
}
if (cost === "" && stage === 1) {
  const shot = async (name: string): Promise<void> => {
    await page.screenshot({ path: `${out}/${style}-${name}.png` });
    results[name] = await page.evaluate(() => {
      const c = (globalThis as any).__game.scene.getScene("Game").splitCams;
      return { views: c.layout.count, split: c.map.on };
    });
  };
  await page.evaluate(() => (globalThis as any).__game.scene.getScene("Game").splitCams.shake(1500, 24, 16, () => 0.03, (f: number, z: number) => f / (z * z))); // three times a mine's
  await page.waitForTimeout(300);
  await shot("shaking");
  await page.waitForTimeout(1500);
  const body = (i: number) => world.players.get([...server.members.values()][i]!.playerId)!;
  downPlayer(world, body(1)); // keeps their view
  body(2).status = "out"; // has none
  await page.waitForTimeout(2000);
  await shot("one-down-one-out");
  put([[4, 5], [40, 0.4]]); // at the map's top edge: no room above them
  await page.waitForTimeout(2000);
  await shot("down-at-the-top-edge");
  for (let i = 0; i < 4; i++) body(i).status = "out"; // nobody: today's spectator rule, one view
  await page.waitForTimeout(400);
  await shot("nobody");
}
console.log(JSON.stringify({ kept, stage, style, results, load: loadavg()[0]?.toFixed(1), errors }, null, 1));
await browser.close();
process.exit(0);
