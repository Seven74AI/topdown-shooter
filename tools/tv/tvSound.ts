/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.6: the sound of the real `/tv` page, measured (nobody can listen here).
 *   npx tsx tools/tv/tvSound.ts <out folder> <blocked | allowed | level>
 * `blocked` / `allowed`: the lobby under each autoplay rule: "Click once for sound", and gone after the click.
 * `level`: four seats firing without a pause in a crowd: the loudest sample before and after the limiter, voices per second.
 */
import { Client, type Room } from "@colyseus/sdk";
import { BYTES, C2S, INPUT_BYTES, NEUTRAL_INPUT, VIEW_TICK_SCALE, encodeInput, spawnZombie, type RunStateView } from "@topdown/shared";
import { openPglite } from "../../apps/server/src/db/client";
import { joinOptions, newPlayer } from "../../apps/server/src/test/saveKit";
import { until } from "./tvSeatsRig";
import { openTvLobby } from "./tvStage";

const [out = "tv-sound", part = "level"] = process.argv.slice(2);
const database = openPglite();
const l = await openTvLobby(out, database, [`--autoplay-policy=${part === "blocked" ? "document-user-activation-required" : "no-user-gesture-required"}`]);
const { tv, errors } = l;
const notes: Record<string, unknown> = {};
const state = (): Promise<unknown> => tv.evaluate(async () => {
  const { audioContextIfRunning } = await (globalThis as any).eval('import("/src/audio/placeholderSfx.ts")');
  return { running: audioContextIfRunning() !== null, note: (globalThis as any).document.querySelector('[data-testid="tv-sound"]')?.textContent ?? "" };
});

