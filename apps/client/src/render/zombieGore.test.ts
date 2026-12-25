import { describe, expect, it, vi } from "vitest";
import type { ZombieTypeId } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));

import { FLYING_PIECE_DEPTH, LANDED_PIECE_DEPTH, PIECE_FADE_MS, PIECE_REST_MS, SMOKE, SOOT, ZombieDeathView, type DeathStart } from "./ZombieDeathView";
import { setCharReadyForTests } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame } from "./city/zombieAnimFrames";
import { FX_DUST } from "./city/spriteAtlas";
import { PIECE_SLIDE_M, flightAt, goreBody, goreDeathAt, goreFlights, killKindOf, newFlight, newSample, pieceIndex, type GoreBody, type KillKind } from "./zombieAnimPlan";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

/**
 * Story 9.5 (AC 2–4; GO-W/R/P, GO-C, GO-B, FD-A, GB-A, GL-A): heavy hits (Fire Axe, Chainsaw, Shotgun) cut the body and
 * throw pieces cut from its own drawing; explosions burst it apart (a nameless kill inside this frame's explosion
 * counts: online, consumables lose their name); fire chars it with no blood; "Blood only" plays the plain death with
 * no pieces (the Bloater's empty skin still shows); pieces fly over the bodies (6.1), land (4.42), lie 15 s and fade
 * 1.5 s, capped. Client only.
 */
const TYPES: readonly ZombieTypeId[] = ["walker", "runner", "crawler", "spitter", "brute", "bloater", "screamer", "riot", "sleeper", "looter", "stalker", "firefighter", "lineman", "grabber", "chained", "chained_dog"];
const LOOKS: Readonly<Record<ZombieTypeId, number>> = { walker: 4, runner: 2, crawler: 2, spitter: 2, brute: 5, bloater: 5, screamer: 2, riot: 2, sleeper: 2, looter: 3, stalker: 2, firefighter: 3, lineman: 3, grabber: 2, chained: 9, chained_dog: 3 };
for (const t of TYPES) for (let v = 0; v < LOOKS[t]; v++) for (const f of ANIM_FRAMES[t]) setCharReadyForTests(animFrame(t, v, f.key));
const KINDS: readonly KillKind[] = ["plain", "axe", "saw", "shotgun", "blast", "fire"];

