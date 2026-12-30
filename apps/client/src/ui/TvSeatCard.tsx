import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { PAD, type PadFamily } from "../input/gamepads";
import { padPrompt } from "../input/padPrompts";
import { qrPath } from "../net/qr";
import { seatName } from "../net/tvChairStore";
import type { CardView, ClaimView } from "../net/tvSeatCard";
import { tvSeats, type TvSeatView, type TvSeatsSnapshot } from "../net/tvSeats";
import { SLOT_COLOR_CSS, SLOT_COLOR_NAMES } from "../render/playerColors";
import { tvLinkUrl } from "./share";

/**
 * Story 17.5b (B16): the size of one QR module on the TV, in whole screen pixels (a module that is not a whole
 * number of pixels is blurred, and a blurred code reads badly from far).
 *
 * **Sign-in card: 6 px at 1080p, 4 px at 720p** (`floor(6 × screen height / 1080)`, never under 3). The link is 65
 * characters → 37 modules + the 4-module quiet zone on each side = 45 → 270 px at 1080p: a quarter of the screen's
 * height at any size. On a 55-inch TV one module is 3.8 mm; a 12-megapixel phone at 3 m sees it about 4.5 pixels wide,
 * and a reader needs 2 to 3. Four cards (two per row) fit beside the players' rows.
 * **Claim line on Results: 4 px at 1080p** (180 px; read from about 2 m, and the 6-digit code is the fallback): four
 * lines must fit under the Results table.
 */
export const QR_MODULE_PX = { card: 6, claim: 4 } as const;
const QR_MODULE_MIN = 3;
/** As `overlay.css › --tvu`: 1 / 1080 of the screen's height (less on a screen narrower than 4:3). */
const tvUnit = (): number => (typeof innerHeight === "number" ? Math.min(innerHeight / 1080, innerWidth / 1440) : 1);
export const qrModulePx = (kind: keyof typeof QR_MODULE_PX, unit: number = tvUnit()): number => Math.max(QR_MODULE_MIN, Math.floor(QR_MODULE_PX[kind] * unit));

