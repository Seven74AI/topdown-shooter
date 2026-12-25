/**
 * Story 4.9: placeholder sprite art drawn with Canvas 2D (from `downtown-look-study.html`, itself
 * from `style-lab-r3.html`). Every function draws one atlas frame in local coordinates; the atlas
 * builder (`spriteAtlas.ts`) places them. No Phaser here.
 */
import type { ZombieTypeId } from "@topdown/shared";
import { CAR_COLORS, CAR_WRECK } from "./dressing";
import { drawSpitter } from "./spitterArt";
import { drawBrute } from "./bruteArt";
import { BL_EXTENT_R, drawBloater } from "./bloaterArt";
import { drawArms, drawHair, drawHead, drawPack, drawSkin, drawTop, outlineWidth, partColour } from "./survivorParts";
import { DEFAULT_RESOLVED_LOOK, type ResolvedLook } from "./survivorLook";

type G = CanvasRenderingContext2D;

export function hash(n: number): number {
  const s = Math.sin(n) * 43758.5453;
  return s - Math.floor(s);
}
export function circle(c: G, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
export function ell(c: G, x: number, y: number, rx: number, ry: number, a = 0): void {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), a, 0, Math.PI * 2);
}
/** Rounded rectangle path (no `roundRect`: older Safari). */
export function rrect(c: G, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + q, y);
  c.lineTo(x + w - q, y);
  c.quadraticCurveTo(x + w, y, x + w, y + q);
  c.lineTo(x + w, y + h - q);
  c.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  c.lineTo(x + q, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - q);
  c.lineTo(x, y + q);
  c.quadraticCurveTo(x, y, x + q, y);
  c.closePath();
}
export function rgbOf(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
/** `h` moved toward white (t > 0) or black (t < 0). */
export function shade(h: string, t: number): string {
  const f = t < 0 ? 0 : 255;
  const a = Math.abs(t);
  const c = rgbOf(h).map((v) => Math.round(v + (f - v) * a));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
export function bevel(g: G, x: number, y: number, w: number, h: number, b: number, hi: string, lo: string): void {
  g.fillStyle = hi;
  g.fillRect(x, y, w, b);
  g.fillRect(x, y, b, h);
  g.fillStyle = lo;
  g.fillRect(x, y + h - b, w, b);
  g.fillRect(x + w - b, y, b, h);
}
export function outline(g: G, x: number, y: number, w: number, h: number, lw = 1.6): void {
  g.strokeStyle = "#08080a";
  g.lineWidth = lw;
  g.strokeRect(x, y, w, h);
}

// ---------------------------------------------------------------------------
// Characters (facing +x, centred on the body; units: px, `r` = collision radius in px)
// ---------------------------------------------------------------------------

/**
 * Night-muted character colours (characters are drawn above the lightmap, D5, so they carry the
 * darkness themselves). Runner: pale skin + dark-red shirt (Story 3.8 rule); Crawler darker (3.9).
 */
export const CHAR = {
  skin: "#7c8676",
  runnerSkin: "#a99c84",
  crawlerSkin: "#5d6658",
  hair: "#231f1c",
  outline: "rgba(6,6,6,0.7)",
  blood: "#5a0c0a",
  walkerShirts: ["#454c5a", "#574636", "#3b4636", "#625849"],
  runnerShirts: ["#6e2a24", "#5e2a2e"],
  crawlerShirts: ["#2c3328", "#3a2e2a"],
  jacket: "#3c5670",
  pack: "#26251f",
  cap: "#1f2326",
  survivorSkin: "#c49a7c",
  gun: "#17181a",
} as const;

/** Half-size of each type's frame, in collision radii (the frame is a square of 2 × this). */
export const CHAR_EXTENT_R: Readonly<Record<ZombieTypeId | "survivor", number>> = {
  walker: 1.55,
  runner: 1.5,
  crawler: 1.75,
  spitter: 2.35, // Story 5.6 (P4): mouth drops ahead and the acid trail behind (drawn × SPITTER_ART_SCALE) reach ~2.3 r
  brute: 1.5, // Story 5.7: fists ~1.2 r ahead, the windup fists ~1.45 r to the side, BR5's dragged chain ~1.3 r behind
  bloater: BL_EXTENT_R, // Story 5.8: 1.8 r: the 1.35 × swollen body and its puffy hands (the reference's 0.9 m frame)
  screamer: 1.7, // Story 14.3: `newZombieFrames.NEW_ZOMBIE_EXTENT_R` (a test holds them together; its drawing isn't imported here: the FX and props atlases are built from this file)
  riot: 1.5, // Story 14.4: the same
  sleeper: 1.8, // Story 15.2: the same
  looter: 1.9, // Story 15.3: the same
  stalker: 2.4, // Story 15.4: the same
  firefighter: 2.2, // Story 15.5: the same
  lineman: 2.47, // Story 15.6: the same
  grabber: 3.5, // Story 15.7: the same
  chained: 1.7, // Story 15.8: the same
  chained_dog: 2.2,
  survivor: 2.7, // Story 5.2: the Chainsaw's bar (and its running blur) reaches 2.66 r ahead, the Fire Axe 2.46 r
};

function wounds(c: G, r: number, seed: number, n: number): void {
  c.fillStyle = CHAR.blood;
  for (let i = 0; i < n; i++) {
    circle(c, -r * 0.2 + (hash(seed + i) - 0.5) * r * 0.6, (hash(seed * 2 + i) - 0.5) * r * 1.3, r * (0.1 + hash(seed + i * 5) * 0.12));
    c.fill();
  }
}

/** One zombie, top-down, facing +x, at (0, 0). */
export function drawZombie(c: G, type: Exclude<ZombieTypeId, "screamer" | "riot" | "sleeper" | "looter" | "stalker" | "firefighter" | "lineman">, r: number, variant: number, windup = false): void {
  // Story 5.6: the Spitter's whole look is one function (the designer's pick drops in there).
  if (type === "spitter") return drawSpitter(c, r, variant, windup);
  // Story 5.7: the Brute's five looks (BR1–BR5) and its windup pose, one function.
  if (type === "brute") return drawBrute(c, r, variant, windup);
  // Story 5.8: the Bloater's five looks (BL1–BL5); its swell frames are drawn by `drawBloater` directly.
  if (type === "bloater") return drawBloater(c, r, variant, 0);
  const seed = 5 + variant * 13 + (type === "runner" ? 100 : type === "crawler" ? 200 : 0);
  c.lineJoin = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = Math.max(1, r * 0.1);
  if (type === "crawler") {
    const skin = CHAR.crawlerSkin;
    const shirt = CHAR.crawlerShirts[variant % CHAR.crawlerShirts.length] as string;
    // arms clawing forward, spread
    for (const s of [-1, 1]) {
      c.save();
      c.translate(r * 0.15, s * r * 0.45);
      c.rotate(s * (0.55 + s * 0.2));
      c.fillStyle = skin;
      rrect(c, 0, -r * 0.15, r * 1.1, r * 0.3, r * 0.15);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.fillStyle = CHAR.blood;
    ell(c, -r * 1.3, 0, r * 0.3, r * 0.38);
    c.fill();
    c.fillStyle = shirt;
    ell(c, -r * 0.5, 0, r * 0.95, r * 0.55);
    c.fill();
    c.stroke();
    wounds(c, r, seed, 2);
    c.fillStyle = skin;
    circle(c, r * 0.55, 0, r * 0.42);
    c.fill();
    c.stroke();
    c.fillStyle = CHAR.hair;
    ell(c, r * 0.42, 0, r * 0.26, r * 0.32);
    c.fill();
    return;
  }
  if (type === "runner") {
    const skin = CHAR.runnerSkin;
    const shirt = CHAR.runnerShirts[variant % CHAR.runnerShirts.length] as string;
    // sprinting: one arm forward, one swept back; leaning torso, head pushed out
    c.strokeStyle = skin;
    c.lineCap = "round";
    c.lineWidth = r * 0.28;
    c.beginPath();
    c.moveTo(0, -r * 0.55);
    c.lineTo(r * 0.85, -r * 0.8);
    c.moveTo(0, r * 0.55);
    c.lineTo(-r * 0.85, r * 0.8);
    c.stroke();
    c.lineCap = "butt";
    c.strokeStyle = CHAR.outline;
    c.lineWidth = Math.max(1, r * 0.1);
    c.fillStyle = shirt;
    ell(c, -r * 0.1, 0, r * 0.42, r * 0.8, 0.12);
    c.fill();
    c.stroke();
    wounds(c, r, seed, 1);
    c.fillStyle = skin;
    circle(c, r * 0.42, 0, r * 0.4);
    c.fill();
    c.stroke();
    c.fillStyle = CHAR.hair;
    ell(c, r * 0.28, 0, r * 0.26, r * 0.32);
    c.fill();
    return;
  }
  // walker: shoulders, both arms reaching forward
  const skin = CHAR.skin;
  const shirt = CHAR.walkerShirts[variant % CHAR.walkerShirts.length] as string;
  const len = r * 1.25;
  for (const s of [-1, 1]) {
    c.fillStyle = skin;
    rrect(c, 0, s * r * 0.62 - r * 0.15, len + s * r * 0.08, r * 0.3, r * 0.15);
    c.fill();
    c.stroke();
  }
  c.fillStyle = shirt;
  ell(c, -r * 0.15, 0, r * 0.5, r * 0.95);
  c.fill();
  c.stroke();
  wounds(c, r, seed, 2);
  c.fillStyle = skin;
  circle(c, r * 0.14, 0, r * 0.46);
  c.fill();
  c.stroke();
  c.fillStyle = CHAR.hair;
  ell(c, -r * 0.04, 0, r * 0.3, r * 0.38);
  c.fill();
}

/**
 * The survivor, top-down, facing +x (gun forward), at (0, 0). The slot ring is PlayerView's.
 * Story 5.3: `heldGun` draws a weapon's own top-down art in place of the plain gun (under the arms).
 * Story 7.8: drawn from one function per slot (`survivorParts.ts`); `look` defaults to the default survivor
 * (today's survivor with the designer's new cap). `layers` false leaves animated layers (the propeller) out: the game
 * draws those as their own sprites (`survivorLayers.ts`).
 */
export function drawSurvivor(
  c: G,
  r: number,
  heldGun?: (c: G, r: number) => void,
  back?: (c: G, r: number) => void,
  look: ResolvedLook = DEFAULT_RESOLVED_LOOK,
  layers = true,
): void {
  drawSurvivorGun(c, r, heldGun, back);
  drawSurvivorBody(c, r, look, !back, layers);
}

function survivorLineState(c: G, r: number): void {
  c.lineJoin = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
}

/**
 * Story 7.9 (D2): what `drawSurvivor` draws under the arms — a weapon's back piece, then the held gun (or the plain gun
 * bar). No look: one shared atlas frame per weapon, drawn under each player's own body picture.
 */
export function drawSurvivorGun(c: G, r: number, heldGun?: (c: G, r: number) => void, back?: (c: G, r: number) => void): void {
  survivorLineState(c, r);
  // Story 5.4: a weapon's back piece (FT1's twin tanks) replaces the backpack, under everything.
  if (back) {
    c.save();
    back(c, r);
    c.restore();
  }
  if (heldGun) {
    c.save();
    heldGun(c, r);
    c.restore();
  } else {
    c.fillStyle = CHAR.gun;
    rrect(c, r * 0.3, -r * 0.13, r * 1.75, r * 0.26, 1);
    c.fill();
  }
}

/**
 * Story 7.9 (D2): what `drawSurvivor` draws after the gun — arms, pack (`withPack` false for a weapon with a back
 * piece), top, skin, hair, headgear — with the same line state, so gun frame + body frame = the 7.8 frame.
 */
export function drawSurvivorBody(c: G, r: number, look: ResolvedLook = DEFAULT_RESOLVED_LOOK, withPack = true, layers = true): void {
  survivorLineState(c, r);
  drawArms(c, r, look.top, look.colours.top, look);
  if (withPack) drawPack(c, r, look.pack, partColour(look, "pack", look.pack), look);
  drawTop(c, r, look.top, look.colours.top, look);
  drawSkin(c, r, look.skin, look.colours.skin);
  if (!look.hidesHair) drawHair(c, r, look.hair, look.colours.hair);
  drawHead(c, r, look.head, partColour(look, "head", look.head), look, layers);
}

// ---------------------------------------------------------------------------
// Vehicles and props (local map px: the object's box is (0, 0, w, h))
// ---------------------------------------------------------------------------

/** The city bus, front (crushed) at x = 0, in a w × h box. */
export function drawBus(g: G, w: number, h: number): void {
  const x = 0;
  const y = 0;
  const ins = 5;
  const axles = [x + 58, x + w - 78];
  g.fillStyle = "#0b0b0c";
  for (const ax of axles) {
    g.fillRect(ax - 16, y + 1, 32, 7);
    g.fillRect(ax - 16, y + h - 8, 32, 7);
  }
  g.fillStyle = "#26282a";
  for (const ax of axles) {
    g.beginPath();
    g.ellipse(ax, y + ins, 19, 4, 0, Math.PI, 0);
    g.fill();
    g.beginPath();
    g.ellipse(ax, y + h - ins, 19, 4, 0, 0, Math.PI);
    g.fill();
  }
  const body = (): void => {
    g.beginPath();
    g.moveTo(x + 16, y + ins);
    g.lineTo(x + w - 7, y + ins);
    g.quadraticCurveTo(x + w - 2, y + ins, x + w - 2, y + ins + 5);
    g.lineTo(x + w - 2, y + h - ins - 5);
    g.quadraticCurveTo(x + w - 2, y + h - ins, x + w - 7, y + h - ins);
    g.lineTo(x + 18, y + h - ins);
    g.lineTo(x + 9, y + h - ins - 5);
    g.lineTo(x + 13, y + h - 24);
    g.lineTo(x + 3, y + h - 33);
    g.lineTo(x + 10, y + 42);
    g.lineTo(x + 2, y + 31);
    g.lineTo(x + 11, y + 20);
    g.lineTo(x + 6, y + ins + 6);
    g.closePath();
  };
  g.fillStyle = "#8a877b";
  body();
  g.fill();
  g.fillStyle = "#3f6086";
  g.fillRect(x + 22, y + ins + 1, w - 30, 3);
  g.fillRect(x + 22, y + h - ins - 4, w - 30, 3);
  const wy1 = y + ins + 5;
  const wy2 = y + h - ins - 12;
  const wx0 = x + 30;
  const wx1 = x + w - 22;
  for (const wy of [wy1, wy2]) {
    g.fillStyle = "#101820";
    g.fillRect(wx0, wy, wx1 - wx0, 7);
    g.fillStyle = "rgba(150,180,210,0.18)";
    g.fillRect(wx0, wy, wx1 - wx0, 2);
    g.fillStyle = "#8a877b";
    for (let px = wx0 + 26; px < wx1; px += 28) g.fillRect(px, wy, 3, 7);
  }
  g.strokeStyle = "rgba(220,230,240,0.45)";
  g.lineWidth = 0.8;
  g.beginPath();
  for (const [bx, by] of [
    [x + 98, wy1 + 3],
    [x + 210, wy2 + 3],
    [x + 150, wy2 + 4],
  ] as const) {
    for (let k = 0; k < 4; k++) {
      g.moveTo(bx, by);
      g.lineTo(bx + (hash(bx + k) - 0.5) * 20, by + (hash(by + k) - 0.5) * 7);
    }
  }
  g.stroke();
  const rx = x + 24;
  const ry = y + ins + 14;
  const rw = w - 40;
  const rh = h - 2 * ins - 28;
  g.fillStyle = "#b3afa1";
  g.fillRect(rx, ry, rw, rh);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = hash(i * 1.7) > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
    g.fillRect(rx + hash(i * 3.1) * rw, ry + hash(i * 5.3) * rh, 1.3, 1.3);
  }
  bevel(g, rx, ry, rw, rh, 1.5, "rgba(255,255,255,0.35)", "rgba(0,0,0,0.35)");
  g.save();
  g.fillStyle = "rgba(30,32,36,0.6)";
  g.font = "800 20px system-ui, sans-serif";
  g.textBaseline = "middle";
  g.fillText("4217", rx + 50, ry + rh / 2 + 1);
  g.restore();
  for (const hx of [rx + 14, rx + 128]) {
    g.fillStyle = "#8f8c80";
    g.fillRect(hx, ry + rh / 2 - 9, 18, 18);
    g.strokeStyle = "rgba(0,0,0,0.5)";
    g.lineWidth = 1;
    g.strokeRect(hx, ry + rh / 2 - 9, 18, 18);
  }
  // AC unit (raised): a short hard shadow toward the light direction, then the box
  const ax = x + w - 118;
  const ay = y + 20;
  const aw = 72;
  const ah = 40;
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(ax + 4, ay + 6, aw, ah);
  g.fillStyle = "#7a7e80";
  g.fillRect(ax, ay, aw, ah);
  bevel(g, ax, ay, aw, ah, 2, "rgba(255,255,255,0.3)", "rgba(0,0,0,0.45)");
  for (const fx of [ax + 18, ax + 54]) {
    g.fillStyle = "#2b2e31";
    circle(g, fx, ay + ah / 2, 12);
    g.fill();
    g.strokeStyle = "rgba(160,165,170,0.5)";
    g.lineWidth = 1;
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      g.moveTo(fx - Math.cos(a) * 11, ay + ah / 2 - Math.sin(a) * 11);
      g.lineTo(fx + Math.cos(a) * 11, ay + ah / 2 + Math.sin(a) * 11);
    }
    g.stroke();
  }
  outline(g, ax, ay, aw, ah, 1.2);
  // shattered windshield + crumple lines at the crashed front
  g.fillStyle = "#121a22";
  g.beginPath();
  g.moveTo(x + 14, y + 12);
  g.lineTo(x + 24, y + 12);
  g.lineTo(x + 24, y + h - 12);
  g.lineTo(x + 15, y + h - 12);
  g.lineTo(x + 19, y + h - 30);
  g.lineTo(x + 12, y + 40);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(220,230,240,0.55)";
  g.lineWidth = 0.8;
  g.beginPath();
  for (let k = 0; k < 9; k++) {
    const cy = y + 40;
    g.moveTo(x + 19, cy);
    g.lineTo(x + 19 + (hash(k * 3.3) - 0.5) * 12, cy + (hash(k * 7.1) - 0.5) * 50);
  }
  g.stroke();
  g.strokeStyle = "rgba(0,0,0,0.6)";
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x + 6, y + 16);
  g.lineTo(x + 14, y + 26);
  g.moveTo(x + 5, y + 50);
  g.lineTo(x + 13, y + 46);
  g.moveTo(x + 10, y + 64);
  g.lineTo(x + 16, y + 58);
  g.stroke();
  g.fillStyle = "rgba(200,200,190,0.35)";
  g.fillRect(x + 4, y + 30, 3, 6);
  g.fillRect(x + 8, y + 52, 3, 5);
  g.strokeStyle = "rgba(0,0,0,0.45)";
  g.lineWidth = 1;
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    g.moveTo(x + w - 12 - k * 3, y + 26);
    g.lineTo(x + w - 12 - k * 3, y + h - 26);
  }
  g.stroke();
  g.fillStyle = "#8a1e18";
  g.fillRect(x + w - 5, y + ins + 4, 3, 9);
  g.fillRect(x + w - 5, y + h - ins - 13, 3, 9);
  g.strokeStyle = "#08080a";
  g.lineWidth = 1.8;
  body();
  g.stroke();
}

