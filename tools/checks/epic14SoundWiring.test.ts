import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Epic 14: the sounds are tested on their own (`epic14Sounds.test.ts`, `objectiveWork.test.ts`); this checks that the game really calls them. */
const read = (f: string): string => readFileSync(join(import.meta.dirname, "../../apps/client/src", f), "utf8");
/** The text from `from` (found once) up to the next `to`. */
function part(src: string, from: string, to: string): string {
  const i = src.indexOf(from);
  expect(i, from).toBeGreaterThan(0);
  expect(src.indexOf(from, i + 1), `${from}: once`).toBe(-1);
  return src.slice(i, src.indexOf(to, i + from.length));
}

describe("GameScene and ZombieView play Epic 14's sounds", () => {
  const scene = read("scenes/GameScene.ts");
  const zombies = read("render/ZombieView.ts");

  it("every drained event goes to the router, once, with the view's looks", () => {
    const loop = part(scene, "const events = host.drainEvents();", "\n    }\n");
    expect(loop.split("epic14EventSound(e, host.world, localId, this.zombieView.newLook)")).toHaveLength(2);
    expect(scene.split("epic14EventSound(")).toHaveLength(2);
  });
  it("the side objective's sound: each frame with what the view shows, silenced when the run is not heard, stopped with the scene", () => {
    const upd = part(scene, "private updateObjective(", "\n  }\n");
    expect(upd).toContain("this.objectiveSound.update(shown, this.objectiveHeard(host))");
    const heard = part(scene, "private objectiveHeard(", "\n  }\n");
    for (const k of ["this.gameOver", "paused", "document.hidden", "linkStore"]) expect(heard).toContain(k);
    const end = part(scene, "this.objectiveView = null; //", "\n    });");
    expect(end).toContain("this.objectiveSound.stop()");
  });
  it("the bell rings with the twist's banner", () => {
    const twist = part(scene, "const twist = this.twistCue.update(", "\n      }\n");
    expect(twist).toContain("this.showBanner(TWIST_TITLE[twist]");
    expect(twist).toContain("twistSound()");
  });
  it("the Riot zombie: the grunt as the windup starts, the slam as it ends", () => {
    expect(zombies).toMatch(/if \(type === "riot"\) shoveGruntSound\(drawX, drawY, this\.variant\[id\]/);
    expect(zombies).toMatch(/if \(type === "riot"\) shoveHitSound\(drawX, drawY, this\.variant\[id\]/);
    expect(zombies.indexOf("shoveGruntSound(drawX")).toBeLessThan(zombies.indexOf("shoveHitSound(drawX"));
  });
  it("no groan from a Screamer", () => {
    const groan = part(zombies, "groanHeard(vis, drawX, drawY)", ") {");
    expect(groan).not.toContain("screamer");
    // Story 15.2: a Sleeper groans like a Walker, once it is up
    expect(zombies).toContain('if ((type === "walker" || type === "crawler" || (ti === SLEEPER && !rising)) && groanHeard(');
  });
});
