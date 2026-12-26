# TV game night (Story 16.9)

One evening, a computer plugged into the TV, first 2 phones, then 4. It is the only test of TV mode by people: everything before it was checked by programs. This page lists what only this evening can tell.

Status: **ready**. `909198ad` is live since 2026-12-26 13:49 UTC.

## Before the evening

1. The site sits behind the Cloudflare Access login: the TV computer and **every phone** must get through it once before the evening (a friend's phone too, or the QR code leads to a login page).
2. TV: **game mode on** (it cuts the TV's own delay). Computer: Chrome, full screen (F11), plugged into the TV by HDMI, sound through the TV.
3. Open `https://hordes.sevend.io/tv` on the computer. **Click once** on the page so the browser lets the sound play.
4. Phones: on the same Wi-Fi as the computer, battery above 50 %, sound off is fine (phones are silent in TV mode).

## Plan (about 60 min)

| Part | What | Time |
| --- | --- | --- |
| 1 | 2 phones join by the QR code; one run of 3 waves or more | 15 min |
| 2 | 4 phones; a whole run if you can (boss, vote, escape) | 25 min |
| 3 | The rough cases, below | 10 min |
| 4 | Answers | 10 min |

## What to judge

Each line gets: fine / bothers me / broken, and a note.

**Joining**
- J1 The phone's camera reads the QR code from the sofa.
- J2 Joining takes under half a minute per phone.

**Control**
- C1 Delay between thumb and survivor: can you forget it?
- C2 Aiming and shooting without looking at the phone.
- C3 The phone's own stats (health, ammo, money): do you look down too often?
- C4 Vibration on the phone when hurt.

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
- S3 Anything missing? (No sound today for: empty weapon, buying, being revived.)

**Shop and building**
- B1 Shopping on the phone while the others shop too.
- B2 Placing a barricade or turret on the TV with the phone.

**The whole evening**
- W1 Vote, escape film and Results on the TV.
- W2 A second run in the same room.

## Part 3: the rough cases

- R1 Lock a phone for 10 seconds in a wave, unlock: back in the game?
- R2 A phone takes a call or switches to another app and comes back.
- R3 Reload the TV page in a wave (F5): the run goes on, and the TV asks for a click for sound.
- R4 The host's phone leaves: another phone becomes host and says so.
- R5 Everybody leaves in a build phase; come back later and continue the saved game from the TV's lobby.
- R6 A fifth phone tries to join: it is told the room is full.

## Browsers

Note each one tried on the TV computer as working or not: Chrome, Edge, Safari (Mac), Firefox. Phones: iPhone Safari, Android Chrome.

## After

Send the answers to the project session. Findings become fixes; then Epic 16 is closed.

Answer page with tap buttons: `docs/playtests/tv-game-night/index.html` (one file, opens from disk; built from this list).
