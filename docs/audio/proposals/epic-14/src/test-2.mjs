// Uses sounds-2.html from disk as the designer would: every play button, pause, picks, reasons, the copied text, a refused clipboard.
//   node docs/audio/proposals/epic-14/src/test-2.mjs <folder for screenshots>
import { chromium, devices } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const URL = "file://" + resolve("docs/audio/proposals/epic-14/sounds-2.html"), OUT = process.argv[2];
const b = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] });
const open = async (o = {}, init) => {
  const c = await b.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, ...o }), p = await c.newPage(); p.errors = [];
  p.on("pageerror", (e) => p.errors.push(String(e))); p.on("console", (m) => { if (["error", "warning"].includes(m.type())) p.errors.push(m.text()); });
  p.on("request", (r) => { if (/^https?:/.test(r.url())) p.errors.push("network " + r.url()); });
  if (init) await p.addInitScript(init);
  await p.goto(URL); return p;
};
const pick = (p, code) => p.locator(`[data-pick="${code}"]`), state = (p) => p.evaluate(() => window.__e14.state());
const plays = async () => { // every play button: it starts, it is the only one, it stops
  const p = await open(), keys = await p.locator(".play").evaluateAll((l) => l.map((e) => e.dataset.key));
  assert.equal((await state(p)).ctx, null);
  for (const [i, k] of keys.entries()) {
    await p.locator(".play").nth(i).tap(); await p.waitForFunction((l) => { const s = window.__e14.state(); return s.on === 1 && s.ctx === "running" && document.querySelectorAll(".play")[l].classList.contains("on"); }, i, { timeout: 5000 });
    if (k === "OG-D") { // pause and step back in
      await p.waitForTimeout(700); await p.locator("#ring").tap(); await p.waitForTimeout(400); const h = (await state(p)).held; await p.waitForTimeout(500); assert.equal((await state(p)).held, h);
      await p.locator("#ring").tap(); await p.waitForTimeout(500); assert.ok((await state(p)).held > h); await p.locator("#skip").tap(); await p.waitForTimeout(200); assert.ok((await state(p)).held >= 15);
      await p.screenshot({ path: OUT + "/play.png" });
    }
  }
  await p.locator("#stop").tap(); assert.equal((await state(p)).on, 0); assert.deepEqual(p.errors, []);
  return `${keys.length} play buttons, one sound at a time`;
};
const picks = async () => {
  const p = await open({ permissions: ["clipboard-read", "clipboard-write"] });
  const read = async () => { await p.locator("#copy").tap(); await p.waitForFunction(() => document.querySelector("#copy").textContent.startsWith("Cop")); await p.waitForTimeout(100); const t = await p.evaluate(() => navigator.clipboard.readText()); assert.equal(await p.locator("#copy").textContent(), "Copied ✓"); await p.locator("#hide").tap(); return t; };
  const options = await p.locator(".card[data-code]").count(), buttons = await p.locator('[data-pick]:not([data-pick="none"])').count();
  for (const w of [390, 360, 320, 844]) { await p.setViewportSize({ width: w, height: 750 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sideways scroll at ${w}`); }
  await p.setViewportSize({ width: 390, height: 750 });
  assert.equal(await read(), "Sounds, round 2\nOG: not picked yet\nOD: not picked yet");
  await pick(p, "OG-E").tap(); await pick(p, "OG-D").tap(); await pick(p, "OD-F").tap();
  assert.equal(await read(), "Sounds, round 2\nOG-D\nOD-F");
  await p.locator("#why-OG").fill("a bit lower"); await pick(p, "OD-F").tap(); await p.locator("#why-OD").fill("none feels\nlike a win");
  const want = "Sounds, round 2\nOG-D (note: a bit lower)\nOD: none, because none feels like a win"; assert.equal(await read(), want);
  await p.reload(); assert.equal(await read(), want); // a reload keeps the answer
  await pick(p, "OG-D").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/picked.png" }); await p.locator("#why-OD").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/none.png" });
  assert.deepEqual(p.errors, []); return `${options} options shown, ${buttons} with a Pick button; copied text right`;
};
const refused = async (what, init) => {
  const p = await open({}, init); await pick(p, "OG-E").tap(); await pick(p, "OD-C").tap(); await p.locator("#copy").tap(); await p.waitForTimeout(150);
  const r = await p.evaluate(() => { const t = document.querySelector("#answer"), q = t.getBoundingClientRect(); return { v: t.value, sel: t.value.slice(t.selectionStart, t.selectionEnd), seen: q.height > 40 && q.top >= 0 && q.bottom <= innerHeight, btn: document.querySelector("#copy").textContent }; });
  assert.deepEqual(r, { v: "Sounds, round 2\nOG-E\nOD-C", sel: "Sounds, round 2\nOG-E\nOD-C", seen: true, btn: "Copy it below" }); await p.screenshot({ path: `${OUT}/refused.png` }); assert.deepEqual(p.errors, []); return `clipboard ${what}: text box shown and selected`;
};
try {
  const r = await Promise.all([plays(), picks(),
    refused("refused", () => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) } }); document.execCommand = () => false; }),
    refused("missing", () => { Object.defineProperty(navigator, "clipboard", { value: undefined }); document.execCommand = () => { throw new Error("no"); }; })]);
  const d = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await d.screenshot({ path: OUT + "/full.png", fullPage: true }); console.log(r.join("\n"));
} finally { await b.close(); }
