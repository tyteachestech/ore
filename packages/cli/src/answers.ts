// What each command's `--json` answer holds, described once: each name here is the type the library or the
// command itself builds the answer with, so a field renamed there is a type error in every screen that reads it.
// Types, and `touches`: what each write changes, by the key of what the screens show. The app (apps/desktop/src/ore.ts)
// imports these and nothing else from here; before this file it kept its own copies, and one had drifted (a search
// hit's `item` and `snippet`).
import type {
  AnchoredAnnotation, appendNote, archiveSkill, setItemArchived, setItemPinned, askAboutCard, attachAudiobook, chapterRecallFeedback, cardHistory, DiagramResult, explainTerm, gradeAnswer, importOnPhone, importOpml, itemCardSkills, NotesResult, QuestionView, readExerciseChat, recallFeedback, recapAt, research, sourceExcerpt, transcriptOf, TryView,
} from "@ore/core";
import type { Highlighted, ListedSource, ShownSource } from "./cmd-items.ts";
export type { AddedCourse, AddedSource, AppliedFiling, InboxImports, QuestionList, SavedTry, SourceList, TryList } from "./cmd-items.ts";
export type { FeedData, KeptPost, ReleasedPost } from "./cmd-feed.ts";
import type { DueRow, ReviewOpening, ReviewRow, ShownCard, SkillStatsRow } from "./cmd-study.ts";

/** Whether an archive or restore changed the source or skill. */
export type ArchiveChange = Awaited<ReturnType<typeof archiveSkill | typeof setItemArchived>>;
export type PinChange = Awaited<ReturnType<typeof setItemPinned>>;

/** `ore peek <url>`: what a link will come in as, or why it would be refused; null when there is nothing quick to read. */
export type { Peek } from "@ore/core";
export type { Backlink, CardGem, PartRecall, Passage, Evidence, Intent, Prequestion, Priority, ReviewResult, SearchHit, Skill, SkillColor, Strength, Today, TryLine } from "@ore/core";
/** One opening passage from `ore excerpt`. */
export type SourceExcerpt = NonNullable<ReturnType<typeof sourceExcerpt>>;
export type { SessionEnd } from "./cmd-study.ts";
export type { BackgroundFailure } from "./background.ts";
export type BackgroundRetry = ReturnType<typeof import("./background.ts").retryResult>["data"];
/** `ore feed import`: the feeds an OPML file listed, followed, already followed, or skipped with why. */
export type FeedImport = Awaited<ReturnType<typeof importOpml>>;
/** An entry returned by `ore inbox`, whether a link or a shared file. */
export type { QueuedLink as Waiting } from "@ore/core";
export type PhoneImports = Awaited<ReturnType<typeof importOnPhone>>;

/** One shape for an answer built in more than one way: what every way holds, and what only some do as it may be there. */
type Any<U> = Pick<U, keyof U> & { [K in U extends unknown ? keyof U : never]?: U extends unknown ? (K extends keyof U ? U[K] : never) : never };
/** An answer without the AI stamp the command prints beside it. */
type Said<F extends (...a: never[]) => unknown> = Omit<Awaited<ReturnType<F>>, "ai">;

