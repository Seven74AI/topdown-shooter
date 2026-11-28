import * as Phaser from "phaser";
import { ATLAS_FX, FX_ACID_PUDDLES, FX_GLOW, FX_SPIT_GLOB, ensureAtlases } from "./city/spriteAtlas";
import { acidRingRadiusM, type AcidFx } from "./acidFx";
import { aboveDarkness } from "./darkness/aboveDark";
import { guardTextures } from "./city/canvasTexture";
import { fxAtlasReady, fxTextureKey } from "./fx/fxAtlases";
import { fxLow, glowK, halfCap } from "./fx/fxQuality";
import { FX_WIND } from "./fx/fxKitCore";
import { FrameImage } from "./fx/frameImage";
import {
  ACID_BURST_S,
  ACID_FROTH_BEADS,
  ACID_FROTH_SPOTS,
  ACID_IMPACT_M,
  ACID_LOOK_TAIL_S,
  ACID_SIZE,
  ACID_VAPOUR_END_S,
  ACID_STRANDS,
  ACID_STRAND_LIFE_S,
  ACID_STRAND_START_S,
  acidHash,
  frothAt,
  globLightAt,
  markAlpha,
  skidAt,
  skidHeading,
  vapourAlpha,
  zoneAt,
  type FrothLook,
  type SkidLook,
  MATTER_FX_FAMILY,
} from "./acidLook";

/** Puddles lie on the street (above blood trails and fire rings, below bodies); globs fly above everyone. */
const PUDDLE_DEPTH = 1.55;
const GLOB_DEPTH = 11.5;
const GLOB_SHADOW_DEPTH = 1.56;
/** The glob's drawn size (m) and how much bigger it looks at the top of its lob (cosmetic arc; the sim path is straight). */
const GLOB_M = 0.45;
const LOB_GROW = 0.7;
/** The lob lifts the glob this far "up the screen" at mid-flight (m): a lobbed look over barricades. */
const LOB_LIFT_M = 0.35;
const SHADOW_M = 0.28;
const SHADOW_ALPHA = 0.35;
/** A puddle fades in this fast and out over its last part (s). */
const PUDDLE_FADE_IN_S = 0.12;
const PUDDLE_FADE_OUT_S = 0.6;

/** Story 9.19: the AC-N layers' depths (all on the street, under bodies; the vapour over them, under the gas). */
const AC = Object.freeze({
  mark: 1.55,
  zone: 1.551,
  soaked: 1.552,
  fresh: 1.553,
  skidGlow: 1.554,
  froth: 1.556,
  light: 1.565,
  vapour: 6.5,
  bloom: 11.49,
  glob: 11.5,
});
export { MATTER_FX_FAMILY };
const SKID_FRESH = Array.from({ length: 8 }, (_, h) => `fx_matter_skidfresh_${h}`);
const SKID_SOAKED = Array.from({ length: 8 }, (_, h) => `fx_matter_skidsoaked_${h}`);
const GLOB_FRAMES = ["fx_matter_glob_0", "fx_matter_glob_1", "fx_matter_glob_2", "fx_matter_glob_3"] as const;
const ZONE_FRAMES = ["fx_matter_zone_0", "fx_matter_zone_1"] as const;
const MARK_FRAMES = ["fx_matter_mark_0", "fx_matter_mark_1"] as const;
const FROTH_FRAMES = ["fx_matter_froth_0", "fx_matter_froth_1", "fx_matter_froth_2"] as const;
const VAPOUR_FRAMES = ["fx_matter_vapour_0", "fx_matter_vapour_1"] as const;
/** The glob wobbles: 4 frames, 0.2 s per wobble. */
const GLOB_FRAME_S = 0.05;
const WIND_L = Math.hypot(FX_WIND.x, FX_WIND.y);
const WX = FX_WIND.x / WIND_L;
const WY = FX_WIND.y / WIND_L;
const WIND_ROT = Math.atan2(WY, WX);

/** Per look slot: its five street pictures and its blackout ghost (the zone picture). */
interface PuddleImages {
  mark: FrameImage;
  zone: FrameImage;
  soaked: FrameImage;
  fresh: FrameImage;
  glow: FrameImage;
  ghost: FrameImage;
}
/** Per froth group (one of the nearest puddles): its beads and its vapour strands. */
interface FrothGroup {
  beads: FrameImage[];
  vapour: FrameImage[];
}