/** Car body: inset 1 px, corner radius 4 px (close to the collision box, weakness #2). */
const CAR_INSET = 1;
const CAR_RADIUS = 4;
function carBody(g: G, L: number, W: number): void {
  rrect(g, -L / 2 + CAR_INSET, -W / 2 + CAR_INSET, L - 2 * CAR_INSET, W - 2 * CAR_INSET, CAR_RADIUS);
}

/** A car facing +x in an L × W box centred at (0, 0). */
export function drawCar(g: G, L: number, W: number, variant: number): void {
  const col = CAR_COLORS[variant % CAR_COLORS.length] as string;
  const wreck = CAR_WRECK[variant % CAR_WRECK.length] as boolean;
  g.fillStyle = "#0b0b0c";
  for (const sx of [-L * 0.31, L * 0.3]) for (const sy of [-1, 1]) g.fillRect(sx - 10, sy * (W / 2 - 3) - 3, 20, 6);
  g.fillStyle = col;
  carBody(g, L, W);
  g.fill();
  const gr = g.createLinearGradient(0, -W / 2, 0, W / 2);
  gr.addColorStop(0, "rgba(255,255,255,0.10)");
  gr.addColorStop(0.5, "rgba(255,255,255,0)");
  gr.addColorStop(1, "rgba(0,0,0,0.25)");
  g.fillStyle = gr;
  carBody(g, L, W);
  g.fill();
  g.fillStyle = shade(col, -0.3);
  g.fillRect(L * 0.1, -W / 2 + 1, 5, 4);
  g.fillRect(L * 0.1, W / 2 - 5, 5, 4);
  g.strokeStyle = "rgba(0,0,0,0.25)";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(L * 0.22, -W * 0.18);
  g.lineTo(L / 2 - 6, -W * 0.14);
  g.moveTo(L * 0.22, W * 0.18);
  g.lineTo(L / 2 - 6, W * 0.14);
  g.stroke();
  g.fillStyle = "#121a23";
  g.beginPath();
  g.moveTo(L * 0.2, -W / 2 + 7);
  g.lineTo(L * 0.2, W / 2 - 7);
  g.lineTo(L * 0.04, W / 2 - 10);
  g.lineTo(L * 0.04, -W / 2 + 10);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(160,185,210,0.2)";
  g.beginPath();
  g.moveTo(L * 0.17, -W / 2 + 9);
  g.lineTo(L * 0.12, -W / 2 + 9);
  g.lineTo(L * 0.07, W / 2 - 14);
  g.lineTo(L * 0.1, W / 2 - 14);
  g.closePath();
  g.fill();
  if (wreck) {
    g.strokeStyle = "rgba(220,230,240,0.5)";
    g.lineWidth = 0.7;
    g.beginPath();
    for (let k = 0; k < 7; k++) {
      g.moveTo(L * 0.13, 0);
      g.lineTo(L * 0.13 + (hash(k * 2.3 + variant) - 0.5) * 18, (hash(k * 4.7 + variant) - 0.5) * W * 0.8);
    }
    g.stroke();
  }
  g.fillStyle = "#111820";
  g.beginPath();
  g.moveTo(-L * 0.2, -W / 2 + 9);
  g.lineTo(-L * 0.2, W / 2 - 9);
  g.lineTo(-L * 0.31, W / 2 - 11);
  g.lineTo(-L * 0.31, -W / 2 + 11);
  g.closePath();
  g.fill();
  const rx = -L * 0.2;
  const rw = L * 0.24;
  const ry = -W / 2 + 9;
  const rh = W - 18;
  g.fillStyle = shade(col, 0.2);
  rrect(g, rx, ry, rw, rh, 3);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(rx + 1, ry + 1, rw - 2, 1.5);
  g.strokeStyle = "rgba(0,0,0,0.5)";
  g.lineWidth = 1;
  rrect(g, rx, ry, rw, rh, 3);
  g.stroke();
  g.fillStyle = "#ddd6ad";
  g.fillRect(L / 2 - 5, -W / 2 + 6, 4, 9);
  g.fillRect(L / 2 - 5, W / 2 - 15, 4, 9);
  g.fillStyle = "#8c1d17";
  g.fillRect(-L / 2 + 2, -W / 2 + 6, 3, 9);
  g.fillRect(-L / 2 + 2, W / 2 - 15, 3, 9);
  g.strokeStyle = "#08080a";
  g.lineWidth = 1.6;
  carBody(g, L, W);
  g.stroke();
}

