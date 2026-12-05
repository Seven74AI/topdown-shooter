import type * as Phaser from "phaser";
import { catalogueParts, decodeLook } from "@topdown/shared";
import { addGeneratedTexture, type GeneratedTexture } from "./city/canvasTexture";
import { packAtlas } from "./city/atlasLayout";
import { resolveLook, type ResolvedLook } from "./city/survivorLook";
import { textureRegistry } from "./gfx/textureRegistry";
import { cancelPoseGroup, picPixels, requestPoseGroup, setPoseBakeSteps, type Pic, type PoseDone } from "./city/charactersAtlas";
import { SHEEN_STEPS } from "./city/charRelight";
import { poseGroupSteps, type PoseBakeGroup } from "./city/survivorPoseBake";

setPoseBakeSteps(poseGroupSteps); // the main-thread fallback bakes pose groups too
import { intern, type Family, type PoseGroup } from "./city/survivorPose";

/** Story 9.3: texture key prefix of the pose groups (`survivorpose_<player>_<group>_<n>`, the kit `survivorpose_kit_a`). */
export const SURVIVOR_POSE_PREFIX = "survivorpose_";
export const POSE_KIT_KEY = "survivorpose_kit_a";
/** Pose sheets are packed at most this wide. */
const POSE_SHEET_PX = 512;
const DRAWABLE = catalogueParts();

/** Where a picture's pivot sits in its frame (share of the frame: the sprite's origin). */
export interface PoseFrameInfo {
  readonly ox: number;
  readonly oy: number;
}
interface Kept {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly px: ImageData;
}
interface GroupTex {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
  readonly kept: readonly Kept[];
  readonly tex: GeneratedTexture | null;
}
interface PlayerPose {
  code: string;
  stage: number;
  look: ResolvedLook;
  /** Groups asked for (for this look), and the ones landed (their texture). */
  readonly asked: Set<PoseGroup>;
  readonly landed: Map<PoseGroup, GroupTex>;
  /** Bumped on every look / stage change (a landing of an older generation is dropped). */
  gen: number;
}

/**
 * Story 9.3 (BK-A; designer 2026-12-05): each player's pose pictures, baked lazily in the character worker (base: torso
 * with / without pack, head, the downed set; then one group per family the player owns), plus the shared kit (weapons,
 * items, tanks, shoe) once. A landed group becomes one small texture through `addGeneratedTexture` (repainted from the
 * kept pixels after a lost context), in one frame: its pictures put + one upload. A look or stage change re-bakes the
 * player's groups; the old textures stay on screen until the new ones land, then go on the next frame. Nothing per frame
 * once warm: `ready`, `keyOf` and `info` are map reads.
 */
