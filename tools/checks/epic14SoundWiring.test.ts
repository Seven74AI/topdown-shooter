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
  it("Story 15.3: the Looter's view: every event once and before the HUD's money; its clock before the zombies are drawn, itself after; it ends with the scene", () => {
    const loop = part(scene, "const events = host.drainEvents();", "\n    }\n");
    expect(loop).toContain("this.looterView?.handle(e, localId, this.zombieView) === true");
    expect(scene).toContain("if (!overBag) this.hudModel.moneyGain += e.amount;");
    const at = ["this.looterView?.tick(host.world, this.localHost?.paused === true ? 0 : deltaMs / 1000)", "this.zombieView?.update(host.world, host.alpha, this.localHost?.paused === true);", "this.looterView?.draw("].map((k) => scene.indexOf(k));
    expect(at[0]).toBeGreaterThan(scene.indexOf("const events = host.drainEvents();"));
    expect(at).toEqual([...at].sort((p, q) => p - q));
    expect(part(scene, "this.looterView?.draw(", "\n")).toContain("this.objectiveHeard(host)");
    expect(scene).toContain("this.zombieView.fadeOf = looterView.fade;");
    expect(part(scene, "this.objectiveView = null; //", "\n    });")).toContain("this.looterView?.destroy()");
  });
  it("Story 15.4: the Stalker's sounds: after the zombies are drawn, silent in a pause, a hidden tab and without my link; they end with the scene", () => {
    const at = scene.indexOf("this.stalkerSounds?.update(");
    expect(at).toBeGreaterThan(scene.indexOf("this.zombieView?.update(host.world, host.alpha, this.localHost?.paused === true);"));
    expect(part(scene, "this.stalkerSounds?.update(", "\n")).toContain("this.objectiveHeard(host)");
    expect(part(scene, "this.objectiveView = null; //", "\n    });")).toContain("this.stalkerSounds?.destroy()");
  });
  it("Story 15.5: the Firefighter's view: every event once; his cold air before the zombies and the jets are drawn, his mist after the zombies; what goes out dims at the event", () => {
    const loop = part(scene, "const events = host.drainEvents();", "\n    }\n");
    expect(loop.split("this.firefighterView?.handle(e, host.world)")).toHaveLength(2);
    expect(loop).toContain('if (e.type === "fire.doused") this.cityView?.fireView.doused(e.index, e.ageS ?? 0);');
    const at = ["const events = host.drainEvents();", "this.firefighterView?.tick(host.world, host.alpha, this.localHost?.paused === true ? 0 : deltaMs / 1000)", "this.zombieView?.update(host.world, host.alpha, this.localHost?.paused === true);", "this.firefighterView?.draw(", "this.syncPlayerViews(host.world, "].map((k) => scene.indexOf(k));
    expect(at[0]).toBeGreaterThan(0);
    expect(at).toEqual([...at].sort((p, q) => p - q));
    expect(part(scene, "this.firefighterView?.draw(", "\n")).toContain("this.objectiveHeard(host)");
    expect(scene).toContain("this.zombieView.fireNear = this.firefighterView.fireNear;");
    expect(scene).toContain("this.flameView.cold = this.firefighterView.cold;");
    expect(scene).toContain("inp.carFires = this.cityView?.fireView ?? null;");
  });
  it("Story 15.7: the Grabber's view: who is held, before the zombies are drawn; its rings and its upper arm after the survivors; nothing heard in a pause; its sound ends with the scene", () => {
    const at = ["const events = host.drainEvents();", "this.grabberView?.tick(host.world, host.alpha, host.renderTick, this.localHost?.paused === true ? 0 : deltaMs / 1000)", "this.zombieView?.update(host.world, host.alpha, this.localHost?.paused === true);", "this.syncPlayerViews(host.world, ", "this.grabberView?.draw("].map((k) => scene.indexOf(k));
    expect(at[0]).toBeGreaterThan(0);
    expect(at).toEqual([...at].sort((p, q) => p - q));
    expect(part(scene, "this.grabberView?.draw(", "\n")).toContain("this.fogAt, this.objectiveHeard(host), isBlackoutNow(host.world)");
    expect(scene).toContain("this.zombieView.grabs = this.grabberView;");
    expect(part(scene, "this.objectiveView = null; //", "\n    });")).toContain("this.grabberView?.destroy()");
  });
  it("Story 15.8: the line between the Chained: every event once, drawn right after the zombies whose hands hold it, silent in a pause; it gives both bodies their look", () => {
    const loop = part(scene, "const events = host.drainEvents();", "\n    }\n");
    expect(loop.split("this.chainedView?.handle(e)")).toHaveLength(2);
    const at = ["const events = host.drainEvents();", "this.zombieView?.update(host.world, host.alpha, this.localHost?.paused === true);", "this.chainedView?.draw("].map((k) => scene.indexOf(k));
    expect(at[0]).toBeGreaterThan(0);
    expect(at).toEqual([...at].sort((p, q) => p - q));
    expect(part(scene, "this.chainedView?.draw(", "\n")).toContain("this.localHost?.paused === true ? 0 : deltaMs / 1000, this.fogAt, this.objectiveHeard(host));");
    expect(scene).toContain("this.zombieView.pairLooks = this.chainedView;");
    expect(part(scene, "this.objectiveView = null; //", "\n    });")).toContain("this.chainedView = null;");
  });
  it("Story 15.6: the Lineman's view: every event once; who feeds and how dark the machines are before anything is drawn; every view of a machine reads that one power; his hum ends with the scene", () => {
    const loop = part(scene, "const events = host.drainEvents();", "\n    }\n");
    expect(loop.split("this.linemanView?.handle(e, host.world)")).toHaveLength(2);
    expect(loop).toContain("this.linemanView?.strike(zid, ");
    const at = ["const events = host.drainEvents();", "this.linemanView?.tick(host.world, host.alpha, this.localHost?.paused === true ? 0 : deltaMs / 1000)", "this.zombieView?.update(host.world, host.alpha, this.localHost?.paused === true);", "this.linemanView?.draw("].map((k) => scene.indexOf(k));
    expect(at[0]).toBeGreaterThan(0);
    expect(at).toEqual([...at].sort((p, q) => p - q));
    for (const view of ["this.buildingView?.update(", "this.turretView?.update(", "if (!this.tvShown) this.floodlightView?.update(", "this.updateDarkness(host, "]) expect(scene.indexOf(view), view).toBeGreaterThan(at[1] as number);
    // Story 16.5: a TV's pools are drawn by `paintView`: from `updateDarkness`, or by each view's camera once the scene's update is over
    expect(scene.split("this.floodlightView?.update(")).toHaveLength(3);
    expect(part(scene, "private readonly paintView = ", "\n  };")).toContain("this.floodlightView?.update(");
    // its review L3: last, what was made or moved in depth while painting is put in its place (the camera asks for its objects next)
    expect(part(scene, "private readonly paintView = ", "\n  };").trimEnd()).toMatch(/this\.children\.depthSort\(\);[^\n]*$/);
    expect(part(scene, "private updateDarkness(", "\n  }\n")).toContain("this.paintView(WHOLE_SCREEN");
    expect(scene.split("this.paintView")).toHaveLength(3);
    expect(scene).toContain("this.splitCams.beforeView = this.paintView;");
    for (const view of ["buildingView", "turretView", "floodlightView"]) expect(scene).toContain(`this.${view}.power = linemanView.power;`);
    expect(part(scene, "this.linemanView?.draw(", "\n")).toContain("this.objectiveHeard(host)");
    expect(scene).toContain("this.zombieView.feeds = linemanView.feeds;");
    expect(part(scene, "this.objectiveView = null; //", "\n    });")).toContain("this.linemanView?.destroy()");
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