/** Story 4.12 (fire-lab panel D): how burnt a burning car looks (the lab's 1.3). */
export const CAR_CHAR = 1.3;

/**
 * Story 4.12: the burning car, in the game's own `drawCar` style, charred (fire-lab panel D's
 * `bakeCar`): the same car darkened all over, a burnt black engine bay and cabin, soot blots. Only
 * the car's own pixels are touched (`source-atop` inside the car's box).
 */
export function drawCharredCar(g: G, L: number, W: number, variant: number, char = CAR_CHAR): void {
  drawCar(g, L, W, variant);
  g.save();
  g.beginPath();
  g.rect(-L / 2, -W / 2, L, W);
  g.clip();
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(10,8,6,${0.22 * char})`;
  g.fillRect(-L, -W, 2 * L, 2 * W);
  const blot = (x: number, y: number, r: number, a: number): void => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(8,6,5,${Math.min(1, a)})`);
    gr.addColorStop(0.6, `rgba(14,10,8,${Math.min(1, a * 0.6)})`);
    gr.addColorStop(1, "rgba(14,10,8,0)");
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  blot(L * 0.33, 0, 30, 0.85 * char); // engine bay
  blot(-L * 0.08, 0, 30, 0.7 * char); // cabin
  for (let i = 0; i < 9; i++) blot((hash(i * 3.1 + variant) - 0.5) * L * 0.9, (hash(i * 5.7 + variant) - 0.5) * W * 0.8, 6 + hash(i * 1.3) * 12, 0.55 * char);
  g.restore();
}

