import * as Phaser from "phaser";
import type { PlayerState } from "@topdown/shared";
import { SHEEN_STEPS } from "./city/charRelight";
import {
  DOWN_HEAD_X,
  DOWN_WEAPON,
  HEAD_C,
  KIT_SAW_RUNNING,
  KIT_SHOE,
  KIT_TANKS,
  KIT_TORCH_NOCAN,
  POSE_DOWN_BODY,
  POSE_HEAD,
  POSE_TORSO_NOPACK,
  POSE_TORSO_PACK,
  ZS,
  armsName,
  downArmsName,
  familyOf,
  handAtInto,
  intern,
  kitItem,
  kitWeapon,
  weaponZ,
  zOf,
  type Family,
  type Item,
  type Key,
  type Z,
} from "./city/survivorPose";
import { POSE_PX_PER_R } from "./city/survivorPoseBake";
import { SURV_POSE } from "./survivorPoseAnim";
import { shoeTurn, type PoseNow } from "./survivorPosePlan";
import type { SurvivorPoseTextures } from "./SurvivorPoseTextures";

const TAU = Math.PI * 2;
/**
 * Depth step between one survivor's pose layers (at most 18: 0.00018), and review H1: each survivor view gets its own
 * band (`POSE_BAND` × its band index 0–7, GameScene: the lowest free one; solo bots all share lobby slot 0, so not the
 * slot), so two survivors never interleave layer by layer (equal depths flickered with holes on hip weapons). Bands
 * 0–7 span −0.0008 … +0.00078 round the body depth: inside the ring (−0.001 above the darkness), the heal "+" (+0.001)
 * and far from the gunfire FX (10.15).
 */
const DZ = 0.00001;
const D0 = -0.0008;
export const POSE_BAND = 0.0002;
export const POSE_BANDS = 8;

/** Memoised frame names (no string per frame). */
const SHEEN_NAMES = new Map<string, readonly string[]>();
function sheenNames(name: string): readonly string[] {
  let s = SHEEN_NAMES.get(name);
  if (!s) {
    s = Array.from({ length: SHEEN_STEPS }, (_, k) => intern(`${name}_sheen${k}`));
    SHEEN_NAMES.set(name, s);
  }
  return s;
}
const TORSO_SHEEN_PACK = sheenNames(POSE_TORSO_PACK);
const TORSO_SHEEN_NOPACK = sheenNames(POSE_TORSO_NOPACK);
const GLOW_NAMES = new Map<string, string>();
function glowName(name: string): string {
  let s = GLOW_NAMES.get(name);
  if (!s) {
    s = intern(`${name}_glow`);
    GLOW_NAMES.set(name, s);
  }
  return s;
}

/** What the pose view needs from PlayerView this frame (a reused object). */
export interface PoseFrame {
  playerId: string;
  x: number;
  y: number;
  face: number;
  sway: number;
  breath: number;
  timeMs: number;
  alpha: number;
  tint: number;
  depth: number;
  glow: number;
  sheenStep: number;
  /** WK-B: walk distance (m) for the step clock, the travel angle from the facing, and how much the walk shows (0–1). */
  walkM: number;
  walkDir: number;
  walk: number;
}

/**
 * Story 9.3 (SP-A, DN-A, WK-B, BK-A; designer 2026-12-05): the survivor drawn from its pose pictures, composed exactly
 * as the approved page (`docs/art/9-3/src/bake.ts › drawSurvivor`): shoes, (tanks), torso, arms under the weapon, the
 * weapon, arms over it, arms over everything, head (+ propeller), glow; hip weapons under the torso; downed: weapon on
 * the ground, the downed body, head tipped back, arms last. Every sprite is made once (on first use) and only moved,
 * turned, framed and shown. The order (depths) changes only when the leading key's z changes.
 */
