import type * as Phaser from "phaser";
import { clientLog, errorText, textureFailures } from "../../debug/clientLog";
import { RebuildPhase, textureRegistry } from "../gfx/textureRegistry";

/**
 * Story 13.10a (B1, B2, B6): a code-drawn texture. A plain Phaser `Texture` whose one source is the canvas, plus
 * `refresh()`: re-uploads the canvas to the GPU (what `CanvasTexture.refresh()` did: `source[0].update()`).
 */
export type GeneratedTexture = Phaser.Textures.Texture & { refresh(): GeneratedTexture };

/** Textures that are the B2 placeholder (nothing on screen): no repaint is registered for them. */
const placeholders = new WeakSet<object>();

/** True when `tex` is a B2 placeholder (a texture that failed to be made: nothing on screen). One WeakSet lookup. */
export function isPlaceholderTexture(tex: object | null | undefined): boolean {
  return !!tex && placeholders.has(tex);
}

/** B4 (10.6-B7): the error text of a note, without the page's origin (`https://host`, `capacitor://localhost`). */
const noteError = (e: unknown): string => errorText(e).replace(/[a-z][\w+.-]*:\/\/[^/\s)]*/gi, "");

function refreshTexture(this: GeneratedTexture): GeneratedTexture {
  this.source[0]?.update();
  return this;
}

/**
 * B1: makes the texture without a pixel copy. `textures.addCanvas` builds a `CanvasTexture`, whose constructor reads
 * the whole canvas with `getImageData` (Phaser 4.2.1 `CanvasTexture.js:118`): a copy we never read (Story 4.9 dropped
 * it) and the call that threw `InvalidStateError` on the 13.1 iOS Simulator (spike F10). `textures.create` makes the
 * same texture without it (`TextureManager.js:1316`); what `addCanvas` / the `CanvasTexture` constructor did besides
 * the copy is done here: the `__BASE` frame of the given size, the context with `willReadFrequently` (a no-op when
 * the canvas already has one, as before), and the `addtexture` events. `w` / `h`: the frame size (the canvas size, or
 * the B2 placeholder's lost size on its 1 × 1 canvas). Null when the key is in use.
 */
function makeTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, w: number, h: number): GeneratedTexture | null {
  const textures = scene.textures;
  if (textures.exists(key)) return null;
  canvas.getContext("2d", { willReadFrequently: true });
  const tex = textures.create(key, canvas, w, h) as GeneratedTexture | null;
  if (!tex) return null;
  tex.add("__BASE", 0, 0, 0, w, h);
  tex.refresh = refreshTexture;
  textures.emit("addtexture", key, tex);
  textures.emit(`addtexture-${key}`, tex);
  return tex;
}

/** Drops a half-made texture of a failed try, so the retry (or the placeholder) can use the key. */
function dropFailed(scene: Phaser.Scene, key: string): void {
  try {
    if (scene.textures.exists(key)) scene.textures.remove(key);
  } catch {
    /* the retry reports the key in use: the placeholder path handles that too */
  }
}

/**
 * Stories 4.9, 13.10a (B1, B2, B4): THE one place a code-drawn canvas becomes a texture. Null when `key` already
 * exists. Never throws: a failed try is logged (`texture_failed`) and retried once; when the retry fails too, a
 * placeholder takes the key (a 1 × 1 transparent canvas whose `__BASE` keeps the canvas size): callers add their
 * frames to it as usual and `scene.add.image(x, y, key, frame)` works, with nothing on screen.
 */
export function addCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): GeneratedTexture | null {
  if (scene.textures.exists(key)) return null;
  const w = canvas.width;
  const h = canvas.height;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return makeTexture(scene, key, canvas, w, h);
    } catch (e) {
      textureFailures.textures++;
      clientLog.note("texture_failed", { key, w, h, attempt, fallback: attempt === 2, error: noteError(e) });
      dropFailed(scene, key);
    }
  }
  try {
    const blank = document.createElement("canvas");
    blank.width = 1;
    blank.height = 1;
    const tex = makeTexture(scene, key, blank, w, h);
    if (tex) placeholders.add(tex);
    return tex;
  } catch (e) {
    // Even a 1 × 1 texture failed: no texture under the key (Phaser shows its missing texture, nothing throws).
    textureFailures.textures++;
    clientLog.note("texture_failed", { key, w: 1, h: 1, attempt: 3, fallback: false, error: noteError(e) });
    dropFailed(scene, key);
    return null;
  }
}

/**
 * Story 13.10a (B3): the scene's second net. Runs one texture generator (`ensure…()`) at a scene's or view's
 * construction; if it throws for any reason, logs it (`texture_gen_failed`) and goes on, so `create` never stops
 * halfway (spike F10: an uncaught throw there was the black screen). Never per frame.
 */
export function guardTextures(gen: string, make: () => void): void {
  try {
    make();
  } catch (e) {
    textureFailures.generators++;
    clientLog.note("texture_gen_failed", { gen, error: noteError(e) });
  }
}

/** Lets the browser free a canvas's pixels at once (Safari keeps them until the size is 0). */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Story 4.13: a canvas texture drawn by `paint` (the whole canvas, from game code) that the texture
 * registry can draw again after a lost WebGL context or a lost 2D canvas (`render/gfx/textureRegistry.ts`).
 * Paints now, adds the texture (frames via `addFrames`) and registers the repaint: the canvas is reset
 * to its size (transparent, fresh state, even after the browser emptied it), painted again and re-uploaded.
 * Keeps no copy of the pixels. Returns null when `key` already exists (nothing is registered then).
 */
