import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Story 9.21: the photoreal warnings, the ground damage and the dust are wired; deleting a hook must fail a test. */
const read = (...p: string[]): string => readFileSync(join(__dirname, "..", "..", "apps", "client", "src", ...p), "utf8");

describe("Story 9.21: the Behemoth's warnings and ground damage are wired", () => {
  it("BossView decides the look ONCE, in its constructor (9.6 B2), and keeps today's look as the fallback", () => {
    const src = read("render", "BossView.ts");
    const ctor = src.slice(src.indexOf("  constructor("), src.indexOf("  /** A transient ring"));
    expect(ctor).toContain("fxAtlasReady(scene, BOSS_FX_FAMILY) ? BossWarnFx.create(");
    expect(src.split("fxAtlasReady(").length - 1).toBe(1);
    // today's path is still there behind `wfx` being null
    for (const s of ["this.drawCountdown(s.fill.clear(), s, p, look.alpha);", "throwInnerRadius(look.progress, r.r)", "l.crash.setAlpha(look.alpha).setVisible(l.crashOn);", "// the hazard bar under the brackets"]) expect(src).toContain(s);
    // the frames are looked up once (BossWarnFx.create / the constructor), never per event or per frame
    const upd = src.slice(src.indexOf("  update(dtS: number, serverTick: number"));
    expect(upd).not.toContain("bwFrame(");
    expect(upd).not.toContain("fxFrame(");
  });

  it("Story 16.6 review M1: on a TV the arrival banner gives way over a survivor", () => {
    expect(read("scenes", "TvHud.ts")).toContain("this.arrivalSee = eased(this.arrivalSee, overSurvivor(R[BLOCK.ARRIVAL] as HudRect, this.tagAt, ring), dt, TV.ARRIVAL_SEE);");
    expect(read("scenes", "HudScene.ts")).toContain("rects[BLOCK.ATTACK] as HudRect, hud.arrivalSee, hud.attackSee, this.placer");
  });

  it("the warnings are drawn between one begin() and one end() a frame", () => {
    const src = read("render", "BossView.ts");
    const upd = src.slice(src.indexOf("  update(dtS: number, serverTick: number"));
    const b = upd.indexOf("this.wfx?.begin();");
    expect(b).toBeGreaterThan(0);
    expect(upd.indexOf("this.drawTelegraphs(serverTick);")).toBeGreaterThan(b);
    expect(upd.indexOf("this.wfx?.end();")).toBeGreaterThan(upd.indexOf("this.drawRing(serverTick"));
    expect(upd.indexOf("this.wfx?.end();")).toBeLessThan(upd.indexOf("return;"));
  });

  it("GD-R: GameScene passes the attack id (no rotation); the new marks are unrotated; the decal bake is pumped", () => {
    const g = read("scenes", "GameScene.ts");
    expect(g).toContain("this.bossView?.onSlammed(e.x, e.y, e.attackId)");
    expect(g).toContain("this.bossView?.onThrownImpact(e.x, e.y, e.attackId)");
    expect(g).not.toMatch(/onSlammed\([^)]*2\.39996/);
    const src = read("render", "BossView.ts");
    expect(src).toContain("setTexture(BOSS_DECALS, decalFrameFor(slam ? \"slam\" : \"crater\", attackId)).setDisplaySize(side, side).setPosition(x, y).setRotation(0)");
    expect(src).toContain("this.pumpDecals(this.body.scene, on, dtS);");
    expect(read("render", "city", "groundDamageBake.ts")).toContain("addGeneratedTexture(");
    expect(read("gallery", "collect.ts")).toContain("pumpDecalBake(this, newDecalBake(), Number.POSITIVE_INFINITY)");
  });

  it("BD-R: the slam's fists burst outward inside 4.2 m; the grit is flagged; the dust has its own depths", () => {
    const src = read("render", "BossView.ts");
    expect(src).toContain("d.burstOut(D.slamFists, p.x, p.y, x, y, this.world.balance.boss.slam.radiusM - BD.edgeInM);");
    expect(src).toContain("G.delayS + k * G.everyS, true);");
    expect(src).toContain("setDepth(BODY_DEPTH + BD.dustDz)");
    expect(src).toContain("img.setDepth(BODY_DEPTH + (g ? BD.gritDz : BD.dustDz));");
  });

  it("CR-R: no CRASH word and no dust ring round the body on the new look; P1-G: no hazard bar, the HUD's time bar", () => {
    const src = read("render", "BossView.ts");
    expect(src).toContain("if (this.wfx) return; // CR-R");
    const g = src.slice(src.indexOf("  private drawLockG("), src.indexOf("   * The live part of the slam telegraph"));
    expect(g).not.toContain("fillTriangle");
    expect(g).toContain("displayLevel(warnP, hudFlicker(t))");
    const hud = read("scenes", "BossHud.ts");
    expect(hud).toContain("this.screen = fxAtlasReady(scene, BOSS_FX_FAMILY) ? screenFrames() : null;");
    expect(hud).toContain("m.bossAtkProgress");
    // review M1: the throw's flight counts (warnProgress), in the HUD model, the lock and the plate
    expect(read("scenes", "GameScene.ts")).toContain("m.bossAtkProgress = warnProgress(b.state, b.attack.kind, host.serverTick, b.attack.startTick, b.attack.hitTick);");
    expect(src).toContain("const warnP = warnProgress(b.state, a.kind, serverTick, a.startTick, a.hitTick);");
    expect(hud).toContain("PLATES[mk.icon !== 0 ? mk.icon : this.screen && m.bossAtkProgress >= 0 ? m.bossAtkKind : 0]");
  });
});

describe("Story 9.21 review L2 / L3 / L4: the decals are decided per run and baked without waste", () => {
  const src = read("render", "BossView.ts");
  const pump = src.slice(src.indexOf("  private pumpDecals("), src.indexOf("  /** A build start: no cracks"));
  const place = src.slice(src.indexOf("  private placeDecal("), src.indexOf("  /** GD-R: decals fading in"));
  it("L3: the new marks only on a new-look run (wfx, decided once); the fallback run never bakes or shows them", () => {
    expect(pump).toContain("if (!this.wfx");
    expect(place).toContain("if (this.wfx && d.scene && d.scene.textures.exists(BOSS_DECALS)) {");
  });
  it("re-review LOW 2: no bake without a budget anywhere; a Behemoth raises it; a slam before the bake landed takes master's decal", () => {
    expect(src).not.toContain("finishDecals");
    expect(src).not.toMatch(/pumpDecalBake\([^)]*POSITIVE_INFINITY/);
    expect(pump).toContain("present ? DECAL_BAKE_MS_PRESENT : DECAL_BAKE_MS_PER_FRAME");
  });
  it("L4: no 2 MB bake canvas when the texture already exists", () => {
    expect(pump.indexOf("scene.textures.exists(BOSS_DECALS)")).toBeGreaterThan(-1);
    expect(pump.indexOf("scene.textures.exists(BOSS_DECALS)")).toBeLessThan(pump.indexOf("newDecalBake()"));
  });
  it("L2: the gate is decalBakeGate; the relit progress is read at most every 30 frames (it allocates)", () => {
    expect(pump).toContain("decalBakeGate(");
    expect(pump).toContain("this.frameNo % 30 === 0");
  });
});
