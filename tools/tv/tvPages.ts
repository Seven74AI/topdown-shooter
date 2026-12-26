/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Stories 16.3 + 16.4 together: the real TV page and two real controller pages (`/j/<code>`, touch events only) in Chromium on
 * one real server. Both survivors walk apart and back (split, then join), fire, swap, and one goes down. Pictures of all three
 * pages at each step, and what the TV and the server say.
 *   npx tsx tools/tv/tvPages.ts <out folder>
 */
import { downPlayer } from "@topdown/shared";
import { loadavg } from "node:os";
import { openPages } from "./pagesRig";

const [out = "tv-pages"] = process.argv.slice(2);
const { tv, pads, world, errors, close } = await openPages(out, [{ width: 844, height: 390 }, { width: 844, height: 390 }]);

const body = (i: number) => world.players.get(`p${i}`)!;
[[24, 15], [24, 18]].forEach(([x, y], i) => Object.assign(body(i), { x, prevX: x, y, prevY: y }));
for (let i = 0; i < 2; i++) body(i).loadout.slots[1] = { weapon: "smg", ammo: 40, reloadTicks: 0, cooldownS: 0, level: 1 };
// every shot the server fires, and every one the TV draws
await tv.evaluate(() => {
  const host = (globalThis as any).__game.scene.getScene("Game").host;
  const n = ((globalThis as any).__shots = { server: [0, 0], drawn: [0, 0] });
  host.tvSurvivors.slice(0, 2).forEach((s: any, i: number) => {
    const heard = s.serverShot.bind(s);
    s.serverShot = (t: number, e: unknown) => (n.server[i]!++, heard(t, e));
  });
  const drain = host.drainEvents.bind(host);
  host.drainEvents = () => {
    const events = drain();
    for (const e of events) if (e.type === "weapon.fired") n.drawn[Number(e.playerId.slice(1))]!++;
    return events;
  };
});
const steps: Record<string, unknown> = {};
const look = async (name: string): Promise<void> => {
  await tv.screenshot({ path: `${out}/${name}-tv.png` });
  for (const [i, p] of pads.entries()) await p.page.screenshot({ path: `${out}/${name}-phone${i}.png` });
  steps[name] = {
    ...(await tv.evaluate(() => {
      const g = (globalThis as any).__game.scene.getScene("Game");
      return { views: g.splitCams.layout.count, tv: [0, 1].map((i) => g.host.world.players.get(`p${i}`)).map((p: any) => [p.x.toFixed(1), p.y.toFixed(1), p.status].join()), shots: structuredClone((globalThis as any).__shots) };
    })),
    server: [0, 1].map((i) => [body(i).x.toFixed(1), body(i).y.toFixed(1), body(i).status, body(i).loadout.active].join()),
  };
};
/** Thumb on a stick, pushed `px` px (move: up and down, aim: sideways); null lets go. */
const push = async (i: number, stick: "ctl-move" | "ctl-aim", px: number | null): Promise<void> => {
  const p = pads[i]!;
  const id = stick === "ctl-move" ? 0 : 1;
  if (px === null) return p.touch(id, null);
  const at = await p.box(stick);
  if (!p.fingers.has(id)) await p.touch(id, at);
  await p.touch(id, id === 0 ? { x: at.x, y: at.y + px } : { x: at.x + px, y: at.y });
};
const views = (): Promise<number> => tv.evaluate(() => (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count);
const waitViews = async (n: number): Promise<void> => {
  const end = Date.now() + 12_000;
  while ((await views()) !== n) {
    if (Date.now() > end) throw new Error(`the TV never showed ${n} view(s): ${JSON.stringify([0, 1].map((i) => [body(i).x, body(i).y]))}`);
    await tv.waitForTimeout(50);
  }
};

try {
  await tv.waitForTimeout(500);
  await look("1-together");
  await Promise.all([push(0, "ctl-move", -60), push(1, "ctl-move", 60)]);
  await waitViews(2);
  await tv.waitForTimeout(500);
  await look("2-apart");
  await Promise.all([push(0, "ctl-move", null), push(1, "ctl-move", null)]);
  await Promise.all([push(0, "ctl-aim", 60), push(1, "ctl-aim", -60)]);
  await tv.waitForTimeout(1500);
  await look("3-firing");
  await Promise.all([push(0, "ctl-aim", null), push(1, "ctl-aim", null)]);
  for (const p of pads) {
    await p.touch(2, await p.box("ctl-swap"));
    await p.touch(2, null);
  }
  await tv.waitForTimeout(1500);
  await Promise.all([push(0, "ctl-aim", 60), push(1, "ctl-aim", -60)]);
  await tv.waitForTimeout(1000);
  await look("4-swapped-and-firing");
  await Promise.all([push(0, "ctl-aim", null), push(1, "ctl-aim", null)]);
  downPlayer(world, body(1));
  await tv.waitForTimeout(1200);
  await look("5-one-down");
  await push(0, "ctl-move", 60);
  await waitViews(1);
  await tv.waitForTimeout(700);
  await push(0, "ctl-move", null);
  await tv.waitForTimeout(500);
  await look("6-together-again");
} catch (e) {
  errors.push(String(e));
  await look("failed");
}
console.log(JSON.stringify({ steps, load: loadavg()[0]?.toFixed(1), errors }, null, 1));
await close();
process.exit(errors.length > 0 ? 1 : 0);
