import { describe, expect, it } from "vitest";
import { ACID_FROTH_BEADS, ACID_FROTH_SPOTS } from "../../apps/client/src/render/acidLook";

/**
 * Story 9.19 (AC 2): the AC-N froth beads sit on the crack crossings of the zone pictures in the `matter` atlas. The
 * game keeps their places as numbers (`acidLook.ts › ACID_FROTH_SPOTS`); this keeps them equal to the atlas page's own
 * crack net (`matter-ac-n-tex.ts › craze(5 | 12).spots`, the two zone variants' seeds in `matter.atlas.ts`).
 * The page module is loaded by a computed path: it is DOM code that the tools' typecheck (no DOM lib) doesn't follow
 * (`craze` itself is pure).
 */
const PAGE = "../../docs/art/photoreal-5/src/matter-ac-n-tex";
type Craze = { craze(seed: number): { spots: [number, number][] } };
describe("Story 9.19: the froth spots match the atlas's crack net", () => {
  it("zone variants 0 and 1 (seeds 5 and 12)", async () => {
    const { craze } = (await import(/* @vite-ignore */ PAGE)) as Craze;
    [5, 12].forEach((seed, v) => {
      const page = craze(seed).spots.slice(0, ACID_FROTH_BEADS);
      const game = ACID_FROTH_SPOTS[v] as readonly (readonly [number, number])[];
      expect(game).toHaveLength(ACID_FROTH_BEADS);
      page.forEach(([x, y], k) => {
        expect(game[k]?.[0]).toBeCloseTo(x, 2);
        expect(game[k]?.[1]).toBeCloseTo(y, 2);
      });
    });
  });
});
