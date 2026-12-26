import { C2S, DOWNTOWN_MAP, MOVE_ERRORS, NEUTRAL_INPUT, REPAIR_ERRORS, S2C, SELL_ERRORS, UPGRADE_ERRORS, buildingStats, loadBalance, type PlaceError } from "@topdown/shared";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";
import type { MutablePlayerInput } from "../input/InputRouter";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSession } from "../net/session";
import { placementHintText } from "../scenes/blockText";
import { Placement, placeRefusalText, stepPlacement, type PlacementFrame, type PlacementHud } from "../scenes/placement";
import { buildBarItems, pickRefusalText } from "../scenes/buildBar";
import { moveRefusalText, repairRefusalText, sellRefusalText, upgradeRefusalText } from "../scenes/repairPanel";
import { NetSimHost } from "../sim/NetSimHost";
import { shopStore } from "../ui/shopStore";
import { voteStore } from "../ui/voteModel";
import { ControllerGame, type ControllerScreenState } from "./ControllerGame";
import { ControllerHost } from "./ControllerHost";
import { CONTROLLER_BUTTONS, buttonRect, type ControllerButton } from "./controllerLayout";

const balance = loadBalance();
const FRAME = 1000 / 60;
const WOOD = "wood_barricade";
const AT = { x: 24, y: 16 };

function room() {
  const me = fakePlayer(1, { ...AT, wallet: 5000, weapon1: "smg", ammo1: 20, level1: 1 });
  return { me, r: new FakeRoom(Object.assign(fakeState([fakePlayer(0, { x: 20, y: 16 }), me]), { phase: "build", wave: 3, buildTicksLeft: 900, tick: 100 })) };
}

const wood = (over = {}) => ({ type: WOOD, owner: "p1", gx: 50, gy: 32, rot: 0, hp: 200, trap: 0, ...over });

class Rig {
  readonly me;
  readonly room: FakeRoom;
  readonly host: ControllerHost;
  readonly game: ControllerGame;
  screen: ControllerScreenState | null = null;
  now = 1000;
  menu = false;
  up = true;
  menus = 0;
  /** Runs with each frame, before it. */
  also: (() => void) | null = null;
  constructor() {
    const { me, r } = room();
    this.me = me;
    this.room = r;
    const session = new NetSession(r, { playerId: "p1", slot: 1, tickRateHz: 20, controller: true } as never, () => {});
    this.host = new ControllerHost({ session, now: () => this.now, linkUp: () => this.up, balance, map: DOWNTOWN_MAP });
    this.game = new ControllerGame(this.host, balance, () => void this.menus++);
    this.game.resize(844, 390, { top: 0, right: 0, bottom: 0, left: 0 });
    onTestFinished(() => this.game.dispose());
    this.run(500);
  }
  frame(): void {
    this.now += FRAME;
    const tick = Math.floor(this.now / 50);
    if (tick !== this.room.state.tick) {
      this.room.state.tick = tick;
      this.room.patch();
    }
    this.also?.();
    this.screen = this.game.frame(this.now, FRAME / 1000, this.menu, this.up) ?? this.screen;
  }
  run(ms: number): void {
    for (let i = 0; i < Math.ceil(ms / FRAME); i++) this.frame();
  }
  tap(id: ControllerButton): void {
    expect(this.screen!.shown[id], id).toBe(true);
    const r = buttonRect(this.screen!.layout, id);
    this.game.pointerDown(9, r.x + r.w / 2, r.y + r.h / 2);
    this.game.pointerUp(9);
    this.run(50);
  }
  pick(type = WOOD): void {
    this.tap("build");
    this.game.pickBuilding(type);
    this.run(400);
    expect(this.game.build.carrying).toBe(true);
  }
  shownIds(): string[] {
    return CONTROLLER_BUTTONS.filter((id) => this.screen!.shown[id]);
  }
}
afterEach(() => voteStore.handle(null));

