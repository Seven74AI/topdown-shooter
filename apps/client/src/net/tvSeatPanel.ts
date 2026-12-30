/**
 * Story 17.4: what a TV seat's panel shows (its shop, the building it stands by, its menu) as a plain list of rows, and
 * the focus host that lets 17.2's `FocusScope` run on it. One list per seat, top to bottom (B2): readable at a quarter
 * of the screen's width, and the ring's place is a row's key, so it survives every redraw and works without a DOM
 * (the real-server tests drive four seats' panels in one process).
 *
 * While a purchase waits for its answer the rows stay where they are (the ring must not jump to Close); a press then
 * does nothing (`TvSeatRun.activate`).
 *
 * Pure. Row lists are built only when their source changed (the shop's state object, the building panel's `rev`).
 */
import { romanLevel, titleCase } from "@topdown/shared";
import type { FocusHost } from "../input/focusScope";
import type { NavRect } from "../input/focusNav";
import { SHOP_TEXT, cardViews, consumableRows, offerCurrent, replaceWarning, upgradeRows, type ShopState } from "../ui/shopStore";
import type { ActView } from "./tvSeatBuild";

export type SeatPanelKind = "" | "shop" | "act" | "menu";

export interface PanelRow {
  /** What a press on it means (`TvSeatRun.activate`), and how the ring finds it again. */
  readonly key: string;
  readonly label: string;
  /** The price, or a state word ("Sold", "Max"). */
  readonly right: string;
  /** It can't be pressed now (the ring skips it). */
  readonly off: boolean;
  /** "" | "sel" (a card picked: A again buys) | "short" (more than my money) | "gone" (sold, owned, full). */
  readonly tone: "" | "sel" | "short" | "gone";
  /** The line under the list while the ring is on it ("" none). */
  readonly detail: string;
  /** A heading above this row ("" none). */
  readonly head: string;
}

/** A seat's panel as the screen draws it (a new object on every change). */
export interface SeatPanelView {
  readonly kind: Exclude<SeatPanelKind, "">;
  /** The layer's name: the ring remembers its place per layer. */
  readonly layer: string;
  readonly title: string;
  /** My money (−1: not shown). */
  readonly wallet: number;
  readonly rows: readonly PanelRow[];
  /** The answer line ("Bought Shotgun", "Buying…"), and whether it is a refusal. */
  readonly status: string;
  readonly refused: boolean;
  /** The row the ring starts on (its key; "" = the top one). */
  readonly first: string;
  /** The safe line: where the ring goes when its own row is gone under it (bought, sold, repaired). Never off. */
  readonly safe: string;
}

const price = (n: number): string => (n === 0 ? SHOP_TEXT.free : `$${n}`);
const row = (key: string, label: string, right = "", off = false, tone: PanelRow["tone"] = "", detail = "", head = ""): PanelRow => ({ key, label, right, off, tone, detail, head });

export const PANEL_TEXT = {
  close: "Close",
  cancel: "Cancel",
  reroll: "Reroll",
  cards: "Cards",
  building: "Building",
  menu: "Menu",
  leaveAsk: "Leave the game?",
} as const;

function weaponNameOf(s: ShopState, id: string): string {
  return s.catalog.find((c) => c.id === id)?.name ?? (id === "pistol" ? "Pistol" : titleCase(id));
}

/** The seat's shop as one list (B2). */
export function shopPanel(s: ShopState): SeatPanelView {
  const busy = s.pending !== null;
  const status = s.pending === "reroll" ? SHOP_TEXT.rerolling : busy ? SHOP_TEXT.waiting : s.message;
  if (s.choosing !== null) {
    // "Replace which weapon?": the ring starts on Cancel (an A meant for the card replaces nothing)
    const rows: PanelRow[] = [row("cancel", PANEL_TEXT.cancel)];
    for (const slot of [0, 1] as const) {
      const lvl = s.levels[slot] > 1 ? ` ${romanLevel(s.levels[slot])}` : "";
      rows.push(row(`slot:${slot}`, `${weaponNameOf(s, s.slots[slot] ?? "")}${lvl}`, "", false, "", replaceWarning(s, slot) || SHOP_TEXT.lost));
    }
    return { kind: "shop", layer: "shop:choose", title: `${SHOP_TEXT.replace} (${weaponNameOf(s, s.choosing)})`, wallet: s.wallet, rows, status, refused: s.refused, first: "cancel", safe: "cancel" };
  }
  const rows: PanelRow[] = [];
  const current = offerCurrent(s);
  const cards = cardViews(s);
  if (!current) rows.push(row("loading", SHOP_TEXT.loading, "", true, "", "", PANEL_TEXT.cards));
  for (const c of cards) {
    if (c.item === "") continue;
    const right = c.sold ? SHOP_TEXT.sold : c.owned ? SHOP_TEXT.owned : c.selected ? SHOP_TEXT.buyFor(c.price) : price(c.price);
    const tone: PanelRow["tone"] = c.sold || c.owned ? "gone" : c.selected ? "sel" : c.short ? "short" : "";
    let detail = c.borrowedFrom !== "" ? `From ${c.borrowedFrom}` : "";
    if (c.short) detail = detail === "" ? SHOP_TEXT.tooDear : `${detail} · ${SHOP_TEXT.tooDear}`;
    if (c.stat !== "") detail = detail === "" ? c.stat : `${detail} · ${c.stat}`;
    rows.push(row(`card:${c.index}`, c.name, right, c.sold || c.owned, tone, detail, rows.length === 0 ? PANEL_TEXT.cards : ""));
  }
  const rerollPrice = current && s.offer ? s.offer.rerollPrice : 0;
  rows.push(row("reroll", PANEL_TEXT.reroll, price(rerollPrice), !(current && s.offer !== null && s.offer.canReroll), rerollPrice > s.wallet ? "short" : ""));
  const ups = upgradeRows(s);
  ups.forEach((u, i) => {
    const max = u.price === null;
    rows.push(row(`up:${u.weapon}`, `${weaponNameOf(s, u.weapon)} ${romanLevel(u.level)}${max ? "" : ` → ${romanLevel(u.level + 1)}`}`, max ? SHOP_TEXT.max : price(u.price as number), max, max ? "gone" : (u.price as number) > s.wallet ? "short" : "", "", i === 0 ? SHOP_TEXT.upgrades : ""));
  });
  consumableRows(s).forEach((r, i) => {
    rows.push(row(`item:${r.id}`, `${r.name} ×${r.pack}`, r.full ? SHOP_TEXT.full : price(r.price), r.full, r.full ? "gone" : r.short ? "short" : "", r.note, i === 0 ? SHOP_TEXT.consumables : ""));
  });
  rows.push(row("close", PANEL_TEXT.close));
  // before my offer is here the list has no cards: its own layer, so the ring starts on the first card once they are
  return { kind: "shop", layer: current ? "shop" : "shop:wait", title: SHOP_TEXT.title, wallet: s.wallet, rows, status, refused: s.refused, first: "", safe: "close" };
}

