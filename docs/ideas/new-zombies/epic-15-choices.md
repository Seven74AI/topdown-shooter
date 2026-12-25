# Epic 15: choices to review with the designer

Designer, 2026-12-24: "Take your reco everytime, when epic is done make me review your choice. So you can continue until epic is done without me".

**How it works, for Epic 15 only:** the main session takes its own recommendation on every open design question and logs it here (what, the options, why, how to change it, a still when it can be seen). Builders and reviewers still send their questions to the main session. When 15.8 is merged, the designer gets one page with every choice below, tap buttons (keep / change) and a "Copy answer" button. Values already approved in the story files are not reopened. The epic is not closed before that review.

**Review 1** (asked for early by the designer, 2026-12-25): choices 1 to 18 without 11, page https://claude.ai/artifact/5jcwidLnF6hngtsf7uztAV (source `docs/art/new-zombies/review-1/`). **Answered 2026-12-25:** "Epic 15 choices: 15A, 18A, 14B, 1A, 3A, 4B, 5A, 6A, 7A, 8A, 9A, 10A, 12A, 13A, 16A, 17A, 2A". A = as built, so 15 are kept (15 with 0.60 s: choice 21). Two changed: **4 B** (Sleepers don't count there, events come as before) and **14 B** (leave the shop as it is; only bots still avoid having fire only). Both in the PR "Epic 15 review: choices 4 and 14". Later choices get a second page after 15.8.

**Not covered, still asked first:** releasing to the live game, spending money or credits, deleting the designer's things, and anything outside Epic 15.

