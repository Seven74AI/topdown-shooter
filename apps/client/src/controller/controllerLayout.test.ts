import { describe, expect, it } from "vitest";
import { STICK_RADIUS_CSS_PX } from "../input/TouchSticks";
import { HELD_CHIPS } from "../ui/connectionModel";
import { MIN_BUTTON_CSS_PX } from "../ui/sizes";
import { buttonRect, CONTROLLER_BUTTONS, controllerLayout, type ControllerButton, type Rect } from "./controllerLayout";

const SIZES = [
  [568, 320],
  [640, 360],
  [667, 375],
  [740, 360],
  [844, 390],
  [932, 430],
  [1180, 820],
] as const;
const INSETS = [
  { top: 0, right: 0, bottom: 0, left: 0 },
  { top: 0, right: 44, bottom: 21, left: 44 },
  { top: 0, right: 59, bottom: 21, left: 59 },
  { top: 20, right: 0, bottom: 0, left: 0 },
];
const over = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("controllerLayout (Story 16.3, AC 10)", () => {
  it("everything is inside the safe area, at least 44 px, and nothing overlaps: Ready and the consumable have places of their own (review M1)", () => {
    for (const [w, h] of SIZES)
      for (const s of INSETS) {
        if (w < 640 && s.left > 44) continue; // no 568 px phone has a 59 px notch
        {
          const l = controllerLayout(w, h, s);
          const at = `${w}x${h} ${JSON.stringify(s)}`;
          const r = STICK_RADIUS_CSS_PX;
          const pad = (x: number): Rect => ({ x: x - r, y: l.padY - r, w: 2 * r, h: 2 * r });
          const parts: [string, Rect][] = [["health", l.health], ["wave", l.wave], ["menu", l.menu], ["ping", l.ping], ["move", pad(l.moveX)], ["aim", pad(l.aimX)], ["row0", l.rows[0]], ["weapon", l.weapon], ["swap", l.swap], ["consumable", l.consumable], ["ready", l.ready]];
          for (const [name, b] of parts) {
            expect(b.x, `${at} ${name}`).toBeGreaterThanOrEqual(s.left);
            expect(b.x + b.w, `${at} ${name}`).toBeLessThanOrEqual(w - s.right);
            expect(b.y, `${at} ${name}`).toBeGreaterThanOrEqual(s.top);
            expect(b.y + b.h, `${at} ${name}`).toBeLessThanOrEqual(h - s.bottom);
          }
          for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) expect(over(parts[i]![1], parts[j]![1]), `${at}: ${parts[i]![0]} / ${parts[j]![0]}`).toBe(false);
          for (const id of CONTROLLER_BUTTONS) {
            const b = buttonRect(l, id);
            expect(Math.min(b.w, b.h), `${at} ${id}`).toBeGreaterThanOrEqual(MIN_BUTTON_CSS_PX);
          }
          // Story 16.7: what shows together between waves: hands empty by a building, and carrying one
          const pads: [string, Rect][] = [["move pad", pad(l.moveX)], ["aim pad", pad(l.aimX)], ["ready", l.ready]];
          const ids = (list: readonly ControllerButton[]): [string, Rect][] => list.map((id) => [id, buttonRect(l, id)]);
          for (const set of [[...pads, ...ids(["shop", "undo", "build", "repair", "upgrade", "sell", "move", "swap", "consumable"])], [...pads, ...ids(["cancel", "rotate", "place", "undoHeld"]), ["carry", l.carry] as [string, Rect], ["reason", l.rows[2]] as [string, Rect]]])
            for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) expect(over(set[i]![1], set[j]![1]), `${at}: ${set[i]![0]} / ${set[j]![0]}`).toBe(false);
          expect(l.moveX + r).toBeLessThan(w / 2); // each pad on its own half, where a touch gives that stick
          expect(l.aimX - r).toBeGreaterThan(w / 2);
          expect(l.wave.w, at).toBeGreaterThan(90);
        }
      }
  });

  it("the ping chips open under the ping button, clear of each other and of the other buttons of the top band", () => {
    const l = controllerLayout(568, 320, INSETS[1]!);
    const all = [...l.chips, l.menu, l.ping, l.weapon];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(over(all[i]!, all[j]!)).toBe(false);
    for (const c of l.chips) expect(c.x + c.w).toBeLessThanOrEqual(568 - 44);
  });

  it("the shop and building buttons have rows of their own between waves (Story 16.7): never on Swap, the consumable or Ready", () => {
    const l = controllerLayout(844, 390, INSETS[1]!);
    for (const b of [...l.later, ...Object.values(l.near), l.undoHeld, l.carry]) for (const r of [l.swap, l.consumable, l.ready]) expect(over(r, b)).toBe(false);
    expect(HELD_CHIPS.leftPx).toBe(l.health.x - 44); // the "reconnecting" chips line up under my health
  });
});
