import { readFileSync } from "node:fs";
import { relative } from "node:path";
import {
  AnswerDrawingSchema, reviewAnswer, reviewDrawing, checkAiModel, prequestionEvidence, shownExercise,
  AiStamp, CardState, cardStates, calibration, raterStats, loadParams, addCellCard, addFigureCard, figureFile, findItem, findItemDir, cardsToRemix, exerciseKinds, readReviews, doctor, findVariant, inHeadOk, cardHistory, loadSkills, rejectVariant, remixCard, restoreVariant, remixStats, reviewVersion, writeVariantContent, dueQueue, reviewOpening, endSession, sessionMissed, findCard, libraryStats, skillReport, listCards, openIndex, openLibrary, optimize, paths,
  mergedReviews, readCardFile, rebuildIndex, recordReview, reminderNote, reviewSettings, skillsFileProblems, setAiVendor, setAiModel, setJobAi, jobAi, AI_JOBS, savedModel, listModels, chooseVendor, setReviewSettings, snapshot, historyPaused, startSession, reopenSession, today, undoReview, withLock, writeCardContent, writeCardMeta, type AiJob, type Card, type Library, type QueueEntry, type Variant,
} from "@ore/core";
import { retryResult, startCatchUp, startRemix, studyResult } from "./background.ts";
import type { Command } from "./types.ts";
import { int, need, oneOf, readStdin, str, strs, table } from "./util.ts";

// The argument parser otherwise keeps the last of two different attempts.
function reviewSelector(value: unknown, name: string) {
  if (!Array.isArray(value)) return str(value);
  if (value.length !== 1) throw new Error(`Give --${name} just once.`);
  return str(value[0]);
}

async function readDrawing() {
  const input = await readStdin();
  try {
    return AnswerDrawingSchema.parse(JSON.parse(input));
  } catch {
    // JSON and schema errors can quote his words or include a whole list of bad points.
    throw new Error("--drawing needs one valid answer drawing as JSON on stdin.");
  }
}

const cardJson = (lib: Library, c: Card, state: CardState) => ({ ...c.meta, state, question: c.question, answer: c.answer, rubric: c.rubric, path: relative(lib.root, c.path) });
/** With a figure card (D166), where its image is, so review can show it. */
const figureJson = (lib: Library, c: Card) => {
  if (!c.meta.figure) return {};
  try {
    return { figure_file: figureFile(findItem(lib, c.meta.item), c.meta.figure.src) };
  } catch {
    return {}; // its source is gone: the card's text stands alone (D166)
  }
};
// A card as a variant shows it (D66): the variant's question, answer and key points, typed and
// graded like an Explain card, with the original alongside.
const variantJson = (lib: Library, c: Card, v: Variant, state: CardState) => ({
  ...cardJson(lib, c, state), kind: "prompt" as const, question: v.question, answer: v.answer, rubric: v.rubric,
  ai: v.ai, variant: v.id, original: { question: c.question, answer: c.answer, rubric: c.rubric },
});
// Text edits leave the schedule untouched. Read it before committing anything that needs it in the reply.
const progress = (lib: Library, c: Card, variant: boolean) => ({
  state: cardStates(lib)(c), history: cardHistory(lib, c), in_head_ok: !variant && inHeadOk(lib, c),
});
/** A card, or one of its variants, as review shows it: every `card show` and `card set` answers in this one
 *  shape, so an edit or a bad version keeps what review draws. history: its reviews and where each rating puts
 *  the next (D149); in_head_ok: review may offer "In my head" on this Explain card (D68; never on a variant);
 *  source_dir (below). */
const shownJson = (lib: Library, c: Card, v?: Variant | null, { state, history, in_head_ok } = progress(lib, c, !!v)) => ({
  shown: shownExercise(c, v),
  ...(v ? variantJson(lib, c, v, state) : { ...cardJson(lib, c, state), ...figureJson(lib, c), in_head_ok }),
  history,
  ...sourceDir(lib, c),
  ...passages(lib, c),
});
/** An exercise drafted from a prequestion before it kept its passages has none of its own: its prequestion's are
 *  read from the source, so the ones already in his library quote and open their passage too (real-use round 7). */
