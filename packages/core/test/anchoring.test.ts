import { describe, expect, test } from "bun:test";
import { anchor, locate, quoteSelector, wordAnchor } from "../src/anchoring.ts";

const DOC =
  "# Spacing\n\nRetrieval practice beats rereading for long-term retention. " +
  "Spacing reviews over days strengthens memory more than massing them.\n\n" +
  "A second paragraph repeats: retrieval practice beats rereading.\n";

const PASSAGE = "Spacing reviews over days strengthens memory";

function selectorFor(text: string, passage: string) {
  const s = text.indexOf(passage);
  return quoteSelector(text, s, s + passage.length);
}

describe("anchoring", () => {
  test("position: unchanged text anchors by offsets", () => {
    const sel = selectorFor(DOC, PASSAGE);
    expect(sel.prefix.length).toBe(32);
    expect(anchor(DOC, sel)).toEqual({ start: sel.start, end: sel.end, method: "position" });
  });

  test("exact: text inserted before the passage shifts offsets", () => {
    const sel = selectorFor(DOC, PASSAGE);
    const edited = DOC.replace("# Spacing\n", "# Spacing and retrieval\n\nIntro added later.\n");
    const a = anchor(edited, sel)!;
    expect(a.method).toBe("exact");
    expect(edited.slice(a.start, a.end)).toBe(PASSAGE);
  });

  test("exact: duplicate quotes are disambiguated by prefix/suffix", () => {
    const quote = "retrieval practice beats rereading";
    const second = DOC.lastIndexOf(quote);
    const sel = quoteSelector(DOC, second, second + quote.length);
    const edited = "New first line.\n" + DOC;
    const a = anchor(edited, sel)!;
    expect(a.method).toBe("exact");
    expect(a.start).toBe(second + "New first line.\n".length);
  });

  test("exact: a quote that occurs twice follows the copy whose context still matches, not its old offset (F363)", () => {
    const block = (river: string, habitat: string) => `A learner studies birds beside a ${river} river.\n\nThe blue heron nests beside the river each spring.\n\nThis observation describes the ${habitat} habitat.\n\n`;
    const quote = "The blue heron nests beside the river each spring.";
    const before = "# Birds\n\n" + block("quiet", "northern") + "| Bird | Season |\n|---|---|\n| Heron | Spring |\n";
    const s = before.indexOf(quote);
    const sel = quoteSelector(before, s, s + quote.length);
    // Moved below the table; a reworded copy left where it was, the quote at the same offset.
    const after = "# Birds\n\n" + block("noisy", "southern") + "| Bird | Season |\n|---|---|\n| Heron | Spring |\n\n" + block("quiet", "northern");
    expect(after.slice(s, s + quote.length)).toBe(quote);
    const a = anchor(after, sel)!;
    expect(a.start).toBe(after.lastIndexOf(quote));
    expect(a.method).toBe("exact");
    // With nothing to tell the copies apart, the old offset still wins.
    const twice = "# Birds\n\n" + block("quiet", "northern") + "| Bird | Season |\n|---|---|\n| Heron | Spring |\n\n" + block("quiet", "northern");
    expect(anchor(twice, sel)).toEqual({ start: s, end: s + quote.length, method: "position" });
  });

  test("exact: copies alike on one side go by the other, and copies alike on both by the nearest, wherever the text moved", () => {
    const line = "Test yourself before you look.";
    const lead = "Here is the rule for this kind of week. ", tail = " It holds for every kind of week there is.";
    const nth = (text: string, n: number) => [...text.matchAll(/Test yourself before you look\./g)][n]!.index;
    const books = [
      [1, 2, 3].map((n) => `${lead}${line} ${"abc"[n - 1]!.repeat(40)}\n\n`).join(""), // told apart by what follows
      [1, 2, 3].map((n) => `${"abc"[n - 1]!.repeat(40)} ${line}${tail}\n\n`).join(""), // by what comes before
      [1, 2, 3].map(() => `${lead}${line}${tail}\n\n`).join("\n" + "Other text stands between them. ".repeat(20) + "\n\n"), // by neither
    ];
    for (const [b, book] of books.entries()) for (const n of [0, 1, 2]) {
      const at = nth(book, n), sel = quoteSelector(book, at, at + line.length);
      const moved = "A line added above.\n\n" + book;
      const want = { start: nth(moved, n), end: nth(moved, n) + line.length, method: "exact" };
      expect(anchor(moved, sel), `book ${b}, copy ${n}`).toEqual(want as never);
      expect(anchor(moved, sel, wordAnchor(moved, book)), `book ${b}, copy ${n}, by its words`).toEqual(want as never);
    }
  });

  test("fuzzy: the passage itself was edited slightly", () => {
    const sel = selectorFor(DOC, PASSAGE);
    const edited = DOC.replace("Spacing reviews over days strengthens", "Spacing reviews across days strengthens");
    const a = anchor(edited, sel)!;
    expect(a.method).toBe("fuzzy");
    expect(edited.slice(a.start, a.end)).toContain("across days strengthens memory");
  });

  test("fuzzy: words inserted inside the passage keep the full span", () => {
    const sel = selectorFor(DOC, PASSAGE);
    const edited = DOC.replace("over days strengthens memory", "over days strengthens long-term memory");
    const a = anchor(edited, sel)!;
    expect(a.method).toBe("fuzzy");
    expect(edited.slice(a.start, a.end)).toBe("Spacing reviews over days strengthens long-term memory");
  });

  test("orphan: the passage was removed", () => {
    const sel = selectorFor(DOC, PASSAGE);
    const edited = DOC.replace(/Spacing reviews[^.]*\./, "Totally different sentence about cooking pasta.");
    expect(anchor(edited, sel)).toBeNull();
  });

  test("fuzzy: a deleted passage does not move onto a passage merely written like it, while a small edit to it still anchors (F567)", () => {
    const target = "The blue heron nests beside the river each spring.";
    const rival = "The grey heron nests beside the marsh each spring.";
    const river = "# River habitat\n\nObserve the northern river colony.\n\n" + target + "\n\nThese notes belong to the river survey.\n\n";
    const marsh = "# Marsh habitat\n\nObserve the southern marsh colony.\n\n" + rival + "\n\nThese notes belong to the marsh survey.\n";
    const sel = selectorFor(river + marsh, target);
    expect(anchor(marsh, sel)).toBeNull();
    // The same passage reworded a little, its neighbours as they were: still found, as fuzzy.
    const edited = (river + marsh).replace(target, "The blue heron nests beside the wide river every spring.");
    const a = anchor(edited, sel)!;
    expect(a.method).toBe("fuzzy");
    expect(edited.slice(a.start, a.end)).toBe("The blue heron nests beside the wide river every spring.");
  });

  test("fuzzy: a transcript heard again, with a few words corrected in the passage and on both sides of it, keeps its highlight (F567)", () => {
    const quote = "what we found was the model kind of learns faster when you space the practise out";
    const heard =
      "So last week we ran the trail again with to groups. And " + quote + ". Then the resolts helled up across every group we tested, honestly.";
    const sel = selectorFor(heard, quote);
    const again =
      "So last week we ran the trial again with two groups. And what we found was that the model kind of learns faster when you space the practice out. Then the results held up across every group we tested, honestly.";
    const a = anchor(again, sel)!;
    expect(a).not.toBeNull();
    expect(again.slice(a.start, a.end)).toBe("what we found was that the model kind of learns faster when you space the practice out");
  });

  test("fuzzy: a first paragraph deleted does not move onto a later one written like it; its missing side before it is no evidence (F567)", () => {
    const first = "Bees visit the clover field at dawn for nectar.";
    const later = "Bees visit the clover rows at dusk for nectar.";
    const doc = first + "\n\nA note on the weather that week followed.\n\nThe second survey moved to the garden.\n\n" + later + "\n\nNothing else was counted that day.\n";
    const sel = selectorFor(doc, first);
    expect(sel.prefix).toBe("");
    const edited = doc.slice(doc.indexOf("The second survey"));
    expect(anchor(edited, sel)).toBeNull();
  });

  test("fuzzy: a long highlight that held a page footer keeps its words when a better PDF read drops the footer and moves the paragraph (F614)", () => {
    const start = "A crew may put up with a cold, wet shift because they care about the people downstream of the dam. That care gives the work its point,";
    const rest =
      "even when the hours are long. The survey found that crews who tie their work to something they hold dear, a town, a trade or a promise, report more pride in it. Crews whose work runs against what they hold dear report the opposite, however well it pays.";
    const notes = "[^7]: Field notes on the upper dam, first season.\n\n[^8]: Field notes on the lower dam, second season.\n\n[^9]: A county register of floods, kept by the mill at the lower dam for the forty years before the survey, with the height of each one and the week it came.";
    // The first read: the page's footnotes, then its footer, break into the paragraph where the page ended.
    const first = `# Dams\n\n${start}\n\n${notes}\n\n**Rivers** FIELD GUIDE 8 ${rest}\n\n<!-- page 10 -->\n\nThe next page turns to floods.\n`;
    const sel = selectorFor(first, `Rivers** FIELD GUIDE 8 ${rest}`);
    // The page reader's: the paragraph whole, the footer gone, the footnotes after it. Both sides of the quote changed.
    const again = `# Dams\n\n${start} ${rest}\n\n${notes}\n\n<!-- page 10 -->\n\nThe next page turns to floods.\n`;
    const a = anchor(again, sel)!;
    expect(a).not.toBeNull();
    expect(again.slice(a.start, a.end)).toBe(rest);
  });

  test("fuzzy: one that ended on a page footer keeps its words too, and stops where they do", () => {
    const kept = "The survey found that crews who tie their work to something they hold dear, a town, a trade or a promise, report more pride in it. Crews whose work runs against what they hold dear report the opposite, however well it pays.";
    const first = `# Dams\n\nOne crew at the upper dam said so in as many words.\n\n${kept} **Rivers** FIELD GUIDE 8\n\nThe next page turns to floods and to the mill.\n`;
    const sel = selectorFor(first, `${kept} **Rivers** FIELD GUIDE 8`);
    const again = `# Dams\n\n[^7]: Field notes on the lower dam, first season, by hand.\n\n${kept} A register of floods was kept by the county for forty years.\n`;
    const a = anchor(again, sel)!;
    expect(a).not.toBeNull();
    expect(again.slice(a.start, a.end)).toBe(kept);
  });

  test("locate: whitespace-insensitive and nearest to hint", () => {
    expect(locate(DOC, "Retrieval practice beats\nrereading")).not.toBeNull();
    expect(locate("Split **workflows** and **agents** here", "workflows and agents")).toEqual({ start: 8, end: 32 });
    const md = "good *agent* -computer interfaces (ACI).";
    const hit = locate(md, "good agent-computer interfaces")!;
    expect(md.slice(hit.start, hit.end)).toBe("good *agent* -computer interfaces");
    const first = DOC.indexOf("beats rereading");
    const second = DOC.lastIndexOf("beats rereading");
    expect(first).not.toBe(second);
    expect(locate(DOC, "beats rereading")!.start).toBe(first);
    expect(locate(DOC, "beats rereading", second)!.start).toBe(second);
    expect(locate(DOC, "not in the doc")).toBeNull();
  });

  test("a highlight whose last word grew on reimport keeps the whole word, never its first letters (F577)", () => {
    // The suffix ".\n" scores alike after "memorie" and after "memories": a highlight that ended on a word's end
    // still does, so the tie goes to the word's end.
    const before = "# Notes\n\nLearning supports memory.\n";
    const sel = selectorFor(before, "Learning supports memory");
    for (const [after, want] of [
      ["# Notes\n\nLearning supports memories\n", "Learning supports memories"],
      ["# Notes\n\nLearning supports memory!\n", "Learning supports memory"],
    ] as const) {
      const a = anchor(after, sel)!;
      expect(after.slice(a.start, a.end)).toBe(want);
    }
  });

  test("by its words: a line that stands three times stays on its own copy when the formulas around it are written anew", () => {
    // Exercises I to III each open with the same line, formulas after it; the pictures' long addresses had put the
    // first set, by its old offset, nearest the second.
    const book = (formula: (tex: string) => string) => {
      const set = (n: string, a: number) => `*Exercises ${n}.* (See p. 252 for Answers.)\n\nDifferentiate the following:\n\n${[0, 1, 2].map((i) => `(${i + 1}) ${formula(`y=x^${a + i}`)}\n\n`).join("")}`;
      const lesson = (what: string) => `Now ${formula("dx")} is a little bit of ${what}, and so is ${formula("dy")}.\n\n`.repeat(9);
      return lesson("powers") + set("I", 3) + lesson("sums") + set("II", 5) + lesson("products") + set("III", 7);
    };
    const old = book((tex) => `![${tex.replace(/\W/g, " ")} in words](assets/5eea3b84dc9944a9.svg)`);
    const now = book((tex) => `$$${tex}$$`);
    const line = "Differentiate the following:";
    for (const nth of [0, 1, 2]) {
      const at = (text: string) => [...text.matchAll(/Differentiate the following:/g)][nth]!.index;
      const sel = quoteSelector(old, at(old), at(old) + line.length);
      expect(anchor(now, sel, wordAnchor(now, old))).toEqual({ start: at(now), end: at(now) + line.length, method: "exact" });
    }
  });

  test("by its words: among lines alike but for their formula, the one that still reads as he marked it", () => {
    const drill = (from: number) => Array.from({ length: 15 - from }, (_, i) => `Differentiate $$y=x^{${from + i}}$$ with respect to $$x$$.`).join("\n\n");
    const old = `# Exercises\n\n${drill(2)}\n\nAnswers are at the back.\n`;
    const line = "Differentiate $$y=x^{7}$$ with respect to $$x$$.";
    const sel = selectorFor(old, line);
    const note = "A note the better reader now keeps, about how these are to be worked, one after another, by hand.\n\n";
    for (const now of [old.replace("# Exercises\n\n", `# Exercises\n\n${note.repeat(3)}`), old.replace(drill(2), () => drill(0))]) {
      const hit = anchor(now, sel, wordAnchor(now, old))!;
      expect(now.slice(hit.start, hit.end)).toBe(line);
    }
  });

  test("by its words: a common word marked in a long book is found at once", () => {
    const old = Array.from({ length: 8000 }, (_, i) => `On day ${i} he walked to the mill, and he counted ${i * 7} sacks before he slept.`).join("\n\n");
    const start = old.indexOf("On day 6000 he") + "On day 6000 ".length;
    const sel = quoteSelector(old, start, start + 2);
    const now = `# A new title page\n\n${old}`;
    const byWords = wordAnchor(now, old);
    const from = performance.now();
    expect(byWords(sel)).toMatchObject({ start: sel.start + now.length - old.length, method: "exact" });
    expect(performance.now() - from).toBeLessThan(1000);
  });

  test("by its words: a common word whose own line still stands is found at once, whatever changed further off", () => {
    const old = Array.from({ length: 8000 }, (_, i) => `On day ${i} he walked to the mill, and he counted ${i * 7} sacks before he slept.`).join("\n\n");
    const start = old.indexOf("On day 6000 he") + "On day 6000 ".length;
    const sel = quoteSelector(old, start, start + 2);
    const now = old.replace(`counted ${5999 * 7} sacks`, "counted no sacks").replace(`counted ${6000 * 7} sacks`, "counted no sacks");
    const byWords = wordAnchor(now, old);
    const from = performance.now();
    expect(anchor(now, sel, byWords)).toMatchObject({ start: now.indexOf("On day 6000 he") + "On day 6000 ".length, method: "exact" });
    expect(performance.now() - from).toBeLessThan(1000);
  });

  test("by its words: other formulas between the same few words are another sentence", () => {
    const old = "# Sizes\n\nThe first case is short. So $$a$$ is larger. It ends the first case.\n\nThe second is long and speaks of other things.\n";
    const sel = selectorFor(old, "So $$a$$ is larger.");
    const now = "# Sizes\n\nThe second is long and speaks of other things. So $$b$$ is larger. More follows on another matter.\n";
    expect(wordAnchor(now, old)(sel)).toBeNull();
    const same = old.replace("$$a$$", () => "$$\\alpha$$");
    const hit = wordAnchor(same, old)(sel)!;
    expect(same.slice(hit.start, hit.end)).toBe("So $$\\alpha$$ is larger.");
  });

  test("by its words: nor is a longer line of the same words, when the text on both sides is another's", () => {
    const line = (tex: string) => `The estimate $$${tex}$$ is larger than the true value here.`;
    const old = `# Sizes\n\nThe first case is short. ${line("a")} It ends the first case.\n\nThe second is long and speaks of other things.\n`;
    const now = `# Sizes\n\nThe second is long and speaks of other things. ${line("b")} More follows on another matter.\n`;
    expect(wordAnchor(now, old)(selectorFor(old, line("a")))).toBeNull();
  });

  test("by its words: a few words before a formula never land on others alike, however little stood around them", () => {
    const old = "The $$x$$ is always positive for large sample sizes when the curves meet.";
    const now = "Other domains have the same logic. The conclusion is easy to see.";
    for (const head of ["", "# Sizes\n\n"]) {
      const sel = selectorFor(head + old, "The $$x$$");
      expect(anchor(head + now, sel, wordAnchor(head + now, head + old))).toBeNull();
      const better = head + old.replace("$$x$$", () => "$$\\bar{x}$$");
      const hit = anchor(better, sel, wordAnchor(better, head + old))!;
      expect(better.slice(hit.start, hit.end)).toBe("The $$\\bar{x}$$");
    }
  });

  // A second review of #963: the heading above, which didn't change, moved "The $$x$$" onto "The" and other formulas.
  test("by its words: a short line keeps its passage when its formula is written anew, and an unchanged heading or sentence above is no reason to take other words", () => {
    const long = "# Identifying large samples\n\n";
    const lasting = "Every sample here was drawn by hand from the same harbour.";
    const first = "The $$x$$ is always positive for large sample sizes when the curves meet.";
    for (const [was, now, quote, want] of [
      ["# Speed\n\nSpeed $$v$$ in meters per sec.\n", "# Speed\n\nSpeed $$\\vec{v}$$ in meters per sec.\n", "Speed $$v$$", "Speed $$\\vec{v}$$"],
      ["- Area $$A$$\n- Volume $$V$$\n- Mass $$m$$\n", "- Area $$A_0$$\n- Volume $$V_0$$\n- Mass $$m_0$$\n", "Volume $$V$$", "Volume $$V_0$$"],
      // The third round: the same words wrapped at another place.
      ["We use neural networks\nfor vision.\n", "We use neural\nnetworks for vision.\n", "neural networks", "neural\nnetworks"],
      ["# Measuring speed\n\nSpeed $$v$$ in meters\nper sec.\n", "# Measuring speed\n\nSpeed $$\\vec{v}$$ in\nmeters per sec.\n", "Speed $$v$$", "Speed $$\\vec{v}$$"],
      [`${long}${first}`, `${long}The conclusion is easy to see.`, "The $$x$$", null],
      [`${long}${first}`, `${long}The $$y$$ says something else about the matter.`, "The $$x$$", null],
      [`${lasting}\n\n${first}`, `${lasting}\n\nThe conclusion is easy to see.`, "The $$x$$", null],
      [`${lasting} ${first}`, `${lasting} The conclusion is easy to see.`, "The $$x$$", null],
    ] as const) {
      const hit = anchor(now, selectorFor(was, quote), wordAnchor(now, was));
      expect(hit && now.slice(hit.start, hit.end)).toBe(want);
    }
  });
});
