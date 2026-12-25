# Net protocol log

One row per `NET_PROTOCOL_VERSION` bump (`packages/shared/src/net/messages.ts`). **Rule NR-3** (AGENTS.md §7, 2026-11-28): the story that bumps the version adds its row here in the same PR.

Why the log exists: the iOS app (Epic 13) can't be reloaded the way a browser tab can, and an App Store update takes 1–3 days to pass Apple's review. Story 13.5 builds a window of supported versions from this log. Epic 13 starts only after **14 days with no bump**.

"Old client OK?" asks whether a client one version older could still have played against this server if the server had kept the old path. **No** means the change can't be made compatible cheaply.

| Version | Story | Merged | What changed | Old client OK? |
| --- | --- | --- | --- | --- |
| 1 | — | before 2026-11-25 | No version sent in the join (implicit) | — |
| 2 | 8.10 | 2026-11-25 | Delta horde stream (keyframes + deltas) | No (binary horde format) |
| 3 | 8.11 | 2026-11-25 | Binary input (`BYTES.INPUT`, `net/input.ts`) | Possible (server could keep the JSON input path) |
| 4 | 8.13 | 2026-11-26 | Tick ack in the binary input | Possible (the ack is optional for the horde skip) |
| 5 | 12.2 | 2026-11-26/27 | `extract` phase, `boarded` / `liftedAtTick`, extraction events (X6) | No (new run phase in the room state) |
| 6 | 10.12 | 2026-11-27 | `admin.cheat` message (B5) | Yes (only admins send it) |
| 7 | 11.7 | 2026-12-23 | `cityVersion` in the join, `lobby.city` / `lobby.city_refused`, `cityCode` / `citySeed` / `cityVersion` in the room state | Yes on Downtown, no on a Random city (it would walk through walls) |
| 8 | 14.1 to 14.6 | merged 2026-12-24 (PR #86) | `twist` and `bountyZombie` in the room state; money reason `bounty`; the `lobby.difficulty` message, `difficulty` and `difficultyOpen` in the room state; in the horde record two zombie types (6 Screamer, 7 Riot zombie), bit 3 of the type nibble = sped up by a scream (types are bits 0–2 now: a ninth type needs a wider record), state 7 = screaming, and while a Screamer warns or screams its heading byte is the ticks since that began (+ 128 while it screams as one of the last zombies); events 140 `screamer.warned`, 141 `screamer.screamed`, 142 `zombie.shot_blocked`; the nested `objective` record in the room state (14.5: prop and look, sent from the build phase before its wave, then state, place, progress, solid boxes, the Radio's crate), events 150 `objective.changed`, 151 `objective.drop`; the building type `smart_turret` (last in the type order; 14.6) and an optional fourth element `1` in event 23 `turret.fired` = its first shot at a new target | No (14.3 / 14.4): it reads a sped-up zombie as an unknown type and has no drawing for types 6 and 7. The 14.1 / 14.2 part alone: yes, without the fog, the mark or the bounty line. The 14.5 part alone: no (it doesn't know the prop's solid boxes, so its survivor rubber-bands on them). The 14.6 part alone: no (it has no building of that type) |
| 9 | 15.1 | 2026-12-24 | The horde record is 9 bytes: its last field, type and state, is a u16 (bits 0–4 the type, 5–9 the state, 10 burning, 11 sped up; 32 types and 32 states fit), and a type / state change in a delta carries 2 bytes; the nested `cast` record in the room state (`coming`: the new zombie whose card is due) | No (binary horde format) |
| 10 | 15.2 | 2026-12-24 | In the horde record a ninth type (8 Sleeper) and two states (8 lying, 9 getting up); the nested `cast` record also has `types` (which cast zombies the run has, a bit per type, for their pictures) and `bodies` (the places where a body lies, a bit per place, Sleepers included; the places come from the map and `runSeed`) | No: it has no drawing for type 8 and would draw a lying Sleeper as a standing zombie |
| 11 | 15.3 | 2026-12-24 | In the horde record a tenth type (9 Looter) and two states (10 running away, 11 stealing); events 160 `looter.stole`, 161 `looter.escaped`, 162 `looter.returned`; money reason `returned`; the nested `cast` record also has `looterLeft` (seconds until a running Looter is gone) and `looterBag` (dollars in its bag) | No: it has no drawing for type 9 and would not know the money reason |
| 12 | 15.4 | 2026-12-25 | In the horde record an eleventh type (10 Stalker), two states (12 frozen, 13 frozen with its hands up) and bit 12 = it stands frozen as one of the last zombies (its red mark stays); a Stalker is in every phone's frames, however far away | No: it has no drawing for type 10 |
| 13 | 15.5 | 2026-12-25 | In the horde record a twelfth type (11 Firefighter); events 170 `fire.doused`, 171 `molotov.doused`, and 172 `molotov.burning` (every molotov fire that burns, sent to one phone when it joins or comes back); `firesOut` can change in the middle of a wave | No: it has no drawing for type 10 |
| 14 | 15.6 | 2026-12-25 | In the horde record a thirteenth type (12 Lineman); `off` on every building in the room state (a Lineman switched this turret or floodlight off); events 175 `machine.off`, 176 `machine.on` (the flash) | No: it has no drawing for type 12 and would show turrets that don't shoot as working |

Next free number: **15**. **Last bump: Story 15.6** (its merge restarts the 14-day gate).
