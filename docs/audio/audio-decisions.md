# Audio decisions (Epic 9: 9.8 ambience, 9.9 music, 9.10 weapon and zombie sounds)

Designer picks for sound, newest last. Proposal pages live under `docs/audio/proposals/`.

- **Sound page v1, procedural takes** (2026-11-29; claude.ai/artifact/Ljb63Lrn4L2fKkZhTfZw8f, `docs/audio/proposals/sounds.html`):
  AM1–AM3 + RN1/RN2 ambience, WS1/WS2 weapons, ZS1/ZS2 zombies, all synthesized in code. **Kept as the sound-test
  reference page** (designer: "keep the sounds you made for sound tests"). No pick made from it.
- **R1: real recordings, shaped in code** (designer 2026-11-29, "R1", after "can't you find ways to generate more realistic
  sounds?"). Sound may use free real recordings that allow any use (CC0 / public domain, or royalty-free bundles such as
  Sonniss GDC), each credited in the audio spec with its source, author and licence; the game code varies them (pitch,
  layering, distance, stage filters and echo) so repeats never sound identical. Visuals stay drawn in code. Budget: about
  1–3 MB of sound files (Opus/OGG with an MP3 fallback for Safari if needed), loaded after the game starts, outside the
  first-load budget. Source of record: Freesound's CC0 search (API key saved on the cloud environment for freesound.org,
  2026-11-29), OpenGameArt CC0.
- **iPhone silent switch** (designer 2026-11-29, "Fix the silent switch now, before game night"): game sound must play with
  the ring/silent switch on → Story 9.8a.