/**
 * Story 5.6: draws the cosmetic spits and puddles of an `AcidFx` (pooled images sized by the caps,
 * created once: one glob + shadow per spit slot, one puddle per puddle slot). Position,
 * alpha and size only per frame: no allocation.
 *
 * Story 9.19 (AC 1–5, AC-N): when the `matter` atlas is in at the view's creation (`fxAtlasReady`, once per run),
 * the acid is drawn as the designer's AC-N: a wobbling glowing lump with its own light on the street; on the splash a
 * skid (baked at 8 headings), the acid running into the crazed asphalt out to exactly R in 0.11 s, a wet sheet that
 * blends out, froth beads each on its own 0.4 s cycle and vapour downwind on the `maxAcidFroth` nearest puddles, and
 * at 3 s the light out and a charred scar fading over 0.6 s. ≤ 14 images per puddle (10 with `?fx=low`). Otherwise
 * today's look for the whole run.
 */
export class AcidView {
  private readonly globs: Phaser.GameObjects.Image[] = [];
  private readonly shadows: Phaser.GameObjects.Image[] = [];
  private readonly puddles: Phaser.GameObjects.Image[] = [];
  /** Story 9.19: true = the AC-N look this run (decided once, here). */
  readonly photo: boolean;
  private readonly low: boolean;
  /** Puddles that get froth and vapour (`controls.json › fx.maxAcidFroth`, halved under `?fx=low`). */
  readonly maxFroth: number;
  private readonly beads: number;
  private readonly strands: number;
  private readonly runS: number;
  private readonly radiusM: number;
  private readonly glob2: FrameImage[] = [];
  private readonly bloom: FrameImage[] = [];
  private readonly light: FrameImage[] = [];
  private readonly looks: PuddleImages[] = [];
  private readonly groups: FrothGroup[] = [];
  private readonly dist: Float64Array;
  private readonly picked: Uint8Array;
  private readonly z = { a: 0, s: 1 };
  private readonly sk: SkidLook = { fresh: 0, soaked: 0, spread: 1, glow: 0, glowK: 1 };
  private readonly fr: FrothLook = { frame: 0, a: 0, s: 1 };
  private readonly gl = { s: 0, a: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly fx: AcidFx,
    private readonly puddleRadiusM: number,
    maxAcidFroth = 8,
    speedMps = 9,
  ) {
    this.low = fxLow();
    this.photo = fxAtlasReady(scene, MATTER_FX_FAMILY);
    this.maxFroth = halfCap(maxAcidFroth);
    this.beads = this.low ? ACID_FROTH_BEADS >> 1 : ACID_FROTH_BEADS;
    this.strands = this.low ? ACID_STRANDS - 1 : ACID_STRANDS;
    this.radiusM = acidRingRadiusM(puddleRadiusM);
    this.runS = this.radiusM / Math.max(1e-6, speedMps);
    this.dist = new Float64Array(fx.maxLooks);
    this.picked = new Uint8Array(fx.maxLooks);
    if (this.photo) {
      fx.lookTailS = ACID_LOOK_TAIL_S;
      const key = fxTextureKey(MATTER_FX_FAMILY);
      const img = (frame: string, depth: number, add = false): FrameImage =>
        new FrameImage(
          scene.add
            .image(0, 0, key, frame)
            .setDepth(depth)
            .setBlendMode(add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
            .setVisible(false),
          MATTER_FX_FAMILY,
        );
      for (let i = 0; i < fx.maxGlobs; i++) {
        this.light.push(img("fx_matter_globlight_0", AC.light, true));
        this.bloom.push(img("fx_matter_globbloom_0", AC.bloom, true));
        this.glob2.push(img(GLOB_FRAMES[0], AC.glob));
      }
      for (let i = 0; i < fx.maxLooks; i++) {
        const ghost = img(ZONE_FRAMES[0], 0);
        aboveDarkness(ghost.img, "hazard");
        this.looks.push({
          mark: img(MARK_FRAMES[0], AC.mark),
          zone: img(ZONE_FRAMES[0], AC.zone),
          soaked: img(SKID_SOAKED[0] as string, AC.soaked),
          fresh: img(SKID_FRESH[0] as string, AC.fresh),
          glow: img("fx_matter_skidglow_0", AC.skidGlow, true),
          ghost,
        });
      }
      for (let g = 0; g < this.maxFroth; g++) {
        const beads: FrameImage[] = [];
        const vapour: FrameImage[] = [];
        for (let k = 0; k < this.beads; k++) beads.push(img(FROTH_FRAMES[0], AC.froth));
        for (let k = 0; k < this.strands; k++) vapour.push(img(VAPOUR_FRAMES[0], AC.vapour));
        this.groups.push({ beads, vapour });
      }
      return;
    }
    guardTextures("ensureAtlases", () => ensureAtlases(scene));
    for (let i = 0; i < fx.maxGlobs; i++) {
      this.globs.push(scene.add.image(0, 0, ATLAS_FX, FX_SPIT_GLOB).setDepth(GLOB_DEPTH).setVisible(false));
      this.shadows.push(scene.add.image(0, 0, ATLAS_FX, FX_GLOW).setTint(0x000000).setAlpha(SHADOW_ALPHA).setDisplaySize(SHADOW_M, SHADOW_M).setDepth(GLOB_SHADOW_DEPTH).setVisible(false));
    }
    const d = 2 * acidRingRadiusM(puddleRadiusM);
    for (let i = 0; i < fx.maxPuddles; i++) {
      this.puddles.push(scene.add.image(0, 0, ATLAS_FX, FX_ACID_PUDDLES[i % FX_ACID_PUDDLES.length] as string).setDisplaySize(d, d).setDepth(PUDDLE_DEPTH).setVisible(false));
      // Story 6.3 (designer B3): the same puddle above the darkness at `darkGhost` strength (blackout only).
      this.ghosts.push(aboveDarkness(scene.add.image(0, 0, ATLAS_FX, FX_ACID_PUDDLES[i % FX_ACID_PUDDLES.length] as string).setDisplaySize(d, d).setVisible(false), "hazard"));
    }
  }

  /** Story 6.3 (B3): puddle ghosts above the darkness — 0 = none (no blackout), else their share of the puddle's alpha (0.1). */
  darkGhost = 0;
  private readonly ghosts: Phaser.GameObjects.Image[] = [];

  /** Story 6.4 (D3): my screen's fog hides spit in flight beyond its edge (puddles stay: they are not fogged). */
  fog: { visibility(x: number, y: number): number } | null = null;

  /** One frame at `nowS`; (camX, camY) = the camera's centre (the AC-N froth goes to the puddles nearest it). */
  update(nowS: number, camX = 0, camY = 0): void {
    this.fx.update(nowS);
    if (this.photo) this.updatePhoto(nowS, camX, camY);
    else this.updateFallback(nowS);
  }

  /* ---------------- Story 9.19: AC-N ---------------- */

  private updatePhoto(nowS: number, camX: number, camY: number): void {
    const fx = this.fx;
    const fog = this.fog;
    const gk = glowK();
    // in flight: the lump wobbling, its bloom, its light on the street under it (fog hides all three)
    for (let i = 0; i < fx.maxGlobs; i++) {
      const g = this.glob2[i] as FrameImage;
      const b = this.bloom[i] as FrameImage;
      const l = this.light[i] as FrameImage;
      if (fx.globId[i] === -1) {
        g.hide();
        b.hide();
        l.hide();
        continue;
      }
      const f = fx.globProgress(i, nowS);
      const x0 = fx.globX0[i] as number;
      const y0 = fx.globY0[i] as number;
      const x = x0 + ((fx.globX1[i] as number) - x0) * f;
      const y = y0 + ((fx.globY1[i] as number) - y0) * f;
      const vis = fog ? fog.visibility(x, y) : 1;
      if (vis <= 0) {
        g.hide();
        b.hide();
        l.hide();
        continue;
      }
      const arc = 4 * f * (1 - f);
      const s = 1 + 0.3 * arc;
      const dir = Math.atan2((fx.globY1[i] as number) - y0, (fx.globX1[i] as number) - x0);
      const age = nowS - (fx.globStartS[i] as number);
      const fr = Math.floor(Math.max(0, age) / GLOB_FRAME_S) & 3;
      globLightAt(1 - arc, this.gl);
      if (gk > 0) l.show("fx_matter_globlight_0", x, y, this.gl.s, this.gl.s, 0, this.gl.a * vis * gk);
      else l.hide();
      const gy = y - LOB_LIFT_M * arc;
      if (gk > 0) b.show("fx_matter_globbloom_0", x, gy, ACID_SIZE.bloom * s, ACID_SIZE.bloom * s, 0, 0.45 * vis * gk);
      else b.hide();
      g.show(GLOB_FRAMES[fr] as string, x, gy, ACID_SIZE.glob * s, ACID_SIZE.glob * s, dir, vis);
    }
    // the froth goes to the puddles nearest the camera centre (AC 4)
    const n = fx.maxLooks;
    for (let i = 0; i < n; i++) {
      this.picked[i] = 0;
      // review L2: a puddle whose froth and vapour are over (its scar is fading) takes no froth group
      if (fx.lookId[i] === -1 || nowS - (fx.lookEndS[i] as number) >= ACID_VAPOUR_END_S) {
        this.dist[i] = Infinity;
        continue;
      }
      const dx = (fx.lookX[i] as number) - camX;
      const dy = (fx.lookY[i] as number) - camY;
      this.dist[i] = dx * dx + dy * dy;
    }
    for (let g = 0; g < this.maxFroth; g++) {
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < n; i++) {
        if (this.picked[i] === 0 && (this.dist[i] as number) < bd) {
          bd = this.dist[i] as number;
          best = i;
        }
      }
      const grp = this.groups[g] as FrothGroup;
      if (best < 0) {
        for (const b of grp.beads) b.hide();
        for (const v of grp.vapour) v.hide();
        continue;
      }
      this.picked[best] = 1;
      this.drawFroth(grp, best, nowS);
    }
    const R = this.radiusM;
    for (let i = 0; i < n; i++) {
      const L = this.looks[i] as PuddleImages;
      if (fx.lookId[i] === -1) {
        L.mark.hide();
        L.zone.hide();
        L.soaked.hide();
        L.fresh.hide();
        L.glow.hide();
        L.ghost.hide();
        continue;
      }
      const id = fx.lookId[i] as number;
      const v = (id & 1) as 0 | 1;
      const x = fx.lookX[i] as number;
      const y = fx.lookY[i] as number;
      const d0 = fx.lookDir[i] as number;
      const dir = Number.isNaN(d0) ? 0 : d0;
      const c = Math.cos(dir);
      const s = Math.sin(dir);
      const age = nowS - (fx.lookStartS[i] as number);
      const endAge = (fx.lookEndS[i] as number) - (fx.lookStartS[i] as number);
      // the mark under everything (never ghosted: AC 5)
      const ma = markAlpha(age, endAge);
      if (ma > 0) L.mark.show(MARK_FRAMES[v], x, y, 2 * R, 2 * R, 0, ma);
      else L.mark.hide();
      // the zone: runs out from the impact to exactly R, steady, out in 0.08 s; never turned (Q4)
      zoneAt(age, endAge, this.runS, this.z);
      if (this.z.a > 0) {
        const zx = x + ACID_IMPACT_M * (1 - this.z.s) * c;
        const zy = y + ACID_IMPACT_M * (1 - this.z.s) * s;
        L.zone.show(ZONE_FRAMES[v], zx, zy, 2 * R * this.z.s, 2 * R * this.z.s, 0, this.z.a);
        if (this.darkGhost > 0) L.ghost.show(ZONE_FRAMES[v], zx, zy, 2 * R * this.z.s, 2 * R * this.z.s, 0, this.z.a * this.darkGhost);
        else L.ghost.hide();
      } else {
        L.zone.hide();
        L.ghost.hide();
      }
      // the skid: the nearest baked heading (B1), spreads in 0.08 s, drains, gone 0.25 s after the end; its glow flares
      skidAt(age, endAge, this.sk);
      const h = skidHeading(dir);
      const sx = x + (1 - this.sk.spread) * ACID_IMPACT_M * c;
      const sy = y + (1 - this.sk.spread) * ACID_IMPACT_M * s;
      const sz = ACID_SIZE.skid * this.sk.spread;
      if (this.sk.soaked > 0) L.soaked.show(SKID_SOAKED[h] as string, sx, sy, sz, sz, 0, this.sk.soaked);
      else L.soaked.hide();
      if (this.sk.fresh > 0) L.fresh.show(SKID_FRESH[h] as string, sx, sy, sz, sz, 0, this.sk.fresh);
      else L.fresh.hide();
      const ga = this.sk.glow * gk;
      if (ga > 0) L.glow.show("fx_matter_skidglow_0", sx + 0.05 * c, sy + 0.05 * s, ACID_SIZE.skidGlowW * this.sk.glowK, ACID_SIZE.skidGlowH * this.sk.glowK, dir, ga);
      else L.glow.hide();
    }
  }

