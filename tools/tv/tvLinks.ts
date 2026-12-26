/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.8 (review): real pages and a real server, parts:
 *   links     the pictures of phone games opened by a join link: a) loaded again during a run, b) a late join by link,
 *             c) a dead link then Practice solo, d) a phone that leaves a TV room then plays solo
 *   refusals  why a saved game can't open here, with the longest names, on the smallest phone
 *   film      a phone's line drops during the film and comes back
 *   npx tsx tools/tv/tvLinks.ts <out folder> <part>   (one part at a time: each starts from the lobby)
 */
import { skipWave } from "@topdown/shared";
import { openLobby, startRun } from "./pagesRig";
import { until } from "./tvRig";

const [out = "tv-links", part = "links"] = process.argv.slice(2);
const LONG = "WWWWWWWWWWWWWWWW"; // the most letters a name has, the widest one
const l = await openLobby(out, [{ width: 568, height: 320 }, { width: 844, height: 390 }], ["Ana", "Bo"]);
const { tv, pads, errors } = l;
const notes: Record<string, unknown> = {};
const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

/** Which picture sheets the page has, once they stop loading (12 s at most). */
const sheets = (page: any): Promise<Record<string, string>> =>
  page.evaluate(async () => {
    const at = (p: string): Promise<any> => import(/* @vite-ignore */ p);
    const [city, props, fx] = [await at("/src/render/city/cityMaterialsAtlas.ts"), await at("/src/render/city/streetPropsAtlas.ts"), await at("/src/render/fx/fxAtlases.ts")];
    const now = (): Record<string, string> => ({ city: city.cityMaterialsState(), props: props.streetPropsState(), ...Object.fromEntries(fx.fxFamilies().map((f: string) => [f, fx.fxAtlasState(f)])) });
    for (let i = 0; i < 48 && Object.values(now()).some((s) => s === "loading" || s === "idle"); i++) await new Promise((r) => setTimeout(r, 250));
    return now();
  });
const check = async (name: string, page: any): Promise<void> => {
  const got = await sheets(page);
  const bad = Object.entries(got).filter(([, s]) => s === "failed" || s === "loading" || s === "idle");
  notes[name] = { sheets: Object.keys(got).length, bad };
  if (bad.length > 0) errors.push(`${name}: ${JSON.stringify(bad)}`);
  await page.screenshot({ path: `${out}/${name}.png` });
};
const inGame = (page: any): Promise<unknown> => page.waitForFunction(() => (globalThis as any).__game?.scene.isActive("Game"), null, { timeout: 40_000 });
const joinAs = async (page: any, name: string): Promise<void> => {
  await page.waitForSelector("#start-name", { timeout: 60_000 });
  await page.fill("#start-name", name);
  await page.locator('button[type="submit"]').first().tap();
};

try {
  if (part === "film") {
    const room = l.room(l.code);
    const w = await startRun(tv, pads, room);
    w.debug.bossWaves = [];
    for (const p of pads) await p.touch(9, await p.box("ctl-ready")).then(() => p.touch(9, null));
    await until("wave", () => room.state.phase === "wave");
    w.debug.godMode = true;
    w.waves.number = 10;
    skipWave(w);
    await until("vote", () => room.state.phase === "vote");
    for (const p of pads) await p.page.getByRole("button", { name: /extract/i }).first().tap();
    await until("film", () => room.state.phase === "extract", 15_000);
    await tv.waitForTimeout(500);
    const look = async (name: string): Promise<void> => {
      await tv.screenshot({ path: `${out}/${name}-tv.png` });
      for (const [i, p] of pads.entries()) await p.page.screenshot({ path: `${out}/${name}-phone${i}.png` });
    };
    await pads[1]!.page.context().setOffline(true);
    for (const c of room.clients) if (room.members.get(c.sessionId)?.name === "Bo") (c.ref as any).terminate();
    await tv.waitForTimeout(2000);
    notes.heldInFilm = [room.holds.size, room.state.phase];
    await look("film-dropped");
    await pads[1]!.page.context().setOffline(false);
    await until("back", () => room.holds.size === 0, 20_000);
    notes.backIn = room.state.phase;
    await tv.waitForTimeout(700);
    await look("film-back");
    await until("results", () => room.state.phase === "results", 30_000);
    await tv.waitForTimeout(2500);
    await look("film-results");
  }
  if (part === "links") {
    const host = await l.open("Host", "/", PHONE);
    await host.waitForSelector("#start-name", { timeout: 60_000 });
    await host.fill("#start-name", "Host");
    await host.getByRole("button", { name: "Create game" }).tap();
    await host.waitForSelector(".lobby__code", { timeout: 20_000 });
    const code = ((await host.locator(".lobby__code").textContent()) as string).trim();
    const guest = await l.open("Guest", `/j/${code}`, PHONE);
    await joinAs(guest, "Guest");
    const room = l.room(code);
    await until("two in", () => room.members.size === 2, 20_000);
    for (const p of [host, guest]) await p.getByRole("button", { name: "Ready", exact: true }).tap();
    await until("ready", () => [...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready === true));
    await host.getByRole("button", { name: /start/i }).first().tap();
    for (const p of [host, guest]) await inGame(p);
    await guest.reload();
    if (!(await inGame(guest).then(() => true, () => false))) await joinAs(guest, "Guest").then(() => inGame(guest));
    const late = await l.open("Late", `/j/${code}`, PHONE);
    await joinAs(late, "Late");
    await inGame(late);
    await Promise.all([check("a-loaded-again", guest), check("b-late", late)]);
    for (const p of [host, guest, late]) await p.close();
    const dead = await l.open("Dead", `/j/${code === "KKKK" ? "MMMM" : "KKKK"}`, PHONE);
    await joinAs(dead, "Dead");
    await dead.getByText("Game not found").first().waitFor({ timeout: 10_000 });
    await dead.screenshot({ path: `${out}/c-dead-link.png` });
    await dead.getByRole("button", { name: /practice solo/i }).tap();
    await inGame(dead);
    await check("c-dead-then-solo", dead);
    await dead.close();
    const left = pads[1]!.page;
    await left.getByRole("button", { name: "Leave" }).tap();
    await left.getByRole("button", { name: /practice solo/i }).tap();
    await inGame(left);
    await check("d-left-tv-then-solo", left);
  }
  if (part === "refusals") {
    const room = l.room(l.code) as any;
    const host = [...room.members.values()].find((m: any) => m.playerId === "p0");
    await tv.waitForTimeout(500);
    for (const reason of ["full", "removed"]) {
      room.refuseResume(host, { reason, name: LONG });
      await pads[0]!.page.locator(".tv-saves__note").waitFor();
      await tv.waitForTimeout(400);
      await pads[0]!.page.screenshot({ path: `${out}/refused-${reason}.png` });
      notes[reason] = await pads[0]!.page.locator(".tv-saves__note").evaluate((e: any) => ({ text: e.textContent, cut: e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight, box: e.getBoundingClientRect().toJSON() }));
    }
  }
} catch (e) {
  errors.push(String(e));
  await tv.screenshot({ path: `${out}/failed-tv.png` });
  for (const [i, p] of pads.entries()) await p.page.screenshot({ path: `${out}/failed-phone${i}.png` });
}
console.log(JSON.stringify({ notes, errors }, null, 1));
await l.close();
process.exit(errors.length > 0 ? 1 : 0);
