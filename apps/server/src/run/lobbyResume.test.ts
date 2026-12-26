import { expect, it, vi } from "vitest";
import { LobbyResume, type LobbyResumeDeps } from "./lobbyResume";

it("Story 16.8 review L8: taking the run throws: it is given back, the player is told, and the next one opens", async () => {
  const released: string[] = [];
  const refused: string[] = [];
  const taken: string[] = [];
  const deps: LobbyResumeDeps<string, string, string> = {
    open: async (ask) => ({ ok: true, run: ask.id }),
    current: () => true,
    take: (_ask, run) => {
      if (run === "bad") throw new Error("a bug");
      taken.push(run);
      return null;
    },
    release: async (id) => void released.push(id),
    refuse: (_ask, refusal) => void refused.push(refusal),
    failed: (_ask, err) => (err as Error).message,
    gapMs: 0,
  };
  const r = new LobbyResume(deps);
  r.ask({ id: "bad", by: "Ana" });
  await vi.waitFor(() => expect(refused).toEqual(["a bug"]));
  await vi.waitFor(() => expect(released).toEqual(["bad"]));
  expect(r.opening).toBe(false);
  r.ask({ id: "good", by: "Ana" });
  await vi.waitFor(() => expect(taken).toEqual(["good"]));
  expect(released).toEqual(["bad"]);
});
