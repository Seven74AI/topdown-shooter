const { chromium } = require("playwright");
const BASE = "http://127.0.0.1:5417";
const OUT = process.argv[2];
async function api(path, body) {
  const r = await fetch(BASE + "/api" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return [r.status, await r.json().catch(() => ({}))];
}
const results = [];
const note = (name, ok, extra) => { results.push([name, ok]); console.log((ok ? "PASS " : "FAIL ") + name + (extra !== undefined ? " :: " + JSON.stringify(extra) : "")); };
(async () => {
  const b = await chromium.launch();
  for (const [w, h, tag] of [[390, 844, "portrait"], [844, 390, "landscape"]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const T = (id) => `[data-testid="${id}"]`;
    const user = "tv_" + tag.slice(0, 4) + "_" + (Date.now() % 100000);
    try {
      let [, t] = await api("/account/tv/ticket", { label: "Living room" });
      await page.goto(`${BASE}/tv-link/${t.ticketId}`);
      await page.waitForSelector(T("tvl-need"), { timeout: 30000 });
      await page.screenshot({ path: `${OUT}/${tag}-1-need.png` });
      note(`${tag}: a guest is asked to log in or save first`, true);
      await page.click(T("tvl-save"));
      await page.fill('input[name="username"]', user);
      await page.fill('input[name="new-password"]', "couch-coop-horde-17");
      await page.click(T("ac-main"));
      await page.waitForSelector(T("account-code"), { timeout: 30000 });
      await page.click("text=I saved it");
      await page.waitForSelector(T("tvl-question"), { timeout: 30000 });
      const q = await page.innerText(T("tvl-question"));
      note(`${tag}: back at the question after creating the account`, q === `Play as ${user} on this TV?`, q);
      note(`${tag}: the TV's label is shown`, (await page.innerText(T("tvl-label"))) === "TV: Living room");
      note(`${tag}: Remember me is OFF by default`, (await page.getAttribute(T("tvl-remember"), "aria-checked")) === "false");
      await page.screenshot({ path: `${OUT}/${tag}-2-question.png` });
      for (const tid of ["tvl-remember", "tvl-no", "tvl-yes"]) {
        const bx = await page.locator(T(tid)).boundingBox();
        note(`${tag}: ${tid} on screen and >= 44 px tall`, bx.y >= 0 && bx.y + bx.height <= h && bx.x >= 0 && bx.x + bx.width <= w && bx.height >= 44, bx);
      }
      const top = await page.evaluate(() => { const el = document.querySelector('[data-testid="tvl-yes"]'); const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
      note(`${tag}: nothing covers the Yes button`, top);
      await page.click(T("tvl-yes"));
      await page.waitForSelector(T("tvl-done"), { timeout: 30000 });
      await page.screenshot({ path: `${OUT}/${tag}-3-done.png` });
      const [, polled] = await api("/account/tv/poll", { ticketId: t.ticketId, seatToken: t.seatToken });
      note(`${tag}: the TV's poll says approved, not remembered, as the account`, polled.status === "approved" && polled.remembered === false && polled.session.account.username === user, polled.status);
      await page.click(T("tvl-close"));
      if (tag === "portrait") {
        // Back on the start screen the game asks to rotate again (only the TV screens are upright).
        note("portrait: the start screen still asks to rotate", await page.locator(".rotate-overlay").isVisible());
        const [, t3] = await api("/account/tv/ticket", { label: "Den" });
        await page.goto(`${BASE}/tv-link`);
        await page.waitForSelector(T("tvl-code"), { timeout: 30000 });
        await page.screenshot({ path: `${OUT}/${tag}-5-code.png` });
        await page.fill(T("tvl-code"), t3.code);
        await page.click(T("ac-main"));
        await page.waitForSelector(T("tvl-question"), { timeout: 30000 });
        await page.click(T("tvl-remember"));
        await page.screenshot({ path: `${OUT}/${tag}-6-remember-on.png` });
        await page.click(T("tvl-yes"));
        await page.waitForSelector(T("tvl-done"), { timeout: 30000 });
        const [, p3] = await api("/account/tv/poll", { ticketId: t3.ticketId, seatToken: t3.seatToken });
        note("portrait: the typed code signs in, remembered", p3.status === "approved" && p3.remembered === true);
        // the guest path upright: Log in form from the question
        const other = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
        const p2 = await other.newPage();
        const [, t4] = await api("/account/tv/ticket", {});
        await p2.goto(`${BASE}/tv-link/${t4.ticketId}`);
        await p2.waitForSelector(T("tvl-need"), { timeout: 30000 });
        await p2.click(T("tvl-login"));
        await p2.fill('input[name="username"]', user);
        await p2.fill('input[name="password"]', "couch-coop-horde-17");
        await p2.screenshot({ path: `${OUT}/${tag}-8-login.png` });
        await p2.click(T("ac-main"));
        await p2.waitForSelector(T("tvl-question"), { timeout: 30000 });
        note("portrait: a second phone logs in and lands on the question", (await p2.innerText(T("tvl-question"))) === `Play as ${user} on this TV?`);
        await p2.click(T("tvl-no"));
        await p2.waitForSelector(T("tvl-question"), { state: "detached", timeout: 30000 });
        const [, p4] = await api("/account/tv/poll", { ticketId: t4.ticketId, seatToken: t4.seatToken });
        note("portrait: No tells the TV refused", p4.status === "refused", p4.status);
        await other.close();
        note(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
        await ctx.close();
        continue;
      }
      await page.waitForSelector(T("ac-open-tvs"), { timeout: 30000 });
      await page.screenshot({ path: `${OUT}/${tag}-4-start-line.png` });
      await page.click(T("ac-open-tvs"));
      await page.waitForSelector(T("tvl-row"), { timeout: 30000 });
      note(`${tag}: My TVs lists the TV`, (await page.locator(T("tvl-row")).count()) === 1, await page.innerText(T("tvl-list")));
      const [, t2] = await api("/account/tv/ticket", {});
      await page.click(T("tvl-enter-code"));
      await page.fill(T("tvl-code"), t2.code !== "000000" ? "000000" : "000001");
      await page.click(T("ac-main"));
      await page.waitForSelector(T("tvl-error"), { timeout: 30000 });
      note(`${tag}: a wrong code says so`, (await page.innerText(T("tvl-error"))).includes("no longer on the TV"));
      await page.screenshot({ path: `${OUT}/${tag}-5-code.png` });
      await page.fill(T("tvl-code"), t2.code);
      await page.click(T("ac-main"));
      await page.waitForSelector(T("tvl-question"), { timeout: 30000 });
      await page.click(T("tvl-remember"));
      note(`${tag}: the switch turns on`, (await page.getAttribute(T("tvl-remember"), "aria-checked")) === "true");
      await page.screenshot({ path: `${OUT}/${tag}-6-remember-on.png` });
      await page.click(T("tvl-yes"));
      await page.waitForSelector(T("tvl-done"), { timeout: 30000 });
      await page.click(T("tvl-close"));
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="tvl-row"]').length === 2, null, { timeout: 30000 });
      await page.screenshot({ path: `${OUT}/${tag}-7-list.png` });
      const [, polled2] = await api("/account/tv/poll", { ticketId: t2.ticketId, seatToken: t2.seatToken });
      note(`${tag}: the second TV is remembered`, polled2.remembered === true);
      const rows = page.locator(T("tvl-row"));
      let idx = 0;
      for (let i = 0; i < 2; i++) if ((await rows.nth(i).innerText()).includes("Remembered")) idx = i;
      await rows.nth(idx).locator(T("tvl-remove")).click();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="tvl-row"]').length === 1, null, { timeout: 30000 });
      const [st] = await api("/account/tv/session", { token: t2.seatToken });
      const [st1] = await api("/account/tv/session", { token: t.seatToken });
      note(`${tag}: Remove signs that TV out at once, the other stays`, st === 401 && st1 === 200, [st, st1]);
    } catch (e) {
      note(`${tag}: flow ran to the end`, false, String(e).slice(0, 300));
      await page.screenshot({ path: `${OUT}/${tag}-FAIL.png` });
    }
    note(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  await b.close();
  const bad = results.filter(([, ok]) => !ok);
  console.log(`${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
})();
