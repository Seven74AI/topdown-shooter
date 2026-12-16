import type { FeedbackAnswer, FeedbackMineResponse, FeedbackRow, FeedbackVerdict } from "@topdown/shared/feedback";
import { FEEDBACK_COMMENT_MAX } from "@topdown/shared/feedback";
import { collectPicked } from "../gallery/collect";
import { fetchAll, fetchMine, sendAnswer } from "./api";
import { friendsOf, toCsv, totals, type AdminFilter } from "./admin";
import { SECTIONS, buildArtCatalog, PREVIEW_FRAMES, type ArtItem, type SectionKey } from "./catalog";
import { CardSaver, type SaveState } from "./saver";
import { MENU_IMAGES, MENU_SCREENS } from "./menus";
import { readyAudio, soundItems, type SoundItem } from "./sounds";
import "./feedback.css";
import "@fontsource/oswald/600.css";
import "@fontsource/oswald/700.css";

/**
 * Story 10.13: the assets feedback page (`/feedback`, a page of its own like the gallery: the game's bundle is
 * unchanged). Friends signed in to a game account go through every asset (drawn live by the game's own code, the
 * sounds and music played by its own audio code) and tap Keep or Rework, with an optional comment. `?admin` is the
 * designer's view: per asset how many said Rework, the comments, worst first. Every text a person typed (comments,
 * names) is set with textContent only.
 */
type Item = { id: string; section: SectionKey; title: string; art?: ArtItem; sound?: SoundItem; /** B9 = c: a menu screen's screenshot URL. */ shot?: string };
type Answer = { verdict: FeedbackVerdict; comment: string };

const COMMENT_SAVE_MS = 1200;
const STATUS_TEXT: Readonly<Record<SaveState, string>> = {
  idle: "",
  needs_verdict: "Tap Keep or Rework to save it",
  saving: "Saving…",
  saved: "Saved",
  limited: "Too fast: not saved. Wait a moment, then tap again",
  signed_out: "Signed out: not saved. Reload the page",
  failed: "Couldn't save: tap again",
};
const app = document.getElementById("app") as HTMLElement;
const answers = new Map<string, Answer>();
let items: Item[] = [];
let pictures = new Map<string, string>();
let todoOnly = false;
/** How far the drawing got (bake steps): the browser check waits for it step by step. */
let drawn = { done: 0, of: 0 };

/** A tiny element helper: text goes in with textContent, never as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function plate(cls = ""): HTMLDivElement {
  return el("div", `fb-plate ${cls}`.trim());
}

const gameLink = (): string => import.meta.env.BASE_URL ?? "/";

function message(title: string, text: string, link?: { href: string; label: string }): void {
  app.replaceChildren();
  const p = plate("fb-message");
  p.append(el("h1", "", title), el("p", "", text));
  if (link) {
    const a = el("a", "fb-btn fb-btn--amber", link.label);
    a.href = link.href;
    p.append(a);
  }
  app.append(p);
}

void start();

async function start(): Promise<void> {
  message("Asset feedback", "Loading…");
  const mine = await fetchMine();
  if (mine.kind === "sign_in") {
    message(
      "Sign in to give feedback",
      "This page is for friends with a game account. Open the game, tap Account and sign in (or save your progress with a name), then come back to this page on the same browser.",
      { href: gameLink(), label: "Open the game" },
    );
    return;
  }
  if (mine.kind !== "ok") {
    message("Asset feedback", mine.kind === "limited" ? "Too many requests. Wait a minute and reload." : "Couldn't reach the server. Check your connection and reload.");
    return;
  }
  for (const a of mine.value.answers) answers.set(a.assetId, { verdict: a.verdict, comment: a.comment });
  const admin = new URLSearchParams(location.search).has("admin");
  if (admin && !mine.value.admin) {
    message("Admin only", "This view is for the game's designer. Your own answers are on the feedback page.", { href: location.pathname, label: "Back to the feedback page" });
    return;
  }
  // B9 = c: the menu screenshots (files of the feedback build) show at once; the art comes when drawn
  const menus = MENU_SCREENS.map((m): Item => ({ id: `menus/${m.id}`, section: "menus", title: m.title, ...(MENU_IMAGES.has(m.id) ? { shot: MENU_IMAGES.get(m.id) as string } : {}) }));
  items = [...menus, ...soundItems().map((s): Item => ({ id: s.id, section: s.section, title: s.title, sound: s }))];
  if (admin) void adminView();
  else friendView(mine.value);
  await drawArt();
}

/** Draws every asset with the game's own code (a few seconds; longer on a phone), then shows the art sections. */
async function drawArt(): Promise<void> {
  try {
    const { frames, urls } = await collectPicked((all) => new Set(buildArtCatalog(all).flatMap((i) => i.preview)), (done, of) => (drawn = { done, of }));
    pictures = urls;
    const art = buildArtCatalog(frames).map((a): Item => ({ id: a.id, section: a.section, title: a.title, art: a }));
    items = [...art, ...items.filter((i) => !i.art)];
  } catch {
    const note = document.getElementById("fb-drawing");
    if (note) note.textContent = "Couldn't draw the pictures on this browser. Try a desktop browser; the sounds still work.";
    return;
  }
  document.dispatchEvent(new Event("fb-art"));
}

