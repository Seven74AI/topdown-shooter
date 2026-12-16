import { createRequire } from "node:module";
import { join } from "node:path";

/**
 * Story 10.13: what the feedback page's browser checks share (`feedbackArtDomLayout.test.ts`: the real drawing;
 * `feedbackDomLayout.test.ts`: answers, filter, sounds, guest and admin views with the drawing stubbed). Each check
 * starts its own Vite dev server and Chromium; the three server routes are stubbed in the page (`page.route`: no
 * database). Without Chromium + Playwright the checks skip (never fail), like the other DOM checks.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");

type Route = { request(): { url(): string; postData(): string | null }; fulfill(o: { status: number; contentType: string; body: string }): Promise<void> };
export type Page = {
  goto(u: string): Promise<unknown>;
  route(glob: string, fn: (r: Route) => unknown): Promise<void>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForFunction(fn: string, arg?: unknown, o?: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
  click(sel: string): Promise<void>;
  fill(sel: string, v: string): Promise<void>;
  close(): Promise<void>;
};
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Pw = { chromium: { launch(): Promise<Browser> } };

export let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

export type Post = { path: string; body: Record<string, unknown> };

/** One Vite dev server + one Chromium for a check file; `open` makes a page whose account routes answer as `who`. */
export class FeedbackPages {
  browser: Browser | null = null;
  readonly posts: Post[] = [];
  private server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
  private base = "";

  constructor(private readonly opts: { stubDrawing?: string } = {}) {}

  async start(): Promise<void> {
    const { createServer } = await import("vite");
    this.server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof this.server;
    await this.server!.listen();
    this.base = this.server!.resolvedUrls!.local[0] as string;
    try {
      this.browser = await pw!.chromium.launch();
    } catch {
      this.browser = null;
    }
  }

  async stop(): Promise<void> {
    await this.browser?.close();
    await this.server?.close();
  }

  /** A page whose `/api/account/feedback/*` answers as `who` ("guest", "friend" or "admin"). */
  async open(who: "guest" | "friend" | "admin", path: string): Promise<Page> {
    const page = await this.browser!.newPage({ viewport: { width: 375, height: 812 } });
    const stub = this.opts.stubDrawing;
    if (stub !== undefined) await page.route("**/src/gallery/collect.ts*", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: stub }));
    await page.route("**/api/account/**", async (route) => {
      const url = route.request().url();
      const body = JSON.parse(route.request().postData() ?? "{}") as Record<string, unknown>;
      const json = (status: number, b: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
      if (url.endsWith("/account/session")) return json(503, {});
      if (who === "guest") return json(403, { message: "sign_in_required" });
      if (url.endsWith("/feedback/mine")) return json(200, { name: who === "admin" ? "Designer" : "Mina", admin: who === "admin", answers: [{ assetId: "behemoth/walk", verdict: "keep", comment: "heavy, good", updatedAt: "2026-12-16T09:00:00.000Z" }] });
      if (url.endsWith("/feedback/answer")) {
        this.posts.push({ path: "answer", body });
        return json(200, { ok: true, updatedAt: new Date().toISOString() });
      }
      if (url.endsWith("/feedback/all")) return who === "admin" ? json(200, { rows: ROWS, truncated: false }) : json(403, { message: "forbidden" });
      return json(404, {});
    });
    await page.goto(`${this.base}feedback.html${path}`);
    return page;
  }
}

export const ROWS = [
  { assetId: "zombies/walker_a", verdict: "rework", comment: "arms too long", name: "Mina", username: "mina", createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" },
  { assetId: "zombies/walker_a", verdict: "rework", comment: "<script>window.__pwned=1</script>", name: "Theo", username: "theo", createdAt: "2026-12-16T11:00:00.000Z", updatedAt: "2026-12-16T11:00:00.000Z" },
  { assetId: "behemoth/walk", verdict: "keep", comment: "", name: "Theo", username: "theo", createdAt: "2026-12-16T11:00:00.000Z", updatedAt: "2026-12-16T11:00:00.000Z" },
  { assetId: "sounds/weapon_shotgun_fire", verdict: "rework", comment: "too quiet", name: "Mina", username: "mina", createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" },
];

export const noHScroll = "document.documentElement.scrollWidth <= innerWidth";
