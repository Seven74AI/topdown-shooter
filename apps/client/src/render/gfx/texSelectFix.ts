/**
 * Story 9.23 (item 1, the "Brute cut by straight edges" of 9.4's still 323): Phaser 4's batched sprite shader picks a
 * sprite's texture unit with an exact float test on an interpolated varying (`outTexDatum == float(INDEX)`, Phaser
 * 4.2.1 `GetTexture-glsl.js`), and a fragment that matches no unit is drawn transparent. A varying that is the same at
 * every vertex can still arrive a hair off its value (4.9999995) where the rasterizer's interpolation rounds, and
 * SwiftShader (headless Chromium, and Chrome's fallback on GPU-less machines) rounds per screen tile: blocks of a sprite
 * on a high texture unit vanish along screen-aligned edges, for a frame, depending on how many textures share the batch
 * (strike sheets near a Brute push its sheet to a high unit). Some phone GPUs round the same way (the well-known Pixi
 * v4 fix rounds the id).
 *
 * The fix rounds instead of matching: the chain `if (id < 0.5) … else if (id < 1.5) …` picks the nearest unit, so a
 * sprite always samples its own texture. It is applied where Phaser builds its shader programs (every
 * `ProgramManager` addition tagged with the texture chain), before any program compiles; the pixels of a well-rounded
 * GPU are unchanged.
 */

/** The texture chain's exact tests, as Phaser 4.2.1 writes them (`GetTexture-glsl.js`). */
const FIRST_EXACT = "if (outTexDatum == 0.0)";
const CASE_EXACT = "else if (outTexDatum == float(INDEX))";
/**
 * Review L3: the texture-resolution lookup's exact test (`GetTexRes-glsl.js`, tag `TEXRES`: used by TileSprite frames,
 * `smoothPixelArt` and lighting, none of which the game uses yet; a miss gives a zero resolution).
 */
const RES_EXACT = "if (texId == float(i))";

/** `header` with the texture chain's and the resolution lookup's exact tests replaced by nearest-unit tests. Pure. */
export function roundedTexSelect(header: string): string {
  return header
    .replace(FIRST_EXACT, "if (outTexDatum < 0.5)")
    .replace(CASE_EXACT, "else if (outTexDatum < float(INDEX) + 0.5)")
    .replace(RES_EXACT, "if (abs(texId - float(i)) < 0.5)");
}

interface AdditionLike {
  readonly additions?: { fragmentHeader?: string };
}

/** A shader addition with the rounded chain (the same object when it has nothing to round; a copy otherwise). */
export function roundedAddition<T extends AdditionLike>(a: T): T {
  const head = a?.additions?.fragmentHeader;
  if (typeof head !== "string" || (!head.includes(FIRST_EXACT) && !head.includes(RES_EXACT))) return a;
  return { ...a, additions: { ...a.additions, fragmentHeader: roundedTexSelect(head) } };
}

interface ProgramManagerProto {
  addAddition(addition: AdditionLike, index?: number): unknown;
  replaceAddition(name: string, addition: AdditionLike): unknown;
  __roundedTexSelect?: boolean;
}

/**
 * Wraps `ProgramManager.prototype.addAddition` / `replaceAddition` once so every texture chain is rounded. Call before
 * `new Phaser.Game` (`main.ts`). Returns false when the prototype isn't there (a Phaser without it: nothing to fix).
 */
export function installRoundedTexSelect(proto: ProgramManagerProto | undefined): boolean {
  if (!proto || typeof proto.addAddition !== "function" || typeof proto.replaceAddition !== "function") return false;
  if (proto.__roundedTexSelect) return true;
  const add = proto.addAddition;
  const replace = proto.replaceAddition;
  proto.addAddition = function (this: unknown, addition: AdditionLike, index?: number) {
    return add.call(this, roundedAddition(addition), index);
  };
  proto.replaceAddition = function (this: unknown, name: string, addition: AdditionLike) {
    return replace.call(this, name, roundedAddition(addition));
  };
  proto.__roundedTexSelect = true;
  return true;
}
