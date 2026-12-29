# Story 17.1 report: delay from a controller to the picture (2026-12-29)

**Result: about 22 ms from the stick to the drawn picture, 45 ms at worst, alone and online.** The phone controller of TV mode measured 87 ms on a good simulated line (`docs/art/tv-mode/spike/report.md`), and the designer found it far worse in real use. The proposal page estimated "about 30 ms" for a controller.

| What | Median | 95th percentile | Pictures later (median / 95th) |
| --- | --- | --- | --- |
| Phone as the TV's controller, 50 ms line (16.1 spike, input forwarded) | 87 ms | 111 ms | not measured |
| Controller, alone (Practice solo): walk | 22 ms | 45 ms | 2 / 3 |
| Controller, alone: fire | 24 ms | 41 ms | 2 / 3 |
| Controller, online (a real game server on the same machine): walk | 21 ms | 42 ms | 2 / 3 |
| Controller, online: fire | 22 ms | 41 ms | 2 / 3 |

60 trials per row, none dropped. The game drew a picture every 16.7 ms (60 a second) during the runs; machine load 1.0 to 1.3 on 4 cores.

## How it was measured

Script: `tools/perf/padDelay.ts` (`npx tsx tools/perf/padDelay.ts 60`). The real game client in Chromium, 640 × 360, with the browser's controller list replaced by a stand-in the script drives (no real controller can be plugged in here).

- **Walk**, the 16.1 spike's method: the left stick flips left ↔ right at random moments. The time runs from the flip to the first drawn picture where my survivor has turned back by 2 cm.
- **Fire**: the right stick is pushed at a random moment. The time runs to the first drawn picture after the shot left (the magazine went down).
- The clock stops when the game has handed the picture to the graphics card.
- Online, my own survivor is moved by my own computer at once and corrected to the server later, as on a phone today. That is why online equals alone, and why the server's distance does not add to these numbers. What the server decides (a zombie dying, a hit on me) still arrives with the line's delay, as for every online player.

Why 2 pictures and not 1: the stick is read once per picture, so a move made just after a read waits for the next one (0 to 17 ms, 8 on average), and the game then draws it in that picture or the one after.

## What a real controller adds, not measured here

1. **The controller's own link.** By cable about 1 to 8 ms; by Bluetooth usually 5 to 15 ms, more on a crowded radio or with four at once.
2. **The browser's own reading of controllers.** Chrome, Edge, Safari and Firefox each sample controllers on their own clock, a few ms up to one picture. The stand-in is read instantly.
3. **From graphics card to glass.** Up to one refresh (17 ms at 60 a second) before the picture is shown, the same for every way of playing.
4. **The TV.** 10 to 20 ms in game mode, 50 to 100 ms outside it. Use the TV's game mode.

A fair expectation with a real controller on a computer screen: 40 to 60 ms from thumb to glass, against well over 100 ms with the phone controller. Story 17.8's game night is where it is judged.

## Also not verified in this story

- A real Xbox or PlayStation controller: the button layout each browser and system reports, real rumble, stick drift against the 15 % dead zones.
- Safari and Firefox (only Chromium runs here).
- Several real controllers at once (the reader is tested with four stand-ins).
- A tap shorter than one picture (under 17 ms at 60 a second) can be lost: the game reads controllers once per picture and browsers give no press events for them. Real button presses last 50 ms or more, so this was not seen and not measured.
