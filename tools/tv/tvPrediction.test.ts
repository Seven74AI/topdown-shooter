import { C2S, downPlayer, isGrabbed, killZombie, knockPlayerDir, placeBuilding, slowPlayer, spawnZombie } from "@topdown/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sleep, startTvRig, until, type Line, type TvRig } from "./tvRig";

/** Story 16.4 (AC 8, 9): the TV moves every phone's survivor itself, on real servers and lagged lines, and ends where the server has them. */
let rig: TvRig | null = null;
afterEach(async () => {
  await rig?.stop();
  rig = null;
  vi.unstubAllEnvs();
});
const start = async (phones: number, line: Line, waves = false): Promise<TvRig> => {
  if (!waves) vi.stubEnv("DEV_NO_WAVES", "1");
  return (rig = await startTvRig(phones, line));
};
const LINES: readonly Line[] = [
  { rttMs: 0, jitterMs: 0, lossPct: 0 },
  { rttMs: 50, jitterMs: 10, lossPct: 0 },
  { rttMs: 150, jitterMs: 20, lossPct: 1 },
];
const FAST = LINES[1]!;
const gap = (r: TvRig, slot: number): number => Math.hypot(r.truth(slot).x - r.drawn(slot).x, r.truth(slot).y - r.drawn(slot).y);
const letGo = (r: TvRig): void => r.phones.forEach((p) => Object.assign(p.stick, { moveX: 0, moveY: 0, fire: false }));
/** Everyone let go: the drawn survivors come to rest on the server's. */
const settle = async (r: TvRig): Promise<void> => {
  letGo(r);
  await until("the drawn survivors at rest on the server's", () => r.phones.every((p) => gap(r, p.slot) < 0.02), 4000);
};

