import { expect, test } from "bun:test";
import { answered } from "../src/ore";
import { errorText } from "../src/util";

// Codex sweep 6: an AI command that printed nothing came back as null, and the screen read its reply inside a
// state updater, where the throw escaped every catch: Ask took Review down ("null is not an object"), and the
// tutor's turn waited forever with Stop doing nothing.
test("F330: an AI reply, grade or check that comes back empty is a failure the screen can say, never a null to read", () => {
  for (const args of [["ask", "c1"], ["tutor", "Why?"], ["grade", "c1"], ["check", "s1", "1"], ["key-points", "s1"], ["explain", "s1"], ["recap", "s1", "--to", "900"], ["full-point", "a1"], ["research", "q1"], ["ask-library", "Why?"], ["recall", "s1", "--feedback"]]) {
    let e: unknown;
    try {
      answered(args, null);
    } catch (x) {
      e = x;
    }
    expect({ args, said: errorText(e, "answer that") }).toEqual({ args, said: "Couldn’t answer that: got an unexpected reply. Try again, or carry on without it." });
  }
  // Writes and reads that may print nothing stay as they were.
  expect(answered(["card", "retire", "c1"], null)).toBeNull();
  expect(answered(["recall", "s1", "--text=hi"], null)).toBeNull();
  expect(answered(["ask", "c1"], { reply: "Sure" })).toEqual({ reply: "Sure" });
});

test("an AI answer that failed Ore's check twice is said in plain words, never the library's own", () => {
  const raw = "claude returned invalid enrich output twice: no skills and no suggested_skill: suggest the skill this document belongs to";
  expect(errorText(raw)).toBe("Got an unexpected reply. Try again, or carry on without it.");
  expect(errorText(new Error(raw), "write prequestions")).toBe("Couldn’t write prequestions: got an unexpected reply. Try again, or carry on without it.");
  expect(errorText("disk full")).toBe("disk full");
});

test("a full disk, an unreachable site and a timeout are said in plain words, never as a raw code", () => {
  // Real-use round 8 (offline): a rating showed "ENOSPC: no space left on device", Add "getaddrinfo ENOTFOUND example.com".
  expect(errorText("ENOSPC: no space left on device, write")).toBe("Your disk is full, so this wasn’t saved. Free some space, then try again.");
  expect(errorText(new Error("getaddrinfo ENOTFOUND example.com"))).toBe("Couldn’t reach that site. Check your connection, then try again.");
  expect(errorText("ETIMEDOUT")).toBe("That took too long and was stopped. Try again.");
  expect(errorText("ETIMEDOUT", "answer that")).toBe("Couldn’t answer that: that took too long and was stopped. Try again.");
  // Words that already say what to do are left alone.
  expect(errorText("Claude is signed out.")).toBe("Claude is signed out.");
});

test("an AI that failed is said in plain words, never as a program that exited", () => {
  // Month rehearsal, 2026-12-25: Finish said "claude failed (exit 1): …" under "Couldn’t check this one".
  expect(errorText("claude failed (exit 1): API Error: Connection error. Check your connection, then try again.")).toBe("Claude didn’t answer: API Error: Connection error. Check your connection, then try again.");
  expect(errorText(new Error("codex failed (exit 1) with no output"))).toBe("Codex didn’t answer.");
});
