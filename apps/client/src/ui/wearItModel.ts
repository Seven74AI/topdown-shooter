/**
 * Story 7.13 (7.11 D8): the Results "Wear it" button on a new item's row. Pure rules (tested); the call and its
 * state are `net/wearItStore.ts`, the button is drawn by `ResultsScreen.tsx › RunRewardsCard`.
 *
 * W1: only my own rows that name a part — "New item: …" (7.11) and "Found in wave N: …" (7.12) — and only when the
 * run's rewards were saved (the part is in my bank). Never on a teammate's find, the Collector line, the lost-bag
 * line, practice solo or an unsaved run (a guest without a bank).
 * W2: a part already in my look shows "Wearing" (two new parts in one slot: wearing one frees the other).
 * W4: the new look is my current look with only that slot replaced (colours kept); the server checks ownership.
 */
import { COSMETIC_SLOTS, catalogueParts, decodeLook, encodeLook, type CosmeticSlot } from "@topdown/shared";
import type { RewardsState, ItemRow } from "./rewardsModel";

export const WEAR_TEXT = {
  wear: "Wear it",
  wearing: "Wearing",
  working: "…",
  failed: "Couldn't save · try in the editor",
} as const;

const CATALOGUE = catalogueParts();

/** The slot and id of a part key (`slot:id`), or null for anything that isn't a catalogue part. */
export function splitPartKey(key: string | null): { slot: CosmeticSlot; id: string } | null {
  if (key === null || !CATALOGUE.has(key)) return null;
  const i = key.indexOf(":");
  const slot = key.slice(0, i);
  if (!(COSMETIC_SLOTS as readonly string[]).includes(slot)) return null;
  return { slot: slot as CosmeticSlot, id: key.slice(i + 1) };
}

/** W1: does this row get a Wear it button? */
export function canWear(row: Pick<ItemRow, "kind" | "key">, state: RewardsState): boolean {
  return state === "saved" && (row.kind === "new" || row.kind === "found") && splitPartKey(row.key) !== null;
}

/** W2: is the part already in this look code (undefined / null = the default look)? */
export function isWorn(look: string | null | undefined, key: string): boolean {
  const p = splitPartKey(key);
  if (!p) return false;
  return decodeLook(look ?? null, CATALOGUE).look[p.slot] === p.id;
}

/** W4: the look code with the part put on (every other slot and the colours as they were). Null for a non-part key. */
export function withPart(look: string | null | undefined, key: string): string | null {
  const p = splitPartKey(key);
  if (!p) return null;
  const base = decodeLook(look ?? null, CATALOGUE).look;
  return encodeLook({ ...base, [p.slot]: p.id });
}

/** The button's label and whether it can be tapped. */
export function wearButton(s: { worn: boolean; busy: boolean }): { label: string; disabled: boolean } {
  if (s.worn) return { label: WEAR_TEXT.wearing, disabled: true };
  if (s.busy) return { label: WEAR_TEXT.working, disabled: true };
  return { label: WEAR_TEXT.wear, disabled: false };
}
