/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.7 (review): carried buildings where the TV's picture is split: three views, and a building that crosses the line
 * between two. The real TV page and three real controller pages; the pictures are for a person to look at.
 *   npx tsx tools/tv/tvBuildViews.ts <out folder>
 */
import { openPages } from "./pagesRig";

const [out = "tv-views"] = process.argv.slice(2);
const { tv, pads, world, errors, close } = await openPages(out, [0, 1, 2].map(() => ({ width: 568, height: 320 })));
const put = (at: readonly (readonly [number, number])[]): void => at.forEach(([x, y], i) => Object.assign(world.players.get(`p${i}`)!, { x, prevX: x, y, prevY: y, wallet: 9000 }));
const seen = (): Promise<any> =>
  tv.evaluate(() => {
    const s = (globalThis as any).__game.scene.getScene("Game");
    return { views: s.splitCams.layout.count, hands: [0, 1, 2].map((i) => structuredClone(s.host.tvHands.live(i))) };
  });
const face = async (i: number, dx: number, dy: number): Promise<void> => {
  const pad = pads[i]!;
  const at = await pad.box("ctl-move");
  await pad.touch(0, at);
  await pad.touch(0, { x: at.x + dx * 55, y: at.y + dy * 55 });
  await tv.waitForTimeout(120);
  await pad.touch(0, null);
};
const steps: Record<string, unknown> = {};
for (const page of [tv, ...pads.map((p) => p.page)]) await page.addStyleTag({ content: ".dev-gear { display: none }" });
try {
  put([[5, 8], [44, 8], [24, 29]]);
  for (const [i, pad] of pads.entries()) {
    await pad.page.locator('[data-testid="ctl-build"]').tap();
    await pad.page.locator(`[data-testid="build-${["auto_turret", "wood_barricade", "wood_barricade"][i]}"]`).tap();
  }
  await tv.waitForFunction(() => (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count === 3, null, { timeout: 15_000 });
  await tv.waitForTimeout(1500);
  steps["three-views"] = await seen();
  await tv.screenshot({ path: `${out}/three-views-tv.png` });
  // two far apart in one view, the right one by the line with a barricade turned lengthwise: it reaches past it
  await pads[2]!.page.locator('[data-testid="ctl-rotate"]').tap();
  for (const x of [12, 14, 15]) {
    put([[4, 16], [44, 16], [x, 16]]);
    await Promise.all([face(0, 1, 0), face(1, -1, 0), face(2, 1, 0)]);
    await tv.waitForTimeout(2500);
    steps[`line-${x}`] = await seen();
    await tv.screenshot({ path: `${out}/line-${x}-tv.png` });
  }
} catch (e) {
  errors.push(String(e));
  await tv.screenshot({ path: `${out}/failed-tv.png` });
}
console.log(JSON.stringify({ steps, errors }, null, 1));
await close();
process.exit(errors.length > 0 ? 1 : 0);
