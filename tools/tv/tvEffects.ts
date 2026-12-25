/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.5: the TV's darkness, fog, rain and marks in every view: pictures from the real page with four scripted phones.
 *   npx tsx tools/tv/tvEffects.ts <out folder> views <stage 1–5> [diagonal|straight] [dark|fog]    1 to 4 views
 *   npx tsx tools/tv/tvEffects.ts <out folder> slide <stage> [diagonal|straight] [dark]        two part and meet again, frame by frame
 *   npx tsx tools/tv/tvEffects.ts <out folder> marks <stage> [diagonal|straight] [dark]        a boss, an event, loot, an objective, pings
 *   npx tsx tools/tv/tvEffects.ts <out folder> lost <stage> [diagonal|straight] [dark|fog]    the graphics are lost and come back; then a second run
 *   npx tsx tools/tv/tvEffects.ts <out folder> slow <stage>    a computer too slow for all of it (this container): what the TV does by itself
 */
import { BOSS_ATTACK, BOSS_STATE, C2S, DROP_PHASE, EVENT_KINDS, EVENT_PHASE, LOOT_BAG, OBJECTIVE_STATE, TWIST_KINDS, changeDecayStage, gearBit, setForcedBlackout, spawnZombie } from "@topdown/shared";
import { writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { until } from "./tvRig";
import { SCENES, openTvStage } from "./tvStage";

const [out = "tv-effects", what = "views", stageArg = "5", style = "diagonal", darkArg = ""] = process.argv.slice(2);
const stage = Number(stageArg);
const dark = darkArg === "dark";
const twist = darkArg === "fog"; // a Fog wave, lights on
const { page, browser, server, world, phones, put, errors } = await openTvStage(out, stage, style, dark);
const tag = `${what}-${style}-s${stage}${dark ? "-dark" : twist ? "-fog" : ""}`;
const results: Record<string, unknown> = {};
const views = (): Promise<number> => page.evaluate(() => (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count);
for (let i = 0; i < 40; i++) world.zombies.hp[spawnZombie(world, "walker", 2 + ((i * 7.3) % 44), 2 + ((i * 4.7) % 28), true)] = 1e6;

if (twist) {
  world.run.phase = "wave";
  world.twists.byWave.fill(TWIST_KINDS.indexOf("fog") + 1); // (`current` is worked out from it every tick)
}
if (twist) {
  await page.waitForTimeout(800);
  const on = await page.evaluate(() => { const f = (globalThis as any).__game.scene.getScene("Game").fogView; return f.fog.on && f.alone; });
  if (!on) throw new Error("no fog on the TV: these pictures would show nothing");
}
if (what === "views") {
  for (const [name, at] of Object.entries(SCENES)) {
    put(at as [number, number][]);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${out}/${tag}-${name.replaceAll(" ", "-")}.png` });
    results[name] = await views();
  }
  // a beam of 12 m reaches over the line, into a view of somewhere else or of the same place
  world.players.forEach((p) => (p.gear = gearBit(world.balance, "tactical_flashlight")));
  for (const [name, at] of [["beam over a line", [[5, 15], [5, 17], [42, 15], [42, 17]]], ["beam into the next view", [[15, 15], [15, 16.5], [37, 15], [37, 16.5]]]] as [string, [number, number][]][]) {
    put(at);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${out}/${tag}-${name.replaceAll(" ", "-")}.png` });
    results[name] = await views();
  }
} else if (what === "lost") {
  put(SCENES["4 views"] as [number, number][]);
  const state = () => page.evaluate(() => {
    const g = (globalThis as any).__game;
    const own = g.textures.getTextureKeys().filter((k: string) => k.startsWith("fx_darkness_gl"));
    const px = own.reduce((n: number, k: string) => n + g.textures.get(k).getSourceImage(0).width * g.textures.get(k).getSourceImage(0).height, 0);
    return { views: g.scene.getScene("Game").splitCams.layout.count, own, mb: +((px * 4) / 1e6).toFixed(2), textures: g.textures.getTextureKeys().length };
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${tag}-before.png` });
  results["before"] = await state();
  await page.evaluate(async () => {
    const lose = (globalThis as any).__game.renderer.gl.getExtension("WEBGL_lose_context");
    lose.loseContext();
    await new Promise((r) => setTimeout(r, 600));
    lose.restoreContext();
  });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${tag}-after.png` });
  results["after"] = await state();
  // a second run on the same page
  const s = server as any;
  s.endRun(s.controller, 1);
  await until("the results", () => server.state.phase === "results");
  await page.waitForTimeout(1000);
  phones[0]!.send(C2S.LOBBY_RETURN, {});
  await until("the lobby", () => server.state.phase === "lobby");
  for (const r of phones) r.send(C2S.LOBBY_SET_READY, { ready: true });
  await until("everyone ready again", () => [...server.members.values()].every((m) => server.state.players.get(m.playerId)?.ready === true));
  phones[0]!.send(C2S.RUN_START, {});
  await until("the second run", () => server.controller?.world.run.phase === "build" && server.controller.world !== world, 20_000);
  const again = server.controller!.world;
  again.debug.godMode = true;
  changeDecayStage(again, stage);
  if (dark) setForcedBlackout(again, 10);
  (SCENES["4 views"] as [number, number][]).forEach(([x, y], i) => Object.assign(again.players.get(`p${i}`)!, { x, y, prevX: x, prevY: y }));
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${tag}-second-run.png` });
  results["second run"] = await state();
} else if (what === "slow") {
  put(SCENES["4 views"] as [number, number][]);
  await page.evaluate(() => delete (globalThis as any).__game.scene.getScene("Game").tvQuality.frame); // the real one again
  const t0 = Date.now();
  const steps: unknown[] = [];
  let last = "";
  while (Date.now() - t0 < 40_000) {
    const now = await page.evaluate(() => {
      const g = (globalThis as any).__game.scene.getScene("Game");
      return { step: g.tvQuality.step, straight: g.tvQuality.straight, zoom: g.game.canvas.width };
    });
    if (JSON.stringify(now) !== last) steps.push({ s: Math.round((Date.now() - t0) / 1000), ...now });
    last = JSON.stringify(now);
    if (now.straight) break;
    await page.waitForTimeout(250);
  }
  results["steps"] = steps;
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${tag}-straight.png` });
  await page.mouse.click(1243, 36);
  await page.waitForTimeout(700);
  results["menu"] = await page.locator('[data-testid="tv-too-slow"]').textContent({ timeout: 3000 }).catch(() => "missing");
  results["kept"] = await page.evaluate(() => (globalThis as any).localStorage.getItem("topdown.tv.split"));
  await page.screenshot({ path: `${out}/${tag}-menu.png` });
} else if (what === "marks") {
  const boss = { x: 24, y: 2.5, kind: 0 };
  let extras = true;
  // held there: only what the TV points at counts here
  world.run.phase = "wave"; // a build has no boss; no waves come here
  const hold = setInterval(() => {
    const b = world.boss;
    Object.assign(b, { x: boss.x, y: boss.y, state: boss.kind === 0 ? BOSS_STATE.WALK : BOSS_STATE.TELEGRAPH, stateTicks: 1, hp: 900, maxHp: 1000, gapTicks: 1e6, number: 1 });
    Object.assign(b.attack, { kind: boss.kind, live: boss.kind !== 0, startTick: world.tick - 10, hitTick: world.tick + 10, cx: boss.x, cy: boss.y, radiusM: 5 });
    if (!extras) return;
    Object.assign(world.loot, { state: LOOT_BAG.OUT, x: 25, y: 17, dropTick: world.tick - 200, untilTick: world.tick + 400 });
    Object.assign(world.objective, { kind: 0, look: 0, state: OBJECTIVE_STATE.WAITING, x: 13, y: 16.5 });
    Object.assign(world.objective.drop, { phase: DROP_PHASE.LANDED, wave: 0, x: 36, y: 15, weapon: 0 });
    Object.assign(world.special.active, { kind: EVENT_KINDS.indexOf("supply_drop"), phase: EVENT_PHASE.LANDED, x: 24.5, y: 14 });
  }, 10);
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${tag}-${name.replaceAll(" ", "-")}.png` });
    results[name] = await page.evaluate(() => {
      const g = (globalThis as any).__game.scene;
      return { views: g.getScene("Game").splitCams.layout.count, targets: g.getScene("Game").edgeMarks.n, marks: g.getScene("Hud").markView.drawn, panels: g.getScene("Hud").bossHud.viewPanels.filter((p: any) => p?.visible).length };
    });
  };
  put([[21, 28], [24, 28], [22, 29], [26, 28]]);
  phones.forEach((r, i) => r.send(C2S.PING_SEND, { kind: ["help", "here", "big", "ready"][i] }));
  await shot("1 view");
  for (const name of ["2 views", "3 views", "4 views"] as const) {
    put(SCENES[name] as [number, number][]);
    await page.waitForTimeout(3000); // a phone may ping again
    phones.forEach((r, i) => r.send(C2S.PING_SEND, { kind: ["help", "here", "big", "ready"][i] }));
    await shot(name);
  }
  boss.kind = BOSS_ATTACK.SLAM;
  await shot("4 views attack");
  extras = false;
  put([[9, 9], [39, 9.5], [8, 11], [40, 8]]);
  await page.waitForTimeout(1500);
  // half of it on each side of the line, in the world the left view shows
  Object.assign(boss, await page.evaluate(() => {
    const l = (globalThis as any).__game.scene.getScene("Game").splitCams.layout.views;
    const v = l[0].x < l[1].x ? l[0] : l[1];
    return { x: v.x + (v.poly.maxX + v.poly.cx) / 2 + (v.poly.maxX - v.poly.cx) / 2 - 0.6, y: v.y + v.poly.cy };
  }));
  await shot("boss across a line");
  clearInterval(hold);
} else {
  // Every drawn frame: its size-down picture and how much it differs from the one before (a pop or a black frame stands out).
  await page.evaluate(() => {
    const g = (globalThis as any).__game;
    const small = (globalThis as any).document.createElement("canvas");
    small.width = 320;
    small.height = 180;
    const c = small.getContext("2d", { willReadFrequently: true })!;
    let last: Uint8ClampedArray | null = null;
    const log = ((globalThis as any).__frames = [] as { t: number; n: number; mean: number; diff: number; url: string }[]);
    g.events.on("postrender", () => {
      if (!(globalThis as any).__record) return;
      c.drawImage(g.canvas, 0, 0, 320, 180);
      const d = c.getImageData(0, 0, 320, 180).data;
      let sum = 0;
      let diff = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = d[i]! + d[i + 1]! + d[i + 2]!;
        sum += l;
        if (last) diff += Math.abs(l - (last[i]! + last[i + 1]! + last[i + 2]!));
      }
      last = d;
      const n = (320 * 180 * 3);
      log.push({ t: performance.now(), n: g.scene.getScene("Game").splitCams.layout.count, mean: +(sum / n).toFixed(2), diff: +(diff / n).toFixed(2), url: small.toDataURL("image/jpeg", 0.8) });
    });
  });
  const run = async (name: string, frames: number, act: (i: number) => void): Promise<void> => {
    await page.evaluate(() => ((globalThis as any).__record = true));
    for (let i = 0; i < frames; i++) {
      act(i);
      await page.waitForTimeout(50);
    }
    const log = (await page.evaluate(() => {
      (globalThis as any).__record = false;
      return (globalThis as any).__frames.splice(0);
    })) as { t: number; n: number; mean: number; diff: number; url: string }[];
    results[name] = log.map((f) => `${f.n}:${f.mean}/${f.diff}`).join(" ");
    const at = [...log.keys()].filter((i) => log[i]!.n !== log[i - 1]?.n || i % Math.ceil(log.length / 10) === 0).slice(0, 16);
    const around = [...new Set(at.flatMap((i) => [i - 1, i, i + 1]))].filter((i) => log[i]).slice(0, 30);
    // one sheet, in time order
    const sheet = await page.evaluate(async (urls: string[]) => {
      const s = (globalThis as any).document.createElement("canvas");
      s.width = 5 * 320;
      s.height = Math.ceil(urls.length / 5) * 180;
      const c = s.getContext("2d")!;
      for (const [i, u] of urls.entries()) {
        const img = new (globalThis as any).Image();
        img.src = u;
        await img.decode();
        c.drawImage(img, (i % 5) * 320, Math.floor(i / 5) * 180);
      }
      return s.toDataURL("image/jpeg", 0.85);
    }, around.map((i) => log[i]!.url));
    writeFileSync(`${out}/${tag}-${name}.jpg`, Buffer.from(sheet.slice(sheet.indexOf(",") + 1), "base64"));
  };
  const apart = (d: number): void => put([[24 - d / 2, 15], [24 + d / 2, 15.5], [23 - d / 2, 17], [25 + d / 2, 17]]);
  apart(20);
  await page.waitForTimeout(1500);
  await run("part", 60, (i) => apart(20 + i * 0.35));
  await run("meet", 70, (i) => apart(41 - i * 0.45));
  if (dark) {
    put(SCENES["4 views"] as [number, number][]);
    await page.waitForTimeout(1500);
    await run("lights-on-off", 70, (i) => {
      if (i === 20) setForcedBlackout(world, 100);
      if (i === 45) setForcedBlackout(world, 10);
    });
  }
}
console.log(JSON.stringify({ tag, results, load: loadavg()[0]?.toFixed(1), errors }, null, 1));
await browser.close();
process.exit(0);