const passages = (lib: Library, c: Card) => {
  if (c.meta.evidence?.length || c.meta.from !== "prequestion" || !c.meta.prequestion) return {};
  try {
    const evidence = prequestionEvidence(findItem(lib, c.meta.item), c.meta.prequestion);
    return evidence.length ? { evidence } : {};
  } catch {
    return {}; // its source is gone
  }
};
/** source_dir: the source's folder, where the images its question and answer name are, as the reader finds them. */
export type ShownCard = ReturnType<typeof shownJson>;
const sourceDir = (lib: Library, c: Card) => {
  try {
    return { source_dir: findItemDir(lib, c.meta.item) };
  } catch {
    return {}; // its source is gone: the text stands alone
  }
};
/** The session needs the order at once and each question only as it opens. */
const reviewRow = (e: QueueEntry) => ({
  id: e.id, state: e.state, skills: e.skills, due: e.due,
  retrievability: Number(e.retrievability.toFixed(4)), relearn: e.relearn,
});
export type ReviewRow = ReturnType<typeof reviewRow>;
function openingJson({ today, queue }: ReturnType<typeof reviewOpening>, limit?: number, lib?: Library) {
  const rows = queue.slice(0, limit).map(reviewRow);
  // Save a second command for the first exercise only. If it changed or
  // couldn't be read, leave the usual card show and its error handling in place.
  if (lib && rows.length) {
    try {
      const card = findCard(lib, rows[0]!.id);
      if (card.meta.id === rows[0]!.id) return { today, queue: rows, first: shownJson(lib, card, reviewVersion(lib, card)) };
    } catch { /* The queue itself is still usable. */ }
  }
  return { today, queue: rows };
}
export type ReviewOpening = ReturnType<typeof openingJson>;
/** `ore due`: one exercise in queue order. */
const dueJson = (e: QueueEntry) => ({
  ...reviewRow(e), kind: e.kind, content_type: e.content_type, item: e.item, topics: e.topics,
  priority: e.priority, question: e.question,
});
export type DueRow = ReturnType<typeof dueJson>;
/** `ore stats --skill`: a skill's row with its strength and its solid memories at each of the last 12 week ends. */
export type SkillStatsRow = NonNullable<ReturnType<typeof skillReport>>;
/** `ore session end`: the receipt, with calibration on the week's first end screen only, never during a card (D69),
 *  and what he missed in it, for the end screen's list (D373). */
const sessionEndJson = (lib: Library, r: Awaited<ReturnType<typeof endSession>>) =>
  ({ ...r, calibration: r.calibration ?? null, missed: sessionMissed(lib, r.id) });
export type SessionEnd = ReturnType<typeof sessionEndJson>;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const oneLine = (s: string, n = 90) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

// Settings names problems in skills.yaml alongside the values that replaced them.
const settingsData = (lib: Library, vendor: ReturnType<typeof chooseVendor>) => ({
  library: lib.root, ai: loadSkills(lib).ai ?? "claude", ai_env: process.env.ORE_AI || null,
  model: savedModel(lib, vendor), model_env: process.env.ORE_AI_MODEL || null,
  jobs: Object.fromEntries(AI_JOBS.map((j) => [j, jobAi(lib, j)])) as Record<AiJob, ReturnType<typeof jobAi>>,
  review: reviewSettings(lib), problems: skillsFileProblems(lib),
});
export type SettingsData = ReturnType<typeof settingsData>;