describe("what I carry (AC 4, 5)", () => {
  it("the controller's cell, rotation, colour and reason are the phone game's, frame by frame, over a sweep of places, facings and buildings", () => {
    const rig = new Rig();
    // the phone game: `NetSimHost` and `stepPlacement` as `GameScene.updatePlacement` runs them, with the same thumb
    const { me, r } = room();
    const phone = new NetSimHost({ balance, map: DOWNTOWN_MAP, session: new NetSession(r, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => {}), now: () => rig.now });
    onTestFinished(() => phone.dispose());
    const hud: PlacementHud = { placementActive: false, placementValid: false, placementLocked: false, placementHint: "", rotatePressed: false, confirmPressed: false, cancelPressed: false, placementPinned: false, dragDxPx: 0, dragDyPx: 0, dragged: false, chipPressed: false };
    const p = new Placement();
    const my = () => phone.world.players.get("p1")!;
    const thumb = { x: 0, y: 0 };
    rig.also = () => {
      if (r.state.tick !== rig.room.state.tick) {
        r.state.tick = rig.room.state.tick;
        r.patch();
      }
      if (!my()) return phone.update(FRAME / 1000);
      const input: MutablePlayerInput = { ...NEUTRAL_INPUT, moveX: thumb.x, moveY: thumb.y };
      const f: PlacementFrame = { can: true, wave: 3, x: my().x, y: my().y, ownerId: "p1", label: "L", refusal: (e) => placeRefusalText(e, balance), send: () => {}, toast: () => {}, nowMs: rig.now, hintText: (e, why) => placementHintText(phone.world, e, why, { price: buildingStats(balance, p.type)!.price, wallet: my().wallet, nameOf: () => "", refusal: (x) => placeRefusalText(x, balance) }) };
      stepPlacement(p, hud, input, phone.world, f);
      phone.setLocalInput(input);
      phone.update(FRAME / 1000);
    };
    const cells = new Set<string>();
    let red = 0;
    let frames = 0;
    const types = buildBarItems(balance).map((t) => t.id);
    expect(types.length).toBeGreaterThan(3);
    types.forEach((type, k) => {
      for (const [x, y] of [[24, 16], [24.3, 15.2], [18.7, 16.1], [30.2, 12.4]] as const) {
        rig.run(200);
        Object.assign(rig.me, { x, y, ackSeq: rig.host.sentSeq }); // the server's word: nothing left to replay
        Object.assign(me, { x, y, ackSeq: phone.sentSeq });
        rig.run(400);
        rig.tap("build");
        rig.game.pickBuilding(type);
        p.start(balance, type, my().x, my().y, my().facingX, my().facingY, 3);
        for (let a = 0; a < 5; a++) {
          // the server has caught up (a prediction holds only so many unanswered inputs)
          const at = { x: my().x, y: my().y };
          Object.assign(rig.me, at, { ackSeq: rig.host.sentSeq });
          Object.assign(me, at, { ackSeq: phone.sentSeq });
          const angle = (a * 3 + k * 0.13) * 0.785;
          thumb.x = Math.cos(angle);
          thumb.y = Math.sin(angle);
          rig.game.pointerDown(1, 150, 280);
          rig.game.pointerMove(1, 150 + thumb.x * 60, 280 + thumb.y * 60);
          for (let i = 0; i < 24; i++) {
            if (i === 14) {
              rig.game.pointerUp(1);
              thumb.x = thumb.y = 0;
            }
            rig.frame();
            const where = `${type} from ${x},${y} way ${a} frame ${i}`;
            const c = rig.game.build.cell;
            expect([c.gx, c.gy, c.rot], where).toEqual([p.gx, p.gy, p.rot]);
            frames++;
            cells.add(`${p.gx},${p.gy},${p.rot}`);
          }
          rig.run(150); // the screen takes a new text after its short hold
          const carry = rig.screen!.build!.carry!;
          expect([carry.ok, carry.reason]).toEqual([hud.placementValid, hud.placementHint === "L" ? "" : hud.placementHint]);
          if (!carry.ok) {
            red++;
            expect(carry.reason).not.toBe("");
          }
        }
        rig.tap("cancel");
        p.cancel();
        rig.run(400);
      }
    });
    expect(frames).toBe(types.length * 4 * 5 * 24);
    expect(cells.size).toBeGreaterThan(60);
    expect(red).toBeGreaterThan(5);
    expect(red).toBeLessThan(types.length * 20 - 5);
  });

  it("Place while walking sends the cell the TV shows, not the one my thumb has reached; two taps never place twice there", () => {
    const rig = new Rig();
    rig.pick();
    rig.game.pointerDown(1, 150, 280);
    rig.game.pointerMove(1, 90, 280);
    const trail: { t: number; gx: number }[] = [];
    let last = Number.NaN;
    for (let i = 0; i < 40; i++) {
      rig.frame();
      const gx = rig.game.build.sentHand.gx;
      if (gx !== last) trail.push({ t: rig.now, gx });
      last = gx;
    }
    expect(trail.length).toBeGreaterThan(3);
    rig.game.press("place");
    rig.frame();
    const sent = rig.room.sentOf(C2S.BUILDING_PLACE) as { gx: number }[];
    expect(sent).toHaveLength(1);
    const shown = trail.filter((c) => c.t <= rig.now - balance.controls.tv.handShowMs).at(-1)!;
    expect(sent[0]!.gx).toBe(shown.gx);
    rig.game.press("place");
    rig.run(200);
    expect(rig.room.sentOf(C2S.BUILDING_PLACE)).toHaveLength(1); // the next one in hand still lies on the first
  });
});