export function drawPump(g: G, w: number, h: number): void {
  g.fillStyle = "#4a4a47";
  g.fillRect(0, 0, w, h);
  bevel(g, 0, 0, w, h, 2, "rgba(255,255,255,0.2)", "rgba(0,0,0,0.45)");
  outline(g, 0.75, 0.75, w - 1.5, h - 1.5, 1.5);
  const cx = 14;
  const cw = w - 28;
  const cy = 6;
  const ch = h - 12;
  g.fillStyle = "#6e2a23";
  g.fillRect(cx, cy, cw, ch);
  bevel(g, cx, cy, cw, ch, 1.5, "rgba(255,255,255,0.25)", "rgba(0,0,0,0.4)");
  g.fillStyle = "#7fb7a8";
  g.fillRect(cx + 6, cy + 6, 10, ch - 12);
  g.strokeStyle = "#111";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx + cw, cy + 6);
  g.quadraticCurveTo(cx + cw + 8, cy + ch / 2, cx + cw, cy + ch - 6);
  g.stroke();
  outline(g, cx, cy, cw, ch, 1.2);
}

/** Asset fixes round 1 (designer, 2026-11-24): the two police barrier looks, mixed per line (`barrierStyle`). */
export type BarrierStyle = "sawhorse" | "concrete";

