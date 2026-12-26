/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.8: a whole evening on the real pages: `/tv` and two real controller pages (touch only) on one real server with a
 * database. A wave, one down, one out, one gone and back, the vote, the film, Results, Back to lobby, a second run to a wipe,
 * a third saved from a phone, and the server stopping. Pictures of all three pages at each step.
 *   npx tsx tools/tv/tvWholeRun.ts <out folder> [only: comma-separated parts]
 */
import { downPlayer, skipWave, type World } from "@topdown/shared";
import { openPglite } from "../../apps/server/src/db/client";
import { openLobby, startRun, tvCode } from "./pagesRig";
import { until } from "./tvRig";

const [out = "tv-whole", only = "extract,wipe,save,resume,stop"] = process.argv.slice(2);
const parts = new Set(only.split(","));
const l = await openLobby(out, [{ width: 844, height: 390 }, { width: 568, height: 320 }], ["Maximiliane Ottil", "Bo"], openPglite());
const { tv, pads, errors } = l;
const notes: Record<string, unknown> = {};
const look = async (name: string): Promise<void> => {
  await tv.screenshot({ path: `${out}/${name}-tv.png` });
  for (const [i, p] of pads.entries()) await p.page.screenshot({ path: `${out}/${name}-phone${i}.png` });
  notes[name] = await tv.evaluate(() => {
    const g = (globalThis as any).__game.scene.getScene("Game");
    return { views: g?.scene.isActive() ? g.splitCams?.layout.count : null, text: (globalThis as any).document.getElementById("ui").innerText.replace(/\s+/g, " ").slice(0, 200) };
  });
};
const step = async (name: string, go: () => Promise<void>): Promise<void> => {
  try {
    await go();
  } catch (e) {
    errors.push(`${name}: ${String(e).slice(0, 300)}`);
    await look(`failed-${name}`);
  }
};
const body = (w: World, i: number) => w.players.get(`p${i}`)!;
const phase = (p: string, room = l.room(l.code), ms = 15_000): Promise<void> => until(p, () => room.state.phase === p, ms);
const readyUp = async (): Promise<void> => {
  for (const p of pads) await p.touch(9, await p.box("ctl-ready")).then(() => p.touch(9, null));
};