// ------------------------------------------------------------------------------------------------ friend view

function friendView(me: FeedbackMineResponse): void {
  app.replaceChildren();
  const head = plate("fb-head");
  const h1 = el("h1", "", "Asset feedback");
  const who = el("p", "fb-who", `Signed in as ${me.name}`);
  const help = el("p", "fb-help", "For each asset: Keep it as it is, or it needs Rework. A comment is optional (what's wrong, what you'd like). Your answers save as you tap; come back any time to change them.");
  const count = el("p", "fb-count");
  const bar = el("div", "fb-bar");
  const fill = el("i");
  bar.append(fill);
  const todo = el("label", "fb-check");
  const box = el("input");
  box.type = "checkbox";
  todo.append(box, document.createTextNode(" Not answered yet"));
  head.append(h1, who, help, count, bar, todo);
  if (me.admin) {
    const a = el("a", "fb-btn fb-btn--small", "Admin view");
    a.href = "?admin";
    head.append(a);
  }
  const toc = el("nav", "fb-toc");
  const list = el("main", "fb-list");
  const drawing = el("p", "fb-note", "Drawing the pictures with the game's own code… (a few seconds, longer on a phone)");
  drawing.id = "fb-drawing";
  app.append(head, toc, drawing, list);

  const updateCount = (): void => {
    const known = new Set(items.map((i) => i.id));
    let n = 0;
    for (const id of answers.keys()) if (known.has(id)) n++;
    const artReady = items.some((i) => i.art);
    count.textContent = artReady ? `${n} / ${items.length} answered` : `${n} answered · ${items.length}+ assets`;
    fill.style.width = `${items.length ? (100 * n) / items.length : 0}%`;
    toc.replaceChildren();
    for (const s of SECTIONS) {
      const of = items.filter((i) => i.section === s.key);
      if (of.length === 0) continue;
      const done = of.filter((i) => answers.has(i.id)).length;
      const a = el("a", done === of.length ? "fb-chip fb-chip--done" : "fb-chip", `${s.title} ${done}/${of.length}`);
      a.href = `#s-${s.key}`;
      toc.append(a);
    }
  };
  // Review M2: each card is built ONCE and kept (a draft comment, its focus, a pending save and its status survive the
  // art arriving and the filter): sections are made in page order as their items come, cards only hidden / shown.
  const cards = new Map<string, HTMLElement>();
  const sections = new Map<SectionKey, { sec: HTMLElement; grid: HTMLElement }>();
  const sectionFor = (key: SectionKey): HTMLElement => {
    const have = sections.get(key);
    if (have) return have.grid;
    const sec = el("section", "fb-section");
    sec.id = `s-${key}`;
    const s = SECTIONS.find((x) => x.key === key);
    sec.append(el("h2", "", s?.title ?? key));
    const grid = el("div", "fb-grid");
    sec.append(grid);
    sections.set(key, { sec, grid });
    const order = SECTIONS.findIndex((x) => x.key === key);
    const next = [...sections].filter(([k]) => SECTIONS.findIndex((x) => x.key === k) > order).sort(([a], [b]) => SECTIONS.findIndex((x) => x.key === a) - SECTIONS.findIndex((x) => x.key === b))[0];
    list.insertBefore(sec, next ? next[1].sec : null);
    return grid;
  };
  const render = (): void => {
    const added: [string, HTMLElement][] = [];
    for (const it of items) {
      if (cards.has(it.id)) continue;
      const c = card(it, updateCount);
      cards.set(it.id, c);
      added.push([it.id, c]);
      sectionFor(it.section).append(c);
    }
    applyFilter(added); // re-review R1-L2: only the new cards; a card the friend just answered stays on screen
    updateCount();
  };
  /**
   * "Not answered yet": hides the answered cards among `which` (every card on the toggle; only the newly built ones when
   * the art arrives), never on a tap.
   */
  const applyFilter = (which: Iterable<[string, HTMLElement]> = cards): void => {
    for (const [id, c] of which) c.hidden = todoOnly && answers.has(id);
    for (const { sec, grid } of sections.values()) sec.hidden = [...grid.children].every((c) => (c as HTMLElement).hidden);
  };
  box.addEventListener("change", () => {
    todoOnly = box.checked;
    applyFilter();
  });
  document.addEventListener("fb-art", () => {
    drawing.remove();
    render();
  });
  render();
}

