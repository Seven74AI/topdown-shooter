import { useEffect, useRef, useState } from "preact/hooks";
import { STARTING_MS, startButton } from "./startButton";
import { openProgress, openSurvivor, uiStore, type UiScreen } from "./uiState";
import { EDITOR_TEXT } from "./survivorEditorStore";
import { copyLink, share } from "./share";
import { cityErrorText, lobbyStore, lobbyView, type LobbySnapshot } from "../net/lobbyStore";
import { SLOT_COLOR_CSS, SLOT_COLOR_NAMES } from "../render/playerColors";
import { survivorPortraitUrl } from "../render/city/survivorPortrait";
import { lobbyLayout, type Insets, type Rect } from "./lobbyLayout";
import { districtCards, districtResetText, levelButtons, levelResetText } from "./districtModel";
import { CITY_CODE_LENGTH, RANDOM_CITY, difficultyName, districtName, loadBalance, parseCityCode } from "@topdown/shared";
import { MENU_TEXT, removeConfirmText } from "./menuItems";
import { TvSavesSheet, useTvSaves } from "./TvSaves";
import { HOST_TOAST_TEXT, HostToastWatch } from "./hostToast";

/** How long "Link copied" stays visible. */
const NOTICE_MS = 2000;
/** Dev builds let the host start alone (the dev server allows it too, Story 2.3). */
const ALLOW_SOLO_START = import.meta.env.DEV;

const place = (r: Rect): Record<string, string> => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });

/** The safe-area insets as CSS reports them (a probe with `padding: env(...)`), read on mount and resize. */
function readInsets(): Insets {
  if (typeof document === "undefined") return { left: 0, right: 0, top: 0, bottom: 0 };
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(probe);
  const s = getComputedStyle(probe);
  const out = { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
  probe.remove();
  return out;
}

function useViewport(): { w: number; h: number; inset: Insets } {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight, inset: readInsets() });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return vp;
}

/** Story 14.2: the levels' numbers, for their buttons. */
const LEVELS = loadBalance().waves.difficulty;

/**
 * Online lobby (Stories 2.1/2.3; Story 7.9: SC3 line-up cards with DP2's district line, Lumen LF5). Header: the
 * game code (Story 9.7g MF4: no link line; Copy / Share carry it), the district line, Leave. Four cards: each player's survivor drawn big on
 * asphalt inside the slot ring, the slot colour as a bar under the picture, slot chip + name, Ready / Not ready, the
 * Host and You tags ("You" is a white tag and a white keyline, never the orange accent); an open slot is a dashed card.
 * Buttons: Copy, Share, Ready, Start (host) — or "The host starts the game" for guests.
 */
