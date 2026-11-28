---
baseline_commit: 1664483
---

# Story 13.1: Native spike (iOS Simulator, branch only)

Status: done

(Written 2026-11-28 with `gds-create-story` from the real code at `1664483`, after `sprint-change-proposal-2026-11-28-native-ios.md` (approved by the designer 2026-11-28). **A spike:** its code lives on branch `spike-13-1` and is **never merged**. Only the report and its screenshots land on master (docs-only push, AGENTS.md §2). Time box: **one builder day**. If a check can't be done in the box, record it as "not run" with the reason; don't stretch the box. **No Apple account is needed:** the app is built unsigned for the iOS Simulator.)

## Story

As the designer,
I want the current game wrapped as an iOS app and run in the iOS Simulator on a cloud Mac, with a list of what breaks,
so that I know the real cost of the app before Epic 13 starts, and nothing built before v1 makes it harder.

## Decision log

| # | Decision | Status |
| --- | --- | --- |
| 13.1-B1 | **Wrapper: Capacitor** (ADR-07), current stable major, **exact pins** (`npm i -E`, `.npmrc save-exact`): `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`, plus `@capacitor/preferences` for F4. Check the version with `npm view @capacitor/ios version` on the day and write it in the report. Use Capacitor's default iOS dependency manager (Swift Package Manager in current majors); fall back to CocoaPods only if SPM fails, and record why. | fixed |
| 13.1-B2 | **Where the Capacitor project lives:** `apps/ios/` (a new npm workspace, `"private": true`), `webDir` pointing at `../client/dist`. Nothing under `apps/client`, `apps/server` or `packages/shared` changes except throwaway spike hooks (B4), each marked `// SPIKE-13-1`. | fixed |
| 13.1-B3 | **CI:** a new `.github/workflows/ios-spike.yml`, triggered **only** by `push` to `spike-13-1` (plus `workflow_dispatch`, which works only once the file is on master, and it never will be). `runs-on: macos-15` or the newest macOS image GitHub offers (record it). Node from `.nvmrc` (26). The repo is public, so macOS minutes are free. `timeout-minutes: 45`. | fixed |
| 13.1-B4 | **Driving the app without taps:** `xcrun simctl` can't tap. The spike adds a build-time switch `VITE_SPIKE=<script>` read in `main.ts` (`// SPIKE-13-1`) that runs a scripted path (e.g. `stress`: open Practice solo with `?stress=150`; `online`: Create game with the server URL from `VITE_SERVER_URL`). Results go to `console.log` lines prefixed `SPIKE13 ` (captured with `xcrun simctl spawn booted log stream --predicate 'eventMessage CONTAINS "SPIKE13"'`) and screenshots (`xcrun simctl io booted screenshot`). Another way (Safari Web Inspector protocol, Appium) is fine if it is faster; say which. | fixed |
| 13.1-B5 | **Game server: a local test server on the runner, never production** (`hordes.sevend.io` must not be touched). Start it the way `tools/checks/browserSmoke.ts:123-126` does: `node --import tsx src/index.ts` in `apps/server` with `PORT`, `HOST=127.0.0.1`, `PGLITE_DIR` (temp), `NODE_ENV=development`. The Simulator reaches the Mac's `127.0.0.1`. The second player is a bot (`tools/bots/botClient.ts`, as the smoke uses it). | fixed |
| 13.1-B6 | **Simulator device:** an iPhone in **landscape** (`xcrun simctl` plus a rotate step, or the app locked to landscape in `Info.plist`, which the real app will do anyway). Record the device and the iOS version. The Simulator is **not** a phone: frame rate and memory numbers are indicative only, and the report says so next to every number. | fixed |

## Acceptance Criteria

