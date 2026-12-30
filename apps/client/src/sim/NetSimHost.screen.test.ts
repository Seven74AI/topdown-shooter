import { describe, expect, it } from "vitest";
import { BYTES, NET_NONE, NEUTRAL_INPUT, VIEW_TICK_SCALE, decodeScreenReport, loadBalance, spectateTarget, type PlayerInput } from "@topdown/shared";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSession, SCREEN_PLAYER_ID } from "../net/session";
import { NetSimHost } from "./NetSimHost";

/** Story 16.2: the TV's host watches: no body, no input, the camera on the lowest standing slot, one report per step. */
function setup(linkUp = () => true) {
  const room = new FakeRoom(fakeState([fakePlayer(0, { x: 10, y: 10 }), fakePlayer(1, { x: 20, y: 12 })]));
  const sent: { type: number; bytes: Uint8Array }[] = [];
  const target = room as unknown as { sendBytes(type: number, bytes: Uint8Array): void };
  target.sendBytes = (type, bytes) => void sent.push({ type, bytes: bytes.slice() });
  let now = 0;
  const session = new NetSession(room, { playerId: SCREEN_PLAYER_ID, slot: NET_NONE, tickRateHz: 20 }, () => {});
  const host = new NetSimHost({ balance: loadBalance(), session, now: () => now, linkUp });
  /** `n` server ticks, 50 ms each, a frame every 10 ms. */
  const run = (from: number, n: number) => {
    for (let t = from; t < from + n; t++) {
      room.state.tick = t;
      room.patch();
      for (let f = 0; f < 5; f++) {
        now += 10;
        host.update(0.01);
      }
    }
  };
  return { room, host, sent, run };
}

describe("Story 16.2: NetSimHost on the TV", () => {
  it("watches the lowest standing slot, plays nobody, and stays where the last one stood", () => {
    const { host, room, run } = setup();
    run(1, 10);
    const w = host.world;
    expect([...w.players.keys()].sort()).toEqual(["p0", "p1", SCREEN_PLAYER_ID]);
    const tv = w.players.get(SCREEN_PLAYER_ID)!;
    expect(tv.status).toBe("out");
    expect(host.waiting).toBe(true);
    expect(host.isHost).toBe(false);
    expect(spectateTarget(w, SCREEN_PLAYER_ID)?.id).toBe("p0");
    room.state.players.get("p0")!.status = "downed";
    run(11, 5);
    expect(spectateTarget(w, SCREEN_PLAYER_ID)?.id).toBe("p1");
    expect([tv.x, tv.y]).toEqual([20, 12]);
    room.state.players.get("p1")!.status = "downed";
    run(16, 5);
    expect([tv.x, tv.y]).toEqual([20, 12]);
  });

  it("sends no input, only its report: 20 per second, the tick it draws (never past what it has) and the ack", () => {
    const { host, sent, run } = setup();
    host.setLocalInput({ ...NEUTRAL_INPUT, moveX: 1, fire: true });
    run(1, 40); // 2 s
    expect(new Set(sent.map((s) => s.type))).toEqual(new Set([BYTES.SCREEN_REPORT]));
    expect(sent.length).toBeGreaterThanOrEqual(38);
    expect(sent.length).toBeLessThanOrEqual(41);
    const views = sent.map((s) => {
      const out = { viewTick: 0, ack: 0, sendMs: 0 };
      expect(decodeScreenReport(s.bytes, out)).toBe(true);
      return out;
    });
    const last = views.at(-1)!;
    expect(last.ack).toBe(40);
    expect(last.viewTick).toBeGreaterThan(30 * VIEW_TICK_SCALE);
    expect(last.viewTick).toBeLessThanOrEqual(40 * VIEW_TICK_SCALE);
    for (let i = 1; i < views.length; i++) expect(views[i]!.viewTick).toBeGreaterThanOrEqual(views[i - 1]!.viewTick);
  });

  it("reports nothing while its link is down", () => {
    const { sent, run } = setup(() => false);
    run(1, 20);
    expect(sent).toEqual([]);
  });

  /** Story 16.4 / 17.3 / 17.6: a seat's inputs are played by the TV page the moment it sends them; nothing comes back from the server. */
  describe("the seats' inputs", () => {
    const play = (host: NetSimHost, slot: number, input: Partial<PlayerInput>): void => {
      host.playSeat(slot, { ...NEUTRAL_INPUT, ...input });
      host.seatAlpha(slot, 1); // the seat's own step clock (`net/tvSeatRun.ts`): drawn at the end of the step
    };
    const seated = () => {
      const t = setup();
      t.host.setSeatLocal(1, true);
      t.run(1, 6);
      t.host.drainEvents();
      return t;
    };

    it("move and fire the survivor on the TV before the server has said a word, and the server's own shot isn't drawn again", () => {
      const { host, run } = seated();
      play(host, 1, { seq: 1, moveX: 1, aimX: 0, aimY: 1, fire: true });
      run(7, 1);
      const p = host.world.players.get("p1")!;
      expect(p.x).toBeGreaterThan(20);
      expect([p.facingX, p.facingY]).toEqual([0, 1]);
      expect(host.world.players.get("p0")!.x).toBe(10);
      const mine = host.drainEvents().filter((e) => e.type === "weapon.fired");
      expect(mine).toMatchObject([{ playerId: "p1", weapon: "pistol", dirY: expect.closeTo(1, 1) }]);
    });

    it("a seat sends nothing while the World stands still or the helicopter takes them out; a slot nobody sits in is never played", () => {
      const { host, room, run } = seated();
      expect(host.seatSends(1)).toBe(true);
      (room.state as { frozen?: boolean }).frozen = true;
      room.patch();
      expect(host.seatSends(1)).toBe(false);
      (room.state as { frozen?: boolean }).frozen = false;
      (room.state as { phase: string }).phase = "extract";
      room.patch();
      expect(host.seatSends(1)).toBe(false);
      play(host, 0, { seq: 1, moveX: 1, aimX: 1, fire: true }); // slot 0 is not a seat here
      run(7, 2);
      expect(host.world.players.get("p0")!.x).toBe(10);
      expect(host.drainEvents().filter((e) => e.type === "weapon.fired")).toEqual([]);
    });

    it("the room's message 4 (the forwarded input of protocol 20) has no listener any more", () => {
      const { room } = seated();
      expect(room.handlers.has(4)).toBe(false);
    });

    it("light a flame cone, and it goes out when they stop coming", () => {
      const { host, room, run } = setup();
      host.setSeatLocal(1, true);
      const p = room.state.players.get("p1")!;
      Object.assign(p, { weapon0: "flamethrower", ammo0: 80 });
      run(1, 6);
      for (let k = 0; k < 4; k++) {
        play(host, 1, { seq: k + 1, aimX: 1, fire: true });
        run(7 + k, 1);
      }
      expect(host.flames.flaming("p1")).toBe("flamethrower");
      run(11, 6);
      expect(host.flames.flaming("p1")).toBe("");
    });
  });
});
