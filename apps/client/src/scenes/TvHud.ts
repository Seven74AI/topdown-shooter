import type * as Phaser from "phaser";
import { MAX_PLAYERS } from "@topdown/shared";
import { DOWNED_ROW_TOP_M } from "../render/statusIconPlan";
import { FRAME_PX, H1_FONT, HUD_PLATES, PlateView, SLICE_PLATE } from "../render/city/hudPlates";
import { SLOT_COLORS, SLOT_COLOR_CSS } from "../render/playerColors";
import type { EdgePlacer } from "../render/split/edgeMarks";
import { voteStore } from "../ui/voteModel";
import { bannerParts, newBannerParts } from "./bannerPlate";
import type { BossHud } from "./BossHud";
import type { HudModel } from "./hudModel";
import type { HudRect } from "./hudTopLayout";
import { bannerShowing } from "./twistCue";
import { BLOCK, TV, TvLayout, fitName, newTvShown, newTvTags, overSurvivor, placeTag, tvUnit } from "./tvHudLayout";
import { SEAT, seatText, tvWaveBits } from "./tvHudModel";

const INK = "#f2f4f6";
const DIM = "#b4bcc4";
const AMBER = "#f0a640";
const AMBER_RGB = 0xf0a640;
const DOWN = "#ff6b6b";
const READY = "#7fd483";
const FACE_RGB = 0x111316;
/** The H1 plate's glass is 0.80; the page's is 0.86: this much of the same under it. */
const FACE_UNDER = 0.3;
const TRACK_RGB = 0x3a3f46;
const HP_RGB = 0x4caf50;
const HP_LOW_RGB = 0xe53935;
const HP_LOW = 0.3;
const SEP_RGB = 0x6b727b;
const PULSE_RGB = 0xc81414;
const EXTRACT_RGB = 0x2e6b3a;
const STAY_RGB = 0x454c55;
const BOSS_BACK_RGB = 0x101012;
const BOSS_NOTCH_RGB = 0xf2c14e;
/** The boss bar's red from top to bottom; brighter when enraged; amber while it is stunned (as on a phone). */
const BOSS_FILL: readonly (readonly [number, number])[] = [[0xd8262b, 0x8f0f14], [0xff4a38, 0xd8261b], [0xffb52e, 0xd8892c]];
const STUN_FLASH_HZ = 4;
const STATUS_COLOR: readonly string[] = [INK, READY, DIM, AMBER, AMBER, DIM, DOWN, DOWN, DIM, DIM, DIM];
/** The H1 plate at 2 × its CSS size is the page's plate at 1080p (radius 6, bevel 2.8, ticks 14). */
const PLATE_K = 2;
/** Oswald's line box is centred this much (em) above the middle of its capitals. */
const CAP_DROP = 0.045;
/** Under the signs, over the names. */
const DEPTH = -900;
const TAG_DEPTH = -950;
const SIGN_DEPTH = -800;
const TAG_STROKE = "rgba(0,0,0,0.85)";
const TAG_STROKE_PX = 7;
/** How long a sign shows without a time of its own (the game sets one on a TV; this is for a banner that has none). */
const SIGN_MS = 1500;

type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;

/** One step towards see-through (`over` a survivor) or back. */
function eased(see: number, over: boolean, dtMs: number): number {
  const step = ((1 - TV.SEE_THROUGH) * dtMs) / TV.FADE_MS;
  return over ? Math.max(TV.SEE_THROUGH, see - step) : Math.min(1, see + step);
}

/** A plate and all that stands on it: shown, hidden and faded as one. */
class Block {
  readonly plate: PlateView;
  private readonly under: Img;
  private readonly parts: { o: Img | Txt; a: number }[] = [];
  /** Where it was drawn. */
  private x = NaN;
  private y = NaN;
  private w = 0;
  private h = 0;
  private on = false;
  private shownA = -1;
  /** 1 … `SEE_THROUGH`: it gives way to a survivor under it. */
  give = 1;