if (part !== "level") {
  await tv.waitForTimeout(1500);
  notes.before = await state();
  await tv.screenshot({ path: `${out}/${part}-before.png` });
  if (part === "blocked") {
    await tv.mouse.click(640, 700);
    await tv.waitForTimeout(150);
    notes.after150ms = await state();
    await tv.screenshot({ path: `${out}/${part}-after.png` });
  }
} else {
  const room = l.room(l.code);
  const phones: Room<unknown, RunStateView>[] = [];
  let firing = false;
  for (const [i, name] of ["Ana", "Bo", "Cy", "Di"].entries()) {
    const c = await new Client(l.serverUrl).joinById<RunStateView>(l.code, joinOptions("join", await newPlayer(database, name), { seat: l.seatToken }));
    c.onMessage("*", () => {});
    phones.push(c);
    const input = { ...NEUTRAL_INPUT };
    const bytes = new Uint8Array(INPUT_BYTES);
    setInterval(() => {
      input.seq++;
      input.viewTick = c.state.tick * VIEW_TICK_SCALE;
      input.fire = firing;
      input.aimX = Math.cos((i * Math.PI) / 2);
      input.aimY = Math.sin((i * Math.PI) / 2);
      encodeInput(input, bytes);
      c.sendBytes(BYTES.INPUT, bytes);
    }, 50);
  }
  for (const c of phones) c.send(C2S.LOBBY_SET_READY, { ready: true });
  await until("ready", () => room.members.size >= 4 && [...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready === true));
  phones[0]!.send(C2S.RUN_START, {});
  await until("the run", () => room.controller?.world.run.phase === "build", 20_000);
  const w = room.controller!.world;
  w.debug.bossWaves = [];
  await tv.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.splitCams, null, { timeout: 60_000 });
  await tv.waitForTimeout(3000); // the recordings load
  for (const c of phones) c.send(C2S.BUILD_SET_READY, { ready: true });
  await until("the wave", () => room.state.phase === "wave");
  w.debug.godMode = true;
  // two taps on the page's own graph: what goes into the limiter (the buses' sum) and what comes out; each channel, every sample
  await tv.evaluate(async () => {
    const g = globalThis as any;
    const { getBuses } = await g.eval('import("/src/audio/buses.ts")');
    const { voiceStats, activeVoices, VOICE_LIMITS } = await g.eval('import("/src/audio/recordedSfx.ts")');
    const b = getBuses();
    const c = b.master.context;
    const tap = (node: any): { at: any[]; peak: number; over: number; n: number; sum: number } => {
      const split = c.createChannelSplitter(2);
      node.connect(split);
      const at = [0, 1].map((ch) => {
        const a = c.createAnalyser();
        a.fftSize = 32768;
        split.connect(a, ch);
        return a;
      });
      return { at, peak: 0, over: 0, n: 0, sum: 0 };
    };
    const taps = { in: tap(b.master), out: tap(b.out ?? b.master) };
    const buf = new Float32Array(32768);
    const len = Math.floor(c.sampleRate * 0.5);
    g.__m = { taps, voices: { ...voiceStats }, stats: voiceStats, compress: 0, most: 0 };
    g.__v = setInterval(() => {
      let n = 0;
      for (const type of Object.keys(VOICE_LIMITS)) n += activeVoices(type, c.currentTime);
      g.__m.most = Math.max(g.__m.most, n);
    }, 50);
    g.__t = setInterval(() => {
      for (const t of Object.values(taps)) {
        for (const a of t.at) {
          a.getFloatTimeDomainData(buf);
          for (let i = buf.length - len; i < buf.length; i++) {
            const v = Math.abs(buf[i] as number);
            t.peak = Math.max(t.peak, v);
            if (v > 1) t.over++;
            t.sum += v * v;
            t.n++;
          }
        }
      }
      g.__m.compress = Math.min(g.__m.compress, b.limiter?.reduction ?? 0);
    }, 500);
  });
  const read = async (name: string, ms: number): Promise<void> => {
    await tv.evaluate(() => {
      const m = (globalThis as any).__m;
      for (const t of Object.values(m.taps) as any[]) t.peak = t.over = t.n = t.sum = 0;
      m.compress = m.most = 0;
      m.voices = { ...m.stats };
    });
    await tv.waitForTimeout(ms);
    notes[name] = await tv.evaluate((s: number) => {
      const m = (globalThis as any).__m;
      const of = (t: any): object => ({ peak: +t.peak.toFixed(3), samplesOver1: t.over, rms: +Math.sqrt(t.sum / t.n).toFixed(4) });
      return { in: of(m.taps.in), out: of(m.taps.out), limiterDb: +m.compress.toFixed(1), mostVoices: m.most, playedPerS: +((m.stats.played - m.voices.played) / s).toFixed(1), stolenPerS: +((m.stats.stolen - m.voices.stolen) / s).toFixed(1), skippedPerS: +((m.stats.skipped - m.voices.skipped) / s).toFixed(1), views: (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count };
    }, ms / 1000);
  };
  const guns: Record<string, string[]> = { mixed: ["assault_rifle", "shotgun", "smg", "hunting_rifle"], shotguns: ["shotgun", "shotgun", "shotgun", "shotgun"], rifles: ["assault_rifle", "assault_rifle", "assault_rifle", "assault_rifle"] };
  let spots = [[23, 15], [25, 15], [25, 17], [23, 17]];
  let hold = guns.mixed!;
  setInterval(() => {
    let i = 0;
    w.players.forEach((p) => {
      const [x, y] = spots[i]!;
      Object.assign(p, { x, y, prevX: x, prevY: y });
      const s = p.loadout.slots[p.loadout.active]!;
      if (s.weapon !== hold[i]) Object.assign(s, { weapon: hold[i], ammo: 6 });
      i++;
    });
    while (w.zombies.aliveCount < 60) {
      const k = Math.random() * Math.PI * 2;
      const [x, y] = spots[Math.floor(Math.random() * 4)]!;
      spawnZombie(w, "walker", Math.max(1, Math.min(47, x! + Math.cos(k) * 5)), Math.max(1, Math.min(31, y! + Math.sin(k) * 5)), true);
    }
  }, 50);
  await tv.waitForTimeout(1500);
  if (w.zombies.aliveCount < 40) errors.push(`only ${w.zombies.aliveCount} zombies: nothing is measured`);
  await read("horde, nobody fires", 5000);
  firing = true;
  for (const g of ["mixed", "shotguns", "rifles"]) {
    hold = guns[g]!;
    await tv.waitForTimeout(500);
    await read(`4 together, ${g}`, 8000);
  }
  await tv.screenshot({ path: `${out}/level.png` });
  spots = [[5, 6], [43, 6], [5, 26], [43, 26]];
  hold = guns.mixed!;
  await tv.waitForTimeout(3000);
  await read("4 views, mixed", 8000);
  await tv.screenshot({ path: `${out}/level-views.png` });
  // the worst that can come together: everything loud at its voice limit, again and again on the same instant
  firing = false;
  spots = [[23, 15], [25, 15], [25, 17], [23, 17]];
  await tv.waitForTimeout(3000);
  await tv.evaluate(async () => {
    const g = globalThis as any;
    const s = await g.eval('import("/src/audio/placeholderSfx.ts")');
    g.__w = setInterval(() => {
      for (const id of ["p0", "p1", "p2", "p3"]) for (const n of ["weapon_shotgun_fire", "weapon_hunting_rifle_fire"]) s.playTeammateSfxAt(n, id, 24, 16);
      for (const n of g.__loud) s.playSfxAt(n, 24, 16);
    }, 700);
    g.__loud = s.SFX_NAMES.filter((n: string) => /explo|blast|slam|crash|scream|roar|burst|grenade|enrage/.test(n));
  });
  await read("the worst case", 6000);
  notes.loud = await tv.evaluate(() => (globalThis as any).__loud);
}
console.log(JSON.stringify({ part, notes, errors }, null, 1));
await l.close();
process.exit(errors.length > 0 ? 1 : 0);