| # | Story | Question | Taken | Other options | Why | To change it |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 15.2 | How loud a Sleeper's wake-up and rattle are in the game | The wake-up measures as loud as the Screamer's scream (its sharpest peaks held down so it can't distort); the rattle sits about 3 dB under the page's relation | As on the page (louder than the scream) | The scream is the bigger danger | One level per sound |
| 2 | 15.1, 15.2 | The card before a zombie's walk is loaded | It stands still in the window, then walks | Empty window until loaded | A picture from the first moment | Client only |
| 3 | 15.2 | The last 5 zombies of a wave rush the players: do lying Sleepers count? | No: when 5 others are left, those rush as today | They count, so the last ordinary zombies stop rushing while Sleepers lie around | Waves end as fast as before | One check in the wave code |
| 4 | 15.2 | Sleepers are in place at the wave start, so things timed by "how many have come" (events, Brutes) can come up to 4 to 6 zombies early | ~~Accepted~~ **Changed by the designer (4 B): they are left out of that count** | Leave them out of that count | Hard to notice, and simpler | One count in the wave code |
| 5 | 15.2 | The 12 bodies cost 2 to 3 frames per second in the heaviest test fight without a graphics card (44.6 to about 42; our limit is 2) | Accepted, to try on a real phone | Fewer bodies, or simpler pictures | A phone's graphics chip draws them; not measured there yet | Number of bodies in the balance file |
| 6 | 15.3 | A Looter reaches its way out before its 12 seconds are over | It picks another way out at least 8 m away and keeps running | It escapes at once | You always get the full 12 seconds to catch it | One rule in the Looter's code |
| 7 | 15.3 | Dying with an empty bag (the page has only a fall with a full bag, notes all round) | A new drawing: the same fall, slack bag, no notes. **Not on your picked page.** Still: `docs/art/15-3-looter/readability/365-dies-empty`, next to `365-dies-full` | Use the full-bag fall every time | The picture must not promise money | Drop the drawing |
| 8 | 15.3 | Running with an empty or half-full bag (not on the page) | The sneaking pictures, faster; the bag swells as it starts to run | Draw a new run | Reads well enough at game size | One more drawing |
| 9 | 15.3 | The "+$N" over a dead Looter | Your own money back plus what the kill pays you, in one number | Two numbers | Nothing is told twice | Text only |
| 10 | 15.3 | A sneaking Looter meets a wall or barricade in its way | It walks round it; shut in, it waits | It breaks through like the horde | It is a thief, and it got stuck for good before | One rule |
| 11 | 15.3 | (withdrawn, logged by mistake: the approved rule stands, a Looter follows standing players only) | | | | |
| 12 | 15.3 | A Spitter keeps its distance from you; does a Looter near you change that? | No | It counts as cover | Simpler, hard to notice | One condition |
| 13 | 15.4 | How far does the Stalker's blow reach? | 1.2 m past touching: running straight away doesn't save you, turning round does | 0.3 m, like the Riot zombie: whoever keeps walking is never hit | Your rule is "keep watching it" | One number |
| 14 | 15.5 | **Changes the shop.** A player can own only flame weapons (Flamethrower + Gas torch); alone against a Firefighter they could never end the wave | Nobody can own two flame weapons without another weapon: the second one (shop or crate) replaces the first | Change nothing, or no Firefighter when everybody has only fire | Nobody gets stuck, and few people play that pair | One shop rule **Changed by the designer (14 B): undone for players, bots keep it** |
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
| 25 | 15.7 | The mark at the screen edge for a teammate a Grabber holds | The downed mark's arrow, "Bo · held 4 s", and two small arms closing round a dot | The same with a small clock ring | It says somebody has them; the ring looks like a loading sign. Stills: `docs/art/15-7-grabber/held-mark/` (branch story-15-7) | One small picture |
| 26 | 15.7 | Small rules of the Grabber's grab | A wall between you and it is a miss; when it misses it doesn't grab the player next to you instead; a weapon-swap tap while held does nothing | It grabs whoever is left in reach; the tap swaps once you are free | Whoever steps out in time is safe, and nobody is grabbed without their own warning | One rule each |
| 27 | 15.7 | The Grabber's pictures | Four hold pictures instead of the page's six, and the walk drawn a little softer | All six, and a sharper walk | The squeeze looks the same going in and out; his long arms need a wide picture and there is a size limit | Pictures only |
| 28 | 15.7 | A Grabber behind a full ring of 6 or more Walkers | It stays behind them and grabs nobody until the ring opens | It pushes through them; or its reach goes from 1.15 to about 1.5 m | Whoever is ringed by six is in trouble enough, and a friend couldn't see the hold. Measured on a player who stands still: 0 to 5 Walkers round them, held 20 times of 20; from 6 on, never | One number, or a new push rule |
| 29 | 15.7 | Two players held at once, nobody else standing | Each counts as the other's friend: 5 s and 25 health each | Both let go after 2 s, as when you are alone | It is the rule as approved, and each can shoot the other's Grabber | One line |
| 30 | 15.8 | The Chained's tight line in a blackout: seen or not? | Drawn over the dark, along its whole length (the loose line stays under it); looks A and B at least about 2 px wide when tight | Under the dark, like the bodies | It knocks you down: you must be able to see it coming | Client only |
| 31 | 15.8 | On a slow line: whose view decides if the Chained's line hits you? | What you saw on your own screen, at most 0.75 s back | What the server sees now | Judged by the server's present, more than half of the hits felt unfair in the measurements | One rule in the code |
| 32 | 15.8 | The Chained: small rules | A pair that gets nowhere for 3 s walks in single file; it doesn't spread when it stands right beside you; an odd place in a wave becomes a Walker; one that vanishes without a kill leaves the other calm | Leave each case as it falls | No pair gets stuck and no wave waits for half a pair | Small rules in the code |
| 33 | 15.8 | The Chained's card and rope sound | Card: "Two on one line. Kill both together."; the tight rope is heard again only after 1.5 s of slack | Other words; a sound each time | Says what to do; a rope that flutters would rattle | One text, one number |
| 34 | 15.8 | The dog's howl before it runs at you: does it hop back? (stills: `docs/art/15-8-the-chained/readability/415-*`) | Yes, 0.3 m, the approved number | No hop; 0.6 m | Reads as recoiling; without it the howl is hard to see from above, 0.6 m looks like a shove | One number |

**Measured after the choice** (builder's numbers, 15.4 at `7b56c02f`; review pending): 15 on a slow line: 0 of 300 who turned in time were hit, 100 of 100 who ran straight away were. 13: a reach of 0.05 m gives the same hits as 1.2 m now that it runs on.

Decided by the designer, for the record: no body within 6 m of the players' start ("A", 2026-12-24).

To tell the designer with 31 to 34: the review of 15.8 A found that the pair often didn't turn round and come back near walls and edges (a safe spot). The fix makes the approved rule work, so the line hits a player who stands still about three times as often as in the first build (1.6 to 5.0 a minute in the reviewer's runs; no change for one who keeps moving).

Review page 2 (19 to 34), sent 2026-12-25: https://claude.ai/artifact/SdLfYd52tyoC326QNZZBc3 (source `docs/art/new-zombies/review-2/`). Waiting for the answer.

**The designer's answer to page 2, 2026-12-25:** "28A, 20A, 21A, 19B, 22A, 23A, 24B, 25A, 26A, 27B, 29A, 30B, 31A, 32A, 33A, 34B. Note: Add an icon above turret downed". So all stay as chosen except:

