import { describe, expect, it } from "vitest";
import { MAX_DECAY_VARIANTS } from "../districtMap";
import { canonicalJson, fnv1a32 } from "../../core/hash";
import { CITY_CODE_ALPHABET, cityCode, parseCityCode } from "./cityCode";
import digests from "./cityDigests.json";
import { CITY_GENERATOR_VERSION, CITY_SEED_COUNT, generateCity } from "./generateCity";

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 4513);

describe("Story 11.1: a new city from a seed", () => {
  it("50 seeds build the committed digests (a change here needs a new CITY_GENERATOR_VERSION and fixture)", () => {
    expect(digests.generatorVersion).toBe(CITY_GENERATOR_VERSION);
    expect(Object.keys(digests.maps)).toHaveLength(50);
    for (const [seed, version] of Object.entries(digests.maps)) expect(generateCity(Number(seed))?.version ?? "none", `seed ${seed}`).toBe(version);
    expect(Object.values(digests.maps).filter((v) => v !== "none").length).toBeGreaterThan(30);
  });

  it("the same seed gives the same bytes, other seeds other cities; the version is the content's hash", () => {
    const seen = new Set<string>();
    let built = 0;
    for (const seed of SEEDS) {
      const a = generateCity(seed);
      const b = generateCity(seed);
      expect(canonicalJson(a)).toBe(canonicalJson(b));
      if (!a) continue;
      built++;
      seen.add(a.version);
      const { version, ...body } = a;
      expect(version).toBe(fnv1a32(canonicalJson(body)).toString(16).padStart(8, "0"));
      expect(Object.isFrozen(a) && Object.isFrozen(a.solids[0])).toBe(true);
    }
    expect(built).toBeGreaterThan(140);
    expect(seen.size).toBe(built);
  });

  it("70 × 70 m, on the 0.5 m lattice, inside the map, unique names, legal decay groups (the Tiled loader's rules)", () => {
    for (const seed of SEEDS) {
      const m = generateCity(seed);
      if (!m) continue;
      expect([m.name, m.widthM, m.heightM, m.stages.length]).toEqual(["random", 70, 70, 5]);
      const added = m.decay.filter((d) => d.action === "add" || d.action === "block");
      for (const b of [...m.solids, ...m.cover, ...added, ...m.stampedeLanes]) {
        for (const v of [b.minX, b.minY, b.maxX, b.maxY]) expect(Number.isInteger(v * 2) && v >= 0 && v <= 70, `${seed} ${b.name}`).toBe(true);
        expect(b.maxX > b.minX && b.maxY > b.minY).toBe(true);
      }
      const targets = [...m.solids, ...m.cover, ...added].map((b) => b.name);
      expect(new Set(targets).size).toBe(targets.length);
      for (const list of [m.decay, m.spawnPoints, m.eventSpots, m.stampedeLanes]) expect(new Set(list.map((o) => o.name)).size).toBe(list.length);
      for (const d of m.decay) if (d.action === "remove" || d.action === "ignite") expect(targets).toContain(d.target);
      expect(m.decayVariants.length).toBeLessThanOrEqual(MAX_DECAY_VARIANTS);
      for (const v of m.decayVariants) {
        const g = m.decayVariants.filter((o) => o.group === v.group);
        expect(g.every((o) => o.pick === v.pick && o.stage === v.stage)).toBe(true);
        expect(v.pick).toBeLessThan(g.length);
      }
      // No two standing boxes overlap.
      const boxes = [...m.solids, ...m.cover.filter((c) => c.minStage === 1)];
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!;
          const b = boxes[j]!;
          expect(a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY, `${seed}: ${a.name} on ${b.name}`).toBe(false);
        }
    }
  });

  it("the plans differ: crossings and pairs of T junctions, dead ends, one gas station with 2–4 pumps (Story 11.4)", () => {
    const tally = { crossing: 0, tees: 0, deadEnds: 0 };
    const pumps = new Set<number>();
    for (const seed of SEEDS) {
      const m = generateCity(seed);
      if (!m) continue;
      const [, , n, s] = m.bossEntries;
      if (n!.x === s!.x) tally.crossing++;
      else tally.tees++;
      if (m.solids.some((b) => b.name.startsWith("dead_end_"))) tally.deadEnds++;
      expect(m.solids.filter((b) => b.name === "gas_kiosk")).toHaveLength(1);
      expect(m.stages[0]!.filter((p) => p.kind === "canopy")).toHaveLength(1);
      expect(m.hazards.map((h) => [h.kind, h.minStage])).toEqual([["gas_leak", 2]]);
      pumps.add(m.solids.filter((b) => b.name.startsWith("gas_pump_")).length);
    }
    expect(Math.min(tally.crossing, tally.tees, tally.deadEnds)).toBeGreaterThan(20);
    expect([...pumps].sort()).toEqual([2, 3, 4]);
  });

  it("refuses another generator version or a seed outside the code space", () => {
    expect(() => generateCity(1, CITY_GENERATOR_VERSION + 1)).toThrow(/generator version/);
    for (const s of [-1, 0.5, CITY_SEED_COUNT]) expect(() => generateCity(s)).toThrow(/out of range/);
  });
});

describe("Story 11.7: city codes", () => {
  it("round-trips every kind of seed, in 5 unambiguous characters", () => {
    expect(CITY_SEED_COUNT).toBe(CITY_CODE_ALPHABET.length ** 4);
    for (const s of [0, 1, 30, 31, 923_520, ...SEEDS]) {
      const c = cityCode(s);
      expect(c).toMatch(/^[2-9A-HJKMNP-Z]{5}$/);
      expect(parseCityCode(` ${c.toLowerCase()} `)).toEqual({ ok: true, citySeed: s });
    }
  });
  it("tells a code of another generator from a typo", () => {
    expect(parseCityCode(cityCode(77, CITY_GENERATOR_VERSION + 1))).toEqual({ ok: false, reason: "old_version" });
    for (const t of ["", "K7QX", "K7QX0Z", "K7Q!3", "OOOO3"]) expect(parseCityCode(t)).toEqual({ ok: false, reason: "invalid" });
  });
});
