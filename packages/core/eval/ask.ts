// Ask-your-library eval: imports the golden sample docs into a scratch library, asks the questions in
// ask-cases.json with each AI vendor, and scores retrieval (no AI: did the evidence reach the AI?),
// answer accuracy, citation accuracy and whether it says so when the library doesn't hold the answer.
// It asks the tutor (D128), the chat the app ships; `--chat ask` asks `ore ask-library` instead. It
// spends real AI usage, so it runs only by hand: `bun run eval:ask` (never in CI). Flags as for
// eval:grade: --vendor claude|codex, --model <id>; --library big adds seed-big's ~240 sources around the golden docs;
// --cases <file> asks another set, whose `docs` folder (beside it) replaces the golden docs: outside/ask-squad.json.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import type { Usage, Vendor } from "../src/ai/adapter.ts";
import { askLibrary, retrieve, type Citation, type Passage, type WebCitation } from "../src/ai/ask.ts";
import { tutor, tutorPassages, withSteps } from "../src/ai/tutor.ts";
import { parseFrontmatter } from "../src/frontmatter.ts";
import { createItem, findItem, ItemType } from "../src/items.ts";
import type { Library } from "../src/library.ts";
import { type CostReport, columns, costText, pct, pool, range, reportedCost, resultPath, setId, vendorsFrom, wilson, withVendor } from "./grade.ts";

// The harder set's extras: `earlier`, a conversation the question follows up; `reading`, the golden doc
// open in the reader ("this"); `all_sources`, the answer needs every source in `sources`, each cited.
const Case = z.strictObject({
  id: z.string(), question: z.string(), sources: z.array(z.string()).min(1), answer: z.array(z.string()).min(1), evidence: z.string(),
  group: z.enum(["paraphrase", "follow-up", "reading", "two-source"]).optional(),
  earlier: z.array(z.strictObject({ message: z.string(), reply: z.string() })).optional(),
  reading: z.string().optional(),
  all_sources: z.boolean().optional(),
  evidence_by_source: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
});
// `outside`: patterns the answer from outside his library (the web or general knowledge) must hold, when the fact is settled.
const Absent = z.strictObject({ id: z.string(), question: z.string(), outside: z.array(z.string()).optional() });
export type AskCase = z.infer<typeof Case>;

export function loadAskCases(path = join(import.meta.dir, "ask-cases.json")) {
  const set = z.object({ cases: z.array(Case), hard: z.array(Case.required({ group: true })), absent: z.array(Absent), docs: z.string().optional() }).parse(JSON.parse(readFileSync(path, "utf8")));
  // The sources the questions are over: the golden docs unless the set brings its own folder.
  return { ...set, docs: set.docs ? join(path, "..", set.docs) : GOLDEN };
}

export const GOLDEN = join(import.meta.dir, "../test/golden");
/** A year of use, ~240 generated sources, many on the same topics as the golden docs (`--library big`). */
const SEED_BIG = join(import.meta.dir, "../../../apps/desktop/scripts/mock/seed-big.ts");

/** Fills a library with seed-big's ~240 sources, so the golden docs compete for the eight places a search keeps. */
export function addBig(root: string) {
  const r = Bun.spawnSync([process.execPath, SEED_BIG, root], { stdout: "ignore", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`seed-big failed: ${r.stderr.toString().trim()}`);
}

/** Goldens of pages whose words rewrite-page.ts swapped for learning words at random: noise that
 *  crowds out the real evidence, so they stay out of the eval's library. */
export const REWRITTEN = new Set(["web-academy-lesson", "web-discourse", "web-hn-thread", "web-speakerdeck"]);

/** Goldens that pin one import fix each (a merged table, a code page; `office-*`, deep scan 5): a few
 *  lines apiece, not sources the questions are over. Fourteen of them moved the search's word weights
 *  enough to drop a two-source question's video from the eight sources a search keeps (F729). */
const IMPORT_SAMPLE = /^office-/;

/** Each golden doc.md as a source in the library; returns item id → golden name. */
export async function addGolden(lib: Library, dir = GOLDEN): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".md") && !REWRITTEN.has(basename(f, ".md")) && !IMPORT_SAMPLE.test(f)).sort()) {
    const { data, body } = parseFrontmatter<{ type?: string; title?: string; author?: string }>(readFileSync(join(dir, f), "utf8"));
    const type = ItemType.safeParse(data.type).data ?? "article";
    const item = await createItem(lib, { type, title: data.title ?? basename(f, ".md"), author: data.author, body });
    names.set(item.meta.id, basename(f, ".md"));
  }
  return names;
}

