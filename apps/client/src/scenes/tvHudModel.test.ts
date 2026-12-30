import { loadBalance } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { SEAT, clearTvModel, eventName, fillSeat, newTvModel, seatText, sentence, tvWaveBits } from "./tvHudModel";

describe("Story 16.6 part B: what the TV's plates say", () => {
  const body = { hp: 50, maxHp: 100, status: "alive" as const, downedTicksLeft: 0, buildReady: false, vote: 0 as const };
  const seat = { name: "Ana", heldUntilTick: 0, waiting: false };
  const say = (s: Partial<typeof seat>, p: object | undefined, phase: string, grab = 0): string => {
    const out = newTvModel().seats[0]!;
    fillSeat(out, { ...seat, ...s }, p && ({ ...body, ...p } as never), phase, 1000, grab);
    return seatText(out.state, out.secs);
  };
  it("every state of a player", () => {
    expect(say({}, {}, "wave")).toBe("");
    expect(say({}, {}, "build")).toBe("Shopping");
    expect(say({}, { buildReady: true }, "build")).toBe("Ready");
    expect(say({}, {}, "vote")).toBe("Voting…");
    expect(say({}, { vote: 1 }, "vote")).toBe("Extract");
    expect(say({}, { vote: 2 }, "vote")).toBe("Stay");
    expect(say({}, { status: "downed", downedTicksLeft: 341 }, "wave")).toBe("Down 18 s");
    expect(say({}, { status: "out" }, "wave")).toBe("Out this wave");
    expect(say({}, {}, "wave", 3)).toBe("Held 3 s");
    expect(say({ heldUntilTick: 1000 + 102 * 20 }, undefined, "wave")).toBe("Phone lost 1:42");
    expect(say({ waiting: true }, undefined, "wave")).toBe("Joins soon");
  });
  it("Story 17.3: a seat at the TV's own computer says \"Reconnect controller\"", () => {
    expect(seatText(SEAT.LOST, 102, true)).toBe("Reconnect controller"); // no clock: the words fill the plate
    expect(seatText(SEAT.LOST, 0, true)).toBe("Reconnect controller"); // lost on the TV before the server's clock runs
    expect(seatText(SEAT.LOST, 102)).toBe("Phone lost 1:42");
    expect(newTvModel().seats[0]).toMatchObject({ local: false, prompt: "" });
  });
  it("HP, and an empty model once the team is gone", () => {
    const m = newTvModel();
    fillSeat(m.seats[1]!, seat, body as never, "wave", 0, 0);
    expect(m.seats[1]).toMatchObject({ on: true, name: "Ana", hp: 0.5, state: SEAT.FINE });
    m.twist = "Bounty";
    clearTvModel(m);
    expect(m.seats.some((s) => s.on)).toBe(false);
    expect(m.twist).toBe("");
  });
  it("the wave plate and the news", () => {
    const out = { a: "", b: "", amber: false };
    const base = { wave: 7, remaining: 43, buildSecs: -1, endless: false, voting: false, extracting: false };
    const bits = (o: object): string => (tvWaveBits({ ...base, ...o }, out), `${out.a} | ${out.b}${out.amber ? " (amber)" : ""}`);
    expect(bits({})).toBe("WAVE 7 | 43 LEFT");
    expect(bits({ buildSecs: 17 })).toBe("WAVE 8 | IN 17 S (amber)");
    expect(bits({ voting: true, wave: 10 })).toBe("WAVE 10 | EVAC VOTE (amber)");
    expect(bits({ extracting: true, wave: 10 })).toBe("WAVE 10 | EXTRACTION (amber)");
    expect(bits({ endless: true, wave: 13, remaining: 300 })).toBe("ENDLESS 13 | 300 LEFT");
    expect(sentence("Next: DOUBLE EVENT")).toBe("Next: Double event");
    expect(sentence("BOUNTY")).toBe("Bounty");
    const b = loadBalance().events.banners;
    expect([b.car_alarm, b.stampede, b.survivor].map((s) => eventName(s!))).toEqual(["Car alarm", "Stampede", "Survivor"]);
  });
});
