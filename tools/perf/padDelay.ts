/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 17.1 (AC 6): the delay from a controller's stick or button to the changed picture, measured in the real client in
 * Chromium with a stubbed `navigator.getGamepads` (no real controller can be plugged in here). Report:
 * `docs/controllers/delay-17-1.md`.
 *
 *   npx tsx tools/perf/padDelay.ts [trials=60]
 *
 * Two runs: Practice solo, and online on a real local game server (through the dev client's `/api` proxy, on OS-picked
 * ports). Per run:
 * - "walk": like the 16.1 spike (`docs/art/tv-mode/spike/report.md`): the left stick flips left ↔ right at random
 *   moments; the time from the flip to the first drawn frame where my survivor has turned back by 2 cm.
 * - "fire": the right stick is pushed at a random moment; the time to the first drawn frame after the shot left
 *   (the weapon's ammo went down in the world that frame draws).
 * Times end when Phaser has issued the frame's draw calls (`postrender`); the frame count between the input and that
 * frame is reported too, because this machine draws on the CPU (SwiftShader) and its frames are long. A trial
 * with no change within 3 s (my survivor is down or pinned) is dropped and counted as dropped.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createServer } from "vite";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";

const TRIALS = Number(process.argv[2] ?? 60);
const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";

const STUB = `(() => {
  window.__pads = [null, null, null, null];
  Object.defineProperty(navigator, "getGamepads", { value: () => window.__pads, configurable: true });
  window.__pad = (index, id) => (window.__pads[index] = { id, index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
})();`;

/** Runs in the page: `n` trials of `kind`; resolves with each trial's [ms, frames] and the run's median frame time. */
const MEASURE = `(kind, n) => new Promise((done) => {
  const g = window.__game;
  const s = g.scene.getScene("Game");
  const pad = window.__pads[0];
  const me = () => s.host.world.players.get(s.host.localPlayerId);
  const view = () => s.playerViews.get(s.host.localPlayerId);
  const ammo = () => { const l = me().loadout; return l.slots[l.active].ammo; };
  const out = [];
  const frameMs = [];
  let last = performance.now();
  let t0 = -1, frames = 0, dir = 1, peak = 0, ammo0 = 0, dropped = 0;
  const start = performance.now();
  const arm = () => setTimeout(() => {
    if (kind === "walk") {
      dir = -dir;
      pad.axes[0] = dir;
      peak = view().x;
    } else {
      if (ammo() <= 0) return arm(); // reloading: wait
      ammo0 = ammo();
      pad.axes[2] = 1;
    }
    frames = 0;
    t0 = performance.now();
  }, (kind === "walk" ? 450 : 700) + Math.random() * 150);
  const onFrame = () => {
    const now = performance.now();
    frameMs.push(now - last);
    last = now;
    if (t0 < 0) return;
    if (now - t0 > 3000 || now - start > 180000) {
      // no change in 3 s (my survivor is down, or pinned): the trial is dropped, not counted
      dropped++;
      t0 = -1;
      if (kind === "fire") pad.axes[2] = 0;
      if (now - start > 180000) { g.events.off("postrender", onFrame); pad.axes[0] = pad.axes[2] = 0; frameMs.sort((a, b) => a - b); return done({ trials: out, frameMs: frameMs[frameMs.length >> 1], dropped }); }
      return arm();
    }
    frames++;
    let hit = false;
    if (kind === "walk") {
      const x = view().x;
      if (dir < 0) { peak = Math.max(peak, x); hit = x <= peak - 0.02; } else { peak = Math.min(peak, x); hit = x >= peak + 0.02; }
    } else hit = ammo() < ammo0;
    if (!hit) return;
    out.push([now - t0, frames]);
    t0 = -1;
    if (kind === "fire") pad.axes[2] = 0;
    if (out.length >= n) {
      g.events.off("postrender", onFrame);
      pad.axes[0] = pad.axes[2] = 0;
      frameMs.sort((a, b) => a - b);
      return done({ trials: out, frameMs: frameMs[frameMs.length >> 1], dropped });
    }
    arm();
  };
  g.events.on("postrender", onFrame);
  if (kind === "walk") pad.axes[0] = dir;
  arm();
})`;

