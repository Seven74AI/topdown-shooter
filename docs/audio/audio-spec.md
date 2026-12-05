# Audio spec

The game's sound: buses, what plays where, and every recording with its source. This is the audio half of Story 9.1
(the art half is `docs/art/asset-spec.md`). Decisions: `docs/audio/audio-decisions.md`.

## Buses (Story 9.8)

One shared `AudioContext` (created on the first gesture), one master, three buses (`apps/client/src/audio/buses.ts`).
Every sound connects to exactly one bus (`busRouting.test.ts`). Each bus follows its Settings volume (0–100 %) at start
and within 100 ms of a change.

| Bus | Level at 100 % | Setting | What plays on it |
| --- | --- | --- | --- |
| Music | 0.25 | Music volume | the Behemoth's boss loop (Story 6.5); Story 9.9's adaptive music later |
| SFX | 0.25 | Effects volume | every cue in `placeholderSfx.ts` (weapons, zombies, events, buildings, UI pings), the Chainsaw rev, the flame loop, the car-alarm loop |
| Ambience | 0.16 | Ambience volume | the stage ambience and the rain beds (`ambience.ts`) |

## Ambience (Story 9.8)

One loop per decay stage, crossfading over 3 s when the stage changes, made of the picked CC0 recordings (R1), layered and
low-passed darker as the city decays. The rain bed is a second voice that crossfades with it.

| Loop | Stage | Recordings (gain) | Low-pass | Rain bed |
| --- | --- | --- | --- | --- |
| evening | 1 | `amb_evening` (1) | 9 kHz | drizzle |
| panic | 2 | `amb_panic` (1) + `amb_evening` (0.3) | 7 kHz | drizzle |
| breakdown | 3 | `amb_breakdown` (1) + `amb_panic` (0.25) | 6 kHz | heavy |
| ruins | 4 | `amb_ruins` (1) | 4.5 kHz | heavy |
| collapse | 5 | `amb_collapse` (1) | 3 kHz | heavy |
| collapse_ash | 5, ash style | `amb_embers` (0.8) + `amb_collapse` (0.6) | 3.5 kHz | none |

Clip voices play at ×2.1 (the recordings are normalized to −20 dB RMS; this matches the level heard on the R1 page).

**Fallback.** The procedural loops of Stories 4.6–6.4 (+ 9.8's procedural Breakdown: heavy rain, a burning car, a far
siren) start first and stay the fallback: a recording that is missing, late or fails to decode never gives silence. When
the recordings arrive, the player moves onto them once with the 3 s crossfade. A failed rain bed is simply absent.

## Loading and size

The clips are MP3 mono 44.1 kHz (one format Safari decodes), hashed static assets imported with `?url`
(`apps/client/src/audio/clips/`). Nothing preloads them: they are fetched and decoded once, after the game starts
(`clipLoader.ts`), so they are outside the first-load budget (Story 10.4). Budget: Stories 9.8 + 9.10 together ≤ 3 MB
(`tools/checks/audioClips.test.ts`). Built offline by `tools/audio/clips.py` from the Freesound HQ previews, cut exactly as on the R1
proposal page (`docs/audio/proposals/`).

Story 9.8 clips: 8 files, 943 KB.

## Recordings (credits)

All recordings are Creative Commons 0 (public domain dedication: any use, no attribution required); we credit them anyway.
Source: Freesound (freesound.org).

| Clip | Used for | Bus | Freesound recording | Author | Licence | File |
| --- | --- | --- | --- | --- | --- | --- |
| `amb_evening` | Stage 1 Evening loop; also under Panic at 0.3 | ambience | [332783](https://freesound.org/people/be_a_hero_not_a_patriot/sounds/332783/) city ambience, pedestrian subway, outside, night, distant traffic, trains and railway station announcements - Stereo preview.wav | be_a_hero_not_a_patriot | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `amb_panic` | Stage 2 Panic loop; also under Breakdown at 0.25 | ambience | [658724](https://freesound.org/people/tlabrant1/sounds/658724/) Sirens.wav | tlabrant1 | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `amb_breakdown` | Stage 3 Breakdown loop (new in 9.8) | ambience | [563765](https://freesound.org/people/florianreichelt/sounds/563765/) Fire Auto - car on fire | florianreichelt | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `amb_ruins` | Stage 4 Ruins loop | ambience | [113174](https://freesound.org/people/Fasolt/sounds/113174/) wind_howling_02.wav | Fasolt | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `amb_collapse` | Stage 5 Collapse loop; under the embers in the ash style at 0.6 | ambience | [112296](https://freesound.org/people/slugzilla/sounds/112296/) desertwind1FINAL.wav | slugzilla | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `amb_embers` | Stage 5 Collapse ash style (embers at 0.8, no rain) | ambience | [484338](https://freesound.org/people/BonnyOrbit/sounds/484338/) Fireplace crackling wood little flame.wav | BonnyOrbit | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `rain_drizzle` | Rain bed, stages 1–2 (gain 0.3) | ambience | [380651](https://freesound.org/people/BonnyOrbit/sounds/380651/) Light rain on street.wav | BonnyOrbit | CC0 1.0 | 12 s, 80 kbps, 118 KB |
| `rain_heavy` | Rain bed, stages 3–5, none for ash (gain 0.55) | ambience | [200272](https://freesound.org/people/jmbphilmes/sounds/200272/) Rain heavy 2 (rural) | jmbphilmes | CC0 1.0 | 12 s, 80 kbps, 118 KB |

Story 9.10 adds the weapon, zombie, Behemoth and event recordings here.