/** Drawing units across a barrier (its 0.5 m depth): the looks are drawn on a 32-unit-deep strip and scaled to fit. */
const BARRIER_UNITS = 32;
/** Where the end lamps sit, in units from each end (the view's blinkers sit 5 map px = 10 units in: `blinkerSpots`). */
const BARRIER_LAMP_U = 10;

/**
 * A police barrier seen from above, `w` long × `h` deep (px, +x along it), drawn at its real length: the
 * sawhorses or concrete blocks repeat along the line instead of one picture being stretched.
 * - `sawhorse` (B1): a row of striped boards on splayed A-frame legs with rubber feet;
 * - `concrete` (B3): heavy concrete blocks with yellow POLICE LINE tape strung between them.
 * Amber lamp housings sit at both ends (the view animates their glow). Asset review: "it's just a line,
 * it could even be a crosswalk".
 */
export function drawBarrier(g: G, w: number, h: number, style: BarrierStyle = "sawhorse"): void {
  const k = h / BARRIER_UNITS;
  g.save();
  g.scale(k, k);
  if (style === "concrete") drawConcreteLine(g, w / k);
  else drawSawhorseLine(g, w / k);
  g.restore();
}

/** Small seeded random for wear marks (the same marks every bake). */
function wearRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function lampHousing(g: G, x: number, y: number, box: boolean): void {
  if (box) {
    g.fillStyle = "#2a2a2a";
    g.fillRect(x - 4, y - 3, 8, 6);
  }
  g.fillStyle = "#e39a2c";
  circle(g, x, y, 2.6);
  g.fill();
}