describe("Story 9.5: which kill, which gore (pure)", () => {
  it("the kill kind comes from the weapon (and the fire for nameless kills)", () => {
    expect(killKindOf("fire_axe", false)).toBe("axe");
    expect(killKindOf("chainsaw", false)).toBe("saw");
    expect(killKindOf("shotgun", false)).toBe("shotgun");
    expect(killKindOf("machete", false)).toBe("plain"); // Q2: the Machete keeps the plain death
    for (const w of ["pistol", "smg", "hunting_rifle", "assault_rifle", "turret", ""]) expect(killKindOf(w, false), w).toBe("plain");
    for (const w of ["flamethrower", "gas_torch", "molotovs"]) expect(killKindOf(w, false), w).toBe("fire");
    for (const w of ["grenade_launcher", "grenades", "mine", "gas_leak", "bloater_blast"]) expect(killKindOf(w, false), w).toBe("blast");
    expect(killKindOf("", true)).toBe("fire"); // a molotov zone / street fire online
    expect(killKindOf("pistol", true)).toBe("plain"); // shot while burning: the shot killed it
    expect(killKindOf("fire_axe", true)).toBe("axe");
  });

  it("the page's cuts: axe an arm, saw halves (Brute an arm, Crawler the head), shotgun the head (Brute an arm), blast bursts (Brute: arms)", () => {
    const g: GoreBody = { cut: "", halves: false, gone: false };
    const at = (t: ZombieTypeId, k: KillKind, gore = true): string => {
      goreBody(t, k, gore, g);
      return g.gone ? "gone" : g.halves ? "halves" : g.cut || "-";
    };
    expect(["walker", "runner", "crawler", "spitter", "brute"].map((t) => at(t as ZombieTypeId, "axe"))).toEqual(["NoArm", "NoArm", "NoArm", "NoArm", "NoArm"]);
    expect(["walker", "runner", "crawler", "spitter", "brute"].map((t) => at(t as ZombieTypeId, "saw"))).toEqual(["halves", "halves", "NoHead", "halves", "NoArm"]);
    expect(["walker", "runner", "crawler", "spitter", "brute"].map((t) => at(t as ZombieTypeId, "shotgun"))).toEqual(["NoHead", "NoHead", "NoHead", "NoHead", "NoArm"]);
    expect(["walker", "runner", "crawler", "spitter", "brute"].map((t) => at(t as ZombieTypeId, "blast"))).toEqual(["gone", "gone", "gone", "gone", "NoArm"]);
    for (const k of KINDS) {
      expect(at("bloater", k), `bloater ${k}`).toBe("-");
      for (const t of TYPES) expect(at(t, k, false), `blood only ${t} ${k}`).toBe("-");
      expect(at("brute", k)).not.toBe("NoHead"); // its helmets and heads are its identity
    }
  });

  it("every cut picture and piece a kill names exists for its type; counts per the page (blast 6, low 3)", () => {
    const fl = Array.from({ length: 6 }, newFlight);
    const g: GoreBody = { cut: "", halves: false, gone: false };
    const s = newSample();
    for (const t of TYPES) {
      for (const k of KINDS) {
        const n = goreFlights(t, k, true, false, 7, fl);
        for (let i = 0; i < n; i++) expect(pieceIndex(t, (fl[i] as (typeof fl)[number]).key), `${t} ${k} ${fl[i]?.key}`).toBeGreaterThanOrEqual(0);
        goreBody(t, k, true, g);
        if (g.gone || g.halves || t === "bloater") continue;
        for (let time = 0; time < 1.2; time += 0.01) {
          expect(goreDeathAt(t, k, g, time, s)).toBe(true);
          for (const ix of [s.a, s.b]) if (ix >= 0) expect(ANIM_FRAMES[t][ix], `${t} ${k} ${ix}`).toBeDefined();
        }
        // on the ground the cut shows
        goreDeathAt(t, k, g, 0.9, s);
        if (g.cut) expect(ANIM_FRAMES[t][s.a]?.key.endsWith(g.cut), `${t} ${k} lies ${ANIM_FRAMES[t][s.a]?.key}`).toBe(true);
      }
    }
    expect(goreFlights("walker", "axe", true, false, 1, fl)).toBe(1);
    expect(goreFlights("walker", "shotgun", true, false, 1, fl)).toBe(2);
    expect(goreFlights("brute", "shotgun", true, false, 1, fl)).toBe(1);
    expect(goreFlights("walker", "saw", true, false, 1, fl)).toBe(0); // the halves are the body
    expect(goreFlights("walker", "blast", true, false, 1, fl)).toBe(6);
    expect(goreFlights("walker", "blast", true, true, 1, fl)).toBe(3);
    expect(goreFlights("crawler", "blast", true, false, 1, fl)).toBe(5); // no legs to lose
    expect(goreFlights("brute", "blast", true, false, 1, fl)).toBe(2);
    expect(goreFlights("walker", "axe", false, false, 1, fl)).toBe(0);
    expect(goreFlights("walker", "fire", true, false, 1, fl)).toBe(0);
  });

  it("a piece flies its arc (highest at half its flight), lands at its flight time and slides 0.08 m", () => {
    const p = newFlight();
    Object.assign(p, { x0: 0, y0: 0, ang: 0, d: 1, h: 0.5, fly: 0.4, spin: 6, rot0: 0 });
    const f = { x: 0, y: 0, z: 0, rot: 0, landed: false };
    flightAt(p, 0.2, f);
    expect(f.z).toBeCloseTo(0.5, 5);
    expect(f.landed).toBe(false);
    flightAt(p, 0.4, f);
    expect(f.landed).toBe(true);
    expect(f.x).toBeCloseTo(1, 5);
    flightAt(p, 2, f);
    expect(f.x).toBeCloseTo(1 + PIECE_SLIDE_M, 5);
    expect(f.z).toBe(0);
  });

  it("a heavy blow turns a pitching body away from the blade; fire chars a body to near black by 0.5 s (a Runner folds)", () => {
    const g: GoreBody = { cut: "", halves: false, gone: false };
    const s = newSample();
    goreBody("runner", "axe", true, g);
    goreDeathAt("runner", "axe", g, 0.6, s);
    expect(s.turn).toBeLessThan(-1.2);
    goreBody("walker", "axe", true, g);
    goreDeathAt("walker", "axe", g, 0.6, s);
    expect(s.turn).toBe(0); // a crumple folds where it stands
    goreBody("runner", "fire", true, g);
    goreDeathAt("runner", "fire", g, 0.5, s);
    expect(s.dark).toBeGreaterThan(0.84);
    goreDeathAt("runner", "fire", g, 0.7, s);
    expect(ANIM_FRAMES.runner[s.a]?.key).toBe("heap");
  });
});