/** "123 456": read aloud and typed in two halves. */
export const spacedCode = (code: string): string => (code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code);
/** "1:42" until `expiresAtMs`; "0:00" after. */
export function timeLeft(expiresAtMs: number, nowMs: number): string {
  const s = Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
/** The short address a phone types to enter the 6-digit code: this site's `/tv-link`, without "https://" (17.5a review L6). */
export const tvLinkAddress = (link: string = tvLinkUrl("")): string => link.replace(/^[a-z]+:\/\//, "").replace(/\/+$/, "");

/** A seat's buttons on its card, in its controller's words. */
export function cardWords(family: PadFamily | "kb"): { a: string; b: string; x: string } {
  if (family === "kb") return { a: "Enter", b: "Backspace", x: "X" };
  return { a: padPrompt(family, PAD.a), b: padPrompt(family, PAD.b), x: padPrompt(family, PAD.x) };
}

/** The line of buttons under a card. */
export function cardHint(card: CardView, family: PadFamily | "kb"): string {
  const w = cardWords(family);
  if (card.mode === "busy") return "";
  if (card.mode === "scan") return `${card.ranOut ? `${w.a}: new code · ` : ""}${w.b}: ${card.back ? "back" : "play as guest"}`;
  if (card.mode === "confirm") return `${w.a}: pick · ${w.b}: keep`;
  return `${w.a}: pick · ${w.x}: forget · ${w.b}: close`;
}

/** The lines of a list that fit on a card, around the focus. */
export const CARD_LINES = 5;
export function listWindow(count: number, focus: number, lines: number = CARD_LINES): { from: number; to: number } {
  if (count <= lines) return { from: 0, to: count };
  const from = Math.max(0, Math.min(count - lines, focus - Math.floor(lines / 2)));
  return { from, to: from + lines };
}

function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [on]);
  return now;
}
function useModulePx(kind: keyof typeof QR_MODULE_PX): number {
  const [px, setPx] = useState(() => qrModulePx(kind));
  useEffect(() => {
    const on = (): void => setPx(qrModulePx(kind));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [kind]);
  return px;
}

/**
 * The QR code of `link`, each module `px` screen pixels. The lobby is centred, so the code would start on a part of
 * a pixel (and its modules be blurred or uneven): after every layout it is moved onto the nearest whole pixel.
 */
export function TvQr({ link, px, label }: { link: string; px: number; label: string }) {
  const { path, size } = qrPath(link);
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = "";
    const r = el.getBoundingClientRect();
    const dx = Math.round(r.left) - r.left;
    const dy = Math.round(r.top) - r.top;
    if (dx !== 0 || dy !== 0) el.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  return (
    <svg ref={ref} class="tv-qr" data-testid="tv-qr" data-modules={size} width={size * px} height={size * px} viewBox={`0 0 ${size} ${size}`} shape-rendering="crispEdges" role="img" aria-label={label}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

/**
 * Story 17.5b: one open seat's card in the TV lobby (plain, in the lobby's own plates): the QR code to scan with a
 * phone, the 6-digit code and where to type it, the time left, and what B does; or the TV's remembered names.
 */
export function TvSeatCard({ seat }: { seat: TvSeatView }) {
  const card = seat.card as CardView;
  const px = useModulePx("card");
  const now = useNow(card.mode === "scan" && card.expiresAtMs > 0);
  const win = listWindow(card.items.length, card.focus);
  return (
    <li class={`tv-card tv-card--${card.mode}`} data-testid="tv-card" data-chair={seat.chair} data-mode={card.mode}>
      {card.mode !== "scan" && <p class="tv-card__who">{seatName(seat.chair)}</p>}
      {card.mode === "scan" && (
        <div class="tv-card__scan">
          <div class="tv-card__qr" style={{ width: `${45 * px}px`, height: `${45 * px}px` }}>
            {card.link !== "" ? <TvQr link={card.link} px={px} label="Sign-in code for a phone" /> : <span class="tv-card__wait">{card.ranOut ? "Code ran out" : "…"}</span>}
          </div>
          <div class="tv-card__side">
            <p class="tv-card__who">{seatName(seat.chair)}</p>
            <p class="tv-card__title">Scan to sign in</p>
            {card.code !== "" && (
              <>
                <p class="tv-card__or">or type this code</p>
                <p class="tv-card__code" data-testid="tv-card-code" aria-label={`Code ${card.code.split("").join(" ")}`}>
                  {spacedCode(card.code)}
                </p>
              </>
            )}
          </div>
          {card.code !== "" && (
            <p class="tv-card__addr">
              at <b data-testid="tv-card-addr">{tvLinkAddress()}</b>
            </p>
          )}
        </div>
      )}
      {(card.mode === "list" || card.mode === "confirm") && (
        <div class="tv-card__pick">
          <p class="tv-card__title">{card.mode === "confirm" ? card.title : "Who are you?"}</p>
          <ul class="tv-card__list" data-testid="tv-card-list">
            {card.items.slice(win.from, win.to).map((item, k) => {
              const i = win.from + k;
              return (
                <li key={`${item.kind}:${item.label}:${i}`} class={`tv-card__item${i === card.focus ? " tv-card__item--on" : ""}${item.taken ? " tv-card__item--taken" : ""}`} aria-current={i === card.focus ? "true" : undefined}>
                  {item.label}
                  {item.taken ? <span class="tv-card__playing"> · playing</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {card.mode === "busy" && <p class="tv-card__busy">{card.title}</p>}
      <p class="tv-card__foot" data-testid="tv-card-foot">
        {card.note !== "" ? <span class="tv-card__note">{card.note}</span> : <span>{cardHint(card, seat.family)}</span>}
        {card.mode === "scan" && card.code !== "" && (
          <span class="tv-card__time" data-testid="tv-card-time" aria-label="Time left">
            {timeLeft(card.expiresAtMs, now)}
          </span>
        )}
      </p>
    </li>
  );
}

/** What a guest seat's claim says on Results once its code is no longer shown. */
export function claimLine(claim: ClaimView): string {
  if (claim.state === "saved") return `Saved to ${claim.name}`;
  if (claim.state === "out") return "Code ran out";
  return "…";
}

/**
 * Story 17.5b (GU A, B14): Results on the TV: one cell per guest seat that this run paid: a code that puts the
 * rewards on the account that scans it, once; then "Saved to <name>". No button (the seats' Results buttons are 17.4's).
 * One row of up to four cells under the team's table.
 */
export function TvClaims() {
  const [seats, setSeats] = useState<TvSeatsSnapshot>(tvSeats.get());
  useEffect(() => tvSeats.subscribe(setSeats), []);
  const px = useModulePx("claim");
  const list = seats.seats.filter((s) => s.claim !== null && s.claim.state !== "making").sort((a, b) => a.slot - b.slot);
  const now = useNow(list.some((s) => s.claim?.state === "show"));
  if (list.length === 0) return null;
  return (
    <section class="tv-claims" data-testid="tv-claims" aria-label="Guests: keep your rewards">
      <p class="tv-claims__head">
        Guests: scan to keep your Supplies, or type your code at <b data-testid="tv-claims-addr">{tvLinkAddress()}</b>
      </p>
      <ul class="tv-claims__row">
        {list.map((s) => {
          const c = s.claim as ClaimView;
          return (
            <li key={s.chair} class={`tv-claim tv-claim--${c.state}`} data-testid="tv-claim" data-state={c.state} style={{ borderTopColor: s.slot >= 0 ? SLOT_COLOR_CSS[s.slot] : "transparent" }}>
              <div class="tv-claim__qr" style={{ width: `${45 * px}px`, height: `${45 * px}px` }}>
                {c.state === "show" && c.link !== "" ? <TvQr link={c.link} px={px} label="Code to keep a guest's rewards" /> : <span class="tv-claim__done">{c.state === "saved" ? "✓" : ""}</span>}
              </div>
              <p class="tv-claim__who">
                <span class="tv-claim__name" aria-label={s.slot >= 0 ? `${SLOT_COLOR_NAMES[s.slot]} survivor, ${s.name}` : s.name}>
                  {s.name}
                  {c.state === "show" ? ` · +${c.total}` : ""}
                </span>
                {c.state === "show" && <span class="tv-claim__time">{timeLeft(c.expiresAtMs, now)}</span>}
              </p>
              {c.state === "show" ? (
                <p class="tv-claim__code" data-testid="tv-claim-code">
                  {spacedCode(c.code)}
                </p>
              ) : (
                <p class="tv-claim__line" data-testid="tv-claim-line">
                  {claimLine(c)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
