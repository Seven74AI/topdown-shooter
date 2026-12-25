/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.4: the real TV page in Chromium with four scripted phones on a real server: pictures of 1–4 views and the cost of
 * a frame with each, against one view of the same moment.
 *   npx tsx tools/tv/tvBrowser.ts <out folder> <stage 1–5> [diagonal|straight] [cost]
 */
import { Client, type Room } from "@colyseus/sdk";
import { C2S, BYTES, DOWNTOWN_MAP, INPUT_BYTES, NET_PROTOCOL_VERSION, NEUTRAL_INPUT, VIEW_TICK_SCALE, changeDecayStage, downPlayer, encodeInput, setForcedBlackout, spawnZombie, type RunStateView, type World } from "@topdown/shared";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { loadavg } from "node:os";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { serverBalance, type RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { until } from "./tvRig";

process.env.DEV_NO_WAVES = "1";
const [out = "tv-shots", stageArg = "1", style = "diagonal", cost = ""] = process.argv.slice(2);
const stage = Number(stageArg);
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } }; // the preinstalled one
const { colyseus, port } = await bootTestServer();
const root = resolve(import.meta.dirname, "../../apps/client");
const web = await createServer({
  root,
  configFile: resolve(root, "vite.config.ts"),
  logLevel: "error",
  cacheDir: resolve(out, `.vite-${stage}-${style}`),
  server: { port: 5300 + Math.floor(Math.random() * 500), hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } },
});
await web.listen();
const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors: string[] = [];
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.addInitScript("window.__name = (f) => f"); // the transpiler's helper, in the functions passed to the page
await page.goto(`${url}/tv`);
const code = page.locator('[data-testid="tv-code"]');
await code.waitFor({ timeout: 60_000 });
const roomId = ((await code.textContent()) as string).trim();
if (style === "straight") await page.click('[data-testid="tv-split"]');
const kept = await page.evaluate(() => (globalThis as any).localStorage.getItem("topdown.tv.split"));
if (stage === 1) await page.screenshot({ path: `${out}/lobby-${style}.png` });

const phones: Room<unknown, RunStateView>[] = [];
for (let i = 0; i < 4; i++) {
  const room = await new Client(`http://127.0.0.1:${port}`).joinById<RunStateView>(roomId, {
    intent: "join", name: ["Ana", "Bo", "Cy", "Di"][i], balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, guestToken: randomBytes(16).toString("hex"),
  });
  room.onMessage("*", () => {});
  room.send(C2S.LOBBY_SET_READY, { ready: true });
  phones.push(room);
}
const server = colyseus.getRoomById(roomId) as unknown as RunRoom;
await until("everyone ready", () => [...server.members.values()].every((m) => server.state.players.get(m.playerId)?.ready === true));
phones[0]!.send(C2S.RUN_START, {});
await until("the run", () => server.controller?.world.run.phase === "build", 20_000);
const world: World = server.controller!.world;
world.debug.godMode = true;
if (stage > 1) changeDecayStage(world, stage);
if (stage === 5 && cost !== "") setForcedBlackout(world, 10); // the darkest: every light stamped
const sticks = phones.map(() => ({ ...NEUTRAL_INPUT }));
phones.forEach((room, i) => {
  const bytes = new Uint8Array(INPUT_BYTES);
  setInterval(() => {
    const s = sticks[i]!;
    s.seq++;
    s.viewTick = room.state.tick * VIEW_TICK_SCALE;
    encodeInput(s, bytes);
    room.sendBytes(BYTES.INPUT, bytes);
  }, 50);
});
await page.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.splitCams, null, { timeout: 60_000 });
await page.waitForTimeout(3000);

const put = (at: readonly (readonly [number, number])[]): void =>
  at.forEach(([x, y], i) => {
    const p = world.players.get(`p${i}`)!;
    p.x = p.prevX = x;
    p.y = p.prevY = y;
  });
const SCENES: Record<string, [number, number][]> = {
  "1 view": [[22, 16], [25, 16], [23, 18], [26, 14]],
  "1 wide view": [[9, 10], [38, 12], [24, 21], [22, 9]],
  "2 views": [[5, 7], [7, 6], [42, 25], [43, 23]],
  "3 views": [[5, 6], [43, 7], [24, 28], [26, 28]],
  "4 views": [[4, 5], [44, 5], [5, 28], [43, 27]],
};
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
  await page.evaluate(() => (globalThis as any).__game.scene.getScene("Game").shake(1500, 0.03)); // three times a mine's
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
