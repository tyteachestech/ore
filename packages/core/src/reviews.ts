import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { z } from "zod";
import { appendJsonl, deviceLog, fileStamp, historyFiles, readJsonl } from "./fsutil.ts";
import { AiStamp } from "./items.ts";
import { paths, type Library } from "./library.ts";

export const FsrsStateSchema = z.object({
  due: z.string(),
  stability: z.number(),
  difficulty: z.number(),
  elapsed_days: z.number(),
  scheduled_days: z.number(),
  reps: z.number(),
  lapses: z.number(),
  learning_steps: z.number().optional(),
  state: z.number(),
  last_review: z.string().optional(),
});
export type FsrsState = z.infer<typeof FsrsStateSchema>;

export const ReviewSchema = z.object({
  ts: z.string(),
  card: z.string(),
  session: z.string().optional(),
  confidence: z.number().int().min(1).max(3).optional(), // how sure he said he was, if he said (1 Guess, 2 Think so, 3 Sure)
  answer: z.string().optional(),
  ai_rating: z.number().int().min(1).max(4).optional(),
  ai: AiStamp.optional(), // who suggested ai_rating: vendor, model, prompt version

  rating: z.number().int().min(1).max(4),
  elapsed_ms: z.number().int().nonnegative().optional(),
  state_before: FsrsStateSchema,
  state_after: FsrsStateSchema,
  finishing: z.boolean().optional(),
  variant: z.string().optional(), // the remixed version shown (D66); absent for the original
  question_hash: z.string().optional(), // wording at the time of a written answer, for Then and now
  in_head: z.boolean().optional(), // an Explain card answered in his head, self-marked (D68)
  cued: z.number().int().min(1).max(2).optional(), // how many hints he took before answering (D358)
  retried: z.boolean().optional(), // a typed Fact that did not match on the first Check and got its second try (D372)
  tz: z.number().int().min(-900).max(900).optional(), // his clock at the review, minutes ahead of UTC: the days since the last review are counted on it (D419)
});
export type Review = z.infer<typeof ReviewSchema>;

/** A taken-back review (`ore review --undo`): appended, so the log is never rewritten (a synced
 *  folder would turn a rewrite racing another device's append into a conflicted copy). `of` names the one
 *  review line it takes back (`lineId`), since two devices can rate a card in the same millisecond; an undo
 *  without it (an older build) takes back every review of that card at that time. */
export const UndoSchema = z.object({ ts: z.string(), card: z.string(), undo: z.string(), of: z.string().optional() });
export type Undo = z.infer<typeof UndoSchema>;

/** The AI's rating for a review he rated before it landed (`ore review --grade`, F2306): appended, as an undo is, and
 *  read as part of that review, named by its line (`lineId`). His rating and the schedule stay as they are; an older build skips the line. */
export const LateGradeSchema = z.object({ ts: z.string(), card: z.string(), grade: z.string(), ai_rating: z.number().int().min(1).max(4), ai: AiStamp });
export type LateGrade = z.infer<typeof LateGradeSchema>;

/** Edits can keep an exercise or variant id. Never pair answers on the id alone. */
export const questionHash = (text: string) => createHash("sha256").update(text.trim()).digest("hex").slice(0, 32);

/** A review read with its late grade, and the line it was written as. */
const written = new WeakMap<Review, Review>();
/** A short name for one review line, as written in the log. */
export const lineId = (r: Review): string => createHash("sha256").update(JSON.stringify(written.get(r) ?? r)).digest("hex").slice(0, 16);

// What a review line needs to be replayed: looser than ReviewSchema, so a line from an older build still counts,
// but a rating outside 1–4, a missing state or a time that is no date (each stopped every screen) doesn't.
// Checked by hand, not a schema: every command that schedules reads every review ever made, and the schema took
// half of that read (14 of 28 ms at 4,400 reviews, more with each day he reviews).
const record = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);
const replayable = (l: Record<string, unknown>): l is Review =>
  typeof l.ts === "string" && Number.isFinite(Date.parse(l.ts)) && typeof l.card === "string" && Number.isSafeInteger(l.rating) && (l.rating as number) >= 1 && (l.rating as number) <= 4 && record(l.state_before) && record(l.state_after);

/** The month logs: `2026-10.jsonl` from before, one per device (`2026-10.<device>.jsonl`), and any
 *  conflicted copy a synced folder made. */
export function reviewLogFiles(lib: Library): string[] {
  return historyFiles(paths.reviews(lib), "review");
}

