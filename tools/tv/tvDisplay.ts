/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.6 part B: the TV's display in every state of the design page (`docs/art/tv-display`), from the real page and server.
 *   npx tsx tools/tv/tvDisplay.ts <out folder> <1080 | 720 | WxH> [players 1–4] [part: all | fight | news | end]
 * `news`: only the event's sign and the news; `fight`: calm, event, boss, news, downed, out, dropped, dark, build; `end`: vote, pause, get ready, the TV's own line, Results.
 * Each picture comes with what stands under a plate that hasn't given way, and with the smallest text on the screen (page units).
 */
import { BOSS_ATTACK, BOSS_STATE, C2S, EVENT_KINDS, OBJECTIVE_STATE, TWIST_KINDS, changeDecayStage, downPlayer, endSpecialEvent, forceEvent, setForcedBlackout, skipWave, spawnZombie, startBossWarning } from "@topdown/shared";
import { writeFileSync } from "node:fs";
import { until } from "./tvSeatsRig";
import { SCENES, openTvStage } from "./tvStage";

const [out = "tv-display", sizeArg = "1080", nArg = "4", part = "all"] = process.argv.slice(2);
const [w = 0, h = 0] = sizeArg.includes("x") ? sizeArg.split("x").map(Number) : [(Number(sizeArg) * 16) / 9, Number(sizeArg)];
const n = Number(nArg);
const names = ["Maximilian-Alex.", "Bo", "Cy", "Diana"].slice(0, n);
const tag = `${h}-${n}`;
const results: Record<string, unknown> = {};
const shoot = async (p: any, name: string): Promise<void> => {
  await p.addStyleTag({ content: ".dev-gear, .dev-cheats { display: none !important }" }); // a dev build's own
  await p.screenshot({ path: `${out}/${tag}-${name}.png` });
  results[name] = await p.evaluate(() => {
    const g = globalThis as any;
    const u = Math.min(g.innerHeight / 1080, g.innerWidth / 1440);
    let smallest = 1e9;
    let what = "";
    const seen = (px: number, s: string): void => { if (px < smallest) { smallest = px; what = s; } };
    const walk = g.document.createTreeWalker(g.document.body, 4);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const e = t.parentElement;
      if (t.textContent.trim() && e.getClientRects().length > 0 && !["SCRIPT", "STYLE"].includes(e.tagName)) seen(parseFloat(g.getComputedStyle(e).fontSize) / u, t.textContent.trim());
    }
    const hud = g.__game?.scene.getScene("Hud");
    if (hud?.tvHud && hud.scene.isActive() && hud.cameras.main.visible) {
      const k = g.innerWidth / g.__game.canvas.width;
      for (const o of hud.children.list) if (o.type === "Text" && o.visible && o.alpha > 0.05 && o.text !== "") seen((parseFloat(o.style.fontSize) * o.scaleY * k) / u, o.text);
    }
    const game = g.__game?.scene.getScene("Game");
    const ppm = hud?.model?.split?.ppm;
    if (ppm && hud.scene.isActive()) for (const o of game.children.list) if (o.type === "Text" && o.visible && o.alpha > 0.05 && o.text !== "" && o.text !== "$") seen((parseFloat(o.style.fontSize) * o.scaleY * ppm * (g.innerWidth / g.__game.canvas.width)) / u, `world: ${o.text}`);
    const tv = hud?.model?.tv;
    return { news: tv && [tv.event, tv.twist, tv.objective, JSON.stringify(game.host?.world.objective ?? null).slice(0, 160)], smallest: +smallest.toFixed(1), what };
  });
};
const { page, browser, server, world, phones, put, errors } = await openTvStage(out, 1, "diagonal", false, { size: { width: w, height: h }, names, lobby: (p) => shoot(p, "lobby") });
const wait = (ms: number): Promise<void> => page.waitForTimeout(ms);
const fight = part !== "end";
const waveOn = (): void => {
  world.run.phase = "wave";
  world.waves.number = 7;
};
if (fight) {
  put(SCENES["1 view"] as [number, number][]);
  await wait(1500);
  if (part !== "news") await shoot(page, "build");
  waveOn();
  for (let i = 0; i < 30; i++) world.zombies.hp[spawnZombie(world, "walker", 2 + ((i * 7.3) % 44), 2 + ((i * 4.7) % 28), true)] = 1e6;
  world.players.forEach((p, id) => (p.hp = p.maxHp * [1, 0.7, 0.45, 0.2][Number(id.slice(1))]!));
  await wait(4000);
  if (part !== "news") await shoot(page, "wave-1view");
  for (const s of ["2 views", "3 views", "4 views"] as const) {
    if (n < 2 || part === "news") break;
    put(SCENES[s] as [number, number][]);
    await wait(2500);
    await shoot(page, `wave-${s.replace(" ", "")}`);
  }
  put(SCENES["2 views"] as [number, number][]);
  world.twists.byWave.fill(TWIST_KINDS.indexOf("bounty") + 1);
  const objective = setInterval(() => Object.assign(world.objective, { drawn: true, kind: 0, look: 0, wave: 7, state: OBJECTIVE_STATE.WAITING, stateTick: Math.max(0, world.tick - 100), x: 13, y: 16.5 }), 10);
  endSpecialEvent(world, "wave_end");
  world.waves.number = 6; // (it comes in the next wave)
  forceEvent(world, "car_alarm");
  world.waves.number = 7;
  await until("the event", () => world.special.active.kind === EVENT_KINDS.indexOf("car_alarm"), 30_000);
  await wait(1700);
  await shoot(page, "event-sign");
  await wait(4500);
  await shoot(page, "event-news");
  clearInterval(objective);
}
if (part === "all" || part === "fight") {
  endSpecialEvent(world, "wave_end");
  world.twists.byWave.fill(0);
  // the edges: a plate over somebody gives way
  put([[24, 0.7], [27, 1.5], [22, 1], [30, 2]]);
  if (n > 1) downPlayer(world, world.players.get("p1")!);
  await wait(2500);
  await shoot(page, "top-edge-down");
  // (on the open street and out of each other's reach: nobody is revived, or pushed out of a wall, while the picture is taken)
  put([[3, 18], [10, 18], [44, 18], [45, 20]]);
  if (n > 2) world.players.get("p2")!.status = "out";
  await wait(2500);
  if (n > 1 && world.players.get("p1")!.status !== "downed") throw new Error("nobody is down in the picture of who is down");
  await shoot(page, "down-out");
  world.players.forEach((p) => Object.assign(p, { status: "alive", hp: p.maxHp }));
  startBossWarning(world);
  await wait(1500);
  await shoot(page, "boss-arrival");
  put([[21, 1.2], [23, 1.8], [25, 2.2], [27, 2.5]]); // under the banner: it gives way
  world.boss.stateTicks = 0; // (the warning goes on)
  await wait(900);
  if (world.boss.state !== BOSS_STATE.WARNING) throw new Error("the warning is over in its picture");
  await shoot(page, "boss-arrival-top");
  const kind = { v: 0 };
  const hold = setInterval(() => {
    const b = world.boss;
    Object.assign(b, { x: 12, y: 9, state: kind.v === 0 ? BOSS_STATE.WALK : BOSS_STATE.TELEGRAPH, stateTicks: 1, hp: 700, maxHp: 1000, gapTicks: 1e6, number: 1 });
    Object.assign(b.attack, { kind: kind.v, live: kind.v !== 0, startTick: world.tick - 10, hitTick: world.tick + 10, cx: 12, cy: 9, radiusM: 5 });
  }, 10);
  await wait(4500);
  await shoot(page, "boss-walk");
  kind.v = BOSS_ATTACK.SLAM;
  await wait(1000);
  await shoot(page, "boss-slam");
  setForcedBlackout(world, 10);
  put(SCENES["4 views"] as [number, number][]);
  await wait(2500);
  await shoot(page, "boss-dark-4views");
  clearInterval(hold);
  setForcedBlackout(world, 0);
  Object.assign(world.boss, { state: BOSS_STATE.NONE });
  world.run.phase = "build";
  changeDecayStage(world, 3);
  await wait(2500);
  await shoot(page, "build-stage3");
}
if (part === "all" || part === "end") {
  waveOn();
  world.debug.bossWaves = [];
  world.waves.number = 10;
  skipWave(world);
  await until("the vote", () => world.run.phase === "vote", 20_000);
  await wait(2500);
  phones[0]!.send(C2S.EVAC_VOTE, { choice: "extract" });
  await wait(1200);
  await shoot(page, "vote");
  // a phone lost, then every phone
  if (n > 1) {
    (phones[n - 1] as any).reconnection.enabled = false;
    (phones[n - 1] as any).connection.close();
    await wait(2500);
    await shoot(page, "vote-lost");
  }
  const s = server as any;
  world.run.phase = "wave";
  await wait(1500);
  await shoot(page, "lost");
  s.state.frozen = true;
  const frozen = setInterval(() => (s.state.frozen = true), 5);
  await wait(1000);
  await shoot(page, "pause");
  const back = setInterval(() => (s.state.resumeIn = 2), 5);
  await wait(1000);
  await shoot(page, "get-ready");
  clearInterval(back);
  clearInterval(frozen);
  s.state.resumeIn = 0;
  s.state.frozen = false;
  await page.context().setOffline(true);
  for (let i = 0; i < 30 && !(await page.evaluate(() => (globalThis as any).document.querySelector(".link-panel") !== null)); i++) await wait(300);
  await shoot(page, "line-cut");
  await page.context().setOffline(false);
  for (let i = 0; i < 40 && (await page.evaluate(() => (globalThis as any).document.querySelector(".link-panel") !== null)); i++) await wait(500);
  world.players.forEach((p) => Object.assign(p, { earned: 98765 }));
  await wait(1500); // (a tick carries it to the page)
  s.endRun(s.controller, 99);
  await wait(5500);
  await shoot(page, "results");
  results.cut = await page.evaluate(() => [...(globalThis as any).document.querySelectorAll(".rw *")].filter((e: any) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && (globalThis as any).getComputedStyle(e).display !== "inline").map((e: any) => `${e.className}: ${e.textContent}`.slice(0, 80)));
}
writeFileSync(`${out}/${tag}-${part}.json`, JSON.stringify({ results, errors }, null, 1));
console.log(JSON.stringify({ results, errors }, null, 1));
await browser.close();
process.exit(0);
