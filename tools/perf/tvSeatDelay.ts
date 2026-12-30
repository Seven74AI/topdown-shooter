/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 17.3: the delay from a controller's stick to the changed picture ON THE TV PAGE with controller seats, and the
 * TV's frame time with four seats in a crowd. The real TV page in Chromium on a real local game server, with a stubbed
 * `navigator.getGamepads` (no real controller can be plugged in here). Report: `docs/controllers/delay-17-3.md`.
 *
 *   npx tsx tools/perf/tvSeatDelay.ts [trials=60] [zombies=150]
 *
 * Per run (1 seat, then 4 seats):
 * - "walk", 17.1's method (`padDelay.ts`): seat 1's left stick flips left ↔ right at random moments; the time from the
 *   flip to the first drawn frame where its survivor has turned back by 2 cm. With 4 seats the other three walk in
 *   circles and fire meanwhile.
 * - "fire": seat 1's right stick is pushed at a random moment; the time to the first drawn frame after the TV played
 *   the shot (the survivor's fire clock counted it).
 * Then, with 4 seats: a wave with `zombies` walkers held around the team, everyone firing; the TV's frame times.
 */
import { spawnZombie } from "@topdown/shared";
import { createRequire } from "node:module";
import { loadavg } from "node:os";
import { resolve } from "node:path";
import { createServer } from "vite";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { GAMEPAD_STUB } from "../checks/gamepadStub";

const TRIALS = Number(process.argv[2] ?? 60);
const ZOMBIES = Number(process.argv[3] ?? 150);
const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Runs in the page: `n` trials of `kind` on seat 1 (controller 0, survivor p0); each trial's [ms, frames], the median frame time. */
const MEASURE = `(kind, n) => new Promise((done) => {
  const g = window.__game;
  const s = g.scene.getScene("Game");
  const pad = window.__pads[0];
  const view = () => s.playerViews.get("p0");
  const shots = () => s.host.tvSurvivors[0].fireClock.shotsFired;
  const out = [];
  const frameMs = [];
  let last = performance.now();
  let t0 = -1, frames = 0, dir = 1, peak = 0, shots0 = 0, dropped = 0;
  const start = performance.now();
  const finish = () => { g.events.off("postrender", onFrame); pad.axes[0] = pad.axes[2] = 0; frameMs.sort((a, b) => a - b); done({ trials: out, frameMs: frameMs[frameMs.length >> 1], dropped }); };
  const arm = () => setTimeout(() => {
    if (kind === "walk") { dir = -dir; pad.axes[0] = dir; peak = view().x; }
    else {
      const l = s.host.world.players.get("p0").loadout;
      const slot = l.slots[l.active];
      if (slot.ammo <= 0 || slot.reloadTicks > 0) return arm(); // reloading: wait
      shots0 = shots(); pad.axes[2] = 1;
    }
    frames = 0;
    t0 = performance.now();
  }, (kind === "walk" ? 450 : 900) + Math.random() * 150);
  const onFrame = () => {
    const now = performance.now();
    frameMs.push(now - last);
    last = now;
    if (t0 < 0) return;
    if (now - t0 > 3000 || now - start > 240000) {
      dropped++;
      t0 = -1;
      if (kind === "fire") pad.axes[2] = 0;
      return now - start > 240000 ? finish() : arm();
    }
    frames++;
    let hit = false;
    if (kind === "walk") {
      const x = view().x;
      if (dir < 0) { peak = Math.max(peak, x); hit = x <= peak - 0.02; } else { peak = Math.min(peak, x); hit = x >= peak + 0.02; }
    } else hit = shots() > shots0;
    if (!hit) return;
    out.push([now - t0, frames]);
    t0 = -1;
    if (kind === "fire") pad.axes[2] = 0;
    if (out.length >= n) return finish();
    arm();
  };
  g.events.on("postrender", onFrame);
  if (kind === "walk") pad.axes[0] = dir;
  arm();
})`;

/** Runs in the page: the other seats walk in circles and fire (`on`), or stop. */
const OTHERS = `(on) => {
  clearInterval(window.__others);
  for (let i = 1; i < 4; i++) if (window.__pads[i]) window.__pads[i].axes.fill(0);
  if (!on) return;
  let k = 0;
  window.__others = setInterval(() => {
    k++;
    for (let i = 1; i < 4; i++) {
      const p = window.__pads[i];
      if (!p) continue;
      const a = k * 0.35 + i * 2.1;
      p.axes[0] = Math.cos(a); p.axes[1] = Math.sin(a);
      p.axes[2] = Math.cos(-a); p.axes[3] = Math.sin(-a);
    }
  }, 100);
}`;

/** Runs in the page: frame times over `ms`, and what the seats' own work took in each frame (`tvSeats.frame`: reading four controllers, four inputs' steps and predictions). */
const FRAMES = `(ms) => new Promise(async (done) => {
  const g = window.__game;
  const seats = (await import("/src/net/tvSeats.ts")).tvSeats;
  const own = [];
  const frame = seats.frame.bind(seats);
  seats.frame = (a, b, c) => { const t0 = performance.now(); frame(a, b, c); own.push(performance.now() - t0); };
  const t = [];
  let last = performance.now();
  const end = last + ms;
  const onFrame = () => {
    const now = performance.now();
    t.push(now - last);
    last = now;
    if (now < end) return;
    g.events.off("postrender", onFrame);
    t.sort((a, b) => a - b);
    seats.frame = frame;
    own.sort((a, b) => a - b);
    done({ seatsMedian: own[own.length >> 1], seatsP95: own[Math.floor(own.length * 0.95)], seatsWorst: own[own.length - 1], n: t.length, median: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], p99: t[Math.floor(t.length * 0.99)], worst: t[t.length - 1], fps: (t.length * 1000) / ms, zombies: g.scene.getScene("Game").host.world.zombies.count ?? -1 });
  };
  g.events.on("postrender", onFrame);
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
  const { colyseus, port } = await bootTestServer();
  const root = resolve(import.meta.dirname, "../../apps/client");
  const web = await createServer({ root, configFile: resolve(root, "vite.config.ts"), logLevel: "error", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } } });
  await web.listen();
  const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const rows: string[] = [];
  const notes: string[] = [];
  try {
    for (const seats of [1, 4]) {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
      page.on("pageerror", (e: Error) => console.error("page error:", e.message));
      await page.addInitScript({ content: GAMEPAD_STUB });
      await page.goto(`${url}/tv?fx=low`);
      await page.locator('[data-testid="tv-code"]').waitFor({ timeout: 60_000 });
      const code = ((await page.locator('[data-testid="tv-code"]').innerText()) as string).trim();
      const room = colyseus.getRoomById(code) as unknown as RunRoom;
      const tap = async (i: number, b: number): Promise<void> => {
        await page.evaluate(`window.__btn(${i}, ${b}, true)`);
        await sleep(120);
        await page.evaluate(`window.__btn(${i}, ${b}, false)`);
        await sleep(120);
      };
      for (let i = 0; i < seats; i++) {
        await page.evaluate(`window.__pad(${i}, ${JSON.stringify(XBOX)})`);
        await tap(i, 0);
        await sleep(500); // Story 17.5b: the seat's card (who are you?), then B = guest, after the card's guard (0.4 s)
        await tap(i, 1);
        while (room.members.size < i + 1) await sleep(50);
        await sleep(500);
        await sleep(200);
      }
      for (let i = 0; i < seats; i++) await tap(i, 0);
      while (![...room.state.players.values()].every((p) => p.ready)) await sleep(50);
      await tap(0, 9);
      while (room.controller?.world.run.phase !== "build") await sleep(100);
      const w = room.controller.world;
      w.debug.godMode = true;
      w.debug.bossWaves = [];
      await page.waitForFunction(`(() => { const g = window.__game; const s = g.scene.isActive("Game") && g.scene.getScene("Game"); return s && s.splitCams && s.host.tvSurvivors[${seats - 1}].ready && s.playerViews.get("p0"); })()`, undefined, { timeout: 90_000 });
      for (let i = 0; i < seats; i++) await tap(i, 0); // ready: the wave
      while (room.state.phase !== "wave") await sleep(100);
      w.waves.paused = true; // no zombie comes while the delay is measured
      await sleep(1500);
      await page.evaluate(`(${OTHERS})(true)`);
      for (const kind of ["walk", "fire"] as const) {
        const r = (await page.evaluate(`(${MEASURE})(${JSON.stringify(kind)}, ${TRIALS})`)) as { trials: [number, number][]; frameMs: number; dropped: number };
        rows.push(row(`TV page, ${seats} seat${seats > 1 ? "s" : ""}: ${kind}`, r));
      }
      if (seats === 4) {
        // a crowd around the team, held there
        let made = 0;
        for (let k = 0; made < ZOMBIES && k < ZOMBIES * 4; k++) {
          const p = w.players.get(`p${k % 4}`)!;
          const a = k * 2.399963;
          const z = spawnZombie(w, "walker", p.x + Math.cos(a) * (5 + (k % 7)), p.y + Math.sin(a) * (5 + (k % 7)), true);
          if (z < 0) continue;
          w.zombies.hp[z] = 1e6;
          made++;
        }
        await page.evaluate(`(() => { const p = window.__pads[0]; p.axes[0] = 0.7; p.axes[1] = 0.7; p.axes[2] = 1; })()`);
        await sleep(3000);
        const f = (await page.evaluate(`(${FRAMES})(15000)`)) as { n: number; median: number; p95: number; p99: number; worst: number; fps: number; seatsMedian: number; seatsP95: number; seatsWorst: number };
        const drawn = (await page.evaluate(`(() => { const z = window.__game.scene.getScene("Game").host.world.zombies; let n = 0; for (let i = 0; i < z.capacity; i++) if (z.state[i] !== 0) n++; return n; })()`)) as number;
        notes.push(`4 seats, ${made} zombies spawned (${drawn} in the TV's world), everyone firing, 15 s: ${f.fps.toFixed(1)} frames/s; frame time median ${f.median.toFixed(1)} ms, 95th ${f.p95.toFixed(1)} ms, 99th ${f.p99.toFixed(1)} ms, worst ${f.worst.toFixed(1)} ms (${f.n} frames); of which the seats' own work: median ${f.seatsMedian.toFixed(2)} ms, 95th ${f.seatsP95.toFixed(2)} ms, worst ${f.seatsWorst.toFixed(2)} ms`);
      }
      await page.evaluate(`(${OTHERS})(false)`);
      await page.close();
    }
  } finally {
    await browser.close();
    await web.close();
    await colyseus.shutdown();
  }
  console.log("| Run | ms, median / 95th | frames, median / 95th | frame time (ms) | trials |\n| --- | --- | --- | --- | --- |");
  for (const r of rows) console.log(r);
  for (const n of notes) console.log(n);
  console.log(`machine load (1 / 5 min): ${loadavg().slice(0, 2).map((l) => l.toFixed(2)).join(" / ")}`);
}

void main().then(() => process.exit(0), (e) => {
  console.error(e);
  process.exit(1);
});