describe("a Place means what the TV has shown (review M1, L1)", () => {
  const places = (rig: Rig) => rig.room.sentOf(C2S.BUILDING_PLACE) as { gx: number; gy: number; rot: number }[];
  const lagged = (rttMs: number, tvRttMs = rttMs): Rig => {
    const rig = new Rig();
    rig.room.deliver(S2C.NET_PINGED, { id: 1, rttMs, tvRttMs });
    return rig;
  };

  it("a second tap on Place buys nothing before the TV shows the next one, nor within barQuietMs", () => {
    for (const rtt of [50, 400]) {
      const free = Math.max(balance.controls.build.barQuietMs, rtt + balance.controls.tv.handShowMs);
      for (let gap = 1; gap <= 36; gap++) {
        const rig = lagged(rtt);
        rig.pick();
        rig.run(200);
        rig.game.press("place");
        rig.frame();
        expect(places(rig)).toHaveLength(1);
        for (let i = 1; i < gap; i++) rig.frame();
        rig.game.press("place");
        rig.frame();
        const ms = gap * FRAME;
        rig.run(600);
        if (ms < free) expect(places(rig), `${rtt} ms line, second tap after ${ms.toFixed()} ms`).toHaveLength(1);
        else if (ms > free + 60) expect(places(rig), `${rtt} ms line, second tap after ${ms.toFixed()} ms`).toHaveLength(2);
        rig.game.dispose();
      }
    }
  });

  it("a TV on a very slow line never makes Place dead for seconds (re-review R1)", () => {
    for (const tvRttMs of [3000, 10_000]) {
      const rig = lagged(50, tvRttMs);
      rig.pick(); // 450 ms
      rig.game.press("place");
      rig.frame();
      expect(places(rig), `the TV's round trip ${tvRttMs} ms`).toHaveLength(1);
      rig.game.dispose();
    }
  });

  it("Rotate, then Place at once: it waits for the turned one and places that", () => {
    for (const together of [false, true]) {
      const rig = lagged(200);
      rig.pick();
      rig.run(200);
      const before = rig.game.build.cell.rot;
      rig.game.press("rotate");
      if (!together) rig.frame();
      rig.game.press("place");
      rig.run(100);
      expect(places(rig)).toEqual([]);
      const turned = { ...rig.game.build.cell };
      expect(turned.rot).toBe((before + 1) % 4);
      rig.run(250);
      expect(places(rig)).toHaveLength(1);
      expect(places(rig)[0]).toMatchObject({ rot: turned.rot });
      rig.run(500);
      expect(places(rig)).toHaveLength(1);
      expect(rig.game.build.cell.rot).toBe(turned.rot); // the next one keeps the turn
    }
  });

  it("Move, Rotate, Place at once sends the turned building", () => {
    const rig = lagged(200);
    rig.room.state.buildings.set("7", wood({ gx: 50, gy: 32 }));
    rig.run(700);
    rig.tap("move");
    rig.run(400);
    rig.game.press("rotate");
    rig.frame();
    rig.game.press("place");
    rig.run(400);
    expect(rig.room.sentOf(C2S.BUILDING_MOVE)).toMatchObject([{ id: 7, rot: 1 }]);
  });

  const drops: [string, (r: Rig) => void][] = [
    ["the wave starts", (r) => (r.room.state.phase = "wave")],
    ["I go down", (r) => (r.me.status = "downed")],
    ["I cancel", (r) => r.game.press("cancel")],
    ["the menu opens", (r) => (r.menu = true)],
    ["my line is gone", (r) => (r.up = false)],
  ];
  it.each(drops)("a Place that waits for the turn is dropped when %s", (_, change) => {
    const rig = lagged(200);
    rig.pick();
    rig.run(200);
    rig.game.press("rotate");
    rig.frame();
    rig.game.press("place");
    rig.frame();
    change(rig);
    rig.run(600);
    Object.assign(rig.room.state, { phase: "build" });
    rig.me.status = "alive";
    rig.menu = false;
    rig.up = true;
    rig.run(400);
    rig.pick();
    rig.run(600);
    expect(places(rig)).toEqual([]);
  });
});