function scene() {
  const fs = fakeScene();
  const sc = fs.scene as unknown as Record<string, unknown>;
  sc.time = { now: 1000 };
  sc.cameras = { main: { worldView: { x: 0, y: 0, width: 48, height: 32, right: 48, bottom: 32 } } };
  return fs;
}
const kill = (type: ZombieTypeId, weapon: string, opts: Partial<DeathStart> = {}): DeathStart => ({ type, variant: 0, x: 20, y: 16, rot: Math.PI, radiusM: type === "brute" ? 0.6 : type === "bloater" ? 0.5 : 0.35, standSheet: `chars_${type}_a`, standFrame: "stand", standSide: 1, glowFrame: null, weapon, burning: false, inFire: false, gore: true, emptyBag: false, ...opts });
const piecesAt = (fs: ReturnType<typeof fakeScene>, depth: number): FakeObject[] => fs.objects.filter((o) => o.visible && !o.destroyed && o.depth === depth && o.frame.includes("_p"));

describe("Story 9.5: the gore in the death view", () => {
  it("a Fire Axe kill: the arm flies over every body (6.1) with its shadow, lands (4.42) and lies 15 s + 1.5 s; the body lies without it", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    const blood: string[] = [];
    let smears = 0;
    dv.goreBlood = (_x, _y, _dx, _dy, k) => blood.push(k);
    dv.smear = () => smears++;
    dv.start(1, kill("walker", "fire_axe"), 1000);
    dv.killDir(1, 1, 0);
    dv.update(1100);
    expect(dv.kindOf(1)).toBe("axe");
    expect(blood).toEqual(["axe"]);
    const arm = piecesAt(fs, FLYING_PIECE_DEPTH);
    expect(arm.map((o) => o.frame)).toEqual([animFrame("walker", 0, "pArmR")]);
    expect(fs.objects.filter((o) => o.visible && o.tint === 0 && o.depth < FLYING_PIECE_DEPTH && o.depth > 6).length).toBe(1); // its shadow
    dv.update(1000 + 450);
    expect(piecesAt(fs, LANDED_PIECE_DEPTH).length).toBe(1);
    expect(smears).toBe(1);
    expect(dv.flyingCount).toBe(0);
    dv.update(1000 + 800);
    const body = fs.objects.find((o) => o.visible && o.depth === 4.4) as FakeObject;
    expect(body.frame).toBe(animFrame("walker", 0, "heapNoArm"));
    dv.update(1000 + 400 + PIECE_REST_MS + PIECE_FADE_MS / 2);
    expect(dv.pieceCount).toBe(1);
    dv.update(1000 + 400 + PIECE_REST_MS + PIECE_FADE_MS + 20);
    expect(dv.pieceCount).toBe(0);
  });

  it("GB-A Blood only: no pieces and no cut, the plain death, the blood still thrown; a Bloater's skin still shows", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    const blood: string[] = [];
    dv.goreBlood = (_x, _y, _dx, _dy, k) => blood.push(k);
    dv.start(1, kill("walker", "chainsaw", { gore: false }), 1000);
    dv.start(2, kill("bloater", "shotgun", { gore: false, x: 30 }), 1000);
    for (let t = 16; t < 900; t += 16) dv.update(1000 + t);
    expect(fs.objects.filter((o) => o.frame.includes("_p")).length).toBe(0);
    expect(fs.objects.find((o) => o.visible && o.depth === 4.4)?.frame).toBe(animFrame("walker", 0, "heap"));
    expect(blood).toEqual(["saw"]);
    expect(fs.objects.some((o) => o.visible && o.frame === animFrame("bloater", 0, "skin"))).toBe(true);
  });

  it("re-review RR1-L1: online, a nameless kill inside a fire is burnt, unless this frame's explosion reaches it (the blast wins)", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(1, kill("walker", "", { inFire: true }), 1000); // a grenade in a molotov zone
    dv.start(2, kill("walker", "", { inFire: true, x: 40, y: 10 }), 1000); // the molotov zone alone
    dv.explosion(21.5, 16, 2.5); // announced after its kills, the same frame
    dv.update(1016);
    expect(dv.kindOf(1)).toBe("blast");
    expect(dv.flyingCount).toBe(6); // its pieces
    expect(dv.kindOf(2)).toBe("fire");
  });

  it("Story 9.23 (RR2-N1): the blast that wins over the fire gives back the kill's blood (the kill event held it back), once, before its gore blood", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    const calls: string[] = [];
    dv.fireBlast = (slot, x, y, dx, dy, r) => calls.push(`pool ${slot} ${x},${y} ${Math.sign(dx)},${Math.sign(Math.round(dy * 1e6))} r ${r.toFixed(2)}`);
    dv.goreBlood = (_x, _y, _dx, _dy, k) => calls.push(`gore ${k}`);
    dv.start(1, kill("walker", "", { inFire: true }), 1000); // a grenade in a molotov zone: bursts
    dv.start(2, kill("walker", "", { inFire: true, x: 40, y: 10 }), 1000); // the molotov zone alone: burnt, no blood
    dv.start(3, kill("walker", "", { x: 22, y: 16 }), 1000); // a blast kill outside any fire: its blood came with the kill event
    dv.start(4, kill("walker", "", { burning: true, x: 21, y: 16 }), 1000); // burning: the fire wins (unchanged)
    dv.explosion(21.5, 16, 2.5);
    for (let t = 16; t < 400; t += 16) dv.update(1000 + t);
    expect(calls).toEqual(["pool 1 20,16 -1,0 r 0.35", "gore blast", "gore blast"]); // review N3: the Walker's own radius
  });

  it("review M1: pieces still in the air when the next frame comes after their landing window (a hidden tab, a hitch) land at once", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    const smears: number[] = [];
    dv.smear = (x) => smears.push(x);
    dv.start(1, kill("walker", ""), 1000);
    dv.explosion(21.5, 16, 2.5);
    dv.update(1016);
    expect(dv.flyingCount).toBe(6);
    dv.update(1120); // mid-flight
    expect(dv.flyingCount).toBe(6);
    dv.update(4120); // the tab was hidden for 3 s: no frame inside any piece's window
    expect(dv.flyingCount).toBe(0);
    expect(piecesAt(fs, FLYING_PIECE_DEPTH).length).toBe(0);
    expect(piecesAt(fs, LANDED_PIECE_DEPTH).length).toBe(6);
    expect(smears.length).toBe(6); // each landed with its smear
    expect(fs.objects.filter((o) => o.visible && o.tint === 0 && o.depth < FLYING_PIECE_DEPTH && o.depth > 6).length).toBe(0); // no shadow left
  });

  it("a nameless kill inside this frame's explosion bursts apart (6 pieces, the body gone at once); outside one it dies plainly", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(1, kill("walker", ""), 1000);
    dv.start(2, kill("walker", "", { x: 40, y: 10 }), 1000);
    dv.explosion(21.5, 16, 2.5); // announced after its kills, the same frame
    dv.update(1016);
    expect(dv.kindOf(1)).toBe("blast");
    expect(dv.kindOf(2)).toBe("plain");
    expect(dv.flyingCount).toBe(6);
    // the pieces fly away from the blast (it was to the zombie's +x side: they go −x)
    dv.update(1300);
    const xs = piecesAt(fs, FLYING_PIECE_DEPTH).concat(piecesAt(fs, LANDED_PIECE_DEPTH)).map((o) => o.x);
    expect(xs.length).toBe(6);
    expect(xs.reduce((a, b) => a + b, 0) / xs.length).toBeLessThan(20);
    dv.update(1100);
    expect(fs.objects.filter((o) => o.visible && o.depth === 4.4 && Math.abs(o.x - 20) < 0.5 && Math.abs(o.y - 16) < 0.5).length).toBe(0);
    // an explosion of an earlier frame does not count
    dv.start(3, kill("walker", "", { x: 21, y: 16 }), 1400);
    dv.update(1416);
    expect(dv.kindOf(3)).toBe("plain");
  });

  it("FD-A: a burnt kill chars (dark), leaves a soot mark and smoke, throws nothing", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    const blood: string[] = [];
    dv.goreBlood = (_x, _y, _dx, _dy, k) => blood.push(k);
    dv.start(1, kill("walker", "flamethrower"), 1000);
    dv.update(1016);
    expect(dv.kindOf(1)).toBe("fire");
    dv.update(1000 + 600);
    const body = fs.objects.find((o) => o.visible && o.depth === 4.4) as FakeObject;
    expect(body.tint).toBeLessThan(0x303030);
    const soot = fs.objects.find((o) => o.frame === FX_DUST && o.tint === SOOT.tint) as FakeObject;
    expect(soot.visible).toBe(true);
    expect(fs.objects.filter((o) => o.visible && o.frame === FX_DUST && o.depth === SMOKE.depth).length).toBeGreaterThan(0);
    expect(blood).toEqual([]);
    expect(fs.objects.filter((o) => o.frame.includes("_p")).length).toBe(0);
  });

  it("a Chainsaw halves a Walker: hips where it stood, the top toppled off to the side", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 64, 256);
    dv.start(1, kill("walker", "chainsaw"), 1000);
    dv.killDir(1, 1, 0);
    dv.update(1000 + 600);
    const shown = fs.objects.filter((o) => o.visible && o.depth >= 4.4 && o.depth < 4.41);
    const lower = shown.find((o) => o.frame === animFrame("walker", 0, "pLower")) as FakeObject;
    const upper = shown.find((o) => o.frame === animFrame("walker", 0, "pUpper")) as FakeObject;
    expect(Math.hypot(lower.x - 20, lower.y - 16)).toBeLessThan(0.1);
    expect(Math.hypot(upper.x - lower.x, upper.y - lower.y)).toBeGreaterThan(0.4);
    expect(shown.some((o) => o.frame === "stand")).toBe(false);
  });

  it("GL-A: never more pieces than the cap (the oldest gives way)", () => {
    const fs = scene();
    const dv = new ZombieDeathView(fs.scene as never, 16, 8, 256);
    for (let k = 0; k < 6; k++) {
      dv.start(k, kill("walker", "grenade_launcher", { x: 10 + k * 3 }), 1000 + k * 50);
      dv.update(1000 + k * 50 + 16);
      expect(dv.pieceCount).toBeLessThanOrEqual(8);
    }
    expect(fs.objects.filter((o) => o.frame.includes("_p")).length).toBeLessThanOrEqual(8 * 2);
  });
});
