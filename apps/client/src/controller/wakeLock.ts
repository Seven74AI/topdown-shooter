/** What `keepAwake` needs from the browser (tests pass a fake). */
export interface WakeLockEnv {
  readonly wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> };
  readonly doc?: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
}

const browserEnv = (): WakeLockEnv => ({ wakeLock: globalThis.navigator?.wakeLock, doc: globalThis.document });

/**
 * Story 16.3 (AC 8): keeps the screen on until the returned function is called, where the browser can (nothing, and no
 * error, elsewhere: NR-2). The browser drops a lock whenever the page is hidden, so it is asked again each time the page
 * shows.
 */
export function keepAwake(env: WakeLockEnv = browserEnv()): () => void {
  const api = env.wakeLock;
  if (typeof api?.request !== "function") return () => {};
  let on = true;
  let lock: { release(): Promise<void> } | null = null;
  const ask = (): void => {
    if (!on || env.doc?.hidden) return;
    try {
      api.request("screen").then(
        (l) => {
          const old = lock;
          lock = on ? l : null;
          if (!on) void l.release().catch(() => {});
          void old?.release().catch(() => {});
        },
        () => {}, // refused (low battery, no permission): the screen dims as usual
      );
    } catch {
      // a browser that throws instead: the same
    }
  };
  env.doc?.addEventListener("visibilitychange", ask);
  ask();
  return () => {
    on = false;
    env.doc?.removeEventListener("visibilitychange", ask);
    void lock?.release().catch(() => {});
    lock = null;
  };
}
