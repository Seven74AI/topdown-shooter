import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { PING_KINDS, PING_LABELS } from "@topdown/shared";
import type { ControllerGame, ControllerScreenState } from "../controller/ControllerGame";
import type { ControllerButton, Rect } from "../controller/controllerLayout";
import { buttonRect } from "../controller/controllerLayout";
import type { BuildView } from "../controller/ControllerBuild";
import { controllerRun } from "../controller/controllerRun";
import type { ControllerWeapon } from "../controller/controllerView";
import { safeArea } from "../display";
import { STICK_RADIUS_CSS_PX, type StickTouch } from "../input/TouchSticks";
import { LOW_HP_SHARE } from "../scenes/hudModel";
import { SLOT_COLOR_CSS } from "../render/playerColors";
import { uiStore, type UiScreen } from "./uiState";

export const CONTROLLER_TEXT = { move: "Move", aim: "Aim + fire", swap: "Swap", ready: "Ready", waiting: "Waiting for others", menu: "Menu", ping: "Ping", shop: "Shop", build: "Build", undo: "Undo", cancel: "Cancel", rotate: "Rotate", place: "Place", close: "Close" } as const;

const at = (r: Readonly<Rect>) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
const padAt = (x: number, y: number) => ({ transform: `translate(${x - STICK_RADIUS_CSS_PX}px, ${y - STICK_RADIUS_CSS_PX}px)` });
const share = (f: number) => ({ transform: `scaleX(${Math.min(1, Math.max(0, f)).toFixed(3)})` });

/**
 * Story 16.3 (look PH A of the TV mode page): the phone in a TV room, in a run: two sticks and my own numbers, no
 * fight. One element takes every finger (pointer events) and `ControllerGame` routes them, as the phone game does; the
 * buttons are real buttons only so a screen reader can press them. The knobs move without a render.
 */
export function ControllerScreen() {
  const [ui, setUi] = useState<UiScreen>(uiStore.get());
  const [screen, setScreen] = useState<ControllerScreenState | null>(controllerRun.get());
  useEffect(() => uiStore.subscribe(setUi), []);
  useEffect(() => controllerRun.subscribe(setScreen), []);
  if (!controllerRun.active) return null;
  if (ui.kind === "results") return <div class="ctl" />; // a plain backdrop: no last picture of the fight behind the card
  if (ui.kind !== "playing") return null;
  const list = screen?.build?.list;
  return (
    <>
      <Controller screen={screen} />
      {list && <BuildList list={list} owned={screen.build?.owned ?? 0} limit={screen.build?.limit ?? 0} />}
    </>
  );
}

