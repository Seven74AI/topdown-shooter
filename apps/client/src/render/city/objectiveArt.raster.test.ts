/**
 * Story 14.5: the side objectives' sheets and their put-together order, against the approved plan's own functions
 * (`docs/art/14-5/src/models.ts › opsOf`) and drawn with a real Canvas 2D (`@napi-rs/canvas`, tests only).
 */
import { describe, expect, it } from "vitest";
import { MOVERS, ORDER, OVER_PEOPLE, partsAt as planParts } from "../../../../../docs/art/14-5/src/plan";
import { opsOf as planOps } from "../../../../../docs/art/14-5/src/models";
import { MARKS as PLAN_MARKS } from "../../../../../docs/art/14-5/src/takes";
import { OBJECTIVE_CODES, newParts, partsAt, type ObjectiveCode } from "../objectivePlan";
import { nodeCanvas, pixelsOf } from "../objectiveView.testkit";
import { MARKS } from "./objectiveDraw";
import { OBJECTIVE_SHEET_MAX_PX, objectivePictureNames, objectivePictureSteps, objectiveSheetSpec, objectiveSheetSpecs } from "./objectiveFrames";
import { MAX_OPS, OpList, opsOf, overPeople, type Op } from "./objectiveParts";

const steps: readonly (readonly [number, number])[] = [...Array.from({ length: 401 }, (_, i) => [i / 400, 0] as const), ...Array.from({ length: 101 }, (_, i) => [1, i / 100] as const)];
/** Where an op puts its picture, and what of it is seen. */
const facts = (o: Record<string, unknown>): Record<string, unknown> => {
  const c = o.clip as readonly number[] | undefined;
  const f = o.shadeFit as readonly number[] | undefined;
  return { el: o.el, pic: o.pic, x: o.x ?? 0, y: o.y ?? 0, rot: o.rot ?? 0, px: o.px ?? 0, py: o.py ?? 0, sx: o.sx ?? 1, sy: o.sy ?? 1, alpha: o.alpha ?? 1, lift: o.lift ?? 0, shadow: !o.noShadow, clip: c ? [c[0], c[2]] : null, fit: f ? [...f] : null };
};
const mine = (o: Op): Record<string, unknown> => ({ el: o.el, pic: o.pic, x: o.x, y: o.y, rot: o.rot, px: o.px, py: o.py, sx: o.sx, sy: o.sy, alpha: o.alpha, lift: o.lift, shadow: o.shadow, clip: o.clip ? [o.cx0, o.cx1] : null, fit: o.fit ? [o.fa0, o.fa1, o.fb0, o.fb1] : null });
const same = (a: unknown, b: unknown): boolean => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => same(v, b[i])) : a === b);

