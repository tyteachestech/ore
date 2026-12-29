import { allOrNone } from "./change";
import { Stale } from "./history";
import type { AddedCourse, AddedSource, AppliedFiling, ArchiveChange, InboxImports, KeptPost, PhoneImports, ReleasedPost, Skill, ore } from "./ore";
import { count, errorText, inOrder, inQuotes } from "./util";

type Source = Pick<AddedSource | PhoneImports["added"][number], "id" | "kept" | "fromFeed" | "previewVersion" | "restored" | "revived" | "filed" | "preserved" | "topicSkills">;
type Course = Pick<AddedCourse, "lessons" | "restored" | "revived" | "filings"> & Pick<InboxImports["added"][number], "retryCapture">;

function missingPreview(id: string, error: unknown): never {
  if (errorText(error).includes(`no item matches "${id}"`)) throw new Stale("The preview is gone. Open the post again from Feed.");
  throw error;
}

/** Keep as source and Add can both turn a preview into a source. Undo
 *  leaves later work alone, and Redo only reverses our own release. */
export function keptPostHistory(id: string, version: string, run: typeof ore) {
  let mine = true;
  return async (redo: boolean) => {
    if (mine && redo) {
      const kept = await run<KeptPost>("feed", "keep", id, "--if-doc", version).catch((e) => missingPreview(id, e));
      mine = !!kept.previewVersion;
      if (kept.previewVersion) version = kept.previewVersion;
    } else if (mine) mine = (await run<ReleasedPost>("feed", "unkeep", id, "--if-doc", version).catch((e) => missingPreview(id, e))).preview;
    if (!mine) throw new Stale("The post changed or is no longer in Feed. It was left as it is.");
    return true;
  };
}

/** An add joins history once the import has landed. Restoration and filing are independent
 *  changes, even when they came from one paste. Keep them together on failure and retry. */
export function importHistory(results: (Source | Course)[], run: typeof ore, refresh: () => Promise<void>, close?: (id: string) => void) {
  const steps: ((redo: boolean) => Promise<unknown>)[] = [];
  const retries: typeof steps = [];
  const archive = new Set<string>();
  const previews = new Map<string, string>();
  const filed = new Set<string>();
  const revived = new Set(results.flatMap((r) => r.revived ?? []));
  const file = (r: Source | Course["filings"][number]) => {
    const filing = { filed: r.filed ?? [], preserved: r.preserved, topicSkills: r.topicSkills ?? {}, move: "move" in r ? r.move : undefined };
    if (!filing.filed.length && !filing.move) return;
    filed.add(r.id);
    steps.push(async (redo) => {
      if (!filing.filed.length && !filing.move) return;
      const result = await run<AppliedFiling>("edit", r.id, "--filing", JSON.stringify(filing), ...(redo ? [] : ["--undo"])).catch((e) => {
        if (previews.has(r.id)) missingPreview(r.id, e);
        throw e;
      });
      // Only invert what the locked write actually changed, including on a batch rollback.
      filing.filed = result.filed;
      filing.preserved = result.preserved;
      filing.topicSkills = result.topicSkills;
      if (!result.moved) filing.move = undefined;
    });
  };
  for (const r of results) {
    if ("lessons" in r) {
      // A retry can add some lessons, restore others and fail on the rest. Never
      // address the whole course: a later retry may already have added more.
      for (const lesson of r.lessons) archive.add(lesson.id);
      for (const id of r.restored) archive.add(id);
      r.filings.forEach(file);
      const capture = r.retryCapture;
      if (capture) {
        let paused = false;
        retries.push(async (redo) => {
          if (redo && !paused) return;
          const moved = await run<boolean>("inbox", redo ? "--restore" : "--remove", capture.id, "--capture", capture.key);
          paused = !redo && moved;
        });
      }
    } else {
      // Without the original version, keep the post safe.
      if (r.fromFeed) {
        if (r.previewVersion) previews.set(r.id, r.previewVersion);
      } else if (!r.kept || r.restored) archive.add(r.id);
      file(r);
    }
  }
  // Verify the complete saved document before removing our filing. Redo
  // restores the filing first, so Keep records exactly what it saved again.
  const posts = [...previews].map(([id, version]) => keptPostHistory(id, version, run));
  const archiveStep = (id: string, skill = false) => {
    let mine = true;
    return async (redo: boolean) => {
      if (!mine) return;
      const result = await run<ArchiveChange>(...(skill ? ["skills"] : []), "archive", id, ...(redo ? ["--undo"] : []));
      mine = result.changed;
      if (!mine && !skill) archive.delete(id);
    };
  };
  for (const id of archive) steps.push(archiveStep(id));
  if (!steps.length && !posts.length && !revived.size) return {};
  // Restore skills before filing, so a failed batch also restores their archive state.
  const skills = [...revived].map((id) => archiveStep(id, true));
  const keys = [...archive, ...previews.keys(), ...filed, ...[...revived].map((id) => `skill ${id}`)];
  // Pause before undoing lessons. Resume last, after Redo has restored them.
  if (retries.length) keys.push("inbox");
  const write = (redo: boolean) => inOrder(keys, () => allOrNone(redo ? [...skills, ...steps, ...posts, ...retries] : [...retries, ...posts, ...steps, ...skills], redo))
    .then(() => { if (!redo && close) archive.forEach(close); })
    .finally(refresh);
  return { undo: () => write(false), redo: () => write(true) };
}

/** The skills and archive changes are worth naming even if the source was already here. */
export function addedAgain(
  title: string, filed: string[], restored: boolean, skills: Skill[],
  to: string[] = [], done = false, lessons?: Course["filings"],
) {
  const names = (ids: string[]) => ids.map((k) => skills.find((s) => s.id === k)?.name ?? k);
  const where = done ? ", under Done" : "";
  if (filed.length) return `Added ${inQuotes(title)} to ${names(filed).join(", ")}${restored ? ", back from Archived" : where}`;
  if (restored) return `${inQuotes(title)} is back from Archived`;
  if (lessons?.some((l) => l.move)) return `Updated the lesson order in “${title}”`;
  return `${inQuotes(title)} is already ${to.length ? `in ${names(to).join(", ")}` : "here"}${where}`;
}

/** What adding a course (D79) did, in words: `here` when it only found it, `failure` the lessons that failed and why. */
export function courseAdded(r: AddedCourse, skills: Skill[], to: string[]) {
  // Lessons added before D92 as bare videos get their page's text when the link is added again.
  const filled = r.filled.length ? `added the page text to ${count(r.filled.length, "lesson")}` : "";
  const added = r.lessons.length
    ? `Added ${count(r.lessons.length, "lesson")} of ${inQuotes(r.course.title)}${filled && `; ${filled}`}`
    : filled ? `${inQuotes(r.course.title)}: ${filled}`
    : r.first ? addedAgain(r.course.title, r.filed, r.restored.length > 0, skills, to, r.first.status === "done", r.filings) : "";
  const [lesson, ...more] = r.failed;
  return {
    added, here: !r.lessons.length && !filled && !!r.first,
    failure: lesson && `${added ? `${added}.` : `“${r.course.title}”:`} Lesson ${lesson.part}${more.length ? ` and ${more.length} more` : ""} failed: ${lesson.error} Add the link again to retry just those.`,
  };
}
