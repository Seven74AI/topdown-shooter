# TV game night with controllers (Stories 16.9 and 17.8)

One evening, a computer plugged into the TV, first 2 controllers, then 4. It is the only test of TV mode by people: everything before it was checked by programs. This page lists what only this evening can tell.

Phones are no longer controllers (Story 17.6: too much lag). A phone is only used to sign in on the TV.

Status: **waits for the release** with Stories 17.3 to 17.6.

## What to bring

- **2 to 4 controllers:** PlayStation (DualShock 4, DualSense) or Xbox. Charged, or with their cables.
- The computer that drives the TV, with Chrome, and an HDMI cable.
- One phone per player who wants to play as their own account (to scan a code). Guests need no phone.

## Pair the controllers (before the evening)

- **By cable:** plug the controller into the computer with its USB cable. Nothing else to do.
- **By Bluetooth, PlayStation:** hold **PS + Share** (DualShock 4) or **PS + Create** (DualSense) until the light flashes fast. On the computer: Bluetooth settings, add a device, pick "Wireless Controller".
- **By Bluetooth, Xbox:** turn it on, hold the small **pair** button on top until the Xbox light flashes fast. On the computer: Bluetooth settings, add a device, pick "Xbox Wireless Controller".
- Pair all of them before friends arrive. A controller that was paired to a console goes back to the console when that one is on: turn the console off at the wall.

## Before the evening

1. The site sits behind the Cloudflare Access login: the TV computer must get through it once, and so must **every phone that will scan a code**.
2. TV: **game mode on** (it cuts the TV's own delay). Computer: Chrome, full screen (F11), plugged into the TV by HDMI, sound through the TV.
3. Open `https://hordes.sevend.io/tv` on the computer. **Click once** on the page so the browser lets the sound play.
4. Each player presses **A** (Xbox) or **✕** (PlayStation) to sit down.
5. Each seat then shows a code: **scan it with your phone** to play as yourself, or press **B** / **○** to play as a guest.
6. A again is Ready. The first seat starts the game with Start / Options.

## Plan (about 60 min)

| Part | What | Time |
| --- | --- | --- |
| 1 | 2 controllers sit down and sign in; one run of 3 waves or more | 15 min |
| 2 | 4 controllers; a whole run if you can (boss, vote, escape) | 25 min |
| 3 | The rough cases, below | 10 min |
| 4 | Answers | 10 min |

## What to judge

Each line gets: fine / bothers me / broken, and a note.

**Sitting down**
- J1 Pairing a controller with the computer (say which way: Bluetooth or cable).
- J2 Press A / ✕ to sit: under 10 seconds per player, and the seat has your controller's button names.
- J3 Scan the seat's code with your phone: you play as yourself, with your name and look.
- J4 B / ○ for guest: you are in at once.
- J5 "Remember me on this TV": next time your name is picked with the controller, no phone.

**Control**
- C1 Delay between thumb and survivor: can you forget it?
- C2 Aiming with the right stick and shooting.
- C3 The buttons: swap weapon, item, ping, the seat's menu. Any you looked for?
- C4 Rumble when hurt, on your controller only.

**The picture**
- P1 Smoothness with 2 views, and with 4 in a fight. If the TV writes that this computer is slow, note it.
- P2 The slanted split: do you always know which part is yours?
- P3 Views joining and splitting as you meet and part: pleasant or dizzying?
- P4 Lines in the players' colours, the plates along the bottom, wave and news at the top: readable from the sofa?
- P5 Darkness and fog in each view.
- P6 Zombies appearing close to a small view: fair or cheap?
- P7 A sign (news, the vote) turns see-through while a survivor stands under it: can you still read the vote?

**Sound**
- S1 Loudness of guns against the crowd with everyone firing.
- S2 Left and right: does a sound come from where you see it?
- S3 Anything missing?

**Shop and building**
- B1 Your shop opens in your part of the TV: readable, and easy to buy with the controller while the others shop too.
- B2 Placing a barricade or turret with the controller.
- B3 Repair, upgrade, move and sell a building.

**The whole evening**
- W1 Vote, escape film and Results on the TV, by controller.
- W2 A second run in the same room.
- W3 A guest's rewards: the code on Results puts them on the account that scans it.

## Part 3: the rough cases

- R1 Turn a controller off in a wave and on again: the plate says "Reconnect controller", and you are back in your seat.
- R2 A controller's battery dies: another controller presses A / ✕ and takes that seat.
- R3 Reload the TV page in a wave (F5): the run goes on with every seat, and the TV asks for a click for sound.
- R4 The first seat leaves from its menu: another seat becomes host.
- R5 Save and quit from the first seat's menu; continue the saved game from the TV's lobby.
- R6 A fifth controller presses A: it is told the game is full.
- R7 A phone types the TV's game code: it is told the TV is played with controllers, and gets back to its start screen.

## Controllers and browsers

Note each one tried as working or not. Controllers: DualSense, DualShock 4, Xbox (which model), by Bluetooth and by cable. Browsers on the TV computer: Chrome, Edge, Safari (Mac), Firefox. Phones that scanned: iPhone Safari, Android Chrome.

## After

Send the answers to the project session. Findings become fixes; then Epic 17 is closed.

Answer page with tap buttons: `docs/playtests/tv-game-night/index.html` (one file, opens from disk; built from this list).
