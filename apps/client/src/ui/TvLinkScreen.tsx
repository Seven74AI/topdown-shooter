import { useEffect, useRef, useState } from "preact/hooks";
import type { TvFindResponse, TvListEntry } from "@topdown/shared";
import { openAccount, openTvLink, uiStore, type UiScreen } from "./uiState";
import { ACCOUNT_TEXT, VIEW_TITLE } from "./accountModel";
import { TV_TEXT, cleanTvCode, isTvCode, needsAccount, tvWhen } from "./tvLinkModel";
import { accountStore } from "../net/accountStore";
import { progressStore } from "../net/progressStore";
import { acceptClaim, approveTicket, findTicket, listTvs, refuseTicket, removeTv, tvLinkErrorText } from "../net/tvLinkStore";

type AccountScreenState = Extract<UiScreen, { kind: "account" }>;

const goBack = (screen: AccountScreenState): void => uiStore.set(screen.back);

type Phase = { k: "looking" } | { k: "code" } | { k: "need" } | { k: "ask"; ticket: TvFindResponse } | { k: "done"; text: string };

/**
 * Story 17.5a (AC 3, 4, 8): the phone's side of "Sign in on the TV with your phone". A scanned link (`screen.ticket`)
 * goes straight to the question; without one the six-digit code is typed first. "Play as <name> on this TV?" with the
 * "Remember me on this TV" switch OFF, Yes / No; a claim code asks "Take +N Supplies?" instead. A guest (or a phone
 * that never played) is sent to Log in / Save my progress and comes back here. The server decides every outcome.
 */
