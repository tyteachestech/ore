import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

// Transcript words located in the rendered reader text (D49), on a happy-dom document.
const w = new Window();
for (const k of ["document", "NodeFilter"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];

const { indexText } = await import("../src/text");
const { alignWords, wordAtOffset, wordAtTime } = await import("../src/transcript");

// As Reader renders a transcript: the [mm:ss] stays in the DOM, in a gutter span, without brackets.
const html = `<p class="tp"><span class="ts">00:00</span>Welcome to the talk</p><p class="tp"><span class="ts">00:40</span>40 ideas &amp; more.</p>`;

describe("transcript alignment", () => {
  test("words map to rendered offsets, skipping timestamps, and back", () => {
    const root = document.createElement("article");
    root.innerHTML = html;
    const idx = indexText(root as unknown as HTMLElement);
    const words: [number, string][] = [[0, "Welcome"], [0.5, "to"], [0.8, "the"], [1, "talk"], [40, "40"], [41, "ideas"], [41.5, "&"], [42, "more."]];
    const m = alignWords(idx, words);
    expect(m.pos.length).toBe(8);
    // "40" is the spoken word, not the "00:40" stamp in front of it.
    expect(idx.chars.slice(m.pos[4]!, m.end[4]! + 1)).toBe("40");
    expect(idx.nodes[idx.node[m.pos[4]!]!]!.parentElement?.className).toBe("tp");
    expect(wordAtTime(m, -1)).toBe(-1);
    expect(wordAtTime(m, 0.9)).toBe(2);
    expect(wordAtTime(m, 100)).toBe(7);
    expect(wordAtOffset(m, m.pos[5]! + 2)).toBe(5);
    expect(wordAtOffset(m, m.end[3]! + 1)).toBe(4); // between words → the next one
    expect(wordAtOffset(m, m.end[7]! + 1)).toBe(-1); // a lesson's own text under the talk is not said in it
  });

  test("a word missing from the text is skipped without losing the rest", () => {
    const root = document.createElement("article");
    root.innerHTML = `<p>Welcome talk</p>`;
    const m = alignWords(indexText(root as unknown as HTMLElement), [[0, "Welcome"], [1, "lost"], [2, "talk"]]);
    expect(Array.from(m.time)).toEqual([0, 2]);
  });

  test("a book's words (its audiobook) start where the page does: the title the header shows is not looked for further down", () => {
    const root = document.createElement("article");
    root.innerHTML = `<h2>Dawn</h2><p>The boats come in. The gulls follow.</p>`;
    const idx = indexText(root as unknown as HTMLElement);
    // The body's own first line, "# The Harbour", is dropped from the page: its "The" must not land on "The gulls".
    const m = alignWords(idx, [[0, "The"], [0, "Harbour"], [0, "Dawn"], [1, "The"], [1.4, "boats"], [1.8, "come"], [2.2, "in."], [3, "The"], [3.4, "gulls"], [3.8, "follow."]], true);
    expect(Array.from(m.time)).toEqual([0, 1, 1.4, 1.8, 2.2, 3, 3.4, 3.8]);
    expect(idx.chars.slice(m.pos[0]!, m.end[0]! + 1)).toBe("Dawn");
    expect(idx.chars.slice(m.pos[5]!, m.end[6]! + 1)).toBe("Thegulls");
  });

  test("a page's text above the transcript (D92) never takes its words", () => {
    const root = document.createElement("article");
    root.innerHTML = `<p>Welcome to the lesson text.</p><h2>Video transcript</h2>${html}`;
    const idx = indexText(root as unknown as HTMLElement);
    const m = alignWords(idx, [[0, "Welcome"], [0.5, "to"], [0.8, "the"], [1, "talk"]]);
    expect(m.pos.length).toBe(4);
    expect(idx.nodes[idx.node[m.pos[0]!]!]!.parentElement?.className).toBe("tp");
  });

  test("a chapter's heading never takes the words said under it, in any script", () => {
    for (const [name, line] of [["Practice", "Practice makes it stick"], ["練習", "練習 が 記憶 を"], ["التدريب", "التدريب يقوي الذاكرة اليوم"]] as const) {
      const root = document.createElement("article");
      root.innerHTML = `<h2>Start</h2><p class="tp"><span class="ts">00:00</span>Hello there</p><h2>${name}</h2><p class="tp"><span class="ts">00:30</span>${line}</p>`;
      const idx = indexText(root as unknown as HTMLElement);
      const m = alignWords(idx, [[0, "Hello"], [1, "there"], ...line.split(" ").map((w, i): [number, string] => [30 + i * 4, w])]);
      expect(Array.from(m.time)).toEqual([0, 1, 30, 34, 38, 42]);
      expect(idx.nodes[idx.node[m.pos[2]!]!]!.parentElement?.tagName).toBe("P");
    }
  });
});

test("a page's own text under its video has no time and no heading of the transcript's", async () => {
  const { stampBefore } = await import("../src/transcript");
  const { headingAt, sourceHeadings } = await import("../src/source-headings");
  const body = "## Video transcript\n\n[02:03] Always go right.\n\n## From the description\n\nA lesson.\n\n<!-- end of video transcript -->\n\nTrees show constituency.\n\n## Check\n\nDraw one.\n";
  const at = (words: string) => headingAt(sourceHeadings(body), body.indexOf(words), body)?.title;
  expect(stampBefore(body, body.indexOf("Always"))).toBe("2:03");
  expect(stampBefore(body, body.indexOf("Trees"))).toBeUndefined();
  expect([at("A lesson"), at("Trees"), at("Draw")]).toEqual(["From the description", undefined, "Check"]);
});

describe("stampBefore: when a quote a card points to is spoken (D99)", () => {
  test("the last stamp at or before the quote, as the player shows it", async () => {
    const { stampBefore } = await import("../src/transcript");
    const body = "[00:42] So why not talk to it directly?\n\n[06:42] The second reason is that it's modular.\n\n[62:05] Late.";
    expect(stampBefore(body, body.indexOf("The second"))).toBe("6:42");
    expect(stampBefore(body, body.indexOf("[06:42]"))).toBe("6:42");
    expect(stampBefore(body, body.indexOf("why not"))).toBe("0:42");
    expect(stampBefore(body, body.indexOf("Late"))).toBe("1:02:05");
    expect(stampBefore("No stamps here.", 3)).toBeUndefined();
  });
});
