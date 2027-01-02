import {
  catchUpItems, markCatchUp, optimize, optimizeDue, chapterRecallFeedback, checkPrequestion, enrichItem, setCovered, scopeFinish, writeKeyPoints, gradeAnswer, askAboutCard, askLibrary, type AskProgress, type AskTurn, tutor, withSteps, addTutorCard, type TutorTurn, type TutorProgress, explainTerm, recapAt, fullPoint, openLibrary, usageSummary, listChats, readChat, readExerciseChat, saveChat, renameChat, deleteChat, attachToChat, pendingItems, recallFeedback, research, setChapterRecall, clearChapterRecall, setRecall, type EnrichResult,
} from "@ore/core";
import { retryResult, startCatchUp } from "./background.ts";
import type { Command } from "./types.ts";
import { fromBase64, int, need, readStdin, str, strs } from "./util.ts";

const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const chatFile = (v: unknown): v is { name: string; path: string } => object(v) && typeof v.name === "string" && typeof v.path === "string";
const askTurn = (v: unknown): v is AskTurn => object(v) && typeof v.question === "string" && typeof v.answer === "string";
// Tutor already normalizes missing/null message and reply, and ignores unrecognized older exercises.
// Keep those turns intact; only check the containers it needs to walk.
const tutorTurn = (v: unknown): v is TutorTurn => object(v) && (v.files === undefined || (Array.isArray(v.files) && v.files.every(chatFile)));

function jsonArray<T>(text: string, flag: string, example: string, entry: (v: unknown) => v is T): T[] {
  let value: unknown;
  try { value = JSON.parse(text); } catch { /* The same next step fixes syntax and shape. */ }
  if (!Array.isArray(value) || !value.every(entry)) throw new Error(`--${flag} must be a JSON array of objects; use ${example} (or [] for none)`);
  return value;
}

function enrichText(r: EnrichResult): string {
  if (r.skipped) return `${r.title}: skipped (${r.skipped})`;
  const lines = [`${r.title} (${r.item})`, `  skills: ${r.skills.join(", ")}`, `  topics: ${r.topics.join(", ")}${r.topics_created.length ? ` (new: ${r.topics_created.join(", ")})` : ""}`, "  prequestions:", ...r.prequestions.map((q, i) => `    ${i + 1}. ${q}`)];
  if (r.cards.length) {
    lines.push(`  drafts (${r.cards.length}):`);
    for (const c of r.cards) {
      lines.push(`    ${c.id}  ${c.kind}/${c.content_type}${c.from === "notes" ? " (from your notes)" : c.from === "prequestion" ? ` (from prequestion ${c.prequestion})` : ""}`, `      Q: ${c.question}`, `      A: ${c.answer.replace(/\n/g, " ")}`);
      for (const b of c.rubric) lines.push(`      - ${b}`);
    }
  }
  if (r.ai) lines.push(`  ai: ${r.ai.vendor} ${r.ai.model} ${r.ai.prompt_version}`);
  return lines.join("\n");
}

