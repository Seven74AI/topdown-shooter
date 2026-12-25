import { afterEach, describe, expect, it, vi } from "vitest";
import { tvSettingsStore } from "./tvSettingsStore";

afterEach(() => {
  vi.unstubAllGlobals();
  tvSettingsStore.forget();
});
const disk = (over: Partial<Storage> = {}) => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), ...over });
  return kept;
};

describe("Story 16.4 (AC 5): how the TV splits its screen", () => {
  it("slanted at first; a change is kept on the device and told to who listens", () => {
    disk();
    expect(tvSettingsStore.split).toBe("diagonal");
    const told: string[] = [];
    const off = tvSettingsStore.subscribe((s) => told.push(s));
    tvSettingsStore.setSplit("straight");
    off();
    expect(told).toEqual(["straight"]);
    tvSettingsStore.forget(); // a reload
    expect(tvSettingsStore.split).toBe("straight");
  });
  it("a value it doesn't know, or storage that throws, is the slanted one, and a change still counts on this page", () => {
    disk().set("topdown.tv.split", "round");
    expect(tvSettingsStore.split).toBe("diagonal");
    tvSettingsStore.forget();
    const no = () => {
      throw new Error("blocked");
    };
    disk({ getItem: no, setItem: no });
    expect(tvSettingsStore.split).toBe("diagonal");
    tvSettingsStore.setSplit("straight");
    expect(tvSettingsStore.split).toBe("straight");
  });
});
