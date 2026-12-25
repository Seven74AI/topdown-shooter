import * as Phaser from "phaser";
import { ensureAtlases } from "../render/city/spriteAtlas";
import { loadStreetProps } from "../render/city/streetPropsAtlas";
import { fxAtlasReady, fxFamilies, loadFxAtlases } from "../render/fx/fxAtlases";
import { ensureBuildingsAtlas, pumpBuildingsAtlas } from "../render/city/buildingsAtlas";
import { charBakeProgress, ensureCharacterSheets, pumpCharacters } from "../render/city/charactersAtlas";
import { ensureBuildIcons } from "../render/city/buildIcons";
import { ensureBlastFxAtlas } from "../render/city/blastFxAtlas";
import { ensureBossTextures } from "../render/city/bossAtlas";
import { ensureBossRelit, finishBossRelitNow, requestBossLook } from "../render/city/bossRelit";
import { newDecalBake, pumpDecalBake } from "../render/city/groundDamageBake";
import { ensureConsumableIcons, CONSUMABLE_ICON_FRAMES, consumableIconUrl } from "../render/city/consumableIcons";
import { ensureFireFxAtlas } from "../render/city/fireFxAtlas";
import { ensureGearIcons, GEAR_ICON_FRAMES, gearIconUrl } from "../render/city/gearIcons";
import { ensureThrowFxAtlas } from "../render/city/throwArt";
import { ensurePingAtlas } from "../render/pingArt";
import { ensureHudWarnTextures } from "../render/city/hudWarnArt";
import { ensureHudPlates } from "../render/city/hudPlates";
import { ensureHeliAtlas } from "../render/city/heliArt";
import { ensureCrewAtlas, pumpCrewRelight } from "../render/city/crewArt";
import { CITY_MATERIALS_FRAMES, CITY_MATERIALS_KEY, CITY_MATERIALS_URL } from "../render/city/cityMaterialsAtlas";
import { ensureRoofFansWhole, ensureRoofLifeArt } from "../render/city/roofLifeArt";
import { ensureEventTextures } from "../render/city/eventArt";
import { ensureObjectiveArt, finishObjectiveArtNow } from "../render/city/objectiveBake";
import { ensureTurretArt, finishTurretArtNow } from "../render/city/turretBake";
import { ensureObjectiveFx } from "../render/city/objectiveFx";
import { ensureLootBagTextures } from "../render/city/lootBagAtlas";
import { loadBalance } from "@topdown/shared";
import { SurvivorLayerPool } from "../render/SurvivorLayerPool";
import { SurvivorPoseTextures } from "../render/SurvivorPoseTextures";
import { FAMILIES } from "../render/city/survivorPose";
import { WEAPON_ART, WEAPON_ICON_ART, tierMarkUrl, weaponIconUrl } from "../render/city/weaponArt";

/** One reviewable picture: where it lives in the game and its pixels as a PNG data URL. */
export interface Asset {
  readonly id: string; // `<texture>/<frame>` or `shop/<kind>/<name>`
  readonly group: string;
  readonly name: string;
  readonly w: number;
  readonly h: number;
  readonly url: string;
}

/** Texture keys Phaser makes itself (not game art). */
const PHASER_KEYS = new Set(["__DEFAULT", "__MISSING", "__WHITE", "__NORMAL"]);

/** One frame without its pixels (Story 10.13: the feedback page folds these into items first). */
export type FrameInfo = Omit<Asset, "url">;

/** Every texture the game draws in code, made the same way the game makes it, then cut into its named frames. */
export async function collectAssets(): Promise<Asset[]> {
  return collectSome(() => null);
}

/** How far the drawing got: `done` of `of` bake steps (the page yields between them). */
export type CollectProgress = (done: number, of: number) => void;

/**
 * Story 10.13: the same, but only the frames `pick` names (from the list of every frame) are encoded as PNGs (the
 * feedback page shows a few frames per item: encoding all ≈ 2,000 would cost a phone seconds and memory). Returns every
 * frame's info and the picked frames' pictures. The HTML shop's pictures (already data URLs) are always included.
 */
export async function collectPicked(pick: (frames: readonly FrameInfo[]) => ReadonlySet<string>, progress?: CollectProgress): Promise<{ frames: FrameInfo[]; urls: Map<string, string> }> {
  const assets = await collectSome((all) => pick(all), progress);
  return { frames: assets.map(({ id, group, name, w, h }) => ({ id, group, name, w, h })), urls: new Map(assets.filter((a) => a.url !== "").map((a) => [a.id, a.url])) };
}

