import { allGear, cardCatalog, loadBalance, type ShopOfferView } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { FocusScope, type NavInput } from "../input/focusScope";
import { NAV_DOWN, NAV_NONE, NAV_UP } from "../input/focusNav";
import { CLOSED_SHOP, shopStep, type ShopInput, type ShopState } from "../ui/shopStore";
import { PANEL_TEXT, SeatPanelHost, actPanel, menuPanel, shopPanel } from "./tvSeatPanel";

const balance = loadBalance();
const catalog = cardCatalog(balance);
const cardPrices: Record<string, number> = Object.fromEntries(catalog.map((c) => [c.id, c.basePrice]));
const offer = (cards: string[], sold = 0, rev = 0): ShopOfferView => ({ build: 0, rev, cards: [...cards, ...Array.from({ length: 6 - cards.length }, () => "")], sold, rerollPrice: 20, canReroll: true, borrowed: 0, lender: 255, lenderName: "" });
function run(from: ShopState, ...inputs: ShopInput[]): ShopState {
  let s = from;
  for (const i of inputs) s = shopStep(s, i).state;
  return s;
}
const opened = (slots: readonly [string, string | null] = ["pistol", null], wallet = 250, o = offer(["smg", "machete", "shotgun"])): ShopState =>
  run(CLOSED_SHOP, { type: "open", catalog, cardPrices, cardStats: { smg: "8 dmg · 12/s" }, gear: allGear(balance) }, { type: "sync", wallet, slots, gearMask: 0 }, { type: "offer", offer: o, build: 0 });

/** A seat's focus over its panel, as `tvSeatRun.ts` wires it. */
function seatFocus() {
  const pressed: string[] = [];
  let backs = 0;
  const host = new SeatPanelHost(
    (key) => pressed.push(key),
    () => backs++,
    () => undefined,
  );
  const scope = new FocusScope<string>(host, 0);
  scope.setShown(true);
  const nav: NavInput = { dir: NAV_NONE, confirm: false, back: false };
  const step = (dir = NAV_NONE, confirm = false, back = false): void => {
    scope.sync();
    nav.dir = dir;
    nav.confirm = confirm;
    nav.back = back;
    scope.frame(nav);
  };
  return { host, scope, pressed, step, backs: () => backs };
}