export function TvLinkView({ screen }: { screen: AccountScreenState }) {
  const [phase, setPhase] = useState<Phase>(screen.ticket ? { k: "looking" } : { k: "code" });
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  const codeRef = useRef<HTMLInputElement>(null);
  const name = accountStore.get().username ?? "you";

  const look = (by: { ticketId: string } | { code: string }): void => {
    setBusy(true);
    setError(null);
    void findTicket(by).then((r) => {
      if (!live.current) return;
      setBusy(false);
      if (r.ok) return setPhase({ k: "ask", ticket: r.value });
      if (needsAccount(r.error)) return setPhase({ k: "need" });
      setError(tvLinkErrorText(r.error));
      setPhase({ k: "code" });
    });
  };
  useEffect(() => {
    live.current = true;
    if (screen.ticket) look({ ticketId: screen.ticket });
    return () => void (live.current = false);
    // once per mount: the screen is keyed by its ticket
  }, []);
  useEffect(() => {
    if (phase.k === "code") codeRef.current?.focus({ preventScroll: true });
  }, [phase.k]);

  const answer = <T,>(call: Promise<{ ok: true; value: T } | { ok: false; error: Parameters<typeof tvLinkErrorText>[0] }>, done: (value: T) => void): void => {
    if (busy) return;
    setBusy(true);
    setError(null);
    void call.then((r) => {
      if (!live.current) return;
      setBusy(false);
      if (r.ok) return done(r.value);
      if (needsAccount(r.error)) return setPhase({ k: "need" });
      setError(tvLinkErrorText(r.error));
      // A ticket that is gone can't be answered again: back to the code entry for a new one.
      if (r.error === "tv_ticket_gone" || r.error === "claim_nothing" || r.error === "already_played") setPhase({ k: "code" });
    });
  };

  if (phase.k === "ask" || phase.k === "done" || phase.k === "looking") {
    const t = phase.k === "ask" ? phase.ticket : null;
    return (
      <div class="menu ph ac ac--modal" role="dialog" aria-labelledby="ac-title" data-testid="tv-link">
        <div class="ac-card tvl-card">
          {phase.k === "looking" ? (
            <p id="ac-title" class="ac-card__line" data-testid="tvl-looking">
              {TV_TEXT.looking}
            </p>
          ) : phase.k === "done" ? (
            <>
              <h1 id="ac-title" class="ac-card__title tvl-title" data-testid="tvl-done">
                {phase.text}
              </h1>
              <div class="ac-card__row">
                <button type="button" data-pad-back class="ph-btn ph-btn--confirm ac-btn" onClick={() => goBack(screen)} data-testid="tvl-close">
                  {TV_TEXT.close}
                </button>
              </div>
            </>
          ) : t?.kind === "claim" ? (
            <>
              <h1 id="ac-title" class="ac-card__title tvl-title" data-testid="tvl-question">
                {TV_TEXT.claimQuestion(t.supplies ?? 0)}
              </h1>
              <p class="ac-card__line">{TV_TEXT.claimLine(name)}</p>
              {error ? (
                <p class="ac-error" role="alert" data-testid="tvl-error">
                  {error}
                </p>
              ) : null}
              <div class="ac-card__row">
                <button type="button" data-pad-back class="ph-btn ac-btn" disabled={busy} onClick={() => goBack(screen)} data-testid="tvl-no">
                  {TV_TEXT.noThanks}
                </button>
                <button
                  type="button"
                  class="ph-btn ph-btn--confirm ac-btn"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={() =>
                    answer(acceptClaim(t.ticketId), (v) => {
                      progressStore.accept(v.progress);
                      setPhase({ k: "done", text: TV_TEXT.claimed(v.supplies, name) });
                    })
                  }
                  data-testid="tvl-yes"
                >
                  {busy ? TV_TEXT.loading : TV_TEXT.take}
                </button>
              </div>
            </>
          ) : t ? (
            <>
              <h1 id="ac-title" class="ac-card__title tvl-title" data-testid="tvl-question">
                {TV_TEXT.question(name)}
              </h1>
              {t.label ? (
                <p class="ac-card__line" data-testid="tvl-label">
                  {TV_TEXT.tvLine(t.label)}
                </p>
              ) : null}
              <button type="button" role="switch" aria-checked={remember} class="in-run-menu__switch st-switch tvl-switch" onClick={() => setRemember((r) => !r)} data-testid="tvl-remember">
                <span>{TV_TEXT.remember}</span>
                <span class="in-run-menu__switch-track" aria-hidden="true">
                  <span class="in-run-menu__switch-thumb" />
                </span>
              </button>
              <p class="ac-note" data-testid="tvl-remember-note">
                {remember ? TV_TEXT.rememberOn : TV_TEXT.rememberOff}
              </p>
              {error ? (
                <p class="ac-error" role="alert" data-testid="tvl-error">
                  {error}
                </p>
              ) : null}
              <div class="ac-card__row">
                <button type="button" data-pad-back class="ph-btn ac-btn" disabled={busy} onClick={() => answer(refuseTicket(t.ticketId), () => goBack(screen))} data-testid="tvl-no">
                  {TV_TEXT.no}
                </button>
                <button type="button" class="ph-btn ph-btn--confirm ac-btn" disabled={busy} aria-busy={busy} onClick={() => answer(approveTicket(t.ticketId, remember), () => setPhase({ k: "done", text: TV_TEXT.signedIn }))} data-testid="tvl-yes">
                  {busy ? TV_TEXT.loading : TV_TEXT.yes}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    );
  }

  const submit = (e?: Event) => {
    e?.preventDefault();
    if (busy || !isTvCode(code)) return;
    look({ code });
  };
  return (
    <div class="menu ph ac" role="dialog" aria-labelledby="ac-title" data-testid="tv-code">
      <div class="ph-frame">
        <header class="ph-head ac-head">
          <button type="button" data-pad-back class="ph-back" aria-label={ACCOUNT_TEXT.back} onClick={() => goBack(screen)} data-testid="ac-back">
            <span aria-hidden="true">‹</span>
          </button>
          <h1 id="ac-title" class="ph-title ac-title">
            {VIEW_TITLE.tv}
          </h1>
          {phase.k === "code" ? (
            <button type="submit" form="tvl-form" class="ph-btn ph-btn--confirm ac-main" disabled={busy || !isTvCode(code)} aria-busy={busy} data-testid="ac-main">
              {busy ? TV_TEXT.loading : TV_TEXT.next}
            </button>
          ) : null}
        </header>
        <form id="tvl-form" class="ac-strip" onSubmit={submit} noValidate>
          {error ? (
            <p class="ac-error" role="alert" data-testid="tvl-error">
              {error}
            </p>
          ) : null}
          {phase.k === "need" ? (
            <>
              <p class="ac-card__line" data-testid="tvl-need">
                {TV_TEXT.need}
              </p>
              <div class="tvl-need">
                <button type="button" class="ph-btn ph-btn--confirm ac-btn" onClick={() => uiStore.set(openAccount("login", screen))} data-testid="tvl-login">
                  {ACCOUNT_TEXT.logIn}
                </button>
                <button type="button" class="ph-btn ac-btn" onClick={() => uiStore.set(openAccount("save", screen))} data-testid="tvl-save">
                  {ACCOUNT_TEXT.save}
                </button>
              </div>
            </>
          ) : (
            <div class="ac-fields">
              <label class="ac-field">
                <span class="ac-label">
                  {TV_TEXT.codeLabel} · {TV_TEXT.codeHint}
                </span>
                <input
                  ref={codeRef}
                  class="ac-input ac-input--code tvl-code"
                  type="text"
                  name="tv-code"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autocomplete="one-time-code"
                  spellcheck={false}
                  maxLength={8}
                  value={code}
                  onInput={(e) => setCode(cleanTvCode((e.currentTarget as HTMLInputElement).value))}
                  enterkeyhint="go"
                  data-testid="tvl-code"
                />
              </label>
            </div>
          )}
          <button type="submit" class="ac-hidden-submit" tabIndex={-1} aria-hidden="true" />
        </form>
      </div>
    </div>
  );
}

/**
 * Story 17.5a (AC 7): "My TVs" — every TV this account is signed in on (label, since when, remembered or until when)
 * with Remove, and "Enter a TV code" (the fallback when the QR code can't be scanned).
 */
export function TvListView({ screen }: { screen: AccountScreenState }) {
  const [tvs, setTvs] = useState<TvListEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const live = useRef(true);
  const load = (): void => {
    void listTvs().then((r) => {
      if (!live.current) return;
      if (r.ok) setTvs(r.value);
      else {
        setTvs([]);
        setError(tvLinkErrorText(r.error));
      }
    });
  };
  useEffect(() => {
    live.current = true;
    load();
    return () => void (live.current = false);
  }, []);
  const remove = (id: string): void => {
    if (removing !== null) return;
    setRemoving(id);
    setError(null);
    void removeTv(id).then((r) => {
      if (!live.current) return;
      setRemoving(null);
      if (r.ok) setTvs((list) => (list ?? []).filter((t) => t.id !== id));
      else setError(tvLinkErrorText(r.error));
    });
  };
  return (
    <div class="menu ph ac" role="dialog" aria-labelledby="ac-title" data-testid="tv-list">
      <div class="ph-frame">
        <header class="ph-head ac-head">
          <button type="button" data-pad-back class="ph-back" aria-label={ACCOUNT_TEXT.back} onClick={() => goBack(screen)} data-testid="ac-back">
            <span aria-hidden="true">‹</span>
          </button>
          <h1 id="ac-title" class="ph-title ac-title">
            {VIEW_TITLE.tvs}
          </h1>
          <button type="button" class="ph-btn ph-btn--confirm ac-main tvl-enter" onClick={() => uiStore.set(openTvLink(screen))} data-testid="tvl-enter-code">
            {TV_TEXT.enterCode}
          </button>
        </header>
        <div class="ac-strip">
          {error ? (
            <p class="ac-error" role="alert" data-testid="tvl-error">
              {error}
            </p>
          ) : null}
          {tvs === null ? (
            <p class="ac-note">{TV_TEXT.loading}</p>
          ) : tvs.length === 0 ? (
            <p class="ac-card__line" data-testid="tvl-empty">
              {TV_TEXT.empty}
            </p>
          ) : (
            <>
              <ul class="tvl-list" data-testid="tvl-list">
                {tvs.map((t) => (
                  <li class="tvl-row" key={t.id} data-testid="tvl-row">
                    <span class="tvl-row__text">
                      <b class="tvl-row__label">{t.label || "TV"}</b>
                      <span class="tvl-row__when">{tvWhen(t)}</span>
                    </span>
                    <button type="button" class="ph-btn ac-btn tvl-remove" disabled={removing !== null} aria-busy={removing === t.id} onClick={() => remove(t.id)} data-testid="tvl-remove">
                      {removing === t.id ? TV_TEXT.loading : TV_TEXT.remove}
                    </button>
                  </li>
                ))}
              </ul>
              <p class="ac-note">{TV_TEXT.listNote}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