// All reviews, oldest first, without the ones taken back. The log is the source of truth for
// scheduling. A review is counted once per distinct line, so one read twice (a conflicted copy) counts
// once, while two devices' ratings of a card in the same millisecond both count. An undo names its
// review by card, time and line (`lineId`); a new review never takes a time its card already has here (`reviewTimes`).
/** The last read, kept while no log file changed (the logs only grow): one command often reads them
 *  several times (Home's Today, a skill page's stats), and 4,000 reviews take ~25 ms to parse.
 *  Callers share its Review objects, so they read them and never change them. */
let last: (ReturnType<typeof parseReviews> & { key: string }) | null = null;

/** Every time a card has a review at in the logs, taken back or not. */
export function reviewTimes(lib: Library, card: string): ReadonlySet<string> {
  return reviewLog(lib).times.get(card) ?? new Set();
}

export function readReviews(lib: Library): Review[] {
  return [...reviewLog(lib).reviews];
}

/** Effective ratings and the ratings their Undo records actually took back, from the same log read. */
export function reviewHistory(lib: Library) {
  const { reviews, undone } = reviewLog(lib);
  return { reviews: [...reviews], undone: [...undone] };
}

function reviewLog(lib: Library) {
  const files = reviewLogFiles(lib);
  const key = [lib.root, ...files.map((f) => {
    // A file a sync removes after the listing (a conflicted copy) reads as empty, as it did before.
    try {
      const s = statSync(f);
      return `${f}|${fileStamp(s)}`;
    } catch {
      return `${f}|gone`;
    }
  })].join("\n");
  if (last?.key !== key) last = { key, ...parseReviews(files) };
  return last;
}

function parseReviews(files: string[]) {
  // A line that isn't a whole review or undo (a hand edit, a rating of 5, a state cut off) can't be
  // replayed, so it is skipped rather than stopping every screen; `ore doctor` names it.
  const lines: Review[] = [];
  const times = new Map<string, Set<string>>();
  const repeated = new Set<string>();
  const undoByReview = new Map<string, Undo[]>();
  const grades = new Map<string, LateGrade>();
  for (const file of files) {
    for (const line of readJsonl<Record<string, unknown>>(file)) {
      if ("undo" in line) {
        const undo = UndoSchema.safeParse(line);
        if (!undo.success) continue;
        const key = `${undo.data.card}|${undo.data.undo}`;
        const list = undoByReview.get(key);
        if (list) list.push(undo.data);
        else undoByReview.set(key, [undo.data]);
      } else if ("grade" in line) {
        const late = LateGradeSchema.safeParse(line);
        if (late.success) grades.set(late.data.grade, late.data);
      } else if (replayable(line)) {
        lines.push(line);
        const own = times.get(line.card);
        if (!own) times.set(line.card, new Set([line.ts]));
        else if (own.has(line.ts)) repeated.add(line.ts);
        else own.add(line.ts);
      }
    }
  }

  // Only a repeated time for the same exercise can be a copy. Compare whole lines
  // there, since two devices can also give different answers at the same instant.
  const undone: { card: string; reviewAt: string; undoneAt: string }[] = [];
  const seen = new Set<string>();
  const reviews = lines
    .filter((l) => {
      if (repeated.has(l.ts)) {
        const line = JSON.stringify(l);
        if (seen.has(line)) return false;
        seen.add(line);
      }
      const undos = undoByReview.size && undoByReview.get(`${l.card}|${l.ts}`);
      if (undos) {
        const id = lineId(l);
        // A synced copy or a second Undo of the same rating cannot invalidate a later receipt again.
        let first: string | undefined;
        for (const u of undos) {
          if ((!u.of || u.of === id) && (first === undefined || u.ts < first)) first = u.ts;
        }
        if (first !== undefined) {
          undone.push({ card: l.card, reviewAt: l.ts, undoneAt: first });
          return false;
        }
      }
      return true;
    })
    .map((l) => {
      const late = grades.size && l.ai_rating === undefined && grades.get(lineId(l));
      if (!late) return l;
      const graded = { ...l, ai_rating: late.ai_rating, ai: late.ai };
      written.set(graded, l);
      return graded;
    })
    .sort((a, b) => a.ts.localeCompare(b.ts));
  return { reviews, times, undone };
}

export function appendReview(lib: Library, r: Review): void {
  appendJsonl(deviceLog(paths.reviewLog(lib, new Date(r.ts))), ReviewSchema.parse(r));
}

export function appendUndo(lib: Library, u: Undo): void {
  appendJsonl(deviceLog(paths.reviewLog(lib, new Date(u.ts))), UndoSchema.parse(u));
}

export function appendLateGrade(lib: Library, g: LateGrade): void {
  appendJsonl(deviceLog(paths.reviewLog(lib, new Date(g.ts))), LateGradeSchema.parse(g));
}