describe("Story 17.4: a TV seat's panel", () => {
  it("the shop is one list: the cards with their prices, Reroll, then Close last; what can't be pressed is off", () => {
    const v = shopPanel(opened(["pistol", null], 160));
    expect(v).toMatchObject({ kind: "shop", layer: "shop", wallet: 160, first: "", safe: "close" });
    expect(v.rows.slice(0, 4).map((r) => [r.key, r.label, r.right, r.tone, r.off])).toEqual([
      ["card:0", "SMG", "$200", "short", false],
      ["card:1", "Machete", "$150", "", false],
      ["card:2", "Shotgun", "$250", "short", false],
      ["reroll", PANEL_TEXT.reroll, "$20", "", false],
    ]);
    expect(v.rows[0]!.head).toBe(PANEL_TEXT.cards);
    expect(v.rows[0]!.detail).toContain("8 dmg · 12/s");
    expect(v.rows[v.rows.length - 1]).toMatchObject({ key: "close", off: false });
    // a sold card stays in its place, off
    const sold = shopPanel(opened(["pistol", null], 250, offer(["smg", "machete", "shotgun"], 0b010)));
    expect(sold.rows[1]).toMatchObject({ key: "card:1", off: true, tone: "gone" });
  });

  it("a picked card says so (A again buys); while the answer is awaited the rows stay as they are", () => {
    const sel = run(opened(), { type: "card", card: 1 });
    expect(shopPanel(sel).rows[1]).toMatchObject({ tone: "sel", off: false });
    const pending = run(sel, { type: "card", card: 1 });
    expect(pending.pending).not.toBeNull();
    const v = shopPanel(pending);
    expect(v.status).not.toBe("");
    expect(v.rows.filter((r) => !r.off).map((r) => r.key)).toEqual(shopPanel(sel).rows.filter((r) => !r.off).map((r) => r.key)); // the ring has nowhere to jump
  });

  it("Replace which weapon? is its own layer and starts on Cancel", () => {
    const s = run(opened(["pistol", "machete"]), { type: "card", card: 0 }, { type: "card", card: 0 });
    expect(s.choosing).toBe("smg");
    const v = shopPanel(s);
    expect(v).toMatchObject({ layer: "shop:choose", first: "cancel", safe: "cancel" });
    expect(v.rows.map((r) => r.key)).toEqual(["cancel", "slot:0", "slot:1"]);
    const f = seatFocus();
    f.host.view = shopPanel(opened(["pistol", "machete"]));
    f.step();
    f.step(NAV_DOWN);
    expect(f.host.ring).toBe("card:2"); // (the Machete card is owned: stepped over)
    f.host.view = v; // the question appears under the ring
    f.step();
    expect(f.host.ring).toBe("cancel");
    f.step(NAV_NONE, true);
    expect(f.pressed).toEqual(["cancel"]);
  });

  it("the ring is a row's key: it stays on its row through redraws, skips rows that are off, and goes to a row that is there when its own is gone", () => {
    const f = seatFocus();
    f.host.view = shopPanel(opened());
    f.step();
    expect(f.host.ring).toBe("card:0"); // no first row named: the top one
    f.step(NAV_DOWN);
    f.step(NAV_DOWN);
    expect(f.host.ring).toBe("card:2");
    f.host.view = shopPanel(opened(["pistol", null], 999)); // my money changed: a new list, the same rows
    f.step();
    expect(f.host.ring).toBe("card:2");
    // card 2 is sold under the ring (someone borrowed it, a reroll): the ring is on a living row, never on nothing
    f.host.view = shopPanel(opened(["pistol", null], 999, offer(["smg", "machete", "shotgun"], 0b100)));
    f.step();
    expect(f.host.view.rows.some((r) => r.key === f.host.ring && !r.off)).toBe(true);
    expect(f.host.ring).not.toBe("card:2");
    // ▲ ▼ step over a row that is off
    f.host.view = shopPanel(opened(["pistol", null], 999, offer(["smg", "machete", "shotgun"], 0b010)));
    f.host.ring = "";
    const g = seatFocus();
    g.host.view = f.host.view;
    g.step();
    g.step(NAV_DOWN);
    expect(g.host.ring).toBe("card:2");
    g.step(NAV_UP);
    expect(g.host.ring).toBe("card:0");
    // a press on the ringed row, B is the panel's back
    g.step(NAV_NONE, true);
    g.step(NAV_NONE, false, true);
    expect(g.pressed).toEqual(["card:0"]);
    expect(g.backs()).toBe(1);
  });

  it("the building's panel and the menu: Close last; the menu's question starts on its safe line", () => {
    const act = actPanel({ id: 7, title: "Wood barricade", buttons: [{ id: "repair", label: "Repair", price: "$10", off: true }, { id: "sell", label: "Sell", price: "+$40", off: false }] }, 120);
    // review M1: the ring starts on Close when Repair is off (never on Sell), on Repair when it can be pressed; M2: a layer per building
    expect(act).toMatchObject({ kind: "act", layer: "act:7", title: "Wood barricade", wallet: 120, first: "close", safe: "close" });
    const hurt = actPanel({ id: 8, title: "Wood barricade", buttons: [{ id: "repair", label: "Repair", price: "$10", off: false }, { id: "upgrade", label: "Upgrade", price: "$50", off: false }, { id: "sell", label: "Sell", price: "+$40", off: false }] }, 120);
    expect(hurt).toMatchObject({ layer: "act:8", first: "repair", safe: "close" });
    const g = seatFocus();
    g.host.view = act;
    g.step();
    expect(g.host.ring).toBe("close");
    g.host.view = hurt; // ▼: the next building: its own first row, whatever the ring was on
    g.step();
    expect(g.host.ring).toBe("repair");
    expect(act.rows.map((r) => [r.key, r.off])).toEqual([["repair", true], ["sell", false], ["close", false]]);
    const menu = menuPanel(["Back to game", "Leave the game"], false);
    const ask = menuPanel(["Leave the game", "Stay in the game"], true, "Stay in the game"); // review M4: Stay is where Leave was
    expect([menu.layer, menu.first, ask.layer, ask.first, ask.title]).toEqual(["menu", "Back to game", "menu:confirm", "Stay in the game", PANEL_TEXT.leaveAsk]);
    const f = seatFocus();
    f.host.view = menu;
    f.step();
    f.step(NAV_DOWN);
    expect(f.host.ring).toBe("Leave the game");
    f.host.view = ask; // the same words one line lower would be under the ring: the question opens on Stay
    f.step();
    expect(f.host.ring).toBe("Stay in the game");
  });
});
