import type { Balance } from "@topdown/shared";
import Phaser from "phaser";
import { MAX_CELLS } from "./cells";
import { ScreenLayout, type LayoutView, type SplitStyle } from "./screenLayout";
import { SplitMap } from "./splitMap";

/** Under and over everything the game scene draws. */
const CUT_DEPTH = -1e6;
const UNCUT_DEPTH = 1e6;
/** How far the marks reach past a side of the shape (m): past any view's box. */
const OUT_M = 200;
/** A view's camera: `before` gets that view's darkness, rain and marks ready, before Phaser asks which objects it shows. */
class ViewCamera extends Phaser.Cameras.Scene2D.Camera {
  constructor(private readonly before: () => void) {
    super(0, 0, 1, 1);
  }
  override preRender(): void {
    super.preRender();
    this.before();
  }
}
/** A side this level or upright is a side of the box itself. */
const LEVEL_M = 1e-6;

/**
 * Story 16.4: draws the TV's views. One view: the scene's own camera, as wide as the group needs. More: one camera per view,
 * each over the box of its shape and cut to it by the stencil (measured against the others in the story file). The scene's own
 * camera is then not drawn: it spans everything the views show, so all that asks it what is on screen keeps working.
 */
export class SplitCameras {
  readonly map: SplitMap;
  private readonly layout: ScreenLayout;
  private readonly cams: Phaser.Cameras.Scene2D.Camera[] = [];
  /** Story 16.5: view `i` is drawn next; `box` is what its camera covers (m, without the shake). */
  beforeView: ((i: number, box: Phaser.Geom.Rectangle) => void) | null = null;
  private readonly kick = new Phaser.Math.Vector2();
  /** What lies outside the shape of the view being drawn. */
  private readonly outside: Phaser.GameObjects.Graphics;
  /** In drawing order: mark the outside; the last one, over everything, wipes the marks. */
  private readonly steps: Phaser.GameObjects.Stencil[];
  private listening = false;