function drawSawhorseLine(g: G, L: number): void {
  const H = BARRIER_UNITS;
  const n = Math.max(1, Math.round(L / 64));
  const unit = L / n;
  const cy = H / 2;
  for (let u = 0; u < n; u++) {
    const x0 = u * unit;
    // the lower cross rails beside the board, then the splayed legs and rubber feet
    g.strokeStyle = "#3a3d42";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x0 + 9, 6);
    g.lineTo(x0 + unit - 9, 6);
    g.moveTo(x0 + 9, H - 6);
    g.lineTo(x0 + unit - 9, H - 6);
    g.stroke();
    for (const lx of [x0 + 9, x0 + unit - 9]) {
      g.strokeStyle = "#55595f";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(lx, cy);
      g.lineTo(lx - 1, 3);
      g.moveTo(lx, cy);
      g.lineTo(lx - 1, H - 3);
      g.stroke();
      g.fillStyle = "#16171a";
      g.fillRect(lx - 4, 1, 6, 3);
      g.fillRect(lx - 4, H - 4, 6, 3);
    }
    // the board: its dark underside (thickness), then the striped top face
    const bx = x0 + 2;
    const bw = unit - 4;
    g.fillStyle = "#0d0e10";
    g.fillRect(bx, cy - 4, bw, 10);
    g.save();
    g.beginPath();
    g.rect(bx, cy - 6, bw, 9);
    g.clip();
    g.fillStyle = "#e6e2d6";
    g.fillRect(bx, cy - 6, bw, 9);
    g.fillStyle = "#24497e";
    for (let sx = bx - 12; sx < bx + bw; sx += 14) {
      g.beginPath();
      g.moveTo(sx, cy + 3);
      g.lineTo(sx + 7, cy + 3);
      g.lineTo(sx + 16, cy - 6);
      g.lineTo(sx + 9, cy - 6);
      g.closePath();
      g.fill();
    }
    const r = wearRng(11 + u);
    g.fillStyle = "rgba(40,30,20,0.35)";
    for (let i = 0; i < 6; i++) g.fillRect(bx + r() * bw, cy - 6 + r() * 9, 2 + r() * 4, 1);
    g.restore();
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(bx, cy - 6, bw, 1);
    g.strokeStyle = "#08080a";
    g.lineWidth = 1;
    g.strokeRect(bx + 0.5, cy - 5.5, bw - 1, 11);
  }
  lampHousing(g, BARRIER_LAMP_U, cy - 5, true);
  lampHousing(g, L - BARRIER_LAMP_U, cy - 5, true);
}

