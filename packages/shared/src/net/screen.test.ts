import { describe, expect, it } from "vitest";
import { INPUT_BYTES, NEUTRAL_INPUT, quantizeInput, type PlayerInput } from "./input";
import { joinOptionsSchema } from "./messages";
import { FORWARDED_INPUT_BYTES, SCREEN_REPORT_BYTES, decodeForwardedInput, decodeScreenReport, encodeForwardedInput, encodeScreenReport } from "./screen";

const report = (view: number, ack: number, sent: number) => {
  const b = new Uint8Array(SCREEN_REPORT_BYTES);
  encodeScreenReport(view, ack, sent, b);
  const out = { viewTick: 0, ack: 0, sendMs: 0 };
  expect(decodeScreenReport(b, out)).toBe(true);
  return out;
};

describe("Story 16.2: the TV's report", () => {
  it("round-trips the drawn tick, the ack and the send time (low 16 bits)", () => {
    expect(report(123_456, 70_000, 65_540.9)).toEqual({ viewTick: 123_456, ack: 70_000 & 0xffff, sendMs: 4 });
    expect(report(0, 0, 0)).toEqual({ viewTick: 0, ack: 0, sendMs: 0 });
  });

  it("none, NaN and infinite values have no tick to send: none, or the largest", () => {
    expect(report(-1, -1, 99)).toEqual({ viewTick: -1, ack: -1, sendMs: -1 });
    expect(report(Number.NaN, Number.NaN, Number.NaN)).toEqual({ viewTick: -1, ack: -1, sendMs: -1 });
    expect(report(Number.POSITIVE_INFINITY, -1, 0).viewTick).toBe(2 ** 31);
  });

  it("refuses anything that isn't exactly one: length, format, ack flag, a tick over the range, an ack without its flag", () => {
    const out = { viewTick: 7, ack: 7, sendMs: 7 };
    const good = new Uint8Array(SCREEN_REPORT_BYTES);
    encodeScreenReport(100, 5, 5, good);
    const bad = (change: (b: Uint8Array) => void) => {
      const b = good.slice();
      change(b);
      return decodeScreenReport(b, out);
    };
    expect(decodeScreenReport(good.subarray(1), out)).toBe(false);
    expect(decodeScreenReport(new Uint8Array(SCREEN_REPORT_BYTES + 1), out)).toBe(false);
    expect(bad((b) => (b[0] = 2))).toBe(false);
    expect(bad((b) => (b[5] = 2))).toBe(false);
    expect(bad((b) => (b[5] = 0))).toBe(false);
    expect(bad((b) => b.fill(0xff, 1, 5))).toBe(false);
    expect(out).toEqual({ viewTick: 7, ack: 7, sendMs: 7 }); // a refused one writes nothing
  });
});

describe("Story 16.2: a forwarded input", () => {
  it("round-trips the slot and the input exactly as queued", () => {
    const input = { ...NEUTRAL_INPUT, seq: 4_000_000, moveX: 0.5, moveY: -1, aimX: 0.1, aimY: 0.9, fire: true, swap: true, viewTick: 1234 };
    quantizeInput(input, new Uint8Array(INPUT_BYTES)); // as the phone sent it
    const b = new Uint8Array(FORWARDED_INPUT_BYTES);
    encodeForwardedInput(3, input, b, b.subarray(1));
    const out: PlayerInput = { ...NEUTRAL_INPUT };
    expect(decodeForwardedInput(b, out)).toBe(3);
    expect(out).toEqual(input);
    expect(decodeForwardedInput(b.subarray(1), out)).toBe(-1);
  });
});

describe("Story 16.2: the join's role", () => {
  const base = { intent: "create", name: "TV", balanceVersion: "b", mapVersion: "m", netProtocolVersion: 17, guestToken: "a".repeat(32) };
  it("is 'screen' or absent, nothing else", () => {
    expect(joinOptionsSchema.safeParse(base).error?.issues ?? []).toEqual([]);
    expect(joinOptionsSchema.safeParse({ ...base, role: "screen" }).success).toBe(true);
    for (const role of ["player", "", null, 1, true]) expect(joinOptionsSchema.safeParse({ ...base, role }).success).toBe(false);
  });
});
