import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { resultsSub, resultsTitle, uiStore, type UiScreen } from "./uiState";
import { dawnLookFor, dawnProgress } from "./dawnModel";
import { clientBalance } from "../debug/clientBalance";
import { SLOT_COLOR_CSS, SLOT_COLOR_NAMES } from "../render/playerColors";
import { formatSupplies, rewardsStore } from "../net/rewardsStore";
import { DEFAULT_DISTRICT, RANDOM_CITY, difficultyName, districtName, type RunRewards } from "@topdown/shared";
import { CUE_TEXT, lineAmount, rewardsView, scrollCue, trainingCell, type RewardsView, type ScrollCue } from "./rewardsModel";
import { REPORT_TEXT, ReportCard } from "./ReportScreen";
import { itemPortraitUrl } from "../render/city/survivorPortrait";
import { ACCOUNT_TEXT, showNudge } from "./accountModel";
import { accountStore, type AccountSnapshot } from "../net/accountStore";
import { openAccount } from "./uiState";
import { INSTALL_TEXT, installHintStore, showInstallHint, type InstallPlatform } from "../install/installHint";
import { WEAR_TEXT, canWear, isWorn, wearButton } from "./wearItModel";
import { wearItStore, type WearSnapshot } from "../net/wearItStore";
import { tvSeats } from "../net/tvSeats";
import { TvResultsSeats } from "./TvSeatPanels";
import { TvClaims } from "./TvSeatCard";

/**
 * Results after a team wipe (Story 2.8, FR11): the wave reached, then color dot, name and kills per
 * player (sorted by slot). Online: Back to lobby (the whole room goes back; a player who taps later
 * is already there). Solo: Restart, as in Epic 1. Story 3.10 (temporary until Epic 6's full
 * Results): after the last wave the title is "You held out!" with the wave reached under it, and
 * every row shows the money earned this run. Story 4.4: the run seed under the table.
 * Story 6.11: "Extracted" after the 4 s dawn (DW1 warm sunrise after wave 10, DW2 blue hour in
 * endless; a tap skips it, D6); Story 6.12: "Lost in the city" on the DW2 backdrop at once (D7).
 * Story 7.2 (AC 5, layout RW1 in Lumen LF5): two cards — the team card (title, table, button) and the "Run rewards"
 * card (`rewardsModel.ts`: Supplies, then the row groups later stories fill, brief 26). The rewards come from the
 * server's `run.rewards` (`net/rewardsStore.ts`), before or after the Results patch; until then "Saving…".
 */
