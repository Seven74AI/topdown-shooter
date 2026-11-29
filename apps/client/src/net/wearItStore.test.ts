import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LOOK, encodeLook, type ProgressView } from "@topdown/shared";
import { WearItStore, currentLook, type WearDeps } from "./wearItStore";
import { deviceLookStore, type LookStorage } from "./deviceLook";
import type { LookSaveCall } from "./account";

/** Story 7.13 (7.11 D8): the Wear it call through 7.10's look route, and what it changes (or doesn't) on the phone. */
const DEFAULT = encodeLook(DEFAULT_LOOK);
const CAMO = encodeLook({ ...DEFAULT_LOOK, top: "camo" });
const CAMO_RIOT = encodeLook({ ...DEFAULT_LOOK, top: "camo", head: "riot" });

function memStorage(init: Record<string, string> = {}): LookStorage & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

function setup(answer: LookSaveCall, opts: { local?: string; server?: string | null } = {}) {
  const storage = memStorage(opts.local ? { "topdown.look": opts.local } : {});
  const looks = deviceLookStore(() => storage);
  const prog: { progress: ProgressView | null; source: string } = { progress: { supplies: 10, lifetimeSupplies: 10, unlocks: [], look: opts.server ?? null }, source: "server" };
  const progress = { get: () => prog, accept: vi.fn((p: ProgressView) => void (prog.progress = p)) };
  const call = vi.fn(async (code: string) => (void code, answer));
  const lobbyLook = vi.fn();
  const deps: WearDeps = { call, looks, progress, lobbyLook };
  return { deps, call, storage, looks, prog, progress, lobbyLook };
}

describe("wearItStore (Story 7.13)", () => {
  it("W3: my look is this phone's copy, else the hub's server look, else the default", () => {
    expect(currentLook(setup({ kind: "saved", look: null }, { local: CAMO, server: DEFAULT }).deps)).toBe(CAMO);
    expect(currentLook(setup({ kind: "saved", look: null }, { server: CAMO }).deps)).toBe(CAMO);
    expect(currentLook(setup({ kind: "saved", look: null }).deps)).toBeNull();
  });

  it("saved: sends my look with the part, adopts the stored look (phone + hub), sends it to my lobby card, shows Wearing", async () => {
    const s = setup({ kind: "saved", look: CAMO_RIOT }, { local: CAMO, server: CAMO });
    const store = new WearItStore();
    store.reset(s.deps);
    expect(await store.wear("head:riot", s.deps)).toBe("worn");
    expect(s.call).toHaveBeenCalledExactlyOnceWith(CAMO_RIOT);
    expect(s.looks.get()).toBe(CAMO_RIOT);
    expect(s.looks.pending()).toBeNull();
    expect(s.prog.progress?.look).toBe(CAMO_RIOT);
    expect(s.lobbyLook).toHaveBeenCalledExactlyOnceWith(CAMO_RIOT);
    expect(store.get()).toEqual({ busy: null, failed: null, look: CAMO_RIOT });
    // a second tap on a worn part does nothing
    expect(await store.wear("head:riot", s.deps)).toBe("ignored");
    expect(s.call).toHaveBeenCalledOnce();
  });

  it("busy while the call runs; a second tap meanwhile is ignored", async () => {
    const s = setup({ kind: "saved", look: CAMO_RIOT }, { local: CAMO });
    let release: (v: LookSaveCall) => void = () => {};
    s.deps.call = vi.fn(() => new Promise<LookSaveCall>((r) => (release = r)));
    const store = new WearItStore();
    const p = store.wear("head:riot", s.deps);
    expect(store.get().busy).toBe("head:riot");
    expect(await store.wear("pack:cat", s.deps)).toBe("ignored");
    release({ kind: "saved", look: CAMO_RIOT });
    expect(await p).toBe("worn");
    expect(s.deps.call).toHaveBeenCalledOnce();
  });

  for (const status of [0, 401, 403, 408, 413, 429, 500, 503]) {
    it(`failed (${status}): the failure line on that row, and NOTHING else changes on the phone (no pending look, hub, lobby)`, async () => {
      const s = setup({ kind: "failed", status }, { local: CAMO, server: CAMO });
      const before = { ...s.storage.data };
      const store = new WearItStore();
      store.reset(s.deps);
      expect(await store.wear("head:riot", s.deps)).toBe("failed");
      expect(s.storage.data).toEqual(before);
      expect(s.looks.pending()).toBeNull();
      expect(s.progress.accept).not.toHaveBeenCalled();
      expect(s.lobbyLook).not.toHaveBeenCalled();
      expect(store.get()).toEqual({ busy: null, failed: "head:riot", look: CAMO });
    });
  }

  it("W5: a stored look without the part (the server swapped an unowned part) is adopted but reads as a failure", async () => {
    const s = setup({ kind: "saved", look: CAMO }, { local: CAMO });
    const store = new WearItStore();
    expect(await store.wear("head:riot", s.deps)).toBe("failed");
    expect(s.looks.get()).toBe(CAMO);
    expect(s.lobbyLook).not.toHaveBeenCalled();
    expect(store.get().failed).toBe("head:riot");
  });

  it("a pending editor look is the base (its parts are kept) and is replaced by the stored look", async () => {
    const s = setup({ kind: "saved", look: CAMO_RIOT });
    s.looks.savePending(CAMO, 1);
    const store = new WearItStore();
    expect(await store.wear("head:riot", s.deps)).toBe("worn");
    expect(s.call).toHaveBeenCalledWith(CAMO_RIOT);
    expect(s.looks.pending()).toBeNull();
  });

  it("reset clears the last Results' failure", async () => {
    const s = setup({ kind: "failed", status: 0 });
    const store = new WearItStore();
    await store.wear("head:riot", s.deps);
    store.reset(s.deps);
    expect(store.get()).toEqual({ busy: null, failed: null, look: null });
  });
});