export class SurvivorPoseTextures {
  private readonly players = new Map<string, PlayerPose>();
  private readonly info = new Map<string, Map<string, PoseFrameInfo>>();
  private kit: GroupTex | null = null;
  private kitAsked = false;
  private readonly dropNext: string[] = [];
  private seq = 0;
  /** Groups landed (tests, the perf note) and the last landing's main-thread time (ms). */
  landings = 0;
  maxLandMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly makeCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
  ) {
    // Phaser keeps textures across a scene restart: drop a previous run's pose sheets
    const keys = (scene.textures as { getTextureKeys?: () => string[] }).getTextureKeys?.() ?? [];
    for (const k of keys) if (k.startsWith(SURVIVOR_POSE_PREFIX)) this.drop(k);
  }

  /** The shared kit is asked for once (on the first player). */
  private askKit(): void {
    if (this.kitAsked) return;
    // review L6: asked only once the bake took it (no bake yet: asked again next frame)
    this.kitAsked = requestPoseGroup("pose:kit", "kit", null, (d) => {
      this.kit = this.land(POSE_KIT_KEY, d);
    });
  }

  /** The player's look (cheap when unchanged); a new code or stage re-bakes their groups (the old ones show meanwhile). */
  setLook(playerId: string, code: string, stage: number): void {
    this.askKit();
    const e = this.players.get(playerId);
    if (e && e.code === code && e.stage === stage) return;
    const look = resolveLook(decodeLook(code, DRAWABLE).look, stage);
    if (!e) {
      const p: PlayerPose = { code, stage, look, asked: new Set(), landed: new Map(), gen: 0 };
      this.players.set(playerId, p);
      this.ask(playerId, p, "base");
      return;
    }
    e.code = code;
    e.stage = stage;
    e.look = look;
    e.gen++;
    const groups = [...e.asked];
    e.asked.clear();
    for (const g of groups) this.ask(playerId, e, g);
  }

  /** The player owns a weapon of `fam`: its arms pictures are baked (once per look). */
  need(playerId: string, fam: Family): void {
    const e = this.players.get(playerId);
    if (e && !e.asked.has(fam)) this.ask(playerId, e, fam);
  }

  private ask(playerId: string, e: PlayerPose, g: PoseGroup): void {
    e.asked.add(g);
    const gen = e.gen;
    const taken = requestPoseGroup(`pose:${playerId}:${g}`, g as PoseBakeGroup, e.look, (d) => {
      if (this.players.get(playerId) !== e || e.gen !== gen) return; // a newer look is on its way
      const old = e.landed.get(g);
      const t = this.land(intern(`${SURVIVOR_POSE_PREFIX}${playerId}_${g}_${this.seq++}`), d); // flat key: the views look it up every frame
      if (!t) return;
      e.landed.set(g, t);
      if (old) this.dropNext.push(old.key); // the views switch this frame; the old sheet goes next frame
    });
    if (!taken) this.retry.push(playerId, g); // review L6: no bake yet: asked again at the next frame
  }
  /** Review L6: requests the bake could not take yet (player id, group pairs). */
  private readonly retry: string[] = [];

  /** A landed group → one texture (frames: each picture, its glow and sheen steps). */
  private land(key: string, d: PoseDone): GroupTex | null {
    const t0 = performance.now();
    const specs: { name: string; w: number; h: number }[] = [];
    const pics: { name: string; w: number; h: number; p: Pic }[] = [];
    const info = new Map<string, PoseFrameInfo>();
    for (const p of d) {
      pics.push({ name: p.name, w: p.w, h: p.h, p: p.base });
      info.set(p.name, { ox: p.ox / p.w, oy: p.oy / p.h });
      if (p.glow) {
        pics.push({ name: `${p.name}_glow`, w: p.w, h: p.h, p: p.glow });
        info.set(`${p.name}_glow`, { ox: p.ox / p.w, oy: p.oy / p.h });
      }
      if (p.sheen) pics.push({ name: `${p.name}_sheenstrip`, w: p.sw * SHEEN_STEPS, h: p.sh, p: p.sheen });
    }
    for (const p of pics) specs.push({ name: p.name, w: p.w, h: p.h });
    const layout = packAtlas(specs, POSE_SHEET_PX);
    const at = new Map(layout.frames.map((f) => [f.name, f]));
    const kept: Kept[] = pics.map((p) => {
      const f = at.get(p.name) as { x: number; y: number };
      return { name: p.name, x: f.x, y: f.y, px: picPixels(p.p, p.w, p.h) };
    });
    const canvas = this.makeCanvas();
    canvas.width = layout.width;
    canvas.height = layout.height;
    const paint = (g: CanvasRenderingContext2D): void => {
      for (const k of kept) g.putImageData(k.px, k.x, k.y);
    };
    const tex = addGeneratedTexture(this.scene, key, canvas, paint, (tx) => {
      for (const p of d) {
        const f = at.get(p.name) as { x: number; y: number };
        tx.add(p.name, 0, f.x, f.y, p.w, p.h);
        if (p.glow) {
          const gf = at.get(`${p.name}_glow`) as { x: number; y: number };
          tx.add(`${p.name}_glow`, 0, gf.x, gf.y, p.w, p.h);
        }
        if (p.sheen) {
          const sf = at.get(`${p.name}_sheenstrip`) as { x: number; y: number };
          for (let k = 0; k < SHEEN_STEPS; k++) {
            tx.add(`${p.name}_sheen${k}`, 0, sf.x + k * p.sw, sf.y, p.sw, p.sh);
            info.set(`${p.name}_sheen${k}`, { ox: p.sox / p.sw, oy: p.soy / p.sh });
          }
        }
      }
    });
    this.info.set(key, info);
    this.landings++;
    this.maxLandMs = Math.max(this.maxLandMs, performance.now() - t0);
    return { key, canvas, kept, tex };
  }

  /** Once per frame, before the views: the sheets replaced last frame go. */
  beginFrame(): void {
    while (this.dropNext.length > 0) this.drop(this.dropNext.pop() as string);
    if (!this.kitAsked && this.players.size > 0) this.askKit();
    if (this.retry.length > 0) {
      const again = this.retry.splice(0);
      for (let i = 0; i < again.length; i += 2) {
        const e = this.players.get(again[i] as string);
        if (e) this.ask(again[i] as string, e, again[i + 1] as PoseGroup);
      }
    }
  }

  /** The kit's texture once landed, else null. */
  get kitKey(): string | null {
    return this.kit ? POSE_KIT_KEY : null;
  }
  /** The texture of a player's group once landed, else null. */
  keyOf(playerId: string, g: PoseGroup): string | null {
    return this.players.get(playerId)?.landed.get(g)?.key ?? null;
  }
  /** A frame's pivot (share of its size), or undefined. */
  frameInfo(texKey: string, frame: string): PoseFrameInfo | undefined {
    return this.info.get(texKey)?.get(frame);
  }
  /** Players held now (tests). */
  get size(): number {
    return this.players.size;
  }
  /** Bytes of the pose sheets now (the perf note). */
  get bytes(): number {
    let n = this.kit ? this.kit.canvas.width * this.kit.canvas.height * 4 : 0;
    for (const p of this.players.values()) for (const t of p.landed.values()) n += t.canvas.width * t.canvas.height * 4;
    return n;
  }

  /** A player left: their sheets go, and their requests. */
  remove(playerId: string): void {
    const e = this.players.get(playerId);
    if (!e) return;
    this.players.delete(playerId);
    for (const g of e.asked) cancelPoseGroup(`pose:${playerId}:${g}`);
    for (const t of e.landed.values()) this.drop(t.key);
  }

  dispose(): void {
    for (const id of [...this.players.keys()]) this.remove(id);
    cancelPoseGroup("pose:kit");
    if (this.kit) this.drop(this.kit.key);
    this.kit = null;
    this.kitAsked = false;
    while (this.dropNext.length > 0) this.drop(this.dropNext.pop() as string);
  }

  private drop(key: string): void {
    this.info.delete(key);
    textureRegistry.unregister(key);
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
  }
}