describe("the list, the buttons and the texts (AC 1, 3, 10)", () => {
  it("greys out what I can't pay and refuses with today's words; at the limit too", () => {
    const rig = new Rig();
    rig.me.wallet = 60;
    rig.run(100);
    rig.tap("build");
    const tiles = rig.screen!.build!.list!.tiles;
    expect(tiles.map((t) => [t.id, t.price])).toEqual(buildBarItems(balance).map((t) => [t.id, t.price]));
    const dear = tiles.find((t) => t.short)!;
    expect(dear.price).toBeGreaterThan(60);
    expect(tiles.find((t) => t.id === WOOD)!.short).toBe(false);
    rig.game.pickBuilding(dear.id);
    rig.run(50);
    expect(rig.screen!.build!.list!.message).toBe(pickRefusalText("money", dear.price, 60, balance.buildings.maxPerPlayer));
    expect(rig.game.build.carrying).toBe(false);
    const cap = balance.buildings.maxPerPlayer;
    for (let i = 1; i <= cap; i++) rig.room.state.buildings.set(String(i), wood({ gx: 2 + (i % 30) * 3, gy: 4 + Math.floor(i / 30) * 3 }));
    rig.run(200);
    expect(rig.screen!.build!.owned).toBe(cap);
    rig.game.pickBuilding(WOOD);
    rig.run(50);
    expect(rig.screen!.build!.list!.message).toBe(pickRefusalText("limit", 50, 60, cap));
  });

  it("which buttons are there in every phase and state", () => {
    const rig = new Rig();
    const at: Record<string, string[]> = {};
    const see = (name: string): void => {
      rig.run(400);
      at[name] = rig.shownIds().sort();
    };
    see("build");
    rig.pick();
    see("carry");
    rig.tap("cancel");
    rig.room.state.buildings.set("7", wood({ gx: 50, gy: 32 }));
    see("near");
    rig.menu = true;
    see("menu");
    rig.menu = false;
    rig.me.status = "downed";
    see("downed");
    rig.me.status = "alive";
    rig.room.state.frozen = true;
    see("paused");
    rig.room.state.frozen = false;
    rig.room.state.phase = "wave";
    see("wave");
    rig.room.state.phase = "vote";
    see("vote");
    const base = ["consumable", "menu", "ping", "swap"].filter((b) => at.wave!.includes(b));
    expect(base).toContain("menu");
    expect(at.build).toEqual([...base, "build", "ready", "shop"].sort());
    expect(at.carry).toEqual([...base.filter((b) => b !== "swap" && b !== "consumable"), "cancel", "place", "ready", "rotate"].sort());
    expect(at.near).toEqual([...base, "build", "ready", "shop", "repair", "upgrade", "sell", "move"].sort());
    expect(at.menu).toEqual([]); // the menu covers it all
    for (const s of ["downed", "paused", "wave", "vote"]) for (const b of ["shop", "build", "undo", "cancel", "rotate", "place", "undoHeld", "repair", "upgrade", "sell", "move"]) expect(at[s], `${b} in ${s}`).not.toContain(b);
  });

  it("every refusal the server can send is told on my phone in today's words", () => {
    const places: readonly PlaceError[] = ["unknown_player", "not_alive", "not_build_phase", "unknown_type", "not_for_sale", "not_unlocked", "limit", "money", "blocked", "seals_path"];
    const seen = new Set<string>();
    const told = (type: string, reason: string, text: string): void => {
      const rig = new Rig();
      if (type === S2C.BUILDING_REFUSED) {
        rig.pick();
        rig.game.press("place");
        rig.frame();
        expect(rig.room.sentOf(C2S.BUILDING_PLACE), reason).toHaveLength(1);
      }
      let extra = {};
      if (type === S2C.BUILDING_MOVE_REFUSED) {
        rig.room.state.buildings.set("7", wood());
        rig.run(700);
        rig.tap("move");
        rig.run(400);
        rig.game.press("rotate");
        rig.run(200);
        rig.game.press("place");
        rig.frame();
        const sent = rig.room.sentOf(C2S.BUILDING_MOVE) as { id: number; seq: number }[];
        expect(sent, reason).toHaveLength(1);
        extra = { id: sent[0]!.id, seq: sent[0]!.seq };
      }
      if (type === S2C.BUILDING_UPGRADE_REFUSED) extra = { id: 7 };
      rig.room.deliver(type, { reason, ...extra });
      rig.run(100);
      expect(text).not.toBe("");
      expect(rig.screen!.build!.note, `${type} ${reason}`).toBe(text);
      seen.add(`${type} ${reason}`);
      rig.game.dispose();
    };
    for (const e of places) told(S2C.BUILDING_REFUSED, e, placeRefusalText(e, balance));
    for (const e of REPAIR_ERRORS) told(S2C.BUILDING_REPAIR_REFUSED, e, repairRefusalText(e));
    for (const e of UPGRADE_ERRORS) told(S2C.BUILDING_UPGRADE_REFUSED, e, upgradeRefusalText(e));
    for (const e of SELL_ERRORS) told(S2C.BUILDING_SELL_REFUSED, e, sellRefusalText(e));
    for (const e of MOVE_ERRORS) told(S2C.BUILDING_MOVE_REFUSED, e, moveRefusalText(e));
    expect(seen.size).toBe(places.length + MOVE_ERRORS.length + REPAIR_ERRORS.length + UPGRADE_ERRORS.length + SELL_ERRORS.length);
  });
});