function drawConcreteLine(g: G, L: number): void {
  const H = BARRIER_UNITS;
  const BW = 40; // block length (units)
  const end = BW / 2 + 4;
  const n = Math.max(2, Math.round((L - 2 * end) / 112) + 1);
  const centres = Array.from({ length: n }, (_, i) => end + ((L - 2 * end) * i) / (n - 1));
  // the tape first (under the blocks), two strands with a slight sag
  for (const [y0, sag] of [
    [11, 2.5],
    [21, -2],
  ] as const) {
    for (let b = 0; b < n - 1; b++) {
      const a = centres[b] as number;
      const c = centres[b + 1] as number;
      g.save();
      g.strokeStyle = "#e8c228";
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(a, y0);
      g.quadraticCurveTo((a + c) / 2, y0 + sag, c, y0);
      g.stroke();
      g.setLineDash([5, 7]);
      g.strokeStyle = "#141414";
      g.lineWidth = 1.4;
      g.stroke();
      g.restore();
    }
  }
  for (const [i, cx] of centres.entries()) {
    const x0 = cx - BW / 2;
    const gr = g.createLinearGradient(0, 1, 0, H - 1);
    gr.addColorStop(0, "#9b978e");
    gr.addColorStop(0.5, "#7d7a73");
    gr.addColorStop(1, "#4e4c48");
    g.fillStyle = gr;
    g.fillRect(x0, 1, BW, H - 2);
    g.fillStyle = "#a9a59c"; // the narrow top
    g.fillRect(x0 + 2, 12, BW - 4, 8);
    g.fillStyle = "rgba(255,255,255,0.3)";
    g.fillRect(x0 + 2, 12, BW - 4, 1);
    const r = wearRng(51 + i);
    for (let q = 0; q < 14; q++) {
      g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.12)";
      g.fillRect(x0 + r() * BW, 1 + r() * (H - 2), 1 + r() * 3, 1 + r() * 2);
    }
    g.fillStyle = "rgba(0,0,0,0.4)"; // a chipped corner
    g.beginPath();
    g.moveTo(x0 + BW, H - 1);
    g.lineTo(x0 + BW - 6, H - 1);
    g.lineTo(x0 + BW, H - 7);
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.7)";
    g.lineWidth = 1;
    g.strokeRect(x0 + 0.5, 1.5, BW - 1, H - 3);
  }
  // lamps on the end blocks, where the view's blinkers sit
  lampHousing(g, BARRIER_LAMP_U, H / 2, false);
  lampHousing(g, L - BARRIER_LAMP_U, H / 2, false);
}

