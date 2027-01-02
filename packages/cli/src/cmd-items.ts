import { cachedCatalog, listedItem, listedSourceRows, sourceCatalog, type SourceRow } from "@ore/core/catalog";
import { relative, resolve } from "node:path";
import { NO_SKILL } from "@ore/core/no-skill";
import { MARKS, hasMark, marksOf, markStatus, markText, markView } from "@ore/core/marks";
import { markSkillFolders, originalViewFile, paths, sourceExcerpt, withLock } from "@ore/core";
import {
  missedPassages, PartMarks, readPartRecalls, recallPart,
  digAnswer, digAsk, digReady, digState, dropDig, endDig, startDig, type Dig,
  reimportSource,
  checkItemSkills, ImportFilingSchema,
  tryView,
  undoReimport,
  readTables,
  tablesState,
  paddleHome,
  paddlePath,
  installPaddle,
  removePaddle,
  cutText,
  restoreCut,
  redoCut,
  addPageText,
  canReimport,
  hasPageText,
  undoPageText,
  redoPageText,
  allAsked, enrichLogs, listCards, markEnrichSkipped, needsExercises, type Item, type Library,
  acceptSuggestedSkill, keepPreview, addHighlight, addPoint, backfillSource, courseCoverFile, makeCourseCover, thumbnailFile, addSnippet, addSource, addTab, addText, anchorAnnotations, AnnotationStatus, dismissSuggestedSkill, findAnnotation, findItem, Intent, ItemStatus, ItemType, undoSuggestedSkill,
  addCourse, type CourseAdded, courseLessons, isCourseUrl, isPlaylistUrl, peekLink, planCourse, renameCourse, setCourseArchived, setCourseSkills,
  readPlaces, savePlace, type Place,
  appendNote, attachToNote, backlinks, getDiagram, getNotes, linkDiagram, movedDiagram, newDiagram, renameDiagram, setDiagram, listItems, answerQuestion, matchQuestion, questionFor, checkSkills, listQuestions, listTries, tryingNow, tryLine, markTried, planTry, addTry, useCount, loadSkills, libraryRoot, openLibrary, setSkillLook, archiveSkill, addSkill, arrangeSkills, SkillLayoutSchema, removeSkill, restoreSkill, renameItem, setItemAuthor, setItemPriority, checkPriority, setItemArchived, setItemPinned, fileItemSkills, SkillColor, sourceFile, readAnnotations, reviseAnnotation, highlightMove, setItemStatus, markOpened, transcriptOf, attachAudiobook, removeAudiobook, restoreAudiobook, setNotes, setPrequestionAttempt, stringifyFrontmatter, audioOf,
  type AnchoredAnnotation, type Annotation, type AnnotationPatch, type PlanInput,
} from "@ore/core";
import type { Command } from "./types.ts";

/** What follows an add, from `ore add` or a link the iPhone queued: enrichment in the background (also for a Feed
 *  post now kept, which wasn't yet), and every PDF's pages once the optional reader is installed (D125, D346). */
function afterAdd(lib: Library, item: Awaited<ReturnType<typeof addSource>>, noEnrich: boolean): string {
  const kept = !!item.kept;
  const enrich = noEnrich || (kept && !item.fromFeed) ? "skipped" : startEnrich(lib, [item.meta.id]);
  if (noEnrich && !kept) markEnrichSkipped(lib, item.meta.id);
  if (!kept && item.meta.type === "pdf" && paddlePath()) startTables(lib, item.meta.id);
  return enrich;
}
import { fromBase64, int, need, oneOf, place, progress, readStdin, str, strs, table } from "./util.ts";
import { startCatchUp, startEnrich, startTables } from "./background.ts";
import { canFill, fillOwed, importedSource, importQueued, moveQueuedRetry, queueFile, queueLink, queuedLinks, removeQueuedLink, restoreQueuedLink } from "@ore/core";

const INTENTS = Intent.options;

/** `enrich_error`: why background enrich failed, for a source it never enriched (the reader shows it at once);
 *  `enrich_skipped`: it was added with no enrich on its way, so nothing is writing its prequestions. */
const enrichFailure = (logs: ReturnType<typeof enrichLogs>, i: Pick<Item, "meta">) => (i.meta.enriched_at ? {} : logs(i.meta.id));
/** Why a finished source's exercises weren't drafted, while some are still missing. */
function undrafted(lib: Library, logs: ReturnType<typeof enrichLogs>, row: SourceRow): { undrafted?: string } {
  const { id, status } = row.meta;
  const why = status === "done" && !row.unavailable ? logs(id).enrich_error : undefined;
  if (!why) return {};
  // An opening question may be covered by an exercise from another source in the skill.
  const cards = row.meta.prequestions?.some(p => p.asked_by) ? listCards(lib) : listCards(lib, id, { readOnly: true });
  return needsExercises(row, cards) ? { undrafted: why } : {};
}

const originalView = (item: Item) => {
  const original_view = originalViewFile(item);
  return original_view ? { original_view } : {};
};

function annotationLine(a: AnchoredAnnotation): string {
  const where = a.anchor ? `${a.anchor.start}-${a.anchor.end}${a.anchor.method === "position" ? "" : ` (${a.anchor.method})`}` : "ORPHANED";
  const quote = a.exact.replace(/\s+/g, " ");
  const marks = marksOf(a).map((m) => m === "card" ? m : `${m} (${markStatus(a, m)})`).join(", ") || "keep";
  const note = markText(a, "keep");
  const question = hasMark(a, "question") && markText(a, "question");
  const plan = hasMark(a, "apply") && markText(a, "apply");
  return [
    `${a.id}  ${marks}  ${where}`,
    `    "${quote.length > 100 ? quote.slice(0, 97) + "…" : quote}"`,
    note && `    note: ${note}`,
    question && `    question: ${question}`,
    plan && `    plan: ${plan}`,
  ].filter(Boolean).join("\n");
}

/** A course's skills and the lesson to show: the first one not done (done only when all are). */
function courseNow(lib: Library, id: string) {
  const lessons = listItems(lib).filter((i) => i.meta.course?.id === id).sort((a, b) => a.meta.course!.part - b.meta.course!.part);
  const first = lessons.find((l) => l.meta.status !== "done") ?? lessons[0];
  return { skills: first?.meta.skills ?? [], first: first && { id: first.meta.id, title: first.meta.title, status: first.meta.status } };
}

/** Include every completed change, even on a course whose remaining lessons failed. */
function addedCourse(lib: Library, r: CourseAdded, enrich: string) {
  const lessons = r.added.map((i) => ({ id: i.meta.id, title: i.meta.title, type: i.meta.type, part: i.meta.course!.part }));
  const filled = r.filled.map((i) => ({ id: i.meta.id, title: i.meta.title, part: i.meta.course!.part }));
  return {
    course: r.course, lessons, kept: r.kept, filled, failed: r.failed, filed: r.filed, filings: r.filings,
    restored: r.restored, revived: r.revived, enrich, ...courseNow(lib, r.course.id),
  };
}
export type AddedCourse = ReturnType<typeof addedCourse>;

/** His first highlight or note line in a Feed post keeps it as a source, and starts its enrich. */
async function keptFromFeed(lib: Library, item: Item): Promise<boolean> {
  if (!item.meta.preview || !(await keepPreview(lib, item.meta.id))) return false;
  startEnrich(lib, [item.meta.id]);
  return true;
}

/** The source returned by `ore add`. A duplicate can be both restored and newly filed. */
function addedSource(item: Awaited<ReturnType<typeof addSource>>, path: string, enrich: string) {
  const { kept, ...source } = importedSource(item);
  return { ...source, ...(kept && { kept }), type: item.meta.type, path, enrich };
}
export type AddedSource = ReturnType<typeof addedSource>;

function appliedFiling({ meta, filed, preserved, topicSkills, move }: Awaited<ReturnType<typeof fileItemSkills>>) {
  return { ...meta, filed, preserved, topicSkills: topicSkills ?? {}, moved: !!move };
}
export type AppliedFiling = ReturnType<typeof appliedFiling>;

/** Only a complete read of a skill can say it has no questions or techniques. */
function markedSources(lib: Library, pick?: string[]) {
  if (pick && !pick.length) return { rows: [], missing: undefined };
  const unavailable: string[] = [];
  const rows = sourceCatalog(lib, unavailable).filter(row => !row.meta.preview);
  // Without a cached row we cannot tell which skill this source belongs to.
  const missing = unavailable[0] ?? rows.find(r => r.unavailable && !r.meta.archived_at && (!pick || pick.some(s => r.meta.skills.includes(s))))?.unavailable;
  return { rows: rows.filter(r => !r.unavailable), missing };
}

const questionList = (questions: ReturnType<typeof listQuestions>, warning: string | null) => ({ questions, warning });
export type QuestionList = ReturnType<typeof questionList>;

const tryList = (tries: ReturnType<typeof listTries>, warning: string | null) => ({ tries, warning });
export type TryList = ReturnType<typeof tryList>;

const savedTry = ({ tried, item, undoPick }: Awaited<ReturnType<typeof planTry>>) => ({ ...tryView(item, tried), undoPick });
export type SavedTry = ReturnType<typeof savedTry>;

