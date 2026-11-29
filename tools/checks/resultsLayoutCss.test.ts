import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RW_BTN_H, RW_CUE_H, RW_GAP, RW_ITEM_PIC, RW_MAX_W, RW_PLATE_PAD, RW_REPORT_FULL_MIN, RW_REPORT_SHORT_MIN, RW_REPORT_W, RW_REPORT_W_FULL, RW_REPORT_W_ICON, RW_TEXT_PX, RW_WEAR_W } from "../../apps/client/src/ui/rewardsModel";

/**
 * Story 7.2 (R9, the evacVoteCss pattern) → Story 9.7f (RS2): the Results CSS (`overlay.css`, the "Story 9.7f: Results in
 * RS2" section) uses exactly the numbers `layoutResults` gives the layout test, so the tested layout is the drawn one; and
 * no text in it is set below 14 px (F2). (Lives here: vitest empties CSS imports inside the client.)
 */
const UI = join(__dirname, "..", "..", "apps", "client", "src", "ui");
const css = readFileSync(join(UI, "overlay.css"), "utf8");
const START = css.indexOf("Story 9.7f: Results in RS2 Two plates");
const END = css.indexOf("End of Story 9.7f's Results section");
const block = css.slice(START, END);

function rule(sel: string): string {
  const m = new RegExp(`(?:^|\\n)${sel.replace(/[.]/g, "\\.")}\\s*\\{([^}]*)\\}`).exec(block);
  if (!m) throw new Error(`no ${sel} rule`);
  return m[1] as string;
}
const px = (body: string, prop: string): number => Number(new RegExp(`(?:^|;|\\s)${prop}:\\s*(\\d+)px`).exec(body)?.[1]);

describe("Story 9.7f: Results RS2 CSS matches rewardsModel", () => {
  it("one Results section, bounded by its markers", () => {
    expect(START).toBeGreaterThan(0);
    expect(END).toBeGreaterThan(START);
    expect(css.indexOf("Story 9.7f: Results in RS2 Two plates", START + 1)).toBe(-1);
  });

  it("gap, plate width ((max − gap) / 2), plate padding, buttons 44, Report 100 / 168 at 330, Wear it 92, picture 48, cue 4 + 20", () => {
    const rw = rule(".results.rw");
    expect(px(rw, "gap")).toBe(RW_GAP);
    expect(rw).toContain("max(8px, env(safe-area-inset-bottom))");
    expect(rw).toContain("max(8px, env(safe-area-inset-left))");
    expect(px(rule(".rw-card"), "max-width")).toBe((RW_MAX_W - RW_GAP) / 2);
    expect(px(rule(".rw-card"), "padding")).toBe(RW_PLATE_PAD);
    expect(px(rule(".btn.rw-btn"), "min-height")).toBe(RW_BTN_H);
    expect(px(rule(".rw-report"), "min-height")).toBe(RW_BTN_H);
    expect(px(rule(".rw-report"), "width")).toBe(RW_REPORT_W);
    expect(block).toContain(`@container rw-team (min-width: ${RW_REPORT_FULL_MIN}px)`);
    expect(block).toContain(`@container rw-team (max-width: ${RW_REPORT_SHORT_MIN - 0.02}px)`);
    expect(block).toMatch(new RegExp(`width: ${RW_REPORT_W_ICON}px; /\\* RW_REPORT_W_ICON`));
    expect(block).toMatch(new RegExp(`width: ${RW_REPORT_W_FULL}px; /\\* RW_REPORT_W_FULL`));
    expect(px(rule(".ph-btn.rw-item__wear"), "width")).toBe(RW_WEAR_W);
    expect(px(rule(".ph-btn.rw-item__wear"), "min-height")).toBe(RW_BTN_H);
    expect(px(rule(".rw-item__pic"), "width")).toBe(RW_ITEM_PIC);
    const cue = rule(".rw-cue");
    expect(px(cue, "height") + Number(/margin: (\d+)px/.exec(cue)?.[1])).toBe(RW_CUE_H);
  });

  it("F2: no font size below 14 px in the section; the headline, the TOTAL and the item name use the model's sizes", () => {
    const sizes = [...block.matchAll(/font(?:-size)?:[^;]*?(\d+)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(30);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(RW_TEXT_PX.label);
    expect(rule(".rw-big__n")).toContain(`${RW_TEXT_PX.big}px`);
    expect(rule(".rw-total__n")).toContain(`${RW_TEXT_PX.total}px`);
    expect(rule(".rw-item__name")).toContain(`${RW_TEXT_PX.item}px`);
    expect(rule(".results.rw h1")).toContain(`${RW_TEXT_PX.head}px`);
  });

  it("7.13 L2: no line clamp on an item row; the rookie badge's old TOTAL-row rules are gone", () => {
    expect(block).not.toMatch(/line-clamp/);
    expect(css).not.toMatch(/\.rw-rookie\s*\{/);
    expect(css).not.toMatch(/\.rw-total\s*\{/);
  });
});