try {
  await look("01-lobby");
  if (parts.has("extract")) {
    const room = l.room(l.code);
    const w = await startRun(tv, pads, room);
    w.debug.bossWaves = [];
    Object.assign(body(w, 0), { x: 24, prevX: 24, y: 15, prevY: 15 });
    Object.assign(body(w, 1), { x: 26, prevX: 26, y: 15, prevY: 15 });
    await readyUp();
    await phase("wave");
    w.debug.godMode = true;
    await tv.waitForTimeout(1500);
    await look("02-wave");
    await step("revive", async () => {
      downPlayer(w, body(w, 1));
      Object.assign(body(w, 0), { x: body(w, 1).x + 0.6, prevX: body(w, 1).x + 0.6, y: body(w, 1).y, prevY: body(w, 1).y });
      await tv.waitForTimeout(1000);
      await look("03-down-being-revived");
      await until("revived", () => body(w, 1).status === "alive", 15_000);
    });
    await step("out", async () => {
      downPlayer(w, body(w, 1));
      body(w, 1).status = "out";
      await tv.waitForTimeout(1500);
      await look("04-one-out");
      skipWave(w);
      await phase("build");
      await tv.waitForTimeout(1500);
      await look("05-back-in-build");
    });
    await step("dropped", async () => {
      await pads[1]!.page.context().setOffline(true);
      for (const c of room.clients) if (room.members.get(c.sessionId)?.playerId === "p1") (c.ref as any).terminate();
      await tv.waitForTimeout(4500);
      await look("06-one-dropped");
      await pads[1]!.page.context().setOffline(false);
      await until("back", () => room.holds.size === 0, 30_000);
      await tv.waitForTimeout(1500);
      await look("07-back");
    });
    await readyUp();
    await phase("wave");
    w.waves.number = 10;
    skipWave(w);
    await phase("vote");
    await tv.waitForTimeout(1200);
    await look("08-vote");
    await pads[0]!.page.getByRole("button", { name: /extract/i }).first().tap();
    await tv.waitForTimeout(700);
    await look("09-one-voted");
    await pads[1]!.page.getByRole("button", { name: /extract/i }).first().tap();
    await phase("extract");
    for (const [i, ms] of [800, 3500, 4000, 4000].entries()) {
      await tv.waitForTimeout(ms);
      await look(`10-film-${i}`);
    }
    await phase("results", room, 30_000);
    await tv.waitForTimeout(3000);
    await look("11-results");
    await pads[0]!.page.getByRole("button", { name: /back to lobby/i }).first().tap();
    await phase("lobby");
    await tv.waitForTimeout(1500);
    await look("12-lobby-again");
  }
  if (parts.has("wipe")) {
    const room = l.room(l.code);
    const w = await startRun(tv, pads, room);
    await readyUp();
    await phase("wave");
    for (const i of [0, 1]) downPlayer(w, body(w, i));
    await phase("results");
    await tv.waitForTimeout(3000);
    await look("13-wiped");
    await pads[1]!.page.getByRole("button", { name: /back to lobby/i }).first().tap();
    await phase("lobby");
    await tv.waitForTimeout(1000);
  }
  if (parts.has("save")) {
    const room = l.room(l.code);
    const w = await startRun(tv, pads, room);
    await readyUp();
    await phase("wave");
    skipWave(w);
    await phase("build");
    await tv.waitForTimeout(700);
    await pads[0]!.touch(9, await pads[0]!.box("ctl-menu")).then(() => pads[0]!.touch(9, null));
    await tv.waitForTimeout(500);
    await look("14-menu");
    await pads[0]!.page.getByRole("button", { name: /save and quit/i }).first().tap();
    await tv.waitForTimeout(500);
    await look("15-save-confirm");
    await pads[0]!.page.getByRole("button", { name: /save/i }).last().tap();
    await tv.waitForTimeout(2500);
    await look("16-saved");
    notes.newCode = await tvCode(tv);
  }
  if (parts.has("resume")) {
    // the second player comes first this time: the host, in the other one's place
    const code = await tvCode(tv);
    const room = l.room(code);
    const [first, second] = [pads[1]!, pads[0]!];
    for (const p of [first, second]) {
      await (await p.page.context().newCDPSession(p.page)).send("Emulation.setSafeAreaInsetsOverride", { insets: { left: 44, right: 44, bottom: 21 } });
      await l.rejoin(p, code);
    }
    const saves = first.page.locator('[data-testid="tv-saves-button"]');
    await saves.waitFor();
    await look("18-lobby-with-saves");
    const seats = () => [...room.members.values()].map((m) => `${m.name}:${m.playerId}`);
    notes.before = seats();
    // three long ones, made up, for the picture
    const long = { names: [0, 1, 2, 3].map((slot) => ({ name: "Maximilian-Alex.", slot })), savedAt: new Date(Date.now() - 86_400_000).toISOString(), expiresAt: "" };
    await first.page.route("**/saved-runs", (r: any) => r.fulfill({ json: ["random", "district_2", "downtown"].map((district, i) => ({ ...long, id: `x${i}`, district, wave: 12 })) }));
    await saves.tap();
    await tv.waitForTimeout(700);
    await look("19-three-long-saves");
    await first.page.locator(".saved-games__resume").first().tap(); // no such run
    await first.page.locator(".tv-saves__note").waitFor();
    await tv.waitForTimeout(300);
    await look("20-refused");
    await first.page.unroute("**/saved-runs");
    await saves.tap();
    await saves.tap();
    await tv.waitForTimeout(700);
    await look("21-the-save");
    await first.page.locator(".saved-games__resume").first().tap();
    await until("resumed", () => room.state.resumeWave === 1);
    await tv.waitForTimeout(700);
    await look("22-resuming");
    notes.after = seats();
    await saves.tap();
    await until("taken back", () => room.state.resumeWave === 0);
    await tv.waitForTimeout(700);
    await look("23-taken-back");
    await saves.tap();
    await tv.waitForTimeout(1200);
    await first.page.locator(".saved-games__resume").first().tap();
    await until("resumed again", () => room.state.resumeWave === 1);
    await tv.waitForTimeout(500);
    const w = await startRun(tv, [first, second], room);
    notes.wave = w.waves.number;
    await look("24-resumed-run");
    await first.page.locator('[data-testid="ctl-ready"]').waitFor();
    for (const p of [first, second]) await p.touch(9, await p.box("ctl-ready")).then(() => p.touch(9, null));
    await phase("wave", room);
    notes.waveNow = w.waves.number;
  }
  if (parts.has("normal")) {
    // a phone game: its phones fetch the city's pictures, the one with the join link before it is in (AC 11, review M1)
    const host = await l.open("Host", "/", { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await host.waitForSelector("#start-name", { timeout: 60_000 });
    await host.fill("#start-name", "Host");
    await host.getByRole("button", { name: "Create game" }).tap();
    await host.waitForSelector(".lobby__code", { timeout: 20_000 });
    const guest = await l.open("Guest", `/j/${((await host.locator(".lobby__code").textContent()) as string).trim()}`, { viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true });
    await guest.waitForSelector("#start-name", { timeout: 60_000 });
    await guest.waitForTimeout(3000);
    const of = (who: string): number => l.pictures.filter((x) => x.startsWith(`${who}:`)).length;
    notes.guestBeforeJoin = of("Guest");
    await guest.fill("#start-name", "Guest");
    await guest.locator('button[type="submit"]').first().tap();
    await guest.waitForSelector(".lobby__leave", { timeout: 20_000 });
    await guest.waitForTimeout(6000);
    Object.assign(notes, { host: of("Host"), guest: of("Guest"), tv: of("tv") });
    await host.screenshot({ path: `${out}/normal-host.png` });
  }
  if (parts.has("stop")) {
    await l.stopServer();
    await tv.waitForTimeout(3000);
    await look("17-server-gone");
  }
} catch (e) {
  errors.push(String(e));
  await look("failed");
}
console.log(JSON.stringify({ notes, controllerPictures: l.pictures.filter((p) => /^(Max|Bo)/.test(p)), errors }, null, 1));
await l.close();
process.exit(errors.length > 0 ? 1 : 0);