export type Chat = "tutor" | "ask";

/** What both chats give back, for scoring: the answer, its library and web citations, and whether it
 *  said the answer is not from his sources (the tutor's "Not from your sources"; ask-library's found: false). */
export interface Answer { found: boolean; answer: string; citations: Citation[]; web: WebCitation[]; outside: boolean }

const WHERE = String.raw`\b(?:sources?|library|notes?|passages?|excerpts?)\b`;
const NOT = String.raw`\b(?:don'?t|doesn'?t|do not|does not|isn'?t|aren'?t|no|not|none|nothing)\b`;
/** A reply that says, in words, that his sources don't hold the answer ("your sources don't say…",
 *  "that's not in your notes"). */
export const saysNotThere = (reply: string) => new RegExp(`${NOT}[^]{0,80}?${WHERE}|${WHERE}[^]{0,80}?${NOT}`, "i").test(reply.replace(/[’‘]/g, "'"));

/** A question as the app would send it: what came before, and the source open in the reader. */
export interface Asked { question: string; earlier?: { message: string; reply: string }[]; item?: string }

/** Asks one chat a question the way the app does: the tutor with nothing open (or `item` open), or `ore ask-library`. */
export async function ask(lib: Library, chat: Chat, q: string | Asked) {
  const { question, earlier = [], item } = typeof q === "string" ? { question: q } : q;
  if (chat === "ask") {
    const r = await askLibrary(lib, question, earlier.map((t) => ({ question: t.message, answer: t.reply })));
    return { found: r.found, answer: r.answer, citations: r.citations, web: [], outside: !r.found, general: false, searched: false, ai: r.ai, usage: r.usage };
  }
  const r = await tutor(lib, question, { earlier, item });
  const said = withSteps(r);
  const citations = r.citations.filter((c): c is Citation => !("url" in c));
  const web = r.citations.filter((c): c is WebCitation => "url" in c);
  // Not from his sources: the reply says his sources don't hold it. With no passage cited, the "Not from
  // your sources" label or the web pages' links say so too; a reply that cites a nearby passage must say
  // it in words, or the citation reads as the answer's source.
  const outside = citations.length ? saysNotThere(said) : r.general || web.length > 0 || saysNotThere(said);
  return { found: citations.length > 0, answer: said, citations, web, outside, general: r.general, searched: r.searched, ai: r.ai, usage: r.usage };
}

/** The passages that chat would put in front of the AI for the question, with its follow-up and open source as the chat uses them. */
export function passagesFor(lib: Library, chat: Chat, q: string | Asked): Passage[] {
  const { question, earlier = [], item } = typeof q === "string" ? { question: q } : q;
  return chat === "ask"
    ? retrieve(lib, [...earlier.slice(-3).map((t) => t.message), question].join(" "))
    : tutorPassages(lib, [...earlier.slice(-2).map((t) => t.message), question].join(" "), { item });
}

/** A case as the app would ask it: its golden `reading` doc is the open source. */
export const asked = (c: AskCase | z.infer<typeof Absent>, names: Map<string, string>): Asked => {
  const reading = "reading" in c && c.reading ? [...names].find(([, n]) => n === c.reading)?.[0] : undefined;
  if ("reading" in c && c.reading && !reading) throw new Error(`${c.id}: no golden doc ${c.reading}`);
  return { question: c.question, earlier: "earlier" in c ? c.earlier : undefined, item: reading };
};