  /** Froth beads at the crossings (each on its own phase) and the vapour downwind, for look slot `i`. */
  private drawFroth(grp: FrothGroup, i: number, nowS: number): void {
    const fx = this.fx;
    const id = fx.lookId[i] as number;
    const v = id & 1;
    const x = fx.lookX[i] as number;
    const y = fx.lookY[i] as number;
    const age = nowS - (fx.lookStartS[i] as number);
    const endAge = (fx.lookEndS[i] as number) - (fx.lookStartS[i] as number);
    const spots = ACID_FROTH_SPOTS[v] as readonly (readonly [number, number])[];
    const R = this.radiusM;
    for (let k = 0; k < grp.beads.length; k++) {
      const b = grp.beads[k] as FrameImage;
      frothAt(id, k, age, endAge, this.fr);
      if (this.fr.a <= 0) {
        b.hide();
        continue;
      }
      const sp = spots[k] as readonly [number, number];
      const size = ACID_SIZE.froth * this.fr.s;
      b.show(FROTH_FRAMES[this.fr.frame] as string, x + sp[0] * R, y + sp[1] * R, size, size, k * 1.7, this.fr.a);
    }
    // vapour: the hit's burst (2 strands, 0–0.6 s), then strands off the skid and the crossings; ≤ `strands` at once
    const va = vapourAlpha(age, endAge);
    const d0 = fx.lookDir[i] as number;
    const dir = Number.isNaN(d0) ? 0 : d0;
    const c = Math.cos(dir);
    const s = Math.sin(dir);
    let used = 0;
    const W = ACID_SIZE.vapourW;
    const H = ACID_SIZE.vapourH;
    if (va > 0 && age < ACID_BURST_S) {
      const u = age / ACID_BURST_S;
      for (let j = 0; j < 2 && used < grp.vapour.length; j++) {
        const d = (0.15 + 0.55 * u) * (j === 0 ? 1 : 0.6);
        const along = ACID_IMPACT_M + 0.15;
        const across = (j - 0.5) * 0.22;
        const px = x + along * c - across * s + WX * d;
        const py = y + along * s + across * c + WY * d;
        const a = 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.4 + 0.15)) * va;
        (grp.vapour[used++] as FrameImage).show(VAPOUR_FRAMES[j] as string, px, py, W * (0.7 + 0.8 * u), H * (0.8 + 1.2 * u), WIND_ROT + (j - 0.5) * 0.5, a);
      }
    }
    if (va > 0 && age > ACID_STRAND_START_S) {
      const n = this.strands;
      for (let k = 0; k < n && used < grp.vapour.length; k++) {
        const raw = (age - ACID_STRAND_START_S) / ACID_STRAND_LIFE_S - k / n;
        if (raw < 0) continue;
        const ph = raw % 1;
        const cyc = Math.floor(raw);
        const fromSkid = (k + cyc) % 2 === 0;
        const sp = spots[(k + cyc) % spots.length] as readonly [number, number];
        const ox = fromSkid ? 0.1 * c : sp[0] * R;
        const oy = fromSkid ? 0.1 * s : sp[1] * R;
        const d = ph * 0.75;
        const a = va * 0.42 * Math.sin(Math.PI * ph);
        (grp.vapour[used++] as FrameImage).show(VAPOUR_FRAMES[(k + cyc) & 1] as string, x + ox + WX * d + W * 0.3 * WX, y + oy + WY * d + W * 0.3 * WY, W * (0.6 + 0.6 * ph), H * (0.7 + 0.9 * ph), WIND_ROT + (acidHash(k, 5, cyc) - 0.5) * 0.4, a);
      }
    }
    for (let k = used; k < grp.vapour.length; k++) (grp.vapour[k] as FrameImage).hide();
  }

  /** Story 9.19 (tests, perf): the AC-N images visible now. */
  photoVisible(): number {
    let n = 0;
    const count = (f: FrameImage): void => {
      if (f.visible) n++;
    };
    this.glob2.forEach(count);
    this.bloom.forEach(count);
    this.light.forEach(count);
    for (const L of this.looks) [L.mark, L.zone, L.soaked, L.fresh, L.glow].forEach(count);
    for (const g of this.groups) {
      g.beads.forEach(count);
      g.vapour.forEach(count);
    }
    return n;
  }

  /* ---------------- today's look (the per-run fallback) ---------------- */

  private updateFallback(nowS: number): void {
    const fx = this.fx;
    const fog = this.fog;
    for (let i = 0; i < fx.maxGlobs; i++) {
      const g = this.globs[i] as Phaser.GameObjects.Image;
      const sh = this.shadows[i] as Phaser.GameObjects.Image;
      if (fx.globId[i] === -1) {
        if (g.visible) {
          g.setVisible(false);
          sh.setVisible(false);
        }
        continue;
      }
      const f = fx.globProgress(i, nowS);
      const x = (fx.globX0[i] as number) + ((fx.globX1[i] as number) - (fx.globX0[i] as number)) * f;
      const y = (fx.globY0[i] as number) + ((fx.globY1[i] as number) - (fx.globY0[i] as number)) * f;
      const arc = 4 * f * (1 - f);
      const s = GLOB_M * (1 + LOB_GROW * arc);
      const dir = Math.atan2((fx.globY1[i] as number) - (fx.globY0[i] as number), (fx.globX1[i] as number) - (fx.globX0[i] as number));
      const vis = fog ? fog.visibility(x, y) : 1;
      if (vis <= 0) {
        if (g.visible) {
          g.setVisible(false);
          sh.setVisible(false);
        }
        continue;
      }
      g.setPosition(x, y - LOB_LIFT_M * arc).setDisplaySize(s, s).setRotation(dir).setAlpha(vis).setVisible(true);
      sh.setPosition(x, y).setAlpha(SHADOW_ALPHA * vis).setVisible(true);
    }
    for (let i = 0; i < fx.maxPuddles; i++) {
      const p = this.puddles[i] as Phaser.GameObjects.Image;
      const gh = this.ghosts[i] as Phaser.GameObjects.Image;
      if (fx.puddleId[i] === -1) {
        if (p.visible) p.setVisible(false);
        if (gh.visible) gh.setVisible(false);
        continue;
      }
      const age = nowS - (fx.puddleStartS[i] as number);
      const a = Math.min(1, age / PUDDLE_FADE_IN_S, (fx.puddleS - age) / PUDDLE_FADE_OUT_S + 0.35);
      const id = fx.puddleId[i] as number;
      // The ring stays at full size (it is the damage edge); only alpha moves. No extra glow quad: the
      // frame carries its own halo (32 big ADD quads were fill-bound on the CPU rasterizer).
      p.setPosition(fx.puddleX[i] as number, fx.puddleY[i] as number).setRotation(id * 1.3).setAlpha(Math.max(0, a)).setVisible(true);
      if (this.darkGhost > 0) gh.setPosition(p.x, p.y).setRotation(p.rotation).setAlpha(Math.max(0, a) * this.darkGhost).setVisible(true);
      else if (gh.visible) gh.setVisible(false);
    }
  }

  destroy(): void {
    for (const g of this.ghosts) g.destroy();
    for (const img of [...this.globs, ...this.shadows, ...this.puddles]) img.destroy();
    for (const f of [...this.glob2, ...this.bloom, ...this.light]) f.destroy();
    for (const L of this.looks) for (const f of [L.mark, L.zone, L.soaked, L.fresh, L.glow, L.ghost]) f.destroy();
    for (const g of this.groups) for (const f of [...g.beads, ...g.vapour]) f.destroy();
    this.globs.length = 0;
    this.shadows.length = 0;
    this.puddles.length = 0;
    this.glob2.length = 0;
    this.bloom.length = 0;
    this.light.length = 0;
    this.looks.length = 0;
    this.groups.length = 0;
  }
}
