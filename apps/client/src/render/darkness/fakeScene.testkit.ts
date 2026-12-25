/**
 * Story 6.3 (test helper, no DOM, no Phaser): a scene stand-in with chainable fake game objects, a
 * fake texture manager, and fake canvases whose 2D context records what the darkness paints. Enough
 * to test what the darkness views draw and when, not a renderer.
 */
export class FakeObject {
  x = 0;
  y = 0;
  depth = 0;
  visible = true;
  alpha = 1;
  rotation = 0;
  frame = "";
  texture = "";
  displayWidth = 0;
  displayHeight = 0;
  blend = 0;
  tint = 0;
  /** -1: never set. */
  tintMode = -1;
  destroyed = false;
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  setRotation(r: number): this {
    this.rotation = r;
    return this;
  }
  flipY = false;
  setFlipY(v: boolean): this {
    this.flipY = v;
    return this;
  }
  setFrame(f: string): this {
    this.frame = f;
    return this;
  }
  setTexture(t = "", f?: string): this {
    this.texture = (t as string | undefined) ?? ""; // (a view reads `texture.key` of a fake, which has none)
    if (f !== undefined) this.frame = f;
    return this;
  }
  setDisplaySize(w: number, h: number): this {
    this.displayWidth = w;
    this.displayHeight = h;
    return this;
  }
  /** Story 16.5: the part of the texture that is drawn (its px), null: all. */
  crop: { x: number; y: number; w: number; h: number } | null = null;
  setCrop(x: number, y: number, w: number, h: number): this {
    this.crop = { x, y, w, h };
    return this;
  }
  get isCropped(): boolean {
    return this.crop !== null;
  }
  set isCropped(on: boolean) {
    if (!on) this.crop = null;
  }
  setOrigin(): this {
    return this;
  }
  setScale(): this {
    return this;
  }
  setBlendMode(b: number): this {
    this.blend = b;
    return this;
  }
  setTint(t: number): this {
    this.tint = t;
    return this;
  }
  clearTint(): this {
    return this;
  }
  setTintMode(m: number): this {
    this.tintMode = m;
    return this;
  }
  /** Story 7.9 (L3): the last stroke colour (the slot ring). */
  strokeColor = -1;
  setStrokeStyle(_w?: number, color?: number): this {
    if (color !== undefined) this.strokeColor = color;
    return this;
  }
  fillStyle(): this {
    return this;
  }
  fillRect(): this {
    return this;
  }
  strokes = 0;
  lineAlpha = 0;
  lineStyle(_w: number, _c: number, a = 1): this {
    this.lineAlpha = a;
    return this;
  }
  strokeCircle(): this {
    this.strokes++;
    return this;
  }
  /** Story 7.12: arcs (the loot badge's ring). */
  arcs = 0;
  beginPath(): this {
    return this;
  }
  arc(): this {
    this.arcs++;
    return this;
  }
  /** Story 15.6: the last line drawn, point by point. */
  readonly line: [number, number][] = [];
  moveTo(x: number, y: number): this {
    this.line.length = 0;
    this.line.push([x, y]);
    return this;
  }
  lineTo(x: number, y: number): this {
    this.line.push([x, y]);
    return this;
  }
  strokePath(): this {
    this.strokes++;
    return this;
  }
  clear(): this {
    this.strokes = 0;
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

/** One recorded 2D call. */
export interface CtxOp {
  op: string;
  alpha: number;
  comp: string;
  fill: unknown;
  args: readonly unknown[];
}

export class FakeCtx {
  readonly ops: CtxOp[] = [];
  globalAlpha = 1;
  globalCompositeOperation = "source-over";
  fillStyle: unknown = "#000";
  strokeStyle: unknown = "#000";
  lineWidth = 1;
  private rec(op: string, args: readonly unknown[]): void {
    this.ops.push({ op, alpha: this.globalAlpha, comp: this.globalCompositeOperation, fill: this.fillStyle, args });
  }
  setTransform(...a: number[]): void {
    this.rec("setTransform", a);
  }
  clearRect(...a: number[]): void {
    this.rec("clearRect", a);
  }
  fillRect(...a: number[]): void {
    this.rec("fillRect", a);
  }
  drawImage(...a: unknown[]): void {
    this.rec("drawImage", a);
  }
  beginPath(): void {}
  closePath(): void {}
  moveTo(): void {}
  lineTo(): void {}
  arc(): void {}
  fill(): void {
    this.rec("fill", []);
  }
  createRadialGradient(): { stops: [number, string][]; addColorStop(at: number, c: string): void } {
    const g = { stops: [] as [number, string][], addColorStop: (at: number, c: string) => void g.stops.push([at, c]) };
    return g;
  }
  createLinearGradient(): { addColorStop(): void } {
    return { addColorStop: () => {} };
  }
  /** Story 6.4: the fog noise and the CO2 pattern. */
  createImageData(w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } {
    return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  }
  putImageData(): void {
    this.rec("putImageData", []);
  }
  createPattern(): object {
    return { pattern: true };
  }
  /** Ops of one kind. */
  count(op: string): number {
    return this.ops.filter((o) => o.op === op).length;
  }
  clear(): void {
    this.ops.length = 0;
  }
}

export interface FakeCanvas {
  width: number;
  height: number;
  ctx: FakeCtx;
  getContext(): FakeCtx;
  addEventListener(): void;
  removeEventListener(): void;
}

export function fakeCanvas(): FakeCanvas {
  const ctx = new FakeCtx();
  return { width: 0, height: 0, ctx, getContext: () => ctx, addEventListener: () => {}, removeEventListener: () => {} };
}

/** Story 10.2 (B8): one recorded DynamicTexture command (the GPU darkness path). */
export interface DtCmd {
  op: "clear" | "fill" | "stamp" | "repeat" | "render";
  key?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rgb?: number;
  alpha?: number;
  cfg?: Record<string, number>;
}

/** A DynamicTexture stand-in that records its commands. */
export class FakeDynamicTexture {
  readonly cmds: DtCmd[] = [];
  constructor(
    readonly key: string,
    readonly width: number,
    readonly height: number,
  ) {}
  clear(): this {
    this.cmds.push({ op: "clear" });
    return this;
  }
  fill(rgb: number, alpha = 1, x = 0, y = 0, w = this.width, h = this.height): this {
    this.cmds.push({ op: "fill", rgb, alpha, x, y, w, h });
    return this;
  }
  stamp(key: string, _frame: unknown, x: number, y: number, cfg: Record<string, number>): this {
    this.cmds.push({ op: "stamp", key, x, y, cfg: { ...cfg } });
    return this;
  }
  repeat(key: string, _frame: unknown, x: number, y: number, w: number, h: number, cfg: Record<string, number>): this {
    this.cmds.push({ op: "repeat", key, x, y, w, h, cfg: { ...cfg } });
    return this;
  }
  render(): this {
    this.cmds.push({ op: "render" });
    return this;
  }
}

export interface FakeScene {
  readonly objects: FakeObject[];
  /** Story 10.2: the DynamicTextures made (`webgl` scenes only), by key. */
  readonly dts: Map<string, FakeDynamicTexture>;
  readonly canvases: FakeCanvas[];
  readonly keys: Set<string>;
  refreshes: number;
  makeCanvas(): HTMLCanvasElement;
  /** The scene as the views take it. */
  readonly scene: never;
}

/** A fake scene: `add.image/circle/graphics`, `textures.exists/create/remove` (every atlas key "exists"). */
export function fakeScene(atlasKeys: readonly string[] = [], webgl = false): FakeScene {
  const objects: FakeObject[] = [];
  const dts = new Map<string, FakeDynamicTexture>();
  const canvases: FakeCanvas[] = [];
  const keys = new Set<string>(atlasKeys);
  const out: FakeScene = {
    objects,
    dts,
    canvases,
    keys,
    refreshes: 0,
    makeCanvas: () => {
      const c = fakeCanvas();
      canvases.push(c);
      return c as unknown as HTMLCanvasElement;
    },
    scene: null as never,
  };
  const make = (texture = "", frame = ""): FakeObject => {
    const o = new FakeObject().setTexture(texture, frame);
    objects.push(o);
    return o;
  };
  const tex = { source: [{ update: () => (out.refreshes += 1) }], add: () => {}, getFrameNames: () => [], get: () => ({ cutX: 0, cutY: 0, cutWidth: 1, cutHeight: 1 }) };
  (out as { scene: unknown }).scene = {
    add: {
      image: (x: number, y: number, t: string, f?: string) => make(t, f ?? "").setPosition(x, y),
      circle: () => make(),
      graphics: () => make(),
    },
    textures: {
      exists: (k: string) => keys.has(k),
      emit: () => true,
      create: (k: string) => {
        keys.add(k);
        return tex;
      },
      remove: (k: string) => keys.delete(k),
      getTextureKeys: () => [...keys], // Story 7.9: a restarted scene's leftover bodies
      // Story 10.2 (B8): the GPU path
      addDynamicTexture: (k: string, w: number, h: number) => {
        keys.add(k);
        const dt = new FakeDynamicTexture(k, w, h);
        dts.set(k, dt);
        return dt;
      },
      getFrame: () => ({ width: 4 }),
      get: () => tex,
    },
    ...(webgl ? { sys: { game: { renderer: { gl: {} } } } } : {}),
  };
  return out;
}