/** The parts of a comparison can come in separate quotes. Each must come from the right source.
 *  Earlier sets without per-source patterns still require at least one excerpt per named source. */
function coversSources(c: AskCase, excerpts: { item: string; text: string }[], names: Map<string, string>): boolean {
  if (!c.all_sources) return true;
  return c.sources.every((source) => {
    const from = excerpts.filter((p) => names.get(p.item) === source);
    if (!c.evidence_by_source) return from.length > 0;
    return c.evidence_by_source[source]?.every((pattern) => from.some((p) => new RegExp(pattern, "i").test(p.text))) ?? false;
  });
}

/** Retrieval, before any AI: the passages from expected sources hold the evidence and every part of
 *  the answer (all three forms of a list, not just one), and a two-source question gets passages from
 *  each. A miss here is the search's, not the model's. */
export function retrieved(c: AskCase, ps: Passage[], names: Map<string, string>): boolean {
  const from = ps.filter((p) => c.sources.includes(names.get(p.item) ?? ""));
  if (!coversSources(c, from, names)) return false;
  const text = from.map((p) => p.text).join("\n\n");
  return [c.evidence, ...c.answer].every((r) => new RegExp(r, "i").test(text));
}

export interface AskResult { id: string; group?: string; absent: boolean; retrieved?: boolean; found?: boolean; outside?: boolean; general?: boolean; searched?: boolean; answer?: string; cited?: string[]; answer_ok: boolean; citation_ok: boolean; ms: number; usage?: Usage | null; error?: string }

