# Epic 14 sound options

`sounds.html` is the page for the designer (one file, opens from disk). Nothing here is used by the game.

- `sources/`: the Freesound recordings (all CC0 1.0), `manifest.json` has name, author, link. Credits: `../credits.md`.
- `clips/`: the shaped sounds. `clips.json` holds each clip's gain, measured at the speaker; the game's SFX bus is 0.25, so divide by 0.25 when wiring one in.
- `bed/fight.mp3`: a 21 s wave-6 fight, rendered by the game's own sound code at its own levels.
- `levels.json`: how far each option stands above that fight (measured, nobody listened).

Rebuild from the repo root, after `npm ci` and with Python numpy, scipy and ffmpeg (`$W` = any scratch folder):

    E=docs/audio/proposals/epic-14
    python3 $E/src/fetch.py $W/cache     # needs Freesound API access; skip it to reuse sources/
    node $E/src/bed.mjs $W && python3 $E/src/make.py && node $E/src/build.mjs
    node $E/src/check.mjs $W && python3 $E/src/check.py $W && node $E/src/build.mjs   # measures, then puts the results on the page

## Round 2 (generator OG-D / OG-E, done signal OD-C to OD-G)

`sounds-2.html`, with Pick buttons and "Copy answer". Its files: `clips-2/`, `levels-2.json`, `credits-2.json`, `src/*-2.*`. The generator uses round 1's loops: `coilsAndHum` in `src/page-2.js` is the recipe to wire in (everything follows the job's progress, so it can stop, resume or be joined late). freesound.org was refused that day: all recordings come from this repo, OD-F's bell and OD-G's horns are code.

    python3 $E/src/make-2.py && node $E/src/build-2.mjs
    node $E/src/check-2.mjs $W && python3 $E/src/check-2.py $W && node $E/src/build-2.mjs
    node $E/src/test-2.mjs $W            # uses the page like a phone: plays, picks, copied text
