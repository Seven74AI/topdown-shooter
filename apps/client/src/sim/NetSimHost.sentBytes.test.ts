import { BYTES, NEUTRAL_INPUT, loadBalance, type PlayerInput } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSession } from "../net/session";
import { NetSimHost } from "./NetSimHost";

/**
 * Story 16.3 (AC 12): what a phone in a normal room sends, byte for byte, over 12 s of play: sticks, taps between
 * steps, a throw's aim, a slowed step rate, a long frame and a lost link. The digest was taken from master before the
 * input steps moved to `InputStepper`; it changes only when a phone's wire format or step rule changes on purpose.
 */
const GOLDEN = "b30e8a6326bdff99";

describe("a phone in a normal room sends what it sent before", () => {
  it("the same input bytes in the same order", () => {
    const room = new FakeRoom(fakeState([fakePlayer(0, { x: 10, y: 10 }), fakePlayer(1, { x: 20, y: 10 })]));
    let now = 0;
    let up = true;
    const session = new NetSession(room, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => {});
    const host = new NetSimHost({ balance: loadBalance(), session, now: () => now, linkUp: () => up });
    for (let i = 0; i < 720; i++) {
      now += i === 400 ? 700 : 1000 / 60; // one long frame
      const tick = Math.floor(now / 50);
      if (tick !== room.state.tick) {
        room.state.tick = tick;
        (room.state.players.get("p1") as { inputQueued: number }).inputQueued = i > 200 && i < 320 ? 5 : 0;
        room.patch();
      }
      up = i < 500 || i > 530;
      const a = i / 23;
      const input: PlayerInput = {
        ...NEUTRAL_INPUT,
        moveX: Math.cos(a) * 0.8,
        moveY: Math.sin(a) * 0.8,
        aimX: Math.cos(a * 1.7),
        aimY: Math.sin(a * 1.7),
        fire: i % 90 > 30,
        swap: i % 37 === 0,
        consumable: i % 101 === 5,
        isMouse: i > 600,
      };
      host.setLocalInput(input);
      host.update(i === 400 ? 0.7 : 1 / 60);
    }
    const sent = room.sentOf(`bytes:${BYTES.INPUT}`) as Uint8Array[];
    const inputs = room.inputsSent();
    expect(sent.length).toBeGreaterThan(180); // liveness
    expect(inputs.filter((i) => i.swap).length).toBeGreaterThan(10);
    expect(inputs.filter((i) => i.consumable).length).toBeGreaterThan(3);
    expect(inputs.some((i) => i.viewTick > 0)).toBe(true);
    let h = 0xcbf29ce484222325n; // FNV-1a, 64 bits
    for (const b of sent) for (const x of b) h = BigInt.asUintN(64, (h ^ BigInt(x)) * 0x100000001b3n);
    expect(h.toString(16)).toBe(GOLDEN);
  });
});