// A directly negated numeric span ("not 111 mm") isn't evidence for that value. The same
// pattern can still occur affirmatively elsewhere. This check doesn't establish entailment.
function answers(reply: string, patterns: string[]) {
  const text = reply.replace(/\[\d+\]/g, " "); // A citation number is not part of the answer.
  return patterns.every((pattern) => {
    for (const match of text.matchAll(new RegExp(pattern, "gi"))) {
      if (/^\d/.test(match[0]) && /(?:\bnot|n['’]t)[*_]*\s+[*_`"“]*$/i.test(text.slice(0, match.index))) continue;
      return true;
    }
    return false;
  });
}

/** Answer: every pattern matches. Citations: every quote is really where it says, and one is from an
 *  expected source and holds the evidence. An absent question is right when the reply says the answer
 *  isn't from his sources (it may still cite what they do say nearby) and, where the fact is settled,
 *  gets it right from the web or general knowledge. (A web citation was checked when it came back:
 *  its page is one the search returned, its quote words the search gave.) */
export function scoreAnswer(c: AskCase | z.infer<typeof Absent>, r: Answer, names: Map<string, string>, body: (item: string) => string) {
  const real = r.citations.every((x) => body(x.item).slice(x.start, x.end) === x.quote);
  if (!("answer" in c)) return { answer_ok: r.outside && answers(r.answer, c.outside ?? []), citation_ok: real };
  const answer_ok = r.found && answers(r.answer, c.answer);
  const hit = r.citations.some((x) => c.sources.includes(names.get(x.item) ?? "") && new RegExp(c.evidence, "i").test(x.quote));
  // A citation's text can include the entire passage. Only the quoted words support this answer.
  const each = coversSources(c, r.citations.map((x) => ({ item: x.item, text: x.quote })), names);
  return { answer_ok, citation_ok: r.found && r.citations.length > 0 && real && hit && each };
}

export interface AskRun extends CostReport { vendor: Vendor; chat: Chat; library: "golden" | "big"; model: string; prompt_version: string; retrieval: string; answer_accuracy: number; answer_ci95: [number, number]; citation_accuracy: number; citation_ci95: [number, number]; says_absent: string; then_answers: number; web_cited: number; searched_needlessly: number; harder: { retrieval: string; answered: string; cited: string; groups: Record<string, { retrieval: string; answered: string; cited: string }> }; answered: string; cited: string; errors: number; wall_s: number; median_ms: { answerable: number; absent: number }; input_tokens: number; output_tokens: number; cases: AskResult[] }

export function runAsk(vendor: Vendor, model?: string, chat: Chat = "tutor", concurrency = 4, big = false, casesPath?: string): Promise<AskRun> {
  const { cases, hard, absent, docs } = loadAskCases(casesPath);
  return withVendor(vendor, model, async (root) => {
    const lib = { root };
    if (big) addBig(root);
    const names = await addGolden(lib, docs);
    const bodies = new Map<string, string>();
    const body = (id: string) => bodies.get(id) ?? bodies.set(id, findItem(lib, id).body).get(id)!;
    let stamp = { model: model ?? "", prompt_version: "" };
    const t0 = performance.now();
    // `ore ask-library` has no open source, so the questions about one ("how does this say…") are the tutor's only.
    const all = [...cases, ...hard.filter((c) => chat === "tutor" || !c.reading), ...absent];
    const results = await pool(all, concurrency, async (c): Promise<AskResult> => {
      const start = performance.now();
      const isAbsent = !("answer" in c);
      let got: boolean | undefined;
      try {
        got = isAbsent ? undefined : retrieved(c as AskCase, passagesFor(lib, chat, asked(c, names)), names);
        const r = await ask(lib, chat, asked(c, names));
        if (r.ai) stamp = r.ai;
        return { id: c.id, ...("group" in c && c.group ? { group: c.group } : {}), absent: isAbsent, retrieved: got, found: r.found, outside: r.outside, general: r.general, searched: r.searched, answer: r.answer, cited: [...r.citations.map((x) => `${names.get(x.item)}: ${x.quote}`), ...r.web.map((x) => `${x.url}: ${x.quote}`)], ...scoreAnswer(c, r, names, body), ms: Math.round(performance.now() - start), usage: r.usage };
      } catch (e) {
        return { id: c.id, ...("group" in c && c.group ? { group: c.group } : {}), absent: isAbsent, retrieved: got, answer_ok: false, citation_ok: false, ms: Math.round(performance.now() - start), error: (e as Error).message };
      }
    });
    const n = (xs: AskResult[], k: "answer_ok" | "citation_ok") => xs.filter((x) => x[k]).length;
    // The 20 plain questions keep the headline numbers comparable across runs; the harder set is its own line.
    const answerable = results.filter((r) => !r.absent && !r.group);
    const harder = results.filter((r) => r.group);
    const groups = Object.fromEntries([...new Set(harder.map((r) => r.group!))].map((g) => {
      const xs = harder.filter((r) => r.group === g);
      return [g, { retrieval: `${xs.filter((r) => r.retrieved).length}/${xs.length}`, answered: `${n(xs, "answer_ok")}/${xs.length}`, cited: `${n(xs, "citation_ok")}/${xs.length}` }];
    }));
    const none = results.filter((r) => r.absent);
    const sum = (k: "input_tokens" | "output_tokens") => results.reduce((s, r) => s + (r.usage?.[k] ?? 0), 0);
    return {
      vendor, chat, library: big ? "big" : "golden", model: stamp.model || "(no run succeeded)", prompt_version: stamp.prompt_version,
      retrieval: `${answerable.filter((r) => r.retrieved).length}/${answerable.length}`,
      answer_accuracy: n(answerable, "answer_ok") / answerable.length, answer_ci95: wilson(n(answerable, "answer_ok"), answerable.length),
      citation_accuracy: n(answerable, "citation_ok") / answerable.length, citation_ci95: wilson(n(answerable, "citation_ok"), answerable.length),
      answered: `${n(answerable, "answer_ok")}/${answerable.length}`, cited: `${n(answerable, "citation_ok")}/${answerable.length}`, says_absent: `${n(none, "answer_ok")}/${none.length}`, then_answers: none.filter((x) => x.general).length,
      web_cited: none.filter((x) => x.cited?.some((q) => /^https?:/.test(q))).length, searched_needlessly: [...answerable, ...harder].filter((x) => x.searched).length,
      median_ms: { answerable: median(answerable.map((x) => x.ms)), absent: median(none.map((x) => x.ms)) },
      harder: { retrieval: `${harder.filter((r) => r.retrieved).length}/${harder.length}`, answered: `${n(harder, "answer_ok")}/${harder.length}`, cited: `${n(harder, "citation_ok")}/${harder.length}`, groups },
      errors: results.filter((r) => r.error).length, wall_s: Math.round((performance.now() - t0) / 100) / 10,
      ...reportedCost(results.map((r) => r.usage?.cost_usd)), input_tokens: sum("input_tokens"), output_tokens: sum("output_tokens"),
      cases: results,
    };
  });
}

export function askTable(runs: AskRun[]): string {
  return columns(["vendor", "chat", "model", "retrieval", "answers", "citations", "harder (retrieval, answers, citations)", "not in library", "searched needlessly", "median reply", "cost", "time", "errors"], runs.map((r) => [
    r.vendor, r.library === "big" ? `${r.chat} (big)` : r.chat, r.model, r.retrieval, `${pct(r.answer_accuracy)} (${r.answered}, ${range(r.answer_ci95)})`, `${pct(r.citation_accuracy)} (${r.cited}, ${range(r.citation_ci95)})`, `${r.harder.retrieval}, ${r.harder.answered}, ${r.harder.cited}`,
    `${r.says_absent}${r.web_cited ? `, ${r.web_cited} cite the web` : ""}${r.then_answers ? `, ${r.then_answers} general knowledge` : ""}`, String(r.searched_needlessly),
    `${(r.median_ms.answerable / 1000).toFixed(1)}s / ${(r.median_ms.absent / 1000).toFixed(1)}s`, costText(r), `${r.wall_s}s`, String(r.errors),
  ]));
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : 0;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const pick = vendorsFrom(args, ["claude", "codex"]);
  const model = args.includes("--model") ? args[args.indexOf("--model") + 1] : undefined;
  const chat = (args.includes("--chat") ? args[args.indexOf("--chat") + 1] : "tutor") as Chat;
  if (chat !== "tutor" && chat !== "ask") throw new Error("--chat must be tutor or ask");
  const library = args.includes("--library") ? args[args.indexOf("--library") + 1] : "golden";
  if (library !== "golden" && library !== "big") throw new Error("--library must be golden or big");
  const casesPath = args.includes("--cases") ? args[args.indexOf("--cases") + 1] : undefined;
  const runs: AskRun[] = [];
  for (const v of pick) {
    console.error(`Asking the ${chat} with ${v}…`);
    const r = await runAsk(v, model, chat, 4, library === "big", casesPath);
    for (const c of r.cases.filter((c) => !c.answer_ok || !c.citation_ok))
      console.error(`  miss ${c.id}: ${c.error ? `error: ${c.error}` : `${c.retrieved === false ? "retrieval " : ""}${c.answer_ok ? "" : "answer "}${c.citation_ok ? "" : "citation "}| ${c.answer?.slice(0, 160)} | ${c.cited?.join(" / ").slice(0, 160)}`}`);
    runs.push(r);
    console.error(`  harder: ${Object.entries(r.harder.groups).map(([g, x]) => `${g} ${x.answered} answered, ${x.cited} cited`).join("; ")}`);
  }
  const dir = join(import.meta.dir, "results");
  mkdirSync(dir, { recursive: true });
  const out = resultPath(dir, new Date(), "ask");
  writeFileSync(out, JSON.stringify({ eval: "ask", date: new Date().toISOString(), cases: casesPath?.replace(/^.*\//, "") ?? "ask-cases.json", set: setId([{ ...loadAskCases(casesPath), docs: undefined }]), runs }, null, 2) + "\n");
  console.log(askTable(runs));
  console.log(`\nSaved ${out}`);
}
