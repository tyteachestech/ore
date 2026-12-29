import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// The wait rule (apps/desktop/AGENTS.md, Interaction checklist): every wait on the AI or the network shows that
// it is working at once, through <Working label=…> (or the Spinner it draws), never a blank or a
// still line. Each slow `ore` call is listed here as the label its screen shows while it runs, or as
// "background: <why>" when nothing waits on it ("Other.tsx: <label>" when another file draws it). A new slow call fails this test until it is listed.
const WAITS: Record<string, string | string[]> = {
  "Review.tsx grade": "Checking your answer…",
  "Toast.tsx catch-up": "toast: Starting the daily catch-up…",
  "Toast.tsx remix": "toast: Preparing new exercise versions…",
  "Finish.tsx key-points": "Finding the key points…",
  "Finish.tsx check": "Checking your answer…",
  "Finish.tsx scope": "Leaving that out…",
  "Finish.tsx recall --feedback": "Reading your recall against the source…",
  "drafting.ts enrich": "background: cards are drafted after he leaves; a failure toasts its reason with Try again",
  "Reader.tsx enrich": "Writing prequestions…",
  "Reader.tsx recall --feedback": "Reading your recall against the chapter…",
  "Explain.tsx explain": "Explaining…",
  "Explain.tsx research": "Finding sources…",
  "Comeback.tsx recap": "Reading your last pages…",
  "skill/QuestionsView.tsx research": "Finding sources…",
  "skill/QuestionsView.tsx add": "Adding…",
  "Tutor.tsx tutor": "Reading your sources…",
  "Ask.tsx ask": "background: the reply's own dots (ask-dots) stand in for the label, as ChatGPT's do",
  "App.tsx feed follow": "Add.tsx: Adding…",
  "App.tsx feed open": "Feed.tsx: Opening…",
  "App.tsx feed --refresh": "background: the timer's refresh; nothing waits on it",
  "feed-actions.ts feed --refresh": ["Feed.tsx: Checking your feeds…", "phone/Feed.tsx: Checking…"],
  "phone/PhoneApp.tsx feed open": "phone/Feed.tsx: Opening…",
  "phone/AddLink.tsx feed follow": "Finding its feed…",
  "Add.tsx feed find": "background: only offers Follow once a feed is found",
  "Palette.tsx feed find": "background: Follow is named by its site until the feed answers",
  "Settings.tsx models": "background: the saved model shows until the list arrives",
  "sync.ts sync local": "Settings.tsx: Copying and checking…",
  // The page reader reads a PDF's headings, tables and formulas (D125); its download (oreJob) shows "Downloading the PDF page reader".
  "Tables.tsx tables": "Reading the ",
  // A wait of minutes, wherever he goes meanwhile: the toast at the foot of the window (`progress`), not a line on one screen.
  "Audiobook.tsx audiobook": "toast: Listening to the audiobook",
  "Reader.tsx audiobook": "background: Remove audiobook and its Undo move the files aside and back, at once",
  "Reader.tsx reimport": "toast: Reimporting",
  "Reader.tsx page-text": "Adding the page’s text…",
  "Dig.tsx dig": "The mole is reading",
  "PartRecall.tsx recall-part": "Comparing with your note",
};

// AI calls (the mock bridge's list), the ones that go out to the network, and the long ones on the Mac itself (an
// audiobook heard, a source imported again). Audited 2026-12-05 for the status rule (docs/guides/ui-checks.md, "Every
// slow action shows its status"): `chat`, `snippet`, `match`, `variant`, `prequestion`, `tutor-card` and `diagram`
// are local reads and writes that answer at once, so they are not listed.
const SLOW = new Set(["enrich", "catch-up", "remix", "ask", "ask-library", "tutor", "grade", "key-points", "check", "research", "explain", "recap", "scope", "add", "models", "tables", "audiobook", "reimport", "page-text", "dig", "recall-part"]);
const SLOW_FEED = new Set(["follow", "open", "find", "--refresh"]);

const src = join(import.meta.dir, "../src");
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
}

const found = new Map<string, string>(); // call → the file's code, for its labels
for (const path of files(src)) {
  const code = readFileSync(path, "utf8");
  const name = relative(src, path);
  for (const m of code.matchAll(/\bore(?:Detached|Job)?(?:<[\s\S]{0,200}?>)?\(\s*(?:[\w.()]+,\s*[\w.]+,\s*)?"([a-z-]+)"(?:,\s*"([a-z-]+)")?([^\n]*)/g)) {
    const [, cmd, sub, rest] = m as unknown as [string, string, string | undefined, string];
    let key: string | null = null;
    if (cmd === "feed") key = sub && SLOW_FEED.has(sub) ? `feed ${sub}` : !sub && rest.includes('"--refresh"') ? "feed --refresh" : null;
    else if (cmd === "sync" && sub === "local") key = "sync local";
    else if (cmd === "recall") key = `${sub ?? ""}${rest}`.includes("--feedback") ? "recall --feedback" : null;
    else if (cmd === "check") key = rest.includes('"covered"') ? null : "check"; // --covered stores his own marks
    else if (cmd === "recall-part" && /"--list"|opt\("missed"|opt\("left-out"/.test(rest)) key = null; // reads what is kept, or searches: no AI
    else if (SLOW.has(cmd)) key = cmd;
    if (key) found.set(`${name} ${key}`, code);
  }
}

describe("waits show they are working", () => {
  test("every AI or network call is listed with its wait label", () => {
    expect([...found.keys()].filter((k) => !(k in WAITS))).toEqual([]);
  });

  test("the list names only calls that exist", () => {
    expect(Object.keys(WAITS).filter((k) => !found.has(k))).toEqual([]);
  });

  // F1635
  test("each listed label is drawn with the working spinner on its screen", () => {
    const labels = Object.entries(WAITS).flatMap(([k, v]) => [v].flat().map((label) => [k, label] as const));
    const bad = labels.filter(([k, label]) => {
      if (label.startsWith("background: ")) return false;
      // A toast's wait: the label goes to `progress(…)` or `notify(…, "progress")`, whose toast draws the spinner.
      if (label.startsWith("toast: ")) {
        const code = found.get(k) ?? "";
        return !code.includes(label.slice(7)) || !/\bprogress\(|"progress"/.test(code);
      }
      const at = /^([\w/]+\.tsx): (.*)$/.exec(label);
      const code = at ? readFileSync(join(src, at[1]!), "utf8") : found.get(k);
      if (at) label = at[2]!;
      // The spinner sits on the label itself (<Working label=…>), just before it (a badge's Spinner), or the label is
      // a live status line (the Dig's mole, drawn thinking).
      return !code || ![...code.matchAll(/<Working\b|<Spinner\b|role="status"/g)].some((m) => {
        const near = code.slice(m.index, m.index + 500);
        return near.includes(label);
      });
    });
    expect(bad.map(([k]) => k)).toEqual([]);
  });
});

test("a wait says how long it usually takes after 5 s, and that it is running long once well past that (real-use rounds 8 to 13)", async () => {
  const { slowLine } = await import("../src/Working");
  expect(slowLine(false, false, "This can take about 20 seconds.")).toBeUndefined();
  expect(slowLine(true, false, "This can take about 20 seconds.")).toBe("This can take about 20 seconds.");
  expect(slowLine(true, true, "This can take about 20 seconds.", "You can rate it yourself.")).toBe("This is taking longer than usual. You can rate it yourself.");
  expect(slowLine(true, true, "This can take about 20 seconds.")).toBe("This is taking longer than usual.");
  expect(slowLine(true, true)).toBeUndefined();
});
