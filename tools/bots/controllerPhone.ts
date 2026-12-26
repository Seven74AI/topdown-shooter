import type { ColyseusTestServer } from "@colyseus/testing";
import { loadBalance, type World } from "@topdown/shared";
import { expect, onTestFinished, vi } from "vitest";
import { ControllerGame, type ControllerScreenState } from "../../apps/client/src/controller/ControllerGame";
import { ControllerHost } from "../../apps/client/src/controller/ControllerHost";
import { buttonRect, type ControllerButton } from "../../apps/client/src/controller/controllerLayout";
import { NetSession, type NetRoomLike } from "../../apps/client/src/net/session";
import type { Player } from "../../apps/server/src/test/saveKit";
import { autoReconnect, cut, phone, reportTick, startTv, tvLobby, worldOf, type TvRoom } from "../../apps/server/src/test/screenKit";

const W = 844;
const H = 390;

/** One phone that is a controller, played with fingers. */
export class Phone {
  readonly host: ControllerHost;
  readonly game: ControllerGame;
  screen: ControllerScreenState | null = null;
  up = true;
  drops = 0;
  backs = 0;

  constructor(readonly t: TvRoom, readonly i: number) {
    const c = t.phones[i]!;
    autoReconnect(c, true);
    c.onDrop(() => {
      this.up = false;
      this.drops++;
    });
    c.onReconnect(() => {
      this.up = true;
      this.backs++;
    });
    const joined = t.inbox[i]!.joined[0]!;
    expect(joined.controller).toBe(true);
    this.host = new ControllerHost({ session: new NetSession(c as unknown as NetRoomLike, joined, () => {}), linkUp: () => this.up });
    this.game = new ControllerGame(this.host, loadBalance(), () => {});
    this.game.resize(W, H, { top: 0, right: 44, bottom: 21, left: 44 });
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      this.screen = this.game.frame(now, (now - last) / 1000, false, this.up) ?? this.screen;
      last = now;
    }, 16);
    onTestFinished(() => {
      clearInterval(timer);
      this.game.dispose();
    });
  }

  async tap(id: ControllerButton): Promise<void> {
    await vi.waitFor(() => expect(this.screen?.shown[id], `${id} on phone ${this.i}`).toBe(true), { timeout: 5000 });
    const r = buttonRect(this.screen!.layout, id);
    this.game.pointerDown(50, r.x + 5, r.y + 5);
    this.game.pointerUp(50);
  }

  /** The left thumb pushes that way; (0, 0) lets go. */
  walk(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return this.game.pointerUp(1);
    if (!this.game.sticks.move) this.game.pointerDown(1, 150, 280);
    this.game.pointerMove(1, 150 + dx * 55, 280 + dy * 55);
  }

  /** Build, then a tile. */
  async pick(type: string): Promise<void> {
    await this.tap("build");
    await vi.waitFor(() => expect(this.screen?.build?.list).toBeTruthy());
    this.game.pickBuilding(type);
    await vi.waitFor(() => expect(this.screen?.build?.carry).toBeTruthy());
  }

  /** The right thumb points at the nearest zombie (as a player does who looks at the TV); how far it is (m). */
  aimAtNearest(w: World): number {
    const me = w.players.get(this.host.session.playerId)!;
    let best = Number.POSITIVE_INFINITY;
    let dx = 0;
    let dy = 0;
    const z = w.zombies;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i]!;
      const d = Math.hypot(z.x[id]! - me.x, z.y[id]! - me.y);
      if (d < best) [best, dx, dy] = [d, z.x[id]! - me.x, z.y[id]! - me.y];
    }
    if (best === Number.POSITIVE_INFINITY) {
      this.game.pointerUp(2);
      return best;
    }
    if (!this.game.sticks.aim) this.game.pointerDown(2, 700, 280);
    this.game.pointerMove(2, 700 + (dx / best) * 55, 280 + (dy / best) * 55);
    return best;
  }

  /** The line drops without a goodbye and the page's own reconnect takes the seat back. */
  async dropAndReturn(): Promise<void> {
    const backs = this.backs;
    const seq = this.host.sentSeq;
    cut(this.t.room, this.t.phones[this.i]!);
    await vi.waitFor(() => expect(this.backs).toBe(backs + 1), { timeout: 8000 });
    await vi.waitFor(() => expect(this.host.sentSeq).toBeGreaterThan(seq + 5), { timeout: 5000 });
    await vi.waitFor(() => expect(this.t.room.state.players.get(this.host.session.playerId)!.heldUntilTick).toBe(0));
  }
}

/** A TV that reports its ticks, and four phones in the first build phase. `games`: how many run here. */
export async function startPhones(colyseus: ColyseusTestServer, games = 4, players: Player[] = ["Ana", "Bo", "Cy", "Di"].map(phone)): Promise<{ t: TvRoom; w: World; phones: Phone[] }> {
  const t = await tvLobby(colyseus, players);
  for (const i of t.inbox) await vi.waitFor(() => expect(i.joined).toHaveLength(1));
  await startTv(t);
  const w = worldOf(t.room);
  w.debug.bossWaves = [];
  const tv = setInterval(() => reportTick(t.tv, w.tick - 2), 50);
  onTestFinished(() => clearInterval(tv));
  return { t, w, phones: t.phones.slice(0, games).map((_, i) => new Phone(t, i)) };
}
