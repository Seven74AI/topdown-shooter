/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.8: what the real `/tv` page shows of four scripted seats when survivors go out, drop and come back, when a vote is
 * a tie, a Stay or loses a phone, when everyone leaves, and when the server stops in a run. One part a process, each its own
 * folder, so that they can run side by side.
 *   npx tsx tools/tv/tvSurvivors.ts <out folder> <split | vote | tie | leave | stop-build | stop-wave>
 */
import { Client, type Room } from "@colyseus/sdk";
import { BYTES, C2S, INPUT_BYTES, NEUTRAL_INPUT, VIEW_TICK_SCALE, downPlayer, encodeInput, skipWave, type RunStateView, type World } from "@topdown/shared";
import { openPglite } from "../../apps/server/src/db/client";
import { joinOptions, newPlayer } from "../../apps/server/src/test/saveKit";
import { cut } from "../../apps/server/src/test/screenKit";
import { until } from "./tvSeatsRig";
import { openTvLobby, tvCode } from "./tvStage";

const [out = "tv-survivors", part = "split"] = process.argv.slice(2);
const database = openPglite();
const l = await openTvLobby(out, database);
const { tv, errors } = l;
const room = l.room(l.code);
const phones: Room<unknown, RunStateView>[] = [];
const shown: Record<string, unknown> = {};
const look = async (name: string): Promise<void> => {
  await tv.screenshot({ path: `${out}/${part}-${name}.png` });
  shown[name] = await tv.evaluate(() => {
    const g = (globalThis as any).__game.scene.getScene("Game");
    return { views: g?.scene.isActive() ? g.splitCams?.layout.count : null, text: (globalThis as any).document.getElementById("ui").innerText.replace(/\s+/g, " ").slice(0, 260) };
  });
};
const phase = (p: string, ms = 15_000): Promise<void> => until(p, () => room.state.phase === p, ms);
const all = (type: string, m: object): void => phones.forEach((c) => c.connection.isOpen && c.send(type, m));
const ready = async (): Promise<void> => {
  all(C2S.BUILD_SET_READY, { ready: true });
  await phase("wave");
};

try {
  for (const name of ["Ana", "Bo", "Cy", "Di"]) {
    const c = await new Client(l.serverUrl).joinById<RunStateView>(l.code, joinOptions("join", await newPlayer(database, name), { seat: l.seatToken }));
    c.onMessage("*", () => {});
    c.reconnection.enabled = false;
    phones.push(c);
    const input = { ...NEUTRAL_INPUT };
    const bytes = new Uint8Array(INPUT_BYTES);
    setInterval(() => {
      if (!c.connection.isOpen) return;
      input.seq++;
      input.viewTick = c.state.tick * VIEW_TICK_SCALE;
      encodeInput(input, bytes);
      c.sendBytes(BYTES.INPUT, bytes);
    }, 50);
  }
  all(C2S.LOBBY_SET_READY, { ready: true });
  await until("ready", () => [...room.members.values()].length === 4 && [...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready === true));
  phones[0]!.send(C2S.RUN_START, {});
  await until("the run", () => room.controller?.world.run.phase === "build", 20_000);
  const w: World = room.controller!.world;
  w.debug.bossWaves = [];
  await tv.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.splitCams, null, { timeout: 60_000 });
  await ready();
  w.debug.godMode = true;
  const at = [[5, 6], [43, 7], [6, 28], [42, 27]] as const;
  at.forEach(([x, y], i) => Object.assign(w.players.get(`p${i}`)!, { x, y, prevX: x, prevY: y }));
  await tv.waitForTimeout(2500);
  const outNow = async (i: number): Promise<void> => {
    downPlayer(w, w.players.get(`p${i}`)!);
    w.players.get(`p${i}`)!.status = "out";
    await tv.waitForTimeout(2000);
  };
  if (part === "split") {
    await look("4-alive");
    await outNow(3);
    await look("3-alive");
    cut(room, phones[2]! as never); // a line that drops: the seat is held
    await tv.waitForTimeout(5000);
    await look("2-alive-one-dropped");
    await outNow(1);
    await look("1-alive");
    skipWave(w);
    await phase("build");
    at.forEach(([x, y], i) => w.players.get(`p${i}`) && Object.assign(w.players.get(`p${i}`)!, { x, y, prevX: x, prevY: y }));
    await tv.waitForTimeout(2500);
    await look("build-back");
  }
  if (part === "vote") {
    const vote = async (): Promise<void> => {
      if (room.state.phase !== "wave") await ready();
      w.waves.number = 10;
      skipWave(w);
      await phase("vote");
      await tv.waitForTimeout(700);
    };
    await vote();
    cut(room, phones[3]! as never);
    phones[0]!.send(C2S.EVAC_VOTE, { choice: "stay" });
    phones[1]!.send(C2S.EVAC_VOTE, { choice: "stay" });
    await tv.waitForTimeout(700);
    await look("one-dropped-two-stay");
    phones[2]!.send(C2S.EVAC_VOTE, { choice: "extract" });
    await tv.waitForTimeout(450);
    await look("result-stay");
    await until("the vote's end", () => room.state.phase !== "vote");
    shown.afterStay = room.state.phase;
    await tv.waitForTimeout(1500);
    await look("after-stay");
  }
  if (part === "tie") {
    w.waves.number = 10;
    skipWave(w);
    await phase("vote");
    for (const [i, choice] of ["stay", "stay", "extract", "extract"].entries()) phones[i]!.send(C2S.EVAC_VOTE, { choice });
    await tv.waitForTimeout(450);
    await look("result");
    await until("the vote's end", () => room.state.phase !== "vote");
    shown.afterTie = room.state.phase;
    await tv.waitForTimeout(1500);
    await look("film");
  }
  if (part === "leave") {
    skipWave(w);
    await phase("build");
    for (const c of phones) await c.leave(true);
    await tv.waitForTimeout(3000);
    await look("everyone-left");
    shown.newCode = (await tvCode(tv)) !== l.code;
  }
  if (part.startsWith("stop")) {
    if (part === "stop-build") {
      skipWave(w);
      await phase("build");
    }
    await tv.waitForTimeout(500);
    await l.stopServer();
    await tv.waitForTimeout(3000);
    await look("server-gone");
    await tv.waitForTimeout(12_000);
    await look("server-still-gone");
  }
} catch (e) {
  errors.push(String(e));
  await look("failed");
}
console.log(JSON.stringify({ part, shown, errors }, null, 1));
await l.close();
process.exit(errors.length > 0 ? 1 : 0);