export function addGeneratedTexture(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement,
  paint: (g: CanvasRenderingContext2D) => void,
  addFrames?: (tex: GeneratedTexture) => void,
  phase: RebuildPhase = RebuildPhase.atlas,
): GeneratedTexture | null {
  if (scene.textures.exists(key)) return null;
  const w = canvas.width;
  const h = canvas.height;
  paint(canvas.getContext("2d") as CanvasRenderingContext2D);
  const tex = addCanvasTexture(scene, key, canvas);
  if (!tex) return null;
  addFrames?.(tex);
  if (placeholders.has(tex)) {
    // B2: nothing to repaint (the texture failed); a restore only re-uploads the 1 × 1 placeholder.
    textureRegistry.register(key, phase, () => tex.refresh(), []);
    return tex;
  }
  const probe = probeFor(canvas, tex);
  textureRegistry.register(
    key,
    phase,
    () => {
      canvas.width = w; // resets the canvas (also restores a size the browser dropped)
      canvas.height = h;
      paint(canvas.getContext("2d") as CanvasRenderingContext2D);
      tex.refresh();
    },
    [canvas],
    probe,
  );
  return tex;
}

/** Frames whose centre pixel is checked by the probe (a few reads of 1 px each, never the whole canvas). */
const PROBE_FRAMES = 6;

/**
 * Story 4.13: a cheap "are the pixels still there?" check for a painted canvas: remembers up to
 * PROBE_FRAMES frame centres that are opaque now; later, any of them reading transparent means the
 * browser emptied the canvas (Android may do that to GPU canvases in the background). undefined
 * when no opaque centre was found (nothing to check).
 */
function probeFor(canvas: HTMLCanvasElement, tex: GeneratedTexture): (() => boolean) | undefined {
  const g = canvas.getContext("2d");
  if (!g) return undefined;
  const pts: [number, number][] = [];
  const candidates: [number, number][] = [];
  for (const name of tex.getFrameNames()) {
    const f = tex.get(name);
    candidates.push([f.cutX + (f.cutWidth >> 1), f.cutY + (f.cutHeight >> 1)]);
  }
  if (candidates.length === 0) candidates.push([canvas.width >> 1, canvas.height >> 1]);
  try {
    for (const [x, y] of candidates) {
      if (pts.length >= PROBE_FRAMES) break;
      if ((g.getImageData(x, y, 1, 1).data[3] ?? 0) > 0) pts.push([x, y]);
    }
  } catch {
    return undefined; // a tainted or lost canvas: no probe
  }
  if (pts.length === 0) return undefined;
  return () => {
    if (canvas.width === 0) return false;
    const c = canvas.getContext("2d");
    if (!c) return false;
    for (const [x, y] of pts) if ((c.getImageData(x, y, 1, 1).data[3] ?? 0) === 0) return false;
    return true;
  };
}

let mirrorSeq = 0;
const mirrorKeys = new WeakMap<HTMLCanvasElement, string>();

/**
 * Story 10.2 (T3, GPU darkness): a texture of a canvas that ANOTHER owner paints and registers for repaint (the light
 * stamps, the fog ring and noise: `textureRegistry` phase `cache` draws them again). On a restore this only re-uploads
 * the canvas (phase `atlas`, after its owner's repaint); it never resets or paints it. One texture per canvas per
 * page (the key is kept). `refreshMirror` re-uploads after the owner repainted it at run time (the fog ring).
 */
export function addMirrorTexture(scene: Phaser.Scene, canvas: HTMLCanvasElement): string {
  let key = mirrorKeys.get(canvas);
  if (key && scene.textures.exists(key)) return key;
  key ??= `fx_mirror_${mirrorSeq++}`;
  mirrorKeys.set(canvas, key);
  const tex = addCanvasTexture(scene, key, canvas);
  if (tex) textureRegistry.register(key, RebuildPhase.atlas, () => tex.refresh(), []);
  return key;
}

/** Review L2: drops a canvas's mirror texture and its registry entry (a view's own canvases, at its destroy). */
export function removeMirror(scene: Phaser.Scene, canvas: HTMLCanvasElement): void {
  const key = mirrorKeys.get(canvas);
  if (!key) return;
  textureRegistry.unregister(key);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  mirrorKeys.delete(canvas);
}

/** Re-uploads a mirror texture after its owner repainted the canvas. */
export function refreshMirror(scene: Phaser.Scene, canvas: HTMLCanvasElement): void {
  const key = mirrorKeys.get(canvas);
  if (key && scene.textures.exists(key)) (scene.textures.get(key) as GeneratedTexture).refresh();
}

/**
 * Story 10.2 (T3): a GPU texture its owner draws EVERY frame (the blackout darkness and its fog), made here so the
 * Story 4.13 rule holds (one place makes textures). Its registry entry repaints nothing: the next frame draws it
 * again after a lost context. Replaces a leftover of the same key (a restarted scene's). Null without WebGL.
 */
export function addFrameTexture(scene: Phaser.Scene, key: string, w: number, h: number): Phaser.Textures.DynamicTexture | null {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const dt = scene.textures.addDynamicTexture(key, w, h);
  if (dt) textureRegistry.register(key, RebuildPhase.bake, () => {}, []);
  return dt;
}

/** Drops a frame texture and its registry entry. */
export function removeFrameTexture(scene: Phaser.Scene, key: string): void {
  textureRegistry.unregister(key);
  if (scene.textures.exists(key)) scene.textures.remove(key);
}