/** Story 16.7: what I may build, over the sticks like the shop (and in its style). */
function BuildList({ list, owned, limit }: { list: NonNullable<BuildView["list"]>; owned: number; limit: number }) {
  return (
    <div class="shop" data-testid="build-list" role="dialog" aria-label={CONTROLLER_TEXT.build}>
      <div class="shop__panel shop__panel--cards">
        <div class="shop__head">
          <h2 class="shop__title">{CONTROLLER_TEXT.build}</h2>
          <span class="shop__wallet">${list.wallet}</span>
          <span class="build__count" data-testid="build-count">
            {owned} / {limit} built
          </span>
          <button type="button" class="btn btn--secondary btn--small" data-testid="build-close" onClick={() => controllerRun.current()?.closeBuildList()}>
            {CONTROLLER_TEXT.close}
          </button>
        </div>
        {list.message && (
          <p class="shop__message shop__message--refused" role="status" data-testid="build-message">
            {list.message}
          </p>
        )}
        <div class="shop__always build__list">
          {list.tiles.map((t) => (
            <button
              key={t.id}
              type="button"
              class={`shop__item build__item${t.short ? " shop__item--short" : ""}${t.short || t.full ? " build__item--off" : ""}`}
              aria-disabled={t.short || t.full}
              data-testid={`build-${t.id}`}
              onClick={() => controllerRun.current()?.pickBuilding(t.id)}
            >
              <span>{t.name}</span>
              <span class="shop__price">${t.price}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function moveStick(el: HTMLElement | null, touch: StickTouch | null, restX: number, restY: number, radius: number): void {
  if (!el) return;
  const x = touch ? touch.originX : restX;
  const y = touch ? touch.originY : restY;
  let dx = touch ? touch.x - touch.originX : 0;
  let dy = touch ? touch.y - touch.originY : 0;
  const d = Math.hypot(dx, dy);
  if (d > radius) {
    dx = (dx / d) * radius; // the knob stays on the ring
    dy = (dy / d) * radius;
  }
  el.style.transform = `translate(${x - radius}px, ${y - radius}px)`;
  el.classList.toggle("ctl__stick--held", touch !== null);
  const knob = el.lastElementChild as HTMLElement | null;
  if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function Controller({ screen }: { screen: ControllerScreenState | null }) {
  const root = useRef<HTMLDivElement>(null);
  const move = useRef<HTMLDivElement>(null);
  const aim = useRef<HTMLDivElement>(null);
  const layout = useRef(screen?.layout);
  layout.current = screen?.layout;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let sized: ControllerGame | null = null;
    const size = (): void => {
      const game = controllerRun.current();
      if (!game) return;
      sized = game;
      if (el.clientHeight > el.clientWidth) game.release(); // the rotate overlay is over it
      game.resize(el.clientWidth, el.clientHeight, safeArea());
    };
    const down = (e: PointerEvent): void => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      try {
        el.setPointerCapture(e.pointerId); // a finger that leaves the page still ends here
      } catch {
        // already lifted
      }
      controllerRun.current()?.pointerDown(e.pointerId, e.clientX, e.clientY);
    };
    const moved = (e: PointerEvent): void => controllerRun.current()?.pointerMove(e.pointerId, e.clientX, e.clientY);
    const up = (e: PointerEvent): void => controllerRun.current()?.pointerUp(e.pointerId);
    const keep = (e: Event): void => {
      if (e.cancelable) e.preventDefault(); // no scroll, zoom, long-press menu or late click
    };
    const release = (): void => controllerRun.current()?.release();
    const hidden = (): void => {
      if (document.hidden) release();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", moved);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("touchstart", keep, { passive: false });
    el.addEventListener("contextmenu", keep);
    window.addEventListener("resize", size);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", hidden);
    size();
    controllerRun.onFrame = (game) => {
      if (game !== sized) size(); // my seat came back on a new session: a new game under the same screen
      const l = layout.current;
      if (!l) return;
      const { sticks } = game;
      moveStick(move.current, sticks.move, l.moveX, l.padY, sticks.radius);
      moveStick(aim.current, sticks.aim, l.aimX, l.padY, sticks.radius);
    };
    return () => {
      controllerRun.onFrame = null;
      release();
      window.removeEventListener("resize", size);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);

  return (
    <div ref={root} class="ctl" data-testid="controller">
      {screen && <Plates s={screen} move={move} aim={aim} />}
    </div>
  );
}

function Plates({ s, move, aim }: { s: ControllerScreenState; move: { current: HTMLDivElement | null }; aim: { current: HTMLDivElement | null } }) {
  const { view: v, layout: l, shown, build: b } = s;
  const vote = v.phase === "vote"; // the vote's own panel is the screen then, with ☰
  const status = v.status;
  const button = (id: ControllerButton, cls: string, label: string, children: ComponentChildren, more: Record<string, unknown> = {}) =>
    shown[id] && (
      <button
        key={id}
        type="button"
        class={`ctl__btn ${cls}`}
        style={at(buttonRect(l, id))}
        aria-label={label}
        data-testid={id === "move" ? "ctl-near-move" : `ctl-${id}`}
        onClick={(e: MouseEvent) => e.detail === 0 && controllerRun.current()?.press(id)} // a finger pressed on the way down
        {...more}
      >
        {children}
      </button>
    );
  return (
    <>
      {!vote && (
        <>
          <div class="ctl__plate ctl__health" style={{ ...at(l.health), "--slot": SLOT_COLOR_CSS[v.slot] }} data-testid="ctl-health">
            <p>
              <span class="ctl__name">{v.name}</span>
              {v.maxHp > 0 && (
                <span class="ctl__money" data-testid="ctl-money">
                  ${v.money}
                </span>
              )}
            </p>
            {/* a late joiner has no survivor yet */}
            {v.maxHp > 0 && (
              <div class={`ctl__bar${v.hp / v.maxHp < LOW_HP_SHARE ? " ctl__bar--low" : ""}`}>
                <i style={share(v.hp / v.maxHp)} />
                <b data-testid="ctl-hp">
                  {Math.ceil(v.hp)} / {v.maxHp}
                </b>
              </div>
            )}
          </div>
          <p class={`ctl__wave${b?.note ? " ctl__wave--note" : ""}`} style={at(l.wave)} data-testid="ctl-wave" role="status">
            <span>{b?.note || v.waveLine}</span>
          </p>
        </>
      )}
      {!vote && status.kind !== "none" && (
        <div class={`ctl__plate ctl__status ctl__status--${status.kind}`} style={at(l.rows[0])} role="status" data-testid="ctl-status">
          <strong>{status.title}</strong>
          {status.line && <span>{status.line}</span>}
          {status.frac >= 0 && (
            <span class="ctl__thin">
              <i style={share(status.frac)} />
            </span>
          )}
        </div>
      )}
      {button("shop", "", CONTROLLER_TEXT.shop, CONTROLLER_TEXT.shop)}
      {button("build", "", CONTROLLER_TEXT.build, CONTROLLER_TEXT.build)}
      {(["undo", "undoHeld"] as const).map((id) => button(id, "", CONTROLLER_TEXT.undo, CONTROLLER_TEXT.undo))}
      {button("cancel", "", CONTROLLER_TEXT.cancel, CONTROLLER_TEXT.cancel)}
      {button("rotate", "", CONTROLLER_TEXT.rotate, CONTROLLER_TEXT.rotate)}
      {button("place", b?.carry?.ok ? "ctl__place" : "ctl__place ctl__place--no", CONTROLLER_TEXT.place, CONTROLLER_TEXT.place)}
      {shown.place && b?.carry && (
        <>
          <div class={`ctl__plate ctl__carry${b.carry.ok ? "" : " ctl__carry--no"}`} style={at(l.carry)} data-testid="ctl-carry">
            <span>{b.carry.label}</span>
          </div>
          {b.carry.reason && (
            <div class="ctl__plate ctl__carry ctl__carry--no" style={at(l.rows[2])} role="status" data-testid="ctl-reason">
              <span>{b.carry.reason}</span>
            </div>
          )}
        </>
      )}
      {b?.near?.buttons.map((n) =>
        button(
          n.id,
          `ctl__near${n.off ? " ctl__btn--off" : ""}`,
          `${n.label} ${n.price} ${b.near?.name ?? ""}`,
          <>
            <span>{n.id === "sell" ? "Sell" : n.label}</span>
            {n.price && <em>{n.price}</em>}
          </>,
          { "aria-disabled": n.off },
        ),
      )}
      {!vote && !v.frozen && v.weapon && !shown.place && !shown.repair && <Weapon w={v.weapon} r={l.weapon} />}
      {!vote && v.active && (
        <>
          <div ref={move} class="ctl__stick" style={padAt(l.moveX, l.padY)} data-testid="ctl-move">
            <span>{CONTROLLER_TEXT.move}</span>
            <i />
          </div>
          <div ref={aim} class="ctl__stick" style={padAt(l.aimX, l.padY)} data-testid="ctl-aim">
            <span>{CONTROLLER_TEXT.aim}</span>
            <i />
          </div>
        </>
      )}
      {v.other &&
        button(
          "swap",
          "ctl__act",
          `Swap to ${v.other.name}`,
          <>
            <span class="ctl__row">
              <small>
                {CONTROLLER_TEXT.swap} {v.other.tier}
              </small>
              {v.other.ammo && <em class={v.other.low ? "ctl--low" : ""}>{v.other.ammo}</em>}
            </span>
            <span class="ctl__label">{v.other.name}</span>
          </>,
        )}
      {v.consumable &&
        button(
          "consumable",
          `ctl__act ctl__item${s.consumableUsable ? "" : " ctl__btn--off"}`,
          `Use ${v.consumable.name}`,
          <>
            <span class="ctl__label">{v.consumable.name}</span>
            <em>×{v.consumable.count}</em>
          </>,
          { "aria-disabled": !s.consumableUsable },
        )}
      {button(
        "ready",
        `ctl__ready${s.ready ? " ctl__ready--on" : ""}`,
        CONTROLLER_TEXT.ready,
        <>
          <span class="ctl__label">{s.ready ? CONTROLLER_TEXT.waiting : CONTROLLER_TEXT.ready}</span>
          <em>
            {s.readyCount} / {v.readyTotal}
          </em>
        </>,
        { "aria-pressed": s.ready },
      )}
      {button("ping", `ctl__round${s.pingCooling ? " ctl__btn--off" : ""}`, CONTROLLER_TEXT.ping, <PingIcon />)}
      {PING_KINDS.map((k, i) => button(`ping${i}` as ControllerButton, "ctl__chip", `Ping: ${PING_LABELS[k]}`, PING_LABELS[k]))}
      {button("menu", "ctl__round", CONTROLLER_TEXT.menu, "☰")}
    </>
  );
}

function Weapon({ w, r }: { w: ControllerWeapon; r: Rect }) {
  return (
    <div class="ctl__plate ctl__weapon" style={at(r)} data-testid="ctl-weapon">
      <span class="ctl__label">
        {w.name} {w.tier}
      </span>
      {(w.fill >= 0 || w.state) && (
        <p>
          <span class="ctl__thin">
            <i style={share(w.fill)} />
          </span>
          <em class={w.low && !w.state ? "ctl--low" : ""}>{w.state || w.ammo}</em>
        </p>
      )}
    </div>
  );
}

function PingIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <circle cx="12" cy="12" r="8" />
    </svg>
  );
}