/**
 * Lets the browser breathe between two bake steps: a real pause (≈ 4 frames), so the page paints and its other timers run
 * (a 0 ms timeout let the next step run first). The order of the steps is unchanged.
 */
const breathe = (): Promise<void> => new Promise((r) => setTimeout(r, 60));

/**
 * The characters are by far the longest part (every new zombie adds to it): cut into this many bake steps. One step took
 * 33 s on a CI shard once the Chained were in.
 */
const CHARACTER_STEPS = 6;
/** Bakes characters on the spot until this share of them (0–1) is done; at 1 until nothing is left. */
function bakeCharacters(share: number): void {
  while (pumpCharacters(Infinity, 250)) {
    const { landed, total } = charBakeProgress();
    if (share < 1 && landed >= share * total) return;
  }
}

/** `pick` null = every frame (the gallery). Unpicked frames come back with an empty `url`. */
async function collectSome(pick: (frames: FrameInfo[]) => ReadonlySet<string> | null, progress?: CollectProgress): Promise<Asset[]> {
  // the HUD plates paint their labels in the bundled face: wait for it so the export shows the real look
  await Promise.all([document.fonts.load('700 20px Oswald'), document.fonts.load('600 20px Oswald')]).catch(() => undefined);
  return new Promise((resolve, reject) => {
    class Collect extends Phaser.Scene {
      // Story 9.14: the street props atlas image, loaded before the downtown atlas is cut (as the game's Boot scene)
      preload(): void {
        loadStreetProps(this, false);
        this.load.image(CITY_MATERIALS_KEY, CITY_MATERIALS_URL); // Story 9.2 (PL-A): Downtown's materials atlas, shown with its tiles as frames
        loadFxAtlases(this, false); // Story 9.6: every photoreal FX atlas found (one per family), cut below like the rest
      }
      create(): void {
        void this.bake();
      }
      private async bake(): Promise<void> {
        try {
          // the bake, in the game's order, cut into steps of a few seconds at most (a phone's main thread is never blocked
          // for the whole bake; the feedback page's browser check waits for it step by step, each well inside CI's 30 s)
          const steps: (() => void)[] = [
            () => {
              ensureAtlases(this);
              for (const family of fxFamilies()) fxAtlasReady(this, family); // Story 9.6: the landed FX atlas images → fx_<family> textures
            },
            () => {
              ensureBuildingsAtlas(this, { worker: false }); // baked on the spot below, not in a worker
              pumpBuildingsAtlas(Infinity, Infinity); // the relit pictures, all of them, before the frames are cut
            },
            () => {
              ensureCharacterSheets(this, { worker: false }); // Story 9.13: the relit characters (walk loops, glow, sheen, veins), baked below
            },
            ...Array.from({ length: CHARACTER_STEPS }, (_, i) => () => bakeCharacters((i + 1) / CHARACTER_STEPS)),
            () => {
              // Story 9.3: the pose pictures (the shared kit, the default look's base and every family), baked on the spot
              const poses = new SurvivorPoseTextures(this);
              poses.setLook("gallery", "", 1);
              for (const fam of FAMILIES) poses.need("gallery", fam);
              for (let i = 0; i < 40 && pumpCharacters(Infinity, Infinity); i++);
            },
            () => {
              ensureBuildIcons(this);
              ensureBlastFxAtlas(this);
              ensureBossTextures(this);
            },
            () => {
              ensureBossRelit(this, { worker: false }); // Story 9.15: the relit Behemoth (one look in the sheets: BH1), baked on the spot
              requestBossLook(0);
              finishBossRelitNow();
            },
            () => {
              pumpDecalBake(this, newDecalBake(), Number.POSITIVE_INFINITY); // Story 9.21 (GD-R): the ground damage family, at once
              ensureConsumableIcons(this);
              ensureFireFxAtlas(this);
              ensureGearIcons(this);
              ensureThrowFxAtlas(this);
              ensurePingAtlas(this); // Story 8.7: the four ping icons, their words, the button glyph, the edge arrow tip
              ensureHudWarnTextures(this);
              ensureHudPlates(this); // Story 9.7a: the in-play HUD's H1 plates, discs, Ready and the lifted weapon icons
            },
            () => {
              ensureHeliAtlas(this);
              ensureCrewAtlas(this); // Story 9.2 (CR-A): the crew chief, relit on the spot below
              pumpCrewRelight(Number.POSITIVE_INFINITY);
              if (this.textures.exists(CITY_MATERIALS_KEY)) {
                const tex = this.textures.get(CITY_MATERIALS_KEY);
                for (const [name, f] of Object.entries(CITY_MATERIALS_FRAMES)) tex.add(name, 0, f.x, f.y, f.w, f.h);
              }
              ensureEventTextures(this);
              ensureLootBagTextures(this, loadBalance().loot.glint.rimAlpha); // Story 7.12: the five loot bags, ring, glint, badge
              ensureRoofLifeArt(this); // Story 9.24: the roof fans' layers and the smoke / steam puffs
              ensureRoofFansWhole(this); // …and the fans put together
              new SurvivorLayerPool(this);
            },
            () => {
              // Story 14.5: the side objectives (Generator, Ammo trucks, Radios), their lights, ring and marker
              const obj = loadBalance().objectives;
              ensureObjectiveFx(this, [...new Set([obj.generator.holdS, obj.truck.holdS, obj.radio.holdS])], obj.ringM);
              ensureObjectiveArt(this, { worker: false });
              finishObjectiveArtNow();
            },
            () => {
              ensureTurretArt(this, { worker: false }); // Story 14.6: both looks, both smart parts, every step of damage
              finishTurretArtNow();
            },
          ];
          progress?.(0, steps.length + 1);
          for (const [i, step] of steps.entries()) {
            step();
            progress?.(i + 1, steps.length + 1);
            await breathe();
          }
          const art = textureAssets(this, pick); // before the game (and its textures) is destroyed below
          progress?.(steps.length + 1, steps.length + 1);
          void shopAssets().then((shop) => resolve([...art, ...shop]), reject);
        } catch (e) {
          reject(e);
        }
        this.game.destroy(false);
      }
    }
    new Phaser.Game({ type: Phaser.CANVAS, parent: "phaser", width: 8, height: 8, scene: Collect, banner: false, audio: { noAudio: true } });
  });
}