1. **The app builds and launches (B1–B3, B6).** On a push to `spike-13-1`, the workflow builds the client (`npm run build`, with the spike env), copies it into `apps/ios` (`npx cap sync ios`), builds it for the Simulator unsigned (`xcodebuild … -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO`), boots a Simulator, installs and launches the app, and uploads a landscape screenshot of the start screen as a workflow artifact. A red step fails the job.
2. **Every check is recorded.** Each check F1–F10 below gets **pass**, **fix** (what to change and which story owns it: 13.2–13.9, or a new one) or **blocker** (what would stop the app shipping), with evidence: a log line, a screenshot or a measured number. Anything not run says "not run" and why.
3. **Production untouched (B5).** No request goes to `hordes.sevend.io` (`grep` the workflow log for the host; the report quotes the result). No secret is added to the repo or to GitHub.
4. **Report on master.** `docs/native/spike-13-1.md` (the template is below) and `docs/native/spike-13-1/*.png` land on master as a **docs-only** push. The report links the green workflow run and the head commit of `spike-13-1`. The branch is pushed and left in place, and **no PR is opened** for its code.
5. **The plan is corrected.** The report ends with a revised size for each of 13.2–13.9 (S / M / L) and lists every change Epic 13 needs: a new story, an AC change, or a check of the gate. The main session applies these to `epics.md` as a docs-only edit after the review.

### Checks (F1–F10)

Expected outcomes are from reading the code at `1664483` (proposal §1, E1–E7). The spike's job is to confirm or correct them.

| # | Check | How | Expected |
| --- | --- | --- | --- |
| F1 | Boot and WebGL | Launch; screenshot the start screen; log `renderer.type` and `gl.getParameter(gl.VERSION)` | Pass (WebKit already passes `docs/qa/browsers.md`). Watch the 10.4 loading screen (`boot/bootLoader.js`) and font loading (`@fontsource/oswald`) from `capacitor://` |
| F2 | Practice solo + `?stress=150` | `VITE_SPIKE=stress`; log 30 s of FPS and tick ms from the debug overlay's numbers (`?debug=1`) | Runs; numbers indicative only (B6) |
| F3 | Audio | Log `AudioContext.state` before and after the first scripted input; does the ambience start (`audio/ambience.ts` waits for unlocked audio)? | WKWebView may need a user gesture: record what unlocks it. Can't be heard in CI |
| F4 | Storage kept across a relaunch | Write a guest token (`net/guestToken.ts`) and a setting; `xcrun simctl terminate` + `launch`; read them back. Also write and read once through `@capacitor/preferences` | `localStorage` survives a relaunch in the Simulator; iOS may still clear it under storage pressure (13.3 moves it to Preferences either way) |
| F5 | Account session | Call the session endpoint the way `net/account.ts:72` does; log the status and whether the `__Host-tdg` cookie came back | **Fix (13.3):** `credentials: "same-origin"` plus a `SameSite=Lax` `__Host-` cookie from `capacitor://localhost` to another origin should fail. Record exactly what fails (CORS, cookie not stored, cookie not sent) |
| F6 | Online join with a bot | `VITE_SPIKE=online`, `VITE_SERVER_URL=http://127.0.0.1:<port>/api`; Create game; the bot joins; Ready; wave 1 starts; log `phase`/`wave` | **Run it twice:** (a) `PUBLIC_ORIGIN` unset (dev: every origin allowed) → expected pass; (b) `PUBLIC_ORIGIN=https://hordes.sevend.io` → expected refusal at the WebSocket upgrade (`apps/server/src/app.ts:32-81`, `net/origin.ts`) = **fix (13.4)**. Log the `Origin` header the app sends |
| F7 | Server URL and share links | Log `serverUrl()` (`net/serverUrl.ts:8`) without the override, and `shareLink("ABCD")` (`ui/share.ts:5`) | **Fix (13.4):** both are built from `location.origin` (`capacitor://localhost`). Also log what `parseJoinPath(location.pathname)` sees (`main.ts:306`) |
| F8 | Browser-only APIs | Log `typeof navigator.vibrate`, `navigator.clipboard` (and one `writeText` result), whether `beforeinstallprompt` fires and whether the 10.5 iOS install hint shows (`install/installHint.ts`), `navigator.share`, `screen.orientation.lock`, fullscreen | Install hint: should be hidden in the app (13.6). Vibrate: absent on iOS (13.6 haptics) |
| F9 | Safe areas and landscape | Landscape screenshots of the start screen, the HUD in a run and the shop on a notched iPhone; compare with the 10.5 safe-area layout (`tools/checks/safeAreaDomLayout.test.ts`) | Pass, or a list of what is clipped. Note `viewport-fit=cover` and `env(safe-area-inset-*)` inside WKWebView |
| F10 | App size, build time, app switch | The `.app` size (`du -sh`), the workflow's step times; background and foreground via `xcrun simctl launch` of another app, then back: does the game resume (`loop.sleep()/wake()` path, Story 4.13 texture redraw)? | Record the numbers. Textures must survive (Story 4.13's `addGeneratedTexture` path) |