  constructor(
    scene: Phaser.Scene,
    private readonly depth: number,
  ) {
    this.under = scene.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0).setTint(FACE_RGB).setDepth(depth).setVisible(false);
    this.plate = new PlateView(scene, SLICE_PLATE, depth, false);
    this.add(this.under, FACE_UNDER);
  }

  add<T extends Img | Txt>(o: T, a = 1): T {
    o.setDepth(this.depth).setVisible(false);
    this.parts.push({ o, a });
    return o;
  }

  /** A part's own strength (it is shown with the next `fade`). */
  strength(o: Img | Txt, a: number): void {
    for (const p of this.parts)
      if (p.o === o && p.a !== a) {
        p.a = a;
        this.shownA = -1;
      }
  }

  /** Shown over `r` (w 0: hidden); true: its place or size changed. */
  place(r: Readonly<HudRect>, u: number): boolean {
    const on = r.w > 0;
    if (on !== this.on) {
      this.on = on;
      this.plate.setVisible(on);
      for (const p of this.parts) p.o.setVisible(on);
      this.shownA = -1;
      if (!on) this.give = 1;
    }
    if (!on || (r.x === this.x && r.y === this.y && r.w === this.w && r.h === this.h)) return false;
    this.x = r.x;
    this.y = r.y;
    this.w = r.w;
    this.h = r.h;
    this.plate.place(r.x, r.y, r.w, r.h, PLATE_K * u);
    this.under.setPosition(r.x + 3 * u, r.y + 3 * u).setDisplaySize(r.w - 6 * u, r.h - 6 * u);
    return true;
  }

  fade(over: boolean, dtMs: number, a = 1): void {
    if (!this.on) return;
    this.give = eased(this.give, over, dtMs);
    const alpha = this.give * a;
    if (alpha === this.shownA) return;
    this.shownA = alpha;
    this.plate.setAlpha(alpha);
    for (const p of this.parts) p.o.setAlpha(p.a * alpha);
  }

  /** Something of it changed size: laid out again at the next `place`. */
  dirty(): void {
    this.x = NaN;
  }
}

interface PlayerPlate {
  block: Block;
  pulse: Img;
  slotBar: Img;
  name: Txt;
  status: Txt;
  rim: Img;
  track: Img;
  fill: Img;
  cuts: Img[];
  shownName: string;
  shownState: number;
  shownSecs: number;
  shownHp: number;
  drawn: boolean;
}
interface Chip {
  block: Block;
  text: Txt;
  shown: string;
  shownColor: string;
  /** Its words' width at full size, and the room they were fitted to. */
  fullW: number;
  shownRoom: number;
}
interface Tag {
  name: Txt;
  secs: Txt;
  shownName: string;
  shownSecs: number;
}

/**
 * Story 16.6 part B: the TV's own display (designer picks PL A, TP A, BO A of `docs/art/tv-display`), in place of the phone's HUD.
 * One plate per player along the bottom edge in their colour, the wave with the news beside it at the top, the event's and the
 * vote's sign under it, and every survivor's name over them. `tvHudLayout.ts` says where. The objects are made once per scene, a
 * text is set and a plate laid out only on a change; nothing is allocated per frame. The boss's parts are `BossHud`'s.
 */
