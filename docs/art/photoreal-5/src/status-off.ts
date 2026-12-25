/**
 * "No power" (the designer, 2026-12-25: "Add an icon above turret downed", then 36B, 37A): the crossed-out bolt over a machine a
 * Lineman switched off. One of the status icons: their dark badge, a shape of light on it; no ring, because a phone is told
 * on or off, not how long. The Lineman's own pale electric blue says who did it.
 *
 * It is about 30 px wide on the smallest phone. There the first drawing (`docs/art/epic-15-choices-2`, 422 B) read as a star:
 * two white strokes the same width across each other. So the bolt is the white one, and tall; the stroke is blue, thin
 * and runs to the rim; the gap between them is no wider than it must be.
 */
import { make } from "./kit";

const PX = 128;
const HOT = "rgb(226,243,255)";
const BLOOM = "88,176,255";
const BOLT = [[16, -46], [-26, 8], [-4, 8], [-12, 46], [27, -13], [6, -13]] as const;
const STROKE = { half: 37, w: 8, gap: 13 };

/** The badge and the sign in one picture (normal blend): one sprite a machine. */
export function bakeNoPower(): HTMLCanvasElement {
  const sign = make(PX, PX);
  const q = sign.getContext("2d")!;
  q.lineCap = q.lineJoin = "round";
  q.translate(PX / 2, PX / 2);
  const bolt = (): void => {
    q.beginPath();
    for (const [x, y] of BOLT) q.lineTo(x, y);
    q.closePath();
    q.fill();
  };
  const stroke = (w: number): void => {
    q.lineWidth = w;
    q.beginPath();
    q.moveTo(-STROKE.half, -STROKE.half);
    q.lineTo(STROKE.half, STROKE.half);
    q.stroke();
  };
  for (const [blur, a, w] of [[5, 0.55, 5], [1.2, 1, 3]] as const) {
    q.filter = `blur(${blur}px)`;
    q.fillStyle = q.strokeStyle = `rgba(${BLOOM},${a})`;
    q.lineWidth = w;
    bolt();
    q.stroke();
  }
  q.filter = "none";
  q.fillStyle = HOT;
  bolt();
  q.globalCompositeOperation = "destination-out";
  q.lineCap = "butt";
  stroke(STROKE.gap);
  q.globalCompositeOperation = "source-over";
  q.lineCap = "round";
  q.filter = "blur(1.2px)";
  q.strokeStyle = `rgb(${BLOOM})`;
  stroke(STROKE.w);

  const c = make(PX, PX);
  const g = c.getContext("2d")!;
  const m = PX / 2;
  const r = g.createRadialGradient(m, m, 0, m, m, m);
  r.addColorStop(0, "rgba(10,12,15,0.86)");
  r.addColorStop(0.8, "rgba(10,12,15,0.8)");
  r.addColorStop(1, "rgba(10,12,15,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, PX, PX);
  g.drawImage(sign, 0, 0);
  return c;
}