/** A dumpster seen from above (a `block` mutation): green steel, two lids, corner caps. */
export function drawDumpster(g: G, w: number, h: number): void {
  g.fillStyle = "#2f4a37";
  g.fillRect(1, 1, w - 2, h - 2);
  bevel(g, 1, 1, w - 2, h - 2, 2, "rgba(255,255,255,0.22)", "rgba(0,0,0,0.45)");
  // two lids (one slightly open: a dark gap) and a hinge line
  g.fillStyle = "#38563f";
  g.fillRect(4, 4, w / 2 - 5, h - 8);
  g.fillRect(w / 2 + 1, 6, w / 2 - 5, h - 10);
  g.fillStyle = "rgba(0,0,0,0.55)";
  g.fillRect(w / 2 - 1, 4, 2, h - 8);
  g.strokeStyle = "rgba(0,0,0,0.4)";
  g.lineWidth = 1;
  for (let x = 8; x < w - 4; x += 6) {
    g.beginPath();
    g.moveTo(x, 6);
    g.lineTo(x, h - 6);
    g.stroke();
  }
  g.fillStyle = "#1b1d1c";
  for (const [x, y] of [
    [1, 1],
    [w - 5, 1],
    [1, h - 5],
    [w - 5, h - 5],
  ] as const)
    g.fillRect(x, y, 4, 4);
  g.fillStyle = "rgba(200,190,150,0.35)"; // spilled rubbish
  g.fillRect(w * 0.15, h - 4, 5, 3);
  outline(g, 0.75, 0.75, w - 1.5, h - 1.5, 1.5);
}

/** A generic blockage (crates and rubble) for a `block` mutation that has no art of its own. */
export function drawBlock(g: G, w: number, h: number): void {
  g.fillStyle = "#4a4136";
  g.fillRect(1, 1, w - 2, h - 2);
  const n = Math.max(2, Math.round((w * h) / 400));
  for (let i = 0; i < n; i++) {
    const cw = 8 + hash(i * 3.7) * Math.min(14, w / 2);
    const ch = 8 + hash(i * 5.3) * Math.min(14, h / 2);
    const x = 2 + hash(i * 1.9) * Math.max(0, w - cw - 4);
    const y = 2 + hash(i * 7.1) * Math.max(0, h - ch - 4);
    g.fillStyle = i % 2 ? "#6b5a42" : "#5a5a55";
    g.fillRect(x, y, cw, ch);
    bevel(g, x, y, cw, ch, 1.5, "rgba(255,255,255,0.2)", "rgba(0,0,0,0.45)");
  }
  outline(g, 0.75, 0.75, w - 1.5, h - 1.5, 1.5);
}