  constructor(
    private readonly scene: Phaser.Scene,
    tv: Balance["controls"]["tv"],
    private readonly mapW: number,
    private readonly mapH: number,
  ) {
    this.layout = new ScreenLayout(tv);
    this.map = new SplitMap(this.layout);
    const main = scene.cameras.main;
    for (let i = 0; i < MAX_CELLS; i++) {
      const c = new ViewCamera(() => this.beforeView?.(i, c.worldView));
      scene.cameras.addExisting(c);
      c.setScene(scene);
      c.setVisible(false).setRoundPixels(main.roundPixels);
      c.inputEnabled = false;
      this.cams.push(c);
    }
    // Everything is drawn where the stencil is 0. (Not `stencilInvert`: Phaser 4.2.1 fills its box at the screen's corner, not at the camera's.)
    this.outside = new Phaser.GameObjects.Graphics(scene);
    this.steps = [
      new Phaser.GameObjects.Stencil(scene, 0, 0, [this.outside], { stencilLayerMode: "addLayer", stencilCompositeCheck: false }).setDepth(CUT_DEPTH),
      new Phaser.GameObjects.Stencil(scene, 0, 0, [], { stencilLayerMode: "clear" }).setDepth(UNCUT_DEPTH),
    ];
    for (const s of this.steps) scene.add.existing(s.setVisible(false));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.listen(false));
  }

  /**
   * One frame: the survivors (`map.x/y/here`) → the views. Returns false when nobody is shown (the scene's camera is then free).
   * Else that camera is placed: read its centre and zoom from `midPoint` and `zoom`.
   */
  update(dtS: number, style: SplitStyle): boolean {
    const m = this.map;
    const l = this.layout;
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    l.update(dtS, m.x, m.y, m.here, w / h, this.mapW, this.mapH, style);
    m.screenW = w;
    m.screenH = h;
    if (l.count === 0) {
      this.off();
      return false;
    }
    const ppm = (m.ppm = w / l.widthM);
    const main = this.scene.cameras.main;
    if (l.count === 1) {
      this.show(false);
      const v = l.views[0] as LayoutView;
      main.setZoom(ppm).centerOn(v.x, v.y);
      main.preRender();
      return true;
    }
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < this.cams.length; i++) {
      const c = this.cams[i] as Phaser.Cameras.Scene2D.Camera;
      const v = l.views[i];
      if (i >= l.count || !v || v.poly.n < 3) {
        c.visible = false;
        continue;
      }
      const p = v.poly;
      x0 = Math.min(x0, v.x + p.minX);
      y0 = Math.min(y0, v.y + p.minY);
      x1 = Math.max(x1, v.x + p.maxX);
      y1 = Math.max(y1, v.y + p.maxY);
      const left = Math.max(0, Math.floor(w / 2 + p.minX * ppm));
      const top = Math.max(0, Math.floor(h / 2 + p.minY * ppm));
      const right = Math.min(w, Math.ceil(w / 2 + p.maxX * ppm));
      const bottom = Math.min(h, Math.ceil(h / 2 + p.maxY * ppm));
      c.visible = right > left && bottom > top;
      if (!c.visible) continue;
      c.setViewport(left, top, right - left, bottom - top).setZoom(ppm);
      c.centerOn(v.x + ((left + right) / 2 - w / 2) / ppm, v.y + ((top + bottom) / 2 - h / 2) / ppm);
    }
    this.show(true);
    main.setZoom(Math.min(w / (x1 - x0), h / (y1 - y0))).centerOn((x0 + x1) / 2, (y0 + y1) / 2);
    main.preRender(); // not drawn, so nothing else would tell it what it spans
    return true;
  }

  /** The scene's own camera draws the whole screen (the extraction, nobody to show). */
  off(): void {
    this.show(false);
    this.layout.reset();
  }

  /**
   * Story 16.5: shakes each view by its survivor nearest to world point (x, y): `strength(m away)` is a share of the whole
   * screen, as on a phone. A view with nobody in range stays still.
   */
  shake(ms: number, x: number, y: number, strength: (distM: number) => number, intensityFor: (fraction: number, zoom: number) => number): void {
    const m = this.map;
    for (let i = 0; i < this.layout.count; i++) {
      const c = m.on ? (this.cams[i] as Phaser.Cameras.Scene2D.Camera) : this.scene.cameras.main;
      const d = m.nearestOf((this.layout.views[i] as LayoutView).mask, x, y);
      const k = d < Infinity && c.visible ? strength(d) : 0;
      if (k <= 0) continue;
      const amount = intensityFor(k, m.ppm);
      // Phaser shakes by a share of the camera's own box: a small view moves as far as the whole screen would
      c.shake(ms, this.kick.set((amount * m.screenW) / c.width, (amount * m.screenH) / c.height) as unknown as number);
    }
  }

  /** The pause: no view goes on shaking. */
  stopShake(): void {
    for (const c of this.cams) c.shakeEffect.reset();
  }

  private show(on: boolean): void {
    if (this.map.on === on) return;
    this.map.on = on;
    this.scene.cameras.main.visible = !on;
    for (const s of this.steps) s.setVisible(on);
    if (!on) for (const c of this.cams) c.visible = false;
    this.listen(on);
  }

  private listen(on: boolean): void {
    if (this.listening === on) return;
    this.listening = on;
    const r = this.scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (on) r.on(Phaser.Renderer.Events.RENDER, this.onCamera);
    else r.off(Phaser.Renderer.Events.RENDER, this.onCamera);
  }

  /** Right before a camera draws: the one shape is that view's. */
  private readonly onCamera = (_scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera): void => {
    const i = this.cams.indexOf(camera);
    const v = this.layout.views[i];
    if (i < 0 || !v) return;
    // a shaking camera moves what it draws by this much (m); the cut stays on the line
    const shake = camera.shakeEffect as unknown as { isRunning: boolean; _offsetX: number; _offsetY: number };
    const vx = v.x - (shake.isRunning ? shake._offsetX : 0);
    const vy = v.y - (shake.isRunning ? shake._offsetY : 0);
    const p = v.poly;
    const g = this.outside.clear().fillStyle(0xffffff, 1);
    // a convex shape: outside it is outside one of its sides
    for (let k = 0; k < p.n; k++) {
      const j = k + 1 === p.n ? 0 : k + 1;
      const ex = (p.x[j] as number) - (p.x[k] as number);
      const ey = (p.y[j] as number) - (p.y[k] as number);
      if (Math.abs(ex) < LEVEL_M || Math.abs(ey) < LEVEL_M) continue; // the camera's box ends here
      const u = OUT_M / Math.hypot(ex, ey);
      const x0 = vx + (p.x[k] as number) - ex * u;
      const y0 = vy + (p.y[k] as number) - ey * u;
      const x1 = vx + (p.x[j] as number) + ex * u;
      const y1 = vy + (p.y[j] as number) + ey * u;
      g.fillTriangle(x0, y0, x1, y1, x1 + ey * u, y1 - ex * u);
      g.fillTriangle(x0, y0, x1 + ey * u, y1 - ex * u, x0 + ey * u, y0 - ex * u);
    }
  };
}