export class SurvivorPoseView {
  private made = false;
  private shoes: Phaser.GameObjects.Image[] = [];
  private tanks!: Phaser.GameObjects.Image;
  private torso!: Phaser.GameObjects.Image;
  private torsoSheen!: Phaser.GameObjects.Image;
  private head!: Phaser.GameObjects.Image;
  private weapon!: Phaser.GameObjects.Image;
  private weaponGlow!: Phaser.GameObjects.Image;
  private weaponSheen!: Phaser.GameObjects.Image;
  private item!: Phaser.GameObjects.Image;
  /** Arms per z group: [lead key, other key (crossfade)]. */
  private arms: Phaser.GameObjects.Image[][] = [];
  private downBody!: Phaser.GameObjects.Image;
  private all: Phaser.GameObjects.Image[] = [];
  private visible = false;
  private orderWz = "";
  private orderItem: Z | "" = "";
  private orderDepth = Number.NaN;
  private shownTint = -1;
  /** Head picture's origin and turn this frame (the propeller rides on it). */
  readonly headAt = { x: 0, y: 0, rotation: 0, scale: 1 };
  private readonly scale: number;
  /** The held weapon's picture name and its sheen / glow names (refreshed when it changes). */
  private wName = "";
  private wSheen: readonly string[] = [];
  private wGlow = "";
  /** Review M2: scratch hand points (no array per frame). */
  private readonly hA: [number, number] = [0, 0];
  private readonly hB: [number, number] = [0, 0];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly radiusM: number,
  ) {
    this.scale = radiusM / POSE_PX_PER_R;
  }

  private make(kit: string): void {
    this.made = true;
    const img = (): Phaser.GameObjects.Image => {
      const i = this.scene.add.image(0, 0, kit, KIT_SHOE).setVisible(false);
      this.all.push(i);
      return i;
    };
    this.shoes = [img(), img()];
    this.tanks = img();
    this.downBody = img();
    this.torso = img();
    this.torsoSheen = img().setBlendMode(Phaser.BlendModes.ADD);
    this.head = img();
    this.weapon = img();
    this.weaponSheen = img().setBlendMode(Phaser.BlendModes.ADD);
    this.weaponGlow = img().setBlendMode(Phaser.BlendModes.ADD);
    this.item = img();
    this.arms = ZS.map(() => [img(), img()]);
  }

  /** Hides every pose sprite (PlayerView shows today's body + gun instead). */
  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    for (const i of this.all) i.setVisible(false);
  }

  /** Pose pictures ready for this player and weapon (else PlayerView keeps its fallback). */
  ready(tex: SurvivorPoseTextures, playerId: string, weapon: string, downed: boolean): boolean {
    const kit = tex.kitKey;
    if (kit === null || tex.keyOf(playerId, "base") === null) return false;
    if (tex.frameInfo(kit, kitWeapon(weapon)) === undefined) return false; // a weapon with no held picture: today's body + gun
    return downed || tex.keyOf(playerId, familyOf(weapon)) !== null;
  }

  /** Puts sprite `i` on frame `name` of `key` with its pivot, at body point (lx, ly) r, turned `rot`, alpha `a`. */
  private place(i: Phaser.GameObjects.Image, tex: SurvivorPoseTextures, key: string, name: string, f: PoseFrame, lx: number, ly: number, rot: number, a: number, k = 1): void {
    if (i.texture.key !== key || i.frame.name !== name) {
      i.setTexture(key, name);
      const inf = tex.frameInfo(key, name);
      if (inf) i.setOrigin(inf.ox, inf.oy);
    }
    const c = Math.cos(f.face);
    const s = Math.sin(f.face);
    const bx = lx * f.breath;
    const by = ly * (1 + (f.breath - 1) * 0.6);
    const R = this.radiusM;
    i.setPosition(f.x + (c * bx - s * by) * R, f.y + (s * bx + c * by) * R)
      .setRotation(f.face + rot)
      .setScale(this.scale * f.breath * k)
      .setAlpha(a)
      .setVisible(a > 0.001);
  }

  /**
   * Draws the pose `p` of a player in state `ps`. Returns false (and hides) when the pictures aren't there.
   */
  update(tex: SurvivorPoseTextures, ps: PlayerState, weapon: string, p: PoseNow, f: PoseFrame): boolean {
    const kit = tex.kitKey;
    const down = ps.status === "downed";
    if (!this.ready(tex, f.playerId, weapon, down) || kit === null) {
      this.hide();
      return false;
    }
    if (!this.made) this.make(kit);
    this.visible = true;
    const base = tex.keyOf(f.playerId, "base") as string;
    if (f.tint !== this.shownTint) {
      this.shownTint = f.tint;
      for (const i of this.all) if (i.blendMode !== Phaser.BlendModes.ADD) i.setTint(f.tint);
    }
    const a = f.alpha;
    if (down) {
      this.downed(tex, kit, base, weapon, p, f);
      return true;
    }
    const fam = familyOf(weapon);
    const famKey = tex.keyOf(f.playerId, fam) as string;
    this.downBody.setVisible(false);
    // WK-B: shoulders roll with the steps; the shoes step toward the travel direction (strafe: sideways)
    const ph = (f.walkM / (2 * SURV_POSE.stepM)) * TAU;
    const roll = SURV_POSE.roll * Math.sin(ph) * f.walk;
    const bob = 1 + SURV_POSE.bob * Math.abs(Math.sin(ph)) * f.walk;
    for (let side = 0; side < 2; side++) {
      const sg = side === 0 ? -1 : 1;
      const st = SURV_POSE.stride * Math.sin(ph) * sg;
      const d = f.walkDir;
      this.place(this.shoes[side] as Phaser.GameObjects.Image, tex, kit, KIT_SHOE, f, st * Math.cos(d), sg * SURV_POSE.shoeSide + st * Math.sin(d), shoeTurn(d), a * f.walk);
    }
    const isFt = weapon === "flamethrower";
    const torsoRot = p.tw + roll;
    this.place(this.torso, tex, base, isFt ? POSE_TORSO_NOPACK : POSE_TORSO_PACK, f, p.lean, 0, torsoRot, a);
    const sn = (isFt ? TORSO_SHEEN_NOPACK : TORSO_SHEEN_PACK)[f.sheenStep] as string;
    if (tex.frameInfo(base, sn)) this.place(this.torsoSheen, tex, base, sn, f, p.lean, 0, torsoRot, a, 2); // half-size pictures
    else this.torsoSheen.setVisible(false);
    if (isFt) this.place(this.tanks, tex, kit, KIT_TANKS, f, p.lean, 0, torsoRot, a);
    else this.tanks.setVisible(false);
    // the weapon (shared picture) placed by the key, kicked back along the aim
    const wName = weapon === "chainsaw" && p.running ? KIT_SAW_RUNNING : weapon === "gas_torch" && p.noCan ? KIT_TORCH_NOCAN : kitWeapon(weapon);
    const kick = p.kick;
    this.place(this.weapon, tex, kit, wName, f, p.wx - kick, p.wy, p.wa, a);
    if (wName !== this.wName) {
      // the weapon's layer names, looked up only when the weapon picture changes (review R1-L1)
      this.wName = wName;
      this.wSheen = sheenNames(wName);
      this.wGlow = glowName(wName);
    }
    const ws = this.wSheen[f.sheenStep] as string;
    if (tex.frameInfo(kit, ws)) this.place(this.weaponSheen, tex, kit, ws, f, p.wx - kick, p.wy, p.wa, a, 2);
    else this.weaponSheen.setVisible(false);
    const wg = this.wGlow;
    if (tex.frameInfo(kit, wg)) this.place(this.weaponGlow, tex, kit, wg, f, p.wx - kick, p.wy, p.wa, a * f.glow);
    else this.weaponGlow.setVisible(false);
    // arms: the leading key decides the order this frame; the other key dissolves over it (the page's crossfade)
    const lead: Key = !p.b || p.mix < 0.5 ? p.a : p.b;
    const other: Key | null = !p.b ? null : lead === p.a ? p.b : p.a;
    const oa = !p.b ? 0 : p.mix < 0.5 ? 2 * p.mix : 2 * (1 - p.mix);
    for (let zi = 0; zi < ZS.length; zi++) {
      const z = ZS[zi] as Z;
      const pair = this.arms[zi] as Phaser.GameObjects.Image[];
      this.armsOf(pair[0] as Phaser.GameObjects.Image, tex, famKey, fam, lead, z, f, kick, a);
      this.armsOf(pair[1] as Phaser.GameObjects.Image, tex, famKey, fam, other, z, f, kick, a * Math.min(1, oa));
    }
    // the item in the support hand (under that hand, in its layer)
    const itemZ = zOf(fam, lead.id, "L");
    if (p.item) {
      const ha = handAtInto(p.a, p.a.L, this.hA);
      const hb = p.b ? handAtInto(p.b, p.b.L, this.hB) : ha;
      this.place(this.item, tex, kit, kitItem(p.item as Item), f, ha[0] + (hb[0] - ha[0]) * p.mix - kick, ha[1] + (hb[1] - ha[1]) * p.mix, -0.4, a);
    } else this.item.setVisible(false);
    // head: its own picture, turned round its centre
    const hx = HEAD_C[0] + p.lean + p.hx;
    this.headPlace(tex, base, f, hx, p.hd, bob, a);
    this.order(fam, lead.id, itemZ, f.depth);
    return true;
  }

  private armsOf(i: Phaser.GameObjects.Image, tex: SurvivorPoseTextures, key: string, fam: Family, k: Key | null, z: Z, f: PoseFrame, kick: number, a: number): void {
    if (!k || a <= 0.001 || (zOf(fam, k.id, "L") !== z && zOf(fam, k.id, "R") !== z)) {
      if (i.visible) i.setVisible(false);
      return;
    }
    this.place(i, tex, key, armsName(fam, k.id, z), f, -kick, 0, 0, a);
  }

  private headPlace(tex: SurvivorPoseTextures, base: string, f: PoseFrame, cx: number, hd: number, bob: number, a: number): void {
    // the picture's origin is the body centre: put HEAD_C at (cx, 0), turned by hd, scaled by bob
    const c = Math.cos(hd);
    const s = Math.sin(hd);
    const ox = cx - c * HEAD_C[0] * bob;
    const oy = -s * HEAD_C[0] * bob;
    this.place(this.head, tex, base, POSE_HEAD, f, ox, oy, hd, a, bob);
    this.headAt.x = this.head.x;
    this.headAt.y = this.head.y;
    this.headAt.rotation = f.face + hd;
    this.headAt.scale = bob;
  }

  private downed(tex: SurvivorPoseTextures, kit: string, base: string, weapon: string, p: PoseNow, f: PoseFrame): void {
    const a = f.alpha;
    for (const s of this.shoes) s.setVisible(false);
    this.tanks.setVisible(false);
    this.torso.setVisible(false);
    this.torsoSheen.setVisible(false);
    this.weaponSheen.setVisible(false);
    this.weaponGlow.setVisible(false);
    this.item.setVisible(false);
    // the weapon on the ground at the right hand
    const wa = DOWN_WEAPON.a;
    this.place(this.weapon, tex, kit, kitWeapon(weapon), f, DOWN_WEAPON.x + Math.cos(wa) * DOWN_WEAPON.along, DOWN_WEAPON.y + Math.sin(wa) * DOWN_WEAPON.along, wa, a);
    this.place(this.downBody, tex, base, POSE_DOWN_BODY, f, 0, 0, 0, a);
    this.headPlace(tex, base, f, DOWN_HEAD_X + HEAD_C[0], p.hd, 1, a);
    const lead = p.mix < 0.5 || !p.b ? p.a : p.b;
    const other = !p.b ? null : lead === p.a ? p.b : p.a;
    const oa = !p.b ? 0 : p.mix < 0.5 ? 2 * p.mix : 2 * (1 - p.mix);
    const top = this.arms[2] as Phaser.GameObjects.Image[];
    this.place(top[0] as Phaser.GameObjects.Image, tex, base, downArmsName(lead.id), f, 0, 0, 0, a);
    if (other && oa > 0.001) this.place(top[1] as Phaser.GameObjects.Image, tex, base, downArmsName(other.id), f, 0, 0, 0, a * Math.min(1, oa));
    else (top[1] as Phaser.GameObjects.Image).setVisible(false);
    for (let zi = 0; zi < 2; zi++) for (const i of this.arms[zi] as Phaser.GameObjects.Image[]) i.setVisible(false);
    this.order("down", lead.id, "top", f.depth);
  }

  /** Sets the depths for this order (only when it changed): bottom → top, the page's sprite order. */
  private order(fam: Family | "down", keyId: string, itemZ: Z, depth: number): void {
    const wz = fam === "down" ? "down" : weaponZ(fam, keyId);
    if (wz === this.orderWz && itemZ === this.orderItem && depth === this.orderDepth) return;
    this.orderWz = wz;
    this.orderItem = itemZ;
    this.orderDepth = depth;
    // review M2: depths written in order, no list or closure built
    const arms = this.arms;
    this.layerN = 0;
    this.layerBase = depth + D0;
    this.put(this.shoes[0]);
    this.put(this.shoes[1]);
    if (wz === "down") {
      this.put(this.weapon);
      this.put(this.downBody);
      this.put(this.head);
      this.putArms(2, arms, itemZ, false);
    } else if (wz === "over") {
      this.putTorso();
      this.putArms(0, arms, itemZ);
      this.putWeapon();
      this.putArms(1, arms, itemZ);
      this.putArms(2, arms, itemZ);
      this.put(this.head);
    } else {
      this.putArms(0, arms, itemZ);
      this.putWeapon();
      this.putArms(1, arms, itemZ);
      this.putTorso();
      this.putArms(2, arms, itemZ);
      this.put(this.head);
    }
    this.put(this.weaponGlow);
  }
  private layerN = 0;
  private layerBase = 0;
  private put(i: Phaser.GameObjects.Image | undefined): void {
    if (i) i.setDepth(this.layerBase + this.layerN++ * DZ);
  }
  private putArms(zi: number, arms: Phaser.GameObjects.Image[][], itemZ: Z, withItem = true): void {
    if (withItem && itemZ === ZS[zi]) this.put(this.item); // the item under its hand (a downed survivor holds none)
    const pair = arms[zi] as Phaser.GameObjects.Image[];
    this.put(pair[0]);
    this.put(pair[1]);
  }
  private putTorso(): void {
    this.put(this.tanks);
    this.put(this.torso);
    this.put(this.torsoSheen);
  }
  private putWeapon(): void {
    this.put(this.weapon);
    this.put(this.weaponSheen);
  }

  /** The depth of the head (the propeller layer goes just above it). */
  get headDepth(): number {
    return this.head?.depth ?? 0;
  }

  /** Tests: the sprites in depth order with their frame names (visible ones). */
  get layerOrder(): readonly string[] {
    return this.all.filter((i) => i.visible).sort((p, q) => p.depth - q.depth).map((i) => i.frame.name);
  }

  destroy(): void {
    for (const i of this.all) i.destroy();
    this.all = [];
    this.made = false;
  }
}
