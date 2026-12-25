/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.5: the TV's darkness, fog, rain and marks in every view: pictures from the real page with four scripted phones.
 *   npx tsx tools/tv/tvEffects.ts <out folder> views <stage 1–5> [diagonal|straight] [dark]    1 to 4 views
 *   npx tsx tools/tv/tvEffects.ts <out folder> slide <stage> [diagonal|straight] [dark]        two part and meet again, frame by frame
 */
import { setForcedBlackout, spawnZombie } from "@topdown/shared";
import { writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { SCENES, openTvStage } from "./tvStage";

const [out = "tv-effects", what = "views", stageArg = "5", style = "diagonal", darkArg = ""] = process.argv.slice(2);
const stage = Number(stageArg);
const dark = darkArg === "dark";
const { page, browser, world, put, errors } = await openTvStage(out, stage, style, dark);
const tag = `${what}-${style}-s${stage}${dark ? "-dark" : ""}`;
const results: Record<string, unknown> = {};
const views = (): Promise<number> => page.evaluate(() => (globalThis as any).__game.scene.getScene("Game").splitCams.layout.count);
for (let i = 0; i < 40; i++) world.zombies.hp[spawnZombie(world, "walker", 2 + ((i * 7.3) % 44), 2 + ((i * 4.7) % 28), true)] = 1e6;

if (what === "views") {
  for (const [name, at] of Object.entries(SCENES)) {
    put(at as [number, number][]);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${out}/${tag}-${name.replaceAll(" ", "-")}.png` });
    results[name] = await views();
  }
} else {
  // Every drawn frame: its size-down picture and how much it differs from the one before (a pop or a black frame stands out).
  await page.evaluate(() => {
    const g = (globalThis as any).__game;
    const small = (globalThis as any).document.createElement("canvas");
    small.width = 320;
    small.height = 180;
    const c = small.getContext("2d", { willReadFrequently: true })!;
    let last: Uint8ClampedArray | null = null;
    const log = ((globalThis as any).__frames = [] as { t: number; n: number; mean: number; diff: number; url: string }[]);
    g.events.on("postrender", () => {
      if (!(globalThis as any).__record) return;
      c.drawImage(g.canvas, 0, 0, 320, 180);
      const d = c.getImageData(0, 0, 320, 180).data;
      let sum = 0;
      let diff = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = d[i]! + d[i + 1]! + d[i + 2]!;
        sum += l;
        if (last) diff += Math.abs(l - (last[i]! + last[i + 1]! + last[i + 2]!));
      }
      last = d;
      const n = (320 * 180 * 3);
      log.push({ t: performance.now(), n: g.scene.getScene("Game").splitCams.layout.count, mean: +(sum / n).toFixed(2), diff: +(diff / n).toFixed(2), url: small.toDataURL("image/jpeg", 0.8) });
    });
  });
  const run = async (name: string, frames: number, act: (i: number) => void): Promise<void> => {
    await page.evaluate(() => ((globalThis as any).__record = true));
    for (let i = 0; i < frames; i++) {
      act(i);
      await page.waitForTimeout(50);
    }
    const log = (await page.evaluate(() => {
      (globalThis as any).__record = false;
      return (globalThis as any).__frames.splice(0);
    })) as { t: number; n: number; mean: number; diff: number; url: string }[];
    results[name] = log.map((f) => `${f.n}:${f.mean}/${f.diff}`).join(" ");
    const at = [...log.keys()].filter((i) => log[i]!.n !== log[i - 1]?.n || i % Math.ceil(log.length / 10) === 0).slice(0, 16);
    const around = [...new Set(at.flatMap((i) => [i - 1, i, i + 1]))].filter((i) => log[i]).slice(0, 30);
    // one sheet, in time order
    const sheet = await page.evaluate(async (urls: string[]) => {
      const s = (globalThis as any).document.createElement("canvas");
      s.width = 5 * 320;
      s.height = Math.ceil(urls.length / 5) * 180;
      const c = s.getContext("2d")!;
      for (const [i, u] of urls.entries()) {
        const img = new (globalThis as any).Image();
        img.src = u;
        await img.decode();
        c.drawImage(img, (i % 5) * 320, Math.floor(i / 5) * 180);
      }
      return s.toDataURL("image/jpeg", 0.85);
    }, around.map((i) => log[i]!.url));
    writeFileSync(`${out}/${tag}-${name}.jpg`, Buffer.from(sheet.slice(sheet.indexOf(",") + 1), "base64"));
  };
  const apart = (d: number): void => put([[24 - d / 2, 15], [24 + d / 2, 15.5], [23 - d / 2, 17], [25 + d / 2, 17]]);
  apart(20);
  await page.waitForTimeout(1500);
  await run("part", 60, (i) => apart(20 + i * 0.35));
  await run("meet", 70, (i) => apart(41 - i * 0.45));
  if (dark) {
    put(SCENES["4 views"] as [number, number][]);
    await page.waitForTimeout(1500);
    await run("lights-on-off", 60, (i) => i === 20 && setForcedBlackout(world, 0 as never));
  }
}
console.log(JSON.stringify({ tag, results, load: loadavg()[0]?.toFixed(1), errors }, null, 1));
await browser.close();
process.exit(0);
