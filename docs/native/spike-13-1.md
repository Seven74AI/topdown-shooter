# Native spike 13.1: results (2026-11-28)

Run: [ios-spike #5 (green)](https://github.com/Seven74AI/topdown-shooter/actions/runs/46159214584) · branch `spike-13-1` @ `363bcd3` · macOS image `macos-26` (macOS 26.7.2) · Xcode 26.6 · Simulator iPhone 17 Pro, iOS 26.5 · Capacitor 8.6.3 (`@capacitor/preferences` 8.0.1) · Swift Package Manager (no CocoaPods)
Earlier green run used for two stills (03, 08): [ios-spike #4](https://github.com/Seven74AI/topdown-shooter/actions/runs/46157257802) @ `0ba477a`.
Simulator numbers are indicative only (not a phone: a CI virtual Mac whose Simulator froze the page for 10–60 s while a screenshot was taken).

## Summary (for the designer, 5 lines max)

1. The game wraps as an iPhone app with no Apple account: it builds in about 70 s, starts in the Simulator, draws with WebGL, and an online game with a bot reaches wave 1. In the stress test, 150 zombies run at about 55 fps (Simulator).
2. **One open risk:** in 5 of 7 game starts, making one of our code-drawn textures threw an error inside the game scene's start, so the scene stopped half-built and the screen stayed black. **The cause is unknown:** either WebKit's canvas memory limit (which iPhone Safari would share) or a GPU-process fault of the CI Simulator (its log shows WebKit killing and restarting its GPU process). New story 13.10, first in Epic 13: make a failed texture never black out the game, pin down the cause, then check on a real iPhone.
3. As expected, the app can't use the account cookie and the server refuses its origin `capacitor://localhost` (13.3, 13.4); invite links say `capacitor://localhost/j/…` (13.4).
4. Small layout fixes: the lobby's first player card sits under the Dynamic Island, the start screen's bottom buttons are cut at 402 px tall, and the browser's "Add to Home Screen" hint shows inside the app.
5. Good news: audio plays without a first tap, saved data survives a relaunch, a clean game survives an app switch (but its graphics were never lost, so the 4.13 texture redraw wasn't tested by the switch), and the app is 10 MB.

## Checks

| # | Check | Result | Evidence | Fix and owner story |
| --- | --- | --- | --- | --- |
| F1 | Boot and WebGL | **pass** (but see F2/F10 for the texture failure) | `F1`: `href capacitor://localhost`, `rendererType 2` (WebGL), `glVersion "WebGL 1.0"`, `glRenderer "Apple GPU"`, `webgl2 true`, `maxTexture 8192`, `dpr 3`, viewport 874 × 402, `bootLoaderLeft false`; launch → first `boot` line 29 s on the first launch, 7–9 s after. Loading screen (10.4) shows and leaves (`07-stress-150.png` shows the game; the "Drawing the city…" screen was seen in run 4). Oswald loads from `capacitor://` once the HUD needs it (`fonts ["Oswald 600","Oswald 700"]` in a run; `[]` on the start screen, which doesn't use it). Absolute `/assets/...` paths work, so `base: "/"` is kept. UA says `iPhone OS 18_7` on iOS 26.5 (WebKit's frozen UA). | — |
| F2 | Practice solo + `?stress=150` | **pass in 1 of 3 tries** (indicative numbers) | Run 5, `F2` samples every 3 s: 150 alive / 150 in view, fps 50 → 58 after warm-up (min 12–29), tick 0.7–0.9 ms, render 1.7–2.3 ms, update 0.9–1.5 ms (`07-stress-150.png`: overlay "FPS 58 (min 28)"). Runs 3 and 4: the same scene hit the texture failure (run 4's still: it never got past "Drawing the city…"; F10 below). Plain Practice solo (`?solo`, run 5 phase D) hit the same failure: black screen (`04-solo-black-after-texture-error.png`), 0 frames recorded in 45 s. | **blocker until checked on a real iPhone:** new **13.10** (below) |
| F3 | Audio | **pass** (better than expected) | `F3_before`: Phaser's AudioContext is already `running` at boot, before any input. `F3_after`: a fresh `AudioContext` starts `suspended` and `resume()` makes it `running` with no user gesture (Capacitor's WKWebView needs no gesture for media). After the app switch the context read `interrupted`, then `running` again on return (run 5 `state` lines; `unlockAudio()` already treats `interrupted`). Can't be heard in CI. | 13.6: the silent-switch rule (AC) matters more, since audio starts without a tap |
| F4 | Storage kept across a relaunch | **pass** (Simulator) | Phase A writes `spike13.stamp` = `2026-11-28T15:27:51.433Z` to both localStorage and Preferences; after `simctl terminate` + launch, phase B reads `lsPrevStamp` and `prefPrevStamp` = that stamp, and the same guest token `edcb0b17…` (`lsGuestTokenBefore`). `@capacitor/preferences` 8.0.1 builds through SPM (`cap sync`: "Found 1 Capacitor plugin"). | 13.3 as planned (iOS may still clear WKWebView storage under pressure) |
| F5 | Account session | **fix (13.3)**, confirmed | Server log: every app request has `cookie=no`, including after the server set `__Host-tdg`. `F5_cookie_only` (no token in the body) returns a **new** `deviceToken` (`d21d4…` ≠ `9f3b8…`, run 3): the cookie was never stored or sent. CORS itself works: `POST /account/session` from `capacitor://localhost` → 200 (`type "cors"`, preflight `OPTIONS` answered), so today the app is identified only by the body token. With `PUBLIC_ORIGIN` set → **403** `{"message":"forbidden"}`, server `account_origin_refused origin capacitor://localhost`. Account deletion (10.1, `accountDelete.ts`), settings save, login, recover and logout are named by the cookie only, so they **can't work from the app** today (Apple's in-app deletion rule depends on 13.3). Caveat: the test server is `http`, and a `Secure __Host-` cookie can't be set over `http` anyway, so cross-site cookie blocking in production (`https`) is still inferred, not seen. | 13.3 (token header, as planned) + 13.4 (account routes' origin list) |
| F6 | Online join with a bot | (a) **pass**; (b) **fix (13.4)**, confirmed | (a) `PUBLIC_ORIGIN` unset: Create game → room `TSUB`, the bot joins, both Ready, Start → `build`, then `wave 1` (bot state `{"phase":"wave","wave":1,"remaining":24}`), wave 2 later. The app sends `Origin: capacitor://localhost` on `/matchmake/create/run` and on the WebSocket upgrade (`SPIKE13S upgrade … origin=capacitor://localhost`). (b) `PUBLIC_ORIGIN=https://hordes.sevend.io`: matchmaking passes, the upgrade is refused: `ws_origin_refused origin capacitor://localhost`; the app shows "Can't reach the server" and "Couldn't load saved games" (`06-online-refused-public-origin.png`). Also found: `parseAllowedOrigins` (`net/origin.ts`) **throws** on `capacitor://localhost`, because it accepts http(s) origins only, so 13.4 can't just add it to `PUBLIC_ORIGIN`. | 13.4: accept the app origin (scheme rule in `origin.ts`) for the WebSocket and the account routes |
| F7 | Server URL and share links | **fix (13.4)**, confirmed | `serverUrlWithoutOverride "capacitor://localhost/api"`, `shareLink "capacitor://localhost/j/ABCD"`, `origin "capacitor://localhost"`, `pathname "/"` → `parseJoinPath` null (an app launch never has `/j/<code>`; universal links must hand the code in another way). | 13.4 as planned, plus "open `/j/<code>` from a universal link" (AC) |
| F8 | Browser-only APIs | **fix (13.6)** | `vibrate "undefined"`, `clipboard.writeText "ok"` (no gesture needed), `navigator.share "function"`, `screen.orientation.lock` absent (Info.plist landscape lock does the job), `requestFullscreen "function"`, `standalone false`, `display-mode: standalone false`, `beforeinstallprompt` never fired, no service worker. **The 10.5 iOS install hint shows in the app** on Results ("Play Hordes like an app: tap Share → Add to Home Screen", `03-results-install-hint.png`), because `installPlatform()` sees an iPhone UA that isn't standalone. | 13.6 (hide it with `isNativeApp()`, already in its AC; haptics replace `vibrate`) |
| F9 | Safe areas and landscape | **fix** (small) | `viewport-fit=cover` works: `env(safe-area-inset-*)` = left 62 / right 62 / bottom 20 / top 0 px. The game HUD respects them (`07-stress-150.png`: HP bar and money clear the island). **The lobby doesn't**: player 1's card sits under the Dynamic Island (`02-lobby-under-island.png`). **The start screen** (Practice solo / Progress / Settings row) is cut at the bottom at 874 × 402 (`01-start-screen.png`; review L3: that still is from phase D, against the `PUBLIC_ORIGIN` server, so it also shows the "Couldn't load saved games" banner, and the cut was only seen with that banner; it also shows a faint ghost "Hordes" title, probably the 10.4 loading screen fading out, to check in 13.2). The Results panels clear the island (`08-back-from-app-switch.png`). The shop screenshot was **not taken**: both tries landed after the build phase had ended or on the black screen (`F9_shop open:false`). | 13.2 (or a small UI story before 13.8): lobby and start screen use the safe-area insets and fit 402 px tall. Likely the same in iPhone Safari today (the shared 10.5 layout check runs at other sizes) |
| F10 | App size, build time, app switch | **pass**, plus a **blocker until a real-device check** | `.app` 10 MB (web build 4.7 MB of it), universal x86_64 + arm64, ad-hoc signed. Steps (run 5): `npm ci` 8 s, client build 2 s, `cap sync` 1 s, `xcodebuild` 69 s, Simulator boot 115–167 s, checks 15.6 min, whole job 21 min. App switch (Settings in front for 15 s, then back): the only switch in a clean game (run 4 A, still `08-…`) came back with `visibilitychange` hidden → visible and play went on; `rebuilds` stayed 0 because the WebGL context was never lost, so **the 4.13 redraw was not exercised by the switch** (corrected after review M3: "back in 2.8 s, wave 2" was run 5 A, an already black game at fps 0, and "rebuilds 1 → 6" was run 5 D, which had no switch). **Texture failure:** in 5 of 7 game starts (run 3 A and C, run 4 C, run 5 A and D; clean: run 4 A, run 5 C), creating a code-drawn texture threw `InvalidStateError` in `getImageData` (stack: `getImageData ← CanvasTexture.initialize ← addCanvas ← our generator in chunk consumableIcons-* ← GameScene.create ← bootScene`), after only 2–7 registered textures (a clean start reaches 93). **The black screen comes from that uncaught throw** (review M2): `create` stops, texture generation stops and nothing spawns (alive 0 while the loop runs at 60 fps). WebGL context losses follow 0.5–1.3 s later and then every 16–52 s; nothing shows they cause the black screen. The os log shows one GPU-process restart per failing start (WebKit sends a terminate request, then `GPUProcessConnection::didClose`), not one per context loss (review L1; run 5's log filter and run 4's 200-line tail miss the moment of the error). **Cause unknown, two hypotheses** (review M1): (a) WebKit's canvas backing-store limit, for which `getImageData` gives this error; no log has a canvas-memory warning (0 hits), and the failure is random on the same build at a low texture count; (b) a GPU-process fault of the CI Simulator. (a) would also hit iPhone Safari; (b) would not. | new **13.10**: resilience first, then diagnosis, then the real iPhone check |

## Storage calls (F4)

29 lines in 17 files of `apps/client/src` (non-test, at `e172ed7`) name `localStorage` / `sessionStorage`. 13.3 migrates them:

| File | Lines | Note |
| --- | --- | --- |
| `install/installHint.ts` | 2 | install hint shown flag |
| `main.ts` | 1 | comment (seat via `seatStore`) |
| `net/account.ts` | 2 | |
| `net/accountStore.ts` | 1 | |
| `net/connection.ts` | 1 | SDK reconnection token (sessionStorage) |
| `net/deleteProgress.ts` | 2 | the 10.1 reset list |
| `net/deviceLook.ts` | 1 | |
| `net/guestToken.ts` | 2 | `topdown.guestToken` |
| `net/lobbyStore.ts` | 1 | |
| `net/practicePool.ts` | 2 | |
| `net/progressStore.ts` | 2 | `topdown.progress` |
| `net/rewardsStore.ts` | 2 | |
| `net/savedRuns.ts` | 1 | |
| `net/seatStore.ts` | 2 | sessionStorage (8.1 seat) |
| `settings/autoQuality.ts` | 3 | `topdown-shooter.autoQuality` |
| `settings/settings.ts` | 2 | |
| `ui/StartScreen.tsx` | 2 | **direct** `localStorage.getItem/setItem` of the name in UI: already against NR-1 |

Keys seen in the app after one run: `topdown.guestToken`, `topdown.progress`, `topdown-shooter.installHint`, `topdown-shooter.autoQuality` (plus the spike's own `spike13.stamp`).

## Production untouched (AC 3)

- `hordes.sevend.io` was pointed at `0.0.0.0` in the runner's `/etc/hosts` before anything ran.
- `grep -rn "hordes.sevend.io"` over the app's stdout, the app's SPIKE13 log, the os log and the server log (workflow step "Production untouched", run 5) finds one line: the local test server's own start line `"allowedOrigins":["https://hordes.sevend.io"]` for check F6 (b). That is the `PUBLIC_ORIGIN` string the server compares Origins with, not a request. The server log lists every request the app made (`SPIKE13S`), all to `127.0.0.1:2667`.
- No secret was added to the repo or to GitHub. The workflow has `permissions: contents: read` and uses no secrets. `deploy/` and the Caddyfile are untouched.

## How the spike ran (for 13.2)

- `apps/ios` workspace (`capacitor.config.json`, generated `ios/` project with SPM), Info.plist landscape-only on iPhone; `NSAllowsLocalNetworking` only for the http test server.
- **B3 correction:** `CODE_SIGNING_ALLOWED=NO` alone gives an app the Apple-silicon Simulator refuses to launch ("denied by service delegate (SBMainWorkspace)", run 2). An **ad-hoc signature** (`codesign --sign -`, no Apple account) fixes it. 13.2's CI job needs that step.
- Driving without taps (B4): the app polls a small control server on the runner for commands and posts its results back (plus `SPIKE13` stdout lines through `simctl launch --stdout`). The runner (`tools/spike13/runner.ts`) boots the local server and the bot and calls `simctl`. Synthetic mouse events on the canvas do reach the HUD (checked in Chromium); in the Simulator the page was too slow for the timed shop tap.
- The GitHub artifact store isn't reachable from the builder's container, so the workflow also prints results and shrunk screenshots into the job log.
- The `macos-26` runner is slow: `simctl io screenshot` took up to 2 min and froze the page meanwhile. 13.2 should keep the per-PR iOS job to build + launch + one smoke, not the full check list.

## Epic 13 changes

| Story | Size S/M/L (first sizing; none was set before) | Change (new AC, new story, gate) |
| --- | --- | --- |
| **13.10 (new, first)** Texture failure: resilience, diagnosis, real-device check | M | In this order (review M2): (1) a failed code-drawn texture never aborts a scene: catch it in the generator path, retry once, else use a plain placeholder and log it (`clientLog`, so 10.6 reports show it); test with a forced failure; (2) diagnosis: rerun the spike's start loop on the other Simulator runtimes the runner has (iOS 26.2 and 26.4), with the full os log around the error, and record the canvas pixel total (`textureRegistry`) at the failure; (3) a real iPhone, in Safari on the website and later in the app: 10 starts plus an app switch, counting texture errors and context losses. Only if (2) or (3) point at canvas memory: add a canvas-memory budget (free source canvases after upload, cap at a measured limit). Gate for 13.2 onward: no black screen in 10 starts. Step (1) also protects the browser game and may be worth doing before v1 (designer pick). Real-phone testing is parked (HANDOFF §5.2), so the designer decides when step (3) runs. |
| 13.2 App shell and two builds | M | + ad-hoc `codesign --sign -` step; + `macos-26` image; + per-PR job = build + launch + one smoke (the full spike took 21 min; boot alone 2–3 min); + lobby and start-screen safe-area / 402 px height fixes, unless they go in a separate UI story |
| 13.3 Identity and storage in the app | L | Confirmed: no cookie ever reaches the server from the app. + AC: settings save, login, recover, logout and **delete** work with the token header (Apple's deletion rule); + `ui/StartScreen.tsx`'s direct calls move into a store |
| 13.4 Server address, origins and links | M | + AC: `parseAllowedOrigins` accepts `capacitor://localhost` (it throws today), for the WebSocket **and** the account/report routes (both refused the app); + AC: a universal link hands `/j/<code>` to the app (`location.pathname` is always `/` in the app) |
| 13.5 Version window | M | No spike finding |
| 13.6 Native touches | S | Install hint confirmed visible in the app (AC already there); `vibrate` absent; clipboard and share sheet work as-is; audio needs no unlock in the app, so the silent-switch AC matters |
| 13.7 Signing and TestFlight | M | The spike's workflow and SPM project are a working base; signing replaces the ad-hoc step |
| 13.8 From the browser to the app | S | No spike finding |
| 13.9 App Store release | M | Blocked by 13.10's result and 13.3's in-app deletion |

*Corrected 2026-11-28 by the main session after the light review (M1–M3, L1–L3, story file › Senior Developer Review (AI)).*