## Tasks / Subtasks

- [x] T1 Branch and workspace (B2): `git switch -c spike-13-1` from master; `apps/ios/package.json`; `capacitor.config.ts` (`appId: "io.sevend.hordes.spike"`, `appName: "Hordes"`, `webDir: "../client/dist"`); `npx cap add ios`; landscape only in `Info.plist`. Commit the generated `apps/ios/ios/` project (it is small; CI needs it).
- [x] T2 Workflow (B3, AC 1): `.github/workflows/ios-spike.yml`: checkout, setup-node from `.nvmrc`, `npm ci`, build, `cap sync`, `xcodebuild`, Simulator boot / install / launch / screenshot, artifacts (screenshots, log stream, `.app` size). Get it green with F1 alone before adding the scripted checks.
- [x] T3 Spike hooks (B4): `VITE_SPIKE` script runner in `main.ts`, every line marked `// SPIKE-13-1`, `SPIKE13 ` log lines. Keep it out of the release cheat scan's way: the spike build is not a release (`release:check` is not part of this workflow).
- [x] T4 Test server and bot (B5): start the server and the bot in the workflow (reuse `browserSmoke.ts`'s boot code if it is quicker to import than to copy); F6 runs (a) and (b).
- [x] T5 Checks F1–F10 (AC 2): one workflow run can do all of them; a second run for F6 (b) is fine.
- [x] T6 Report (AC 4, 5): write `docs/native/spike-13-1.md` from the template, copy the screenshots, and push docs-only to master. Push the branch. Then `send_message` to `@parent` with the report link, the workflow run link and the branch head.

## Dev Notes

### What this is not
- Not a story that merges: **no `gate:fast` and no PR are needed for the branch.** Don't fix the problems the checks find. Record them; Epic 13 fixes them.
- Not signing, TestFlight or App Store work (13.7, 13.9). No Apple ID, certificates or secrets.
- No change to `hordes.sevend.io`, `deploy/` or the Caddyfile.

### Facts from the code (read before T3)
- `apps/client` is Vite 8 + Phaser 4.2.1 + Preact 11.2 (`apps/client/package.json`). `vite.config.ts` has the 10.4 loading-screen plugin (`bootLoaderPlugin`, inline script with first-load sizes) and the `vendor-phaser` chunk; `base` comes from `BASE_PATH`, so keep it `/` (or `./` if `capacitor://` paths fail: record which).
- The server URL: `net/serverUrl.ts` uses `VITE_SERVER_URL` when set, else `${location.origin}/api`.
- Identity: guest token in a 1-year `__Host-tdg` cookie (HttpOnly, Secure, `SameSite=Lax`) plus a `localStorage` copy (architecture › Accounts, Epic 7 D9). Account calls use `credentials: "same-origin"` (`net/account.ts`, `settingsSync.ts`, `savedRuns.ts`).
- The WebSocket origin check: `apps/server/src/app.ts` with `allowedOrigins` from `PUBLIC_ORIGIN`; empty = every origin allowed plus an `origin_check_disabled` warning.
- Join: `net/connection.ts:41` sends `netProtocolVersion: NET_PROTOCOL_VERSION` (6); the server refuses any other value (`RunRoom.ts:336`, `update_required`).
- 29 direct `localStorage` / `sessionStorage` calls in 17 client files (list them in the report under F4; 13.3 migrates them).
- Account deletion exists (Story 10.1, `apps/server/src/auth/accountDelete.ts`): Apple's in-app deletion rule is met. Note in the report whether it works from the app (it uses the same cookie, so expect it to fail like F5).
- A release client can't start a game alone (`LobbyScreen`, decision 10.5-B8). That's why F6 needs the bot.
- AGENTS.md §6 gotchas apply: never `npm run dev` (fixed ports); stop processes by PID.

### Report template (`docs/native/spike-13-1.md`)

```
# Native spike 13.1: results (YYYY-MM-DD)
Run: <workflow run link> · branch spike-13-1 @ <sha> · macOS image <x> · Xcode <x> · Simulator <device>, iOS <x> · Capacitor <x>
Simulator numbers are indicative only (not a phone).

## Summary (for the designer, 5 lines max)
## Checks
| # | Check | Result (pass / fix / blocker / not run) | Evidence | Fix and owner story |
## Storage calls (F4)
## Production untouched (AC 3)
## Epic 13 changes
| Story | Size S/M/L | Change (new AC, new story, gate) |
```

### References
- [Source: _bmad-output/planning-artifacts/sprint-change-proposal-2026-11-28-native-ios.md#1-issue-summary] E1–E7
- [Source: _bmad-output/planning-artifacts/epics.md#epic-13-native-ios-app-post-v1] Story 13.1 ACs, 13.2–13.9
- [Source: _bmad-output/planning-artifacts/game-architecture.md] ADR-07; Accounts row; Networking
- [Source: AGENTS.md] §2 docs-only pushes, §4 cloud sessions and `@parent`, §6 ports, §7 NR-1…NR-3
- [Source: docs/qa/browsers.md] WebKit 26.6 smoke pass
- [Source: tools/checks/browserSmoke.ts:1-130] test server + bot boot

### Review
Light review (one checker, AGENTS.md §3): every result in the report matches the workflow logs or screenshots (E8-A3: a citation per claim), AC 3's grep is real, and nothing landed on master except `docs/native/spike-13-1*`.

## Dev Agent Record

### Agent Model Used

Claude (cloud builder session, `gds-dev-story`), 2026-11-28.

### Debug Log References

- Workflow runs on `spike-13-1` (`.github/workflows/ios-spike.yml`, `macos-26`): #1 invalid YAML (a colon in a step name); #2 built, but the app was refused at launch ("denied by service delegate (SBMainWorkspace)": an unsigned arm64 app on the Apple-silicon Simulator); #3 first full run after the ad-hoc `codesign --sign -` (concluded success, run 46155564278; corrected after review L4); #4 green, run 46157257802 @ `0ba477a`; **#5 green, run 46159214584 @ `363bcd3` (the report's run)**.
- The artifact store (`*.blob.core.windows.net`) is refused by the builder container's proxy, so the workflow also prints its results and shrunk screenshots into the job log; they were extracted with `gh run view --log`.
- Local dry runs of the spike script + runner against a local server in headless Chromium (no Simulator) before each push: create → bot joins → build → shop tap → wave 1 all worked.

### Completion Notes List

- T1: `apps/ios` workspace (Capacitor 8.6.3, `@capacitor/preferences` 8.0.1, exact pins), `capacitor.config.json` (JSON instead of `.ts`: no TS loader needed in CI), `npx cap add ios` → SPM project (no CocoaPods), Info.plist landscape-only on iPhone plus `NSAllowsLocalNetworking` for the http test server. All on `spike-13-1`.
- T2: the workflow builds, `cap sync`s, `xcodebuild`s for the Simulator with `CODE_SIGNING_ALLOWED=NO`, then **ad-hoc signs** (B3 correction: unsigned does not launch), boots an iPhone 17 Pro (iOS 26.5), installs, runs the checks, greps for the production host, uploads + dumps results. `hordes.sevend.io` is blackholed in `/etc/hosts`.
- T3: `apps/client/src/spike13.ts` + one line in `main.ts` (both `// SPIKE-13-1`, built in only with `VITE_SPIKE`). Instead of a fixed `VITE_SPIKE=<script>`, the app polls a control server on the runner for commands (`probe`, `create`, `lobby_ready`, `start`, `build_ready`, `shop`, `state`, `goto`, `stress`), and reports through `SPIKE13` stdout lines and a POST back. B4 allows another way if it's faster; this one needs one build for every check.
- T4: `tools/spike13/runner.ts` boots `apps/server` as `browserSmoke.ts` does (local, temp PGlite, `SPIKE13=1` turns on a request/Origin log in `net/httpGuard.ts`, marked `// SPIKE-13-1`), runs the bot (`BotClient`) when the app reports its room code, and restarts the server with `PUBLIC_ORIGIN=https://hordes.sevend.io` for F6 (b).
- T5: all F1–F10 recorded in one run (phases A online, B relaunch + PUBLIC_ORIGIN, D solo Practice, C stress). The shop still (F9) was not captured (the page was too slow for the timed tap, then the texture failure); recorded as not taken.
- T6: report `docs/native/spike-13-1.md` + 8 stills `docs/native/spike-13-1/*.png` (rotated to landscape, 1400 px wide), docs-only push to master. Branch `spike-13-1` pushed and left; no PR.
- Main finding: an intermittent `InvalidStateError` from `getImageData` while creating a code-drawn texture (5 of 7 game starts), then WebGL context losses and a black screen. Proposed new story 13.10 (real-iPhone check + canvas-memory budget) before 13.2. Confirmed fixes for 13.3 (cookie never reaches the server; delete/login/settings are cookie-only), 13.4 (WebSocket and account routes refuse `capacitor://localhost`; `parseAllowedOrigins` throws on it; share link `capacitor://localhost/j/…`), 13.6 (install hint visible in the app), and small layout fixes (lobby under the Dynamic Island, start screen cut at 402 px).
- No tests and no `gate:fast`: a spike whose code is never merged (story: "What this is not").

### File List

On branch `spike-13-1` (never merged):
- `.github/workflows/ios-spike.yml` (new)
- `apps/ios/package.json`, `apps/ios/capacitor.config.json`, `apps/ios/ios/**` (new, generated by `cap add ios`; Info.plist edited)
- `apps/client/src/spike13.ts` (new), `apps/client/src/main.ts` (one `// SPIKE-13-1` line)
- `apps/server/src/net/httpGuard.ts` (`// SPIKE-13-1` request log behind `SPIKE13`)
- `tools/spike13/runner.ts` (new)
- `package-lock.json` (the `apps/ios` workspace)

On master (docs-only):
- `docs/native/spike-13-1.md` (new)
- `docs/native/spike-13-1/*.png` (new, 8 files)
- `_bmad-output/implementation-artifacts/13-1-native-ios-spike.md` (this record, Status: review)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (13-1 → review)

### Change Log

- 2026-11-28: spike built and run (5 workflow runs, #5 green); report and stills on master; Status → review.

## Senior Developer Review (AI)

Light review, one checker (AGENTS.md §3), 2026-11-28, fresh cloud session, read-only. Sources: job logs of runs #3 `46155564278`, #4 `46157257802`, #5 `46159214584` (`gh run view --log`; the files and PNGs dumped by "Dump results into the log" were decoded from the log), branch `spike-13-1` @ `363bcd3`, master @ `d130bb1`. Times below are the app's `at` or runner seconds from the logs.

**Outcome: CHANGES REQUESTED** (report text only; no new run needed). The blocker itself stands: the texture error and black screen are real and the 5-of-7 count is right. But the report states a cause the evidence doesn't show, and it attributes the black screen and the app-switch pass to the wrong evidence. Both change what 13.10 should do first.

### Confirmed (E8-A3, one citation per claim)

- **5 of 7 starts threw `InvalidStateError`:** run 3 A (`[app 210.3s A] pageerror`) and C (`[app 398.6s C]`); run 4 C (`770.2s C`); run 5 A (`264.6s A`) and D (`551.0s D`). Clean: run 4 A (`state … textures 93`, `rebuilds 0`, `fps 39–55`) and run 5 C (`textures 93`, 150 alive). The stack is the same each time: `getImageData ← initialize ← addCanvas ← ue/E/em/tm (consumableIcons-BBFLgkPf.js) ← create (main-3L0dJPEK.js:7) ← bootScene`.
- **F1:** run 5 `A:F1`: `rendererType 2`, `glVersion "WebGL 1.0"`, `glRenderer "Apple GPU"`, `webgl2 true`, `maxTexture 8192`, `dpr 3`, `inner [874,402]`, `bootLoaderLeft false`, `viewport-fit=cover`. `boot_A_s 28.861`, B/C/D 6.8–8.8 s (`summary.json timings`). UA `iPhone OS 18_7`.
- **F2:** run 5 C, 150 alive / 150 in view, fps 50–59.5 after warm-up (samples i4–i13), tick 0.56–0.9 ms; `07-stress-150.png` overlay "FPS 58 (min 28)".
- **F3:** `A:F3_before phaserCtx "running"`; `A:F3_after freshContextAtCreate "suspended"`, `freshContextAfterResume "running"`; `A:state … phaserCtx "interrupted"` (361.3 s), then `"running"` (375.2 s).
- **F4:** `A:F4 stamp 2026-11-28T15:27:51.433Z`; `B:F4 lsPrevStamp` and `prefPrevStamp` equal that stamp, guest token `edcb0b17…` in both; `cap sync`: "Found 1 Capacitor plugin … @capacitor/preferences@8.0.1".
- **F5:** server log `cookie=no` on all 40 logged requests; run 3 `F5_same-origin deviceToken 9f3b8…`, `F5_cookie_only deviceToken d21d4…` (run 5 the same: `edcb0…` vs `5796b…`); `A:F5_same-origin status 200 type "cors"`; `B:F5_* status 403 {"message":"forbidden"}`; `account_origin_refused origin capacitor://localhost` (10 lines). The `http` caveat is stated in the report.
- **F6:** `F6a_code TSUB`, `F6a_wave1 true`, `F6a_state {"phase":"wave","wave":1,"remaining":24}`, `F6a_after_switch wave 2`; `SPIKE13S upgrade GET /…/TSUB … origin=capacitor://localhost cookie=no`; (b) `ws_origin_refused origin capacitor://localhost`, `B:F6_created error "Can't reach the server"`. `parseAllowedOrigins` throwing comes from the code, not the log: `apps/server/src/net/origin.ts:15,30`.
- **F7:** `A:F7 serverUrlWithoutOverride "capacitor://localhost/api"`, `shareLink "capacitor://localhost/j/ABCD"`, `pathname "/"`, `parseJoinPath null`.
- **F8:** `A:F8 vibrate "undefined"`, `clipboardWrite "ok"`, `share "function"`, `orientationLock "absent"`, `requestFullscreen "function"`, `standalone false`, `beforeInstallPromptFired false`, `serviceWorker "undefined"`; install hint visible in `03-results-install-hint.png`.
- **F9:** `safeArea {top 0, right 62, bottom 20, left 62}` (`A:F9_shop`); `02-lobby-under-island.png` shows the island over player 1's card; `08-back-from-app-switch.png` panels clear it; the HUD clears it in `07`; `F9_shop open:false` both times (A 309.5 s, D 678.5 s).
- **F10 numbers:** `.app` 10M and web 4.7M (`du` lines after `codesign`, `Format=… universal (x86_64 arm64)`, `Signature=adhoc`); `xcodebuild_s=69`; `npm ci` 15:19:42→15:19:50; build 15:19:50.8→15:19:52.6; checks step 15:24:18→15:39:52 (15.6 min); job 21m23s; `F10_back_to_visible_s 2.771`.
- **AC 3:** `/etc/hosts` blackhole is the first real step in every commit of the workflow (`4bde289`, `f0709ac`, `0ca1bc3`, `0ba477a`, `363bcd3`: `echo "0.0.0.0 hordes.sevend.io" | sudo tee -a /etc/hosts`; run 5 log line 197). The grep step output (`production-grep.txt`) has exactly the one `server_started … "allowedOrigins":["https://hordes.sevend.io"]` line, which is config, not a request. The client build sets `VITE_SERVER_URL=http://127.0.0.1:2667` (workflow lines 32–35). No `secrets.` in the workflow; `permissions: contents: read`; the only `***` in the log is the default `GITHUB_TOKEN` of checkout and setup-node. No hard-coded secret on the branch (grep over `.github`, `apps/ios`, `tools/spike13`, `spike13.ts`).
- **Master scope:** `git show --stat d130bb1` touches only `docs/native/spike-13-1.md`, the 8 PNGs, this story file and `sprint-status.yaml`. **No PR:** `GET /repos/…/pulls?head=Seven74AI:spike-13-1&state=all` returns 0.

### Findings

**M1 (medium): the cause "WebKit's canvas memory limit" is a guess written as fact, and the evidence points partly against it.** Report F10: "In WebKit, `getImageData` gives this error when a canvas's backing store can't be allocated (canvas memory limit)." Nothing in the logs shows it. There is no WebKit "Total canvas memory use exceeds the maximum limit" message in any of the three logs (grep: 0 hits), and no canvas size or memory number was logged. Against a cumulative limit: the error comes after only 2 (run 4 C: `F10_contextlost … textures 2`) or 7 (run 5 A/D: `textures 7`) registered textures, while clean starts of the same build hold 93 (`run 4 A state textures 93`, `run 5 C textures 93`). The same build and scene fails or succeeds at random (run 5 C clean right after D failed). Another explanation fits as well: the GPU process on the CI virtual Mac. Run 4's os log shows WebKit's UI process sending a terminate request to the GPU process (`15:16:14.063 Sending terminate request … 17600`, then `GPUProcessConnection::didClose`). With GPU-backed 2D canvases that can also leave a canvas with no backing store, and the Simulator froze the page 10–60 s per screenshot. **Fix:** in F10 and Summary line 2, say "cause unknown", list both hypotheses with this evidence, and keep the "may already fail on some iPhones" line as a risk to check, not a finding.

**M2 (medium): the black screen comes from the throw aborting the game scene's `create`; the context losses aren't shown to cause it.** The stack runs through `create@main-3L0dJPEK.js:7:18865 ← create/bootScene@vendor-phaser`, so the uncaught error ends `GameScene.create` partway: texture generation stops (7 vs 93 textures), and nothing spawns (run 5 D solo `alive 0`, `fps 0` while `loopFps 60`). The first context loss follows the error 0.5–1.3 s later (`264.6→265.9 s`, `551.0→551.5 s`, run 4 `770.2→770.2 s`). The report's chain "From then on, WebGL lost its context …, no frame was drawn and the screen stayed black" mixes the two. **Fix (report and 13.10 row):** 13.10 should start with what the evidence supports: (1) a texture that fails to generate must not abort the scene (catch, retry once, fall back to a placeholder, log it in the 10.6 report probes); (2) diagnostics at the failure (canvas size, the WebKit console warning, the os log around the error, the same check on the runner's other Simulator runtimes, iOS 26.2 and 26.4, listed in `versions.txt`); (3) the real iPhone check (app + Safari). The canvas-memory budget becomes conditional on (2)/(3) showing a memory cause.

**M3 (medium): the F10 app-switch "pass" and Summary line 5 ("the app switch comes back (the 4.13 texture redraw runs)") rest on mixed evidence.** "Back in 2.8 s; the run went on (wave 2)" is run 5 phase A, a game that was already black (`A:state perf fps 0 … alive 0` at 361.3 s and 375.2 s, after the 264.6 s error). "Rebuilds 1 → 6, `context lost 6 · restored 6`" is run 5 phase **D** (solo Practice, no app switch; `D:F10_contextrestored rebuilds 6`), redrawing only the 7 textures that existed. The only clean app switch (run 4 A, still `08`) kept `rebuilds 0` before and after (`F10_visibility … rebuilds 0` at 588.1/588.2 s; `state … rebuilds 0, textures 93` at 623.8 s). The context wasn't lost, so the 4.13 redraw path wasn't exercised by an app switch. **Fix:** F10 should say the game resumed after a switch with no context loss (run 4 A). The 4.13 redraw was seen only after the failure-related losses (and then kept nothing on screen). Summary line 5 should say the same.

**L1 (low): "WebKit's GPU process restarted (os log)" reads as one restart per context loss.** The os logs show one restart per broken start: run 4, `15:16:14` (UI-initiated terminate + `didClose` + relaunch), about 100 s after the error at 15:14:35, while the C phase had 7 losses; run 5 D, one relaunch (`15:34:01.092 GPU process … took 1.16 s to launch`) against 6 losses. Run 5's os log predicate catches only `SPIKE13`/`jetsam`/`GPU process` lines, and run 4's log is a 200-line tail that doesn't cover the error. **Fix:** say "one GPU-process restart seen per failing start; the os log doesn't cover the error itself."

**L2 (low): numbers slightly off.** Context-loss gaps were 16–52 s (run 4 C about 16–17 s; run 5 D 49/17/17/52/40 s), not "15–45 s". F2 min fps after warm-up 12–29 (`i11 minFps 14.9`, `i14 12.2`), not "15–28"; update 0.8–1.8 ms. Simulator boot `sim_boot_s` 115/119/167, not "115–175". **Fix:** correct the ranges.

**L3 (low): the F9 start-screen still needs a caveat, and it shows a ghost title.** `01-start-screen.png` on master is phase D's (the run-5 summary lists `01-start-screen.png` twice, so phase A's still was overwritten). Phase D ran against the `PUBLIC_ORIGIN` server (`[D] account_origin_refused`), so the still has the "Couldn't load saved games" banner, which adds a row. The bottom-row cut at 402 px is shown only with that banner. The still also shows a faint second "Hordes" title behind "Or join with a code", which the report doesn't mention. **Fix:** say the cut is shown with the error banner (check without it in 13.2), and note the ghost title for 13.2 to compare with the browser.

**L4 (low): Debug log typo.** It calls run #3 "failed only on the runner's own checks", but run `46155564278` concluded **success** (`gh run list`).

### Epic 13 changes table (check 4)

The table mostly follows from the findings. 13.3, 13.4 (origin scheme rule, universal-link `/j/<code>`), 13.6 (install hint, no `vibrate`, silent switch) and the 13.2 rows (ad-hoc `codesign`, `macos-26`, small per-PR job, safe-area fixes) are each backed by the citations above. 13.10 is justified as a real-device check with "no texture error or black screen in 10 starts" as a gate. Its "canvas-memory budget" content is not yet backed (M1), and it lacks the cheap fix the stack trace does support (M2). Revise the 13.10 row as in M2.

### Not verified

The workflow artifacts (blocked by the proxy; the log dumps were used instead), anything on a real device, and audio by ear.

### Main-session check of the review fixes (2026-11-28)

Every finding is about the report's text; no new run was needed (reviewer). The main session applied the fixes to `docs/native/spike-13-1.md` and checked them against the review's citations. No re-review, because these are text-only fixes (AGENTS.md §3 re-review cap rules):
- **M1** Summary 2 and F10: "cause unknown", with both hypotheses (the canvas memory limit, or the CI Simulator's GPU process) and the evidence: 0 canvas-memory warnings in the logs, and 2–7 textures at the failure against 93 in a clean start.
- **M2** F10: the black screen is put down to the uncaught throw in `GameScene.create`; the context losses come after it. 13.10 is reordered: resilience first (catch, retry, placeholder), then diagnosis (runtimes 26.2 and 26.4, the full os log, the canvas pixel total), then the real iPhone. The memory budget comes only if the evidence points at memory.
- **M3** Summary 5 and F10: the app-switch pass now cites only run 4 A (rebuilds stayed 0 and the context was never lost, so the switch didn't exercise the 4.13 redraw).
- **L1** F10: one GPU-process restart per failing start; the gap in log coverage is noted.
- **L2** Ranges: gaps 16–52 s, min fps 12–29, boot 115–167 s.
- **L3** F9: still 01 is from phase D (it shows the banner); the ghost title is noted.
- **L4** Debug log: run #3 concluded success.