function pictureWell(it: Item): HTMLElement {
  if (it.shot !== undefined) {
    const well = el("div", "fb-well fb-well--shot");
    const img = el("img");
    img.src = it.shot;
    img.alt = it.title;
    img.loading = "lazy";
    img.decoding = "async";
    well.append(img);
    return well;
  }
  const well = el("div", "fb-well");
  const frames = it.art?.frames ?? [];
  const shown = [...(it.art?.preview ?? []), ...frames].filter((id, i, a) => pictures.has(id) && a.indexOf(id) === i).slice(0, PREVIEW_FRAMES);
  for (const id of shown) {
    const img = el("img");
    img.src = pictures.get(id) as string;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    well.append(img);
  }
  if (frames.length > shown.length) well.append(el("small", "fb-more", `${frames.length} frames`));
  return well;
}

/**
 * Review L4: one sound at a time on the page. A tap stops whatever plays or loads (its button goes back to Play); a tap
 * on the button that plays or loads only stops it. A tap made stale by a newer one never starts its sound.
 */
let playing: { btn: HTMLButtonElement; token: number; stop: () => void } | null = null;
let playToken = 0;
const PLAY = "▶ Play";
function stopPlaying(): void {
  if (!playing) return;
  playing.stop();
  playing.btn.textContent = PLAY;
  playing = null;
}
function playButton(it: SoundItem): HTMLElement {
  const well = el("div", "fb-well fb-well--sound");
  const btn = el("button", "fb-btn fb-play", PLAY);
  btn.type = "button";
  btn.addEventListener("click", () => {
    const wasMe = playing?.btn === btn;
    stopPlaying();
    if (wasMe) return;
    const token = ++playToken;
    playing = { btn, token, stop: () => {} };
    btn.textContent = "Loading…";
    readyAudio()
      .then(() => {
        if (playing?.token !== token) return; // stopped or replaced while loading
        const stop = it.play();
        btn.textContent = "■ Stop";
        const t = setTimeout(() => {
          if (playing?.token === token) {
            btn.textContent = PLAY;
            playing = null;
          }
        }, it.seconds * 1000 + 300);
        playing.stop = () => {
          clearTimeout(t);
          stop();
        };
      })
      .catch(() => {
        if (playing?.token !== token) return;
        btn.textContent = PLAY;
        playing = null;
      });
  });
  well.append(btn);
  return well;
}

function card(it: Item, changed: () => void): HTMLElement {
  const c = el("article", "fb-card");
  c.dataset.id = it.id;
  c.append(it.sound ? playButton(it.sound) : pictureWell(it), el("h3", "", it.title));
  const row = el("div", "fb-verdict");
  const keep = el("button", "fb-btn fb-keep", "Keep");
  const rework = el("button", "fb-btn fb-rework", "Rework");
  keep.type = rework.type = "button";
  const comment = el("textarea", "fb-comment");
  comment.maxLength = FEEDBACK_COMMENT_MAX;
  comment.rows = 2;
  comment.placeholder = "Comment (optional)";
  const status = el("p", "fb-status");
  const a = answers.get(it.id);
  if (a) comment.value = a.comment;
  const paint = (): void => {
    const v = answers.get(it.id)?.verdict;
    keep.classList.toggle("on", v === "keep");
    rework.classList.toggle("on", v === "rework");
    keep.setAttribute("aria-pressed", String(v === "keep"));
    rework.setAttribute("aria-pressed", String(v === "rework"));
    c.classList.toggle("fb-card--done", v !== undefined);
  };
  // Review M1 / L1: one request at a time per card, the latest sent last; a failure rolls back to the server's answer
  const saver = new CardSaver(
    a,
    async (w) => (await sendAnswer(it.id, w.verdict, w.comment)).kind,
    (sv) => {
      if (sv.want) answers.set(it.id, { verdict: sv.want.verdict, comment: sv.want.comment.trim() });
      else answers.delete(it.id);
      paint();
      changed();
      status.textContent = STATUS_TEXT[sv.state];
      status.className = sv.state === "saved" ? "fb-status fb-status--ok" : sv.state === "limited" || sv.state === "signed_out" || sv.state === "failed" ? "fb-status fb-status--bad" : "fb-status";
    },
    COMMENT_SAVE_MS,
  );
  keep.addEventListener("click", () => saver.tap("keep", comment.value));
  rework.addEventListener("click", () => saver.tap("rework", comment.value));
  comment.addEventListener("input", () => saver.typed(comment.value, false));
  comment.addEventListener("blur", () => saver.typed(comment.value, true));
  row.append(keep, rework);
  c.append(row, comment, status);
  paint();
  return c;
}