export type Status = ShownSource["status"];
/** A source as a list row (`ore ls`) or as the reader holds it (`ore show`). */
export type Item = Any<ListedSource | Omit<ShownSource, "body" | "annotations" | "transcript" | "audio">>;
/** `ore show`. */
export type Doc = ShownSource;
/** `ore audiobook <item> <file or folder>...`. */
export type AudiobookAdded = Awaited<ReturnType<typeof attachAudiobook>>;
/** `ore show` on a video source: the video and each transcript word's start time, `[seconds, word]`, in body order (D49). */
export type Transcript = NonNullable<ReturnType<typeof transcriptOf>>;
/** A highlight: with where it sits in the text now (`ore show`), or as just written (`ore highlight`, `ore annotate`). */
export type Annotation = Any<AnchoredAnnotation | Highlighted>;
/** `ore tries`, `ore try`, `ore tried`. */
export type Try = TryView;
/** `ore questions`. */
export type Question = QuestionView;
/** `ore stats --skill`: one row. */
export type SkillStats = SkillStatsRow;
/** `ore explain`. */
export type Explained = Said<typeof explainTerm>;
/** `ore recap`. */
export type Recap = Said<typeof recapAt>;
/** `ore research`. */
export type Research = Said<typeof research>;
export type AppendedNote = Awaited<ReturnType<typeof appendNote>>;
/** `ore notes`; `kept_from_feed` when the line he wrote kept a Feed post as a source. */
export type Notes = NotesResult & { kept_from_feed?: boolean; /** An append: whether the note lacked it, so this put it there. */ added?: boolean };
/** `ore diagram`. */
export type Diagram = DiagramResult;
/** `ore recall --feedback`, and with `--chapter`. */
export type Feedback = Said<typeof recallFeedback>;
export type ChapterFeedback = Omit<Said<typeof chapterRecallFeedback>, "item" | "chapter">;
/** `ore due`: one exercise in queue order. */
export type DueEntry = DueRow;
/** `ore due --review`, the session's copy of the queue. */
export type ReviewEntry = ReviewRow;
/** `ore due --review --with-today`, with the opening exercise when requested and available. */
export type { ReviewOpening };
export type ReviewProgress = NonNullable<ReviewOpening["today"]>;
/** `ore card show` and `ore card set`. */
export type CardFull = Any<ShownCard>;
export type CardHistory = ReturnType<typeof cardHistory>;
/** `ore edit --skills`: each of the source's exercises and its skills before (`cards_before`), passed back as --cards for Undo. */
export type CardSkills = ReturnType<typeof itemCardSkills>;
/** `ore ask`, including the author of any proposed wording. */
export type AskReply = Awaited<ReturnType<typeof askAboutCard>>;
export type SavedExerciseChat = ReturnType<typeof readExerciseChat>;
/** `ore grade`. */
export type Grade = Awaited<ReturnType<typeof gradeAnswer>>;
/** `ore sync`: one sync with Ore Sync. */
export type SyncResult = import("@ore/core/sync/client").Result;
/** `ore sync history`: earlier versions of synced notes. */
export type SyncHistory = Awaited<ReturnType<typeof import("@ore/core/sync/mac").noteHistory>>;
/** `ore sync on`, `ore sync code` and `ore sync join`. */
export type { SyncCode } from "./cmd-sync.ts";
/** `ore sync status`. */
export type SyncStatus = import("@ore/core/sync/mac").SyncStatus;
/** `ore sync local --confirm`. */
export type SyncMove = Awaited<ReturnType<typeof import("@ore/core/sync/mac").moveLocal>>;

/** What a write changes, by the key of the answer a screen shows (apps/desktop/src/store.ts): `sources/<id>` a
 *  source's row, `sources` every row; and, read by screens not yet on the store, which wake them all: `names` (a
 *  note's Linked from names skills and sources, Codex sweep 5), `questions` (a skill page's questions and counts:
 *  a source filed in or out, an exercise retired, Codex sweeps 3 and 4) and `today` (Home, Today and Review count
 *  toward the goal, Codex sweep 4). Reads, and writes no screen shows, touch nothing. A new write command a screen
 *  shows gets its keys here, beside its answer: before, a hand-kept table in the app said which command woke which
 *  screen, apart from the commands themselves. */
