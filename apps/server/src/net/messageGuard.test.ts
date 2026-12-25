import { describe, expect, it } from "vitest";
import { INPUT_BYTES, PING_COOLDOWN_MS, decodeInput, encodeInput, playerInputSchema, NEUTRAL_INPUT, type PlayerInput } from "@topdown/shared";
import { MessageGuard, bytesParser } from "./messageGuard";
import { DROP_LOG_INTERVAL_MS, MAX_GHOST_MESSAGES_PER_S, MAX_HAND_MESSAGES_PER_S, MAX_INPUTS_PER_S, MAX_OTHER_MESSAGES_PER_S, PING_PER_S } from "./limits";

function setup() {
  let now = 0;
  const warns: { obj: Record<string, unknown>; msg: string }[] = [];
  const guard = new MessageGuard<{ sessionId: string }>(
    () => now,
    { warn: (obj, msg) => warns.push({ obj: obj as Record<string, unknown>, msg }) },
  );
  const client = { sessionId: "s1" };
  guard.add(client, "p0");
  return { guard, client, warns, setNow: (t: number) => (now = t) };
}

describe("MessageGuard", () => {
  it("passes valid messages and drops invalid ones", () => {
    const { guard, client, warns } = setup();
    const seen: number[] = [];
    const h = guard.guard(playerInputSchema, (_c, m) => seen.push(m.seq), "input");
    h(client, { ...NEUTRAL_INPUT, seq: 7 });
    h(client, { ...NEUTRAL_INPUT, seq: -1 });
    h(client, { ...NEUTRAL_INPUT, extra: true });
    h(client, "nope");
    expect(seen).toEqual([7]);
    expect(warns).toEqual([
      { obj: { playerId: "p0", reason: "invalid", dropped: 1 }, msg: "client_message_rejected" },
    ]);
    expect(guard.pending(client)?.invalid).toBe(2);
  });

  it("Story 8.11 (F2): the binary input through bytesParser: refused bytes are `invalid`, the 25/s input bucket is unchanged, a rate drop is told", () => {
    const { guard, client, warns } = setup();
    const seen: number[] = [];
    const rateDropped: unknown[] = [];
    const out = { ...NEUTRAL_INPUT };
    const h = guard.guard(bytesParser(decodeInput, out), (_c, m: PlayerInput) => seen.push(m.seq), "input", (_c, m) => rateDropped.push(m));
    const bytes = (seq: number): Uint8Array => {
      const b = new Uint8Array(INPUT_BYTES);
      encodeInput({ ...NEUTRAL_INPUT, seq }, b);
      return b;
    };
    h(client, bytes(1));
    h(client, bytes(2).subarray(0, 13)); // short
    h(client, new Uint8Array([...bytes(3), 0])); // long
    h(client, { ...NEUTRAL_INPUT, seq: 4 }); // the old object input: not bytes
    h(client, "nope");
    expect(seen).toEqual([1]);
    expect(warns[0]).toEqual({ obj: { playerId: "p0", reason: "invalid", dropped: 1 }, msg: "client_message_rejected" });
    expect(guard.pending(client)?.invalid).toBe(3);
    for (let seq = 10; seq < 60; seq++) h(client, bytes(seq)); // a burst: 25 − 5 tokens already used
    expect(seen.length).toBe(MAX_INPUTS_PER_S - 4); // every message (valid or not) took a token, as before
    expect(rateDropped.length).toBe(50 - (MAX_INPUTS_PER_S - 5));
    expect(rateDropped[0]).toBeInstanceOf(Uint8Array); // raw bytes to the rate-drop hook (RunRoom decodes them)
  });

  it("rate-limits inputs and other types with separate buckets", () => {
    const { guard, client } = setup();
    let inputs = 0;
    let others = 0;
    const hi = guard.guard(playerInputSchema, () => inputs++, "input");
    const ho = guard.guard({ safeParse: (v: unknown) => ({ success: true as const, data: v }) }, () => others++);
    for (let i = 0; i < 40; i++) hi(client, NEUTRAL_INPUT);
    for (let i = 0; i < 40; i++) ho(client, {});
    expect(inputs).toBe(MAX_INPUTS_PER_S);
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S);
  });

  it("Story 5.24 (B1): a ghost flood has its own bucket and never starves the shared one (nor the other way)", () => {
    const { guard, client, setNow } = setup();
    let ghosts = 0;
    let others = 0;
    const any = { safeParse: (v: unknown) => ({ success: true as const, data: v }) };
    const hg = guard.guard(any, () => ghosts++, "ghost");
    const ho = guard.guard(any, () => others++);
    for (let i = 0; i < 100; i++) hg(client, {});
    for (let i = 0; i < 40; i++) ho(client, {});
    expect(ghosts).toBe(MAX_GHOST_MESSAGES_PER_S);
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S);
    setNow(1000); // a second later: the ghost bucket refilled; an empty shared bucket doesn't stop ghosts
    for (let i = 0; i < 40; i++) ho(client, {});
    hg(client, {});
    expect(ghosts).toBe(MAX_GHOST_MESSAGES_PER_S + 1);
  });

  it("Story 16.7: a controller's hand has its own bucket: a flood never starves the shared one", () => {
    const { guard, client } = setup();
    let hands = 0;
    let others = 0;
    const any = { safeParse: (v: unknown) => ({ success: true as const, data: v }) };
    const hh = guard.guard(any, () => hands++, "hand");
    const ho = guard.guard(any, () => others++);
    for (let i = 0; i < 100; i++) hh(client, {});
    for (let i = 0; i < 40; i++) ho(client, {});
    expect(hands).toBe(MAX_HAND_MESSAGES_PER_S);
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S);
  });

  it("Story 8.7 (E8-P5): pings have their own 1/s bucket (burst 1): a flood never eats the shared one, nor the other way", () => {
    const { guard, client, setNow } = setup();
    let pings = 0;
    let others = 0;
    const any = { safeParse: (v: unknown) => ({ success: true as const, data: v }) };
    const hp = guard.guard(any, () => pings++, "ping");
    const ho = guard.guard(any, () => others++);
    expect(PING_PER_S).toBe(1);
    for (let i = 0; i < 50; i++) hp(client, {});
    expect(pings).toBe(1); // burst 1
    for (let i = 0; i < 40; i++) ho(client, {});
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S); // the shared bucket was untouched by 50 pings
    expect(guard.pending(client)?.rate).toBeGreaterThan(0);
    setNow(999);
    hp(client, {});
    expect(pings).toBe(1); // not yet a second
    setNow(1000);
    hp(client, {});
    expect(pings).toBe(2); // an empty shared bucket doesn't stop pings
  });

  it("Story 8.7 review M4: an honest client (1 ping per PING_COOLDOWN_MS = 1200 ms, arrivals jittered ±100 ms, whole ms) is never dropped", () => {
    expect(PING_COOLDOWN_MS).toBe(1200);
    for (let seed = 1; seed <= 50; seed++) {
      const { guard, client, setNow } = setup();
      let shown = 0;
      const any = { safeParse: (v: unknown) => ({ success: true as const, data: v }) };
      const hp = guard.guard(any, () => shown++, "ping");
      let r = seed;
      const rnd = (): number => {
        r = (Math.imul(r, 1103515245) + 12345) | 0;
        return ((r >>> 8) & 0xffff) / 0x10000;
      };
      // worst case first: two arrivals as close as the jitter allows (1200 − 200 = 1000 ms), then random ±100 ms
      const times = [0, 1000];
      for (let i = 2; i < 200; i++) times.push(Math.round(i * PING_COOLDOWN_MS + (rnd() * 200 - 100)));
      for (const t of times) {
        setNow(t);
        hp(client, {});
      }
      expect(shown, `seed ${seed}`).toBe(times.length);
      expect(guard.pending(client)?.rate ?? 0).toBe(0);
    }
  });

  it("charges unknown message types against the shared bucket (rate once it is empty)", () => {
    const { guard, client } = setup();
    for (let i = 0; i < 100; i++) guard.unknown(client);
    const p = guard.pending(client);
    expect((p?.unknown_type ?? 0) + (p?.rate ?? 0)).toBeGreaterThan(0);
    expect(p?.rate ?? 0).toBeGreaterThan(0); // burst exhausted: the rest count as rate drops
  });

  it("logs at most one warn per reason per window, with the count", () => {
    const { guard, client, warns, setNow } = setup();
    for (let i = 0; i < 5; i++) guard.drop(client, "unknown_type");
    guard.drop(client, "too_large");
    expect(warns.map((w) => [w.obj.reason, w.obj.dropped])).toEqual([
      ["unknown_type", 1],
      ["too_large", 1],
    ]);
    setNow(DROP_LOG_INTERVAL_MS - 1);
    guard.drop(client, "unknown_type");
    expect(warns).toHaveLength(2);
    setNow(DROP_LOG_INTERVAL_MS);
    guard.drop(client, "unknown_type");
    expect(warns.at(-1)?.obj).toEqual({ playerId: "p0", reason: "unknown_type", dropped: 6 });
  });

  it("flushes unreported drops when the client leaves", () => {
    const { guard, client, warns } = setup();
    guard.drop(client, "rate");
    guard.drop(client, "rate");
    guard.drop(client, "rate");
    guard.remove(client);
    expect(warns.map((w) => w.obj.dropped)).toEqual([1, 2]);
    guard.drop(client, "rate"); // unknown client now: ignored
    expect(warns).toHaveLength(2);
  });
});

describe("Story 8.1 review L2: the guard is the seat's, not the socket's", () => {
  it("a reconnect (same session, add with keep) and a takeover (rename) keep the drained bucket and the drop counters", () => {
    const { guard, client } = setup();
    let others = 0;
    const ho = guard.guard({ safeParse: (v: unknown) => ({ success: true as const, data: v }) }, () => others++);
    for (let i = 0; i < 40; i++) ho(client, {});
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S);
    guard.add(client, "p0", true); // reconnect: same session id
    ho(client, {});
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S); // no refill by reconnecting
    const fresh = { sessionId: "s2" };
    guard.rename("s1", "s2"); // takeover
    ho(fresh, {});
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S);
    expect(guard.pending(fresh)?.rate).toBeGreaterThan(0);
    expect(guard.pending(client)).toBeUndefined();
    guard.add(fresh, "p0"); // a plain add (a first join) still starts afresh
    ho(fresh, {});
    expect(others).toBe(MAX_OTHER_MESSAGES_PER_S + 1);
  });
});
