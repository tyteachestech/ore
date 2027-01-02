import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["document", "NodeFilter", "HTMLElement", "Node"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
(globalThis as Record<string, unknown>).Range = (w as unknown as Record<string, unknown>).Range;
const { sentences, speechTrouble, wholeSentences } = await import("../src/listen");

describe("listen (D85)", () => {
  test("sentences run in reading order, across inline marks, skipping code and stamps", () => {
    const root = document.createElement("article") as unknown as HTMLElement;
    root.innerHTML = `
      <h2>The testing effect</h2>
      <p>Retrieval is <em>effortful</em>. It works! Does it last?</p>
      <pre><code>const x = 1;</code></pre>
      <ul><li><p>First point.</p></li><li>Second point</li></ul>
      <p class="tp"><span class="ts">1:05</span>Spoken words here.</p>
      <p>—</p>`;
    expect(sentences(root).map((r) => r.toString())).toEqual([
      "The testing effect",
      "Retrieval is effortful.",
      "It works!",
      "Does it last?",
      "First point.",
      "Second point",
      "Spoken words here.",
    ]);
  });
});

test("a speech error toast says what happened in words, never the raw code", () => {
  for (const code of ["synthesis-failed", "voice-unavailable", "audio-busy", "network", "not-allowed", "anything-new"]) {
    const words = speechTrouble(code);
    expect(words).not.toContain(code);
    expect(words).toMatch(/^the |^macOS /);
  }
});

test("what was just said is whole sentences, and a run with no full stops is left to the caller", () => {
  const root = document.createElement("article") as unknown as HTMLElement;
  root.innerHTML = `<p>One is done. Two is being said. Three comes later.</p><p>${"word ".repeat(120)}</p>`;
  const [p, q] = [...root.querySelectorAll("p")].map((el) => el.firstChild as Text);
  const said = (n: Text, a: number, b: number) => {
    const r = document.createRange();
    r.setStart(n, a);
    r.setEnd(n, b);
    return wholeSentences(sentences(root), r)?.toString() ?? null;
  };
  expect(said(p!, 17, 20)).toBe("Two is being said.");
  expect(said(p!, 7, 20)).toBe("One is done. Two is being said.");
  expect(said(q!, 20, 40)).toBeNull();
});
