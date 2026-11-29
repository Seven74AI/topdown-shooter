import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Story 7.13 (7.11 D8): every hookup of Wear it fails a check when its line is deleted. */
const ROOT = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("Story 7.13 wiring (Wear it, lobby card, B18/B19)", () => {
  it("Results draws the button only on rows canWear allows, from the shared store; a new Results resets it", () => {
    const r = read("apps/client/src/ui/ResultsScreen.tsx");
    expect(r).toMatch(/\{wear && it\.key !== null && canWear\(it, view\.state\) \? <WearButton partKey=\{it\.key\} wear=\{wear\} \/> : null\}/);
    expect(r).toMatch(/if \(screen\.kind === "results"\) wearItStore\.reset\(\);/);
    expect(r).toMatch(/onClick=\{\(\) => void wearItStore\.wear\(partKey\)\}/);
    expect(r).toMatch(/wear\?\.failed === it\.key \?/);
  });

  it("the store saves through 7.10's look route (saveLookCall) and tells the lobby card; no direct storage (NR-1)", () => {
    const s = read("apps/client/src/net/wearItStore.ts");
    expect(s).toMatch(/call: \(code\) => saveLookCall\(code\)/);
    expect(s).toMatch(/lobbyLook: \(code\) => lobbyStore\.setLookOnLobby\(code\)/);
    expect(s).toMatch(/deps\.looks\.markSynced\(r\.look\);/);
    expect(s).not.toMatch(/localStorage|sessionStorage|savePending/);
    expect(read("apps/client/src/net/account.ts")).toMatch(/url: \(\) => `\$\{serverUrl\(\)\}\$\{ACCOUNT_LOOK_PATH\}`/); // NR-2
  });

  it("the lobby store sends a held look at the phase change to lobby; the room re-checks a look asked this lobby after the reload", () => {
    const l = read("apps/client/src/net/lobbyStore.ts");
    expect(l).toMatch(/if \(room\.state\.phase === "lobby" && this\.lookOnLobby\?\.roomId === room\.roomId\) \{[\s\S]{0,300}if \(look === this\.lookNow\(\)\) room\.send\(C2S\.LOBBY_SET_LOOK, \{ look \}\);/); // RR2-L1
    expect(l).toMatch(/lookNow: \(\) => string \| undefined = \(\) => deviceLook\.get\(\);/);
    expect(l).toMatch(/this\.detach\(\);\s*if \(this\.lookOnLobby\?\.roomId !== room\.roomId\) this\.lookOnLobby = null;/); // review L1
    expect(l).toMatch(/this\.lookOnLobby = null; \/\/ Story 7\.13: a Leave is for good\s*this\.detach\(\);/);
    expect(l).toMatch(/setLook\(look: string\): void \{\s*this\.lookOnLobby = null;/); // RR1-L1 (a)
    expect(l.match(/this\.lookOnLobby = null; \/\/ Story 7\.13 RR1-L1/g)?.length).toBe(4); // RR1-L1 (c): removed, saved, onGone, setLook
    expect(l).toMatch(/if \(code === CLOSE_TAKEN_OVER \|\| lostReason\(code, shuttingDown\) !== "connection_lost"\) this\.lookOnLobby = null;/);
    const room = read("apps/server/src/rooms/RunRoom.ts");
    expect(room).toMatch(/this\.lookAskedThisLobby\.add\(member\);/);
    expect(room).toMatch(/const recheck = relook \|\| this\.lookAskedThisLobby\.has\(member\);/);
    expect(room).toMatch(/this\.lookAskedThisLobby\.delete\(m\);/);
  });
});
