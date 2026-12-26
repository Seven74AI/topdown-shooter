---
baseline_commit: 7960af6b
---

# Story 16.6: TV display and sound

Status: done (part A PR #110, part B PR #111, 2026-12-26)

Read first: `epics.md` › Epic 16, stories `16-2` to `16-8` in this folder (`16-8` › Notes for Story 16.6 above all), `docs/art/tv-display/README.md` (the proposal page). The designer tests only at the end (16.9).

## Story

As a player, I want to read and hear the TV from the sofa, so that I rarely look down.

## Part A: sound, and what needs no pick (branch `story-16-6a`)

1. **One ear per view.** Every sound with a place on the map is as loud as in the view that hears it best, and plays **once**, however many views hear it. A sound no view hears is not played. With one view it sounds as in a phone game at the same place.
2. **Left and right on the TV** follow where the sound is seen on the screen: a shot in the view at the right comes from the right, also when that survivor walks at the left of the map. No jump that can be heard when views split, turn or join: a running sound (a flamethrower, the car alarm, a generator, a turret) glides.
3. Limits on voices ("the 3 nearest", "a teammate's 2 voices", "a walker you can't see is heard within n metres") count from the nearest view's ear, not from a point in the middle of all.
4. **Every player's own sounds** are on the TV: shots, reload, empty weapon, hurt, down, out, revive, purchase, placing, "can't place there". Four at once stay clear: nothing distorts, and no survivor sounds like "me" while the others are quiet.
5. The phones in a TV room stay silent, as today; vibration unchanged.
6. **Sound on the TV without a touch:** a browser may keep a page silent until somebody clicks or presses a key on it. The TV page says so in its lobby while that is so ("Click once for sound") and stops saying it at once after. It never blocks the game.
7. The controller says "You are now the host" and "<name> left" as the phone game does.
8. On the TV nothing waits for a press that can't come: no "RUN REWARDS / Saving…", no "Report a problem", no ☰ in a run, no dead vote buttons. The menu's note for a slow computer is shown another way.
9. The scale doesn't jump when the extraction film starts: the views join into the film smoothly, or cut on purpose, whichever looks right in motion.
10. A downed survivor's name doesn't cover the heart badge or the revive ring, on the TV and on a phone if it happens there too.
11. Normal phone games sound and look the same (AC 10's name excepted).

## Part B: the TV's display (branch `story-16-6b`)

Designer's picks, 2026-12-26, on `docs/art/tv-display/index.html` (code `AAAB` in its tools):

- **PL A**: player plates along the bottom.
- **TP A**: wave and news top middle.
- **BO A**: boss health at the top.
- **LN B**: dividing lines in the player colours.

1. The four picks, built as the page shows them in every state it has (calm, build, boss, news, downed, out, dropped, dark, 1 to 4 players and views). The page's drawing is the reference; the game's own data feeds it. Everything is told once for everyone, never once per view.
2. **Readable at 3 m** on a 50-inch 1080p screen, by the page's rule: smallest text 28 px on a 1080p screen, main numbers 40 px or more, scaled with the screen's height. Holds for all text on the TV, the lobby, vote, pause, Get ready and Results included.
3. The plates stay in the page's band along the edges (107 px at 1080p). A survivor, their ring, badge and name are never under a plate, at the map's edges too; where the split can't keep them clear, the plate gives way (fades or moves), not the survivor. This closes part A's two notes: the countdown on the heart badge with two views at 720p, and the wave plate over a downed survivor at the map's top.
4. LN B: a line's two sides show the colours of the views they belong to. It follows the lines as they turn, split and join, without flicker, and is told apart from the danger colours. A view with several players: as on the page.
5. The TV's lobby (the `.tv__split` button and the "Resuming" line included), vote, Results, pause and Get ready use the same plates, letters and colours. No other new look: anything the page doesn't show follows the existing menus at TV size, and is listed in the notes with a picture.
6. "Click once for sound" keeps its place at the bottom left without touching a player plate.
7. Nothing on a phone changes, neither the normal game nor the controller.
8. No measurable frame time (the page of 16.4's perf tools, before and after, with the machine's load) and no allocation per frame; text is redrawn only when it changes. Textures go through `addGeneratedTexture`.

### Tests for part B

- Layout: for 1 to 4 players at 1280x720, 1920x1080, 3840x2160, 1024x768 and 2560x1080: nothing overlaps, nothing leaves the screen, smallest text by AC 2, with 16-letter names, wave 99, 5-digit money and long news.
- A sweep of survivors walking along all edges with views splitting and joining: AC 3.
- Browser: pictures of every state of the page from the running game, next to the page's own picture of the same state, looked at one by one.
- Also from `deferred-work.md`: the film test whose "never back under it later" can't fail.

## Design notes for part A

- `audio/recordedSfx.ts` holds one `listener` with the volume, pan and "within n metres" rules; most callers go through it. Give that module up to four ears instead of changing the callers. The callers that keep a place themselves: ambience, `mateLoops`, `objectiveWork`, the car alarm, `animationSoundHooks`.
- Today the TV's ear is the middle of the rectangle round all views; a Bloater's swell is heard when the box round any view covers it (`offSplit.ts`).
- `ScreenLayout` / `SplitMap` (16.4) know each view's centre, its place on the screen and who is in it.
- Per frame: no allocation (AGENTS §5).
- No protocol bump expected.

## Tests for part A

- Unit: loudness and pan for 1 to 4 views against the one-ear rule; one voice per sound; the sweep of a survivor walking away until the views split, turn and join: no step in volume or pan above a set limit from one frame to the next for a running sound.
- A phone game's volumes and pans are the same numbers as before, for a recorded run.
- Browser: `/tv` with autoplay blocked and allowed; a run with 4 controllers with the number of voices and the output level recorded (no clipping); pictures of AC 7, 8 and 10.

## Tasks / Subtasks

- [x] A1 The ears (AC 1 to 3)
- [x] A2 Everyone's sounds, the level, the click for sound (AC 4 to 6)
- [x] A3 The leftovers (AC 7 to 10)
- [x] A4 Tests and browser runs
- [x] B Part B, after the picks

## Dev Agent Record

### Completion notes (part A, 2026-12-26)

**The ears (AC 1 to 3), `audio/ears.ts`**

- A view hears from each of its survivors, not from its middle. So the volume of a place doesn't change when views split, turn or join, and one survivor hears exactly what a phone game hears there. The nearest ear gives the volume and every "within n metres" limit; the sound plays once.
- Left and right come from the place on the screen. A place no view shows comes from the edge of the view that hears it best.
- Running sounds follow with a time constant of 0.25 s on the TV (0.05 s on a phone, as before). Swept in `ears.test.ts` over 8 splits and joins: at most 0.0045 a frame in volume and 0.041 in pan (0.64 without the glide). The test's limits are 0.006 and 0.05.
- Cues a phone plays at one volume (hits, turret, building sounds, traps) keep it on the TV while any survivor hears them, placed left and right, once.

**Everyone's own sounds (AC 4)**

- They all take the path teammates' sounds already had: 2 voices for each survivor, 8 in all. Nobody is "me". Added for the TV: ready click, chainsaw start, upgrade, sell, repair, placing.
- "Can't place there" plays on the TV: the hand's state carries a reserved id (`HAND_REFUSED_ID`) for the refusal. No protocol bump.
- **Not on the TV because the phone game has no such sound:** empty weapon, purchase, out, revive, a hurt voice. New sounds are the designer's pick; none was invented. Down is the existing "teammate down" sound. The pick-an-item click of the build bar stays silent on the TV.

**The level (AC 4), `npx tsx tools/tv/tvSound.ts <out> level`.** Chromium, default volumes, 60 zombies, software rendering; 1 is the loudest a speaker can play.

| | peak | voices at once | sounds started a second |
|---|---|---|---|
| crowd, nobody fires | 0.24 | 6 | 5 |
| 4 together, four different guns | 0.65 | 19 | 23 |
| 4 together, shotguns | 0.64 | 19 | 17 |
| 4 together, assault rifles | 0.59 | 20 | 26 |
| 4 views, four different guns | 0.64 | 14 | 20 |
| made up: 12 loud sounds and 8 shots on one instant | 2.15 before the limiter, 0.88 after | 28 | 25 |

A limiter (`limitMaster` in `audio/buses.ts`) sits on the TV page's output only. It did nothing (0 dB) in every row but the last. No sample above 1 left it.

**Click for sound (AC 6):** shown in the TV's lobby, and bottom left on its other screens (review M1), only while the browser holds sound back; any click, tap or key on the page starts the sound and the line was gone at the first look, 150 ms later. With autoplay allowed it never shows.

**The leftovers (AC 7 to 10)**

- Controller: "<name> left" then "You are now the host" (the phone game's words), in its message line. They wait while the vote panel is open.
- TV: no EXTRACT / STAY buttons (question, chips and ring stay), Results is the outcome, the team and the run seed (with its city code), no ☰ in a run. A keyboard's Esc still opens the menu. The slow-computer note is a message on the screen when it happens.
- Film: from one view the camera glides (at most 0.4 px a metre from one drawn frame to the next in the browser). From several views it cuts on purpose: black on the first frame, clear after 0.3 s.
- Downed name: above the badge, or under the ring where the map's top edge leaves no room; on the TV and on phones. Measured in the browser in 6 places: no overlap with badge or ring.

**A phone game (AC 11):** `phoneSoundRun.test.ts` plays a scripted 60 s run on a fake audio context. Master 6477176 and this branch give the same 18,830 numbers (volumes, pans, times); the test pins their digest, recorded on master.

- In it: shots, melee, throws, molotovs, swaps, reloads, bear traps, zombie hits, turret, building sounds (`FxView`), and the real `ZombieView`, `StalkerSounds`, `BodiesView`, `DustView`, Epic 14's events, the car alarm and the placed loops.
- Not in it, because `GameScene` can't run there; read in the diff only, each keeps the phone's old call when `tvSound()` is false: my own building placed (`placedFeel`), "can't place there", pings, the boss's rush, "teammate down", loot found and dropped.

**Not verified:** how it sounds. Only ears can judge the balance between guns and crowd, whether sounds a phone plays close-up feel right from one pair of speakers, whether the 0.25 s glide is pleasant, and whether 2 voices a survivor is enough. Not tried on a real TV. "Can't place there" on the TV is tested in units, not heard or seen in the browser.

**For part B**

- With two views on a small TV (720p) the countdown touches the lower edge of the heart badge. The wave plate also covers a downed survivor at the very top of the map, on the TV and on a phone, as before this story; on a phone the "Reviving" text can then touch the name. Plates decide what lives there.
- Results on the TV is as high as its content (`.rw--team`), ready for the plates.

### Completion notes (part B, 2026-12-26)

Built from `8159341`. Pictures from the running game: `docs/art/tv-display/built/` (`calm-news-down.jpg`, `boss.jpg`, and `not-on-the-page.jpg` for what the page doesn't show). All pictures: `npx tsx tools/tv/tvDisplay.ts <out> <1080|720|WxH> [players] [all|fight|news|end]`; it also says the smallest text of each state.

**How it is made**

- `scenes/tvHudLayout.ts` says where everything stands, `tvHudModel.ts` what it says, `TvHud.ts` draws it. On a TV it replaces all of the phone's HUD. `BossHud.drawTv` draws the boss's sign, banner and arrows once for everyone; `splitOverlay.ts` the lines. The DOM screens get their sizes from `.tv-page` in `overlay.css`.
- One unit is 1/1080 of the screen's height, or 1/1440 of its width on screens narrower than 4:3.

**AC by AC**

- AC 1: every state of the page seen in the game with 1, 3 and 4 players (2 players in the two whole runs and the news).
- AC 2: smallest text 28 units in every state at 1080p, 720p, 1024 x 768 and 2560 x 1080 (lobby, fight, vote, pause, Get ready, line cut, Results).
- AC 3: a plate over a survivor, ring, badge or name fades to 0.35 in 140 ms. Sweep of four survivors round the map's edges at five sizes, 2600 steps each, 1 to 4 views. Part A's notes: the countdown is 4 px clear of the heart badge with two views at 720p, and the wave plate fades over a downed survivor at the map's top.
- AC 4: `splitOverlay.test.ts`: each side shows the colours of all the players of the view it lies in, and only those; on once and off once as two part and meet again. Seen with slanted and straight lines. Not in a danger colour: the boss's red has its own glow and shape.
- AC 5, 6: lobby (with "Resuming" and the split button), vote, pause, Get ready, line cut, Results (extracted and lost). "Click once for sound" stands above the plates.
- AC 7: `tools/tv/phonePixels.ts`: 25 of 25 phone pictures identical to master `84ace293` (stages, blackout, a banner, the boss's arrival and bar, the vote, Results). The 15 of 15 reported at first were of a half-built game (review L2). Controller: its DOM checks pass; no controller file changed.
- AC 8: **not fully met by the letter in software drawing.** Table below.

**Frame time** (Chromium, software drawing, 1280 x 720, stage 1, 60 zombies). The HUD alone, measured by drawing it on every other frame of one page; two runs of each, load 1.6 to 2.3:

| | JavaScript, update | JavaScript, draw | with pixels filled: before | after | whole frame |
|---|---|---|---|---|---|
| 1 view | 0.10 to 0.12 ms, both | 0.1 to 0.2 ms, both | 0.3 ms | 2.7 to 2.8 ms | 27 to 34 ms |
| 2 views | 0.10 to 0.15 ms, both | 0 to 0.3 ms, both | 0.7 to 1.0 ms | 3.4 to 3.8 ms | 33 to 39 ms |
| 4 views | 0.12 to 0.16 ms, both | 0 to 0.4 ms, both | 1.3 to 2.1 ms | 4.2 to 4.3 ms | 37 to 39 ms |

The code costs the same. The four plates are more pixels to fill (about 110 small pictures), which the processor does here; a graphics card does it in far less, not measured. The whole-frame tool (`tvBrowser.ts <out> 1|5 diagonal cost`) reads 2 to 9 ms (4 to 15 %) more, with 13 % between two runs of the same old code. Allocation per frame: by reading only; no heap measurement.

After the review (change A), another probe, 1 view, 4 players, over an empty HUD, two runs each: 2.8 and 3.0 ms before, 2.2 and 2.4 ms after. About a fifth less, not the third expected.

**Where the game differs from the page**

- Too long a line of news shrinks to 28, then is cut with "…".
- Left of the wave: the event, else the twist. Right: the objective, else the twist when an event is on the left.
- Arrows stand beside a plate; the page hides them near one.
- The boss's arrival banner stands beside the wave plate on 4:3 screens (it would touch a long one in the middle).
- LN B with several players in a view: the colours take turns every 170 units, counted from the line's middle.
- After the vote, EXTRACT or STAY shows on the vote's sign in amber.

**Not on the page, decided here** (pictures in `not-on-the-page.jpg`)

- "X is down!" and "Wave N" have no banner on a TV: plate, name, arrow and wave plate say it. Stage, twist and "Wave cleared" banners use the event's sign, 3 s at least, events 5 s.
- "Phone lost 1:42" on the plate replaces the grey chip and "Bo is back". Also on a plate: "Held 3 s" (Grabber), "Joins soon" (late joiner).
- The new zombie's card and short messages at TV size in the sign's place. The word TARGET is not shown on a TV (the brackets are). Money a Looter carries is at least 0.7 m high.
- Endless: "ENDLESS 13 | 300 LEFT". The vote's stakes line is on the phones only.
- Plates keep their players' places when fewer play.

**Fixed on the way**

- `returnedIds` threw once on the TV when its line came back (the room had no player list yet). Older than this story; guarded, with a test.
- The film test's "never back under it later" (`deferred-work.md`): the line in `cameraDirector.ts` it was about did nothing (same zoom with and without it over 363,690 frames, 162 films), so it is gone. The test fails when the walk's lowest zoom is taken away. (Review L1: the lower clamp itself is gone too, see the review.)

**Not verified:** on a real TV from 3 m, on a real graphics card, 3840 x 2160 in the browser (layout test only).

## Senior Developer Review (AI)

**Review of ce450766 (2026-12-26, a fresh session): no high, 2 medium, 8 low.** Checked against the code by the builder; all real, with one remark on M2.

| | finding | outcome |
|---|---|---|
| M1 | A TV reloaded in a run is silent and nothing says why | Fixed: `ui/SoundNote.tsx`, the same line bottom left while the browser holds sound back. Seen in the browser in a run, the vote, Results, "Paused" and the lost line; it covers no plate or timer. |
| M2 | The first tap on a touch screen doesn't start the sound | Fixed: `pointerup` and `touchend` too. In the browser with raw touches and no gesture from the test tool: silent with the finger down, running once it is up. Remark: only the TV page has this listener; phone games unlock in `HudScene` and are not changed. Nothing starts twice: once the sound runs, the listener does nothing (tested). |
| L1 | The film jumps on screens narrower than 16:10 | Fixed: the lowest zoom follows the TV's view until the camera passes it. In the browser at 1024 × 768: 30.1 → 30.5 px a metre on the first frame (was 34.1). |
| L2 | "Leave" on the TV's lost-connection panel | Fixed for "reconnecting": from there the TV always goes on by itself (back in the room, or at most 130 s later into a new one). "Your seat is kept" keeps Leave; the server never sends it to a TV today. |
| L3 | "Teammate down" and "bag found" play from the middle at full volume | Fixed: from that survivor on the TV, "down" never below `TEAM_CUE_MIN_VOLUME`. |
| L4 | A turret is one sound per shot with one volume | Accepted by the main session: as in the phone game. |
| L5 | The bounty sound is asked for once per paid player | Fixed: once a frame on the TV, with a test. |
| L6 | A refusal that comes back after the build phase ended makes no buzz on the TV | Accepted by the main session. |
| L7 | Tests that say more than they cover | Fixed: `phoneSoundRun.test.ts` (list above), an upgrade in `gunfireViews.test.ts`, and `tvLoops.test.ts` reads the glide off the real placed loop and car alarm. |
| L8 | Wrong words in the notes, a leftover comment | Fixed. |

### Review of part B (head `ec59ac67`, 2026-12-26): 1 medium, the rest low

| | finding | outcome |
|---|---|---|
| M1 | The boss's arrival banner doesn't give way over survivors | Fixed: it fades like the other plates, to 0.55 instead of 0.35 because it warns (with its pulse 0.39 to 0.55). Tests: `tvHudLayout.test.ts`, `bossHud.test.ts`, `bossWarnWiring.test.ts`. Seen at 1080p and 720p with four survivors under it (`boss-arrival-top` in `tvDisplay.ts`): bodies, rings and the red frame are clear, the banner's words less so where a body stands. |
| L1 | `const low = 0` in `cameraDirector.ts` leaves every test green | True, and no test could fail: over 3.6 million frames of random films the lower clamp never changed the zoom. The clamp and `lowZoom` are gone; a new test holds the bound itself (never below the film's lowest zoom or the TV's view it started from, lift-off at any moment) and fails when the lift-off's blend is made too long. |
| L2 | `phonePixels.ts` compared a half-built game | Fixed: the names of texts differ, it waits until no picture bakes any more, it fails when the page throws. New: the boss's warning and bar, a twist's banner, the vote, Results. 25 of 25 identical to master, page errors 0. |
| L3 | A sign, the vote's too, stays 0.35 see-through while a survivor stands under it | Accepted by the main session: as on the page. On the game night's list. |
| L4 | Names over other names and rings when survivors stand close | Accepted by the main session: as on the page. |
| L5 | `down-out` at 1080p: a low red bar without "Down", the name 74 px beside the ring | The picture tool, not a state of play: it put Bo inside the corner shop, next to a teammate. Bo was revived (30 % HP, so a low red bar and no "Down") and pushed out of the wall, 1.4 m in one frame; the HUD draws a name one frame after the body. The tool now uses the open street and fails when nobody is down. The one-frame lag stays (at a run a few px). |
| card | The new zombie's card looked faded with no survivor near | Real: the name of a survivor just below the card reached under it, and names stepped aside for every plate but the card. Now for the card too, with a test; it stays whole. |
| A | The TV plate's see-through layers | The darker glass (0.86) is in a plate piece of its own (`SLICE_TV`), in a free place of the atlas, which keeps its size. Cost under "Frame time". |

Also accepted by the main session: with an event, an objective and a twist together, the twist is told nowhere after its sign.

### File List

- `apps/client/src/audio/buses.test.ts`
- `apps/client/src/audio/buses.ts`
- `apps/client/src/audio/ears.test.ts`
- `apps/client/src/audio/ears.ts`
- `apps/client/src/audio/epic14Sounds.test.ts`
- `apps/client/src/audio/epic14Sounds.ts`
- `apps/client/src/audio/phoneSoundRun.test.ts`
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/audio/soundWaits.ts`
- `apps/client/src/audio/tvLoops.test.ts`
- `apps/client/src/controller/ControllerBuild.ts`
- `apps/client/src/controller/ControllerGame.test.ts`
- `apps/client/src/controller/ControllerGame.ts`
- `apps/client/src/main.ts`
- `apps/client/src/net/tvHands.test.ts`
- `apps/client/src/net/tvHands.ts`
- `apps/client/src/net/tvPage.ts`
- `apps/client/src/net/tvSettingsStore.ts`
- `apps/client/src/render/BodiesView.ts`
- `apps/client/src/render/DownedView.ts`
- `apps/client/src/render/FxView.ts`
- `apps/client/src/render/StalkerSounds.ts`
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/cameraDirector.test.ts`
- `apps/client/src/render/cameraDirector.ts`
- `apps/client/src/render/city/DustView.ts`
- `apps/client/src/render/gunfireViews.test.ts`
- `apps/client/src/render/split/offSplit.ts`
- `apps/client/src/render/statusIconPlan.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/HudScene.ts`
- `apps/client/src/ui/App.tsx`
- `apps/client/src/ui/ConnectionOverlay.tsx`
- `apps/client/src/ui/EvacVote.tsx`
- `apps/client/src/ui/InRunMenu.tsx`
- `apps/client/src/ui/ResultsScreen.tsx`
- `apps/client/src/ui/SoundNote.tsx`
- `apps/client/src/ui/TvScreen.tsx`
- `apps/client/src/ui/connectionModel.test.ts`
- `apps/client/src/ui/connectionModel.ts`
- `apps/client/src/ui/menuItems.ts`
- `apps/client/src/ui/overlay.css`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `tools/checks/accountUpgradeWiring.test.ts`
- `tools/checks/lootBagWiring.test.ts`
- `tools/checks/pingWiring.test.ts`
- `tools/tv/pagesRig.ts`
- `tools/tv/tvEffects.ts`
- `tools/tv/tvLeftovers.ts`
- `tools/tv/tvSound.ts`

### File List (part B)

- `apps/client/src/main.ts`
- `apps/client/src/render/BossView.ts`
- `apps/client/src/render/LooterView.ts`
- `apps/client/src/render/cameraDirector.test.ts`
- `apps/client/src/render/cameraDirector.ts`
- `apps/client/src/render/city/hudPlates.test.ts`
- `apps/client/src/render/city/hudPlates.ts`
- `apps/client/src/render/split/splitOverlay.test.ts`
- `apps/client/src/render/split/splitOverlay.ts`
- `apps/client/src/scenes/BossHud.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/HudScene.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/TvHud.ts`
- `apps/client/src/scenes/bossHud.test.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/client/src/scenes/hudModel.ts`
- `apps/client/src/scenes/tvHudLayout.test.ts`
- `apps/client/src/scenes/tvHudLayout.ts`
- `apps/client/src/scenes/tvHudModel.test.ts`
- `apps/client/src/scenes/tvHudModel.ts`
- `apps/client/src/sim/NetSimHost.ts`
- `apps/client/src/ui/ConnectionOverlay.tsx`
- `apps/client/src/ui/EvacVote.tsx`
- `apps/client/src/ui/connectionModel.test.ts`
- `apps/client/src/ui/connectionModel.ts`
- `apps/client/src/ui/overlay.css`
- `docs/art/tv-display/built/boss.jpg`
- `docs/art/tv-display/built/calm-news-down.jpg`
- `docs/art/tv-display/built/not-on-the-page.jpg`
- `tools/checks/bossBakeWiring.test.ts`
- `tools/checks/bossWarnWiring.test.ts`
- `tools/checks/reconnectWiring.test.ts`
- `tools/tv/phonePixels.ts`
- `tools/tv/tvDisplay.ts`
- `tools/tv/tvEffects.ts`
- `tools/tv/tvLeftovers.ts`
- `tools/tv/tvStage.ts`

### Change Log

- 2026-12-26: part A built (A1 to A4). Part B not started.
- 2026-12-26: review of part A: 2 medium and 6 low fixed, 2 low accepted.
- 2026-12-26: part B built.
- 2026-12-26: review of part B: 1 medium and 3 low fixed, 2 low accepted, the card's fading and the plate's extra layer fixed.

### Re-review, round 1 (head `3977023a`): APPROVE

M1, M2, L1, L2, L3, L5, L7, L8 fixed; nothing high or medium. Two new lows:
- N1: the last three lines of the L1 test in `render/cameraDirector.test.ts` can't fail (in `deferred-work.md`).
- N2: "Click once for sound" covers a bit of the ground at the bottom left until the click. Accepted by the main session.

Part A merged as `46ac1e00` (PR #110), CI `gate` green. Part B waits for the four picks.

### Part B re-review, round 1 (head `d5d3560d`): APPROVE

No finding. M1 fixed (banner 0.385 to 0.536 over survivors, still readable, no flicker); the removed camera clamp could not act (by reading, three mutations caught by tests); the phone comparison, run on the head, 25 of 25 identical to master and fails on a one-step colour change; change A looks the same; names and the new-zombie card don't flicker. Notes, accepted by the main session: a trailer tool passing its own film shots has no lower zoom clamp any more; a plate that gives way is slightly more see-through (0.30 instead of 0.36); the HUD's ghost labels ignore the card.

Merged as `44356423` (PR #111), CI `gate` green. Not verified anywhere: a real TV from 3 m, a graphics card, 3840x2160 in the browser: Story 16.9.