describe("put away, nothing charged (AC 11)", () => {
  const cases: [string, (r: Rig) => void][] = [
    ["the wave starts", (r) => (r.room.state.phase = "wave")],
    ["I go down", (r) => (r.me.status = "downed")],
    ["the room waits for the TV", (r) => (r.room.state.frozen = true)],
    ["my line is gone", (r) => (r.up = false)],
    ["the menu opens", (r) => (r.menu = true)],
  ];
  it.each(cases)("%s", (_, change) => {
    const rig = new Rig();
    rig.pick();
    change(rig);
    rig.game.press("place"); // on the very same frame
    rig.run(300);
    expect(rig.game.build.carrying).toBe(false);
    expect(rig.room.sentOf(C2S.BUILDING_PLACE)).toEqual([]);
    expect(rig.screen!.build?.carry ?? null).toBeNull();
  });

  it("the shop and the list close by themselves when the wave starts, and a tap on their place then does nothing", () => {
    for (const page of ["shop", "build"] as const) {
      const rig = new Rig();
      rig.tap(page);
      expect(rig.game.build.overlay).toBe(true);
      rig.room.state.phase = "wave";
      rig.run(100);
      expect(rig.game.build.overlay).toBe(false);
      expect(shopStore.get().open).toBe(false);
      rig.game.pickBuilding(WOOD);
      rig.run(100);
      expect(rig.game.build.carrying).toBe(false);
      rig.game.dispose();
    }
  });
});