export class TvHud {
  readonly layout = new TvLayout();
  private readonly shown = newTvShown();
  private readonly texts: { t: Txt; px: number; stroke: number }[] = [];
  private readonly players: PlayerPlate[] = [];
  private readonly wave: Block;
  private readonly waveA: Txt;
  private readonly waveB: Txt;
  private readonly waveSep: Img;
  private readonly bits = { a: "", b: "", amber: false };
  private waveKey = -1;
  private readonly news: readonly [Chip, Chip];
  private readonly toast: Chip;
  private readonly sign: Block;
  private readonly signKicker: Txt;
  private readonly signTitle: Txt;
  private readonly signLine: Txt;
  private readonly signFoot: Img;
  private readonly signParts = newBannerParts();
  private shownBanner = "";
  private shownBannerAt = -1;
  private signW = 0;
  private signH = 0;
  private readonly vote: Block;
  private readonly voteTitle: Txt;
  private readonly voteLine: Txt;
  private readonly voteFoot: Img;
  private readonly voteBoxes: { box: Img; label: Txt; count: Txt }[] = [];
  private shownVote: unknown = null;
  private readonly bossBar: Block;
  private readonly bossName: Txt;
  private readonly bossBack: Img;
  private readonly bossFill: Img;
  private readonly bossNotch: Img;
  private shownBossHp = -1;
  private shownBossLook = -1;
  private shownBossName = "";
  private readonly tags: Tag[] = [];
  readonly tagAt = newTvTags();
  private readonly at = { x: 0, y: 0 };
  private w = 0;
  private h = 0;
  /** Canvas px per 1/1080 of the screen's height. */
  u = 1;
  private lastMs = 0;
  private bodyR = 0;
  /** The new zombie's card, which stands where the sign does (null: none), and how much is left of it over a survivor. */
  card: Readonly<HudRect> | null = null;
  cardSee = 1;
  /** The same for the sign of the boss's attack. */
  attackSee = 1;

