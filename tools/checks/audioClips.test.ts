import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

/** Story 9.8 (AC 6, 8, 9): the shipped sound clips: credited, within budget, listed in the audio spec. */
const CLIP_IDS = readdirSync(resolve(import.meta.dirname, "../../apps/client/src/audio/clips")).filter((f) => f.endsWith(".mp3")).map((f) => f.slice(0, -4));

interface Credit { freesoundId: number; name: string; author: string; license: string; url: string }

describe("the shipped clips (AC 6, 8, 9)", () => {
  const dir = resolve(import.meta.dirname, "../../apps/client/src/audio/clips");
  const credits = JSON.parse(readFileSync(resolve(dir, "clips.json"), "utf8")) as Record<string, Credit & { bytes: number; mixedWith?: Credit[] }>;
  it("every clip is credited (Freesound id, name, author, CC0 1.0, URL) and its size matches the file", () => {
    expect(Object.keys(credits).sort()).toEqual([...CLIP_IDS].sort());
    for (const [id, c] of Object.entries(credits)) {
      for (const s of [c, ...(c.mixedWith ?? [])]) { // Epic 14: some clips are mixed from several recordings
        expect(s.license, id).toBe("CC0 1.0");
        expect(s.url, id).toMatch(/^https:\/\/freesound\.org\/people\/.+\/sounds\/\d+\/$/);
        expect(s.url, id).toContain(`/sounds/${s.freesoundId}/`);
        expect(s.name.length && s.author.length, id).toBeTruthy();
      }
      expect(statSync(resolve(dir, `${id}.mp3`)).size, id).toBe(c.bytes);
    }
  });
  it("Story 9.8 + 9.9 + 9.10 + Epic 14 stay within 3 MB of clips together", () => {
    const total = Object.values(credits).reduce((s, c) => s + c.bytes, 0);
    expect(total).toBeLessThanOrEqual(3 * 1024 * 1024);
  });
  it("the docs list every clip (docs/audio/audio-spec.md)", () => {
    const spec = readFileSync(resolve(import.meta.dirname, "../../docs/audio/audio-spec.md"), "utf8");
    for (const [id, c] of Object.entries(credits)) {
      expect(spec, id).toContain(`\`${id}\``);
      for (const s of [c, ...(c.mixedWith ?? [])]) expect(spec, id).toContain(s.url);
    }
  });
});
