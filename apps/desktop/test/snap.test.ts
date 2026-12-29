import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["document", "NodeFilter", "HTMLElement", "Node", "Range"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { snapText, snapRange, sentenceRange, paragraphRange, pastStamp } = await import("../src/snap");

const T = "Start with the simplest solution, then grow it.";
const end = (t: string, o: number) => t.slice(0, snapText(t, o, "end"));
const start = (t: string, o: number) => t.slice(snapText(t, o, "start"));

describe("highlight edges snap to whole words", () => {
  test("an end mid-word goes on to the word's end, without a comma after it", () => {
    expect(end(T, T.indexOf("solution") + 3)).toBe("Start with the simplest solution");
  });
  test("an end on a sentence's last word takes its full stop, and a closing quote or bracket after it", () => {
    expect(end(T, T.length - 2)).toBe(T);
    expect(end('He said "go now." Then left', 13)).toBe('He said "go now."');
    expect(end("It worked (mostly). Then", 14)).toBe("It worked (mostly).");
    expect(end("Is it? Yes", 4)).toBe("Is it?");
    expect(end("Wait… really", 2)).toBe("Wait…");
    // A bracket with no sentence end in it stays out.
    expect(end("see (Figure 2) here", 13)).toBe("see (Figure 2");
  });
  test("an end already between words stays where he put it, without the space", () => {
    expect(end(T, T.indexOf(" then"))).toBe("Start with the simplest solution,");
    expect(end("a  b", 2)).toBe("a");
  });
  test("an end just past a sentence's last word still takes its full stop", () => {
    expect(end(T, T.length - 1)).toBe(T);
  });
  test("a start mid-word goes back to the word's start, never to an opening quote before it", () => {
    expect(start(T, T.indexOf("simplest") + 4)).toBe("simplest solution, then grow it.");
    expect(start('He said "go now."', 10)).toBe('go now."');
    expect(start('He said "go now."', 8)).toBe('"go now."');
  });
  test("a start in a run of spaces goes on to the next word", () => {
    expect(start("a  b", 2)).toBe("b");
  });
  test("a word with an apostrophe is one word", () => {
    expect(end("We don't know", 5)).toBe("We don't");
    expect(start("We don't know", 6)).toBe("don't know");
  });
  test("text with no spaces snaps to the words the system finds, never the whole line", () => {
    const ja = "私は学生です。毎日勉強します。";
    const cut = end(ja, 1);
    expect(cut.length).toBeLessThan(ja.length / 2);
    expect(ja.startsWith(cut)).toBe(true);
  });
});

describe("a selection on the page snaps across inline marks", () => {
  const html = (h: string) => {
    const el = document.createElement("div");
    el.innerHTML = h;
    document.body.append(el as unknown as Node);
    return el;
  };
  const textAt = (el: HTMLElement, phrase: string): [Text, number] => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf(phrase);
      if (i >= 0) return [n, i];
    }
    throw new Error(phrase);
  };

  test("a word split by bold or a link comes in whole, with its full stop", () => {
    const el = html("<p>Testing <strong>bene</strong>fits memory <a href='#'>reten</a>tion. Next</p>");
    const [a, ao] = textAt(el, "bene"); // from "ne", inside the bold
    const [z] = textAt(el, "reten");
    const r = document.createRange();
    r.setStart(a, ao + 2);
    r.setEnd(z, 2);
    expect(snapRange(r).toString()).toBe("benefits memory retention.");
  });
  test("code and math are left exactly as selected", () => {
    const el = html("<p>Call <code>parseInt</code> twice</p>");
    const [c] = textAt(el, "parseInt");
    const r = document.createRange();
    r.setStart(c, 2);
    r.setEnd(c, 5);
    expect(snapRange(r).toString()).toBe("rse");
  });

  // D224: a double click keeps the sentence, a double tap on the phone the paragraph.
  const word = (el: HTMLElement, w: string) => {
    const [n, o] = textAt(el, w);
    const r = document.createRange();
    r.setStart(n, o);
    r.setEnd(n, o + w.length);
    return r;
  };
  test("a double click's word grows to its sentence, across bold and links, with its full stop", () => {
    const el = html("<p>First one here. Testing <strong>benefits</strong> memory <a href='#'>retention</a> a lot! Last one.</p>");
    expect(sentenceRange(word(el, "memory")).toString()).toBe("Testing benefits memory retention a lot!");
    expect(sentenceRange(word(el, "First")).toString()).toBe("First one here.");
    expect(sentenceRange(word(el, "Last")).toString()).toBe("Last one.");
  });
  test("a sentence goes on past an abbreviation or an initial, and still ends at a real full stop", () => {
    const el = html("<p>Intro here. As Dr. Smith showed, e.g. in Fig. 3, the U.S. Army held firm. Mr. J. R. Tolkien wrote it. It ended, etc. Then more.</p>");
    expect(sentenceRange(word(el, "showed")).toString()).toBe("As Dr. Smith showed, e.g. in Fig. 3, the U.S. Army held firm.");
    expect(sentenceRange(word(el, "Army")).toString()).toBe("As Dr. Smith showed, e.g. in Fig. 3, the U.S. Army held firm.");
    expect(sentenceRange(word(el, "Tolkien")).toString()).toBe("Mr. J. R. Tolkien wrote it.");
    expect(sentenceRange(word(el, "Then")).toString()).toBe("Then more.");
    expect(sentenceRange(word(el, "Intro")).toString()).toBe("Intro here.");
  });
  test("a sentence never runs past its paragraph", () => {
    const el = html("<p>No full stop here</p><p>Next paragraph.</p>");
    expect(sentenceRange(word(el, "stop")).toString()).toBe("No full stop here");
  });
  test("a double click in code or math keeps just the word", () => {
    const el = html("<p>Call <code>parseInt twice</code> now.</p>");
    expect(sentenceRange(word(el, "parseInt")).toString()).toBe("parseInt");
  });
  test("a double tap's paragraph is the innermost block, trimmed, and never a heading", () => {
    const el = html("<h2>A heading</h2><p>  One <em>paragraph</em> here.  </p><ul><li>An item.</li></ul><table><tr><td>A cell</td></tr></table>");
    expect(paragraphRange(textAt(el, "paragraph")[0])?.toString()).toBe("One paragraph here.");
    expect(paragraphRange(textAt(el, "An item")[0])?.toString()).toBe("An item.");
    expect(paragraphRange(textAt(el, "A cell")[0])?.toString()).toBe("A cell");
    expect(paragraphRange(textAt(el, "A heading")[0])).toBeNull();
    const nested = html("<ul><li>Parent item<ul><li>Child one.</li></ul></li></ul>");
    expect(paragraphRange(textAt(nested, "Parent")[0])?.toString()).toBe("Parent item");
  });
  test("a double click whose selection starts between elements still grows to its sentence", () => {
    const el = html("<p>See <a href='#'>this</a>word here. Next one.</p>");
    const p = el.firstChild!;
    const r = document.createRange();
    r.setStart(p, 2);
    r.setEnd(textAt(el, "word")[0], 4);
    expect(sentenceRange(r).toString()).toBe("See thisword here.");
  });
  // Month rehearsal, 2026-12-25: a double tap on a talk's paragraph saved "05:13] Just the words…".
  test("a highlight never takes the time a transcript's paragraph opens with", () => {
    for (const stamp of ["[05:13] ", "[1:05:13] ", "<span class='ts'>05:13</span>"]) {
      const el = html(`<p>Before it.</p><p>${stamp}Just the words, <em>not yet</em>.</p><p>[06:02] And more.</p>`);
      const p = el.children[1]!, before = textAt(el, "Before it.")[0];
      const range = (a: Node, ao: number, z: Node, zo: number) => {
        const r = document.createRange();
        r.setStart(a, ao);
        r.setEnd(z, zo);
        return pastStamp(r).toString();
      };
      const time = textAt(el, "05:13")[0], [dot] = textAt(el, "not yet");
      expect(range(p, 0, dot, 7)).toBe("Just the words, not yet");
      expect(range(time, 2, dot, 7)).toBe("Just the words, not yet");
      expect(range(before, 0, time, 3)).toBe("Before it.");
      expect(range(time, 1, time, 4)).toBe("");
      // A range that has no part in the time stays as it was, also across one.
      expect(range(dot, 0, dot, 3)).toBe("not");
      expect(range(before, 7, dot, 3)).toContain("05:13");
    }
  });
  // Month rehearsal, 2026-12-26 (food M5): a double tap on a paragraph that ends in a reference kept "newborns.[^5".
  test("a highlight's edge is never in a footnote's mark, also where two marks stand together", () => {
    const mark = (n: number) => `<a class="fn"><span>^</span>${n}</a>`;
    const el = html(`<p>For newborns.${mark(5)}</p><p>In the${mark(3)} bone marrow.${mark(17)}${mark(18)} Zinc helps too.</p>`);
    expect(pastStamp(paragraphRange(textAt(el, "newborns")[0])!).toString()).toBe("For newborns.");
    const [bone] = textAt(el, "marrow"), [zinc] = textAt(el, "Zinc");
    const range = (a: Node, ao: number, z: Node, zo: number) => {
      const r = document.createRange();
      r.setStart(a, ao);
      r.setEnd(z, zo);
      return pastStamp(r).toString();
    };
    const [last] = textAt(el, "18");
    expect(range(bone, 1, last, 2)).toBe("bone marrow.");
    expect(range(bone, 1, last, 1)).toBe("bone marrow.");
    expect(range(textAt(el, "17")[0], 1, zinc, 11)).toBe(" Zinc helps");
    // The next sentence, by a double click: the system reads the marks before it as its start.
    expect(pastStamp(sentenceRange(word(el, "Zinc"))).toString().trim()).toBe("Zinc helps too.");
    // A mark inside the passage stays: it is whole there.
    expect(range(textAt(el, "In the")[0], 0, bone, 12)).toBe("In the^3 bone marrow");
    expect(range(last, 0, last, 2)).toBe("");
  });
  test("a time in code, or alone among a page's paragraphs, is what the text says", () => {
    for (const inside of ["<pre><code>[1:10] every tenth</code></pre>", "<ul><li>[1:10] every tenth</li></ul>", "<p><code>[1:10]</code> every tenth</p><p>[2:20] And.</p>", "<p>[1:10] every tenth</p>"]) {
      const [node] = textAt(html(`<p>Slices:</p>${inside}`), "[1:10]");
      const r = document.createRange();
      r.setStart(node, 0);
      r.setEnd(node, 6);
      expect(pastStamp(r).toString()).toBe("[1:10]");
    }
  });
});

test("a passage in a table scrolls with it, and one that runs on past the table is hidden by no box", async () => {
  const { ownBox } = await import("../src/Marks");
  document.body.innerHTML = '<div class="doc"><table><tbody><tr><td>Last row</td></tr></tbody></table><p>The text after.</p></div>';
  const cell = document.querySelector("td")!.firstChild!, r = document.createRange();
  r.setStart(cell, 0);
  r.setEnd(cell, 4);
  expect(ownBox(r)?.tagName).toBe("TABLE");
  r.setEnd(document.querySelector("p")!.firstChild!, 3);
  expect(ownBox(r)).toBeNull();
});