/** The panel of the building a seat stands by (B6). */
export function actPanel(v: ActView, wallet: number): SeatPanelView {
  const rows: PanelRow[] = v.buttons.map((b) => row(b.id, b.label, b.price, b.off));
  rows.push(row("close", PANEL_TEXT.close));
  // review M1: the ring starts on Repair when it can be pressed, else on Close: never on Sell or Upgrade.
  // review M2: each building is its own layer, so ▼ to the next building starts on that rule again.
  const repair = v.buttons.find((b) => b.id === "repair");
  return { kind: "act", layer: `act:${v.id}`, title: v.title || PANEL_TEXT.building, wallet, rows, status: "", refused: false, first: repair && !repair.off ? "repair" : "close", safe: "close" };
}

/** The seat's in-run menu (B14); `confirm`: "Leave the game" asks once, the safe line first. */
export function menuPanel(items: readonly string[], confirm: boolean, safe: string = items[0] ?? ""): SeatPanelView {
  return { kind: "menu", layer: confirm ? "menu:confirm" : "menu", title: confirm ? PANEL_TEXT.leaveAsk : PANEL_TEXT.menu, wallet: -1, rows: items.map((label) => row(label, label)), status: "", refused: false, first: safe, safe };
}

/**
 * 17.2's focus on a seat's panel: the controls are the rows that can be pressed, one under the other. The scope keeps
 * the ring on the same row through redraws (by key) and gives a layer under another its place back. When the ringed
 * row is gone under the ring (bought, sold), `TvSeatRun` puts the ring on the view's `safe` row (the scope alone would
 * take the nearest row: the next card, one more A from being bought).
 */
export class SeatPanelHost implements FocusHost<string> {
  view: SeatPanelView | null = null;
  /** The ringed row's key ("" none); a change is told through `onRing`. */
  ring = "";

  constructor(
    private readonly onActivate: (key: string) => void,
    private readonly onBack: () => void,
    private readonly onRing: () => void,
  ) {}

  layer(): string {
    return this.view?.layer ?? "";
  }
  collect(out: string[]): number {
    const rows = this.view?.rows;
    if (!rows) return 0;
    for (let i = 0; i < rows.length; i++) if (!(rows[i] as PanelRow).off) out.push((rows[i] as PanelRow).key);
    return out.length;
  }
  private indexOf(key: string): number {
    const rows = this.view?.rows;
    if (rows) for (let i = 0; i < rows.length; i++) if ((rows[i] as PanelRow).key === key) return i;
    return -1;
  }
  rect(item: string, out: NavRect): void {
    out.x = 0;
    out.y = this.indexOf(item) * 10;
    out.w = 10;
    out.h = 8;
  }
  key(item: string): string {
    return item;
  }
  alive(item: string): boolean {
    const i = this.indexOf(item);
    return i >= 0 && !((this.view as SeatPanelView).rows[i] as PanelRow).off;
  }
  isDefault(item: string): boolean {
    return this.view !== null && this.view.first === item;
  }
  mark(item: string, on: boolean): void {
    const ring = on ? item : this.ring === item ? "" : this.ring;
    if (ring === this.ring) return;
    this.ring = ring;
    this.onRing();
  }
  activate(item: string): void {
    this.onActivate(item);
  }
  adjust(): boolean {
    return false;
  }
  back(): void {
    this.onBack();
  }
}
