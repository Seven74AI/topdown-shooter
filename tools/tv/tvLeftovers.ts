/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.6: the leftovers on the real pages, a part a process.
 *   npx tsx tools/tv/tvLeftovers.ts <out folder> <down | room | film-one | film-split | film-narrow | phone | silent | lost>
 * `down`: a downed survivor's name beside the badge and the ring (in the open, at the map's top edge, two views); `phone`: the
 * same in a phone game; `room`: what a controller says when the host leaves; `film-*`: the first second of the extraction film, frame by frame (`narrow`: 1024 × 768).
 * `silent` (review M1, M2): a TV opened in the middle of a run under Chromium's own autoplay rule, through the vote to Results, then a finger;
 * `lost` (L2): paused, then the TV's own line cut and back. Playwright's `evaluate` and locators count as a gesture: `look` doesn't.
 */
import { downPlayer, skipWave } from "@topdown/shared";
import { openLobby, startRun } from "./pagesRig";
import { until } from "./tvRig";
import { writeFileSync } from "node:fs";

const [out = "tv-leftovers", part = "down"] = process.argv.slice(2);
const notes: Record<string, unknown> = {};
const phoneSize = { width: 844, height: 390 };
const l = await openLobby(out, part === "phone" ? [] : [phoneSize, { width: 568, height: 320 }, ...(part === "down" ? [phoneSize] : [])], undefined, undefined, part === "silent" || part === "lost" ? ["--autoplay-policy=document-user-activation-required"] : []);
const { tv, pads, errors } = l;
const put = (p: any, x: number, y: number): void => void Object.assign(p, { x, y, prevX: x, prevY: y });

/** Screen boxes (px) of a name and a countdown, the badge row and the ring round a downed survivor, from the page's own numbers. */
const boxes = (page: any, slot: number): Promise<any> =>
  page.evaluate((s: number) => {
    const hud = (globalThis as any).__game.scene.getScene("Hud");
    const m = hud.model;
    const split = m.split?.layout.count > 0 ? m.split : null;
    const at = { x: 0, y: 0 };
    let ppm = m.camZoom;
    if (split) {
      split.project(split.x[s], split.y[s], at, s);
      ppm = split.ppm;
    } else for (let i = 0; i < m.downedCount; i++) if (m.downedSlot[i] === s) Object.assign(at, { x: (m.downed[i * 3] - m.camX) * ppm, y: (m.downed[i * 3 + 1] + 0.75 - m.camY) * ppm });
    const tag = hud.tvHud?.tagAt[s]; // the TV's own names (part B); a phone's
    const n = tag ? { x: tag.x, y: tag.y, width: 2 * tag.halfW, height: 2 * tag.halfH, visible: tag.on, text: hud.tvHud.tags[s].name.text } : hud.names[s];
    const name = { top: n.y - n.height / 2, bottom: n.y + n.height / 2, left: n.x - n.width / 2, right: n.x + n.width / 2 };
    const over = (cx: number, top: number, bottom: number, half: number): number => Math.min(name.right, cx + half) > Math.max(name.left, cx - half) ? Math.min(name.bottom, bottom) - Math.max(name.top, top) : -1;
    return { shown: n.visible, text: n.text, ppm, bodyY: at.y, name, overBadge: over(at.x, at.y - 1.81 * ppm, at.y - 1.25 * ppm, 0.28 * ppm), overRing: over(at.x, at.y - 0.7 * ppm, at.y + 0.7 * ppm, 0.7 * ppm), inScreen: name.top >= 0 };
  }, slot);

