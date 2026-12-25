import qrcode from "qrcode-generator";

/** Modules of white around a QR code (the standard's quiet zone: scanners need it). */
export const QR_QUIET = 4;

/**
 * Story 16.2: a QR code of `text` as one SVG path in module units, quiet zone included (`size` × `size`): dark modules
 * are 1 × 1 squares, a run of them in a row is one rectangle. Error correction M (15 %: a TV has no dirt, but glare).
 */
export function qrPath(text: string): { path: string; size: number } {
  const qr = qrcode(0, "M"); // 0: the smallest version that holds the text
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x)) continue;
      let w = 1;
      while (x + w < n && qr.isDark(y, x + w)) w++;
      path += `M${x + QR_QUIET} ${y + QR_QUIET}h${w}v1h-${w}z`;
      x += w;
    }
  }
  return { path, size: n + 2 * QR_QUIET };
}
