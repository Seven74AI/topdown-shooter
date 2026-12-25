# Epic 15: choices to review with the designer

Designer, 2026-12-24: "Take your reco everytime, when epic is done make me review your choice. So you can continue until epic is done without me".

**How it works, for Epic 15 only:** the main session takes its own recommendation on every open design question and logs it here (what, the options, why, how to change it, a still when it can be seen). Builders and reviewers still send their questions to the main session. When 15.8 is merged, the designer gets one page with every choice below, tap buttons (keep / change) and a "Copy answer" button. Values already approved in the story files are not reopened. The epic is not closed before that review.

**Review 1** (asked for early by the designer, 2026-12-25): choices 1 to 18 without 11, page https://claude.ai/artifact/5jcwidLnF6hngtsf7uztAV (source `docs/art/new-zombies/review-1/`). Waiting for the answer. Later choices get a second page after 15.8.

**Not covered, still asked first:** releasing to the live game, spending money or credits, deleting the designer's things, and anything outside Epic 15.

| # | Story | Question | Taken | Other options | Why | To change it |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 15.2 | How loud a Sleeper's wake-up and rattle are in the game | The wake-up measures as loud as the Screamer's scream (its sharpest peaks held down so it can't distort); the rattle sits about 3 dB under the page's relation | As on the page (louder than the scream) | The scream is the bigger danger | One level per sound |
| 2 | 15.1, 15.2 | The card before a zombie's walk is loaded | It stands still in the window, then walks | Empty window until loaded | A picture from the first moment | Client only |
| 3 | 15.2 | The last 5 zombies of a wave rush the players: do lying Sleepers count? | No: when 5 others are left, those rush as today | They count, so the last ordinary zombies stop rushing while Sleepers lie around | Waves end as fast as before | One check in the wave code |
| 4 | 15.2 | Sleepers are in place at the wave start, so things timed by "how many have come" (events, Brutes) can come up to 4 to 6 zombies early | Accepted | Leave them out of that count | Hard to notice, and simpler | One count in the wave code |
| 5 | 15.2 | The 12 bodies cost 2 to 3 frames per second in the heaviest test fight without a graphics card (44.6 to about 42; our limit is 2) | Accepted, to try on a real phone | Fewer bodies, or simpler pictures | A phone's graphics chip draws them; not measured there yet | Number of bodies in the balance file |
| 6 | 15.3 | A Looter reaches its way out before its 12 seconds are over | It picks another way out at least 8 m away and keeps running | It escapes at once | You always get the full 12 seconds to catch it | One rule in the Looter's code |
| 7 | 15.3 | Dying with an empty bag (the page has only a fall with a full bag, notes all round) | A new drawing: the same fall, slack bag, no notes. **Not on your picked page.** Still: `docs/art/15-3-looter/readability/365-dies-empty`, next to `365-dies-full` | Use the full-bag fall every time | The picture must not promise money | Drop the drawing |
| 8 | 15.3 | Running with an empty or half-full bag (not on the page) | The sneaking pictures, faster; the bag swells as it starts to run | Draw a new run | Reads well enough at game size | One more drawing |
| 9 | 15.3 | The "+$N" over a dead Looter | Your own money back plus what the kill pays you, in one number | Two numbers | Nothing is told twice | Text only |
| 10 | 15.3 | A sneaking Looter meets a wall or barricade in its way | It walks round it; shut in, it waits | It breaks through like the horde | It is a thief, and it got stuck for good before | One rule |
| 11 | 15.3 | (withdrawn, logged by mistake: the approved rule stands, a Looter follows standing players only) | | | | |
| 12 | 15.3 | A Spitter keeps its distance from you; does a Looter near you change that? | No | It counts as cover | Simpler, hard to notice | One condition |
| 13 | 15.4 | How far does the Stalker's blow reach? | 1.2 m past touching: running straight away doesn't save you, turning round does | 0.3 m, like the Riot zombie: whoever keeps walking is never hit | Your rule is "keep watching it" | One number |
| 14 | 15.5 | **Changes the shop.** A player can own only flame weapons (Flamethrower + Gas torch); alone against a Firefighter they could never end the wave | Nobody can own two flame weapons without another weapon: the second one (shop or crate) replaces the first | Change nothing, or no Firefighter when everybody has only fire | Nobody gets stuck, and few people play that pair | One shop rule |
| 15 | 15.4 | **Changes an approved number.** The Stalker's arms open for 0.25 s before the blow. On a slow phone line, 19 of 200 players who turned in time were still hit | 0.55 s, and it keeps running while its arms open (numbers of the running version to be measured) | 0.55 s standing still: then running away saves you. Or keep 0.25 s: about 1 in 10 unfair hits on a bad line | Keeps both your rules: turning in time always saves you, running doesn't | One number and one rule |
| 16 | 15.5 | A flame jet is drawn as stopping at the Firefighter's cold circle. Do zombies behind it still burn? | No: the jet really stops there | They burn with no flame drawn on them | What you see is what happens | One rule |
| 17 | 15.5 | The cold mist rolling out | Thinner than on the page you picked: there the puffs overlap, and in the game that flashed white | As on the page | White means pick-ups | One number |
| 18 | 15.5 | **Changes an approved line** ("Behemoth and teammates unchanged"). Does a jet that stops at the cold air still burn the boss or a teammate behind it? | No, it stops for everybody; you shoot the Firefighter first or step aside | They still burn with no flame on them (the boss lost 65 health that way) | What you see is what happens | One rule |
| 19 | 15.4 | The Stalker now runs while its arms open, but the picked blow pictures have still legs | Keep the picked pictures: it lasts half a second, right behind you, and doesn't show at game size | Draw stepping legs for the blow | Nothing new to approve | One more drawing |
| 20 | 15.4 | A player who faces the Stalker but does nothing (away from the phone, no ammo) | Still holds it frozen; anyone can shoot it | After some seconds that look stops counting | It follows your rule as written | One timer |
| 21 | 15.4 | On a slow line, turning in the last 0.05 s before its arms open could still get you hit (4 of 1,000 at a random moment) | Arms stay open 0.60 s instead of 0.55 s: 0 of 300 at a random moment; 2 of 1,800 when turning only in the last 0.12 s | Keep 0.55 s | Turning in time must always save you | One number |
| 22 | 15.4 | The player it opened its arms for goes down or leaves in that half second | The blow lands on a teammate who stands right there (about 1.4 m) | It hits nobody and starts again | It's close, its arms are open, and any look still stops it | One rule |
| 23 | 15.6 | How a turret shows that the Lineman switched it off: the plain turret has no lamp to go black | Barrel sinks and the whole turret is drawn dull (55 % brightness) | Barrel sinks only | You must see at once why it doesn't shoot | One number |
| 24 | 15.6 | The Lineman is the wave's last zombie | The build phase starts and all machines are back at once, though his body still counts down | They wait the 2 seconds | Your rule says a new build phase switches everything on | One rule |

**Measured after the choice** (builder's numbers, 15.4 at `7b56c02f`; review pending): 15 on a slow line: 0 of 300 who turned in time were hit, 100 of 100 who ran straight away were. 13: a reach of 0.05 m gives the same hits as 1.2 m now that it runs on.

Decided by the designer, for the record: no body within 6 m of the players' start ("A", 2026-12-24).