export function LobbyScreen() {
  const [screen, setScreen] = useState<UiScreen>(uiStore.get());
  const [lobby, setLobby] = useState<LobbySnapshot>(lobbyStore.get());
  const [notice, setNotice] = useState("");
  const [cityNote, setCityNote] = useState(""); // Story 11.7: said on the Random city card (the notice lies under the sheet)
  const [sheet, setSheet] = useState(false); // Story 7.7: the DP2 district sheet
  // Story 16.8 (AC 7, 8): in a TV room the host opens a saved game here
  const tvHost = screen.kind === "lobby" && lobby.phase === "lobby" && lobbyStore.joinedInfo()?.controller === true && lobbyView(lobby, ALLOW_SOLO_START).isHost;
  const saves = useTvSaves(lobby, tvHost);
  const resuming = lobby.resumeWave > 0 || saves.opening !== "";
  const savesButton = tvHost && (resuming || saves.sheet || saves.list === null || (saves.list?.length ?? 0) > 0);
  const vp = useViewport();
  const [startTap, setStartTap] = useState<number | null>(null); // Stories 7.4/7.5: "Starting…" while the server reads progress
  const [confirmRemove, setConfirmRemove] = useState<{ playerId: string; name: string; who: number } | null>(null); // Story 8.3 (H2)
  const [hostWatch] = useState(() => new HostToastWatch()); // Story 8.3 (H1): "You are now the host", once
  const seenResume = useRef(lobby.resumeWave);
  useEffect(() => {
    if (startTap === null) return;
    const id = setTimeout(() => setStartTap(null), STARTING_MS);
    return () => clearTimeout(id);
  }, [startTap]);
  useEffect(() => uiStore.subscribe(setScreen), []);
  useEffect(() => lobbyStore.subscribe(setLobby), []);
  // Story 7.7 R3: "Back to Downtown: nobody here has District 2", once per notice from the server.
  useEffect(() => {
    if (lobby.districtResetSeq > 0 && lobby.districtReset) setNotice(districtResetText(lobby.districtReset));
  }, [lobby.districtResetSeq]);
  // Story 14.2: the picked level went down because its last holder left (a host's own pick is always an open one).
  const [seenLevel, setSeenLevel] = useState(lobby.difficulty);
  useEffect(() => {
    if (lobby.difficulty < seenLevel && (lobby.difficultyOpen & (1 << seenLevel)) === 0 && lobby.phase === "lobby" && lobby.players.length > 0) setNotice(levelResetText(seenLevel, lobby.difficulty));
    setSeenLevel(lobby.difficulty);
  }, [lobby.difficulty]);
  // Story 11.7: "This city is from an older version", once per refusal from the server.
  useEffect(() => {
    if (lobby.cityErrorSeq > 0) setCityNote(lobby.cityError);
  }, [lobby.cityErrorSeq]);
  useEffect(() => setCityNote(""), [lobby.cityCode, lobby.district]);
  useEffect(() => {
    if (!cityNote) return;
    const id = setTimeout(() => setCityNote(""), cityNote === CHECKING_CITY_TEXT ? CHECKING_MAX_MS : NOTICE_MS);
    return () => clearTimeout(id);
  }, [cityNote]);
  // Story 8.3 (H1, AC 9): the role moved to me (the host left): once, never on the first patch (the creator never sees it).
  useEffect(() => {
    const mine = lobby.players.find((p) => p.playerId === lobby.localPlayerId)?.slot;
    if (lobby.resumeWave !== seenResume.current) hostWatch.reset(); // Story 16.8: a saved game opened here moves the seats; the host is who it was
    seenResume.current = lobby.resumeWave;
    if (hostWatch.observe(lobby.hostSlot, mine)) setNotice(HOST_TOAST_TEXT);
  }, [lobby.hostSlot, lobby.localPlayerId, lobby.players]);
  // Story 8.3: a confirm for someone who has left meanwhile closes.
  useEffect(() => {
    if (lobby.resumeWave > 0 || saves.sheet) setSheet(false);
  }, [lobby.resumeWave, saves.sheet]);
  // Story 8.3: a confirm for someone who has left meanwhile closes. Story 16.8: or who sits elsewhere now.
  useEffect(() => {
    if (confirmRemove && !lobby.players.some((p) => p.playerId === confirmRemove.playerId && (p.who ?? 0) === confirmRemove.who)) setConfirmRemove(null);
  }, [lobby.players, confirmRemove]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);
  if (screen.kind !== "lobby") return null;

  const code = screen.code;
  const onCopy = async () => setNotice((await copyLink(code)) ? "Link copied" : "Couldn't copy the link");
  const onShare = async () => {
    const r = await share(code);
    if (r === "copied") setNotice("Link copied");
    else if (r === "failed") setNotice("Couldn't share the link");
  };
  const view = lobbyView(lobby, ALLOW_SOLO_START);
  const ready = view.me?.ready === true;
  const L = lobbyLayout(vp.w, vp.h, vp.inset);
  const isRandom = lobby.district === RANDOM_CITY;
  const pickedName = pickedDistrict(lobby);
  const sendCity = (text: string) => {
    const p = parseCityCode(text);
    if (text !== "" && !p.ok) return setCityNote(cityErrorText(p.reason)); // said at once; the server checks again
    setCityNote(text === "" ? "" : CHECKING_CITY_TEXT);
    lobbyStore.setCity(text);
  };
  const levelSuffix = lobby.difficulty > 0 ? ` · ${difficultyName(lobby.difficulty)}` : ""; // Story 14.2
  const levels = levelButtons(lobby.difficulty, lobby.difficultyOpen, view.isHost, LEVELS);
  const cards = districtCards(lobby.district, lobby.districtsOpen, view.isHost);

  return (
    <div class="menu lobby" role="dialog" aria-labelledby="lobby-title">
      <section class="lobby__panel lobby__code-panel" style={place(L.code)}>
        <h2 id="lobby-title" class="lobby__label">
          Game code
        </h2>
        <p class="lobby__code" aria-label={`Game code ${code.split("").join(" ")}`}>
          {code}
        </p>
      </section>
      {/* Story 7.7 (DP2): the district line opens the sheet; the host picks there, everyone sees the pick. */}
      {lobby.resumeWave > 0 ? (
        // Story 8.6 (E8-R1): a resumed run keeps its district: "Resuming · Downtown · wave 6" (no sheet).
        // Story 16.8: on the narrowest phones it is one small text over two lines, never cut.
        L.district.w < RESUME_LINE_MIN_W ? (
          <div class="lobby__panel lobby__district lobby__district--narrow" style={place(L.district)} data-testid="resume-line">
            <span>
              <span class="lobby__label--accent">Resuming · </span>
              {shortCityName(resumeLine(pickedName, lobby.resumeWave))}
            </span>
          </div>
        ) : (
        <div class="lobby__panel lobby__district" style={place(L.district)} data-testid="resume-line">
          <span class="lobby__district-thumb" aria-hidden="true" />
          <span class="lobby__district-text">
            <span class="lobby__label lobby__label--accent">Resuming{levelSuffix}</span>
            <span class="lobby__district-name">{resumeLine(pickedName, lobby.resumeWave)}</span>
          </span>
        </div>
        )
      ) : (
        <button type="button" class="lobby__panel lobby__district" style={place(L.district)} aria-label={`District ${pickedName}, difficulty ${difficultyName(lobby.difficulty)}. ${view.isHost ? "Change" : "See"} districts`} aria-expanded={sheet} onClick={() => {
            if (saves.sheet) saves.toggle();
            setSheet(!sheet);
          }}>
          <span class="lobby__district-thumb" aria-hidden="true" />
          <span class="lobby__district-text">
            <span class="lobby__label lobby__label--accent">{difficultyName(lobby.difficulty)}</span>
            <span class={`lobby__district-name${lobby.district === RANDOM_CITY ? " lobby__district-name--city" : ""}`}>{shortCityName(pickedName)}</span>
          </span>
        </button>
      )}
      {/* Story 7.3 (D2): spend Supplies between runs without leaving the room; beside Leave in the header. */}
      <button type="button" class="lobby__leave lobby__progress" style={place(L.progress)} onClick={() => uiStore.set(openProgress({ kind: "lobby", code }))}>
        Progress
      </button>
      {sheet && (
        <section class="lobby__panel district-sheet" style={place(L.sheet.panel)} aria-label="Districts" data-testid="district-sheet">
          <ul class="district-sheet__cards">
            {cards.map((d, i) => {
              const at = L.sheet.cards[i];
              if (!at) return null;
              const box = place({ x: at.x - L.sheet.panel.x, y: at.y - L.sheet.panel.y, w: at.w, h: at.h });
              return (
                <li key={d.id} style={box} class={`district-card district-card--${d.state}`}>
                  <button
                    type="button"
                    class="district-card__btn"
                    disabled={!d.pickable}
                    aria-pressed={d.state === "selected"}
                    onClick={() => {
                      lobbyStore.pickDistrict(d.id);
                      if (d.id !== RANDOM_CITY) setSheet(false); // Story 11.7: stay for the city code
                    }}
                  >
                    <span class="district-card__thumb" aria-hidden="true" />
                    <span class="district-card__name">{d.name}</span>
                    {d.id === RANDOM_CITY && cityNote ? (
                      <span class="district-card__line district-card__line--note" role="status">
                        {cityNote}
                      </span>
                    ) : (
                      d.line && <span class="district-card__line">{d.line}</span>
                    )}
                  </button>
                  {/* Story 11.7: the host can type the code of a city they liked; empty = a new city each run. */}
                  {d.id === RANDOM_CITY && isRandom && view.isHost ? (
                    <CityCodeForm key={lobby.cityCode} code={lobby.cityCode} onSend={sendCity} />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {/* Story 14.2: the difficulty, picked by the host like the district */}
          <div role="group" aria-label="Difficulty" data-testid="difficulty-row">
            {levels.map((d, i) => {
              const at = L.sheet.levels[i];
              if (!at) return null;
              return (
                <button
                  key={d.level}
                  type="button"
                  class={`level-btn level-btn--${d.state}`}
                  style={place({ x: at.x - L.sheet.panel.x, y: at.y - L.sheet.panel.y, w: at.w, h: at.h })}
                  disabled={!d.pickable}
                  aria-pressed={d.state === "selected"}
                  onClick={() => lobbyStore.pickDifficulty(d.level)}
                >
                  <span class="level-btn__name">{d.name}</span>
                  <span class="level-btn__line">{d.line}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <button type="button" class="lobby__leave" style={place(L.leave)} onClick={() => uiStore.request("leaveLobby")}>
        <span aria-hidden="true">◆ </span>Leave
      </button>
      <ul class="lobby__players" aria-label="Players">
        {view.rows.map((p, slot) => {
          const c = L.cards[slot];
          if (!c) return null;
          const at = (r: Rect): Record<string, string> => place({ x: r.x - c.card.x, y: r.y - c.card.y, w: r.w, h: r.h });
          if (!p)
            return (
              <li key={slot} class="lobby-card lobby-card--open" style={place(c.card)}>
                <span class="lobby-card__plus" style={at(c.picture)} aria-hidden="true">
                  +
                </span>
                <span class="lobby-card__open" style={at({ ...c.name, y: c.name.y - 8, h: c.name.h + 8 })}>
                  <span class="lobby-card__open-title">Open</span>
                  <span class="lobby-card__open-hint">Share the code</span>
                </span>
              </li>
            );
          const you = p.playerId === lobby.localPlayerId;
          const host = p.slot === lobby.hostSlot;
          const url = survivorPortraitUrl(p.look);
          return (
            <li
              key={slot}
              class={`lobby-card${you ? " lobby-card--you lobby-card--edit" : ""}`}
              style={place(c.card)}
              // Story 7.10 (AC 1, O4): tapping MY card opens the survivor editor; other players' cards do nothing.
              {...(you
                ? {
                    role: "button",
                    tabIndex: 0,
                    "aria-label": `${EDITOR_TEXT.edit}: ${p.name}`,
                    "data-testid": "lobby-my-card",
                    onClick: () => uiStore.set(openSurvivor({ kind: "lobby", code })),
                    onKeyDown: (e: KeyboardEvent) => {
                      if (e.key === "Enter" || e.key === " ") uiStore.set(openSurvivor({ kind: "lobby", code }));
                    },
                  }
                : {})}
            >
              <span class="lobby-card__ring" style={{ ...at(c.picture), borderColor: SLOT_COLOR_CSS[slot] }} role="img" aria-label={`${SLOT_COLOR_NAMES[slot]} survivor`}>
                {url && <img class="lobby-card__survivor" src={url} alt="" draggable={false} />}
              </span>
              <span class="lobby-card__tags">
                {host && <span class="lobby__tag">Host</span>}
                {you && <span class="lobby__tag lobby__tag--you">You</span>}
              </span>
              <span class="lobby-card__bar" style={{ ...at(c.bar), background: SLOT_COLOR_CSS[slot] }} />
              {/* Story 8.3 (H2, AC 11): the host removes another player (never themselves), with a confirm. */}
              {view.isHost && !you && (
                <button
                  type="button"
                  class="lobby-card__remove"
                  style={at(c.remove)}
                  aria-label={`${MENU_TEXT.remove} ${p.name}`}
                  data-testid="lobby-remove"
                  onClick={() => setConfirmRemove({ playerId: p.playerId, name: p.name, who: p.who ?? 0 })}
                >
                  ✕
                </button>
              )}
              <span class="lobby-card__name" style={at(c.name)}>
                <span class="lobby-card__who">
                  <span class="lobby-card__chip" style={{ background: SLOT_COLOR_CSS[slot] }}>
                    {slot + 1}
                  </span>
                  <span class="lobby__name">{p.name}</span>
                </span>
                <span class={`lobby__ready${p.ready ? " lobby__ready--on" : ""}`}>{p.ready ? "✓ Ready" : "Not ready"}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <button type="button" class="lobby__btn" style={place(L.copy)} onClick={onCopy}>
        {notice === "Link copied" ? "Copied" : "Copy"}
      </button>
      {savesButton ? (
        // Story 16.8: the TV shows the QR code, so its host's Share place holds the saved games (Copy still copies the link)
        <button
          type="button"
          class="lobby__btn lobby__saves"
          style={place(L.share)}
          aria-expanded={saves.sheet}
          data-testid="tv-saves-button"
          onClick={() => {
            if (resuming) return saves.cancel();
            setSheet(false);
            saves.toggle();
          }}
        >
          {resuming ? "Cancel resume" : "Saved games"}
        </button>
      ) : (
        <button type="button" class="lobby__btn" style={place(L.share)} onClick={onShare}>
          Share
        </button>
      )}
      <TvSavesSheet saves={saves} at={L.sheet.panel} />
      <button
        type="button"
        // Story 9.7g (designer G1): exactly one amber action per state: READY while I'm not ready (host or guest),
        // then the host's Start once it can start (lobbyMainAction)
        class={`lobby__btn${lobbyMainAction(ready, view.isHost, view.canStart) === "ready" ? " lobby__btn--primary" : ""}`}
        style={place(L.ready)}
        disabled={view.me === null}
        onClick={() => lobbyStore.setReady(!ready)}
      >
        {ready ? "Not ready" : "Ready"}
      </button>
      {view.isHost ? (
        <button
          type="button"
          class={`lobby__btn${lobbyMainAction(ready, view.isHost, view.canStart) === "start" ? " lobby__btn--primary" : ""} lobby__start`}
          style={place(L.start)}
          disabled={!view.canStart || saves.opening !== "" || startButton(startTap, performance.now()).starting}
          title={view.startHint ?? undefined}
          aria-label={view.startHint ? `Start. ${view.startHint}` : "Start"}
          onClick={() => {
            setStartTap(performance.now()); // Stories 7.4/7.5: "Starting…" while the server reads progress
            lobbyStore.start();
          }}
        >
          <span>{startButton(startTap, performance.now()).label}</span>
          {view.startHintShort && <span class="lobby__start-hint">{view.startHintShort}</span>}
        </button>
      ) : (
        view.me && (
          <p class="lobby__hint" style={place(L.start)}>
            The host starts the game
          </p>
        )
      )}
      <p class="lobby__notice" aria-live="polite">
        {notice}
      </p>
      {confirmRemove && (
        <div class="in-run-menu" role="dialog" aria-modal="true" aria-labelledby="lobby-remove-title" data-testid="lobby-remove-confirm">
          <p id="lobby-remove-title" class="in-run-menu__title">
            {removeConfirmText(confirmRemove.name)}
          </p>
          <div class="in-run-menu__items">
            <button
              type="button"
              class="btn btn--danger"
              onClick={() => {
                lobbyStore.remove(confirmRemove.playerId, confirmRemove.who);
                setConfirmRemove(null);
              }}
            >
              {MENU_TEXT.remove}
            </button>
            <button type="button" class="btn btn--secondary" autofocus onClick={() => setConfirmRemove(null)}>
              {MENU_TEXT.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Story 9.7g (designer G1, 2026-11-29): the lobby's one amber action. Not ready yet: READY (host or guest). Ready: the
 * host's Start once it can start; otherwise none (Start waits, grey).
 */
export function lobbyMainAction(ready: boolean, isHost: boolean, canStart: boolean): "ready" | "start" | null {
  if (!ready) return "ready";
  return isHost && canStart ? "start" : null;
}

/** The picked district's name, with the city's code when it has one. */
export const pickedDistrict = (lobby: Pick<LobbySnapshot, "district" | "cityCode">): string => (lobby.district === RANDOM_CITY && lobby.cityCode ? `${districtName(RANDOM_CITY)} ${lobby.cityCode}` : districtName(lobby.district));

/** Story 8.6 (E8-R1): the resumed lobby's line under "Resuming". */
export const resumeLine = (district: string, wave: number): string => `${district} · wave ${wave}`;

/** "Random city K7QX3 · wave 12" beside its picture needs this much (CSS px). */
const RESUME_LINE_MIN_W = 290;

/** Story 11.7: "City code" + Use, or the code in use + New city. */
const CHECKING_CITY_TEXT = "Checking the code…";
/** The answer normally replaces it within 2 s; this only clears it if none comes. */
const CHECKING_MAX_MS = 10_000;

function CityCodeForm({ code, onSend }: { code: string; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  if (code)
    return (
      <div class="city-code">
        <span class="city-code__used">{code}</span>
        <button type="button" class="lobby__btn" aria-label="New city" onClick={() => onSend("")}>
          New
        </button>
      </div>
    );
  return (
    <form
      class="city-code"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSend(text.trim().toUpperCase());
      }}
    >
      <input class="city-code__input" aria-label="City code" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck={false} maxLength={CITY_CODE_LENGTH} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <button type="submit" class="lobby__btn" disabled={text.trim().length !== CITY_CODE_LENGTH}>
        Use
      </button>
    </form>
  );
}

/** The district line is narrow on small phones: "Random city K7QX3" reads "City K7QX3" there, so the code is never cut. */
const shortCityName = (name: string): string => name.replace(/^Random city (?=\S)/, "City ");