export function ResultsScreen() {
  const [screen, setScreen] = useState<UiScreen>(uiStore.get());
  const [sent, setSent] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [now, setNow] = useState(() => performance.now());
  const [rewards, setRewards] = useState<RunRewards | null>(rewardsStore.get());
  const [reporting, setReporting] = useState(false);
  // Review L4: the Report card holds the keyboard — the note gets focus on open, Results is inert behind the card, and
  // focus comes back to Report a problem on close.
  const reportBtn = useRef<HTMLButtonElement>(null);
  const reportCard = useRef<HTMLDivElement>(null);
  const wasReporting = useRef(false);
  useEffect(() => {
    if (reporting) {
      wasReporting.current = true;
      reportCard.current?.querySelector<HTMLElement>("textarea, button")?.focus({ preventScroll: true });
    } else if (wasReporting.current) {
      wasReporting.current = false;
      reportBtn.current?.focus({ preventScroll: true });
    }
  }, [reporting]);
  useEffect(() => uiStore.subscribe(setScreen), []);
  useEffect(() => rewardsStore.subscribe(setRewards), []);
  const [account, setAccount] = useState<AccountSnapshot>(accountStore.get());
  useEffect(() => accountStore.subscribe(setAccount), []);
  useEffect(() => {
    setSent(false);
    setSkipped(false);
    setReporting(false);
    setNow(performance.now());
    if (screen.kind === "results") wearItStore.reset(); // Story 7.13: a new Results reads my look again
  }, [screen]);
  // Story 17.3 (B11): A on a TV seat's controller skips the dawn (nobody taps a TV).
  const [seatSkips, setSeatSkips] = useState(tvSeats.get().dawnSkips);
  useEffect(() => tvSeats.subscribe((s) => setSeatSkips(s.dawnSkips)), []);
  useEffect(() => {
    if (seatSkips > 0 && uiStore.get().kind === "results") setSkipped(true);
  }, [seatSkips]);
  const endsAt = screen.kind === "results" ? screen.dawnEndsAtMs : 0;
  const progress = screen.kind === "results" ? dawnProgress(now, endsAt, clientBalance().waves.evac.dawnS, skipped) : 1;
  useEffect(() => {
    if (progress >= 1) return;
    const id = requestAnimationFrame(() => setNow(performance.now())); // the dawn's 4 s only
    return () => cancelAnimationFrame(id);
  }, [progress]);
  // Story 10.5 (Q3 = C): the install hint, once ever, when the finished run's Results first show on a phone that can install.
  const [install, setInstall] = useState<InstallPlatform | null>(null);
  const shown = screen.kind === "results" && progress >= 1;
  useEffect(() => {
    if (!shown || (screen.kind === "results" && screen.tv)) return;
    const p = installHintStore.platform();
    if (!showInstallHint(p, installHintStore.stored())) return;
    installHintStore.markShown(); // used up now, whatever the player does with it
    setInstall(p);
  }, [shown]);
  if (screen.kind !== "results") return null;
  const look = dawnLookFor(screen.ending, screen.endless);
  if (progress < 1) {
    // The dawn over the live map (the helicopter lifts off underneath): darkness lifting + the look's light.
    return (
      <div class={`dawn dawn--${look}`} role="presentation" data-pad-layer="dawn" onPointerDown={() => setSkipped(true)} data-testid="dawn">
        <div class="dawn__dark" style={{ opacity: String(1 - progress * (look === "dw2" ? 0.75 : 0.82)) }} />
        <div class="dawn__light" style={{ opacity: String(progress) }} />
        {!screen.tv && (
          <p class="dawn__hint" data-pad-focus>
            Tap to skip
          </p>
        )}
      </div>
    );
  }
  const sub = resultsSub(screen);
  const cls = `game-over results rw${screen.ending === "extracted" ? " results--held" : screen.ending === "lost" ? " results--lost" : ""}`;
  const view = rewardsView(rewards, screen.online, screen.seed, undefined, (slot, seatId) => resultName(screen.rows, slot, seatId));
  // Story 9.7f (designer: "RS1 but move the team stat between the header and run reward"): ONE plate, read top to
  // bottom — outcome (pinned) → team → Run rewards → items / unlocks / Save my progress → seed / city code → Report a
  // problem + the primary (pinned foot).
  const head = (
    <>
      <div class="rw-head__main" data-order="outcome">
        <p class="rw-kicker">{screen.ending === "extracted" ? "Run complete" : "Run over"} · {screen.cityCode ? districtName(RANDOM_CITY) : districtName(DEFAULT_DISTRICT)}{screen.difficulty ? ` · ${difficultyName(screen.difficulty)}` : ""}</p>
        <h1 id="results-title">{resultsTitle(screen)}</h1>
        {screen.ending === "lost" ? <p class="results__sub">Rewards after wave 10 lost</p> : null}
      </div>
      {screen.ending !== "wiped" ? (
        <p class="rw-wave" aria-label={sub} data-pad-clear="">
          <span class="rw-wave__label">Wave</span>
          <span class="rw-wave__n">{screen.wave}</span>
        </p>
      ) : null}
    </>
  );
  const team = (
    <table class="results__table" data-order="team" aria-label="Team">
      <colgroup>
        <col />
        <col class="rw-col--kills" />
        <col class="rw-col--earned" />
        <col class="rw-col--train" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">Player</th>
          <th scope="col">Kills</th>
          <th scope="col">Earned</th>
          <th scope="col" class="rw-th--train">
            Train
          </th>
        </tr>
      </thead>
      <tbody>
        {screen.rows.map((r) => (
          <tr key={r.slot} class={r.slot === screen.mySlot ? "rw-row--me" : undefined}>
            <td class="results__name">
              <span class="rw-slot" style={{ background: SLOT_COLOR_CSS[r.slot] }} role="img" aria-label={SLOT_COLOR_NAMES[r.slot]}>
                {r.slot + 1}
              </span>
              <span class="rw-name">
                <span class="rw-name__text">{r.name}</span>
                {r.slot === screen.mySlot ? <span class="rw-you">You</span> : null}
              </span>
            </td>
            <td class="results__kills">{r.kills}</td>
            <td class="results__earned">${formatSupplies(r.earned)}</td>
            <TrainCell r={r} />
          </tr>
        ))}
      </tbody>
    </table>
  );
  const tail = (
    <p class="rw-seedrow" data-order="seed">
      <span class="results__seed">Run seed {screen.seed}</span>
      {screen.cityCode ? (
        <span class="rw-city" data-testid="city-code">
          City {screen.cityCode}
        </span>
      ) : null}
    </p>
  );
  // Story 16.6: on a TV nobody presses anything, and it earns nothing itself: outcome and team
  const foot = screen.tv ? (
    <>
      <TvClaims /> {/* Story 17.5b (GU A): a guest seat's code to keep this run's rewards */}
      <TvResultsSeats /> {/* Story 17.3: the seats' one button; 17.4: a card per seat */}
    </>
  ) : (
    <div class="rw-card__foot" data-order="report">
      <button ref={reportBtn} type="button" class="rw-report" aria-label={REPORT_TEXT.open} onClick={() => setReporting(true)} data-testid="results-report">
        <span class="rw-report__flag" aria-hidden="true" />
        {REPORT_TEXT.open}
      </button>
      {screen.online ? (
        <button
          type="button"
          class="btn rw-btn"
          disabled={sent}
          onClick={() => {
            setSent(true);
            uiStore.request("lobbyReturn");
          }}
        >
          Back to lobby
        </button>
      ) : (
        <button type="button" class="btn rw-btn" onClick={() => uiStore.request("restart")}>
          Restart
        </button>
      )}
    </div>
  );
  return (
    <div class={look !== "none" ? `results-backdrop results-backdrop--${look}` : undefined}>
      <div class={cls} role="dialog" aria-labelledby="results-title" inert={reporting}>
        <RunRewardsCard view={view} head={head} team={team} tail={tail} foot={foot} nudge={screen.online && rewards?.seed === screen.seed && showNudge(rewards, account) ? screen : null} install={install} onInstallDone={() => setInstall(null)} rewards={!screen.tv} />
      </div>
      {reporting ? (
        // Story 9.7f (F5; Story 10.6 names Results): 10.6's card over Results; Cancel / Esc / Close come back here.
        <div ref={reportCard} class="menu ph ac--modal st-modal rw-report-modal" role="dialog" aria-modal="true" aria-labelledby="rp-title" data-testid="results-report-card">
          <ReportCard onClose={() => setReporting(false)} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Story 9.7f (F3): a scrolling region with its cue strip under it — "More ▾" while more is below, "End" at the bottom,
 * nothing when it all fits. The strip is its own RW_CUE_H row (never over a row or a button).
 */
function Scroller({ class: cls, children, deps }: { class: string; children: ComponentChildren; deps: readonly unknown[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cue, setCue] = useState<ScrollCue>("none");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const up = () => setCue(scrollCue(el.scrollTop, el.clientHeight, el.scrollHeight));
    up();
    el.addEventListener("scroll", up, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(up);
    ro?.observe(el);
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver(up);
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      el.removeEventListener("scroll", up);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, deps);
  return (
    <>
      <div ref={ref} class={`rw-scroll ${cls}`}>
        {children}
      </div>
      {cue !== "none" ? (
        <p class={`rw-cue rw-cue--${cue}`} data-testid="scroll-cue" data-cue={cue} aria-hidden="true">
          {CUE_TEXT[cue]}
        </p>
      ) : null}
    </>
  );
}

/** Story 7.5 (T4, TL3): "10/20" (or a MAX chip) over four small bars, one per boost; the label spells the levels out. */
function TrainCell({ r }: { r: { training?: Parameters<typeof trainingCell>[0] } }) {
  const c = trainingCell(r.training);
  return (
    <td class="results__train" aria-label={c.label} title={c.label} data-testid="train-cell">
      <span class={`rw-train__n${c.maxed ? " rw-train__n--max" : ""}`} aria-hidden="true">
        {c.text}
      </span>
      <span class="rw-train__bars" aria-hidden="true">
        {c.bars.map((f, i) => (
          <span key={i} class="rw-train__bar">
            <span class="rw-train__fill" style={{ width: `${Math.round(f * 100)}%` }} />
          </span>
        ))}
      </span>
    </td>
  );
}

/**
 * Stories 7.11 / 7.12: a found or granted part's picture — the default survivor wearing it (7.9's portrait drawing;
 * 7.10's `partTileUrl` close-up replaces it when it lands). A Collector row shows the bag badge instead.
 */
function ItemPicture({ partKey }: { partKey: string | null }) {
  const url = partKey ? itemPortraitUrl(partKey) : null;
  return url ? <img class="rw-item__pic" src={url} alt="" /> : <span class="rw-item__pic rw-item__pic--bag" aria-hidden="true" />;
}

/**
 * Story 7.2 (AC 5) → Story 9.7f (RS1, team first): the one plate — `head` (the outcome, pinned), then one scrolling
 * column in the fixed order: `team`, Run rewards (headline, breakdown with the Rookie bonus line, TOTAL alone on its
 * row), new items and unlocks, Save my progress, the install hint, `tail` (seed / city code); then `foot` (pinned).
 */
export function RunRewardsCard({
  view,
  rewards = true,
  head = null,
  team = null,
  tail = null,
  foot = null,
  nudge = null,
  install = null,
  onInstallDone,
}: {
  view: RewardsView;
  /** Story 16.6: false on a TV: no Run rewards part (each phone shows its own). */
  rewards?: boolean;
  /** Story 9.7f (RS1): the pinned outcome head (kicker, title, wave)… */
  head?: ComponentChildren;
  /** …the team table, first in the scroll (before Run rewards)… */
  team?: ComponentChildren;
  /** …the seed / city code row, last in the scroll… */
  tail?: ComponentChildren;
  /** …and the pinned foot (Report a problem, the primary). */
  foot?: ComponentChildren;
  /** Story 7.6 (AC 10): the Results screen to come back to, when the nudge shows. */
  nudge?: UiScreen | null;
  /** Story 10.5 (Q3 = C): the install hint's kind, when it shows (last row). */
  install?: InstallPlatform | null;
  onInstallDone?: () => void;
}) {
  // Story 7.13 (W1): Wear it only on an online run's saved rewards (never practice solo or an unsaved run)
  const [wear, setWear] = useState<WearSnapshot | null>(view.state === "saved" ? wearItStore.get() : null);
  useEffect(() => {
    if (view.state !== "saved") return setWear(null);
    setWear(wearItStore.get());
    return wearItStore.subscribe(setWear);
  }, [view.state]);
  return (
    <section class={`rw-card rw-card--rewards rw--${view.state}${rewards ? "" : " rw--team"}`} aria-labelledby={rewards ? "rw-title" : "results-title"} data-testid="run-rewards" data-state={view.state}>
      {head ? <header class="rw-card__head rw-card__head--outcome">{head}</header> : null}
      <Scroller class="rw-body" deps={[view, nudge, install]}>
        {team}
        {rewards && (
          <div class="rw-group rw-group--supplies" data-group="supplies" data-order="rewards">
            <h2 id="rw-title" class="rw-sec">
              <span class="rw-crate" aria-hidden="true" />
              Run rewards
            </h2>
            {view.state === "saved" ? (
              <>
                <p class="rw-big">
                  <span class="rw-big__n">{view.headline}</span>
                  <span class="rw-big__unit">
                    <span class="rw-big__earned">Earned</span>
                    <span>Supplies</span>
                  </span>
                </p>
                <ul class="rw-lines">
                  {view.lines.map((l) => (
                    <li key={l.key} class="rw-line">
                      <span class="rw-line__label">{l.label}</span>
                      <span class="rw-line__bar" aria-hidden="true">
                        <span class="rw-line__fill" style={{ width: `${Math.round(l.frac * 100)}%` }} />
                      </span>
                      <span class="rw-line__amount">{lineAmount(l.amount)}</span>
                    </li>
                  ))}
                  {view.rookie ? (
                    // Story 9.7f (owned bug + F4): the Rookie bonus is its own line — never on the TOTAL row
                    <li class="rw-line rw-line--rookie" data-testid="rookie-badge">
                      <span class="rw-line__label">Rookie bonus</span>
                      <span class="rw-rookie__x">{view.rookieX}</span>
                      <span class="rw-line__amount">{view.rookieAmount}</span>
                    </li>
                  ) : null}
                </ul>
                <p class="rw-totalrow" aria-label={`Total: ${view.total} Supplies`}>
                  <span class="rw-crate" aria-hidden="true" />
                  <span class="rw-total__label">Total</span>
                  <span class="rw-total__n">{view.total}</span>
                </p>
                {view.note ? (
                  <p class="rw-note" data-testid="rewards-note">
                    {view.note}
                  </p>
                ) : null}
              </>
            ) : (
              <p class={`rw-status rw-status--${view.state}`} role="status">
                {view.status}
              </p>
            )}
          </div>
        )}
        {view.items.length > 0 ? (
          <ul class="rw-group rw-group--items" data-group="items" data-testid="rewards-items" data-order="items">
            {view.items.map((it, i) => (
              <li key={`${it.kind}${i}`} class={`rw-item rw-item--${it.kind}${it.big ? " rw-item--big" : ""}${wear && it.key !== null && canWear(it, view.state) ? " rw-item--wear" : ""}`}>
                <ItemPicture partKey={it.key} />
                <span class="rw-item__text">
                  {/* Story 9.7f (7.13 L2): kicker + name on their own lines; the text stays the whole game line */}
                  <span class="rw-item__line">
                    {it.kicker ? (
                      <span class="rw-item__kicker" style={it.slot >= 0 ? { color: SLOT_COLOR_CSS[it.slot] } : undefined}>
                        {it.kicker}
                        <span class="rw-item__sep">: </span>
                      </span>
                    ) : null}
                    <span class="rw-item__name">{it.name}</span>
                  </span>
                  {it.sub ? <span class="rw-item__sub">{it.sub}</span> : null}
                  {it.key !== null && wear?.failed === it.key ? (
                    <span class="rw-item__fail" role="alert" data-testid="wear-failed">
                      {WEAR_TEXT.failed}
                    </span>
                  ) : null}
                </span>
                {wear && it.key !== null && canWear(it, view.state) ? <WearButton partKey={it.key} wear={wear} /> : null}
              </li>
            ))}
          </ul>
        ) : null}
        {view.unlockLine || view.unlocks.length > 0 ? (
          <div class="rw-group rw-group--unlocks" data-group="unlocks" data-testid="rewards-unlocks" data-order="items">
            {/* Story 7.4's line first, then 7.7's districts (brief 26 group 3). */}
            {view.unlockLine ? (
              <p class="rw-unlock" data-testid="unlock-line">
                {view.unlockLine}
              </p>
            ) : null}
            {view.unlocks.map((u) => (
              <p key={u.id} class="rw-unlock rw-unlock--district">
                <span class="rw-unlock__line">{u.text}</span>
                {u.sub ? <span class="rw-unlock__sub">{u.sub}</span> : null}
              </p>
            ))}
          </div>
        ) : null}
        {nudge ? (
          <p class="rw-nudge" data-testid="rewards-nudge">
            <span class="rw-nudge__text">{ACCOUNT_TEXT.nudgeLine}</span>
            <button type="button" class="ph-btn rw-nudge__btn" onClick={() => uiStore.set(openAccount("save", nudge))}>
              {ACCOUNT_TEXT.save}
            </button>
          </p>
        ) : null}
        {install ? (
          <p class="rw-install" data-testid="install-hint" data-platform={install}>
            <span class="rw-install__icon" aria-hidden="true" />
            <span class="rw-install__text">{INSTALL_TEXT[install]}</span>
            <button type="button" class="rw-install__x" aria-label={INSTALL_TEXT.dismiss} title={INSTALL_TEXT.dismiss} onClick={() => onInstallDone?.()}>
              ✕
            </button>
            {install === "android" ? (
              <button
                type="button"
                class="ph-btn rw-install__btn"
                onClick={() => {
                  void installHintStore.install();
                  onInstallDone?.();
                }}
              >
                {INSTALL_TEXT.install}
              </button>
            ) : null}
          </p>
        ) : null}
        {tail}
      </Scroller>
      {foot}
    </section>
  );
}

/** Story 7.13 (7.11 D8): "Wear it" → "Wearing" on my new item's row (≥ 44 × 44 px). */
function WearButton({ partKey, wear }: { partKey: string; wear: WearSnapshot }) {
  const b = wearButton({ worn: isWorn(wear.look, partKey), busy: wear.busy === partKey });
  return (
    <button
      type="button"
      class={`ph-btn rw-item__wear${b.label === WEAR_TEXT.wearing ? " rw-item__wear--on" : ""}`}
      disabled={b.disabled || wear.busy !== null}
      aria-busy={wear.busy === partKey}
      data-testid="wear-it"
      data-key={partKey}
      onClick={() => void wearItStore.wear(partKey)}
    >
      {b.label}
    </button>
  );
}

/**
 * PR #9 review L1: the Results name of a teammate's find — by the finder's seat id when the message has one (a seat no
 * longer in the run → "" → "A teammate"), else by slot (an older server).
 */
export function resultName(rows: readonly { readonly slot: number; readonly name: string; readonly seat?: string }[], slot: number, seatId?: string): string {
  if (seatId !== undefined) return rows.find((r) => r.seat === seatId)?.name ?? "";
  return rows.find((r) => r.slot === slot)?.name ?? "";
}
