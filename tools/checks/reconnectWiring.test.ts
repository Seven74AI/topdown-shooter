import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Story 8.1 (brief 26: a wiring test per hookup): the lines that connect the tested reconnect models
 * to the game. Each expectation fails when its line is deleted.
 */
const client = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "apps", "client", "src", ...p), "utf8");
const server = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "apps", "server", "src", ...p), "utf8");

describe("Story 8.1 reconnect wiring", () => {
  it("GameScene gives NetSimHost the link status (F7: no input while the link is down) and follows a recovered seat", () => {
    const src = client("scenes", "GameScene.ts");
    expect(src).toMatch(/new NetSimHost\(\{[^}]*linkUp: \(\) => linkStore\.get\(\)\.status === "ok"/);
    expect(src).toMatch(/uiStore\.handle\("startOnline", \(next\) => \{\s*if \(this\.scene\.isActive\(\)\) this\.scene\.restart\(\{ mode: "online", session: next \}/);
  });

  it("RR1-M1: GameScene adds held seats to the vote panel", () => {
    expect(client("scenes", "GameScene.ts")).toMatch(/if \(host\.heldSeatSlots\) this\.voteCount = addHeldVoters\(this\.votePlayers, this\.voteCount, host\.heldSeatSlots\(\)\);/);
  });

  it("main.ts passes the takeover and the recovered room to the lobby store, resumes a saved seat, and runs the hidden-tab rescue", () => {
    const src = client("main.ts");
    expect(src).toMatch(/rejoin: \(\) => \(tv \? c\.rejoinTv\(room\.roomId\) : c\.rejoinGame\(room\.roomId,/);
    expect(src).toMatch(/onRecovered: \(next\) => \{[\s\S]*?enterRoom\(next, c, tv\);/);
    expect(src).toMatch(/\nconst tvPage = isTvPath\([^\n]*\);/);
    expect(src).toMatch(/\nif \(tvPage\) openTv\(tvReloadStore\.note\(\)\);[^\n]*\nelse resumeSavedSeat\(\);/); // Story 16.2: /tv has a seat of its own
    expect(src).toMatch(/shouldRescueReload\(hiddenForMs, performance\.now\(\) - shownAt, linkStore\.get\(\)\.status === "reconnecting"\)\) location\.reload\(\)/);
  });

  it("BootScene listens for startOnline from its first frame (a reload's resumed seat asks during the title)", () => {
    const src = client("scenes", "BootScene.ts");
    const create = src.slice(src.indexOf("create(data?: BootSceneData)"), src.indexOf("const title = this.add"));
    expect(create).toMatch(/uiStore\.handle\("startOnline", \(session\) => this\.startOnline\(session\)\);/);
  });

  it("the overlay is mounted, and the player view blinks protection", () => {
    expect(client("ui", "App.tsx")).toMatch(/<ConnectionOverlay \/>/);
    expect(client("render", "PlayerView.ts")).toMatch(/protectBlinkAlpha\(this\.noBlink \? 0 : p\.protectTicks, timeMs\)/); // Story 12.2: no blink while extracting
    expect(client("net", "mirrorPlayer.ts")).toMatch(/p\.protectTicks = s\.protectTicks;/);
  });

  it("Story 16.2 review L6: the TV page reloads for a new version before it shows the button; an opened room allows the next one", () => {
    const main = client("main.ts");
    expect(main).toMatch(/const refresh = needsRefresh\(error\);\s*if \(refresh && tvReloadStore\.take\(note\)\) return location\.reload\(\);/);
    expect(main).toMatch(/if \(!r\.ok\) return r\.error;\s*tvReloadStore\.clear\(\);/);
  });

  it("Story 17.3 re-review M-a: a TV tab told 'taken over' closes its seats (another tab is the TV); the reopen path keeps them (review L2)", () => {
    const main = client("main.ts");
    expect(main).toMatch(/if \(reason === "taken_over"\) \{\s*tvSeats\.close\(false, true\);[^\n]*\s*uiStore\.set\(\{ kind: "tv", room: null, note: TV_TEXT\.takenOver, button: "here" \}\);\s*\} else openTv\(tvLostNote\(reason, serverText\)\);/);
    expect(main.match(/tvSeats\.close\(/g)).toHaveLength(1);
  });

  it("the server holds drops, freezes the tick, and uses the patient transport", () => {
    const room = server("rooms", "RunRoom.ts");
    expect(room).toMatch(/override onDrop\(client: RunClient[^)]*\): void \{[\s\S]*?this\.startHold\(member, "drop", client\);/);
    expect(room).toMatch(/if \(this\.state\.frozen\) return; \/\/ Story 8\.1/);
    expect(room).toMatch(/onQuietHold: \(playerId\) =>/);
    const app = server("app.ts");
    expect(app).toMatch(/pingMaxRetries: TRANSPORT_PING_MAX_RETRIES/);
    expect(server("net", "limits.ts")).toMatch(/TRANSPORT_PING_MAX_RETRIES = 4;/);
  });
});