describe("Undo stays through a glance away (review M2)", () => {
  const placed = (): Rig => {
    const rig = new Rig();
    rig.pick();
    rig.run(200);
    rig.game.press("place");
    rig.frame();
    expect(rig.room.sentOf(C2S.BUILDING_PLACE)).toHaveLength(1);
    return rig;
  };
  const built = (rig: Rig): void => {
    const { gx, gy, rot } = rig.room.sentOf(C2S.BUILDING_PLACE)[0] as { gx: number; gy: number; rot: number };
    rig.room.state.buildings.set("7", wood({ gx, gy, rot }));
  };
  const looks: [string, (r: Rig) => void, (r: Rig) => void][] = [
    ["the menu", (r) => (r.menu = true), (r) => (r.menu = false)],
    ["a link blip", (r) => (r.up = false), (r) => (r.up = true)],
    ["a freeze", (r) => (r.room.state.frozen = true), (r) => (r.room.state.frozen = false)],
  ];

  it.each(looks)("after %s it is still there and sells", (_, away, back) => {
    const rig = placed();
    built(rig);
    rig.run(200);
    away(rig);
    rig.run(1000);
    expect(rig.screen!.shown).toMatchObject({ undo: false, undoHeld: false });
    back(rig);
    rig.run(400);
    rig.tap("undo");
    expect(rig.room.sentOf(C2S.BUILDING_SELL)).toEqual([{ id: 7 }]);
  });

  it.each(looks)("one pressed before the answer survives %s, and is sent once, when it can arrive", (name, away, back) => {
    const rig = placed();
    rig.run(100);
    rig.tap("undoHeld");
    away(rig);
    rig.run(200);
    built(rig);
    rig.run(300);
    if (name !== "the menu") expect(rig.room.sentOf(C2S.BUILDING_SELL)).toEqual([]);
    back(rig);
    rig.run(300);
    expect(rig.room.sentOf(C2S.BUILDING_SELL)).toEqual([{ id: 7 }]);
  });

  it("going down or a new wave still ends it", () => {
    for (const end of [(r: Rig) => (r.me.status = "downed"), (r: Rig) => (r.room.state.phase = "wave")]) {
      const rig = placed();
      built(rig);
      rig.run(200);
      end(rig);
      rig.run(100);
      rig.me.status = "alive";
      rig.room.state.phase = "build";
      rig.run(400);
      expect(rig.screen!.shown.undo).toBe(false);
      rig.game.dispose();
    }
  });
});

