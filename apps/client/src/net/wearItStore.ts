/**
 * Story 7.13 (7.11 D8): "Wear it" on the Results new-item row. One call to 7.10's existing `POST /account/look`
 * (`saveLookCall`: `serverUrl()`, 3 s timeout, never throws); the server checks I own the part and answers the look it
 * stored. Kept in memory only: which key is being saved or failed. The look copy itself stays in 7.10's `deviceLook`
 * (no new saved data, NR-1).
 *
 * W3: the base is this phone's look copy (a pending editor look first, else the last server look), else the hub's
 * server look, else the default look. W5: it worked only if the stored look really has the part. Any failure (offline,
 * timeout, 429, a refusal, a stored look without the part) shows "Couldn't save · try in the editor" and keeps nothing
 * pending (unlike the editor's Done): nothing else changes on the phone. W6: my lobby card follows once the room is back
 * in the lobby (`lobbyStore.setLookOnLobby`).
 */
import type { ProgressView } from "@topdown/shared";
import { saveLookCall, type LookSaveCall } from "./account";
import { deviceLook, type DeviceLookStore } from "./deviceLook";
import { progressStore } from "./progressStore";
import { lobbyStore } from "./lobbyStore";
import { isWorn, withPart } from "../ui/wearItModel";

export interface WearSnapshot {
  /** The key being saved now, or null. */
  readonly busy: string | null;
  /** The key whose last save failed (its row shows the failure line), or null. */
  readonly failed: string | null;
  /** The look this phone wears now (as far as Results knows), or null for the default look. */
  readonly look: string | null;
}

export interface WearDeps {
  call: (code: string) => Promise<LookSaveCall>;
  looks: DeviceLookStore;
  progress: { get(): { progress: ProgressView | null; source: string }; accept(p: ProgressView): void };
  /** My lobby card: sent once the room is back in the lobby (now if it already is). */
  lobbyLook: (code: string) => void;
}

const defaults = (): WearDeps => ({
  call: (code) => saveLookCall(code),
  looks: deviceLook,
  progress: progressStore,
  lobbyLook: (code) => lobbyStore.setLookOnLobby(code),
});

/** W3: what I wear now. */
export function currentLook(deps: Pick<WearDeps, "looks" | "progress"> = defaults()): string | null {
  const local = deps.looks.get();
  if (local !== undefined) return local;
  const snap = deps.progress.get();
  return snap.source === "server" ? (snap.progress?.look ?? null) : null;
}

type Listener = (s: WearSnapshot) => void;

export class WearItStore {
  private snap: WearSnapshot = { busy: null, failed: null, look: null };
  private readonly listeners = new Set<Listener>();

  get(): WearSnapshot {
    return this.snap;
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** A new Results screen: forget the last one's failure and read my look again. */
  reset(deps: Pick<WearDeps, "looks" | "progress"> = defaults()): void {
    this.set({ busy: null, failed: null, look: currentLook(deps) });
  }

  /** Tap: put the part on and save it. Ignored while another save runs or when it is already worn. */
  async wear(key: string, over: Partial<WearDeps> = {}): Promise<"worn" | "failed" | "ignored"> {
    const deps = { ...defaults(), ...over };
    if (this.snap.busy !== null) return "ignored";
    const base = currentLook(deps);
    if (isWorn(base, key)) {
      this.set({ busy: null, failed: null, look: base });
      return "ignored";
    }
    const code = withPart(base, key);
    if (code === null) return "ignored";
    this.set({ busy: key, failed: null, look: base });
    const r = await deps.call(code);
    if (r.kind !== "saved") {
      this.set({ busy: null, failed: key, look: base });
      return "failed";
    }
    // The server stored this look (canonical): it is my look now, on this phone and in the hub (7.10's adoption).
    deps.looks.markSynced(r.look);
    const p = deps.progress.get();
    if (p.progress && p.source === "server") deps.progress.accept({ ...p.progress, look: r.look });
    const ok = isWorn(r.look, key);
    if (ok) deps.lobbyLook(r.look ?? code);
    this.set({ busy: null, failed: ok ? null : key, look: r.look });
    return ok ? "worn" : "failed";
  }

  private set(s: WearSnapshot): void {
    this.snap = s;
    for (const l of this.listeners) l(s);
  }
}

export const wearItStore = new WearItStore();
