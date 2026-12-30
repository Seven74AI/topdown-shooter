# Story 17.3 report: delay from a controller to the picture on the TV page (2026-12-29)

**Result: about 22 ms from the stick to the drawn picture on the TV, with one seat and with four, 42 ms at worst.** That is the same as one controller on its own page (Story 17.1), and four times less than the phone as the TV's controller.

| What | Median | 95th percentile | Pictures later (median / 95th) |
| --- | --- | --- | --- |
| Phone as the TV's controller, 50 ms line (16.1 spike) | 87 ms | 111 ms | not measured |
| One controller on its own page, online (Story 17.1): walk | 21 ms | 42 ms | 2 / 3 |
| **TV page, 1 controller seat: walk** | **23 ms** | 42 ms | 2 / 3 |
| **TV page, 1 controller seat: fire** | **23 ms** | 42 ms | 2 / 3 |
| **TV page, 4 controller seats: walk** | **21 ms** | 40 ms | 2 / 3 |
| **TV page, 4 controller seats: fire** | **21 ms** | 41 ms | 2 / 3 |

60 trials per row, none dropped. The TV drew a picture every 16.7 ms (60 a second) during the delay runs; machine load 1.4 to 1.6 on 4 cores.

## Frame time with 4 seats and 150 zombies

Four seats in a wave, 150 walkers held around the team, all four firing, 15 seconds:

- 49 pictures a second; one picture took 20.3 ms (median), 25.2 ms (95th), 31.5 ms (99th), 53.5 ms at worst.
- **The seats' own work in each picture** (reading four controllers, making and playing four inputs): 0.10 ms (median), 0.30 ms (95th), 0.50 ms at worst. That is half a percent of a picture.

This container draws on the processor (no graphics card), so the 20 ms is this machine's drawing of 150 zombies, not the seats. On the same machine Story 16.4 and 16.5 measured the TV's drawing the same way and found that only ratios count. A real TV computer with a graphics card draws far faster; the seats' 0.1 ms is processor work and stays about the same.

## How it was measured

Script: `tools/perf/tvSeatDelay.ts` (`npx tsx tools/perf/tvSeatDelay.ts 60 150`). The real `/tv` page in Chromium, 640 × 360, on a real game server on the same machine. The browser's controller list is replaced by a stand-in the script drives (no real controller can be plugged in here). Each seat joins with A, readies with A, the host starts with Start: the same path a player takes.

- **Walk**, Story 17.1's method: seat 1's left stick flips left ↔ right at random moments. The time runs from the flip to the first drawn picture where its survivor has turned back by 2 cm. With four seats, the other three walk in circles and fire all the while.
- **Fire**: seat 1's right stick is pushed at a random moment. The time runs to the first drawn picture after the TV played the shot.
- The clock stops when the game has handed the picture to the graphics card.

Why it equals one controller alone: the TV's computer reads the controller, and moves that seat's survivor itself in the same picture. The input goes to the server at the same moment, on that seat's own connection, and the server's answer only corrects the picture later. With a phone, the input first travelled phone → server → TV before anything moved.

## What a real controller adds, not measured here

The same list as Story 17.1 (`delay-17-1.md`): the controller's own link (cable 1 to 8 ms, Bluetooth 5 to 15 ms, more with four on a crowded radio), the browser's own reading of controllers, up to one refresh from graphics card to glass, and the TV (10 to 20 ms in game mode, 50 to 100 ms outside it). A fair expectation on a TV in game mode: 50 to 70 ms from thumb to glass, against well over 100 ms with phones. Story 17.8's game night is where it is judged.

## Not verified

- Real Xbox or PlayStation controllers, four at once over Bluetooth, real rumble motors.
- Safari and Firefox (only Chromium runs here).
- A real TV and a TV computer with a graphics card (frame times here are software drawing).