async function importedInbox(lib: Library, owe: boolean) {
  const r = await importQueued(lib, async (url, skills, capture) => {
    // A playlist or a course the phone queued comes in here as a course, a lesson per video (D79): its own
    // add refuses one, which the phone says the Mac does (Codex UX sweep 8). The phone (--owe) can't.
    // A playlist only: an Academy lesson's own link stays one source, as the phone adds it.
    if (!owe && isPlaylistUrl(url)) {
      const c = await addCourse(lib, await planCourse(url), { skills });
      const missing = c.failed[0];
      const retry = missing && `Lesson ${missing.part}${c.failed.length > 1 ? ` and ${c.failed.length - 1} more` : ""} failed. ${missing.error} Ore will retry the missing lessons.`;
      if (retry && !c.added.length && !c.filled.length && !c.filings.length && !c.restored.length) throw new Error(retry);
      const enrich = startEnrich(lib, c.added.map((i) => i.meta.id));
      const first = c.added[0] ?? courseLessons(lib, c.course.id)[0];
      return { ...addedCourse(lib, c, enrich), ...(retry && { retry }), id: first?.meta.id ?? c.course.id, title: c.course.title, kept: !c.added.length };
    }
    const item = await addSource(lib, url, { skills, owe, capture });
    afterAdd(lib, item, false);
    return importedSource(item);
  });
  // What a phone added with a part owed (a video's transcript) is filled here, then enriched.
  // --owe (the iPhone): an episode is in at once, and the app fills it after, showing how far it is.
  const filled = owe ? [] : (await fillOwed(lib)).map((i) => ({ id: i.meta.id, title: i.meta.title }));
  for (const i of filled) startEnrich(lib, [i.id]);
  return { ...r, filled };
}
export type InboxImports = Awaited<ReturnType<typeof importedInbox>>;

/** `ore ls`: one source as a list row. */
const listedJson = (lib: Library, logs: ReturnType<typeof enrichLogs>, row: SourceRow) => ({
  ...row.meta, ...row.details, dir: row.dir, ...enrichFailure(logs, row), ...undrafted(lib, logs, row),
  ...(row.unavailable && { unavailable: row.unavailable }),
});
export type ListedSource = ReturnType<typeof listedJson>;
/** `places`: where he stopped in each source, on whichever device he read it last (places.ts); the app keeps its own copy. */
const sourceList = (items: ListedSource[], unavailable: string[], places: Place[] = []) => ({ items, unavailable, places });
export type SourceList = ReturnType<typeof sourceList>;

/** `ore show`: one source with its text and highlights, as the reader opens it. */
const shownJson = async (lib: Library, item: Item, annotations: AnchoredAnnotation[]) => ({
  ...originalView(item),
  ...item.meta, prequestions: item.meta.prequestions ?? [], path: relative(lib.root, item.docPath), dir: item.dir, source_file: sourceFile(item), thumbnail: thumbnailFile(item), ...enrichFailure(enrichLogs(lib), item), ...tablesState(lib, item),
  body: item.body, annotations,
  ...((item.meta.type === "youtube" || item.meta.video) && { transcript: transcriptOf(item) }),
  ...(item.meta.type !== "youtube" && !item.meta.video && { audio: audioOf(item, lib) ?? undefined }),
  ...(hasPageText(item) && { page_text: true }),
  ...(canReimport(item) && { reimport: true }),
  ...(item.meta.prequestions?.some((p) => p.asked_by) && allAsked(item, listCards(lib)) && { all_asked: true }),
  ...(item.meta.owed?.length && { fills_here: await canFill(item) }),
});
export type ShownSource = Awaited<ReturnType<typeof shownJson>>;

/** `ore highlight`, `ore annotate`: the highlight as written; `had`, as it stood in the library just before (none for a
 *  new one), which is what an Undo goes back to; `kept_from_feed` when it kept a Feed post as a source. */
export type Highlighted = Annotation & { kept_from_feed?: true; had?: Annotation };

/** A highlight or question as a reimport reports it. */
const brief = (a: { id: string; exact: string; intent: string }) => ({ id: a.id, exact: a.exact, intent: a.intent });