const cdp = await tv.context().newCDPSession(tv);
/** Reads the page without a gesture. */
const look = async (js: string): Promise<any> => (await cdp.send("Runtime.evaluate", { expression: js, userGesture: false, awaitPromise: true, returnByValue: true })).result.value;
const SOUND = `(async () => ({ running: (await import("/src/audio/placeholderSfx.ts")).audioContextIfRunning() !== null, note: document.querySelector('[data-testid="sound-note"], [data-testid="tv-sound"]')?.textContent ?? "" }))()`;
/** The TV as switched on now: no gesture of the old page counts. */
const openAgain = async (): Promise<void> => {
  const url = tv.url();
  await tv.goto("about:blank");
  await tv.goto(url);
  for (let i = 0; i < 60 && (await look(`globalThis.__game?.scene.getScene("Game")?.splitCams != null`)) !== true; i++) await tv.waitForTimeout(500);
  await tv.waitForTimeout(3000);
};
const shoot = async (name: string): Promise<void> => {
  notes[name] = await look(SOUND);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${out}/${name}.png`, Buffer.from(data, "base64"));
};

try {
  if (part === "silent" || part === "lost") {
    if (part === "lost") process.env.DEV_NO_WAVES = "1";
    const w = await startRun(tv, pads, l.room(l.code));
    await openAgain();
    await shoot(`${part}-run`);
    if (part === "silent") {
      w.waves.number = 10;
      w.debug.bossWaves = [];
      w.debug.godMode = true;
      for (const p of pads) await p.touch(9, await p.box("ctl-ready")).then(() => p.touch(9, null));
      await until("wave", () => w.run.phase === "wave");
      w.waves.number = 10;
      skipWave(w);
      await until("vote", () => w.run.phase === "vote");
      await tv.waitForTimeout(2000);
      await shoot("silent-vote");
      for (const p of pads) await p.page.getByRole("button", { name: /extract/i }).first().tap();
      for (let i = 0; i < 80 && (await look(`document.querySelector('[data-testid="run-rewards"]') !== null`)) !== true; i++) await tv.waitForTimeout(500);
      await tv.waitForTimeout(500);
      await shoot("silent-results");
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 100, y: 300 }] });
      await tv.waitForTimeout(300);
      notes["finger down"] = await look(SOUND);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await tv.waitForTimeout(300);
      notes["finger up"] = await look(SOUND);
    } else {
      const panel = `(() => ({ line: document.querySelector("#link-panel-text, .link-paused p")?.textContent ?? "", leave: document.querySelector(".link-leave") !== null }))()`;
      for (const p of pads) await p.page.context().setOffline(true);
      for (const p of pads) await p.page.close();
      await until("paused", () => l.room(l.code).state.frozen, 30_000);
      await tv.waitForTimeout(700);
      notes.paused = await look(panel);
      await shoot("lost-paused");
      await tv.context().setOffline(true);
      for (let i = 0; i < 30 && !/reconnecting/.test((await look(panel)).line); i++) await tv.waitForTimeout(300);
      notes["line cut"] = await look(panel);
      await shoot("lost-cut");
      await tv.context().setOffline(false);
      for (let i = 0; i < 60 && /reconnecting/.test((await look(panel)).line); i++) await tv.waitForTimeout(500);
      notes["line back"] = await look(panel);
    }
  } else if (part === "down") {
    const w = await startRun(tv, pads, l.room(l.code));
    const [a, b, c] = [0, 1, 2].map((i) => w.players.get(`p${i}`)!) as [any, any, any];
    downPlayer(w, b);
    for (const [name, at] of Object.entries({ open: [[22, 15], [24, 15], [27, 15]], "top edge": [[22, 3], [24, 0.6], [27, 2]], "two views": [[4, 5], [43, 27], [40, 25]], "two views, top": [[4, 26], [43, 0.7], [40, 3]] } as Record<string, [number, number][]>)) {
      const hold = setInterval(() => {
        [a, b, c].forEach((p, i) => put(p, ...at[i]!));
        Object.assign(b, { status: "downed", hp: 0, downedTicksLeft: 280, reviveTicks: 20 });
      }, 20);
      await tv.waitForTimeout(3500);
      notes[name] = await boxes(tv, 1);
      await tv.screenshot({ path: `${out}/down-${name.replace(/\W+/g, "-")}.png` });
      clearInterval(hold);
    }
  } else if (part === "phone") {
    process.env.DEV_NO_WAVES = "1";
    const host = await l.open("Host", "/", { viewport: phoneSize, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await host.waitForSelector("#start-name", { timeout: 60_000 });
    await host.fill("#start-name", "Host");
    await host.getByRole("button", { name: "Create game" }).tap();
    await host.waitForSelector(".lobby__code", { timeout: 20_000 });
    const code = ((await host.locator(".lobby__code").textContent()) as string).trim();
    const guest = await l.phone("Maximiliane", code, phoneSize);
    const room = l.room(code);
    for (const p of [host, guest.page]) await p.getByRole("button", { name: "Ready", exact: true }).tap();
    await until("ready", () => [...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready === true));
    await host.getByRole("button", { name: /start/i }).first().tap();
    await until("the run", () => room.controller?.world.run.phase === "build", 30_000);
    const w = room.controller!.world;
    await host.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Hud")?.model?.camZoom > 0, null, { timeout: 40_000 });
    downPlayer(w, w.players.get("p1")!);
    for (const [name, y] of [["open", 15], ["top edge", 0.6]] as const) {
      const hold = setInterval(() => {
        put(w.players.get("p0")!, 22, y + 1);
        put(w.players.get("p1")!, 24, y);
        Object.assign(w.players.get("p1")!, { status: "downed", hp: 0, downedTicksLeft: 280, reviveTicks: 20 });
      }, 20);
      await host.waitForTimeout(3500);
      notes[name] = await boxes(host, 1);
      await host.screenshot({ path: `${out}/phone-${name.replace(" ", "-")}.png` });
      clearInterval(hold);
    }
  } else if (part === "room") {
    await startRun(tv, pads, l.room(l.code));
    const other = pads[1]!;
    const line = (): Promise<string> => other.page.locator('[data-testid="ctl-wave"]').textContent();
    notes.before = await line();
    await pads[0]!.touch(9, await pads[0]!.box("ctl-menu")).then(() => pads[0]!.touch(9, null));
    await pads[0]!.page.getByRole("button", { name: /leave/i }).first().tap();
    await pads[0]!.page.waitForTimeout(300);
    await pads[0]!.page.getByRole("button", { name: /leave/i }).last().tap();
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      const t = await line();
      if (seen.at(-1) !== t) {
        seen.push(t);
        await other.page.screenshot({ path: `${out}/room-${seen.length}.png` });
      }
      await other.page.waitForTimeout(200);
    }
    notes.said = seen;
    await tv.screenshot({ path: `${out}/room-tv.png` });
  } else {
    if (part === "film-narrow") await tv.setViewportSize({ width: 1024, height: 768 });
    const w = await startRun(tv, pads, l.room(l.code));
    w.debug.bossWaves = [];
    w.debug.godMode = true;
    const at = part !== "film-split" ? [[9, 12], [38, 19]] : [[3, 4], [45, 28]];
    const hold = setInterval(() => {
      if (w.run.phase !== "extract") [0, 1].forEach((i) => put(w.players.get(`p${i}`)!, at[i]![0]!, at[i]![1]!));
    }, 20);
    w.waves.number = 10;
    for (const p of pads) await p.touch(9, await p.box("ctl-ready")).then(() => p.touch(9, null));
    await until("wave", () => w.run.phase === "wave");
    w.waves.number = 10;
    skipWave(w);
    await until("vote", () => w.run.phase === "vote");
    await tv.waitForTimeout(3000);
    await tv.screenshot({ path: `${out}/${part}-vote.png` });
    await tv.evaluate(() => {
      const g = (globalThis as any).__game;
      const s = g.scene.getScene("Game");
      const log: unknown[] = ((globalThis as any).__log = []);
      g.events.on("poststep", () => {
        if (log.length > 400) return;
        const c = s.cameras.main;
        log.push({ t: Math.round(performance.now()), film: s.hudModel.cinemaOn, views: s.splitCams.map.layout.count, zoom: +c.zoom.toFixed(2), x: +c.midPoint.x.toFixed(2), y: +c.midPoint.y.toFixed(2), black: +s.hudModel.cinemaFadeAlpha.toFixed(2) });
      });
    });
    for (const p of pads) await p.page.getByRole("button", { name: /extract/i }).first().tap();
    await until("film", () => w.run.phase === "extract");
    await tv.waitForTimeout(250);
    await tv.screenshot({ path: `${out}/${part}-start.png` });
    await tv.waitForTimeout(2500);
    const log = (await tv.evaluate(() => (globalThis as any).__log)) as any[];
    const first = log.findIndex((f) => f.film);
    notes.frames = log.slice(Math.max(0, first - 2), first + 16).map((f) => ({ ...f, t: f.t - log[first].t }));
    clearInterval(hold);
  }
} catch (e) {
  errors.push(String(e).slice(0, 600));
  await tv.screenshot({ path: `${out}/${part}-failed.png` });
}
console.log(JSON.stringify({ part, notes, errors }));
await l.close();
process.exit(errors.length > 0 ? 1 : 0);