export function touches(args: readonly string[]): string[] {
  const has = (flag: string) => args.some((a) => a === flag || a.startsWith(`${flag}=`));
  const [command, sub] = args;
  const row = (id: string | undefined) => (id && !id.startsWith("-") ? [`sources/${id}`] : ["sources"]);
  switch (command) {
    case "archive":
      return [...row(args[1]), "questions", "today"];
    // Each writes what a list row shows of its source (packages/core/src/catalog.ts `rowFor`): its status, when it
    // was opened (To read's order), its text's words, its recording or tables. A highlight's count, a note and its
    // links are left out for now: saved as he reads and types, and the Reader asks for its row to be read again
    // after them itself (`onChanged`), until the Reader's slice moves those onto the store.
    case "status":
    case "pin":
    case "opened":
    case "reimport":
    case "audiobook":
    case "cut":
    case "page-text":
      return row(args[1]);
    case "tables":
      return args.includes("--status") ? [] : row(args[1]);
    // Accepting makes the skill or brings an archived one back, and its Undo takes it off: the sidebar's `skills` too.
    case "suggested-skill":
      return [...row(args[1]), "questions", "skills"];
    case "edit":
      return [...row(args[1]), ...(has("--title") ? ["names"] : []), ...(has("--skills") || has("--filing") ? ["questions"] : [])];
    case "course":
      if (sub === "archive") return ["sources", "questions", "today"];
      if (sub === "set") return ["sources", ...(has("--title") ? ["names"] : []), ...(has("--skills") ? ["questions"] : [])];
      return [];
        // Every write to a skill or the sidebar's layout touches `skills` (the sidebar's list, App.tsx), whichever screen
    // made it (a goal on the skill page, a skill made from the Reader).
    case "skills":
      if (sub === "rm" || sub === "restore" || sub === "archive") return ["skills", "names", "questions", "today"];
      if (sub === "set") return ["skills", ...(has("--name") ? ["names"] : [])];
      return sub === "add" || sub === "arrange" ? ["skills"] : [];
    case "goal":
      return ["today"];
    // A part of a skill's note recalled: how fresh each part is, on the skill page. Its reads write nothing.
    case "recall-part":
      return has("--list") || has("--missed") ? [] : ["recalls"];
    // What the Feed shows (apps/desktop/src/feed-actions.ts): a feed unfollowed, arranged or muted, a post marked,
    // opened, closed or kept as a source, whichever screen did it (the Reader beside the Feed keeps the post it shows).
    // Reading the posts, a check of the sites (`--refresh`, the Feed's own read) and finding a feed touch nothing; nor
    // do following one and an OPML import, which reach the sites (seconds) and must not hold the Feed's read that long:
    // the Feed reads again when they answer (`feedTick`, App.tsx).
    case "feed":
      return ["unfollow", "restore", "arrange", "set", "read", "unread", "later", "open", "close", "keep", "unkeep"].includes(sub ?? "") ? ["feed"] : [];
    // A question asked, answered, matched to a source or marked (Questions.tsx): what the skill page's and the
    // Reader's question lists show, read on the store, so under `questions` without waking every screen.
    case "answer":
    case "match":
      return ["questions/list"];
    case "snippet":
      return args.includes("--intent=question") ? ["questions/list"] : [];
    case "annotate":
      return has("--field") ? (args.includes("--field=question") ? ["questions/list"] : args.includes("--field=apply") ? ["tries"] : []) : has("--status") ? ["questions/list", "tries"] : args.includes("--mark=apply") ? ["tries"] : [];
    case "card":
      if (sub === "set" && args[2]) return [`exercises/${args[2]}`];
      // `retired/<id>` apart from `exercises/<id>`: its words are the same, so an answer checked against them stands.
      return sub === "retire" || sub === "restore" ? ["questions", "today", ...(args[2] ? [`retired/${args[2]}`] : [])] : [];
    // A rating or its undo: no screen reads again for it, but a queue read before it is old (ahead.ts).
    case "review":
      return ["reviews"];
    case "try":
    case "tried":
      return ["tries"];
    default:
      return [];
  }
}

export type Shown = ReturnType<typeof import("../../core/src/today").shown>;
/** Daily review preferences returned by goal and settings. */
export type { ReviewSettings } from "@ore/core";