export const studyCommands: Record<string, Command> = {
  cards: {
    usage: "[--state s] [--item i] [--skill s]",
    options: { state: { type: "string" }, item: { type: "string" }, skill: { type: "string" } },
    async run(_, f) {
      const lib = openLibrary();
      const state = oneOf(f.state, CardState.options, "state");
      const stateOf = cardStates(lib);
      const ref = str(f.item);
      // A source whose folder is gone still has exercises to find and retire (doctor's advice): its full id lists them.
      const item = ref === undefined ? undefined : (() => {
        try { return findItem(lib, ref).meta.id; }
        catch (e) { if (listCards(lib).some((c) => c.meta.item === ref.toUpperCase())) return ref.toUpperCase(); throw e; }
      })();
      const cards = listCards(lib).filter(
        (c) => (!state || stateOf(c) === state) && (!item || c.meta.item === item) && (!f.skill || c.meta.skills.includes(f.skill as string)),
      );
      return {
        data: cards.map((c) => cardJson(lib, c, stateOf(c))),
        text: cards.length ? table(cards.map((c) => [c.meta.id, stateOf(c), c.meta.kind, c.meta.content_type, oneLine(c.question, 70)])) : "No cards.",
      };
    },
  },

  card: {
    usage: 'show|edit|set|retire|restore <id> [--review] [--variant v] [--question "<q>"] [--answer "<a>"] [--point "<key point>"]... [--ai <stamp JSON or null>] [--state draft|live]   show parses the card (--review: the version review shows now, a variant in its turn, D66); edit opens $EDITOR; set replaces the question, answer or key points (--point, one per key point, in order: the whole rubric an Explain card is graded against; --variant edits that variant, its points one for one); retire removes it from review; restore undoes a retire, back to --state; figure <source> --src <image> --box x,y,w,h --answer <label>: a Fact card that hides that box of one of the source’s figures (fractions of its size, D166); cell <source> --row <row> --column <heading> --answer <cell>: a Fact card that asks one cell of one of the source’s tables (D200)',
    options: { ai: { type: "string" }, question: { type: "string" }, answer: { type: "string" }, point: { type: "string", multiple: true }, state: { type: "string" }, review: { type: "boolean" }, variant: { type: "string" }, src: { type: "string" }, box: { type: "string" }, row: { type: "string" }, column: { type: "string" } },
    async run([sub, ref], f) {
      if (!["show", "edit", "set", "retire", "restore", "figure", "cell"].includes(sub ?? "")) throw new Error("usage: ore card show|edit|set|retire|restore <id> | figure <source> | cell <source>");
      const lib = openLibrary();
      const id = need(ref, "<id>");
      if (sub === "figure") {
        const box = need(str(f.box), "--box x,y,w,h").split(",").map((n) => (n.trim() === "" ? NaN : Number(n)));
        const c = await addFigureCard(lib, id, { src: need(str(f.src), "--src <image>"), box, label: need(str(f.answer), "--answer <what’s under the box>") });
        return { data: { ...cardJson(lib, c, c.meta.state), ...figureJson(lib, c) }, text: `Made card ${c.meta.id}: ${c.answer}` };
      }
      if (sub === "cell") {
        const c = await addCellCard(lib, id, { row: need(str(f.row), "--row <the row’s name>"), column: need(str(f.column), "--column <the column’s heading>"), answer: need(str(f.answer), "--answer <what the cell says>") });
        return { data: cardJson(lib, c, c.meta.state), text: `Made card ${c.meta.id}: ${c.question}` };
      }
      if (sub === "show") {
        const c = findCard(lib, id);
        const v = f.review ? reviewVersion(lib, c) : f.variant ? findVariant(lib, c.meta.id, str(f.variant)!) : null;
        if (v) return { data: shownJson(lib, c, v), text: `${relative(lib.root, c.path)} · variant ${v.id} (${v.type})\n\n${v.question}\n---\n${v.answer}\n${v.rubric.map((p) => `- ${p}`).join("\n")}` };
        return { data: shownJson(lib, c), text: `${relative(lib.root, c.path)}\n\n${readFileSync(c.path, "utf8")}` };
      }
      if (sub === "edit") {
        const c = findCard(lib, id);
        let stateOf = cardStates(lib);
        const editor = process.env.VISUAL || process.env.EDITOR || "vi";
        // The editor talks to the terminal on stderr's side, so stdout keeps only Ore's answer (JSON with --json).
        const proc = Bun.spawn(["sh", "-c", `${editor} "$1" >&2`, "sh", c.path], { stdio: ["inherit", "inherit", "inherit"] });
        const code = await proc.exited;
        if (code !== 0) throw new Error(`the editor (${editor}) exited with ${code}, so nothing was saved`);
        const after = readCardFile(c.path);
        // Review can advance during an edit. If the history went away after the save, keep
        // the preflight state instead of reporting a failed edit that cannot be undone.
        try { stateOf = cardStates(lib); } catch { /* Last readable state. */ }
        return { data: cardJson(lib, after, stateOf(after)), text: `Saved ${after.meta.id}` };
      }
      if (sub === "set") {
        const question = str(f.question), answer = str(f.answer), rubric = f.point === undefined ? undefined : ([] as string[]).concat(f.point as string | string[]); // not strs: a point may hold a comma
        const ai = f.ai === undefined ? undefined : AiStamp.nullable().parse(JSON.parse(need(str(f.ai), "--ai <stamp JSON or null>")));
        if (!question?.trim() && !answer?.trim() && !rubric) throw new Error("give --question, --answer or --point");
        return withLock(paths.lock(lib), () => {
          const c = findCard(lib, id);
          const before = progress(lib, c, !!f.variant);
          const edit = { question, answer, rubric, ai };
          if (f.variant) {
            const v = writeVariantContent(lib, c.meta.id, str(f.variant)!, edit);
            return { data: shownJson(lib, c, v, before), text: `Saved variant ${v.id}` };
          }
          return { data: shownJson(lib, writeCardContent(c, edit), null, before), text: `Saved ${c.meta.id}` };
        });
      }
      if (sub === "retire" || sub === "restore") {
        const state: CardState = sub === "retire" ? "retired" : need(oneOf(f.state, ["draft", "live"] as const, "state"), "--state draft|live");
        return withLock(paths.lock(lib), () => {
          const c = findCard(lib, id);
          const next = { ...c, meta: { ...c.meta, state } };
          const data = { ...cardJson(lib, next, cardStates(lib)(next)), ...figureJson(lib, c) };
          writeCardMeta(c, next.meta);
          return { data, text: `${sub === "retire" ? "Retired" : "Restored"} ${c.meta.id}` };
        });
      }
      throw new Error("usage: ore card show|edit|set|retire|restore <id>");
    },
  },

  due: {
    usage: "[--limit N] [--skill s]... [--source id] [--early] [--all] [--start] [--review [--with-today [--with-first]]]   ordered review queue: due cards (never more than two likely misses in a row, D360), then up to the day's new drafts (review.new_per_day); --skill keeps cards of those skills (- for the ones filed under no skill); --source keeps one source's cards, every unseen draft of it included (Review this source); --early (with --source or --skill): only the future reviews from that source or those skills, soonest due first; --all: every unseen draft, past the day's new-card limits; --start: a session's first fetch, opening on the likeliest recall of the first ten (D176); --review: with --json send only the queue fields needed in a session; --with-today includes the day's starting progress alongside that queue, --with-first also asks for the first exercise as card show --review would return it",
    options: { limit: { type: "string" }, skill: { type: "string", multiple: true }, source: { type: "string" }, early: { type: "boolean" }, all: { type: "boolean" }, start: { type: "boolean" }, review: { type: "boolean" }, "with-today": { type: "boolean" }, "with-first": { type: "boolean" } },
    async run(_, f) {
      const lib = openLibrary();
      const picked = strs(f.skill);
      const item = typeof f.source === "string" ? findItem(lib, f.source).meta.id : undefined;
      if (f.early && !item && !picked.length) throw new Error("--early needs --source or --skill");
      // One source picked by name: every draft of it, as Review this skill's pick of a skill is still the day's.
      const opts = { skills: picked.length ? picked : undefined, item, newLimit: !f.all && !item, start: !!f.start, early: !!f.early };
      const limit = int(f.limit, "limit");
      if (limit !== undefined && limit < 0) throw new Error("--limit must be 0 or more"); // slice(0, -1) would drop the last
      if (f["with-first"] && !f["with-today"]) throw new Error("--with-first needs --with-today");
      if (f["with-today"]) {
        if (!f.review || !f.json) throw new Error("--with-today needs --review --json");
        return { data: openingJson(reviewOpening(lib, new Date(), opts), limit, f["with-first"] ? lib : undefined) };
      }
      const all = dueQueue(lib, new Date(), opts);
      const q = all.slice(0, limit);
      const data = f.review ? q.map(reviewRow) : q.map(dueJson);
      if (f.json) return { data }; // The app never reads the terminal listing of the entire backlog.
      const text = q.length
        ? q.map((e, i) => `${String(i + 1).padStart(2)}. ${e.id}  ${e.kind}${e.state === "draft" ? " (draft)" : ""}${e.relearn ? " (relearn)" : ""}  ${e.skills.join(",") || "-"} · ${e.topics.join(",") || "-"}\n    ${oneLine(e.question)}`).join("\n") +
          (q.length < all.length ? `\n(${all.length - q.length} more ${f.early ? "upcoming" : "due"})` : "")
        : f.early ? (item ? "No future reviews from this source." : "No future reviews.") : "Nothing due.";
      return { data, text };
    },
  },

  review: {
    usage: "<card> --rating 1-4 [--shown token] [--confidence 1-3] [--answer a] [--drawing] [--ai-rating r --ai-by 'vendor model prompt@n'] [--elapsed-ms n] [--finishing] [--session id] [--variant v] [--in-head] [--cued 1-2] [--retried] | <card> --undo <ts> | <full-id> --show-answer <ts> --line <id> | <card> --show-drawing <ts> [--line <id>]   --shown: require the same exercise as card show returned; --show-answer: read one saved answer by time and line ID, including the question when its wording can be verified; --show-drawing: use the full exercise ID and its history time, plus the line ID if two reviews share that time; --drawing: vector drawing JSON on stdin, rated by you; --variant: the remixed version shown (D66); --in-head: answered in his head, self-marked (D68); --cued: how many hints he took first; --retried: a typed Fact's second try; --undo: takes back the card's latest review (its ts from the review's output)",
    options: {
      undo: { type: "string" }, drawing: { type: "boolean" }, shown: { type: "string" },
      "show-answer": { type: "string", multiple: true }, "show-drawing": { type: "string", multiple: true }, line: { type: "string", multiple: true },
      rating: { type: "string" }, confidence: { type: "string" }, answer: { type: "string" }, "ai-rating": { type: "string" }, "ai-by": { type: "string" },
      "elapsed-ms": { type: "string" }, finishing: { type: "boolean" }, session: { type: "string" }, variant: { type: "string" }, "in-head": { type: "boolean" }, cued: { type: "string" }, retried: { type: "boolean" },
    },
    async run([ref, ...extra], f) {
      const lib = openLibrary();
      const card = need(ref, "<card>");
      const read = f["show-answer"] !== undefined ? "show-answer" : f["show-drawing"] !== undefined ? "show-drawing" : null;
      if (read) {
        if (extra.length || Object.keys(f).some((k) => ![read, "line", "json"].includes(k)))
          throw new Error(`--${read} reads one review. Give only its full exercise ID, time and --line.`);
        const ts = need(reviewSelector(f[read], read), `--${read}`);
        const line = reviewSelector(f.line, "line");
        const data = read === "show-answer" ? reviewAnswer(lib, card, ts, need(line, "--line")) : reviewDrawing(lib, card, ts, line);
        return { data, text: JSON.stringify(data) };
      }
      if (f.line !== undefined) throw new Error("--line needs --show-answer or --show-drawing.");
      if (f.drawing && (extra.length || f.undo !== undefined || f["in-head"] || f["ai-rating"] !== undefined || f["ai-by"] !== undefined))
        throw new Error("--drawing takes JSON on stdin and cannot be combined with Undo, in-head or AI grading.");
      if (f.undo !== undefined) {
        await undoReview(lib, card, str(f.undo)!);
        return { data: { card: ref, undone: f.undo }, text: `Took back the review of ${ref} at ${f.undo}` };
      }
      const rating = need(int(f.rating, "rating"), "--rating");
      const confidence = int(f.confidence, "confidence");
      const aiRating = int(f["ai-rating"], "ai-rating");
      if (rating < 1 || rating > 4) throw new Error("--rating must be 1-4");
      if (confidence !== undefined && (confidence < 1 || confidence > 3)) throw new Error("--confidence must be 1-3");
      if (aiRating !== undefined && (aiRating < 1 || aiRating > 4)) throw new Error("--ai-rating must be 1-4");
      // A proposed rating is AI output, so it records who proposed it (D21): no stamp, no proposal.
      if (aiRating !== undefined && !str(f["ai-by"])?.trim()) throw new Error('--ai-rating needs --ai-by "vendor model prompt@n", as `ore grade` prints them; leave both out when no AI proposed it');
      // The stamp `ore grade` printed with its rating: vendor, model and prompt version, in that order.
      // The model is whatever sits between the two (a name with a space, or none): a rating is never lost to its stamp.
      const by = str(f["ai-by"])?.trim().split(/\s+/);
      if (by && by.length < 2) throw new Error('--ai-by takes "vendor model prompt@n", as `ore grade` prints them');
      const drawing = f.drawing ? await readDrawing() : undefined;
      const r = await recordReview(lib, card, {
        drawing, shown: str(f.shown),
        rating: rating as 1 | 2 | 3 | 4, confidence, answer: str(f.answer), ai_rating: aiRating, ai: by && { vendor: by[0]!, model: by.slice(1, -1).join(" "), prompt_version: by.at(-1)! },
        elapsed_ms: int(f["elapsed-ms"], "elapsed-ms"), finishing: Boolean(f.finishing), session: str(f.session), variant: str(f.variant), in_head: Boolean(f["in-head"]), cued: int(f.cued, "cued"), retried: Boolean(f.retried),
      });
      // A card that just became remixable, or used up its variants, gets new ones written ahead.
      const days = Math.round((Date.parse(r.due_next) - Date.now()) / 86_400_000);
      return studyResult(r, `Logged ${r.card}: rating ${r.rating}${r.finishing ? " (finished draft → live)" : ""}. Next due ${r.due_next.slice(0, 10)} (${days}d).`, startRemix(lib, { card: r.card }));
    },
  },

  stats: {
    usage: "[--skill s]                   per skill: items read, items live, cards live, reviews, retention (all, own words, no note), session starts",
    options: { skill: { type: "string" } },
    async run(_, f) {
      const lib = openLibrary();
      // One sync of the files for all three views (each opened its own: ~35 ms apiece at 950 sources).
      const index = openIndex(lib);
      try {
        // A skill page asks for its one skill each time it opens: that reads the one skill, not all of them and the total.
        const one = f.skill ? skillReport(lib, f.skill as string, new Date(), index) : undefined;
        if (f.skill && !one) throw new Error(`unknown skill "${f.skill}"`);
        const s = one ? { skills: [one], total: undefined } : libraryStats(lib, index);
        const rows = s.skills;
        const ret = (r: number | null, n: number) => (r === null ? `– (n=${n}, needs 10)` : `${pct(r)} (n=${n})`);
        const text = table([
          ["Skill", "Pri", "Read", "Items live", "Cards live", "Reviews", "Sessions", "Retention", "Own words", "No note"],
          ...[...rows.map((x) => ({ ...x, label: x.name, pri: x.priority })), ...(s.total ? [{ ...s.total, label: "All", pri: "" }] : [])].map((x) => [
            x.label, x.pri, String(x.items_read), String(x.items_live), String(x.cards_live), String(x.reviews), String(x.session_starts),
            ret(x.retention, x.retention_n), ret(x.retention_own_words, x.retention_own_words_n), ret(x.retention_no_note, x.retention_no_note_n),
          ]),
        ]);
        // remix: variant vs original pass rates, for us to watch the prompts (D66); ai_agreement and explain:
        // his rating against the AI's, typed against in-head answers; near_cut: his ratings one Good from a cut gem
        // against the other growing ones (D246). The app never shows them.
        if (one) return { data: [one], text };
        const w = loadParams(lib);
        const reviews = readReviews(lib);
        const cards = index.cards();
        const kinds = exerciseKinds(cards);
        return { data: { skills: s.skills, total: s.total!, remix: remixStats(lib), calibration: calibration(reviews, kinds), ...raterStats(mergedReviews(cards, reviews, w), kinds, w) }, text };
      } finally {
        index.close();
      }
    },
  },

  today: {
    usage: "                             Home's Today (D58, D60): the daily goal, active minutes, what is due, this week, and each skill's due cards and strength",
    async run() {
      const lib = openLibrary();
      const catchUp = startCatchUp(lib); // Home opening is the day's usual first command (D8)
      const t = today(lib);
      const min = (ms: number) => `${Math.round(ms / 60_000)} min`;
      const text = [
        `Goal ${t.goal_minutes} min${t.weekdays_only ? " (weekdays)" : ""}: ${min(t.active_ms)} done${t.met ? " · met" : t.counts ? "" : " · day off"}`,
        `${t.due} to review (~${min(t.estimate_ms)})${t.caught_up ? " · all caught up" : ""}${t.new_waiting ? ` · ${t.new_waiting} new waiting (${t.new_per_day ? `up to ${t.new_per_day} a day` : "new cards are off"})` : ""}`,
        `This week: ${t.week.map((d) => (d.status === "met" ? "●" : d.status === "short" ? "◐" : d.status === "off" ? "–" : "○")).join(" ")} · ${t.days_met} days met`,
      ].join("\n");
      return studyResult(t, text, catchUp);
    },
  },

  goal: {
    usage: '[--minutes N] [--weekdays-only true|false] [--new-per-day N] [--remix true|false] [--plan "<cue>"] [--reminder HH:MM|off]   daily review settings (D60) in skills.yaml; --remix: cards he knows come back as variants (D66); --plan: "After <cue>, I review." ("" clears it); --reminder: one notification a day (D67)',
    options: { minutes: { type: "string" }, "weekdays-only": { type: "string" }, "new-per-day": { type: "string" }, remix: { type: "string" }, plan: { type: "string" }, reminder: { type: "string" } },
    async run(_, f) {
      const lib = openLibrary();
      const bool = (k: string) => {
        const v = oneOf(f[k], ["true", "false"] as const, k);
        return v === undefined ? undefined : v === "true";
      };
      const r = await setReviewSettings(lib, {
        goal_minutes: int(f.minutes, "minutes"),
        weekdays_only: bool("weekdays-only"),
        new_per_day: int(f["new-per-day"], "new-per-day"),
        remix: bool("remix"),
        plan: str(f.plan),
        reminder: f.reminder === "off" ? "" : str(f.reminder),
      });
      const remix = f.remix === "true" ? startRemix(lib, "enabled") : "skipped";
      return studyResult(r, `Goal ${r.goal_minutes} min a day${r.weekdays_only ? ", weekdays only" : ""}; up to ${r.new_per_day} new cards a day; remix ${r.remix ? "on" : "off"}${r.plan ? `\nAfter ${r.plan}, I review.` : ""}${r.reminder ? `\nReminder at ${r.reminder}` : ""}`, remix);
    },
  },

  remind: {
    usage: "                             the day's one reminder (D67): notify only when a reminder is set, today counts, the goal is unmet and cards wait → {notify, title, body}",
    async run() {
      const lib = openLibrary();
      const catchUp = startCatchUp(lib); // the reminder agent runs with the app closed (D8)
      const r = reminderNote(lib);
      return studyResult(r, r.notify ? `${r.title}\n${r.body}` : "No reminder now.", catchUp);
    },
  },

  settings: {
    usage: "[--ai claude|codex] [--model m] [--job tutor|grade|write|ask --ai claude|codex|default]   the app's Settings: library folder, AI vendor (ORE_AI overrides it), its model (\"\" for the default; ORE_AI_MODEL overrides) and daily review. --job: that one job's own AI and model (tutor: the chat and explaining a term; grade: marking and feedback; write: exercises and quiz questions; ask: Ask your library and finding sources); --ai default puts it back on the library's AI",
    options: { ai: { type: "string" }, model: { type: "string" }, job: { type: "string" } },
    async run(_, f) {
      const lib = openLibrary();
      const job = oneOf(f.job, AI_JOBS, "job");
      if (job) {
        const own = oneOf(f.ai, ["claude", "codex", "default"] as const, "ai");
        if (!own) throw new Error("--job needs --ai claude, codex or default");
        await setJobAi(lib, job, own === "default" ? null : { ai: own, ...(typeof f.model === "string" ? { model: f.model } : {}) });
      }
      const ai = job ? undefined : oneOf(f.ai, ["claude", "codex"] as const, "ai");
      if (!job && typeof f.model === "string") checkAiModel(f.model);
      if (ai) await setAiVendor(lib, ai);
      const vendor = chooseVendor(lib);
      if (!job && typeof f.model === "string") await setAiModel(lib, vendor, f.model);
      const r = settingsData(lib, vendor);
      const { ai_env: env, model_env: modelEnv } = r;
      return { data: r, text: `Library ${r.library}\nAI ${r.ai}${env ? ` (ORE_AI=${env} overrides)` : ""}\nModel ${modelEnv ?? (r.model || "default")}${modelEnv ? " (ORE_AI_MODEL overrides)" : ""}${AI_JOBS.map((j) => (r.jobs[j] ? `\n${j}: ${r.jobs[j].ai} ${r.jobs[j].model || "default"}` : "")).join("")}` };
    },
  },

  models: {
    usage: "[claude|codex]                the models to pick from for a vendor (default: the current one): Claude's aliases, or what `codex debug models` lists → [{id, label, description}]; id \"\" is Codex's own default",
    async run([v]) {
      const lib = openLibrary();
      const vendor = oneOf(v, ["claude", "codex"] as const, "<vendor>") ?? chooseVendor(lib);
      const list = await listModels(vendor, savedModel(lib, vendor));
      return { data: list, text: list.map((m) => `${m.id || "(default)"}\t${m.label}`).join("\n") };
    },
  },

  session: {
    usage: "start [--stack]|end [<id>]|reopen <id>  review session receipts; start --stack: keep the sessions already open (the quick quiz over the main window, D76); end: that session (the last one started by default); reopen: an ended session again (an undo on its end screen)",
    options: { stack: { type: "boolean" } },
    async run([sub, id], f) {
      const lib = openLibrary();
      if (sub === "start") {
        const r = await startSession(lib, new Date(), { stack: Boolean(f.stack) });
        // Catch up on variants missed while the Mac slept (D8); this session shows the originals.
        return studyResult({ id: r.id, ts: r.ts }, `Session ${r.id} started`, startRemix(lib, "session"), startCatchUp(lib));
      }
      if (sub === "end") {
        const r = await endSession(lib, new Date(), "check", id);
        snapshot(lib, { force: true });
        return { data: sessionEndJson(lib, r), text: `Session ${r.id} ended (${r.reviews} reviews, ${r.kept} kept, ${r.rescued} rescued)` };
      }
      if (sub === "reopen") {
        await reopenSession(lib, need(id, "<id>"));
        return { data: { id }, text: `Session ${id} reopened` };
      }
      throw new Error("usage: ore session start [--stack]|end [<id>]|reopen <id>");
    },
  },

  remix: {
    usage: "[<card>...] [--pending] [--background]   write exercise versions ahead (D66). --background retries one exercise or --pending after checking what is still needed.",
    options: { pending: { type: "boolean" }, background: { type: "boolean" } },
    async run(refs, f) {
      const lib = openLibrary();
      if (f.background) {
        if (refs.length === 1 && !f.pending) return retryResult(startRemix(lib, { card: refs[0]! }));
        if (!refs.length && f.pending) return retryResult(startRemix(lib, "enabled"));
        throw new Error("Give one exercise id or --pending with --background.");
      }
      const ids = refs.length ? refs : f.pending ? cardsToRemix(lib, listCards(lib)) : [];
      if (!ids.length && f.pending) return { data: [], text: "No pending remixes" };
      if (!ids.length) throw new Error("give card ids or --pending");
      const out = [];
      for (const id of ids) out.push(await remixCard(lib, id));
      const text = out.map((r) => `${r.card}: ${r.written.length} written, ${r.rejected} rejected${r.dropped.length ? `, dropped (${r.dropped.join("; ")})` : ""}`).join("\n");
      return { data: out, text };
    },
  },

  variant: {
    usage: 'reject|restore <card> <variant> [--reason "<why>"]   B in review, "Bad version" (D66): drops the variant, and the reason goes to the writer next time; restore undoes it',
    options: { reason: { type: "string" } },
    async run([sub, card, variant], f) {
      if (sub !== "reject" && sub !== "restore") throw new Error("usage: ore variant reject|restore <card> <variant>");
      const lib = openLibrary();
      if (sub === "restore") {
        const v = await restoreVariant(lib, need(card, "<card>"), need(variant, "<variant>"));
        return { data: v, text: `Restored variant ${v.id}` };
      }
      const v = await rejectVariant(lib, need(card, "<card>"), need(variant, "<variant>"), str(f.reason));
      return studyResult(v, `Rejected variant ${v.id}`, startRemix(lib, { card: v.card }));
    },
  },

  search: {
    usage: "<query> [--limit N] [--without <ids>] [--sources [--within]]   full-text search over docs, annotations, the source note, cards, topics; --query=<words> in place of <query> for words that start with \"-\"; --sources: each source's best match, every source unless --limit, the first 60 with a snippet; --within: only the sources whose ids are on stdin, one per line, in that order (a list's rows as it shows them); --without: none of these sources, ids split by commas",
    options: { limit: { type: "string" }, sources: { type: "boolean" }, within: { type: "boolean" }, without: { type: "string" }, query: { type: "string" } },
    async run(positionals, f) {
      const lib = openLibrary();
      // --query=<words>: the app sends what he typed this way, so "-ing" or "--force" is searched for, not read as flags.
      const query = need((str(f.query) || positionals.join(" ")).trim() || undefined, "<query>");
      const limit = int(f.limit, "limit") ?? (f.sources ? Infinity : 20);
      if (limit < 1) throw new Error("--limit must be 1 or more");
      const within = f.within ? (await readStdin()).split("\n").map((l) => l.trim()).filter(Boolean) : undefined;
      const index = openIndex(lib);
      try {
        const hits = index.search(query, limit, !!f.sources, within, str(f.without)?.split(","));
        const text = hits.length ? hits.map((h) => `${h.kind.padEnd(10)} ${h.ref}  ${oneLine(h.title, 60)}\n    ${oneLine(h.snippet, 110)}`).join("\n") : "No matches.";
        return { data: hits, text };
      } finally {
        index.close();
      }
    },
  },

  snapshot: {
    usage: "[preview <commit> <path> | restore <commit> <path> --preview <token>]   request a snapshot now, compare one earlier text file, or restore the reviewed version",
    options: { preview: { type: "string" } },
    async run(args, flags) {
      const lib = openLibrary();
      if (args.length || flags.preview !== undefined) {
        const [action, revision, path] = args;
        const token = str(flags.preview);
        if (args.length !== 3 || !revision || !path || !(action === "preview" && token === undefined || action === "restore" && token)) {
          throw new Error("Use ore snapshot preview <commit> <path> first. To restore that version, pass its token with --preview.");
        }
        const { previewNote, restoreNote } = await import("@ore/core/restore-note");
        const data = token ? restoreNote(lib, revision, path, token) : previewNote(lib, revision, path);
        if (data.state === "unchanged") return { data, text: `${data.path} already matches the earlier version.` };
        if (data.state === "restored") return { data, text: `Restored ${data.path}.` + (data.previous ? ` Your previous draft is in snapshot ${data.previous}. A local copy remains at ${data.copy} for any late saves from an open editor.` : "") };
        const compare = `Earlier version\n${data.earlier}\n\nCurrent draft\n${data.current ?? "(missing)"}\n\nPreview ${data.preview}`;
        if ("error" in data) {
          console.error(`ore: ${data.error.replace(/[\r\n]+/g, " ")}`);
          return { data, text: compare, exitCode: 1 };
        }
        return { data, text: compare };
      }
      const r = snapshot(lib, { force: true });
      const paused = historyPaused(lib);
      return { data: { ...r, paused }, text: paused ? `History is paused: ${paused}` : r.committed ? "Snapshot saved" : "No new snapshot was saved. Check local history before replacing anything." };
    },
  },

  reindex: {
    usage: "                              rebuild .index from files",
    async run() {
      const lib = openLibrary();
      const r = rebuildIndex(lib);
      return { data: r, text: `Indexed ${r.changed} files${r.errors.length ? `; ${r.errors.length} unreadable (ore doctor)` : ""}` };
    },
  },

  doctor: {
    usage: "[--fix]                       validate files, anchors, orphans; --fix re-anchors edited docs",
    options: { fix: { type: "boolean" } },
    async run(_, f) {
      const lib = openLibrary();
      const r = await doctor(lib, { fix: Boolean(f.fix) });
      const lines = [
        ...r.fixed.map((x) => `fixed  ${x}`),
        ...r.issues.map((i) => `${i.level.padEnd(5)}  ${i.path}: ${i.message}`),
        `${r.errors} error(s), ${r.warnings} warning(s)`,
      ];
      return { data: r, text: lines.join("\n"), exitCode: r.ok ? 0 : 1 };
    },
  },

  optimize: {
    usage: "                              FSRS optimizer when ≥1,000 reviews; writes fsrs-params.json",
    async run() {
      const lib = openLibrary();
      const r = await optimize(lib);
      return {
        data: r,
        text: r.optimized ? `Optimized FSRS parameters from ${r.reviews} reviews → fsrs-params.json` : `Not enough reviews to optimize (${r.reviews} of ${"needed" in r ? r.needed : 1000}).`,
      };
    },
  },
};
