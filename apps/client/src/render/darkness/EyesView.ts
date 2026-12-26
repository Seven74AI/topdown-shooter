import type * as Phaser from "phaser";
import { ZOMBIE_STATE, ZOMBIE_TYPES, isBlackout, type Balance, type World } from "@topdown/shared";
import { ATLAS_FX, EYES_PX_PER_M, FX_EYES, FX_EYES_BRUTE } from "../city/spriteAtlas";
import { aboveDarkness } from "./aboveDark";
import type { Lookers } from "../split/lookers";

/** Eye alpha (D5, main2.js › eyes: rgba(236,226,150,0.9)). */
export const EYES_ALPHA = 0.9;
/** How far ahead of the body centre the eyes sit, as a share of the body radius (0.13 m on a 0.35 m Walker). */
export const EYES_FORWARD_K = 0.13 / 0.35;
const BRUTE = ZOMBIE_TYPES.indexOf("brute");
const LOOTER = ZOMBIE_TYPES.indexOf("looter");
const FIREFIGHTER = ZOMBIE_TYPES.indexOf("firefighter");
const LINEMAN = ZOMBIE_TYPES.indexOf("lineman");
const GRABBER = ZOMBIE_TYPES.indexOf("grabber");
const CHAINED = ZOMBIE_TYPES.indexOf("chained");
const DOG = ZOMBIE_TYPES.indexOf("chained_dog");

/** Reads the zombies' drawn images (ZombieView). */
export interface DrawnZombies {
  drawnImage(id: number): { x: number; y: number; rotation: number; alpha?: number } | undefined;
  /** Story 14.3: a warning or screaming Screamer: its head is thrown back and shows its face. */
  faceUp?(id: number): boolean;
  /** Story 15.4: a Stalker's eyes (m ahead of its middle); 0: where every zombie's are. */
  eyesAheadM?(id: number): number;
  /** Story 15.7: how far ahead of a Grabber's middle its face is now (m): the head goes back in the warning and forward in the hold. */
  faceAheadM?(id: number): number;
}

/** Story 14.3: the thrown-back face's sockets: nearer the neck (m) and closer together (× the eyes' size). */
const FACE_UP_FORWARD_M = 0.05;
const FACE_UP_K = 0.7;
/** Story 15.3: a Looter's small head is over its shoulders, behind the bag in its arms: nearer its middle (m) and closer together. */
const LOOTER_FORWARD_M = 0.08;
/** Story 15.5: a Firefighter's helmet covers its head: they show at its front edge, where the mask is, closer together. */
const FIREFIGHTER_FORWARD_M = 0.24;
/** Story 15.6: a Lineman's hard hat too: they show under the front of its peak. */
const LINEMAN_FORWARD_M = 0.31;

/**
 * Story 6.3 (AC 8, F4, D5): two pale eyes above the darkness on every drawn zombie within `eyesM`
 * of my survivor (6.4 may pass a smaller fog radius), lit or not, at its head along its drawn
 * facing; bigger on a Brute. Pooled images (≤ `maxEyes`, one FX-atlas frame each), depth
 * `ABOVE_DARK.eyes`, only while `isBlackout` (hidden and idle otherwise: F9). A zombie beyond the
 * radius gets no eyes (it stays under the darkness).
 */
export class EyesView {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  /** What each pooled image shows: 0 the eyes, 1 a Brute's, 2 a thrown-back face's, 3 a Looter's, 4 a Firefighter's, 5 a Lineman's, 6 a Grabber's (that size too), 7 one of the Chained's. */
  private readonly kind: Uint8Array;
  private shown = 0;
  private readonly radius: Float32Array;

  constructor(scene: Phaser.Scene, balance: Balance) {
    const max = balance.decay.blackout.maxEyes;
    this.kind = new Uint8Array(max);
    this.radius = new Float32Array(ZOMBIE_TYPES.length);
    ZOMBIE_TYPES.forEach((t, i) => (this.radius[i] = balance.zombies.types[t]?.radiusM ?? 0.35));
    for (let i = 0; i < max; i++) {
      const img = scene.add.image(0, 0, ATLAS_FX, FX_EYES).setAlpha(EYES_ALPHA).setVisible(false);
      img.setDisplaySize(16 / EYES_PX_PER_M, 40 / EYES_PX_PER_M);
      this.pool.push(aboveDarkness(img, "eyes"));
    }
  }

  /** Eyes drawn this frame (tests, the perf overlay). */
  get drawn(): number {
    return this.shown;
  }

  /** One frame: my survivor's drawn position; `radiusM` = `eyesM` (or 6.4's fog edge). Story 16.5: `lookers` (a TV's view) instead of the one place. */
  update(world: World, zombies: DrawnZombies, meX: number, meY: number, radiusM: number, lookers: Lookers | null = null): void {
    let n = 0;
    if (isBlackout(world)) {
      const z = world.zombies;
      const r2 = radiusM * radiusM;
      const max = this.pool.length;
      for (let i = 0; i < z.aliveCount && n < max; i++) {
        const id = z.aliveIds[i] as number;
        const d = zombies.drawnImage(id);
        // Story 15.2: a Sleeper getting up is long and low, its head far from where a standing one's is: its eyes show once it stands
        if (!d || z.state[id] === ZOMBIE_STATE.RISING) continue;
        const dx = d.x - meX;
        const dy = d.y - meY;
        const seen = lookers ? lookers.near(d.x, d.y, radiusM) : dx * dx + dy * dy > r2 ? 0 : 1;
        if (seen === 0) continue;
        const type = z.type[id] as number;
        const kind = type === BRUTE ? 1 : zombies.faceUp?.(id) === true ? 2 : type === LOOTER ? 3 : type === FIREFIGHTER ? 4 : type === LINEMAN ? 5 : type === GRABBER ? 6 : type === CHAINED || type === DOG ? 7 : 0;
        const fwd = kind === 2 ? FACE_UP_FORWARD_M : kind === 3 ? LOOTER_FORWARD_M : kind === 4 ? FIREFIGHTER_FORWARD_M : kind === 5 ? LINEMAN_FORWARD_M : kind >= 6 && zombies.faceAheadM ? zombies.faceAheadM(id) : zombies.eyesAheadM?.(id) || (this.radius[type] ?? 0.35) * EYES_FORWARD_K;
        const img = this.pool[n] as Phaser.GameObjects.Image;
        if (this.kind[n] !== kind || !img.visible) {
          this.kind[n] = kind;
          img.setFrame(kind === 1 ? FX_EYES_BRUTE : FX_EYES);
          if (kind === 1) img.setDisplaySize(24 / EYES_PX_PER_M, 64 / EYES_PX_PER_M);
          else {
            const k = kind >= 2 ? FACE_UP_K : 1;
            img.setDisplaySize((16 / EYES_PX_PER_M) * k, (40 / EYES_PX_PER_M) * k);
          }
          img.setVisible(true);
        }
        const a = d.rotation;
        // Story 6.4: the eyes fade with their zombie at the fog edge (a hidden zombie is not drawn: no eyes).
        const fade = EYES_ALPHA * (d.alpha ?? 1) * seen;
        if (img.alpha !== fade) img.setAlpha(fade);
        img.setPosition(d.x + Math.cos(a) * fwd, d.y + Math.sin(a) * fwd).setRotation(a);
        n++;
      }
    }
    for (let i = n; i < this.shown; i++) (this.pool[i] as Phaser.GameObjects.Image).setVisible(false);
    this.shown = n;
  }

  destroy(): void {
    for (const img of this.pool) img.destroy();
    this.pool.length = 0;
  }
}