// ------------------------------------------------------------------------------------------------- admin view

async function adminView(): Promise<void> {
  app.replaceChildren();
  const head = plate("fb-head");
  head.append(el("h1", "", "Asset feedback: admin"));
  const summary = el("p", "fb-count", "Loading the answers…");
  const filters = el("div", "fb-filters");
  const friend = el("select");
  const section = el("select");
  const csv = el("button", "fb-btn fb-btn--small", "Download CSV");
  csv.type = "button";
  const back = el("a", "fb-btn fb-btn--small", "My answers");
  back.href = location.pathname;
  filters.append(labelled("Friend", friend), labelled("Group", section), csv, back);
  head.append(summary, filters);
  const list = el("main", "fb-admin");
  app.append(head, list);

  const all = await fetchAll();
  if (all.kind !== "ok") {
    summary.textContent = all.kind === "forbidden" ? "Admin only." : "Couldn't load the answers. Reload to try again.";
    return;
  }
  const rows: readonly FeedbackRow[] = all.value.rows;
  const friends = friendsOf(rows);
  friend.append(option("", `Everyone (${friends.length})`));
  for (const f of friends) friend.append(option(f.username, `${f.name} @${f.username} (${f.answers})`)); // review L6: two friends may share a display name
  section.append(option("", "All groups"));
  for (const s of SECTIONS) section.append(option(s.key, s.title));
  const titles = (): Map<string, string> => new Map(items.map((i) => [i.id, i.title]));
  const render = (): void => {
    const filter: AdminFilter = { friend: friend.value, section: section.value as AdminFilter["section"] };
    const t = totals(rows, titles(), filter);
    summary.textContent = `${rows.length} answers from ${friends.length} friends · ${t.length} assets answered · most Rework first`;
    if (all.value.truncated) summary.textContent += ` · only the first ${rows.length} answers are shown (the assets most friends answered come first)`;
    list.replaceChildren();
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const a of t) {
      const r = el("article", "fb-row");
      const it = byId.get(a.assetId);
      r.append(it?.art || it?.shot ? pictureWell(it) : el("div", "fb-well fb-well--empty", it?.sound ? "♪" : ""));
      const body = el("div", "fb-row__body");
      const top = el("div", "fb-row__top");
      top.append(el("h3", "", a.title), el("span", "fb-tag fb-tag--rework", `Rework ${a.rework}`), el("span", "fb-tag", `Keep ${a.keep}`));
      body.append(top, el("p", "fb-row__id", a.assetId));
      const ul = el("ul", "fb-comments");
      for (const cm of a.comments) {
        const li = el("li", cm.verdict === "rework" ? "fb-c--rework" : "fb-c--keep");
        const meta = el("span", "fb-c__meta", `${cm.name} @${cm.username} · ${cm.verdict} · ${cm.at.slice(0, 10)}`);
        li.append(meta, el("span", "fb-c__text", cm.text));
        ul.append(li);
      }
      if (a.comments.length) body.append(ul);
      r.append(body);
      list.append(r);
    }
    if (t.length === 0) list.append(el("p", "fb-note", "No answers yet for this filter."));
  };
  friend.addEventListener("change", render);
  section.addEventListener("change", render);
  csv.addEventListener("click", () => {
    const blob = new Blob([toCsv(rows, titles())], { type: "text/csv;charset=utf-8" });
    const a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = `asset-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  document.addEventListener("fb-art", render);
  render();
}

function labelled(text: string, control: HTMLElement): HTMLElement {
  const l = el("label", "fb-field");
  l.append(el("span", "", text), control);
  return l;
}

function option(value: string, text: string): HTMLOptionElement {
  const o = el("option", "", text);
  o.value = value;
  return o;
}

/** For the browser check: what the page holds. */
Object.assign(window, { __feedback: { items: () => items, drawn: () => drawn, answers: () => [...answers].map(([assetId, a]): Pick<FeedbackAnswer, "assetId" | "verdict" | "comment"> => ({ assetId, ...a })) } });