describe("a second tap never hits what has just come under it (review M3, M4, L2–L4)", () => {
  /** Every 2nd frame up to a second. */
  const gaps = Array.from({ length: 30 }, (_, i) => 1 + i * 2);
  const QUIET = balance.controls.build.barQuietMs;

  it("a double tap on Upgrade buys one tier", () => {
    for (const gap of gaps) {
      const rig = new Rig();
      rig.room.state.buildings.set("7", wood());
      rig.run(800);
      const sent = () => rig.room.sentOf(C2S.BUILDING_UPGRADE).length;
      rig.game.press("upgrade");
      rig.run(90);
      expect(sent()).toBe(1);
      rig.room.state.buildings.set("7", wood({ type: "reinforced_barricade", hp: 350 })); // the server's answer
      rig.run(60);
      for (let i = 0; i < gap; i++) rig.frame();
      rig.game.press("upgrade");
      rig.run(100);
      if (60 + gap * FRAME < QUIET - 40) expect(sent(), `gap ${gap}`).toBe(1);
      if (gap * FRAME > QUIET + 60) expect(sent(), `gap ${gap}`).toBe(2); // a tap that means the next tier
      rig.game.dispose();
    }
  });

  it.each([
    ["a menu", (r: Rig, on: boolean): void => void (r.menu = on)],
    ["a link blip", (r: Rig, on: boolean): void => void (r.up = !on)],
  ] as const)("Upgrade, %s, Upgrade again before the answer: sent once; free again when no answer comes", (_, cover) => {
    const rig = new Rig();
    rig.room.state.buildings.set("7", wood());
    rig.run(800);
    const sent = (): number => rig.room.sentOf(C2S.BUILDING_UPGRADE).length;
    rig.game.press("upgrade");
    rig.run(50);
    expect(sent()).toBe(1);
    cover(rig, true);
    rig.run(200);
    expect(rig.screen!.shown.upgrade).toBe(false);
    cover(rig, false);
    rig.run(QUIET + 100);
    expect(rig.screen!.shown.upgrade).toBe(true);
    rig.game.press("upgrade");
    rig.run(50);
    expect(sent()).toBe(1);
    rig.run(balance.controls.build.pendingTimeoutMs);
    rig.game.press("upgrade");
    rig.run(50);
    expect(sent()).toBe(2);
  });

  it("two upgrades refused in one frame: both can be asked again at once", () => {
    const rig = new Rig();
    const sent = (): unknown[] => rig.room.sentOf(C2S.BUILDING_UPGRADE);
    /** Only building `id` is near. */
    const near = (id: string): void => {
      rig.room.state.buildings.set("7", wood(id === "7" ? {} : { gx: 80 }));
      rig.room.state.buildings.set("8", wood(id === "8" ? {} : { gx: 80, gy: 36 }));
      rig.run(QUIET + 200);
    };
    const upgrade = (): void => {
      rig.game.press("upgrade");
      rig.run(50);
    };
    near("7");
    upgrade();
    near("8");
    upgrade();
    expect(sent()).toEqual([{ id: 7 }, { id: 8 }]);
    rig.room.deliver(S2C.BUILDING_UPGRADE_REFUSED, { id: 7, reason: "money" });
    rig.room.deliver(S2C.BUILDING_UPGRADE_REFUSED, { id: 8, reason: "money" });
    rig.run(50);
    upgrade();
    near("7");
    upgrade();
    expect(sent()).toEqual([{ id: 7 }, { id: 8 }, { id: 8 }, { id: 7 }]);
  });

  it("walking from one building over open ground to the next one", () => {
    const rig = new Rig();
    rig.room.state.buildings.set("7", wood());
    rig.run(800);
    expect(rig.screen!.shown.sell).toBe(true);
    rig.room.state.buildings.clear();
    rig.run(500);
    expect(rig.screen!.shown.sell).toBe(false);
    rig.room.state.buildings.set("8", wood({ gx: 50, gy: 33 }));
    for (let i = 0; i < 20 && !rig.screen!.shown.sell; i++) rig.frame();
    rig.game.press("sell");
    rig.run(100);
    expect(rig.room.sentOf(C2S.BUILDING_SELL)).toEqual([]);
    rig.game.press("shop"); // the other buttons didn't move
    rig.run(50);
    expect(rig.game.build.overlay).toBe(true);
    rig.game.build.shopAction({ type: "close" });
    rig.run(400);
    rig.game.press("sell");
    rig.run(100);
    expect(rig.room.sentOf(C2S.BUILDING_SELL)).toEqual([{ id: 8 }]);
  });

  const pages: [string, (r: Rig) => void, (r: Rig) => void][] = [
    ["the build list", (r) => r.tap("build"), (r) => r.game.closeBuildList()],
    ["the shop", (r) => r.tap("shop"), (r) => r.game.build.shopAction({ type: "close" })],
    ["the shop, closed by the wave", (r) => r.tap("shop"), (r) => (r.room.state.phase = "wave")],
    ["the menu", (r) => (r.menu = true), (r) => (r.menu = false)],
  ];
  it.each(pages)("no button takes a tap right after %s closed, and all do later", (_, open, close) => {
    for (const id of ["menu", "swap", "ping", "ready", "shop", "build"] as const) {
      const rig = new Rig();
      open(rig);
      rig.run(500);
      close(rig);
      rig.run(100);
      const before = { menus: rig.menus, sent: rig.room.sentOf(C2S.BUILD_SET_READY).length };
      rig.game.press(id);
      rig.run(60);
      expect(rig.menus, id).toBe(before.menus);
      expect(rig.room.sentOf(C2S.BUILD_SET_READY), id).toHaveLength(before.sent);
      expect(rig.room.inputsSent().some((i) => i.swap), id).toBe(false);
      expect(rig.game.build.overlay, id).toBe(false);
      expect(rig.screen!.shown.ping0, id).toBe(false);
      rig.run(400);
      rig.game.press("menu");
      expect(rig.menus).toBe(before.menus + 1);
      rig.game.dispose();
    }
  });

  it("a ping chip lies over Build on the smallest phone: a second tap there does nothing, also when the wheel closed by itself", () => {
    for (const picked of [true, false]) {
      const rig = new Rig();
      rig.tap("ping");
      expect(rig.screen!.shown.ping2).toBe(true);
      if (picked) rig.tap("ping2");
      else for (let i = 0; i < 400 && rig.screen!.shown.ping2; i++) rig.frame();
      expect(rig.screen!.shown.ping2).toBe(false);
      rig.game.press("build");
      rig.run(100);
      expect(rig.game.build.overlay, String(picked)).toBe(false);
      rig.run(300);
      rig.game.press("build");
      rig.run(50);
      expect(rig.game.build.overlay).toBe(true);
      rig.game.dispose();
    }
  });

  it("Shop and Build in one frame open one page", () => {
    const rig = new Rig();
    rig.game.press("shop");
    rig.game.press("build");
    rig.run(100);
    expect(shopStore.get().open).toBe(true);
    expect(rig.screen!.build!.list).toBeNull();
    rig.game.build.shopAction({ type: "close" });
    rig.run(400);
    expect(rig.game.build.overlay).toBe(false); // and none waits behind it
  });
});