function textureAssets(scene: Phaser.Scene, pick: (frames: FrameInfo[]) => ReadonlySet<string> | null): Asset[] {
  const out: Asset[] = [];
  const cuts: { src: HTMLCanvasElement | HTMLImageElement; f: Phaser.Textures.Frame }[] = [];
  for (const key of scene.textures.getTextureKeys().sort()) {
    if (PHASER_KEYS.has(key) || /^[0-9a-f]{8}-/.test(key)) continue; // Phaser's own (uuid keys: its blank canvas)
    const tex = scene.textures.get(key);
    const src = tex.getSourceImage() as HTMLCanvasElement | HTMLImageElement;
    const names = tex.getFrameNames(false).sort();
    const frames = names.length ? names.map((n) => tex.get(n)) : [tex.get()];
    for (const f of frames) {
      const w = f.cutWidth;
      const h = f.cutHeight;
      if (w <= 0 || h <= 0) continue;
      const name = names.length ? f.name : key;
      out.push({ id: `${key}/${name}`, group: key, name, w, h, url: "" });
      cuts.push({ src, f });
    }
  }
  const picked = pick(out.map(({ id, group, name, w, h }) => ({ id, group, name, w, h })));
  return out.map((a, i) => {
    if (picked && !picked.has(a.id)) return a;
    const { src, f } = cuts[i] as (typeof cuts)[number];
    const c = document.createElement("canvas");
    c.width = a.w;
    c.height = a.h;
    c.getContext("2d")?.drawImage(src, f.cutX, f.cutY, a.w, a.h, 0, 0, a.w, a.h);
    return { ...a, url: c.toDataURL("image/png") };
  });
}

/** The pictures the HTML shop draws outside Phaser (weapon side views per level, gear, consumables, tier plates). */
async function shopAssets(): Promise<Asset[]> {
  const out: Asset[] = [];
  const seen = new Set<string>();
  const pending: Promise<void>[] = [];
  const add = (group: string, name: string, url: string | null): void => {
    if (!url || seen.has(url)) return; // levels that share a look are shown once
    seen.add(url);
    const img = new Image();
    img.src = url;
    pending.push(img.decode().then(() => void out.push({ id: `${group}/${name}`, group, name, w: img.naturalWidth, h: img.naturalHeight, url })));
  };
  const weapons = [...new Set([...Object.keys(WEAPON_ART), ...Object.keys(WEAPON_ICON_ART)])].sort();
  for (const w of weapons) for (let lv = 1; lv <= 4; lv++) add("shop_weapon_icons", `${w}_level${lv}`, weaponIconUrl(w, lv));
  for (const g of Object.keys(GEAR_ICON_FRAMES).sort()) add("shop_gear_icons", g, gearIconUrl(g));
  for (const c of Object.keys(CONSUMABLE_ICON_FRAMES).sort()) add("shop_consumable_icons", c, consumableIconUrl(c));
  for (let lv = 1; lv <= 4; lv++) add("shop_tier_plates", `level${lv}`, tierMarkUrl(lv));
  await Promise.all(pending);
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
