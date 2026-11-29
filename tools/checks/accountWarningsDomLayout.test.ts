import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ACCOUNT_ERRORS } from "@topdown/shared";

/**
 * Story 7.13 (AC 1, 2: 7.6 B18 / B19 end to end in the REAL account screen). The page's `fetch` is stubbed (no game
 * server here), so this checks the client half: what the form sends and what it shows for the server's answer. The
 * server half (409 `name_taken`, the 11th name check a minute from one address → 429) is
 * `apps/server/src/auth/accountAuth.test.ts › Story 7.6 review L6 (B18)`.
 *
 * - B18: Save my progress with a taken name → one POST /account/upgrade, the 409 `name_taken` answer shows "That name
 *   is taken" in the form's error line; a 429 shows the limit line.
 * - B19: Log in, as a guest WITH progress → "This phone's guest progress will be added to that account." is on the form
 *   before anything is sent (zero /account/login calls); a guest with NO progress, or a logged-in phone, doesn't see it.
 * Skipped (never failed) without Chromium + Playwright.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  evaluate(src: string, arg: undefined): Promise<unknown>;
  close(): Promise<void>;
};

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;

/** In-page: a fetch stub that logs every call and answers `/account/<route>` from `window.__answers`. */
const STUB = `
  if (!window.__stubbed) {
    window.__stubbed = true;
    window.__calls = [];
    window.__answers = {};
    window.fetch = async (url, init) => {
      const path = new URL(String(url), location.href).pathname;
      window.__calls.push({ path, body: init && init.body ? JSON.parse(init.body) : null });
      const key = Object.keys(window.__answers).find((k) => path.endsWith(k));
      if (!key) return new Response("{}", { status: 503, headers: { "content-type": "application/json" } });
      const a = window.__answers[key];
      return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
    };
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const typeIn = (input, v) => { input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); };
`;

describe.skipIf(!pw)("Story 7.13 (B18 / B19): the account forms' warnings in a real browser", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
      return;
    }
    page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    await page.goto(server!.resolvedUrls!.local[0] as string);
    await page.waitForSelector("#start-name", { timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.waitForSelector("#start-name", { timeout: 60_000 });
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  for (const c of [
    { status: 409, message: "name_taken", line: "That name is taken" },
    { status: 429, message: "rate_limited", line: null },
  ] as const) {
    it(`B18: Save with the server answering ${c.status} ${c.message} → one upgrade call and the error line`, async (ctx) => {
      if (!page) return ctx.skip();
      const r = (await page.evaluate(
        `(async (c) => {
          ${STUB}
          const ui = await import("/src/ui/uiState.ts");
          const as = await import("/src/net/accountStore.ts");
          ui.uiStore.set({ kind: "start" });
          await wait(30);
          as.accountStore.accept(null);
          window.__calls.length = 0;
          window.__answers = { "/account/upgrade": { status: c.status, body: { message: c.message } } };
          ui.uiStore.set({ kind: "account", view: "save", back: { kind: "start" } });
          await wait(120);
          const [user, pass] = document.querySelectorAll("[data-testid=account-save] .ac-input");
          typeIn(user, "Taken_Name");
          typeIn(pass, "zebra lamp 7");
          await wait(60);
          const main = document.querySelector("[data-testid=ac-main]");
          const enabled = !main.disabled;
          main.click();
          for (let i = 0; i < 40 && !document.querySelector("[data-testid=ac-error]"); i++) await wait(50);
          return {
            enabled,
            calls: window.__calls.filter((x) => x.path.endsWith("/account/upgrade")),
            error: document.querySelector("[data-testid=ac-error]")?.textContent ?? null,
            stillOnForm: !!document.querySelector("[data-testid=account-save]"),
          };
        })(${JSON.stringify(c)})`,
        undefined,
      )) as { enabled: boolean; calls: { body: { username: string } }[]; error: string | null; stillOnForm: boolean };
      expect(r.enabled).toBe(true);
      expect(r.calls).toHaveLength(1);
      expect(r.calls[0]!.body.username).toBe("Taken_Name");
      expect(r.error).toBe(c.line ?? ACCOUNT_ERRORS.rate_limited); // a 429 says so: it never claims the name is taken
      expect(r.stillOnForm).toBe(true); // a refusal keeps the form (no code card)
    }, 30_000);
  }

  for (const c of [
    { id: "a guest with Supplies", user: null, progress: { supplies: 340, lifetimeSupplies: 340, unlocks: [] }, warn: true },
    { id: "a guest with an unlock only", user: null, progress: { supplies: 0, lifetimeSupplies: 100, unlocks: ["mine"] }, warn: true },
    { id: "a guest with no progress", user: null, progress: { supplies: 0, lifetimeSupplies: 0, unlocks: [] }, warn: false },
    { id: "a logged-in phone", user: "mo_42", progress: { supplies: 340, lifetimeSupplies: 340, unlocks: [] }, warn: false },
  ] as const) {
    it(`B19: Log in as ${c.id} → the merge warning ${c.warn ? "shows" : "doesn't show"} before any request`, async (ctx) => {
      if (!page) return ctx.skip();
      const r = (await page.evaluate(
        `(async (c) => {
          ${STUB}
          const ui = await import("/src/ui/uiState.ts");
          const as = await import("/src/net/accountStore.ts");
          const ps = await import("/src/net/progressStore.ts");
          ui.uiStore.set({ kind: "start" });
          await wait(30);
          as.accountStore.accept(c.user);
          ps.progressStore.accept(c.progress);
          window.__calls.length = 0;
          window.__answers = {};
          ui.uiStore.set({ kind: "account", view: "login", back: { kind: "start" } });
          await wait(120);
          const before = window.__calls.filter((x) => x.path.endsWith("/account/login")).length;
          const w = document.querySelector("[data-testid=ac-merge-warning]");
          // the warning sits above the fields and the main button (seen before tapping Log in)
          const first = document.querySelector("[data-testid=account-login] .ac-input");
          const above = w ? w.getBoundingClientRect().bottom <= first.getBoundingClientRect().top + 0.5 : null;
          return { before, warning: w ? w.textContent : null, above, form: !!document.querySelector("[data-testid=account-login]") };
        })(${JSON.stringify(c)})`,
        undefined,
      )) as { before: number; warning: string | null; above: boolean | null; form: boolean };
      expect(r.form).toBe(true); // liveness: the Log in form is on the page
      expect(r.before).toBe(0);
      if (c.warn) {
        expect(r.warning).toBe("This phone's guest progress will be added to that account.");
        expect(r.above).toBe(true);
      } else expect(r.warning).toBeNull();
    }, 30_000);
  }
});
