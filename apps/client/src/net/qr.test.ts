import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { shareLink } from "../ui/share";
import { QR_QUIET, qrPath } from "./qr";

/** Draws the path as a camera would see it (`k` pixels per module) and reads it with an independent decoder. */
function read(path: string, size: number, k = 4): string | null {
  const w = size * k;
  const px = new Uint8ClampedArray(w * w * 4).fill(255);
  for (const m of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const [x, y, run] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let j = y * k; j < (y + 1) * k; j++) for (let i = x * k; i < (x + run) * k; i++) px.fill(0, (j * w + i) * 4, (j * w + i) * 4 + 3);
  }
  return jsQR(px, w, w)?.data ?? null;
}

describe("Story 16.2: the TV's QR code", () => {
  it("decodes to the room's join link, on a short, a long and a subpath address", () => {
    for (const link of [shareLink("ABCD", "https://hordes.sevend.io", "/"), shareLink("WXYZ", "http://192.168.100.200:5173", "/"), shareLink("KMNP", "https://a-rather-long-name.github.io", "/topdown-shooter/")]) {
      const { path, size } = qrPath(link);
      expect(read(path, size)).toBe(link);
    }
  });

  it("keeps the quiet zone clear on every side", () => {
    const { path, size } = qrPath("https://hordes.sevend.io/j/ABCD");
    const runs = [...path.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as const);
    expect(runs.length).toBeGreaterThan(50);
    for (const [x, y, w] of runs) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(QR_QUIET);
      expect(Math.max(x + w, y + 1)).toBeLessThanOrEqual(size - QR_QUIET);
    }
  });
});
