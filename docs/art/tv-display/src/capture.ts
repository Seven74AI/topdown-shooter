/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.6 (proposal page): the pictures the page is made of, taken from the real game: the whole map from above without
 * anyone in it, and one survivor standing / down on a clear background. The real TV page on a real server with four phones.
 *   npx tsx docs/art/tv-display/src/capture.ts <out folder> <stage 1-5> [dark] [people]
 */
/**
 * Story 16.4: the real TV page in Chromium with four scripted phones on a real server: pictures of 1–4 views and the cost of
 * a frame with each, against one view of the same moment.
 *   npx tsx tools/tv/tvBrowser.ts <out folder> <stage 1–5> [diagonal|straight] [cost]
 */
import { Client, type Room } from "@colyseus/sdk";
import { C2S, BYTES, DOWNTOWN_MAP, INPUT_BYTES, NET_PROTOCOL_VERSION, NEUTRAL_INPUT, VIEW_TICK_SCALE, changeDecayStage, downPlayer, encodeInput, setForcedBlackout, type RunStateView, type World } from "@topdown/shared";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { serverBalance, type RunRoom } from "../../../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../../../apps/server/src/test/bootTestServer";
import { until } from "../../../../tools/tv/tvRig";

process.env.DEV_NO_WAVES = "1";
const [out = "tv-shots", stageArg = "1", ...flags] = process.argv.slice(2);
const dark = flags.includes("dark");
const style = `cap${dark ? "d" : ""}`;
const stage = Number(stageArg);
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } }; // the preinstalled one
const { colyseus, port } = await bootTestServer();
const root = resolve(import.meta.dirname, "../../../../apps/client");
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
const page = await browser.newPage({ viewport: { width: 2400, height: 1600 } });
const errors: string[] = [];
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.addInitScript("window.__name = (f) => f"); // the transpiler's helper, in the functions passed to the page
await page.goto(`${url}/tv`);
const code = page.locator('[data-testid="tv-code"]');
await code.waitFor({ timeout: 60_000 });
const roomId = ((await code.textContent()) as string).trim();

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
if (dark) setForcedBlackout(world, 100);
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
put([[22, 16], [25, 16], [23, 18], [26, 14]]);
await page.evaluate(() => {
  const l = (globalThis as any).__game.scene.getScene("Game").splitCams.layout;
  l.tv = { ...l.tv, viewMinM: 48, viewMaxM: 48 }; // the whole map in one view
});
await page.waitForTimeout(5000);
/** One frame drawn by hand with only the objects `keep` names, as a PNG; `bg` paints what is behind them. */
const shot = async (name: string, keep: string, bg = "", zoomAt: [number, number, number] | null = null): Promise<void> => {
  const url = await page.evaluate(([k, b, z]: [string, string, [number, number, number] | null]) => {
    const g = (globalThis as any).__game;
    const s = g.scene.getScene("Game");
    g.loop.sleep();
    const f = new Function("o", `return ${k}`);
    const was = s.children.list.map((o: any) => o.visible);
    s.children.list.forEach((o: any) => { if (o.visible && !f(o)) o.visible = false; });
    const c = s.cameras.main;
    if (b) c.setBackgroundColor(b);
    if (z) { c.removeBounds(); c.setZoom(z[2]); c.centerOn(z[0], z[1]); }
    g.scene.getScene("Hud").scene.setVisible(false);
    g.renderer.preRender(); g.scene.render(g.renderer); g.renderer.postRender();
    const out = g.canvas.toDataURL("image/png");
    s.children.list.forEach((o: any, i: number) => { o.visible = was[i]; });
    return out;
  }, [keep, bg, zoomAt]);
  writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(",")[1], "base64"));
};
const p0 = 'String(o.texture?.key).endsWith("_p0")';
await shot(`map-${stage}`, '!/vignette|rain_|_ash_|survivor/.test(`${o.texture?.key} ${o.frame?.name}`) && o.type !== "Arc" && !(o.type === "Graphics" && o.depth > 8 && o.depth < 10.2)');
if (flags.includes("people")) {
  const gun = '(o.texture?.key === "chars_survivorgun_plain_a" && Math.hypot(o.x - 22, o.y - 16) < 0.5)';
  for (const [n, c] of [["k", "#000000"], ["w", "#ffffff"]] as const) await shot(`stand-${n}`, `${p0} || ${gun}`, c, [22, 16, 400]);
  await page.evaluate(() => (globalThis as any).__game.loop.wake());
  downPlayer(world, world.players.get("p0")!);
  await page.waitForTimeout(2500);
  for (const [n, c] of [["k", "#000000"], ["w", "#ffffff"]] as const) await shot(`down-${n}`, `o.type === "Image" && o.depth > 1.5 && o.depth < 11 && !/fx_|roof|prop_|atlas_/.test(String(o.texture?.key) + o.frame?.name) && Math.hypot(o.x - 22, o.y - 16) < 1.2`, c, [22, 16, 400]);
}
console.log(errors);
await browser.close();
process.exit(0);
