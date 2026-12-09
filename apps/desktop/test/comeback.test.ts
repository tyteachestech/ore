import { describe, expect, test } from "bun:test";
import { COMEBACK_MIN_CHARS, comebackDue } from "../src/comeback-due";

describe("coming back after a break asks where he stopped", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
  const read = COMEBACK_MIN_CHARS + 1;

  test("a source last opened a week or more ago, read past its start and not finished, asks", () => {
    expect(comebackDue({ opened_at: ago(7), status: "reading" }, read, now)).toBe(true);
    expect(comebackDue({ opened_at: ago(40), status: "reading" }, 90_000, now)).toBe(true);
  });

  test("one opened within the week, finished, a chat, a preview, never opened, or barely started does not", () => {
    expect(comebackDue({ opened_at: ago(6.9), status: "reading" }, read, now)).toBe(false);
    expect(comebackDue({ opened_at: ago(30), status: "done" }, read, now)).toBe(false);
    expect(comebackDue({ opened_at: ago(30), status: "reading", chat: { vendor: "claude" } }, read, now)).toBe(false);
    expect(comebackDue({ opened_at: ago(30), status: "inbox", preview: true }, read, now)).toBe(false);
    expect(comebackDue({ status: "inbox" }, read, now)).toBe(false);
    expect(comebackDue({ opened_at: ago(30), status: "reading" }, COMEBACK_MIN_CHARS - 1, now)).toBe(false);
    expect(comebackDue({ opened_at: ago(30), status: "reading" }, undefined, now)).toBe(false);
    expect(comebackDue({ opened_at: "not a date", status: "reading" }, read, now)).toBe(false);
  });
});
