/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.7: shop and building on the real TV page and two real controller pages (touch events only; the second is the smallest
 * phone, 568 × 320) on one real server: the list, carrying (green and red), Rotate, Place, the next one, Undo, a building's own
 * buttons with its mark on the TV, Move, the shop, and the wave starting with a building in hand. Pictures of all three pages.
 *   npx tsx tools/tv/tvBuildPages.ts <out folder>
 */
import { changeDecayStage, startWave } from "@topdown/shared";
import { loadavg } from "node:os";
import { openPages } from "./pagesRig";
import { until } from "./tvRig";

const [out = "tv-build"] = process.argv.slice(2);
const { tv, pads, world, errors, close } = await openPages(out, [{ width: 844, height: 390 }, { width: 568, height: 320 }]);
const steps: Record<string, unknown> = {};
const mine = (i: number) => world.buildings.list.filter((b) => b.ownerId === `p${i}`);
const look = async (name: string): Promise<void> => {
  await tv.screenshot({ path: `${out}/${name}-tv.png` });
  for (const [i, p] of pads.entries()) await p.page.screenshot({ path: `${out}/${name}-phone${i}.png` });
  steps[name] = {
    hands: await tv.evaluate(() => [0, 1].map((i) => structuredClone((globalThis as any).__game.scene.getScene("Game").host.tvHands.live(i)))),
    built: world.buildings.list.map((b) => `${b.ownerId} ${b.type} ${b.gx},${b.gy} r${b.rot}`),
    money: [0, 1].map((i) => world.players.get(`p${i}`)!.wallet),
  };
};
const wait = (ms: number): Promise<void> => tv.waitForTimeout(ms);
const tap = async (i: number, id: string): Promise<void> => {
  await pads[i]!.page.waitForSelector(`[data-testid="${id}"]`, { timeout: 6000 });
  await wait(380); // a button that just appeared ignores a tap
  await pads[i]!.touch(5, await pads[i]!.box(id));
  await wait(60);
  await pads[i]!.touch(5, null);
  await wait(250);
};
const walk = async (i: number, dx: number, dy: number, ms: number): Promise<void> => {
  const at = await pads[i]!.box("ctl-move");
  await pads[i]!.touch(0, at);
  await pads[i]!.touch(0, { x: at.x + dx * 55, y: at.y + dy * 55 });
  await wait(ms);
  await pads[i]!.touch(0, null);
  await wait(700);
};
const hand = (i: number): Promise<any> => tv.evaluate((slot: number) => structuredClone((globalThis as any).__game.scene.getScene("Game").host.tvHands.live(slot)), i);

for (const page of [tv, ...pads.map((p) => p.page)]) await page.addStyleTag({ content: ".dev-gear { display: none }" }); // a dev build's own button
try {
  [[24, 15], [28, 17]].forEach(([x, y], i) => Object.assign(world.players.get(`p${i}`)!, { x, prevX: x, y, prevY: y, wallet: 3000 }));
  await wait(800);
  await look("1-empty");
  await tap(0, "ctl-build");
  await tap(1, "ctl-build");
  await look("2-list");
  await pads[0]!.page.locator('[data-testid="build-auto_turret"]').tap();
  await pads[1]!.page.locator('[data-testid="build-wood_barricade"]').tap();
  await walk(0, -1, 0, 200);
  await walk(1, 1, 0, 200);
  await look("3-carry-green-and-red");
  await tap(1, "ctl-place"); // red: refused with its reason, as in the phone game
  await look("3b-refused");
  if (world.buildings.list.length > 0 || world.players.get("p1")!.wallet !== 3000) errors.push("a refused building was built or charged");
  Object.assign(world.players.get("p1")!, { x: 25, prevX: 25, y: 18.5, prevY: 18.5 });
  await wait(500);
  await walk(1, -1, 0, 200);
  const shown = await hand(1);
  await tap(1, "ctl-place");
  await until("the barricade", () => mine(1).length === 1, 4000);
  const b = mine(1)[0]!;
  if (shown.look === 0 && (b.gx !== shown.gx || b.gy !== shown.gy || b.rot !== shown.rot)) errors.push(`placed ${b.gx},${b.gy} but the TV showed ${shown.gx},${shown.gy}`);
  await wait(300);
  await look("4-placed-next-in-hand");
  await walk(1, 0, -1, 150); // the stick takes the next one along
  await look("5-next-carried");
  await tap(1, "ctl-cancel");
  b.hp = 60;
  await wait(500);
  await look("6-by-my-building");
  await tap(1, "ctl-near-move");
  await look("7-moving");
  await tap(1, "ctl-cancel");
  await tap(0, "ctl-cancel");
  await tap(0, "ctl-shop");
  await tap(1, "ctl-shop");
  await wait(600);
  await look("8-shop");
  for (const p of pads) await p.page.locator(".shop__head button", { hasText: /close/i }).tap();
  // the dark stage, and a view each
  changeDecayStage(world, 5);
  await tap(0, "ctl-build");
  await pads[0]!.page.locator('[data-testid="build-wood_barricade"]').tap();
  await tap(1, "ctl-build");
  await pads[1]!.page.locator('[data-testid="build-auto_turret"]').tap();
  [4, 44].forEach((x, i) => Object.assign(world.players.get(`p${i}`)!, { x, prevX: x, y: 16, prevY: 16 }));
  await tv.waitForFunction(() => (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count === 2, null, { timeout: 15_000 });
  await wait(1500);
  await look("8b-dark-and-split");
  await tap(1, "ctl-cancel");
  const money = world.players.get("p0")!.wallet;
  startWave(world);
  await wait(900);
  await look("9-wave-started");
  if (world.players.get("p0")!.wallet !== money || mine(0).length > 0) errors.push("the wave's start charged or built something");
  if ((await hand(0)) !== null) errors.push("the TV still shows a carried building in the wave");
} catch (e) {
  errors.push(String(e));
  await look("failed");
}
console.log(JSON.stringify({ steps, load: loadavg()[0]?.toFixed(1), errors }, null, 1));
await close();
process.exit(errors.length > 0 ? 1 : 0);
