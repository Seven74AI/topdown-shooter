/**
 * Choice 19 B, a PROPOSAL (not in the game): the Stalker's picked blow with legs that step. The game's own drawing and timeline; the
 * build (`game/stalker-strip.mjs`) lets the drawing be asked for "legs" or "all but the legs", so the picked arms, back, gown,
 * hair and head stay as they are, pixel for pixel, and the run's own legs lie under them (they are the lowest part of him).
 */
import { charBakeSteps } from "../../../../apps/client/src/render/city/charactersFrames";
import { STALKER_PICS } from "../../../../apps/client/src/render/city/newZombieFrames";
import { newPoseSample, reachAt } from "../../../../apps/client/src/render/newZombiePlan";
import { street } from "../../new-zombies/src/stage";
// @ts-expect-error the build adds `ONLY`
import { ONLY, drawStalker } from "../../../../apps/client/src/render/city/stalkerArt";

const PPM = 97, EXT = 2.1, R = 0.35, WINDUP = 0.6, LOOPS = 2.6;
/** The run goes on from picture to picture; here from the step that lands on the blow. */
const START = 0.25 - WINDUP * LOOPS + 2;
const make = (w: number, h: number): HTMLCanvasElement => Object.assign(document.createElement("canvas"), { width: w, height: h });
const cache = new Map<string, HTMLCanvasElement>();
function bake(look: number, only: "all" | "legs" | "body", pose: string, k: number, legs = 0): HTMLCanvasElement {
  const id = [look, only, pose, k, legs].join();
  let c = cache.get(id);
  if (!c) {
    const g = charBakeSteps((q: CanvasRenderingContext2D, r: number) => { ONLY.part = only; ONLY.ph = legs; drawStalker(q, r, look, pose, k); ONLY.part = "all"; }, EXT, 1500 + look, false, undefined, make as never, false, PPM * R);
    let s = g.next(); while (!s.done) s = g.next();
    cache.set(id, (c = s.value.base as HTMLCanvasElement));
  }
  return c;
}
const s = newPoseSample();
/** Look `look`, `t` s into the blow, its middle at (x, y), `ppm` px a metre, facing right. */
function put(g: CanvasRenderingContext2D, look: number, t: number, steps: boolean, x: number, y: number, ppm: number): void {
  const d = 2 * EXT * R * ppm;
  const im = (c: HTMLCanvasElement, a: number): void => { g.globalAlpha = a; g.drawImage(c, x - d / 2, y - d / 2, d, d); g.globalAlpha = 1; };
  if (steps) im(bake(look, "legs", "strike", 0.5, (Math.round((START + t * LOOPS) * 10) % 10) / 10), 1);
  reachAt(t, WINDUP, s);
  const pic = (i: number): HTMLCanvasElement => { const p = STALKER_PICS[i]!; return bake(look, steps ? "body" : "all", p.pose, p.k); };
  im(pic(s.a), 1);
  if (s.b >= 0) im(pic(s.b), s.w);
}
const TIMES = [0, 0.09, 0.17, 0.26, 0.34, 0.43, 0.51, 0.6];
export function sheet(): HTMLCanvasElement {
  const CELL = 230, H = 172, X0 = 150, W = X0 + TIMES.length * CELL + 20;
  const c = make(W, 1330), g = c.getContext("2d")!;
  g.fillStyle = "#16171a"; g.fillRect(0, 0, W, c.height); g.imageSmoothingQuality = "high";
  const text = (t: string, x: number, y: number, px: number, col = "#fff"): void => { g.font = `bold ${px}px sans-serif`; g.fillStyle = col; g.fillText(t, x, y); };
  text("421  Stalker: his legs step during the blow (choice 19 B)", 20, 38, 28);
  text("It runs on while its arms open, 0.60 s. OLD = in the game now. NEW = the same pictures, with the run's own legs under them. Proposal, not built.", 20, 66, 17, "#aaacb2");
  TIMES.forEach((t, i) => text(`${t.toFixed(2)} s${i === 7 ? " the blow" : ""}`, X0 + i * CELL + 8, 98, 17, "#ffc85a"));
  let y = 108;
  for (const look of [0, 1]) for (const steps of [false, true]) {
    text(["ST-A", "ST-B"][look]!, 20, y + 70, 24); text(steps ? "NEW" : "OLD", 20, y + 100, 24, steps ? "#8fd694" : "#aaacb2");
    TIMES.forEach((t, i) => { g.save(); g.beginPath(); g.rect(X0 + i * CELL, y, CELL - 4, H - 4); g.clip(); g.drawImage(street(CELL, H, 60), X0 + i * CELL, y); put(g, look, t, steps, X0 + i * CELL + CELL / 2 - 8, y + H / 2, 165); g.restore(); });
    y += H;
  }
  y += 40;
  // on the screen: the game's zoom, two screen pixels to one of the page (a phone)
  for (const [w, ppm] of [[844, 70.3], [568, 47.4]] as const) {
    text(`${w} wide, as many pixels as on the phone`, 20, y, 19, "#ffc85a"); y += 10;
    for (const steps of [false, true]) {
      const h = Math.round(ppm * 1.5);
      text(steps ? "NEW" : "OLD", 20, y + h / 2 + 8, 20, steps ? "#8fd694" : "#aaacb2");
      g.drawImage(street(W - X0 - 20, h, 40), X0, y);
      for (const look of [0, 1]) TIMES.forEach((t, i) => put(g, look, t, steps, X0 + 60 + (look * TIMES.length + i) * ((W - X0 - 50) / 16), y + h / 2, ppm));
      y += h + 6;
    }
    y += 34;
  }
  text("Left half ST-A, right half ST-B.", 20, y - 6, 17, "#aaacb2");
  return c;
}
/** How many pixels of the picked upper part differ from the game's (0: untouched). */
export function touched(): number[] {
  return [0, 1].map((look) => {
    let n = 0;
    for (const i of [2, 3, 4, 5]) {
      const p = STALKER_PICS[i]!, a = bake(look, "all", p.pose, p.k), b = bake(look, "body", p.pose, p.k), q = (c: HTMLCanvasElement): Uint8ClampedArray => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data, A = q(a), B = q(b);
      for (let k = 0; k < A.length; k += 4) if (B[k + 3]! > 250 && Math.abs(A[k]! - B[k]!) + Math.abs(A[k + 1]! - B[k + 1]!) + Math.abs(A[k + 2]! - B[k + 2]!) > 12) n++;
    }
    return n;
  });
}