describe("Story 16.4: the TV plays the phones' inputs", () => {
  it.each(LINES)("four survivors walk, fire, are pushed by a wall, knocked and slowed on $rttMs ms with $lossPct % loss", async (line) => {
    const r = await start(4, line);
    const w = r.world();
    // a wall beside the first one to run into
    const p0 = r.truth(0);
    const side = [2, 3, 4, -3, -4].find((dx) => placeBuilding(w, "p0", { type: "wood_barricade", gx: Math.round(p0.x * 2) + dx * 2, gy: Math.round(p0.y * 2) - 1, rot: 1 }).ok);
    expect(side).toBeDefined();
    // the first one runs into it: it stops them on the server, and the TV doesn't draw them inside or past it
    const from0 = p0.x;
    let deepest = 0;
    const way = Math.sign(side!);
    r.onFrame = () => (deepest = Math.max(deepest, (r.drawn(0).x - from0) * way));
    r.phones[0]!.stick.moveX = way;
    await sleep(1400); // 6 m without it
    const stopped = (p0.x - from0) * way;
    expect(stopped).toBeLessThan(Math.abs(side!) + 0.5);
    expect(p0.x).toBeCloseTo(r.drawn(0).x, 1);
    expect(deepest).toBeLessThan(stopped + 0.1);
    r.phones[0]!.stick.moveX = 0;
    let slowed = 0;
    let knocked = 0;
    r.onFrame = () => {
      if (r.survivor(1).predictor.knockTicks > 0) knocked++;
      if (r.survivor(2).predictor.slowTicksLeft > 0) slowed++;
    };
    const from = r.phones.map((p) => ({ x: r.truth(p.slot).x, y: r.truth(p.slot).y, walked: 0 }));
    const last = from.map((f) => ({ ...f }));
    r.phones.forEach((p) => {
      p.onStep = (n) => {
        if (n % 12 === 0) {
          const a = (n * 0.7 + p.slot * 1.9) % (2 * Math.PI);
          Object.assign(p.stick, { moveX: Math.cos(a), moveY: Math.sin(a), aimX: Math.cos(a), aimY: Math.sin(a), fire: n % 24 === 0 });
        }
        const t = r.truth(p.slot);
        const l = last[p.slot]!;
        l.walked += Math.hypot(t.x - l.x, t.y - l.y);
        l.x = t.x;
        l.y = t.y;
      };
    });
    await sleep(1500);
    knockPlayerDir(r.truth(1), 1, 0, 2, 0.4);
    slowPlayer(r.truth(2), 50, 20);
    await sleep(2500);
    r.phones.forEach((p) => (p.onStep = null));
    await settle(r);
    for (const l of last) expect(l.walked).toBeGreaterThan(4);
    // played ahead of its inputs (no correction to count, see "a knock while the phone's line stalls"), or slid in as a correction
    expect(knocked + r.survivor(1).predictor.stats.knockSlides).toBeGreaterThan(0);
    expect(slowed).toBeGreaterThan(20); // 20 ticks are 60 frames
    // nobody jumped, unless a line stalled (200 ms and more behind: they may be over 1 m further on); what was drawn at once was really fired
    const tvStalls = r.lines[0]!.stats().stallsDown;
    if (line.lossPct === 0) expect(tvStalls).toBe(0);
    for (const p of r.phones) expect(r.survivor(p.slot).predictor.stats.snaps).toBeLessThanOrEqual(tvStalls + r.lines[p.slot + 1]!.stats().stallsUp);
    for (const p of r.phones) {
      const drawn = r.events.filter((e) => e.type === "weapon.fired" && e.playerId === p.id).length;
      expect(drawn).toBeGreaterThan(2);
      expect(r.survivor(p.slot).fireClock.shotsFired - r.survivor(p.slot).fireClock.shotsAcked).toBeLessThanOrEqual(1);
    }
  });

  it("a knock while the phone's line stalls: the TV hears of it before the inputs it acts on, slides with nothing to correct, and stops with the server", async () => {
    const r = await start(1, FAST);
    const p = r.phones[0]!;
    await sleep(400);
    p.silent = true;
    await sleep(300); // everything sent is played and answered
    const from = r.drawn(0).x;
    knockPlayerDir(r.truth(0), 1, 0, 2, 0.4);
    await until("the TV knows", () => r.survivor(0).predictor.knockTicks > 0);
    let most = 0;
    let x = r.drawn(0).x;
    r.onFrame = () => {
      most = Math.max(most, Math.abs(r.drawn(0).x - x));
      x = r.drawn(0).x;
    };
    p.silent = false;
    await until("the slide", () => r.truth(0).knockTicks === 0);
    await settle(r);
    const { knockSlides, snaps } = r.survivor(0).predictor.stats;
    expect(r.drawn(0).x - from).toBeGreaterThan(1);
    expect(snaps).toBe(0);
    expect(most).toBeLessThan(0.6); // a slide, not a jump
    expect(knockSlides).toBe(0); // it counts corrections, and there was none to make
  });

  it("a Grabber's hold: the survivor stands in its arms on the TV and walks on after", async () => {
    const r = await start(2, FAST, true);
    const w = r.world();
    w.debug.godMode = true;
    for (const x of r.phones) x.room.send(C2S.BUILD_SET_READY, { ready: true });
    await until("the wave", () => r.server.state.phase === "wave");
    w.waves.paused = true;
    const p = r.truth(0);
    r.truth(1).x += 6;
    const z = spawnZombie(w, "grabber", p.x, p.y - 0.9, true);
    w.zombies.hp[z] = 1e6;
    await until("the hold", () => isGrabbed(p), 6000);
    r.phones[0]!.stick.moveX = 1;
    await until("the hold on the TV", () => isGrabbed(r.survivor(0).predictor.me!), 1000);
    await sleep(300);
    expect(gap(r, 0)).toBeLessThan(0.05);
    const snaps = r.survivor(0).predictor.stats.snaps;
    killZombie(w, z, "p1", "pistol");
    await until("free again", () => !isGrabbed(p), 6000);
    const x = p.x;
    await sleep(600);
    expect(p.x - x).toBeGreaterThan(1);
    expect(r.survivor(0).predictor.stats.snaps).toBe(snaps);
    await settle(r);
  });

  it("a downed survivor lies where the server has them", async () => {
    const r = await start(2, FAST);
    r.phones[0]!.stick.moveX = 1;
    await sleep(500);
    downPlayer(r.world(), r.truth(0));
    await until("down on the TV", () => r.drawn(0).status === "downed");
    await settle(r);
    expect(r.truth(0).status).toBe("downed");
  });

  it("a frozen fight: nothing moves on the TV, no input from before or during it is played after, and it goes on in step", async () => {
    const r = await start(2, FAST);
    r.server.holdS = 30;
    r.phones[0]!.stick.moveX = 1;
    await sleep(600);
    const cutAt = r.server.clients.find((c) => c.sessionId === r.tv.sessionId)!;
    (cutAt.ref as unknown as { terminate(): void }).terminate(); // the TV's line drops for a moment: the World waits, then 3-2-1
    await until("the freeze on the TV", () => r.host.roomFrozen);
    await sleep(400);
    const drawn = r.drawn(0).x;
    r.phones[0]!.stick.moveX = -1;
    await sleep(800);
    expect(r.host.roomFrozen).toBe(true);
    expect(Math.abs(r.drawn(0).x - drawn)).toBeLessThan(0.02);
    expect(r.survivor(0).queued).toBe(0);
    const x = r.truth(0).x;
    await until("the resume", () => !r.host.roomFrozen, 6000);
    let most = 0;
    r.onFrame = () => (most = Math.max(most, r.drawn(0).x - drawn));
    await sleep(700);
    expect(r.truth(0).x).toBeLessThan(x - 1); // they go the new way …
    expect(most).toBeLessThan(0.3); // … and were never drawn going on the old one
    await settle(r);
    expect(r.survivor(0).predictor.stats.snaps).toBe(0);
  });

  it.each(["steady", "a new seat", "a freeze", "a stall"] as const)("fire held by four through %s: the TV draws each shot of the server once", async (mishap) => {
    const r = await start(4, FAST);
    r.server.holdS = 30;
    const server = r.phones.map(() => 0);
    r.phones.forEach((p, i) => {
      const s = r.survivor(p.slot);
      const heard = s.serverShot.bind(s);
      s.serverShot = (tick, e) => {
        server[i] = server[i]! + 1;
        heard(tick, e);
      };
      Object.assign(p.stick, { aimX: 1, aimY: 0, fire: true });
    });
    await sleep(1700);
    if (mishap === "a new seat") for (const p of r.phones) r.survivor(p.slot).reset();
    if (mishap === "a stall") for (const end = performance.now() + 450; performance.now() < end; );
    if (mishap === "a freeze") {
      (r.server.clients.find((c) => c.sessionId === r.tv.sessionId)!.ref as unknown as { terminate(): void }).terminate();
      await until("the freeze on the TV", () => r.host.roomFrozen);
      await until("the resume", () => !r.host.roomFrozen, 8000);
    }
    await sleep(3000);
    letGo(r);
    await sleep(900);
    for (const [i, p] of r.phones.entries()) {
      const drawn = r.events.filter((e) => e.type === "weapon.fired" && e.playerId === p.id).length;
      expect(server[i]).toBeGreaterThan(7);
      expect(Math.abs(drawn - server[i]!), `${p.id}: drawn ${drawn}, server ${server[i]}`).toBeLessThanOrEqual(1);
    }
  });

  it("a phone that goes silent: its survivor stands where the server has it, its cone goes out, and it walks on after", async () => {
    const r = await start(2, FAST);
    Object.assign(r.truth(0).loadout.slots[0]!, { weapon: "flamethrower", ammo: 80 });
    const phone = r.phones[0]!;
    await until("the flamethrower on the TV", () => r.survivor(0).gate?.weapon0 === "flamethrower");
    Object.assign(phone.stick, { moveX: 1, aimX: 1, fire: true });
    await until("the cone", () => r.host.flames.flaming("p0") !== "", 2000);
    phone.silent = true;
    await until("the cone out", () => r.host.flames.flaming("p0") === "", 700);
    await sleep(300);
    expect(gap(r, 0)).toBeLessThan(0.02);
    const x = r.drawn(0).x;
    await sleep(400);
    expect(r.drawn(0).x).toBeCloseTo(x, 3);
    Object.assign(phone.stick, { moveX: -1, fire: false });
    phone.silent = false;
    await sleep(600);
    expect(r.drawn(0).x).toBeLessThan(x - 1);
    await settle(r);
    expect(r.survivor(0).predictor.stats.snaps).toBe(0);
  });

  it("a phone lost while the TV is away: its body leaves the World during the freeze and the TV; the other plays on, and it comes back in step", async () => {
    const r = await start(2, FAST);
    r.server.holdS = 60;
    Object.assign(r.phones[0]!.stick, { aimX: 1, fire: true });
    Object.assign(r.phones[1]!.stick, { moveX: 1, aimX: 1, fire: true });
    await sleep(800);
    const lost = r.phones[1]!;
    const cut = (sessionId: string): void => (r.server.clients.find((c) => c.sessionId === sessionId)!.ref as unknown as { terminate(): void }).terminate();
    lost.room.reconnection.minUptime = 0;
    lost.room.reconnection.minDelay = lost.room.reconnection.maxDelay = 7000;
    lost.silent = true;
    cut(r.tv.sessionId);
    cut(lost.room.sessionId);
    await until("the freeze on the TV", () => r.host.roomFrozen);
    await until("the body gone while frozen", () => (r.tv.state.players.get("p1")?.heldUntilTick ?? 0) > 0, 5000);
    await until("the resume", () => !r.host.roomFrozen, 8000);
    await sleep(400);
    expect(r.survivor(1).ready).toBe(false);
    expect(r.host.flames.flaming("p1")).toBe("");
    const from = r.events.length;
    await sleep(1200);
    const fired = (id: string): number => r.events.slice(from).filter((e) => e.type === "weapon.fired" && e.playerId === id).length;
    expect(fired("p0")).toBeGreaterThan(1);
    expect(fired("p1")).toBe(0);
    await until("its return", () => r.survivor(1).ready && r.drawn(1) !== undefined, 12_000);
    lost.silent = false;
    lost.stick.moveX = -1;
    const x = r.drawn(1).x;
    await until("it walks", () => Math.abs(r.drawn(1).x - x) > 1, 4000);
    await settle(r);
  });

  it("a phone that comes back with a new page counts from one again and is played on", async () => {
    const r = await start(1, FAST);
    r.phones[0]!.stick.moveX = 1;
    await sleep(600);
    const s = r.survivor(0);
    s.push({ ...r.phones[0]!.stick, seq: 1 }); // a page that starts over
    expect(s.ready).toBe(false);
    await until("played again", () => s.ready);
    await settle(r);
  });
});
