---
baseline_commit: 7960af6b
---

# Story 16.6: TV display and sound

Status: ready-for-dev (part A); part B waits for the designer's four picks (PL, TP, BO, LN)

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
7. The controller says "You are the host now" and "<name> left" as the phone game does.
8. On the TV nothing waits for a press that can't come: no "RUN REWARDS / Saving…", no "Report a problem", no ☰ in a run, no dead vote buttons. The menu's note for a slow computer is shown another way.
9. The scale doesn't jump when the extraction film starts: the views join into the film smoothly, or cut on purpose, whichever looks right in motion.
10. A downed survivor's name doesn't cover the heart badge or the revive ring, on the TV and on a phone if it happens there too.
11. Normal phone games sound and look the same (AC 10's name excepted).

## Part B: the TV's display (after the picks)

1. The four picked choices from `docs/art/tv-display`, built as shown there: player plates, wave and news, boss health, dividing lines. Everything is told once for everyone.
2. Readable at 3 m on a 50-inch 1080p screen: no text under the page's smallest size.
3. The TV's lobby, vote, Results, pause and Get ready follow the same plates.
4. The split button of the lobby (`.tv__split`) gets its style.
5. Costs no measurable frame time and allocates nothing per frame.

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

- [ ] A1 The ears (AC 1 to 3)
- [ ] A2 Everyone's sounds, the level, the click for sound (AC 4 to 6)
- [ ] A3 The leftovers (AC 7 to 10)
- [ ] A4 Tests and browser runs
- [ ] B Part B, after the picks

## Dev Agent Record