- **19B**: draw moving legs for the Stalker's blow; the designer sees the drawing first.
- **24B**: machines still wait the 2 s when the Lineman is the wave's last zombie.
- **27B**: all six hold pictures for the Grabber, and a sharper walk. Found while building: pictures 5 and 6 of the page are the same as 3 and 2, and the game already plays all six steps, so only the walk changes.
- **30B**: The Chained's tight line is hidden in the dark, like the bodies.
- **34B**: the dog doesn't hop back; it has only its howl.
- **Note**: an icon above a turret that the Lineman switched off (our reading of "downed"); looks to be picked first.

30B and 34B are built with 15.8; the others on the branch `epic-15-choices-2`. Next number: 35.

Page 3 (35 the Stalker's stepping legs, 36 the icon over a switched-off turret, 37 the same on floodlights), sent 2026-12-25: https://claude.ai/artifact/5wM43u7rBZ2foibtVa2d9a (source `docs/art/new-zombies/review-3/`; stills on branch `epic-15-choices-2`). Recommended: 35A, 36C, 37A. Waiting for the answer; next number: 38.

**The designer's answer to page 3, 2026-12-25:** "36B, 37A. Not answered: 35. Note: For the first one, plz redo from scratch the legs looks really off". So: the crossed-out bolt, on turrets and floodlights (built on `epic-15-choices-3`); the Stalker's legs are drawn again from scratch, three takes, for the blow and the run together, and shown before anything is built.

Choice 38 (15.8, 2026-12-25, for the designer at the end): in a corner of the map there is no room for the tied pair to spread, so there they walk straight at you and bite like Walkers, and the line doesn't hit. Without it a player in a corner was never touched by them. 

24B and 27B are in the main version since 2026-12-25 (PR #97, reviewed: 24B clean, 27B two picture fixes, narrow re-review clean).

Choice 39 (icon, 2026-12-25, for the designer at the end): the crossed-out bolt sits lower than on the picked still, on its own machine's top edge. With two turrets stacked it was drawn on the upper one, which still worked. Next number: 40.

The Stalker's legs, round 2 (2026-12-25): takes C (lunge) and D (upright run, recommended), playing live on the page of page 3 (same link, sources in `docs/art/new-zombies/review-4/`; drawings on branch `epic-15-legs`). The back and gown are shorter in both. Waiting for the pick.

**The designer's pick for the Stalker's legs, 2026-12-25:** "35D": the upright run, with the shorter back and gown, built on `epic-15-legs`. The standing, near and death pictures get the same body and are shown to the designer.

The crossed-out bolt (36B, 37A, choice 39) is in the main version since 2026-12-25 (PR #98, light review and narrow re-review clean).

15.8 part A, the rope pair, is in the main version since 2026-12-25 (PR #96): full review, two narrow re-review rounds; the last one-line fix (d6c30600, no shivering near a corner) read by the main session, its test fails without the line. Part B (owner and dog) is on `story-15-8b`; the story stays in progress until it is in.

**The Stalker's legs (35D) are in, 2026-12-25:** PR #100, light review by a fresh agent (no bug in play), its two lows checked by the main session. The standing, near, falling and dead pictures have the same shorter back and gown; the designer was shown them before and after (sheet 443) and hasn't answered yet. The run steps from picture to picture without fades (a fade showed four legs): look at it on a phone in the final test.

**15.8 part B, the owner and the dog, is in the main version, 2026-12-25** (PR #102): full review, two narrow re-review rounds, the last one clean. With it all eight stories of Epic 15 are built. For the designer at the end:

- Choice 40: the dog growls 1 s after you see the pair, then every 4 to 5.5 s while both live.
- Choice 41: the dog has its own howl; its owner gone berserk uses the same cry as the rope pair.
- Choice 42: the dog turns slowly while it walks (about 57 degrees per 0.3 m) and within 0.15 s to the nearest player when its owner dies.
- Small, not asked one by one: the dog is drawn under people, the torn end has the collar's hook, the leash is in the hand on the partner's side and changes hands at most every 0.5 s.

Next number: 43.

**Page 4, the last six choices** (38 to 42, and 43: the Stalker's standing, near, falling and dead pictures), sent 2026-12-25: https://claude.ai/artifact/VuNHSExPawHb64E9atnue5 (source `docs/art/new-zombies/review-5/`). Recommended: A everywhere. Waiting for the answer; next number: 44.

**The designer's answer to page 4, 2026-12-25:** "38A, 40A, 41A, 42A, 39A, 43A": all six stay as built, the Stalker's four pictures too. With that every choice of Epic 15 is reviewed and the epic is done.
