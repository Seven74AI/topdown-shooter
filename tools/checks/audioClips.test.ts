import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

/** Story 9.8 (AC 6, 8, 9): the shipped sound clips: credited, within budget, listed in the audio spec. */
const CLIP_IDS = readdirSync(resolve(import.meta.dirname, "../../apps/client/src/audio/clips")).filter((f) => f.endsWith(".mp3")).map((f) => f.slice(0, -4));

describe("the shipped clips (AC 6, 8, 9)", () => {
  const dir = resolve(import.meta.dirname, "../../apps/client/src/audio/clips");
  const credits = JSON.parse(readFileSync(resolve(dir, "clips.json"), "utf8")) as Record<string, { freesoundId: number; name: string; author: string; license: string; url: string; bytes: number }>;
  it("every clip is credited (Freesound id, name, author, CC0 1.0, URL) and its size matches the file", () => {
    expect(Object.keys(credits).sort()).toEqual([...CLIP_IDS].sort());
    for (const [id, c] of Object.entries(credits)) {
      expect(c.license, id).toBe("CC0 1.0");
      expect(c.url, id).toMatch(/^https:\/\/freesound\.org\/people\/.+\/sounds\/\d+\/$/);
      expect(c.url, id).toContain(`/sounds/${c.freesoundId}/`);
      expect(c.name.length && c.author.length, id).toBeTruthy();
      expect(statSync(resolve(dir, `${id}.mp3`)).size, id).toBe(c.bytes);
    }
  });
  it("Story 9.8 + 9.9 + 9.10 stay within 3 MB of clips together", () => {
    const total = Object.values(credits).reduce((s, c) => s + c.bytes, 0);
    expect(total).toBeLessThanOrEqual(3 * 1024 * 1024);
  });
  it("the docs list every clip (docs/audio/audio-spec.md)", () => {
    const spec = readFileSync(resolve(import.meta.dirname, "../../docs/audio/audio-spec.md"), "utf8");
    for (const [id, c] of Object.entries(credits)) {
      expect(spec, id).toContain(`\`${id}\``);
      expect(spec, id).toContain(c.url);
    }
  });
});
