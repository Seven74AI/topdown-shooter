import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { PING_KINDS, PING_LABELS } from "@topdown/shared";
import type { ControllerGame, ControllerScreenState } from "../controller/ControllerGame";
import type { ControllerButton, Rect } from "../controller/controllerLayout";
import { buttonRect } from "../controller/controllerLayout";
import { controllerRun } from "../controller/controllerRun";
import type { ControllerWeapon } from "../controller/controllerView";
import { safeArea } from "../display";
import { STICK_RADIUS_CSS_PX, type StickTouch } from "../input/TouchSticks";
import { SLOT_COLOR_CSS } from "../render/playerColors";
import { uiStore, type UiScreen } from "./uiState";

export const CONTROLLER_TEXT = { move: "Move", aim: "Aim + fire", swap: "Swap", ready: "Ready", waiting: "Waiting for others", menu: "Menu", ping: "Ping" } as const;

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
  return <Controller screen={screen} />;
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
  const { view: v, layout: l, shown } = s;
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
        data-testid={`ctl-${id}`}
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
              <div class={`ctl__bar${v.hp / v.maxHp <= 0.3 ? " ctl__bar--low" : ""}`}>
                <i style={share(v.hp / v.maxHp)} />
                <b data-testid="ctl-hp">
                  {Math.ceil(v.hp)} / {v.maxHp}
                </b>
              </div>
            )}
          </div>
          <p class="ctl__wave" style={at(l.wave)} data-testid="ctl-wave">
            <span>{v.waveLine}</span>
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
      {/* Story 16.7: Shop and Build go here between waves (`layout.later`). */}
      {!vote && v.weapon && <Weapon w={v.weapon} r={l.rows[1]} />}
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
                {CONTROLLER_TEXT.swap}
                {v.phase === "build" && ` ${v.other.tier}`}
              </small>
              {v.phase !== "build" && v.other.ammo && <em class={v.other.low ? "ctl--low" : ""}>{v.other.ammo}</em>}
            </span>
            <span class="ctl__label">
              {v.other.name}
              {v.phase !== "build" && ` ${v.other.tier}`}
            </span>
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