  constructor(private readonly scene: Phaser.Scene) {
    this.u = tvUnit(scene.scale.width, scene.scale.height);
    const px = (): Img => scene.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const block = new Block(scene, DEPTH);
      const pulse = block.add(px().setTint(PULSE_RGB), 0);
      this.players.push({
        block,
        pulse,
        slotBar: block.add(px().setTint(SLOT_COLORS[slot] ?? 0xffffff)),
        rim: block.add(px().setTint(0x000000), 0.75),
        track: block.add(px().setTint(TRACK_RGB)),
        fill: block.add(px().setTint(HP_RGB)),
        cuts: [1, 2, 3].map(() => block.add(px().setTint(0x000000), 0.6)),
        name: block.add(this.text(34, INK).setOrigin(0, 0.5)),
        status: block.add(this.text(TV.MIN_PX, INK).setOrigin(1, 0.5)),
        shownName: "",
        shownState: -1,
        shownSecs: -1,
        shownHp: -1,
        drawn: false,
      });
      const tag = (size: number, color: string): Txt => this.text(size, color, TAG_STROKE_PX).setOrigin(0.5).setDepth(TAG_DEPTH).setVisible(false);
      this.tags.push({ name: tag(TV.TAG_PX, INK), secs: tag(TV.TAG_SECS_PX, DOWN), shownName: "", shownSecs: -1 });
    }
    this.wave = new Block(scene, DEPTH);
    this.waveSep = this.wave.add(px().setTint(SEP_RGB));
    this.waveA = this.wave.add(this.text(TV.WAVE_PX, INK).setOrigin(0, 0.5));
    this.waveB = this.wave.add(this.text(TV.WAVE_PX, INK).setOrigin(0, 0.5));
    const chip = (depth: number): Chip => {
      const block = new Block(scene, depth);
      return { block, text: block.add(this.text(TV.NEWS_PX, INK).setOrigin(0.5)), shown: "", shownColor: INK, fullW: 0, shownRoom: 0 };
    };
    this.news = [chip(DEPTH), chip(DEPTH)];
    this.toast = chip(SIGN_DEPTH);
    this.sign = new Block(scene, SIGN_DEPTH);
    this.signFoot = this.sign.add(px().setTint(AMBER_RGB));
    this.signKicker = this.sign.add(this.text(TV.SIGN_KICKER_PX, DIM).setOrigin(0.5));
    this.signTitle = this.sign.add(this.text(TV.SIGN_TITLE_PX, AMBER).setOrigin(0.5));
    this.signLine = this.sign.add(this.text(TV.SIGN_LINE_PX, INK).setOrigin(0.5).setAlign("center"));
    this.vote = new Block(scene, SIGN_DEPTH);
    this.voteFoot = this.vote.add(px().setTint(AMBER_RGB));
    this.voteTitle = this.vote.add(this.text(TV.SIGN_TITLE_PX, INK).setOrigin(0, 0.5));
    this.voteLine = this.vote.add(this.text(TV.SIGN_LINE_PX, AMBER).setOrigin(0, 0.5));
    for (const [word, rgb] of [["EXTRACT", EXTRACT_RGB], ["STAY", STAY_RGB]] as const) {
      const box = this.vote.add(px().setTint(rgb));
      this.voteBoxes.push({ box, label: this.vote.add(this.text(36, INK).setOrigin(0, 0.5)).setText(word), count: this.vote.add(this.text(50, INK).setOrigin(1, 0.5)) });
    }
    this.bossBar = new Block(scene, DEPTH);
    this.bossBack = this.bossBar.add(px().setTint(BOSS_BACK_RGB));
    this.bossFill = this.bossBar.add(px());
    this.bossNotch = this.bossBar.add(px().setTint(BOSS_NOTCH_RGB));
    this.bossName = this.bossBar.add(this.text(TV.NEWS_PX, INK).setOrigin(0.5));
  }

  /** A text of `px` page units in the display's letters. */
  private text(px: number, color: string, stroke = 0): Txt {
    const t = this.scene.add.text(0, 0, "", { fontFamily: H1_FONT, fontSize: `${Math.round(px * this.u)}px`, fontStyle: "600", color });
    if (stroke > 0) t.setStroke(TAG_STROKE, stroke * this.u);
    this.texts.push({ t, px, stroke });
    return t;
  }

  /** The screen's size or the letters changed: everything is measured and laid out again on the next frame. */
  relayout(): void {
    this.u = tvUnit(this.scene.scale.width, this.scene.scale.height);
    for (const { t, px, stroke } of this.texts) {
      t.setFontSize(Math.round(px * this.u));
      if (stroke > 0) t.setStroke(TAG_STROKE, stroke * this.u);
      t.updateText();
    }
    for (const p of this.players) {
      p.shownState = -1;
      p.block.dirty();
    }
    this.waveKey = -1;
    this.news[0].shown = this.news[1].shown = this.toast.shown = "";
    this.shownBannerAt = -1;
    this.shownVote = null;
    this.shownBossName = "";
    for (const b of [this.wave, this.news[0].block, this.news[1].block, this.toast.block, this.sign, this.vote, this.bossBar]) b.dirty();
  }

  private put(t: Txt, x: number, y: number, px: number): void {
    t.setPosition(x, y - CAP_DROP * px * this.u * t.scaleY);
  }

  /** One frame. `boss`: draws the fight's own parts on the places given here. */
  draw(m: HudModel, nowMs: number, bodyRadiusM: number, boss: BossHud | null): void {
    const { width, height } = this.scene.scale;
    if (width !== this.w || height !== this.h) {
      this.w = width;
      this.h = height;
      this.relayout();
    }
    this.bodyR = bodyRadiusM;
    const dt = Math.min(100, Math.max(0, nowMs - this.lastMs));
    this.lastMs = nowMs;
    const s = this.shown;
    const arrival = boss?.arrivalShows(m, nowMs) ?? false;
    s.boss = m.bossVisible || arrival;
    s.arrival = arrival;
    s.attack = m.bossVisible && boss?.attackShows(m) === true;
    this.words(m, nowMs);
    s.cardH = this.card?.h ?? 0;
    this.layout.update(width, height, s);
    this.tagsAt(m);
    this.place(m, nowMs, dt);
    this.drawTags(m);
  }

  /** What stands in the way of the marks at the edges of the views. */
  block(p: EdgePlacer): void {
    for (const r of this.layout.rects) if (r.w > 0) p.block(r.x, r.y, r.w, r.h);
    if (this.card) p.block(this.card.x, this.card.y, this.card.w, this.card.h);
  }

  /** The texts, set and measured on a change. */
  private words(m: HudModel, nowMs: number): void {
    const s = this.shown;
    const u = this.u;
    const phase = m.extracting ? 3 : m.voting ? 2 : m.buildSecs >= 0 ? 1 : 0;
    const key = ((m.wave * 4 + phase) * 2 + (m.endless ? 1 : 0)) * 100000 + (phase === 1 ? m.buildSecs : phase === 0 ? m.remaining : 0);
    if (key !== this.waveKey) {
      this.waveKey = key;
      tvWaveBits(m, this.bits);
      this.waveA.setText(this.bits.a);
      this.waveB.setText(this.bits.b).setColor(this.bits.amber ? AMBER : INK);
      s.waveW = this.waveA.width + (this.bits.b === "" ? 0 : this.waveB.width);
      s.waveTail = this.bits.b !== "";
      this.wave.dirty();
    }
    const tv = m.tv;
    s.seats = 0;
    if (tv)
      for (let slot = 0; slot < MAX_PLAYERS; slot++) {
        const seat = tv.seats[slot];
        if (seat?.on) s.seats |= 1 << slot;
      }
    // the sign: the banner, but not under the boss's arrival or the vote (each has its own)
    const signOn = bannerShowing(m, nowMs, SIGN_MS) && !s.arrival && !m.voting;
    if (signOn && (m.bannerText !== this.shownBanner || m.bannerAtMs !== this.shownBannerAt)) this.signWords(m);
    s.signW = signOn ? this.signW : 0;
    s.signH = signOn ? this.signH : 0;
    s.vote = this.voteWords();
    // the news: what goes on (its sign has gone), what the wave is, what can be won
    const event = tv && !(signOn && this.signParts.event) ? tv.event : "";
    const twist = tv && (!signOn || this.signParts.event) ? tv.twist : "";
    const goal = tv?.objective ?? "";
    const room = this.layout.newsRoom(this.shown.waveW + (2 * TV.WAVE_PAD + TV.WAVE_SEP) * u);
    s.newsL = this.chip(this.news[0], event || twist, AMBER, room);
    s.newsR = goal !== "" ? this.chip(this.news[1], goal, INK, room) : this.chip(this.news[1], event !== "" ? twist : "", AMBER, room);
    const color = m.toastLoot && m.toastSlot >= 0 ? (SLOT_COLOR_CSS[m.toastSlot] ?? INK) : INK;
    s.toastW = this.chip(this.toast, m.toastText, color, this.scene.scale.width - 2 * (TV.M + TV.NEWS_PAD) * u);
    if (m.bossName !== this.shownBossName) this.bossName.setText((this.shownBossName = m.bossName));
  }

  /** A chip's words; returns their width (0: none). Too long for `room`: smaller down to the smallest text, then cut. */
  private chip(c: Chip, s: string, color: string, room: number): number {
    if (s !== c.shown || color !== c.shownColor || (room !== c.shownRoom && c.fullW > Math.min(room, c.shownRoom))) {
      c.shown = s;
      c.shownColor = color;
      c.text.setColor(color).setScale(1).setText(s);
      c.fullW = c.text.width;
      if (c.fullW > room) {
        const k = Math.max(TV.MIN_PX / TV.NEWS_PX, room / c.fullW);
        c.text.setScale(k);
        c.text.setText(fitName(s, room / k, (t) => c.text.setText(t).width));
      }
      c.block.dirty();
    }
    c.shownRoom = room;
    return s === "" ? 0 : c.text.displayWidth;
  }

  private signWords(m: HudModel): void {
    this.shownBanner = m.bannerText;
    this.shownBannerAt = m.bannerAtMs;
    const u = this.u;
    const L = bannerParts(m.bannerText, m.bannerKicker, m.bannerSub, this.signParts);
    if (L.event) L.kicker = ""; // the sign says it by itself
    const max = Math.min(TV.SIGN_MAX_W * u, this.scene.scale.width - 2 * TV.M * u) - 2 * TV.SIGN_PAD * u;
    this.signKicker.setText(L.kicker);
    this.signTitle.setScale(1).setText(L.title).setColor(m.bannerColor || (L.event ? AMBER : INK));
    if (this.signTitle.width > max) this.signTitle.setScale(max / this.signTitle.width);
    this.signLine.setWordWrapWidth(max, true).setText(L.sub);
    const lines = L.sub === "" ? 0 : Math.max(1, Math.round(this.signLine.height / this.signLine.getTextMetrics().fontSize));
    this.signW = Math.max(TV.SIGN_W * u, Math.max(this.signTitle.displayWidth, L.sub ? this.signLine.width : 0, L.kicker ? this.signKicker.width : 0) + 2 * TV.SIGN_PAD * u);
    this.signH = (TV.SIGN_TITLE_H + (L.kicker ? TV.SIGN_KICKER_H : 0) + lines * TV.SIGN_LINE_H) * u;
    this.sign.strength(this.signFoot, L.event ? 1 : 0);
    this.sign.dirty();
  }

  /** The vote's words from the vote's own store (a new object only on a change); true: it is open. */
  private voteWords(): boolean {
    const v = voteStore.get();
    if (v !== this.shownVote) {
      this.shownVote = v;
      if (v.open) {
        const stay = v.result.startsWith("STAY");
        this.voteTitle.setText(v.result === "" ? "EVAC IS HERE" : stay ? "STAY" : "EXTRACT").setColor(v.result === "" ? INK : AMBER);
        this.voteLine.setText(v.result === "" ? `Vote on your phone · ${v.secondsLeft} s` : stay ? "Fight on: endless waves" : "Get to the helicopter");
        this.voteBoxes.forEach((b, j) => b.count.setText(String(v.chips.filter((c) => !c.dimmed && c.vote === j + 1).length)));
      }
    }
    return v.open;
  }

  /** Every block at its place, see-through where a survivor stands. */
  private place(m: HudModel, nowMs: number, dt: number): void {
    const R = this.layout.rects as HudRect[];
    const u = this.u;
    const ring = TV.RING_M * (m.split?.ppm ?? 1);
    const pulse = 0.25 + 0.15 * Math.sin((nowMs / 1000) * 6);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      this.playerPlate(m, slot, R[slot] as HudRect, pulse);
      this.settle(this.players[slot]!.block, R[slot] as HudRect, ring, dt);
    }
    const wave = R[BLOCK.WAVE] as HudRect;
    if (this.wave.place(wave, u)) {
      const cy = wave.y + wave.h / 2;
      this.put(this.waveA, wave.x + TV.WAVE_PAD * u, cy, TV.WAVE_PX);
      const x = wave.x + TV.WAVE_PAD * u + this.waveA.width;
      this.waveSep.setPosition(x + 19 * u, cy - 19 * u).setDisplaySize(3 * u, 38 * u);
      this.wave.strength(this.waveSep, this.bits.b === "" ? 0 : 1);
      this.put(this.waveB, x + TV.WAVE_SEP * u, cy, TV.WAVE_PX);
    }
    this.settle(this.wave, wave, ring, dt);
    this.chipAt(this.news[0], R[BLOCK.NEWS_L] as HudRect, ring, dt);
    this.chipAt(this.news[1], R[BLOCK.NEWS_R] as HudRect, ring, dt);
    this.chipAt(this.toast, R[BLOCK.TOAST] as HudRect, ring, dt);
    const sign = R[BLOCK.SIGN] as HudRect;
    this.signAt(this.shown.vote ? NOWHERE : sign, ring, dt);
    this.voteAt(this.shown.vote ? sign : NOWHERE, ring, dt);
    const bar = R[BLOCK.BOSS] as HudRect;
    if (this.bossBar.place(bar, u)) {
      this.put(this.bossName, bar.x + bar.w / 2, bar.y + 23 * u, TV.NEWS_PX);
      this.bossBack.setPosition(bar.x + 15 * u, bar.y + 43 * u).setDisplaySize(bar.w - 30 * u, 26 * u);
      this.bossFill.setPosition(bar.x + 18 * u, bar.y + 46 * u);
      this.bossNotch.setPosition(bar.x + bar.w / 2 - 2 * u, bar.y + 40 * u).setDisplaySize(4 * u, 32 * u);
      this.shownBossHp = -1;
    }
    if (bar.w > 0) {
      const hp = Math.round(Math.max(0, Math.min(1, m.bossHpFrac)) * 400);
      if (hp !== this.shownBossHp) this.bossFill.setDisplaySize(((bar.w - 36 * u) * (this.shownBossHp = hp)) / 400, 20 * u);
      const look = m.bossStunned && Math.floor((nowMs / 1000) * STUN_FLASH_HZ * 2) % 2 === 0 ? 2 : m.bossEnraged ? 1 : 0;
      if (look !== this.shownBossLook) {
        const [top, foot] = BOSS_FILL[(this.shownBossLook = look)]!;
        this.bossFill.setTint(top, top, foot, foot);
      }
    }
    this.settle(this.bossBar, bar, ring, dt, m.bossBarAlpha);
    this.attackSee = eased(this.attackSee, overSurvivor(R[BLOCK.ATTACK] as HudRect, this.tagAt, ring), dt);
    this.cardSee = eased(this.cardSee, this.card !== null && overSurvivor(this.card, this.tagAt, ring), dt);
  }

  private settle(b: Block, r: Readonly<HudRect>, ring: number, dt: number, a = 1): void {
    b.fade(overSurvivor(r, this.tagAt, ring), dt, a);
  }

  private chipAt(c: Chip, r: Readonly<HudRect>, ring: number, dt: number): void {
    if (c.block.place(r, this.u)) this.put(c.text, r.x + r.w / 2, r.y + r.h / 2, TV.NEWS_PX);
    this.settle(c.block, r, ring, dt);
  }

  private foot(f: Img, r: Readonly<HudRect>): void {
    f.setPosition(r.x + 5 * this.u, r.y + r.h - 8 * this.u).setDisplaySize(r.w - 10 * this.u, 5 * this.u);
  }

  private signAt(r: Readonly<HudRect>, ring: number, dt: number): void {
    const u = this.u;
    if (this.sign.place(r, u)) {
      const x = r.x + r.w / 2;
      const k = this.signParts.kicker === "" ? 0 : TV.SIGN_KICKER_H * u;
      this.put(this.signKicker, x, r.y + 28 * u, TV.SIGN_KICKER_PX);
      this.put(this.signTitle, x, r.y + k + 46 * u, TV.SIGN_TITLE_PX);
      this.put(this.signLine, x, r.y + k + 79 * u + (r.h - k - TV.SIGN_TITLE_H * u) / 2, TV.SIGN_LINE_PX);
      this.foot(this.signFoot, r);
    }
    this.settle(this.sign, r, ring, dt);
  }

  private voteAt(r: Readonly<HudRect>, ring: number, dt: number): void {
    const u = this.u;
    if (this.vote.place(r, u)) {
      this.put(this.voteTitle, r.x + 30 * u, r.y + 46 * u, TV.SIGN_TITLE_PX);
      this.put(this.voteLine, r.x + 30 * u, r.y + 101 * u, TV.SIGN_LINE_PX);
      this.foot(this.voteFoot, r);
      this.voteBoxes.forEach((b, j) => {
        const bw = (j === 0 ? 222 : 158) * u;
        const bx = r.x + r.w - (424 - j * 236) * u;
        const by = r.y + 34 * u;
        b.box.setPosition(bx, by).setDisplaySize(bw, 72 * u);
        this.put(b.label, bx + 20 * u, by + 36 * u, 36);
        this.put(b.count, bx + bw - 20 * u, by + 36 * u, 50);
      });
    }
    this.settle(this.vote, r, ring, dt);
  }

  private playerPlate(m: HudModel, slot: number, r: Readonly<HudRect>, pulse: number): void {
    const p = this.players[slot]!;
    const seat = m.tv?.seats[slot];
    const u = this.u;
    const moved = p.block.place(r, u);
    if (r.w <= 0 || !seat) return;
    if (moved) {
      p.pulse.setPosition(r.x + 3 * u, r.y + 3 * u).setDisplaySize(r.w - 6 * u, r.h - 6 * u);
      p.slotBar.setPosition(r.x + 8 * u, r.y + 8 * u).setDisplaySize(12 * u, r.h - 16 * u);
      const x = r.x + 32 * u;
      const y = r.y + 51 * u;
      const w = r.w - 46 * u;
      p.rim.setPosition(x - 2 * u, y - 2 * u).setDisplaySize(w + 4 * u, 18 * u);
      p.track.setPosition(x, y).setDisplaySize(w, 14 * u);
      p.fill.setPosition(x, y);
      p.cuts.forEach((c, i) => c.setPosition(x + (w * (i + 1)) / 4 - u, y).setDisplaySize(2 * u, 14 * u));
      p.shownState = -1;
      p.shownHp = -1;
    }
    if (seat.state !== p.shownState || seat.secs !== p.shownSecs || seat.name !== p.shownName) {
      const dim = seat.state === SEAT.LOST || seat.state === SEAT.OUT || seat.state === SEAT.JOINS ? 0.75 : 1;
      for (const o of [p.slotBar, p.name, p.status, p.track, p.fill]) p.block.strength(o, dim);
      p.shownState = seat.state;
      p.shownSecs = seat.secs;
      p.shownName = seat.name;
      p.status.setText(seatText(seat.state, seat.secs)).setColor(STATUS_COLOR[seat.state] ?? INK);
      const room = r.w - 46 * u - (p.status.text === "" ? 0 : p.status.width + 14 * u);
      p.name.setText(fitName(seat.name, room, (s) => p.name.setText(s).width));
      this.put(p.name, r.x + 32 * u, r.y + 27 * u, 34);
      this.put(p.status, r.x + r.w - 14 * u, r.y + 27 * u, TV.MIN_PX);
    }
    p.block.strength(p.pulse, seat.state === SEAT.DOWN ? pulse : 0);
    const hp = seat.hp > 0 ? Math.max(1, Math.round(seat.hp * 200)) : 0;
    if (hp !== p.shownHp) {
      p.shownHp = hp;
      p.fill.setTint(seat.hp > HP_LOW ? HP_RGB : HP_LOW_RGB).setDisplaySize(((r.w - 46 * u) * hp) / 200, 14 * u);
    }
  }

  /** Where every name stands; before the plates fade for them. */
  private tagsAt(m: HudModel): void {
    const map = m.split;
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const t = this.tagAt[slot]!;
      const tag = this.tags[slot]!;
      if (!map || map.layout.count === 0 || !map.here[slot]) {
        t.on = false;
        continue;
      }
      const down = (map.downed & (1 << slot)) !== 0;
      const seat = m.tv?.seats[slot];
      const name = seat?.on ? seat.name : "";
      if (name !== tag.shownName) tag.name.setText((tag.shownName = name));
      const secs = down && seat ? seat.secs : -1;
      if (secs !== tag.shownSecs) {
        tag.shownSecs = secs;
        if (secs >= 0) tag.secs.setText(`${secs} s`);
      }
      placeTag(this.layout, map, slot, Math.max(tag.name.width, down ? tag.secs.width : 0), down, this.bodyR + DOWNED_ROW_TOP_M, t, this.at);
    }
  }

  private drawTags(m: HudModel): void {
    const u = this.u;
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const t = this.tagAt[slot]!;
      const tag = this.tags[slot]!;
      const down = t.on && ((m.split?.downed ?? 0) & (1 << slot)) !== 0;
      if (tag.name.visible !== t.on) tag.name.setVisible(t.on);
      if (tag.secs.visible !== down) tag.secs.setVisible(down);
      if (!t.on) continue;
      const top = t.y - t.halfH;
      this.put(tag.name, t.x, top + 17 * u, TV.TAG_PX);
      if (down) this.put(tag.secs, t.x, top + 54 * u, TV.TAG_SECS_PX);
    }
  }
}
const NOWHERE: Readonly<HudRect> = { x: 0, y: 0, w: 0, h: 0 };