export const aiCommands: Record<string, Command> = {
  usage: {
    usage: "                             what each AI job spent, by month: runs, tokens, dollars where the vendor gives them (#547; read-only, no AI)",
    async run() {
      const s = usageSummary(openLibrary());
      const lines = Object.entries(s.months).sort(([a], [b]) => a.localeCompare(b)).flatMap(([month, m]) => [
        `${month}: ${m.total.runs} runs, $${m.total.cost_usd.toFixed(2)}${m.total.unpriced_runs ? ` (+${m.total.unpriced_runs} unpriced)` : ""}`,
        ...Object.entries(m.jobs).sort(([, a], [, b]) => b.cost_usd - a.cost_usd).map(([job, t]) => `  ${job}: ${t.runs} runs, ${t.input_tokens + t.output_tokens} tokens, $${t.cost_usd.toFixed(2)}`),
      ]);
      return { data: s, text: lines.length ? lines.join("\n") : "No AI runs logged yet." };
    },
  },
  enrich: {
    usage: "[item...|--all-pending]          AI: prequestions, skills, topics, drafts from Card highlights, changed the source note and (once done) prequestions; several items run one after another",
    options: { "all-pending": { type: "boolean" } },
    async run(refs, f) {
      const lib = openLibrary();
      if (!refs.length && !f["all-pending"]) throw new Error("give an item id or --all-pending");
      const many = f["all-pending"] || refs.length > 1;
      const targets = f["all-pending"] ? pendingItems(lib).map((i) => i.meta.id) : refs;
      const results: (EnrichResult | { item: string; error: string })[] = [];
      for (const id of targets) {
        try {
          results.push(await enrichItem(lib, id));
        } catch (e) {
          if (!many) throw e;
          results.push({ item: id, error: (e as Error).message });
        }
      }
      const failed = results.filter((r) => "error" in r).length;
      const text = results.length
        ? results.map((r) => ("error" in r ? `${r.item}: FAILED ${r.error}` : enrichText(r))).join("\n\n")
        : "Nothing pending.";
      return { data: many ? results : results[0], text, exitCode: failed ? 1 : 0 };
    },
  },

  "catch-up": {
    usage: "[--background]               the daily catch-up (D8, D10): enrich what is pending (not sources added in the last hour), which plans cards from the highlights of sources still being read once they are six hours old (D180), then refit FSRS when a month old; started in the background once a day",
    options: { background: { type: "boolean" } },
    async run(_, f) {
      const lib = openLibrary();
      if (f.background) return retryResult(startCatchUp(lib));
      markCatchUp(lib);
      const ids = catchUpItems(lib).map((i) => i.meta.id);
      let failed = 0;
      for (const id of ids) {
        try {
          await enrichItem(lib, id);
        } catch (e) {
          failed++;
          console.error(`${id}: ${(e as Error).message}`);
        }
      }
      // A build without the optimizer (the release app) keeps the standard schedule.
      const opt = optimizeDue(lib) ? await optimize(lib).catch(() => null) : null;
      return {
        data: { enriched: ids.length - failed, failed, optimized: !!opt?.optimized },
        text: `Enriched ${ids.length - failed} of ${ids.length}${opt?.optimized ? "; FSRS parameters refit" : ""}`,
        exitCode: failed ? 1 : 0,
      };
    },
  },

  grade: {
    usage: '<card> --answer "<text>" [--variant v]   AI proposes a rating against the rubric (does not log); --variant grades the remixed version shown',
    options: { answer: { type: "string" }, variant: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const r = await gradeAnswer(lib, need(ref, "<card>"), need(str(f.answer), "--answer"), str(f.variant));
      const text = [`Proposed rating: ${r.rating}`, ...(r.gaps.length ? ["Gaps:", ...r.gaps.map((g) => `  - ${g}`)] : ["Gaps: none"]), `Feedback: ${r.feedback}`, `(${r.ai.vendor} ${r.ai.model} ${r.ai.prompt_version})`].join("\n");
      return { data: r, text };
    },
  },

  ask: {
    usage: '<card> --message "<text>" [--answer "<his answer>"] [--session id] [--variant v] [--stream <id>]   Ask about this (D61): a chat turn about a card he has answered; may propose a better card (apply with card set)',
    options: { message: { type: "string" }, answer: { type: "string" }, session: { type: "string" }, variant: { type: "string" }, stream: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      // --stream <id>: the reply as it is written, as `{"progress": {stream, reply}}` lines on stderr, as `ore tutor` sends them (claude only).
      const stream = str(f.stream);
      const onProgress = stream ? (p: AskProgress) => void process.stderr.write(JSON.stringify({ progress: { stream, ...p } }) + "\n") : undefined;
      const r = await askAboutCard(lib, need(ref, "<card>"), { message: need(str(f.message), "--message"), answer: str(f.answer), session: str(f.session), variant: str(f.variant), onProgress });
      const text = [r.reply, ...(r.proposal ? ["", "Proposed card:", `Q: ${r.proposal.question}`, `A: ${r.proposal.answer}`] : []), "", `(session ${r.session})`].join("\n");
      return { data: r, text };
    },
  },

  "ask-library": {
    usage: '"<question>" [--earlier <json>]   Ask your library: an answer from your sources, each claim cited to a passage (start/end in its doc.md), or says the library doesn\'t cover it; --earlier is [{question, answer}] for a follow-up',
    options: { earlier: { type: "string" } },
    async run(words, f) {
      const lib = openLibrary();
      let earlier: AskTurn[] = [];
      if (str(f.earlier)) {
        earlier = jsonArray(str(f.earlier)!, "earlier", '[{"question":"...","answer":"..."}]', askTurn);
      }
      const r = await askLibrary(lib, need(words.join(" ") || undefined, '"<question>"'), earlier);
      const text = [r.answer, ...r.citations.map((c) => `  [${c.n}] ${c.title}${c.heading ? ` › ${c.heading}` : ""}: "${c.text}" (${c.item} ${c.start}-${c.end})`)].join("\n");
      return { data: r, text };
    },
  },

  tutor: {
    usage: '"<message>" [--item <source> [--at <heading> [--near <0 to 1>]] [--read-to <offset>] [--selected <words>]] [--source <source>]… [--skill <skill>]… [--earlier <json>] [--chat <id>] [--files <json>] [--stream <id>]   The tutor (D128): one chat turn, from your sources with citations (start/end in each doc.md), else from the web (cited by URL) or general knowledge, hints instead of answers on practice; --item is the source being read (--at the heading of the section on screen, which goes whole when the source is too long to; --near how far down the source he is, for two sections of one name; --read-to the furthest place in its text he has read to, a body offset, so the tutor knows what he has not read yet; --selected words of it he selected, which "this" in the message then means), --source and --skill what he @-mentioned, --earlier is [{message, reply, exercise?, files?}] (use - to read the JSON from stdin) (a turn that set an exercise carries it, so feedback judges against its card), --chat is the saved chat this turn belongs to (`ore chat`): its turns run as one session of claude or codex, so only what is new is sent, and --earlier, still the whole chat, starts a new session when this Mac has none for it (D338); with no --chat nothing is kept, --files is what he attached to this message, [{name, path}] as `ore chat --attach` returned them (D189), --stream <id> writes the reply as it comes as {"progress": {stream, reply}} lines on stderr (and {stream, searching} when a web search starts or ends, {stream, looking: {sections, library}} when it stops to open sections of the source or search the library before answering)',
    options: { item: { type: "string" }, at: { type: "string" }, near: { type: "string" }, "read-to": { type: "string" }, selected: { type: "string" }, source: { type: "string", multiple: true }, skill: { type: "string", multiple: true }, earlier: { type: "string" }, chat: { type: "string" }, files: { type: "string" }, stream: { type: "string" } },
    async run(words, f) {
      const lib = openLibrary();
      let earlier: TutorTurn[] = [];
      if (str(f.earlier)) {
        earlier = jsonArray(f.earlier === "-" ? await readStdin() : str(f.earlier)!, "earlier", '[{"message":"...","reply":"...","files":[{"name":"...","path":"..."}]}]', tutorTurn);
      }
      // --stream <id>: the reply as it is written, and a web search starting, as `{"progress": {stream, …}}`
      // lines on stderr, which the app shows on the turn with that id (Codex: the search alone).
      const stream = str(f.stream);
      const onProgress = stream ? (p: TutorProgress) => void process.stderr.write(JSON.stringify({ progress: { stream, ...p } }) + "\n") : undefined;
      let files: { name: string; path: string }[] = [];
      if (str(f.files)) {
        files = jsonArray(str(f.files)!, "files", '[{"name":"...","path":"..."}]', chatFile);
      }
      const r = await tutor(lib, need(words.join(" ") || undefined, '"<message>"'), { earlier, files, chat: str(f.chat), item: str(f.item), at: str(f.at), readTo: int(f["read-to"], "read-to"), selected: str(f.selected), near: f.near === undefined ? undefined : Math.max(0, Math.min(1, Number(str(f.near)) || 0)), sources: strs(f.source), skills: strs(f.skill), onProgress });
      const text = [withSteps(r), ...(r.exercise?.cases ?? []).map((c, i) => `  ${"AB"[i]}: ${c}`), ...r.marks.map((m) => `  ${m.covered ? "got" : "missed"}: ${m.point}${m.quote ? ` (“${m.quote}”)` : ""}`), ...(r.general ? ["  (general knowledge, not from your sources)"] : []), ...r.citations.map((c) => ("url" in c ? `  [${c.n}] ${c.title || c.site}: "${c.text}" ${c.url}` : `  [${c.n}] ${c.title}${c.heading ? ` › ${c.heading}` : ""}: "${c.text}" (${c.item} ${c.start}-${c.end})`))].join("\n");
      return { data: r, text };
    },
  },

  chat: {
    usage: "[--find <words>] | <id> [--set [--merge] [--keep-time] | --title <name> | --delete] | <exercise-id> --exercise | --attach <file> | --attach - --name <name>   Saved chats (D61, D172), chats/<id>.json: list Tutor's chats (last changed first), print one, replace one with the chat JSON on stdin ({id, title, carry, turns}; --merge keeps turns and replies saved since that copy was read, as the app saves so two windows lose nothing; --keep-time keeps its `updated`, as Undo of a delete does), --find lists those whose name or messages hold every word; --title names one; or delete one (prints it, so it can be set back). --exercise reads the chat for an exercise. --attach copies a file for a message into chats/files/ (an image, a PDF or a text file, 20 MB at most; --attach -: its bytes in base64 on stdin, as pasted) and prints {name, path, kind} (D189)",
    options: { set: { type: "boolean" }, merge: { type: "boolean" }, "keep-time": { type: "boolean" }, delete: { type: "boolean" }, find: { type: "string" }, title: { type: "string" }, exercise: { type: "boolean" }, attach: { type: "string" }, name: { type: "string" } },
    async run([id], f) {
      const lib = openLibrary();
      if (str(f.attach)) {
        const from = str(f.attach)!;
        const c = await attachToChat(lib, from === "-" ? { name: need(str(f.name), "--name"), data: fromBase64(await readStdin()) } : from);
        return { data: { ...c, root: lib.root }, text: `Attached ${c.name} as ${c.path}` };
      }
      if (f.set) {
        const json = await readStdin();
        const given = (() => { try { return (JSON.parse(json) as { id?: unknown }).id; } catch { return undefined; } })();
        if (id && given !== id) throw new Error(`the chat on stdin is ${String(given)}, not ${id}`);
        const c = await saveChat(lib, json, { touch: !f["keep-time"], merge: !!f.merge });
        return { data: c, text: `Saved chat ${c.id}` };
      }
      if (str(f.title) !== undefined) {
        const c = await renameChat(lib, need(id, "<id>"), str(f.title)!);
        return { data: c, text: `Named chat ${c.id} “${c.title}”` };
      }
      if (f.delete) {
        const c = await deleteChat(lib, need(id, "<id>"));
        return { data: c, text: `Deleted chat ${c.id}` };
      }
      if (f.exercise) {
        const c = readExerciseChat(lib, need(id, "<exercise-id>"));
        return { data: c, text: c.turns.map((t) => `> ${t.message}\n${t.reply ?? ""}`).join("\n\n") || "No messages yet." };
      }
      if (id) {
        const c = readChat(lib, id);
        return { data: { ...c, root: lib.root }, text: [c.title, ...c.turns.map((t) => `\n> ${t.message}\n${typeof t.reply === "string" ? t.reply : ""}`)].join("\n") };
      }
      const rows = listChats(lib, str(f.find));
      return { data: rows, text: rows.map((r) => `${r.id}  ${r.updated.slice(0, 16).replace("T", " ")}  ${r.title}`).join("\n") || "No chats yet." };
    },
  },

  "tutor-card": {
    usage: '<source> --card <json> --ai <json> [--citations <json>]   Keep the card a tutor reply proposed (D128): {kind, content_type, question, answer, rubric} as `ore tutor` returned it, with that reply\'s ai stamp and local passages; it goes into review as a draft',
    options: { card: { type: "string" }, ai: { type: "string" }, citations: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const json = (v: string | undefined, name: string) => {
        try { return JSON.parse(need(v, `--${name}`)); } catch (e) { throw (e as Error).message.startsWith("missing") ? e : new Error(`--${name} must be JSON`); }
      };
      const citations = f.citations === undefined ? [] : json(str(f.citations), "citations");
      const c = await addTutorCard(lib, need(ref, "<source>"), json(str(f.card), "card"), json(str(f.ai), "ai"), citations);
      return { data: { id: c.meta.id, item: c.meta.item, kind: c.meta.kind, question: c.question }, text: `Added card ${c.meta.id}` };
    },
  },

  recall: {
    usage: '<item> [--chapter N [--heading "<title>"]] --text "<text>" | --feedback | --chapter N --undo   store free recall, also appended to the source note (clears old feedback) / AI feedback on it (+ after-answers when not a chapter) / take a chapter\'s recall back (the note keeps the words)',
    options: { text: { type: "string" }, feedback: { type: "boolean" }, chapter: { type: "string" }, heading: { type: "string" }, undo: { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      const item = need(ref, "<item>");
      if (f.undo) {
        const n = int(f.chapter, "chapter");
        if (n === undefined) throw new Error("--undo takes back a chapter's recall: give --chapter N");
        const r = await clearChapterRecall(lib, item, n);
        return { data: r, text: r.removed ? `Chapter ${n} recall taken back for ${r.item}; the note keeps the words` : `Chapter ${n} had no recall` };
      }
      if ((f.text !== undefined) === Boolean(f.feedback)) throw new Error("give exactly one of --text or --feedback");
      const chapter = int(f.chapter, "chapter");
      if (chapter !== undefined) {
        if (f.text !== undefined) {
          const r = await setChapterRecall(lib, item, chapter, str(f.text) ?? "", str(f.heading));
          return { data: r, text: `Chapter ${chapter} recall saved for ${r.item} (${r.recall.at}); added to the source note` };
        }
        const { ai, ...r } = await chapterRecallFeedback(lib, item, chapter);
        const text = [r.feedback, ...(r.section_lines ? [`Section lines: ${r.section_lines}`] : []), ...(r.missed.length ? ["Missed:", ...r.missed.map((m) => `  - ${m}`)] : []), `(${ai.vendor} ${ai.model} ${ai.prompt_version})`].join("\n");
        return { data: r, text };
      }
      if (f.text !== undefined) {
        const r = await setRecall(lib, item, str(f.text) ?? "");
        return { data: r, text: `Recall saved for ${r.item} (${r.recall.at}); added to the source note` };
      }
      const { ai, ...r } = await recallFeedback(lib, item);
      const text = [
        r.feedback,
        ...(r.section_lines ? [`Section lines: ${r.section_lines}`] : []),
        ...r.questions.map((q) => `${q.n}. ${q.feedback}`),
        ...(r.missed.length ? ["Missed:", ...r.missed.map((m) => `  - ${m}`)] : []),
        `(${ai.vendor} ${ai.model} ${ai.prompt_version})`,
      ].join("\n");
      return { data: r, text };
    },
  },

  "key-points": {
    usage: "<item>                       AI: 2–4 key points per prequestion with the passages that support them (D56); skips prequestions that have them",
    async run([ref]) {
      const lib = openLibrary();
      const r = await writeKeyPoints(lib, need(ref, "<item>"));
      const text = r.prequestions
        .map((p, i) => [`${i + 1}. ${p.q}`, ...(p.points ?? []).map((k) => `  - ${k.text} (${k.evidence.length} passage${k.evidence.length === 1 ? "" : "s"})`)].join("\n"))
        .join("\n");
      return { data: r, text };
    },
  },

  scope: {
    usage: "<item> [--reached N] [--leave-out \"text\"] [--no-ai]   a partway finish (D100): leaves out prequestions answered only past body offset N, and (AI) those his note rules out; --no-ai saves the note without asking",
    options: { reached: { type: "string" }, "leave-out": { type: "string" }, "no-ai": { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      const reached = int(f.reached, "reached");
      const r = await scopeFinish(lib, need(ref, "<item>"), { reached, leaveOut: str(f["leave-out"]), ai: !f["no-ai"] });
      const text = r.prequestions.map((p, i) => `${i + 1}. ${p.skipped ? `(left out: ${p.skipped === "past" ? "past where you stopped" : "your note"}) ` : ""}${p.q}`).join("\n");
      return { data: r, text };
    },
  },

  check: {
    usage: "<item> <n> [--covered 1,0,1]     AI marks which key points the closed-book answer covers; --covered stores your own marks instead",
    options: { covered: { type: "string" } },
    async run([ref, nArg], f) {
      const lib = openLibrary();
      const item = need(ref, "<item>");
      const n = Number(need(nArg, "<n>"));
      if (!Number.isInteger(n)) throw new Error("<n> must be an integer");
      const marks = str(f.covered);
      if (marks !== undefined && !/^[01](,[01])*$/.test(marks)) throw new Error("--covered is a comma list of 1 and 0, one per key point");
      const r = marks === undefined ? await checkPrequestion(lib, item, n) : await setCovered(lib, item, n, marks.split(",").map((x) => x === "1"));
      const text = [`${n}. ${r.q}`, ...(r.points ?? []).map((k, i) => `  ${r.check?.covered[i] ? "✓" : "○"} ${k.text}`)].join("\n");
      return { data: r, text };
    },
  },

  explain: {
    usage: "<item> --exact \"<term>\" [--start N]   AI explains a term he doesn't know, in its paragraph, in general and as the source put it before (side quests); writes nothing",
    options: { exact: { type: "string" }, start: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const r = await explainTerm(lib, need(ref, "<item>"), need(str(f.exact), "--exact"), int(f.start, "start"));
      return { data: r, text: `Here: ${r.here}\n${r.earlier ? `Earlier${r.first?.section ? ` (first in ${r.first.section})` : ""}: ${r.earlier}\n` : ""}In general: ${r.general}\n(${r.ai.vendor} ${r.ai.model} ${r.ai.prompt_version})` };
    },
  },

  recap: {
    usage: "<item> --to N                 AI recaps the last pages he read before body offset N, for coming back after a break; writes nothing",
    options: { to: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const to = int(f.to, "to");
      if (to === undefined) throw new Error("--to N is needed: the body offset he stopped at");
      const r = await recapAt(lib, need(ref, "<item>"), to);
      return { data: r, text: `${r.recap}\n(${r.ai.vendor} ${r.ai.model} ${r.ai.prompt_version})` };
    },
  },

  "full-point": {
    usage: "<annotation>                  AI widens a highlight made by ear (`highlight --heard`) to the whole point, back and forward; one he moved since, or that was widened before, stays as it is",
    async run([ref]) {
      const a = await fullPoint(openLibrary(), need(ref, "<annotation>"));
      return { data: a, text: `${a.exact}${a.widened ? `\n(${a.widened.vendor} ${a.widened.model} ${a.widened.prompt_version})` : ""}` };
    },
  },

  research: {
    usage: "<question>                    AI finds 3–5 sources for one of his questions; `ore add <url> --for <question>` any of them",
    async run([ref]) {
      const lib = openLibrary();
      const r = await research(lib, need(ref, "<question>"));
      const text = [
        ...r.sources.map((s, i) => `${i + 1}. ${s.title} — ${s.site} · ${s.type}\n   ${s.url}\n   ${s.why}`),
        `(${r.ai.vendor} ${r.ai.model} ${r.ai.prompt_version})`,
      ].join("\n");
      return { data: r, text };
    },
  },
};