export const itemCommands: Record<string, Command> = {
  excerpt: {
    usage: "<path>… [--near <line>]     opening words for up to eight sources (paths from ls); skips unavailable ones; --near: a line `search` gave for the source, for the paragraph it is from",
    options: { near: { type: "string" } },
    async run(files, f) {
      const lib = openLibrary();
      const data = files.slice(0, 8).flatMap((path) => sourceExcerpt(lib, path, str(f.near)) ?? []);
      return { data, text: data.map((e) => e.text).join("\n") };
    },
  },

  add: {
    usage: "<url|path> | --stdin [--html] | --tab [--skill s] [--type t] [--for <question>] [--course [--update]] [--no-enrich]   ingest → items/, status inbox (--stdin: pasted text as a Markdown source, --html: the paste is HTML, its headings, tables, math, code and images kept; --tab: the page open in the frontmost Safari or Chrome window, as signed in there, D96; --for: added for a question, D75; --update: only lessons a course has gained, leaving archived ones archived; --course: every lesson of a Claude Academy course or YouTube playlist as its own source, D79); enrich runs in background",
    options: { skill: { type: "string", multiple: true }, type: { type: "string" }, stdin: { type: "boolean" }, html: { type: "boolean" }, tab: { type: "boolean" }, for: { type: "string" }, course: { type: "boolean" }, update: { type: "boolean" }, "no-enrich": { type: "boolean" } },
    async run([input], f) {
      const lib = openLibrary();
      if (f.course) {
        const plan = await planCourse(need(input, "<url>"));
        const r = await addCourse(lib, plan, { skills: strs(f.skill), update: !!f.update, onLesson: (done, of, t) => progress(done, of, plan.title, `Adding lesson ${done + 1} of ${of}: ${t}`) });
        // One background run enriches the lessons in course order, so the AI isn't asked 14 things at once.
        const enrich = f["no-enrich"] ? "skipped" : startEnrich(lib, r.added.map((i) => i.meta.id));
        if (f["no-enrich"]) for (const i of r.added) markEnrichSkipped(lib, i.meta.id);
        const data = addedCourse(lib, r, enrich);
        const { lessons, filled } = data;
        const failed = r.failed.map((x) => `  lesson ${x.part} (${x.title}): ${x.error}`);
        return {
          data,
          text: [`Added ${lessons.length} lesson${lessons.length === 1 ? "" : "s"} of ${r.course.title} (${r.course.id})${r.kept ? `; ${r.kept} already here` : ""}${filled.length ? `; added the page text to ${filled.length}` : ""}`, ...(failed.length ? ["Failed (run the same command again to retry just these):", ...failed] : [])].join("\n"),
          // The app reads the answer only from a run that ends well: the reasons are in it.
          exitCode: !f.json && r.failed.length && !lessons.length && !filled.length && !r.restored.length && !r.filings.length ? 1 : 0,
        };
      }
      // Transcribing audio takes minutes: it reports how far it has got (the app shows it on the add bar).
      const onProgress = (done: number, label?: string) => progress(Math.round(done * 100), 100, label ?? "Transcribing the audio", label ?? `Transcribing… ${Math.round(done * 100)}%`);
      if (f.html && !f.stdin) throw new Error("--html reads a paste on stdin: give --stdin too");
      // Checked before anything is added, so a typo leaves no source behind.
      checkSkills(lib, strs(f.skill));
      if (f.for) questionFor(lib, str(f.for)!);
      const item: Awaited<ReturnType<typeof addSource>> = f.stdin
        ? await addText(lib, await readStdin(), { skills: strs(f.skill), html: !!f.html })
        : f.tab
          ? await addTab(lib, { skills: strs(f.skill), onProgress })
          : await addSource(lib, need(input, "<url|path>"), { type: oneOf(f.type, ItemType.options, "type"), skills: strs(f.skill), onProgress });
      if (f.for) await matchQuestion(lib, item.meta.id, str(f.for)!);
      const enrich = afterAdd(lib, item, !!f["no-enrich"]);
      const path = relative(lib.root, item.docPath);
      const data = addedSource(item, path, enrich);
      return {
        data,
        text: data.kept ? `Already here: ${item.meta.title} (${item.meta.id})\n  skills ${item.meta.skills.join(", ") || "none"}` : `Added: ${item.meta.title} (${item.meta.id})\n  ${item.meta.type} → ${path}\n  enrichment ${enrich}`,
      };
    },
  },

  inbox: {
    usage: "[--add <url> | --add-file <path> [--name n]] [--skill s] [--remove <id> [--keep] | --restore <id>] [--capture <key>] [--import [--owe]]   links and files saved on a device, waiting to be imported (D223, D227): --add saves a link, --add-file a copy of a file (under the name it should be titled by), --import adds each that is this device's to import (its own; another device's after five minutes, or at once when that one couldn't) with the whole import, --remove drops one (--keep retains it for Undo), --restore brings a kept entry back, --capture guards a playlist retry against replacement; with none, lists them",
    options: { add: { type: "string" }, "add-file": { type: "string" }, name: { type: "string" }, skill: { type: "string", multiple: true }, remove: { type: "string" }, keep: { type: "boolean" }, restore: { type: "string" }, capture: { type: "string" }, import: { type: "boolean" }, owe: { type: "boolean" } },
    async run(_, f) {
      const lib = openLibrary();
      if (f["add-file"] !== undefined) {
        checkSkills(lib, strs(f.skill));
        const l = queueFile(lib, need(str(f["add-file"]), "<path>"), strs(f.skill), str(f.name));
        return { data: l, text: `Coming in: ${l.url}` };
      }
      if (f.add !== undefined) {
        checkSkills(lib, strs(f.skill));
        const l = queueLink(lib, str(f.add) ?? "", strs(f.skill));
        return { data: l, text: `Coming in: ${l.url}` };
      }
      if (f.capture !== undefined) {
        const id = need(str(f.restore ?? f.remove), "<id>");
        const moved = await withLock(paths.lock(lib), () => moveQueuedRetry(lib, id, need(str(f.capture), "<key>"), f.restore !== undefined));
        return { data: moved, text: moved ? "Updated" : "Unchanged" };
      }
      if (f.remove !== undefined) {
        removeQueuedLink(lib, need(str(f.remove), "<id>"), !!f.keep);
        return { data: queuedLinks(lib), text: "Removed" };
      }
      if (f.restore !== undefined) {
        restoreQueuedLink(lib, need(str(f.restore), "<id>"));
        return { data: queuedLinks(lib), text: "Restored" };
      }
      if (f.import) {
        const r = await importedInbox(lib, !!f.owe);
        startCatchUp(lib); // the app asks this as it opens, on whatever screen: one that opened on a skill all week drafted nothing
        const { filled } = r;
        // Every link failing for a new reason is a failure (the links stay for a retry); some failing is reported, not
        // fatal. A retry failing for the same reason exits 0, or the Mac, which imports each time it comes to the front,
        // would say the same failure again each time; `errors` lists every link that failed this time, for an agent.
        return { data: r, text: [`Added ${r.added.length} from the iPhone`, ...r.errors.map((l) => `  ${l.url}: ${l.error}`), ...filled.map((i) => `  filled in: ${i.title}`)].join("\n"), exitCode: r.failed.length && !r.added.length && !filled.length ? 1 : 0 };
      }
      const all = queuedLinks(lib);
      return { data: all, text: all.length ? table(all.map((l) => [l.id, l.url, l.error ?? "waiting"])) : "Nothing waiting" };
    },
  },

  peek: {
    usage: "<url>   what a link will come in as, without adding it (the Add box before ↵): its title, author and words, or why `ore add` would refuse it; null for a link read by its file (a PDF), a course or a README",
    async run([url]) {
      const p = await peekLink(need(url, "<url>"));
      return { data: p, text: !p ? "Nothing to show before adding" : "refused" in p ? p.refused : [p.title, p.author, p.words && `${p.words} words`].filter(Boolean).join(" · ") };
    },
  },

  course: {
    usage: "preview <url> | set <course> [--title t] [--skills a,b] | archive <course> [--undo] [--lessons a,b] | lessons <course>   a course (D79): read a course link's lessons without adding them, rename it or file every lesson under these skills, archive every lesson, or bring them back with --undo (--lessons: only those, the ones a step changed), or list its lessons in order",
    options: { title: { type: "string" }, skills: { type: "string" }, undo: { type: "boolean" }, lessons: { type: "string" } },
    async run([sub, ref], f) {
      if (!["preview", "set", "archive", "lessons"].includes(sub ?? "")) throw new Error("give preview, set, archive or lessons");
      const lib = openLibrary();
      if (sub === "preview") {
        const url = need(ref, "<url>");
        if (!isCourseUrl(url)) throw new Error("That link isn’t a course Ore can read (a Claude Academy course, or a YouTube or TED playlist).");
        const plan = await planCourse(url);
        return { data: plan, text: [`${plan.title} · ${plan.lessons.length} lessons`, ...plan.lessons.map((l, i) => `  ${i + 1}. ${l.title}${l.video ? " (video)" : ""}`)].join("\n") };
      }
      const id = need(ref, "<course>");
      const out = (lessons: Item[]) => lessons.map((l) => ({ id: l.meta.id, title: l.meta.title, part: l.meta.course!.part, status: l.meta.status, archived: !!l.meta.archived_at }));
      if (sub === "lessons") {
        const lessons = courseLessons(lib, id, { archived: true });
        return { data: out(lessons), text: table(lessons.map((l) => [String(l.meta.course!.part), l.meta.status, l.meta.title])) };
      }
      if (sub === "set") {
        if (f.title === undefined && f.skills === undefined) throw new Error("nothing to change (--title or --skills)");
        const lessons = f.skills !== undefined
          ? await setCourseSkills(lib, id, strs(f.skills), str(f.title))
          : await renameCourse(lib, id, str(f.title) ?? "");
        return { data: out(lessons), text: `${lessons[0]!.meta.course!.title}: ${lessons.length} lessons under ${lessons[0]!.meta.skills.join(", ") || "no skill"}` };
      }
      const changed = await setCourseArchived(lib, id, !f.undo, f.lessons === undefined ? undefined : strs(f.lessons));
      return { data: { course: id, changed: changed.length, lessons: changed }, text: `${f.undo ? "Restored" : "Archived"} ${changed.length} lessons` };
    },
  },

  snippet: {
    usage: "--text <t> | --stdin [--url] [--app] [--intent] [--note] [--skill s] [--no-enrich]   capture a selection as a snippet item + annotation; enrich runs in background",
    options: {
      text: { type: "string" }, stdin: { type: "boolean" }, url: { type: "string" }, app: { type: "string" },
      intent: { type: "string" }, note: { type: "string" }, skill: { type: "string", multiple: true }, "no-enrich": { type: "boolean" },
    },
    async run(_, f) {
      const lib = openLibrary();
      const text = f.stdin ? await readStdin() : need(str(f.text), "--text or --stdin");
      const { item, annotation } = await addSnippet(lib, {
        text, url: str(f.url), app: str(f.app), intent: oneOf(f.intent, INTENTS, "intent"), note: str(f.note), skills: strs(f.skill),
      });
      const enrich = f["no-enrich"] ? "skipped" : startEnrich(lib, [item.meta.id]);
      if (f["no-enrich"]) markEnrichSkipped(lib, item.meta.id);
      return {
        data: { id: item.meta.id, title: item.meta.title, path: relative(lib.root, item.docPath), annotation, enrich },
        text: `Snippet ${item.meta.id} (${annotation.intent}) — annotation ${annotation.id}; enrichment ${enrich}`,
      };
    },
  },

  ls: {
    usage: "[--status s] [--skill s] [--topic t] [--archived | --all [--cached] | --ids id,id]   --archived lists only archived sources; --all includes both lists; --cached reads the last list or null; --ids reads named sources, including archived ones",
    options: { status: { type: "string" }, skill: { type: "string" }, topic: { type: "string" }, archived: { type: "boolean" }, all: { type: "boolean" }, cached: { type: "boolean" }, ids: { type: "string" } },
    async run(_, f) {
      // The saved list is read-only and may be available before skills.yaml arrives.
      const lib = f.cached ? { root: libraryRoot() } : openLibrary();
      const status = oneOf(f.status, ItemStatus.options, "status");
      if (f.all && (f.archived || f.ids !== undefined)) throw new Error("use --all on its own");
      if (f.cached && !f.all) throw new Error("use --cached with --all");
      const unavailable: string[] = [];
      const selected = f.cached ? cachedCatalog(lib) : f.ids === undefined ? sourceCatalog(lib, unavailable) : listedSourceRows(lib, strs(f.ids));
      if (!selected) return { data: null, text: "No saved list yet." };
      const listed = selected.filter((i) => !i.meta.preview && !i.hidden && (f.all || !i.unavailable));
      const logs = f.cached ? () => ({}) : enrichLogs(lib);
      const items = listed.filter((i) =>
        (f.all || f.ids !== undefined || !!i.meta.archived_at === !!f.archived) && (!status || i.meta.status === status) &&
        (!f.skill || i.meta.skills.includes(f.skill as string)) && (!f.topic || i.meta.topics.includes(f.topic as string)),
      ).map((i) => listedJson(lib, logs, i));
      const text = items.length
        ? table(items.map((i) => [i.id, i.status, i.type, i.enriched_at ? "enriched" : "-", i.title]))
        : f.archived ? "No archived sources." : f.ids !== undefined || status || f.skill || f.topic ? "No sources match."
          : listed.length ? "No sources outside the archive. `ore ls --archived` lists them."
          : "No sources yet. Add one with `ore add <url|path>`.";
      return { data: f.all ? sourceList(items, unavailable, f.cached ? [] : readPlaces(lib)) : items, text: f.all && unavailable.length ? [text, ...unavailable].join("\n") : text };
    },
  },

  backfill: {
    usage: "[item]                 fill in sources' missing thumbnails (and PDF authors), and courses' covers; all sources without an item",
    async run([ref]) {
      const lib = openLibrary();
      const items = ref ? [findItem(lib, ref)] : listItems(lib).filter((i) => !thumbnailFile(i) || (!i.meta.author && i.meta.type === "pdf"));
      const data = [];
      for (const item of items) data.push({ id: item.meta.id, title: item.meta.title, ...(await backfillSource(lib, item)) });
      const made = data.filter((d) => d.thumbnail).length;
      // A course's cover (its page's picture), once per course that has none.
      const courses = new Map<string, Item[]>();
      if (!ref) for (const i of listItems(lib)) if (i.meta.course?.url) courses.set(i.meta.course.id, [...(courses.get(i.meta.course.id) ?? []), i]);
      let covers = 0;
      for (const lessons of courses.values()) {
        if (lessons.some(courseCoverFile)) continue;
        const first = lessons.sort((a, b) => a.meta.course!.part - b.meta.course!.part)[0]!;
        covers += Number(!!(await makeCourseCover(first, first.meta.course!.url!)));
      }
      return { data, text: `${made} of ${data.length} sources have a thumbnail now${covers ? `; ${covers} course cover${covers > 1 ? "s" : ""} added` : ""}` };
    },
  },

  show: {
    usage: "<item> [--annotations]       frontmatter + body, or annotations with anchor status",
    options: { annotations: { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      const item = listedItem(lib, need(ref, "<item>"));
      const annotations = anchorAnnotations(item);
      const data = await shownJson(lib, item, annotations);
      const text = f.annotations
        ? annotations.map(annotationLine).join("\n") || "No annotations."
        : stringifyFrontmatter(item.meta, item.body);
      return { data, text };
    },
  },

  highlight: {
    usage: '<item> --exact "<text>" --intent keep|card|question|apply [--note n] [--start N] [--looked-up] [--heard] | <item> --at N --note "<line>" [--intent card|question]   --at: a card (or question) from a line he typed with nothing selected, anchored at the sentence around offset N; --heard: marked by ear, so `full-point` may widen it',
    options: { exact: { type: "string" }, intent: { type: "string" }, note: { type: "string" }, start: { type: "string" }, at: { type: "string" }, "looked-up": { type: "boolean" }, heard: { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      const { item, a, had } = await withLock(paths.lock(lib), () => {
        const item = findItem(lib, need(ref, "<item>"));
        const at = int(f.at, "at");
        const before = readAnnotations(item);
        const a = at !== undefined
          ? addPoint(item, { at, note: need(str(f.note), "--note"), intent: oneOf(f.intent ?? "card", ["card", "question"] as const, "intent")! })
          : addHighlight(item, {
            exact: need(str(f.exact), "--exact"),
            intent: need(oneOf(f.intent, INTENTS, "intent"), "--intent"),
            note: str(f.note),
            start: int(f.start, "start"),
            looked_up: f["looked-up"] === true,
            heard: f.heard === true,
          }, lib);
        return { item, a, had: before.find((x) => x.id === a.id) };
      });
      const kept = await keptFromFeed(lib, item);
      return { data: { ...a, ...(had && { had }), ...(kept ? { kept_from_feed: true } : {}) }, text: `Highlight ${a.id} (${marksOf(a).join(", ") || "keep"}) at ${a.start}-${a.end}${kept ? "\nKept from the Feed as a source" : ""}` };
    },
  },

  annotate: {
    usage: '<annotation> [--mark card|question|apply --enabled true|false | --marks=card,question,apply | --intent i] [--field keep|question|apply] [--note n [--note-was w | --if-note w]] [--status open|done|deleted] [--exact "<text>" [--start N]] [--looked-up]   toggle one mark or set all (--marks= clears); --field selects the note, question or plan for text and completion; deleted removes that question or plan, or the whole highlight without --field; --note-was keeps a concurrent edit above the new words, --if-note writes nothing when those words are not the ones there, and gives back the highlight as it is, `stands` on it',
    options: {
      mark: { type: "string" }, enabled: { type: "string" }, marks: { type: "string" }, field: { type: "string" },
      note: { type: "string" }, "note-was": { type: "string" }, "if-note": { type: "string" }, intent: { type: "string" }, status: { type: "string" },
      exact: { type: "string" }, start: { type: "string" }, "looked-up": { type: "boolean" },
    },
    async run([ref], f) {
      const lib = openLibrary();
      const mark = oneOf(f.mark, MARKS, "mark");
      const enabled = oneOf(f.enabled, ["true", "false"] as const, "enabled");
      const field = oneOf(f.field, ["keep", "question", "apply"] as const, "field");
      if (!!mark !== !!enabled) throw new Error("give --mark and --enabled together");
      if ([mark, f.marks, f.intent].filter((v) => v !== undefined).length > 1) throw new Error("choose one of --mark, --marks or --intent");
      return withLock(paths.lock(lib), () => {
        const { item, annotation } = findAnnotation(lib, need(ref, "<annotation>"));
        const patch: AnnotationPatch = {};
        if (mark) {
          const selected = marksOf(annotation);
          patch.marks = enabled === "true" ? [...selected, mark] : selected.filter((m) => m !== mark);
        }
        if (f.marks !== undefined) patch.marks = strs(f.marks).map((m) => oneOf(m, MARKS, "marks")!);
        if (f.intent !== undefined) patch.intent = oneOf(f.intent, INTENTS, "intent");
        if (f.status !== undefined) patch.status = oneOf(f.status, AnnotationStatus.options, "status");
        // Two windows on one field: keep a concurrent edit above the new words.
        let merged = false;
        if (f.note !== undefined) {
          const target = field ?? patch.intent ?? (annotation.marks || patch.marks ? "keep" : annotation.intent);
          const note = (str(f.note) ?? "").trim(), stored = markText(annotation, target === "card" ? "keep" : target).trim();
          if (f["if-note"] !== undefined && stored !== (str(f["if-note"]) ?? "").trim()) return { data: { ...annotation, stands: true }, text: `Annotation ${annotation.id} rev ${annotation.rev}\nIts words were changed since, so nothing was written` };
          merged = f["note-was"] !== undefined && !!stored && stored !== (str(f["note-was"]) ?? "").trim() && stored !== note;
          patch.note = (merged ? (note ? `${stored}\n\n${note}` : stored) : note) || undefined;
        }
        // A shortcut can resize and toggle a mark together. Validate both before appending one revision.
        if (f.exact !== undefined) Object.assign(patch, highlightMove(item, annotation, need(str(f.exact), "--exact"), int(f.start, "start")));
        if (f["looked-up"] && !annotation.looked_up) patch.looked_up = true;
        if (!Object.keys(patch).length) {
          if (f.exact !== undefined || f["looked-up"]) return { data: annotation, text: `Annotation ${annotation.id} rev ${annotation.rev}` };
          throw new Error("nothing to change (--note, --mark, --marks, --intent, --status, --exact or --looked-up)");
        }
        const next = reviseAnnotation(item, annotation, patch, field);
        return { data: { ...next, had: annotation, ...(merged && { merged }) }, text: `Annotation ${next.id} rev ${next.rev}${merged ? "\nThe note had changed since: both are kept" : ""}` };
      });
    },
  },

  questions: {
    usage: "[--skill s | --item <source>] [--with-status]   his questions (D47, D75), open first, with his answer so far and the sources that may answer them. --item shows the ones that source is read for. --with-status includes a warning for unavailable sources.",
    options: { skill: { type: "string" }, item: { type: "string" }, "with-status": { type: "boolean" } },
    async run(_, f) {
      const lib = openLibrary();
      if (f.skill && !loadSkills(lib).skills.some((s) => s.id === f.skill)) throw new Error(`unknown skill "${f.skill}"`);
      const skill = str(f.skill);
      const { rows, missing } = markedSources(lib, skill ? [skill] : undefined);
      const data = listQuestions(lib, { skill, item: str(f.item) }, rows);
      const warning = missing ? `Couldn’t load all questions. ${missing}` : null;
      if (warning && !data.length && !f["with-status"]) throw new Error(warning);
      const text = data.length
        ? data
            .map((q) =>
              [
                `${q.id}  ${q.status === "done" ? "answered" : "open    "}  ${q.item_title}${q.here ? `  (${q.here})` : ""}`,
                `    "${q.exact.replace(/\s+/g, " ")}"`,
                ...(q.note ? [`    note: ${q.note}`] : []),
                ...q.answers.map((c) => `    answer: ${c.text}${c.item_title ? ` (from ${c.item_title})` : ""}`),
                ...q.matches.map((m) => `    may answer: ${m.title}${m.quote ? ` "${m.quote}"` : ""}`),
              ].join("\n"),
            )
            .join("\n")
        : warning ?? "No questions.";
      return { data: f["with-status"] ? questionList(data, warning) : data, text: data.length && warning ? `${text}\n${warning}` : text };
    },
  },

  answer: {
    usage: '<question> [--text "<his words>" [--item <source>] [--quote "<passage>"]] [--done | --card] [--at <ts>] [--remove <ts> | --edit <ts> --text "<new words>"] [--if-text "<the words it had>"]   add to his answer (D75), or rewrite or remove one piece of it (--if-text: refused when that piece has other words now; --at: when a piece put back was first written); --done closes it, --card closes it and drafts a card from his answer in the background',
    options: { text: { type: "string" }, item: { type: "string" }, quote: { type: "string" }, done: { type: "boolean" }, card: { type: "boolean" }, remove: { type: "string" }, edit: { type: "string" }, "if-text": { type: "string" }, at: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const { question, item } = await answerQuestion(lib, need(ref, "<question>"), { text: str(f.text), item: str(f.item), quote: str(f.quote), done: !!f.done, card: !!f.card, remove: str(f.remove), edit: str(f.edit), ifText: str(f["if-text"]), at: str(f.at) });
      const enrich = f.card ? startEnrich(lib, [item.meta.id]) : "skipped";
      const view = markView(question, "question");
      return { data: { ...view, enrich }, text: `Question ${question.id}: ${view.status === "done" ? "answered" : "open"}, ${question.answers?.length ?? 0} contribution(s)${f.card ? `; card draft ${enrich}` : ""}` };
    },
  },

  tries: {
    usage: "[--now] [--skill s] [--with-status]   techniques he plans to try on his own work (Apply highlights, D127), to try first, with his plan and, once tried, how it went; --now: only the one he is trying now per skill (repeat --skill to select several); --with-status: include a warning for unavailable sources",
    options: { skill: { type: "string", multiple: true }, now: { type: "boolean" }, "with-status": { type: "boolean" } },
    async run(_, f) {
      const lib = openLibrary();
      const skills = strs(f.skill);
      if (f.skill !== undefined && !skills.length) throw new Error("give a skill");
      if (!f.now && skills.length > 1) throw new Error("use --now to select several skills");
      // No skill has exercises but no plan of its own. It can be checked
      // alongside real skills without hiding their plans (D204).
      const pick = skills.length ? skills.filter(s => !f.now || s !== NO_SKILL) : undefined;
      if (pick) checkSkills(lib, pick);
      const { rows, missing } = markedSources(lib, pick);
      const live = rows.filter(row => !row.meta.archived_at);
      const data = f.now ? tryingNow(lib, live, pick) : listTries(lib, { skill: pick?.[0] }, live);
      const warning = missing ? `Couldn’t load all techniques. ${missing}` : null;
      // Preserve the array for existing callers. With no rows, only the
      // status response can tell an incomplete list from a confirmed empty one.
      if (warning && !data.length && !f.now && !f["with-status"]) throw new Error(warning);
      const text = data.length
        ? data
            .map((t) =>
              [
                `${t.id}  ${t.status === "done" ? "yours " : t.active ? "now   " : "to try"}  ${t.item_title}`,
                ...(t.point ? [] : [`    "${t.exact.replace(/\s+/g, " ")}"`]),
                ...(t.when ? [`    when: ${t.when}`] : []),
                ...(t.note ? [`    plan: ${t.note}`] : []),
                ...(t.obstacle ? [`    if: ${t.obstacle}`] : []),
                ...(t.uses ?? []).flatMap((u) => [`    used: ${u.plan ?? "(no plan)"}${u.when ? ` (when ${u.when})` : ""}${u.reflection ? ` → ${u.reflection}` : ""}`, ...(u.line ? [`      mole: ${u.line.text}`] : [])]),
                ...(t.reflection ? [`    how it went: ${t.reflection}`] : []),
                ...(t.line ? [`      mole: ${t.line.text}`] : []),
              ].join("\n"),
            )
            .join("\n")
        : warning ?? "Nothing to try.";
      return { data: f["with-status"] ? tryList(data, warning) : data, text: data.length && warning ? `${text}\n${warning}` : text };
    },
  },

  try: {
    usage: '<try> [--plan "<I\'ll…>"] [--when "<When…>"] [--if "<what might get in the way, and then>"] [--if-fields <json>] [--pick | --undo-pick <undoPick>] | --skill s --plan "<I\'ll…>" [--when "<When…>"]   write a try\'s plan, or --pick it as the one he is trying now in its skill; with --skill, a new try with no passage behind it (D322)',
    options: { "if-fields": { type: "string" }, "undo-pick": { type: "string" }, plan: { type: "string" }, when: { type: "string" }, if: { type: "string" }, pick: { type: "boolean" }, skill: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      if (f.skill !== undefined) {
        if (f["undo-pick"] !== undefined) throw new Error("--undo-pick goes alone");
        if (f["if-fields"] !== undefined) throw new Error("--if-fields only applies to an existing plan.");
        if (ref) throw new Error("--skill adds a new try; leave out the try's id");
        if (!loadSkills(lib).skills.some((s) => s.id === f.skill)) throw new Error(`unknown skill "${f.skill}"`);
        const { tried, item } = await addTry(lib, { skill: f.skill as string, plan: need(str(f.plan), "--plan"), when: str(f.when) });
        return { data: tryView(item, tried), text: `Try ${tried.id}: to try` };
      }
      let ifFields: PlanInput["ifFields"];
      if (f["if-fields"] !== undefined) {
        try { ifFields = JSON.parse(str(f["if-fields"]) ?? ""); }
        catch { throw new Error("--if-fields needs the previous plan lines as JSON."); }
      }
      const saved = await planTry(lib, need(ref, "<try>"), { ifFields, plan: str(f.plan), when: str(f.when), obstacle: str(f.if), pick: !!f.pick, undoPick: str(f["undo-pick"]) });
      const { tried } = saved;
      return { data: savedTry(saved), text: `Try ${tried.id}: ${f.pick ? "trying now" : f["undo-pick"] ? "choice undone" : "plan saved"} · used ${useCount(tried)}×` };
    },
  },

  tried: {
    usage: '<try> [--text "<how it went>"] [--next "<plan>" [--if-plan "<the plan it replaces>"] | --again] [--at <ts>] [--undo [--last <its ts>]] | <try> --last <its ts> [--text "<its words>"] [--next "<plan>"] [--mine] | <try> --line   check off a try: it is his (D127); with --text, a card is drafted from how it went in the background; --next "Next time I\'ll…" (D148) keeps the round and opens the try again with that plan, --again with the same plan; --undo steps back (with --last and the use as it was saved, that use alone comes off, or it is refused when changed since); --at: when a use saved again was first saved; --last changes the use saved last instead of adding one (--mine: that use makes the try his); --line: the mole\'s one line on the last use he wrote up (AI, never a grade)',
    options: { text: { type: "string" }, next: { type: "string" }, "if-plan": { type: "string" }, again: { type: "boolean" }, undo: { type: "boolean" }, at: { type: "string" }, last: { type: "string" }, mine: { type: "boolean" }, line: { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      if (f.line) {
        if (f.text !== undefined || f.next !== undefined || f.again || f.undo || f.last !== undefined) throw new Error("--line goes alone");
        const r = await tryLine(lib, need(ref, "<try>"));
        return { data: r, text: `${r.line.text}\n(${r.line.ai.vendor} ${r.line.ai.model} ${r.line.ai.prompt_version})` };
      }
      const { tried, item, card } = await markTried(lib, need(ref, "<try>"), { reflection: str(f.text), next: str(f.next), ifPlan: str(f["if-plan"]), again: !!f.again, undo: !!f.undo, last: str(f.last), at: str(f.at), mine: !!f.mine });
      const enrich = card ? startEnrich(lib, [item.meta.id]) : "skipped";
      const view = tryView(item, tried);
      return { data: { ...view, enrich }, text: `Try ${tried.id}: ${view.status === "done" ? "tried" : "to try"}${card ? `; card draft ${enrich}` : ""}` };
    },
  },

  dig: {
    usage: '<skill> [--text "<the skill from memory>" | --ask | --answer "<a>"... | --done | --drop <dig>] | --ready [--skill s]...   the Dig: the whole skill explained from memory against its goal, checked against its key points, outside review\'s schedule. Alone: where the skill stands (its ideas, whether the gap since the last dig has passed, the last dig). --text keeps a dig with the ideas as they stand; it does not append to the skill note: first save his words with ore notes --skill <skill> --append <text> --heading "Dig, <date>"; --ask (AI) marks the ideas that came and asks one or two questions at ideas left out; --answer (AI, one per question in order, "" skips one) marks which came with that nudge; --done ends it with nothing more answered; --drop takes a dig back. --ready: the one skill a session may offer (of --skill, when given), or null. Never a grade, never due',
    options: { text: { type: "string" }, ask: { type: "boolean" }, answer: { type: "string", multiple: true }, done: { type: "boolean" }, drop: { type: "string" }, ready: { type: "boolean" }, skill: { type: "string", multiple: true } },
    async run([skill], f) {
      const lib = openLibrary();
      const line = (d: Dig) => `${d.ideas.filter((i) => i.state === "own").length} came on their own, ${d.ideas.filter((i) => i.state === "nudge").length} with a nudge, ${d.ideas.filter((i) => i.state === "missed").length} didn't come`;
      if (f.ready) {
        const r = digReady(lib, strs(f.skill));
        return { data: r, text: r ? `${r.skill}: ${r.goal}` : "Nothing to dig now." };
      }
      const id = need(skill, "<skill>");
      if (f.text !== undefined) {
        const d = await startDig(lib, id, f.text as string);
        return { data: d, text: `Dig ${d.id} kept, against ${d.ideas.length} ideas` };
      }
      if (f.ask) {
        const d = await digAsk(lib, id);
        return { data: d, text: d.asks?.length ? d.asks.map((a) => a.q).join("\n") : line(d) };
      }
      if (f.answer !== undefined) {
        const d = await digAnswer(lib, id, (Array.isArray(f.answer) ? f.answer : [f.answer]) as string[]);
        return { data: d, text: line(d) };
      }
      const st = digState(lib, id);
      if (f.done || f.drop) {
        if (f.drop) {
          await dropDig(lib, id, f.drop as string);
          return { data: digState(lib, id), text: "Dropped." };
        }
        if (!st.last) throw new Error(`no dig for ${id} yet`);
        const d = await endDig(lib, id, st.last.id);
        return { data: d, text: line(d) };
      }
      return { data: st, text: [st.goal ?? "(no goal)", `${st.ideas} ideas · ${st.ready ? "ready to dig" : "resting"}`, ...(st.last ? [`last dig ${st.last.at.slice(0, 10)}: ${line(st.last)}`] : [])].join("\n") };
    },
  },

  "recall-part": {
    usage: '<skill> --part "<heading>" [--at <n>] --text "<the part from memory>" | <skill> --list   one part of the skill note written from memory (D440): the AI (job grade) marks which of the part\'s lines came and at most two central ones left out; kept in the skill\'s part-recalls.json with the lines as they stood. --at: the part\'s place among the note\'s headings (levels 1 to 3, from 1), for two parts of one name. --list: the part recalls kept. --missed "<line>": where the skill\'s own sources say a line he left out (its best passage, or none; a search, no AI). --left-out \'<JSON list of lines>\': the lines he marked left out himself, in the part\'s words ([] for none, or {"lines":["A","A"],"left_out":[2]} for the second of two equal lines in the part as shown), kept as marked with no AI (the iPhone). Never a grade, never due',
    options: { part: { type: "string" }, at: { type: "string" }, text: { type: "string" }, list: { type: "boolean" }, missed: { type: "string" }, "left-out": { type: "string" } },
    async run([skill], f) {
      const lib = openLibrary();
      const id = need(skill, "<skill>");
      if (f.missed !== undefined) {
        const ps = missedPassages(lib, id, need(str(f.missed), "--missed"));
        return { data: ps, text: ps.map((p) => `${p.title}: ${p.text}`).join("\n\n") || "None of its sources says this." };
      }
      if (f.list) {
        const all = readPartRecalls(lib, id);
        return { data: all, text: all.map((r) => `${r.at.slice(0, 10)} ${r.part}: ${r.came.length} of ${r.lines.length} came`).join("\n") || "No part recalled yet." };
      }
      const marked = str(f["left-out"]);
      const mine = marked === undefined ? undefined : PartMarks.safeParse(JSON.parse(marked));
      if (mine && !mine.success) throw new Error("--left-out takes a JSON list of the part's lines");
      const r = await recallPart(lib, id, need(f.part as string | undefined, "--part"), need(f.text as string | undefined, "--text"), place(f.at), mine?.data);
      return { data: r, text: [`${r.came.length} of ${r.lines.length} lines came`, ...r.left_out.map((n) => `Left out: ${r.lines[n - 1]}`)].join("\n") };
    },
  },

  match: {
    usage: "<source> <question> [--drop]   mark a source as one that may answer a question (D75); --drop: not answered here",
    options: { drop: { type: "boolean" } },
    async run([source, question], f) {
      const lib = openLibrary();
      const meta = await matchQuestion(lib, need(source, "<source>"), need(question, "<question>"), { drop: !!f.drop });
      return { data: meta.question_matches ?? [], text: f.drop ? "Dropped." : "Matched." };
    },
  },

  notes: {
    usage: '<item> | --skill <s>  [--set "<text>" [--base "<text it was edited from>"] | --stdin | --append "<text>" [--heading "<h>" [--at <n>]] [--with-before] | --attach <image> | --attach - --ext <png|jpg|…>]   Source note (notes.md) or a skill note: print, replace (with --base, merges changes made to the file since), append under a heading (skipped if already present; --at: at the end of the note\'s n-th heading of levels 1 to 3, which must have that name. Use --with-before to return the previous text for Undo), or copy an image into images/ beside it (--attach -: the image bytes in base64 on stdin, as pasted); --stdin: --set and --base as JSON on stdin ({"set":…,"base":…}), for a note too long for the command line (the app saves this way)',
    options: { stdin: { type: "boolean" }, skill: { type: "string" }, set: { type: "string" }, append: { type: "string" }, "with-before": { type: "boolean" }, heading: { type: "string" }, at: { type: "string" }, attach: { type: "string" }, ext: { type: "string" }, base: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const skill = str(f.skill);
      if (skill && ref) throw new Error("give an <item> or --skill, not both");
      const note = skill ? { skill } : need(ref, "<item> or --skill");
      if (f.stdin) {
        if (f.set !== undefined || f.base !== undefined) throw new Error("--stdin carries --set and --base: give neither beside it");
        const want = '--stdin wants {"set":"<text>","base":"<text>"} on stdin';
        let sent: { set?: unknown; base?: unknown };
        try {
          sent = JSON.parse(await readStdin());
        } catch {
          throw new Error(want);
        }
        if (typeof sent?.set !== "string" || (sent.base !== undefined && typeof sent.base !== "string")) throw new Error(want);
        [f.set, f.base] = [sent.set, sent.base];
      }
      if ([f.set, f.append, f.attach].filter((v) => v !== undefined).length > 1) throw new Error("give at most one of --set, --append or --attach");
      if (f["with-before"] && f.append === undefined) throw new Error("--with-before goes with --append");
      if (f.heading !== undefined && f.append === undefined) throw new Error("--heading goes with --append");
      if (f.at !== undefined && f.heading === undefined) throw new Error("--at goes with --heading");
      if (f.base !== undefined && f.set === undefined) throw new Error("--base goes with --set");
      if (f.attach !== undefined) {
        const path = need(str(f.attach), "--attach");
        const r = await attachToNote(lib, note, path === "-" ? { ext: need(str(f.ext), "--ext"), data: fromBase64(await readStdin()) } : path);
        return { data: r, text: `Copied to ${r.attached} (beside ${r.path})` };
      }
      const r0 =
        f.set !== undefined ? await setNotes(lib, note, str(f.set) ?? "", f.base === undefined ? undefined : (str(f.base) ?? ""))
        : f.append !== undefined ? await appendNote(lib, note, str(f.append) ?? "", f.heading === undefined ? undefined : str(f.heading) ?? "", undefined, place(f.at))
        : getNotes(lib, note);
      // Only Tutor needs the text from inside the append lock. Keep other replies to one copy of the note.
      if (!f["with-before"] && "before" in r0) delete r0.before;
      // A line in a Feed post's note keeps the post (an emptied note doesn't).
      const kept = typeof note === "string" && (f.set !== undefined || f.append !== undefined) && r0.text.trim() !== "" && (await keptFromFeed(lib, findItem(lib, note)));
      const r = kept ? { ...r0, kept_from_feed: true } : r0;
      return { data: r, text: f.set !== undefined || f.append !== undefined ? `Saved ${r.path}` : r.text || "No notes yet." };
    },
  },

  backlinks: {
    usage: "<item> | --skill <s>   notes that link here (D39): the linking note, the heading above the link, and its line",
    options: { skill: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const skill = str(f.skill);
      const target = skill ? { kind: "skill" as const, id: skill } : { kind: "item" as const, id: findItem(lib, need(ref, "<item> or --skill")).meta.id };
      // A note still downloading keeps its last known links until it can be read again.
      const links = backlinks(lib, target, sourceCatalog(lib));
      const text = links.length ? links.map((l) => `${l.from.title}${l.heading ? ` › ${l.heading}` : ""}\n    ${l.line}`).join("\n") : "No links here yet.";
      return { data: links, text };
    },
  },

  diagram: {
    usage: "<item> <name> | --skill <s> <name>  [--set [--rev <mark>] | --rename <new> [--follow-link] | --link [--was <old>]] | <item> --new | <item> --moved <mark>   diagrams/<name>.excalidraw beside the source note or a skill note: print, or replace with an Excalidraw scene read from stdin (--rev <mark>: only if the file still has that `rev`, or `none` for no file yet; refused when it changed elsewhere); --new picks a free name (writes nothing); --moved <mark> prints the diagram whose file has that `rev` (where one went when renamed); --rename <new> renames the file (change the note's link yourself; --follow-link: the note already links <new>, as after an undo); --link adds a link to it at the end of the note unless it has one (--was <old>: the note's link to the name it had before a rename now names it)",
    options: { skill: { type: "string" }, set: { type: "boolean" }, new: { type: "boolean" }, rename: { type: "string" }, "follow-link": { type: "boolean" }, link: { type: "boolean" }, was: { type: "string" }, rev: { type: "string" }, moved: { type: "string" } },
    async run(args, f) {
      const lib = openLibrary();
      const skill = str(f.skill);
      const note = skill ? { skill } : need(args.shift(), "<item> or --skill");
      if (f.new) {
        const r = newDiagram(lib, note);
        return { data: r, text: r.name };
      }
      const moved = str(f.moved);
      if (moved !== undefined) {
        const r = movedDiagram(lib, note, moved);
        return { data: r, text: r ? r.name : "No diagram reads as that mark." };
      }
      const name = need(args[0], "<name>");
      const to = str(f.rename);
      if (to) {
        const r = await renameDiagram(lib, note, name, to, { followLink: !!f["follow-link"] });
        return { data: r, text: `Renamed to ${r.path}` };
      }
      if (f.link) {
        const r = await linkDiagram(lib, note, name, str(f.was));
        return { data: r, text: `Linked in ${r.path}` };
      }
      const rev = str(f.rev);
      const r = f.set ? await setDiagram(lib, note, name, await readStdin(), rev === undefined ? undefined : rev === "none" ? null : rev) : getDiagram(lib, note, name);
      return { data: r, text: f.set ? `Saved ${r.path}` : r.scene ? JSON.stringify(r.scene) : "No diagram yet." };
    },
  },

  prequestion: {
    usage: '<item> <n> --before "<text>" | --after "<text>" [--confidence 1-3]   record an attempt before reading / closed-book at finish ("no idea" is fine; confidence 1 guess, 2 think so, 3 sure)',
    options: { before: { type: "string" }, after: { type: "string" }, confidence: { type: "string" } },
    async run([ref, nArg], f) {
      const lib = openLibrary();
      const item = need(ref, "<item>");
      const n = Number(need(nArg, "<n>"));
      if (!Number.isInteger(n)) throw new Error("<n> must be an integer");
      const r = await setPrequestionAttempt(lib, item, n, { before: str(f.before), after: str(f.after), confidence: int(f.confidence, "confidence") });
      return { data: r, text: `${n}. ${r.q}${r.before !== undefined ? `\n  before: ${r.before}` : ""}${r.after !== undefined ? `\n  after: ${r.after}` : ""}` };
    },
  },

  status: {
    usage: "<item> inbox|reading|done [--at <iso>]   set reading status (done records finished_at; --at puts back an earlier one)",
    options: { at: { type: "string" } },
    async run([ref, status], f) {
      const lib = openLibrary();
      const id = findItem(lib, need(ref, "<item>")).meta.id;
      const s = need(oneOf(status, ItemStatus.options, "<status>"), "<status> (inbox|reading|done)");
      const meta = await setItemStatus(lib, id, s, str(f.at));
      return { data: meta, text: `${meta.title}: ${meta.status}` };
    },
  },

  opened: {
    usage: "<item>   he opened it: starts it (inbox → reading) and records when, for To read's order",
    async run([ref]) {
      const lib = openLibrary();
      const meta = await markOpened(lib, findItem(lib, need(ref, "<item>")).meta.id);
      return { data: meta, text: `${meta.title}: opened` };
    },
  },

  place: {
    usage: '<item id> --pos <0 to 1> --moved <time> [--at "<passage>"] [--talk "<passage>"] [--stopped <offset>] [--read <offset>]   where he stopped in it on this device, so his other one opens it there (the app\'s; `ore ls --all` gives the latest of each)',
    options: { pos: { type: "string" }, moved: { type: "string" }, at: { type: "string" }, talk: { type: "string" }, stopped: { type: "string" }, read: { type: "string" } },
    async run([ref], f) {
      const id = need(ref, "<item id>"), pos = Number(f.pos), moved = Date.parse(str(f.moved) ?? "");
      if (!(pos >= 0)) throw new Error("--pos takes a number from 0 to 1");
      if (Number.isNaN(moved)) throw new Error("--moved takes a time (ISO 8601)");
      const at = str(f.at), talk = str(f.talk), stopped = f.stopped === undefined ? 0 : int(f.stopped, "stopped"), read = f.read === undefined ? 0 : int(f.read, "read");
      const saved: Place = { id, at: new Date(moved).toISOString(), pos: Math.min(1, pos), ...(at && { place: at }), ...(talk && { talk }), ...(stopped && { stopped }), ...(read && { read }) };
      await savePlace(openLibrary(), saved);
      return { data: saved, text: `${id}: ${Math.round(saved.pos * 100)}%` };
    },
  },

  edit: {
    usage: '<item> [--title "<t>"] [--author "<a>"] [--priority P1|P2|P3|""] [--skills a,b [--cards <json>]] | <item> --filing <JSON from add> [--undo]   replay or undo an import filing, rename a source, set its author ("" clears it), set how much it matters over its skills\' importance (P1 Focus, P2 Normal, P3 Light; "" follows its skills again), or file it under exactly these skills ("" for none; its cards follow; the output\'s cards_before, passed back as --cards, puts each card\'s own skills back for Undo)',
    options: { title: { type: "string" }, author: { type: "string" }, priority: { type: "string" }, skills: { type: "string" }, cards: { type: "string" }, filing: { type: "string" }, undo: { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      const id = findItem(lib, need(ref, "<item>")).meta.id;
      if (f.filing !== undefined) {
        if ([f.title, f.author, f.priority, f.skills, f.cards].some((flag) => flag !== undefined)) throw new Error("--filing must be a separate edit");
        let filing;
        try { filing = ImportFilingSchema.parse(JSON.parse(str(f.filing)!)); }
        catch { throw new Error("--filing needs the filing from an import"); }
        const data = appliedFiling(await fileItemSkills(lib, id, { ...filing, undo: !!f.undo }));
        return { data, text: data.title };
      }
      if (f.undo) throw new Error("--undo needs --filing");
      if (f.title === undefined && f.author === undefined && f.priority === undefined && f.skills === undefined) throw new Error("nothing to change (--title, --author, --priority or --skills)");
      // Every field is checked before the first is written, so a refused edit changes nothing.
      let cards: Record<string, string[]> | undefined;
      if (f.cards !== undefined && f.skills === undefined) throw new Error("--cards goes with --skills: it puts each exercise's skills back as a filing changes them");
      if (f.cards !== undefined) {
        try { cards = JSON.parse(str(f.cards)!); }
        catch { throw new Error('--cards must be JSON mapping exercise IDs to arrays of skill IDs (for example, {"exercise-id":["learning"]})'); }
      }
      checkItemSkills(lib, f.skills !== undefined ? strs(f.skills) : [], cards);
      if (f.title !== undefined && !str(f.title)?.trim()) throw new Error("a source needs a title");
      if (f.priority !== undefined) checkPriority(str(f.priority) ?? "");
      // Filing reads the exercises and sometimes their history under the lock.
      // A refusal there must leave even the source's title unchanged.
      const filing = f.skills !== undefined ? await fileItemSkills(lib, id, strs(f.skills), cards) : undefined;
      let meta = f.title !== undefined ? await renameItem(lib, id, str(f.title) ?? "") : filing?.meta ?? findItem(lib, id).meta;
      if (f.author !== undefined) meta = await setItemAuthor(lib, id, str(f.author) ?? "");
      if (f.priority !== undefined) meta = await setItemPriority(lib, id, str(f.priority) ?? "");
      return { data: filing ? { ...meta, cards_before: filing.cards_before } : meta, text: `${meta.title}${meta.skills.length ? ` (${meta.skills.join(", ")})` : ""}` };
    },
  },

  pin: {
    usage: "<item> [--at <iso time>] [--undo]   list a source first, under Pinned; --at sets its place among the pinned (they list by that time); --undo unpins it",
    options: { undo: { type: "boolean" }, at: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const meta = await setItemPinned(lib, findItem(lib, need(ref, "<item>")).meta.id, !f.undo, str(f.at));
      return { data: meta, text: `${meta.pinned_at ? "Pinned" : "Unpinned"} ${meta.title}` };
    },
  },

  archive: {
    usage: "<item> [--undo]   hide a source from lists and search (files and cards kept); --undo brings it back",
    options: { undo: { type: "boolean" } },
    async run([ref], f) {
      const lib = openLibrary();
      const meta = await setItemArchived(lib, findItem(lib, need(ref, "<item>")).meta.id, !f.undo);
      return { data: meta, text: `${meta.archived_at ? "Archived" : "Restored"} ${meta.title}` };
    },
  },

  reimport: {
    usage: "<item> [--undo [--step <step>]]   fetch a source's original again and update it in place: highlights re-anchor, ones whose passage is gone are removed (questions and cards stay; questions whose passage is gone are listed as unplaced); --undo --step <step> (as the reimport printed it) puts back the version that reimport replaced, and again redoes it; --undo alone undoes the newest reimport not undone yet, each time one further back",
    options: { undo: { type: "boolean" }, step: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const id = findItem(lib, need(ref, "<item>")).meta.id;
      if (f.undo) {
        const item = await undoReimport(lib, id, str(f.step));
        return { data: { id, title: item.meta.title }, text: `Put back the previous version of ${item.meta.title}` };
      }
      const r = await reimportSource(lib, id);
      const data = { id, title: r.item.meta.title, changed: r.changed, moved: r.moved, removed: r.removed.map(brief), unplaced: r.unplaced.map(brief), step: r.step };
      const lost = [r.removed.length && `removed ${r.removed.length} highlight(s) no longer in it`, r.unplaced.length && `${r.unplaced.length} question(s) kept, their passage no longer in it`].filter(Boolean).join("; ");
      const text = !r.changed ? `${r.item.meta.title} is up to date` : `Reimported ${r.item.meta.title}${lost ? `; ${lost}` : ""}${r.step ? ` (undo: --undo --step ${r.step})` : ""}`;
      return { data, text };
    },
  },

  audiobook: {
    usage: "<item> <file or folder>... | <item> --remove | <item> --restore   attach a recording of a source read aloud (an audiobook of its EPUB: one m4b, m4a or mp3 file, or a book in parts as its folder or its files, played in the order of their names): the Mac hears it (macOS 26), checks that it reads this text, and keeps it beside the source, so the source plays with each word lit as it is spoken; a recording that reads another book or edition is refused. --remove takes the recording away (the text, highlights and exercises stay), and --restore puts back the one last taken away or replaced",
    options: { remove: { type: "boolean" }, restore: { type: "boolean" } },
    async run([ref, ...files], f) {
      const lib = openLibrary();
      const id = findItem(lib, need(ref, "<item>")).meta.id;
      if (f.remove) {
        const had = removeAudiobook(lib, id);
        return { data: { id, removed: had }, text: had ? "Removed the audiobook" : "This source has no audiobook" };
      }
      if (f.restore) {
        const back = restoreAudiobook(lib, id);
        return { data: { id, restored: back }, text: back ? "Put the audiobook back" : "There is no removed audiobook to put back" };
      }
      // Its own label on every step, so the app can tell this wait from an add's on the same channel.
      const onProgress = (done: number, label?: string) => progress(Math.round(done * 100), 100, "Listening to the audiobook", label ?? `Listening… ${Math.round(done * 100)}%`);
      need(files[0], "<file or folder>");
      const r = await attachAudiobook(lib, id, files.map((x) => resolve(x)), onProgress);
      return { data: r, text: `${r.title} plays with its audiobook${r.parts > 1 ? `, ${r.parts} parts` : ""} (${Math.round(r.matched * 100)}% of the text is read aloud)` };
    },
  },

  tables: {
    usage: "<item> [--status] | --install | --remove | --status   read a PDF's pages with PaddleOCR-VL and mark its headings and put its tables and display formulas in its text in place of their lines; the words and highlights stay (D125, D346). The reader is an optional download of about 4 GB: --install gets it, --remove deletes it, --status says whether it is here (and, for a PDF read, its step). Undo with `ore reimport <item> --undo --step <step>`",
    options: { install: { type: "boolean" }, remove: { type: "boolean" }, status: { type: "boolean" } },
    async run([ref], f) {
      if (f.status && ref) {
        // One PDF's tables: being read, read, or why the last reading failed (the reader waits on this).
        const lib = openLibrary();
        return { data: tablesState(lib, findItem(lib, ref)), text: "" };
      }
      if (f.status) {
        const installed = !!paddlePath();
        return { data: { installed, path: installed ? paddleHome() : undefined }, text: installed ? `The PDF page reader is installed (${paddleHome()})` : "The PDF page reader isn't installed. Get it with `ore tables --install`." };
      }
      if (f.remove) {
        await removePaddle();
        return { data: { installed: false }, text: "Removed the PDF page reader" };
      }
      if (f.install) {
        const home = await installPaddle((done, of, label) => progress(done - 1, of, label, `${label}… (${done} of ${of})`));
        return { data: { installed: true, path: home }, text: `Installed the PDF page reader (${home})` };
      }
      const lib = openLibrary();
      const r = await readTables(lib, findItem(lib, need(ref, "<item>")).meta.id);
      const data = { id: r.item.meta.id, title: r.item.meta.title, changed: r.changed, regions: r.regions, moved: r.moved, removed: r.removed.map(brief), unplaced: r.unplaced.map(brief), step: r.step };
      return { data, text: !r.changed ? `Found nothing to change in ${r.item.meta.title}` : `Read ${r.regions} heading(s), table(s) and formula(s) into ${r.item.meta.title}` };
    },
  },

  cut: {
    usage: "<item> --from N --to M [--section] | <item> --undo|--redo <cut-id>   remove junk from a source's text: every block the body offsets [N, M) touch, or with --section the heading at N and all under it; highlights after it shift, ones inside it go (cards and questions stay); --undo <cut-id> puts it back, --redo takes it out again",
    options: { from: { type: "string" }, to: { type: "string" }, section: { type: "boolean" }, undo: { type: "string" }, redo: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const id = findItem(lib, need(ref, "<item>")).meta.id;
      if (f.undo) {
        const item = await restoreCut(lib, id, str(f.undo)!);
        return { data: { id, title: item.meta.title }, text: `Put the removed text back in ${item.meta.title}` };
      }
      if (f.redo) {
        const c = await redoCut(lib, id, str(f.redo)!);
        return { data: { id: c.id, item: id, removed: c.removed.length }, text: `Removed the same text again` };
      }
      const from = int(need(str(f.from), "--from"), "from")!;
      const c = await cutText(lib, id, from, int(f.to, "to") ?? from, { section: !!f.section });
      const words = c.text.split(/\s+/).filter(Boolean).length;
      const data = { id: c.id, item: id, at: c.at, words, section: c.section, removed: c.removed.map((a) => ({ id: a.id, exact: a.exact, intent: a.intent })) };
      return { data, text: `Removed ${words} word(s)${c.removed.length ? ` and ${c.removed.length} highlight(s)` : ""}; undo with ore cut ${id} --undo ${c.id}` };
    },
  },

  "page-text": {
    usage: "<item> | <item> --undo|--redo <cut-id>   add an episode's own page text below its transcript (D215), from the page kept beside it (page.html): headings, links, images; highlights stay where they are; --undo <cut-id> takes it out again, --redo puts it back",
    options: { undo: { type: "string" }, redo: { type: "string" } },
    async run([ref], f) {
      const lib = openLibrary();
      const id = findItem(lib, need(ref, "<item>")).meta.id;
      if (f.undo) {
        const c = await undoPageText(lib, id, str(f.undo)!);
        return { data: { id: c.id, item: id, removed: c.removed.length }, text: "Took the page’s text out again" };
      }
      if (f.redo) {
        const item = await redoPageText(lib, id, str(f.redo)!);
        return { data: { id, title: item.meta.title }, text: `Put the page’s text back in ${item.meta.title}` };
      }
      const c = await addPageText(lib, id);
      const words = c.text.split(/\s+/).filter(Boolean).length;
      return { data: { id: c.id, item: id, words }, text: `Added the page’s text (${words} words); undo with ore page-text ${id} --undo ${c.id}` };
    },
  },

  skills: {
    usage: `[add <name> [--collection c] (--name=<n> for a name that starts with "-") | rm <skill> [--archive] | restore '<json from rm>' | set <skill> [--name n] [--priority P1|P2|P3] [--icon mc:name] [--color ${SkillColor.options.join("|")}] [--collection c] [--hook "why I'm learning this"] [--goal "what I could show I can do"] | archive <skill> [--undo] | arrange '[{"collection":"Work","skills":["ai"]},{"collection":"","skills":[...]}]']   list skills, add one (Light, P3), delete one (untags its sources and cards, which stay; --archive also archives sources filed only under it), undo a delete (restore takes the "removed" that rm printed with --json), rename one, set its importance (P1 Focus, P2 Normal, P3 Light) or how it looks ("" clears), archive one (out of the sidebar's list, review, Home and enrich; --undo brings it back), or lay out the sidebar (collections and skills in order, every skill once)`,
    options: { archive: { type: "boolean" }, undo: { type: "boolean" }, priority: { type: "string" }, name: { type: "string" }, icon: { type: "string" }, color: { type: "string" }, collection: { type: "string" }, hook: { type: "string" }, goal: { type: "string" } },
    async run([sub, id], f) {
      const lib = openLibrary();
      if (sub === "set") {
        const skill = await setSkillLook(lib, need(id, "<skill>"), { name: str(f.name), priority: str(f.priority), icon: str(f.icon), color: str(f.color), collection: str(f.collection), hook: str(f.hook), goal: str(f.goal) });
        return { data: skill, text: `${skill.name}: ${[skill.icon, skill.color, skill.collection].filter(Boolean).join(", ") || "plain"}` };
      }
      if (sub === "add") {
        // --name=<n>: the app sends what he typed this way, so a name that starts with "-" is not read as flags.
        const skill = await addSkill(lib, need(str(f.name) || id, "<name>"), str(f.collection));
        return { data: skill, text: `Added skill ${skill.name} (${skill.id})` };
      }
      if (sub === "archive") {
        const skill = await archiveSkill(lib, need(id, "<skill>"), !f.undo);
        return { data: skill, text: `${skill.archived ? "Archived" : "Brought back"} skill ${skill.name}` };
      }
      if (sub === "rm") {
        const r = await removeSkill(lib, need(id, "<skill>"), { archive: !!f.archive });
        return { data: r, text: `Deleted skill ${r.skill.name}: untagged ${r.untagged} sources${r.archived ? `, archived ${r.archived}` : ""}` };
      }
      if (sub === "restore") {
        const skill = await restoreSkill(lib, JSON.parse(need(id, "<json from rm>")));
        return { data: skill, text: `Restored skill ${skill.name}` };
      }
      if (sub === "arrange") {
        const skills = await arrangeSkills(lib, SkillLayoutSchema.parse(JSON.parse(need(id, "<layout json>"))));
        return { data: skills, text: `Arranged ${skills.length} skills` };
      }
      if (sub) throw new Error(`unknown subcommand "${sub}" (add|rm|restore|set|archive|arrange)`);
      const { skills } = loadSkills(lib);
      // A folder from before Ore marked them gets its mark here, the list the app reads as it opens (F1080).
      markSkillFolders(lib, skills.map((s) => s.id));
      return { data: skills, text: table(skills.map((s) => [s.id, s.priority, s.icon ?? "", s.collection ?? "", s.name])) };
    },
  },

  "suggested-skill": {
    usage: "<item> accept|dismiss|undo <json>   accept creates the skill enrich suggested (if new, Light: P3; an archived one comes back) and files the item, its cards and topics under it; undo takes back an accept (its `undo`) or a dismiss ({\"suggestion\":…})",
    async run([ref, action, json]) {
      const lib = openLibrary();
      const id = need(ref, "<item>");
      const a = need(oneOf(action, ["accept", "dismiss", "undo"] as const, "<action>"), "accept|dismiss|undo");
      if (a === "undo") {
        const meta = await undoSuggestedSkill(lib, id, JSON.parse(need(json, "<json>")));
        return { data: meta, text: `${meta.title}: suggests ${meta.suggested_skill!.name} again` };
      }
      if (a === "dismiss") {
        const meta = await dismissSuggestedSkill(lib, id);
        return { data: meta, text: `${meta.title}: suggestion dismissed` };
      }
      const r = await acceptSuggestedSkill(lib, id);
      return { data: r, text: `${r.created ? "Created" : "Using"} skill ${r.skill.name} (${r.skill.id}); ${r.item.title} filed under it` };
    },
  },
};