describe("Story 14.5: the parts, put together", () => {
  it("RD-B's four lamps stand round the place where the crate lands (R2 = move), 2.4 m below the radio's middle", () => {
    const mid = [0, 1].map((k) => MARKS.reduce((s, m) => s + (m[k] as number), 0) / 4);
    expect(mid[0]).toBeCloseTo(0, 6);
    expect(mid[1]).toBeCloseTo(2.4, 6);
    (PLAN_MARKS as unknown as [number, number][]).splice(0, 4, ...MARKS.map(([x, y]) => [x, y] as [number, number]));
  });

  for (const c of OBJECTIVE_CODES) it(`${c}: at every progress the plan's parts, in the plan's order, where the plan puts them`, () => {
    const list = new OpList();
    const P = newParts();
    let most = 0;
    for (const [u, v] of steps) for (const white of v > 0 ? [0.5, 1] : [0]) {
      const want = planOps(c, u, planParts(c, u, v), white).map((o) => facts(o as unknown as Record<string, unknown>));
      partsAt(P, u, v);
      opsOf(list, c, u, P, white);
      const got = list.ops.slice(0, list.n).map(mine);
      expect(got.map((o) => o.pic), `u ${u} v ${v}`).toEqual(want.map((o) => o.pic));
      for (let i = 0; i < got.length; i++) for (const [k, w] of Object.entries(want[i] as object)) {
        const g = (got[i] as Record<string, unknown>)[k];
        if (!same(g, w)) throw new Error(`${String(want[i]?.pic)} at u ${u}, v ${v}: ${k} is ${String(g)} instead of ${String(w)}`);
      }
      // the parts' layers never change places
      const at = got.map((o) => ORDER[c].indexOf(o.el as string));
      expect(at.every((a, i) => a >= 0 && (i === 0 || a >= (at[i - 1] as number))), `order at u ${u}`).toBe(true);
      most = Math.max(most, list.n);
    }
    expect(most).toBeGreaterThan(5);
    expect(most, "MAX_OPS holds the fullest moment").toBeLessThanOrEqual(MAX_OPS);
  });

  it("while the bar fills only the plan's movers change", () => {
    const list = new OpList();
    const P = newParts();
    for (const c of OBJECTIVE_CODES) {
      const still = (u: number): string => {
        partsAt(P, u, 0);
        opsOf(list, c, u, P, 0);
        return JSON.stringify(list.ops.slice(0, list.n).filter((o) => !MOVERS[c].includes(o.el)).map(mine));
      };
      const first = still(0);
      for (let i = 1; i <= 100; i++) expect(still(i / 100), `${c} at ${i} %`).toBe(first);
      for (const el of ORDER[c]) expect(overPeople(c, el)).toBe((OVER_PEOPLE[c] ?? []).includes(el));
    }
  });

  it("every picture that is ever asked for is on the sheet, and none is baked for nothing", () => {
    const list = new OpList();
    const P = newParts();
    for (const c of OBJECTIVE_CODES) {
      const used = new Set<string>();
      for (let i = 0; i <= 4000; i++) {
        partsAt(P, i / 4000, 0);
        opsOf(list, c, i / 4000, P, 0);
        for (let k = 0; k < list.n; k++) used.add((list.ops[k] as Op).pic);
      }
      for (let i = 0; i <= 500; i++) {
        partsAt(P, 1, i / 500);
        opsOf(list, c, 1, P, Math.min(1, i / 100));
        for (let k = 0; k < list.n; k++) used.add((list.ops[k] as Op).pic);
      }
      expect([...used].sort(), c).toEqual(objectivePictureNames(c).sort());
    }
  });
});

describe("Story 14.5: the sheets", () => {
  it("one sheet per look, at most 1024 px, under 4 MB; all five under 12", () => {
    let all = 0;
    for (const s of objectiveSheetSpecs()) {
      const mb = (s.w * s.h * 4) / 1e6;
      expect(Math.max(s.w, s.h), s.key).toBeLessThanOrEqual(OBJECTIVE_SHEET_MAX_PX);
      expect(mb, s.key).toBeLessThan(4);
      all += mb;
    }
    expect(all).toBeLessThan(12);
  });

  for (const c of OBJECTIVE_CODES) it(`${c}: no picture is cut by its frame, and none wastes room`, () => {
    const spec = objectiveSheetSpec(c);
    const bad: string[] = [];
    let n = 0;
    for (const name of objectivePictureNames(c)) {
      const it2 = objectivePictureSteps(c as ObjectiveCode, name, nodeCanvas);
      let r = it2.next();
      while (!r.done) r = it2.next();
      const p = spec.pics.get(name);
      for (const [canvas, frame, room] of [[r.value.pic, p?.frame, 6], [r.value.shade, p?.shade, 8]] as const) {
        if (!canvas) continue;
        const f = spec.frames.get(frame ?? "");
        expect([canvas.width, canvas.height], `${name}`).toEqual([f?.w, f?.h]);
        const d = pixelsOf(canvas);
        const w = canvas.width;
        const h = canvas.height;
        let [x0, y0, x1, y1] = [w, h, -1, -1];
        for (let i = 3; i < d.length; i += 4) {
          if ((d[i] as number) <= 8) continue;
          const x = ((i - 3) / 4) % w;
          const y = Math.floor((i - 3) / 4 / w);
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        if (x1 < 0) { bad.push(`${name}: empty`); continue; }
        const free = [x0, y0, w - 1 - x1, h - 1 - y1];
        if (Math.min(...free) < 1) bad.push(`${frame ?? ""} touches its frame's edge: ${free.join(" ")}`);
        if (Math.max(...free) > room) bad.push(`${frame ?? ""} wastes room: ${free.join(" ")}`);
        n++;
      }
    }
    expect(n).toBeGreaterThan(20);
    expect(bad).toEqual([]);
  });
});
