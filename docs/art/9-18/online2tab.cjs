// Story 9.18 (AC 17): online, two tabs see the same cone. Real server + dev client on your own ports (see
// tools/netaudit/smoke2tab.cjs for the setup; server with DEV_STARTING_WALLET=2000). Tab A buys Molotovs (through the
// app's own shop store), both tap Ready, A aims and throws (E); both tabs' drawn zones are read and compared, and both
// are shot at ~1.5 s.   BASE=http://127.0.0.1:5392 NODE_PATH=$(npm root -g) node docs/art/9-18/online2tab.cjs
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5392";
const OUT = __dirname;
(async () => {
  const b = await chromium.launch();
  const tab = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => console.log("ERR", e.message));
    await p.goto(BASE + "/");
    await p.fill('input[placeholder="Name"]', name);
    return p;
  };
  const A = await tab("TabA");
  const B = await tab("TabB");
  await A.click("text=Create game");
  await A.waitForSelector(".lobby__code");
  const code = (await A.textContent(".lobby__code")).trim();
  console.log("room", code);
  await B.fill('input[placeholder="CODE"]', code);
  await B.click("button:has-text('Join')");
  await B.waitForSelector(".lobby__code");
  await A.waitForTimeout(1500);
  for (const p of [A, B]) {
    await p.getByRole("button", { name: /^ready$/i }).first().click({ timeout: 10000 });
  }
  await A.waitForTimeout(1500);
  await A.screenshot({ path: "/tmp/claude-0/-home-user-topdown-shooter/9600355d-ead3-51de-83da-4b77d91618b0/scratchpad/lobbyA.png" });
  await A.getByRole("button", { name: /start/i }).first().click({ timeout: 15000 });
  const inGame = (p) => p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && window.__game.scene.isActive("Game") && s.molotovView && s.host && s.host.world && s.host.world.run.phase === "build"; }, null, { timeout: 90000 });
  await inGame(A);
  await inGame(B);
  await A.evaluate(() => window.__game.scene.getScene("Game").host.buyItem("molotovs")); // what the shop's Molotovs button sends
  await A.waitForTimeout(1500);
  console.log("A slot", await A.evaluate(() => { const s = window.__game.scene.getScene("Game"); const me = s.host.world.players.get(s.host.localPlayerId); return [me.consumable, me.consumableCount, me.wallet]; }));
  // the build phase runs out (its Ready button is drawn in the canvas)
  await A.waitForFunction(() => window.__game.scene.getScene("Game").host.world.run.phase === "wave", null, { timeout: 120000 });
  await A.waitForTimeout(500);
  await A.mouse.move(700, 230);
  await A.waitForTimeout(400);
  await A.keyboard.press("KeyE");
  const zone = (p) => p.evaluate(() => {
    const s = window.__game.scene.getScene("Game");
    const z = s.molotovView.fires.live[0];
    return z ? { id: z.id, x: z.x, y: z.y, dirX: z.dirX, dirY: z.dirY, clipM: z.clipM, age: s.acidClockS - z.startS, atlas: s.molotovView.atlas, sprites: s.molotovView.particleCount() } : null;
  });
  await A.waitForFunction(() => window.__game.scene.getScene("Game").molotovView.fires.live.length > 0, null, { timeout: 10000 });
  await B.waitForFunction(() => window.__game.scene.getScene("Game").molotovView.fires.live.length > 0, null, { timeout: 10000 });
  await A.waitForTimeout(1200);
  await Promise.all([A.screenshot({ path: `${OUT}/online-tabA.png` }), B.screenshot({ path: `${OUT}/online-tabB.png` })]);
  const za = await zone(A);
  const zb = await zone(B);
  console.log("A", JSON.stringify(za));
  console.log("B", JSON.stringify(zb));
  const same = za && zb && za.id === zb.id && za.x === zb.x && za.y === zb.y && za.dirX === zb.dirX && za.dirY === zb.dirY && za.clipM === zb.clipM;
  console.log(same ? "SAME cone in both tabs (to the bit)" : "DIFFERENT");
  await b.close();
})().catch((e) => { console.log("FATAL", e.message); process.exit(1); });
