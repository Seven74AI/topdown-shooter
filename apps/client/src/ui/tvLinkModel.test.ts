import { describe, expect, it } from "vitest";
import { TV_TEXT, cleanTvCode, inTvFlow, isTvCode, needsAccount, tvWhen } from "./tvLinkModel";
import { openAccount, openTvLink, type UiScreen } from "./uiState";
import { inRoom } from "./accountModel";

describe("tvLinkModel (Story 17.5a)", () => {
  it("the question names the account, and the switch text says what Off and On mean", () => {
    expect(TV_TEXT.question("mo_42")).toBe("Play as mo_42 on this TV?");
    expect(TV_TEXT.rememberOff).toMatch(/12 hours/);
    expect(TV_TEXT.claimQuestion(180)).toBe("Take +180 Supplies?");
  });

  it("the code field keeps six digits of whatever is typed or pasted", () => {
    expect(cleanTvCode("12 34-56")).toBe("123456");
    expect(cleanTvCode("abc1234567")).toBe("123456");
    expect(isTvCode(cleanTvCode("12345"))).toBe(false);
    expect(isTvCode("123456")).toBe(true);
  });

  it("a TV's second line: remembered, or until when", () => {
    const created = Date.UTC(2026, 11, 29, 12);
    expect(tvWhen({ createdAt: created, remembered: true, expiresAt: null }, "en-GB")).toBe("Remembered · since 29 Dec");
    expect(tvWhen({ createdAt: created, remembered: false, expiresAt: created + 12 * 3_600_000 }, "en-GB")).toMatch(/^Until (29|30) Dec, \d\d:\d\d · since 29 Dec$/);
  });

  it("a refusal for a guest or a phone without an account asks to log in; the others are shown", () => {
    expect(needsAccount("need_account")).toBe(true);
    expect(needsAccount("no_account")).toBe(true);
    expect(needsAccount("tv_ticket_gone")).toBe(false);
    expect(needsAccount("offline")).toBe(false);
  });
});

describe("the TV screens in the screen model (Story 17.5a)", () => {
  const start: UiScreen = { kind: "start" };
  const id = "0123456789abcdef0123456789abcdef";

  it("a scanned link opens the question over the start screen; no ticket = the code entry", () => {
    expect(openTvLink(start, id)).toEqual({ kind: "account", view: "tv", back: start, ticket: id });
    expect(openTvLink(start)).toEqual({ kind: "account", view: "tv", back: start });
    expect(openTvLink(start, "")).toEqual({ kind: "account", view: "tv", back: start });
  });

  it("Log in from the question comes back to the question (also through Forgot password and the code card)", () => {
    const tv = openTvLink(start, id);
    const login = openAccount("login", tv);
    expect(login).toMatchObject({ view: "login", back: tv });
    const forgot = openAccount("forgot", login);
    expect(forgot).toMatchObject({ view: "forgot", back: tv });
    expect(openAccount("code", forgot, "ABCD", true)).toMatchObject({ view: "code", back: tv });
    expect(openAccount("code", openAccount("save", tv), "ABCD")).toMatchObject({ view: "code", back: tv });
  });

  it("My TVs → Enter a TV code → back to My TVs; other account screens still never return to a form", () => {
    const list = openAccount("tvs", start);
    expect(openTvLink(list)).toMatchObject({ view: "tv", back: list });
    expect(openAccount("logout", openAccount("login", start))).toMatchObject({ view: "logout", back: start });
  });

  it("the TV screens and the forms opened from them are shown upright; every other screen is not", () => {
    const tv = openTvLink(start, id);
    for (const s of [tv, openAccount("tvs", start), openAccount("login", tv), openAccount("forgot", openAccount("login", tv)), openAccount("code", openAccount("save", tv), "ABCD")]) expect(inTvFlow(s)).toBe(true);
    for (const s of [start, openAccount("login", start), openAccount("logout", start), { kind: "lobby", code: "ABCD" } as UiScreen]) expect(inTvFlow(s)).toBe(false);
  });

  it("a TV screen opened from a lobby still counts as in a room for the forms behind it (Log in is refused there)", () => {
    const lobby: UiScreen = { kind: "progress", back: { kind: "lobby", code: "ABCD" } };
    expect(inRoom(openTvLink(lobby, id))).toBe(true);
    expect(inRoom(openTvLink(start, id))).toBe(false);
  });
});