const pct = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] as number;

function row(label: string, r: { trials: [number, number][]; frameMs: number; dropped: number }): string {
  if (r.trials.length === 0) return `| ${label} | no trial finished | | | 0 (${r.dropped} dropped) |`;
  const ms = r.trials.map((t) => t[0]).sort((a, b) => a - b);
  const fr = r.trials.map((t) => t[1]).sort((a, b) => a - b);
  return `| ${label} | ${pct(ms, 0.5).toFixed(0)} / ${pct(ms, 0.95).toFixed(0)} | ${pct(fr, 0.5)} / ${pct(fr, 0.95)} | ${r.frameMs.toFixed(1)} | ${r.trials.length}${r.dropped ? ` (${r.dropped} dropped)` : ""} |`;
}

async function main(): Promise<void> {
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
  process.env.DEV_NO_WAVES = "1"; // online: a build phase that never ends (walking and firing only)
  const { colyseus, port } = await bootTestServer();
  const root = resolve(import.meta.dirname, "../../apps/client");
  const web = await createServer({
    root,
    configFile: resolve(root, "vite.config.ts"),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } },
  });
  await web.listen();
  const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const rows: string[] = [];
  try {
    for (const mode of ["solo", "online"] as const) {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
      page.on("pageerror", (e: Error) => console.error("page error:", e.message));
      await page.addInitScript(STUB);
      if (mode === "solo") await page.goto(`${url}/?solo&loadout=smg&fx=low&zdmg=0`);
      else {
        await page.goto(`${url}/?fx=low`);
        await page.waitForFunction(`!!document.querySelector(".start-tv")`, undefined, { timeout: 60_000 });
        await page.evaluate(`(async () => { (await import("/src/ui/uiState.ts")).uiStore.request("createGame", "Pad"); })()`);
        await page.waitForFunction(`!!document.querySelector(".lobby__leave")`, undefined, { timeout: 20_000 }).catch(async (e: Error) => {
          console.error(await page.evaluate(`document.body.innerText.slice(0, 600)`));
          throw e;
        });
        // ready, then the host's Start (a solo start is allowed on the test server, as in dev)
        await page.evaluate(`(async () => { (await import("/src/net/lobbyStore.ts")).lobbyStore.setReady(true); })()`);
        await page.waitForFunction(`(() => { const b = [...document.querySelectorAll("button")].find((b) => /^start/i.test(b.textContent.trim()) && !b.disabled); if (b) b.click(); return !!b; })()`, undefined, { timeout: 30_000, polling: 250 });
      }
      await page.waitForFunction(`(() => { const g = window.__game; const s = g && g.scene.isActive("Game") && g.scene.getScene("Game"); return !!(s && s.running && s.host && s.host.world.tick > 40 && g.scene.isActive("Hud")); })()`, undefined, { timeout: 90_000, polling: 250 });
      await page.evaluate(`(() => { const p = window.__pad(0, ${JSON.stringify(XBOX)}); p.buttons[0] = { pressed: true, value: 1 }; })()`);
      await page.waitForFunction(`window.__game.scene.getScene("Game").router.source === "pad"`, undefined, { timeout: 10_000 });
      await page.evaluate(`window.__pads[0].buttons[0] = { pressed: false, value: 0 }`);
      const online = await page.evaluate(`window.__game.scene.getScene("Game").mode`);
      for (const kind of ["walk", "fire"] as const) {
        const r = (await page.evaluate(`(${MEASURE})(${JSON.stringify(kind)}, ${TRIALS})`)) as { trials: [number, number][]; frameMs: number; dropped: number };
        rows.push(row(`${mode} (${online}), ${kind}`, r));
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await web.close();
    await colyseus.shutdown();
  }
  console.log("| Run | ms, median / 95th | frames, median / 95th | frame time (ms) | trials |\n| --- | --- | --- | --- | --- |");
  for (const r of rows) console.log(r);
}

void main().then(() => process.exit(0), (e) => {
  console.error(e);
  process.exit(1);
});
